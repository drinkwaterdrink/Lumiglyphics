import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {browserFixtureServer} from './browser-fixture-server.ts';
const server=await browserFixtureServer('scripts/host-lifecycle-fixture.ts');
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(5000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(`http://127.0.0.1:${server.port}`);
 await page.evaluate(()=>{
  const f=(window as any).hostFixture,t=f.turn();
  t.assets=[{jobId:'job',cueId:'cue',paragraphIndex:0,status:'generating'}];
  t.imageRequests=[{requestId:'r',jobId:'job',paragraphIndex:0,state:'review',prompt:'portrait',negativePrompt:'',model:'model',provider:'provider',connectionId:'c',parameters:{},referenceSummary:'none',createdAt:'now'}];
  f.current=t;f.state(t);f.open();f.state(t);
 });
 const badge=page.locator('[data-vn-badge-kind=image]');
 assert.match(await badge.innerText(),/1 needs review/);
 assert.equal(await page.evaluate(()=>(window as any).hostFixture.stage().getState().assetProgress.busy),false);
 assert.equal(await badge.locator('[data-vn-badge-icon]').getAttribute('data-vn-badge-icon'),'image','held review does not animate a generation spinner');
 const before=await page.evaluate(()=>(window as any).hostFixture.sent.length);
 await badge.click();
 const quick=page.getByRole('dialog',{name:'Review pictures',exact:true});
 for (const [width,height] of [[360,740],[1440,900]] as const) {
  await page.setViewportSize({width,height});
  const bounds=await quick.boundingBox();
  assert.ok(bounds&&bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width&&bounds.y+bounds.height<=height);
 }
 await page.setViewportSize({width:390,height:844});
 assert.equal(await quick.getByLabel('Positive prompt',{exact:true}).inputValue(),'portrait');
 assert.equal(await page.evaluate(()=>(window as any).hostFixture.sent.length),before,'opening review sends no request');
 await quick.getByLabel('Positive prompt',{exact:true}).fill('A quick edit');
 await quick.getByRole('button',{name:'Preview edits',exact:true}).click();
 const reviewCalls=()=>page.evaluate(()=>(window as any).hostFixture.sent.filter((entry:any)=>entry.type==='vn_image_review'));
 assert.deepEqual((await reviewCalls()).map((entry:any)=>[entry.action,entry.requestId,entry.edits?.prompt]),[['preview','r','A quick edit']]);
 await page.evaluate(()=>(window as any).hostFixture.receive({type:'vn_error',operation:'vn_image_review',chatId:'A',error:'Fixture rejected the edit'}));
 assert.equal(await quick.getByLabel('Positive prompt',{exact:true}).inputValue(),'A quick edit');
 assert.match(await quick.getByRole('status').innerText(),/rejected the edit/);
 await quick.getByRole('button',{name:'Preview edits',exact:true}).click();
 await page.evaluate(()=>{
  const f=(window as any).hostFixture, original=f.current.imageRequests[0];
  f.current.imageRequests=[{...original,state:'cancelled'},{...original,requestId:'validated',prompt:'Validated edit'}];
  f.receive({type:'vn_image_requests',chatId:'A',messageId:'m',sourceFingerprint:f.current.sourceFingerprint,requests:f.current.imageRequests});
 });
 assert.equal(await quick.getByLabel('Positive prompt',{exact:true}).inputValue(),'Validated edit');
 assert.equal((await reviewCalls()).some((entry:any)=>entry.action==='generate'),false);
 await page.keyboard.press('Escape');
 assert.equal(await quick.isVisible(),false);
 assert.equal(await badge.evaluate(el=>el.getRootNode().activeElement===el),true,'closing review restores focus to the reader badge');
 await badge.click();
 await quick.getByLabel('Positive prompt',{exact:true}).fill('Draft shared with Art Studio');
 await quick.getByRole('button',{name:'Open in Art Studio',exact:true}).click();
 assert.ok(await page.locator('[data-image-studio] section').isVisible());
 const studio=page.locator('[data-image-studio]');
 const expandWords=async()=>{
   await studio.locator('[data-tab=picture]').click();
   const expand=studio.locator('[data-live-expand]');
   if(await expand.isVisible() && (await expand.innerText()).includes('Expand')) await expand.click();
 };
 await expandWords();
 assert.equal(await studio.getByLabel('Positive prompt',{exact:true}).inputValue(),'Draft shared with Art Studio');
 await studio.getByLabel('Positive prompt',{exact:true}).fill('My edited portrait');
 await studio.locator('[data-prompt-actions] summary').click();
 await studio.getByRole('button',{name:'Rewrite prompt',exact:true}).click();
 assert.match(await badge.innerText(),/1 rewriting prompt/);
 assert.equal(await page.locator('[data-reader-attention]').isVisible(),false,'busy text work is not advertised as an actionable review');
 assert.equal(await page.evaluate(()=>(window as any).hostFixture.stage().getState().assetProgress.busy),true);
 await page.locator('[data-workspace-close]').click();
 assert.match(await badge.innerText(),/1 rewriting prompt/,'closing review does not pretend background text work finished');
 for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:844});
  const bounds=await badge.boundingBox();assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=width+1,'operation badge stays within the viewport');
  const launcher=await page.getByRole('button',{name:'Open Art Studio',exact:true}).boundingBox();
  assert.ok(bounds&&launcher&&(bounds.x+bounds.width<=launcher.x||bounds.y>=launcher.y+launcher.height||bounds.y+bounds.height<=launcher.y),'progress never covers the prompt launcher');
  if(width===320)await page.screenshot({path:'.cache/browser-fixtures/reader-rewriting-narrow.png'});
 }
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:'.cache/browser-fixtures/reader-rewriting-progress.png'});
 await badge.click();
 assert.equal(await studio.getByLabel('Positive prompt',{exact:true}).inputValue(),'My edited portrait');
 await page.evaluate(()=>(window as any).hostFixture.receive({type:'vn_error',operation:'vn_regenerate_image_prompt',chatId:'A',error:'Fixture writer failed'}));
 assert.match(await badge.innerText(),/1 needs review/);
 assert.equal(await page.evaluate(()=>(window as any).hostFixture.stage().getState().assetProgress.busy),false,'writer failure clears local activity');
 assert.equal(await studio.getByLabel('Positive prompt',{exact:true}).inputValue(),'My edited portrait','failed rewrite keeps the local draft');
 await studio.locator('[data-tab=picture]').click();

 await studio.getByLabel('Picture template',{exact:true}).selectOption('environment');
 await studio.getByRole('button',{name:'Use template',exact:true}).click();
 if(await studio.locator('[data-template-confirm]').isVisible())await studio.getByRole('button',{name:'Replace with template',exact:true}).click();
 assert.match(await badge.innerText(),/1 applying template/);
 await page.evaluate(()=>{const f=(window as any).hostFixture;const last=f.current.imageRequests.at(-1);f.current.imageRequests=[{...last,state:'cancelled'},{...last,requestId:'new-preview',state:'review',prompt:'An empty library.'}];f.receive({type:'vn_image_requests',chatId:'A',messageId:'m',sourceFingerprint:f.current.sourceFingerprint,requests:f.current.imageRequests});});
 assert.match(await badge.innerText(),/1 needs review/,'new preview clears the old template operation');
 assert.equal(await page.evaluate(()=>(window as any).hostFixture.stage().getState().assetProgress.busy),false);
 await page.locator('[data-workspace-close]').click();
 await badge.click();
 await quick.getByRole('button',{name:'Approve & generate',exact:true}).click();
 assert.deepEqual((await reviewCalls()).slice(-1).map((entry:any)=>[entry.action,entry.requestId,entry.edits]),[['generate','new-preview',undefined]]);
 await page.evaluate(()=>{const f=(window as any).hostFixture;f.receive({type:'vn_image_requests',chatId:'A',messageId:'m',sourceFingerprint:f.current.sourceFingerprint,requests:f.current.imageRequests.map((r:any)=>({...r,state:'approved'}))});});
 await quick.getByRole('button',{name:'Close',exact:true}).click();
 assert.match(await badge.innerText(),/1 generating/,'review updates refresh reader status');
 await page.evaluate(()=>{const f=(window as any).hostFixture;f.receive({type:'vn_asset',chatId:'A',messageId:'m',asset:{...f.current.assets[0],status:'failed'}});f.receive({type:'vn_image_retry_queue',queue:{...f.current,activeJobId:null,jobIds:['job']}});});
 assert.match(await badge.innerText(),/1 retry queued/);
 await page.evaluate(()=>{const f=(window as any).hostFixture;f.receive({type:'vn_image_retry_queue',queue:{...f.current,revision:99,activeJobId:'job',jobIds:[]}});});
 assert.match(await badge.innerText(),/1 retry queued/,'stale queue cannot override current reader');
 await page.screenshot({path:'.cache/browser-fixtures/reader-picture-status.png'});
 await page.evaluate(()=>{const f=(window as any).hostFixture;const t=f.turn('A',1);t.assets=[{jobId:'job',cueId:'cue',paragraphIndex:0,status:'failed'}];t.imageRequests=[{...f.current.imageRequests.at(-1),requestId:'failed-request',state:'approved'}];f.current=t;f.state(t);});
 await page.getByRole('button',{name:'Open Art Studio',exact:true}).click();
 await expandWords();
 await studio.getByLabel('Positive prompt',{exact:true}).fill('An edited recovery portrait');
 await studio.getByRole('button',{name:'Prepare edited preview',exact:true}).click();
 assert.match(await badge.innerText(),/1 preparing/);
 await page.evaluate(()=>{const f=(window as any).hostFixture;f.receive({type:'vn_asset',chatId:'A',messageId:'m',sourceFingerprint:f.current.sourceFingerprint,revision:1,asset:{...f.current.assets[0]}});});
 assert.match(await badge.innerText(),/1 preparing/,'rebroadcast of the old failure cannot finish a new preparation');
 await page.evaluate(()=>(window as any).hostFixture.receive({type:'vn_error',operation:'vn_prepare_image',chatId:'A',error:'Fixture preparation failed'}));
 assert.equal(await page.evaluate(()=>(window as any).hostFixture.stage().getState().assetProgress),null,'preparation error clears activity');
 await studio.getByRole('button',{name:'Prepare edited preview',exact:true}).click();
 await page.evaluate(()=>{const f=(window as any).hostFixture;f.current.imageRequests=[{...f.current.imageRequests[0],state:'cancelled'},{...f.current.imageRequests[0],requestId:'prepared-preview',state:'review'}];f.receive({type:'vn_image_requests',chatId:'A',messageId:'m',sourceFingerprint:f.current.sourceFingerprint,requests:f.current.imageRequests});});
 assert.match(await badge.innerText(),/1 needs review/,'new request acknowledges replacement preparation');
 await studio.getByRole('button',{name:'Rewrite prompt',exact:true}).click();
 assert.match(await badge.innerText(),/1 rewriting prompt/);
 await page.evaluate(()=>{const f=(window as any).hostFixture;f.changeChat('B');const t=f.turn('B',1);t.assets=[{jobId:'job',cueId:'cue',paragraphIndex:0,status:'generating'}];t.imageRequests=[{...f.current.imageRequests.at(-1),requestId:'other-chat',state:'review',prompt:'Other chat draft'}];f.state(t,'B');});
 assert.match(await badge.innerText(),/1 needs review/,'another chat cannot inherit a local rewrite for the same job ID');
 assert.equal(await page.evaluate(()=>(window as any).hostFixture.stage().getState().assetProgress.busy),false);
 await badge.click();
 await quick.getByRole('button',{name:'Skip picture',exact:true}).click();
 assert.deepEqual((await reviewCalls()).slice(-1).map((entry:any)=>[entry.action,entry.requestId,entry.edits]),[['skip','other-chat',undefined]]);

 // 6-picture held queue: Approve & show next + Art Studio Needs attention + Approve selected (excluding edited draft)
 for (const [width, height] of [[360, 740], [1440, 900]] as const) {
  await page.setViewportSize({ width, height });
  await page.evaluate((vpWidth) => {
   const f = (window as any).hostFixture;
   f.changeChat(`batch-${vpWidth}`);
   const t = f.turn(`batch-${vpWidth}`, 1);
   t.paragraphs = [1, 2, 3, 4, 5, 6].map((n) => `Passage ${n}`);
   t.assets = [1, 2, 3, 4, 5, 6].map((n) => ({ jobId: `job-${n}`, cueId: `cue-${n}`, paragraphIndex: n - 1, status: 'generating' }));
   t.imageRequests = [1, 2, 3, 4, 5, 6].map((n) => ({
    requestId: `req-${n}`,
    jobId: `job-${n}`,
    paragraphIndex: n - 1,
    state: 'review',
    prompt: `Prompt for picture ${n}`,
    negativePrompt: '',
    model: 'model-a',
    provider: 'nanogpt',
    connectionId: 'c',
    parameters: { aspectRatio: '16:9' },
    referenceSummary: 'none',
    createdAt: 'now',
   }));
   f.current = t;
   f.state(t);
  }, width);
  await badge.click();
  assert.equal(await quick.getByRole('button', { name: 'Approve & show next', exact: true }).isVisible(), true);
  const beforeNext = (await reviewCalls()).length;
  await quick.getByRole('button', { name: 'Approve & show next', exact: true }).click();
  const afterNext = await reviewCalls();
  assert.equal(afterNext.length, beforeNext + 1);
  assert.deepEqual([afterNext.at(-1).action, afterNext.at(-1).jobId, afterNext.at(-1).requestId], ['generate', 'job-1', 'req-1']);
  assert.equal(await quick.locator('select').inputValue(), 'job-2');
  await quick.getByRole('button', { name: 'Open in Art Studio', exact: true }).click();
  await expandWords();
  await studio.locator('[data-tab=picture]').click();
  await studio.locator('[data-strip-pick="job-3"]').click();
  await studio.getByLabel('Positive prompt', { exact: true }).fill('Edited draft for job-3');
  await studio.locator('[data-tab=scene]').click();
  assert.equal(await studio.locator('[data-edited-excluded="job-3"]').isVisible(), true, 'edited draft is excluded from unedited batch selection');
  await studio.locator('[data-select-picture="job-2"]').check();
  await studio.locator('[data-select-picture="job-5"]').check();
  assert.match(await studio.locator('[data-approve-selected]').innerText(), /Approve selected \(2\)/);
  await studio.locator('[data-approve-selected]').click();
  const batchDialog = page.locator('[data-batch-review-sheet] dialog');
  assert.equal(await batchDialog.isVisible(), true);
  const batchBox = await batchDialog.boundingBox();
  assert.ok(batchBox && batchBox.x >= 0 && batchBox.y >= 0 && batchBox.x + batchBox.width <= width + 1 && batchBox.y + batchBox.height <= height + 1, `batch sheet fits ${width}x${height}`);
  assert.match(await batchDialog.locator('[data-batch-summary]').innerText(), /Selected: 2 pictures · Upper bound: up to 2 new image calls · 1 edited draft excluded/);
  const beforeBatch = (await reviewCalls()).length;
  await batchDialog.locator('[data-confirm-batch-approve]').click();
  const afterBatch = (await reviewCalls()).slice(beforeBatch);
  assert.deepEqual(afterBatch.map((e: any) => [e.action, e.jobId, e.requestId]), [
   ['generate', 'job-2', 'req-2'],
   ['generate', 'job-5', 'req-5'],
  ]);
  await studio.locator('[data-tab=picture]').click();
  await studio.locator('[data-strip-pick="job-3"]').click();
  assert.equal(await studio.getByLabel('Positive prompt', { exact: true }).inputValue(), 'Edited draft for job-3');
  await page.locator('[data-workspace-close]').click();
 }

 // Contextual Settings link from Voice Reader preserves dirty Advanced draft and returns focus on Back
 await page.setViewportSize({ width: 360, height: 740 });
 await page.locator('[data-aperture-open]').click();
 await page.locator('[data-aperture-route="settings"]').click();
 const settings = page.locator('[data-vn-settings]');
 await page.evaluate(() => {
  const s = (window as any).hostFixture;
  s.stage().workspace.onSettingsPage?.('css');
 });
 await settings.locator('[name="customCss"]').fill('/* dirty draft */');
 await page.locator('[data-workspace-close]').click();
 await page.locator('[data-action="voice-toggle"]').click();
 const speechDock = page.locator('.vn-speech-dock');
 assert.match(await speechDock.locator('[data-speech-prerequisite]').innerText(), /Needs setup · Select Gemini audio tags/);
 await speechDock.locator('[data-speech-delivery-link]').click();
 await settings.locator('[data-speech-field="delivery-mode"]').waitFor();
 assert.equal(await settings.locator('[data-speech-field="delivery-mode"]').evaluate((el) => el.getRootNode().activeElement === el), true);
 assert.equal(await settings.locator('[name="customCss"]').inputValue(), '/* dirty draft */', 'contextual jump preserves dirty Advanced draft');
 await page.locator('[data-workspace-back]').click();
 assert.equal(await speechDock.isVisible(), true, 'Back returns to Voice Reader');
 assert.deepEqual(errors,[]);
 console.log('Reader picture status: held reviews, 6-picture batch review, Approve & show next, contextual Settings links, and scoped retry queues passed.');
}finally{await browser.close();await server.stop();}
