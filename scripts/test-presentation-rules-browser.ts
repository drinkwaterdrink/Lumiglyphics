import {chromium} from 'playwright';import assert from 'node:assert/strict';
// Browser plugin not available; use the project Playwright fixtures under Node.
import {browserFixtureServer} from './browser-fixture-server.ts';
const server=await browserFixtureServer('scripts/presentation-rules-browser-fixture.ts');
const port=server.port;
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});page.setDefaultTimeout(5000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(`http://127.0.0.1:${port}`);
 await page.locator('[data-pane="pictures"] [data-page-link="rules"]').tap();
 const rules=page.locator('[data-presentation-rules]');
 await rules.getByRole('button',{name:'New direction rule',exact:true}).tap();
 await rules.getByLabel('Rule name').fill('Stable dialogue backgrounds');
 await rules.getByLabel('Rule action').selectOption('hold_background');
 
 assert.match(await rules.locator('[data-preference-preview]').innerText(),/keep the background until the scene changes/);
 await rules.getByRole('button',{name:'Save rule',exact:true}).tap();
 assert.match(await rules.locator('[data-list]').innerText(),/keep the background until the scene changes/);
 await rules.getByRole('button',{name:'Edit',exact:true}).tap();
 assert.equal(await rules.getByLabel('Rule action').inputValue(),'hold_background');
 await rules.getByRole('button',{name:'Discard draft',exact:true}).tap();
 await rules.getByRole('button',{name:'Remove',exact:true}).tap();await rules.getByRole('button',{name:'Confirm removal',exact:true}).tap();

 await rules.getByRole('button',{name:'New direction rule',exact:true}).tap();
 await rules.getByLabel('Rule name').fill('Quiet conversations');
 await rules.getByLabel('Rule action',{exact:true}).selectOption('limit_music');
 await rules.getByLabel('Music level',{exact:true}).selectOption('mute');
 assert.equal(await rules.getByLabel('Preferred template').isVisible(),false);
 
 assert.match(await rules.locator('[data-preference-preview]').innerText(),/mute background music/);
 await rules.getByRole('button',{name:'Save rule',exact:true}).tap();
 await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.chat.rules[0]?.then.kind==='limit_music');
 await rules.getByRole('button',{name:'Edit',exact:true}).tap();
 assert.equal(await rules.getByLabel('Music level',{exact:true}).inputValue(),'mute');
 await rules.getByLabel('Music level',{exact:true}).selectOption('quiet');
 
 assert.match(await rules.locator('[data-preference-preview]').innerText(),/lower background music to 35% of its saved volume/);
 await rules.getByRole('button',{name:'Save rule',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:'.cache/beta49-music-preference.png'});
 await rules.getByRole('button',{name:'Discard draft',exact:true}).tap();
 await rules.getByRole('button',{name:'Remove',exact:true}).tap();await rules.getByRole('button',{name:'Confirm removal',exact:true}).tap();
 await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.chat.rules.length===0);
 await rules.getByRole('button',{name:'New direction rule',exact:true}).tap();
 await rules.getByLabel('Rule name').fill('Quiet dialogue');
 await rules.getByLabel('Rule action',{exact:true}).selectOption('limit_effects');
 await rules.getByLabel('Effect limit',{exact:true}).selectOption('off');
 assert.equal(await rules.getByLabel('Preferred template').isVisible(),false);
 await page.evaluate(()=>{const f=(window as any).rulesFixture;f.panel.setConfig({...f.config,imageTemplates:f.config.imageTemplates.map((t:any)=>({...t,enabled:false}))});});
 
 assert.match(await rules.locator('[data-preference-preview]').innerText(),/disable one-shot effects/);
 await rules.getByRole('button',{name:'Save rule',exact:true}).tap();
 await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.chat.rules[0]?.then.kind==='limit_effects');
 await page.evaluate(()=>{const f=(window as any).rulesFixture;f.panel.setConfig(f.config);});
 await rules.getByRole('button',{name:'Edit',exact:true}).tap();
 assert.equal(await rules.getByLabel('Effect limit',{exact:true}).inputValue(),'off');
 await rules.getByLabel('Effect limit',{exact:true}).selectOption('gentle');
 
 assert.match(await rules.locator('[data-preference-preview]').innerText(),/limit one-shot effects to Gentle/);
 await rules.getByRole('button',{name:'Save rule',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:'.cache/beta48-effect-preference.png'});
 await rules.getByRole('button',{name:'Discard draft',exact:true}).tap();
 await rules.getByRole('button',{name:'Remove',exact:true}).tap();
 await rules.getByRole('button',{name:'Confirm removal',exact:true}).tap();
 await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.chat.rules.length===0);
 await rules.getByRole('button',{name:'New direction rule',exact:true}).tap();
 await rules.getByLabel('Rule name').fill('Key close-ups');
 await rules.getByLabel('Rule condition').selectOption('object');
 await rules.getByLabel('Subject name',{exact:true}).fill('black key');
 await rules.getByLabel('Preferred template').selectOption('detail');
 
 assert.match(await rules.locator('[data-preference-preview]').innerText(),/When black key is described in the picture paragraph/);
 for(const width of [320,390]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'named-subject draft fits mobile');
  const field=await rules.getByLabel('Subject name',{exact:true}).boundingBox();assert.ok(field&&field.height>=44&&field.width<=width);
 }
 await rules.getByRole('button',{name:'Save rule',exact:true}).scrollIntoViewIfNeeded();
 await page.screenshot({path:'.cache/beta47-subject-preference.png'});
 await rules.getByRole('button',{name:'Save rule',exact:true}).tap();
 await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.chat.rules[0]?.when.name==='black key');
 await rules.getByRole('button',{name:'Edit',exact:true}).tap();
 assert.equal(await rules.getByLabel('Rule condition').inputValue(),'object');
 assert.equal(await rules.getByLabel('Subject name',{exact:true}).inputValue(),'black key');
 await rules.getByLabel('Rule condition').selectOption('npc');
 await rules.getByLabel('Subject name',{exact:true}).fill('Mira');
 
 assert.match(await rules.locator('[data-preference-preview]').innerText(),/When Mira is the picture subject/);
 await rules.getByLabel('Rule condition').selectOption('place');
 await rules.getByLabel('Subject name',{exact:true}).fill('Library');
 
 assert.match(await rules.locator('[data-preference-preview]').innerText(),/At Library/);
 await rules.getByLabel('Subject name',{exact:true}).fill('  ');
 
 assert.equal(await rules.getByRole('button',{name:'Save rule',exact:true}).isDisabled(),true);
 await rules.getByRole('button',{name:'Discard draft',exact:true}).tap();
 await rules.getByRole('button',{name:'Remove',exact:true}).tap();
 await rules.getByRole('button',{name:'Confirm removal',exact:true}).tap();
 await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.chat.rules.length===0);
 await rules.getByText('Remixable starter packs',{exact:true}).tap();await rules.locator('[data-pack="two_shot"]').tap();
 await rules.getByLabel('Rule name').fill('Environment on arrival');
 await rules.getByLabel('Rule condition').selectOption('location_changed');
 await rules.getByLabel('Preferred template').selectOption('environment');
 assert.equal(await rules.getByLabel('Preferred template').inputValue(),'environment');
 assert.equal(await rules.getByRole('button',{name:'Save rule',exact:true}).isDisabled(),false);
 assert.match(await rules.locator('[data-preference-preview]').innerText(),/At a confirmed location change.*prefer Environment/s);
 await rules.getByRole('button',{name:'Save rule',exact:true}).tap();await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.chat.rules.length===1);
 assert.match(await rules.locator('[data-list]').innerText(),/prefer Environment/i);
 await rules.getByRole('button',{name:'Edit',exact:true}).tap();await rules.getByLabel('Rule name').fill('Arrival scenes');
 await rules.getByLabel('Preference scope').selectOption('user');assert.equal(await rules.getByLabel('Preference scope').inputValue(),'chat');assert.match(await rules.locator('[data-preference-status]').innerText(),/Save or discard/);
 await rules.getByRole('button',{name:'Refresh preferences',exact:true}).tap();await page.waitForFunction(()=>(window as any).rulesFixture.state.requests.at(-1).action==='list');
 assert.equal(await rules.getByLabel('Rule name').inputValue(),'Arrival scenes','refresh preserves unsaved draft');
 await rules.getByRole('button',{name:'Save rule',exact:true}).tap();await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.chat.rules[0].name==='Arrival scenes');
 await rules.getByRole('button',{name:'Turn off',exact:true}).tap();await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.chat.rules[0].enabled===false);
 await rules.getByRole('button',{name:'Remove',exact:true}).tap();assert.equal(await page.evaluate(()=>(window as any).rulesFixture.state.catalog.chat.rules.length),1,'delete needs confirmation');await rules.getByRole('button',{name:'Confirm removal',exact:true}).tap();await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.chat.rules.length===0);
 await rules.getByLabel('Preference scope').selectOption('user');await rules.locator('[data-pack="two_shot"]').tap();await rules.getByRole('button',{name:'Save rule',exact:true}).tap();await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.user.rules.length===1);
 assert.equal(await page.evaluate(()=>(window as any).rulesFixture.state.catalog.chat.rules.length),0,'account rules do not become chat rules');
 await rules.getByRole('button',{name:'Edit',exact:true}).tap();await rules.getByLabel('Preferred template').selectOption('environment');
 await page.evaluate(()=>{const f=(window as any).rulesFixture;f.panel.setConfig({...f.config,imageTemplates:f.config.imageTemplates.filter((t:any)=>t.id!=='environment')});});
 assert.equal(await rules.getByLabel('Preferred template').inputValue(),'environment','configuration refresh keeps a removed draft target visible');
 await page.evaluate(()=>{const f=(window as any).rulesFixture;f.panel.setConfig(f.config);});
 await rules.getByRole('button',{name:'Discard draft',exact:true}).tap();await rules.getByRole('button',{name:'New direction rule',exact:true}).tap();await rules.getByLabel('Rule name').fill('<script>plain title</script>');await rules.getByRole('button',{name:'Save rule',exact:true}).tap();await page.waitForFunction(()=>(window as any).rulesFixture.state.catalog.user.rules.length===2);assert.equal(await rules.locator('script').count(),0,'rule names are rendered as text');
 // A response from the previous chat must not repopulate the current scope.
 await page.evaluate(()=>{const f=(window as any).rulesFixture;f.state.hold=true;});await rules.getByRole('button',{name:'Refresh preferences',exact:true}).tap();await page.evaluate(()=>{const f=(window as any).rulesFixture;f.switchChat('chat-b');f.reply(f.state.held.pop());f.state.hold=false;});assert.match(await rules.locator('[data-list]').innerText(),/Refresh to load/);
 await rules.getByRole('button',{name:'Refresh preferences',exact:true}).tap();await page.waitForFunction(()=>(window as any).rulesFixture.state.requests.at(-1).chatId==='chat-b');
 // Check touch targets, text scaling and inherited light/dark tokens.
 for(const light of [false,true])for(const width of [320,390,768]){
  await page.setViewportSize({width,height:844});await page.evaluate(light=>{document.documentElement.style.cssText=light?'--lumiverse-text:#18212e;--lumiverse-text-muted:#46546b;--lumiverse-bg:#f6f7fa;--lumiverse-card-bg:#fff;--lumiverse-bg-elevated:#fff;--lumiverse-border:#9da7b6;--lumiverse-primary:#5044a0;':'--lumiverse-text:#eee;--lumiverse-text-muted:#bbc;--lumiverse-bg:#08090d;--lumiverse-bg-elevated:#181925;';},light);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`no overflow at ${width}`);
  const target=await rules.getByRole('button',{name:'New direction rule',exact:true}).boundingBox();assert.ok(target&&target.height>=44);
 }
 await page.setViewportSize({width:390,height:844});await rules.getByRole('button',{name:'New direction rule',exact:true}).tap();await rules.getByLabel('Rule name').tap();assert.ok(await rules.getByLabel('Rule name').evaluate(el=>(el.getRootNode() as ShadowRoot).activeElement===el),'native input receives touch focus');await rules.getByRole('button',{name:'Save rule',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:'.cache/beta40-preferences-mobile.png'});
 assert.deepEqual(await page.evaluate(()=>(window as any).rulesFixture.state.patches),[],'rules do not change global prompt configuration');assert.deepEqual(errors,[]);
 await rules.getByLabel('Rule name').fill('Uncertain save');
 await page.clock.install();await page.evaluate(()=>{(window as any).rulesFixture.state.hold=true;});await rules.getByRole('button',{name:'Save rule',exact:true}).tap();await page.clock.fastForward(16000);
 assert.match(await rules.locator('[data-preference-status]').innerText(),/Save status is unknown/);assert.equal(await rules.getByLabel('Rule name').inputValue(),'Uncertain save');assert.equal(await rules.getByRole('button',{name:'Save rule',exact:true}).isDisabled(),true,'unknown status needs refresh before another mutation');
 await page.evaluate(()=>{const f=(window as any).rulesFixture;f.reply(f.state.held.pop());f.state.hold=false;});assert.match(await rules.locator('[data-preference-status]').innerText(),/unknown/,'late response cannot replace timeout status or draft');await rules.getByRole('button',{name:'Refresh preferences',exact:true}).tap();
 assert.match(await rules.locator('[data-list]').innerText(),/Uncertain save/,'refresh verifies a late completed write without resubmitting');
 console.log('PASS mobile template preferences: preview, scoped CRUD, protected drafts, stale/unknown responses, touch focus, light/dark layout.');
}finally{await browser.close();server.stop();}
