import {isFrontendRequest} from '../src/protocol.js';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {join} from 'node:path';

// Browser plugin not available; use the repository's offline Playwright fixture.
// Flow: Artwork -> enrich held/completed prompt -> restore saved image version.
const build=await Bun.build({entrypoints:['scripts/image-review-browser-fixture.ts'],target:'browser'});
assert.equal(build.success,true,String(build.logs));
const bundle=await build.outputs[0]!.text();
const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch:request=>new URL(request.url).pathname==='/fixture.js'?new Response(bundle,{headers:{'Content-Type':'text/javascript'}}):new Response('<!doctype html><html><head><title>Artwork contracts</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><script type="module" src="/fixture.js"></script></body></html>',{headers:{'Content-Type':'text/html'}})});
const browser=await chromium.launch({headless:true});
try {
  const page=await browser.newPage({viewport:{width:Number(process.env.QA_WIDTH || 390),height:844},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(6000);
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.route('**/api/v1/images/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="74"><rect width="64" height="74" fill="#456"/></svg>'}));
  await page.goto(`http://127.0.0.1:${server.port}`);
  assert.equal(await page.title(),'Artwork contracts');
  const studio=page.locator('[data-image-studio]');
  await page.evaluate(()=>{
    const f=(window as any).imageFixture,turn=structuredClone(f.turn);
    turn.subjectCandidates=[{name:'Aleister',appearance:''},{name:'Aleister Crowley',rosterId:'a',aliases:['Aleister'],appearance:'strawberry blond hair, blue eyes'},...Array.from({length:12},(_,i)=>({name:'Extra '+i,appearance:''}))];
    turn.imageRequests[0].state='review';
    turn.imageRequests[0].prompt='Valentina cups Aleister’s chin';
    turn.assets[0].stageAsset={character:'Valentina'};
    f.studio.setConfig({...f.config,generateImages:true});f.studio.setTurn(turn);f.studio.open();
  });
  await studio.locator('[data-tab=picture]').click();
  const chip=studio.locator('[data-cast-key="a"]');
  assert.equal(await studio.locator('[data-cast-key]').filter({hasText:'Aleister'}).count(),1);
  assert.equal(await chip.getAttribute('aria-pressed'),'false');
  await chip.tap();
  assert.equal(await chip.getAttribute('aria-pressed'),'true');
  await chip.evaluate(b=>(b as HTMLButtonElement).click());
  const sent=await page.evaluate(()=>(window as any).imageFixture.actions);
  assert.equal(sent.filter((a:any)=>a.type==='vn_correct_image_subject').length,1);
  assert.equal(isFrontendRequest(sent.at(-1)),true);
  assert.equal(sent.at(-1).subject.operation,'add');
  await page.evaluate(()=>(window as any).imageFixture.studio.showError('Roster changed'));
  assert.equal(await chip.getAttribute('aria-pressed'),'false');
  await studio.locator('[data-cast-search]').fill('Extra 11');
  assert.equal(await studio.locator('[data-cast-key]:visible').count(),1);
  await studio.locator('[data-cast-search]').fill('');
  await studio.locator('[data-positive]').evaluate(el=>{
    (el as HTMLTextAreaElement).value='Valentina at the window, private draft detail';
    el.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await studio.locator('[data-parameters]').evaluate(el=>{
    (el as HTMLTextAreaElement).value=JSON.stringify({seed:42,characterTags:['obsolete']});
    el.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await chip.tap();
  const castCount=await page.evaluate(()=>{
    const f=(window as any).imageFixture,turn=structuredClone(f.turn);
    turn.subjectCandidates=[{name:'Aleister Crowley',rosterId:'a',aliases:['Aleister'],appearance:'blue eyes'}];
    const old=turn.imageRequests[0];
    old.state='cancelled';
    turn.imageRequests.push({...old,requestId:'cast-replacement',state:'review',prompt:'Valentina beside Aleister, damp jacket',parameters:{seed:7}});
    f.studio.setTurn(turn);
    return f.actions.length;
  });
  await studio.locator('[data-cast-comparison] summary').tap();
  assert.match(await studio.locator('[data-cast-diff]').innerText(),/private draft detail/);
  assert.deepEqual(JSON.parse(await studio.locator('[data-parameters]').inputValue()),{seed:42});
  await studio.locator('[data-cast-original]').tap();
  assert.match(await studio.locator('[data-positive]').inputValue(),/private draft detail/);
  await studio.locator('[data-prompt-undo]').evaluate(el=>(el as HTMLButtonElement).click());
  assert.match(await studio.locator('[data-positive]').inputValue(),/damp jacket/);
  assert.equal(await page.evaluate(()=>(window as any).imageFixture.actions.length),castCount);
  const size=page.viewportSize()!;
  await page.setViewportSize({width:size.height,height:size.width});
  assert.equal(await studio.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await page.setViewportSize(size);
  await page.evaluate(()=>(window as any).imageFixture.studio.setTurn(null));
  for(const state of ['review','approved']) {
    await page.evaluate(state=>{
      const f=(window as any).imageFixture;
      const turn=structuredClone(f.turn);turn.imageRequests[0].state=state;turn.imageRequests[0].canRegeneratePrompt=true;
      turn.imageRequests[0].prompt='Mira, silver hair, green coat, beside the rainy library window';
      turn.assets[0]={...turn.assets[0],status:'generated',imageId:'current',imageUrl:'/api/v1/images/current'};
      f.studio.setConfig({...f.config,generateImages:true});f.studio.setTurn(turn);f.studio.open();
    },state);
    await studio.getByRole('tab',{name:'Picture',exact:true}).click();
    const field=studio.locator('[data-positive]');
    const base=await field.inputValue();
    for(const name of ['Close-up','Golden Hour','Wide','Noir'])await studio.getByRole('button',{name,exact:true}).tap();
    assert.equal(await field.inputValue(),base+', wide establishing shot, high-contrast noir chiaroscuro');
    await studio.locator('[data-reset-director]').tap();
    assert.equal(await field.inputValue(),base);
    const launch=studio.locator('[data-quick-ai-rewrite]');
    if(await launch.getAttribute('aria-expanded')!=='true') await launch.click();
    await studio.locator('[data-enrich-guidance]').fill('cool light, preserve both people');
    await studio.locator('[data-quick-rewrite-bar]').evaluate(el=>el.scrollIntoView({block:'center'}));
    if(process.env.LUMIGLYPHICS_QA_DIR) await page.screenshot({path:join(process.env.LUMIGLYPHICS_QA_DIR,'direction-'+page.viewportSize()!.width+'.png')});
    if(state==='review') await studio.locator('[data-enrich-guidance]').press('Enter');
    else await studio.locator('[data-enrich-submit]').tap();
    assert.equal(await studio.locator('[data-enrich-submit]').isDisabled(),true,'one in-flight enrichment disables duplicate submission');
    const action=await page.evaluate(()=>(window as any).imageFixture.actions.at(-1));
    assert.equal(isFrontendRequest(action),true);
    assert.equal(action.type,state==='review'?'vn_enrich_image_prompt':'vn_prepare_image');
    assert.equal(action.guidance,'cool light, preserve both people');
    assert.match(action.edits.prompt,/green coat/);
    if(state==='approved')assert.equal(action.promptOperation,'enrich');
    await studio.locator('[data-cancel-rewrite]').tap();
    const cancel=await page.evaluate(()=>(window as any).imageFixture.actions.at(-1));
    assert.equal(isFrontendRequest(cancel),true);
    assert.equal(cancel.type,'vn_cancel_rewrite');
    assert.equal(cancel.jobId,'job');
    assert.equal(cancel.reviewId,state==='review'?action.requestId:undefined);
    if(state==='review'){
      await page.evaluate(id=>(window as any).imageFixture.studio.showRewriteError('Earlier failure','older-'+id),action.requestId);
      assert.equal(await studio.locator('[data-enrich-submit]').isDisabled(),true);
      await page.evaluate(id=>(window as any).imageFixture.studio.showRewriteError('Prompt rewrite cancelled.',id),action.requestId);
      assert.equal(await studio.locator('[data-enrich-submit]').isDisabled(),false);
      await studio.locator('[data-enrich-submit]').tap();
      const retry=await page.evaluate(()=>(window as any).imageFixture.actions.at(-1));
      assert.deepEqual(retry,action);
    }
    assert.equal(await studio.locator('[data-enrich-guidance]').inputValue(),action.guidance);
  }
  await page.evaluate(()=>{
    const f=(window as any).imageFixture,turn=structuredClone(f.turn);
    turn.assets[0]={...turn.assets[0],status:'generated',imageId:'current',imageUrl:'/api/v1/images/current',previousVersions:[{versionId:'saved',imageId:'saved-art',imageUrl:'x" onerror="window.injected=true',timestamp:'2026-11-01T00:00:00Z'}]};
    turn.imageRequests[0].state='approved';f.studio.setTurn(turn);f.studio.open();
  });
  await studio.getByRole('tab',{name:'Picture',exact:true}).click();
  await studio.locator('[data-tab="advanced"]').click();
  await studio.getByText('Previous Versions & Request History',{exact:true}).click();
  const thumbnail=studio.locator('[data-versions-strip] img');
  assert.equal(await thumbnail.count(),1);
  assert.equal(await thumbnail.getAttribute('onerror'),null);
  assert.match(await thumbnail.getAttribute('src')??'',/\/api\/v1\/images\/saved-art$/);
  await thumbnail.click();
  const restore=await page.evaluate(()=>(window as any).imageFixture.actions.at(-1));
  assert.deepEqual(restore,{type:'vn_restore_previous_image',chatId:'chat',messageId:'message',sourceFingerprint:'fingerprint',jobId:'job',versionId:'saved',swipeId:0,revision:0});
  assert.equal(await page.evaluate(()=>(window as any).injected),undefined);
  const count=await page.evaluate(()=>{
    const f=(window as any).imageFixture,turn=structuredClone(f.turn);
    turn.paragraphs=['Valentina cups his chin.','Aleister lifts the key.'];
    turn.assets.push({...turn.assets[0],paragraphIndex:1,jobId:'other',cueId:'other'});
    turn.imageRequests.push({...turn.imageRequests[0],jobId:'other',requestId:'second',paragraphIndex:1,
      prompt:'Two people by a window. token=fixture-secret',parameters:{width:768,apiKey:'fixture-secret'}});
    f.studio.setTurn(turn);f.studio.open();
    return f.actions.length;
  });
  await studio.locator('[data-tab=advanced]').click();
  await studio.getByText('Compare two pictures',{exact:true}).click();
  const diff=studio.locator('[data-picture-differences]');
  await diff.getByText('Passage · differs',{exact:true}).click();
  assert.match(await diff.innerText(),/Aleister lifts the key/);
  assert.doesNotMatch(await diff.textContent()??'',/fixture-secret/);
  assert.equal(await page.evaluate(()=>(window as any).imageFixture.actions.length),count);
  assert.deepEqual(errors,[]);
  const evidence=process.env.LUMIGLYPHICS_QA_DIR;
  if(evidence) {
    await page.screenshot({path:join(evidence,'task1-artwork-mobile.png')});
    await page.setViewportSize({width:1440,height:960});
    await page.screenshot({path:join(evidence,'task1-artwork-desktop.png')});
  }
  console.log('Artwork contracts passed: held/completed enrichment, saved-version restore, safe thumbnail DOM, no console/page errors.');
} finally {await browser.close();server.stop(true);}
