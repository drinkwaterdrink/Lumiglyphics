// Browser plugin not available; use the project's Playwright fixture harness.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {readFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
console.log('Building browser fixtures');
const bundles=new Map<string,string>();
mkdirSync('.cache/model-prompt-research',{recursive:true});
for(const [name,path] of [['settings','scripts/settings-browser-fixture.ts'],['review','scripts/image-review-browser-fixture.ts']]){
 const output=`.cache/model-prompt-research/${name}-fixture.js`;
 execFileSync('bun',['build',path!,'--target','browser','--outfile',output],{windowsHide:true});bundles.set(name!,readFileSync(output,'utf8'));
}
const server=createServer((req,res)=>{
 const pathname=new URL(req.url??'/', 'http://localhost').pathname,name=pathname.includes('settings')?'settings':'review';
 res.setHeader('Content-Type',pathname.endsWith('.js')?'application/javascript':'text/html');
 res.end(pathname.endsWith('.js')?bundles.get(name):`<html><head><title>Model prompt QA</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><script type="module" src="/${name}.js"></script></body></html>`);
});
await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
const port=(server.address() as {port:number}).port;
console.log('Launching Chromium');
const browser=await chromium.launch({headless:true,timeout:20000});
console.log('Chromium launched');
try{
 await mkdir('.cache/model-prompt-research',{recursive:true});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const errors:string[]=[];page.on('pageerror',e=>{errors.push(e.message);console.error('Page error:',e.message);});
 console.log('Opening settings');
 await page.goto(`http://127.0.0.1:${port}/settings`);
 assert.equal(await page.title(),'Model prompt QA');
 const settings=page.locator('[data-vn-settings]');
 await settings.locator('[data-home-categories] [data-page-link="pictures"]').click();
 assert.equal(await settings.locator('[name="automaticImagePromptSettings"]').isChecked(),true);
 assert.equal(await settings.locator('[name="imagePromptBudget"]').isVisible(),false);
 await settings.locator('[name="imagePromptBudgetOverride"]').check();
 await settings.locator('[name="imagePromptBudget"]').fill('8000');await settings.locator('[name="imagePromptBudget"]').press('Tab');
 assert.equal(await page.evaluate(()=>(window as any).settingsFixture.config.imagePromptBudget),8000);
 await page.evaluate(()=>{const f=(window as any).settingsFixture;f.config={...f.config,imageConnectionId:'nano'};f.panel.setConfig(f.config);f.panel.setConnectionCatalog('image',{status:'ready',options:[{id:'nano',name:'Nano',provider:'nanogpt',model:'z-image-turbo',isDefault:true}]});});
 assert.match(await settings.locator('[data-prompt-profile-status]').innerText(),/1,200.*capped by provider/);
 await page.screenshot({path:'.cache/model-prompt-research/settings-mobile.png',fullPage:true});
 await settings.locator('[name="imagePromptBudgetOverride"]').uncheck();
 assert.equal(await settings.locator('[name="imagePromptBudget"]').isVisible(),false);
 await page.goto(`http://127.0.0.1:${port}/review`);
 assert.equal(await page.title(),'Model prompt QA');
 const studio=page.locator('[data-image-studio]');await page.getByRole('button',{name:'Open Art Studio',exact:true}).click();await studio.getByRole('tab',{name:'Picture',exact:true}).click();
 await studio.locator('[data-positive]').evaluate((el)=>{const d=el.closest('details');if(d)d.open=true;});
 const profile={version:1,family:'generic',maxCharacters:6000,source:'manual',manualBudget:6000,format:'description',negativeMode:'supported-or-unknown',guidance:'Preserve evidence.'};
 await page.evaluate(profile=>{const f=(window as any).imageFixture;f.turn.imageRequests[0].promptProfile=profile;f.studio.setTurn(f.turn);},profile);
 await studio.getByLabel('Positive prompt',{exact:true}).fill('x'.repeat(5000));
 assert.match(await studio.locator('[data-combined-count]').innerText(),/5,006 \/ 6,000/);
 assert.equal(await studio.locator('[data-generate]').isDisabled(),false);
 await studio.getByLabel('Positive prompt',{exact:true}).fill('x'.repeat(6000));
 assert.equal(await studio.locator('[data-generate]').isDisabled(),true);
 assert.match(await studio.locator('[data-combined-count]').innerText(),/blocked draft/);
 for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:844});
  await studio.locator('[data-combined-count]').scrollIntoViewIfNeeded();
  const box=await studio.locator('section').boundingBox();assert.ok(box&&box.width<=width);
 }
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:'.cache/model-prompt-research/review-mobile.png',fullPage:true});
 // Model output selectors are separate from raw JSON and never issue a generation.
 await page.evaluate(profile=>{const f=(window as any).imageFixture;f.turn.imageRequests[0]={...f.turn.imageRequests[0],prompt:'A quiet library.',negativePrompt:'blur',parameters:{size:'1k',aspectRatio:'9:16'},promptProfile:{...profile,output:{sizes:['1k','2k'],ratios:['1:1','9:16']},outputSource:'catalogue',outputManaged:true,outputSummary:'Requested 9:16; prepared 1k (9:16).'}};f.studio.setTurn(f.turn);},profile);
 await studio.locator('[data-prompt-actions] > summary').click();
 await studio.locator('[data-reset]').click();
 await studio.getByRole('tab',{name:'Advanced',exact:true}).click();
 await studio.locator('[data-output-options]').evaluate((el)=>{const d=el.closest('details');if(d)d.open=true;});
 if(!await studio.locator('[data-output-options]').evaluate((el:HTMLDetailsElement)=>el.open))await studio.locator('[data-output-options] > summary').click();
 await studio.getByLabel('Image size',{exact:true}).selectOption('2k');
 await studio.getByLabel('Image aspect ratio',{exact:true}).selectOption('1:1');
 let params=await studio.locator('[data-parameters]').inputValue();assert.equal(JSON.parse(params).size,'2k');assert.equal(JSON.parse(params).aspectRatio,'1:1');
 assert.equal(await studio.locator('[data-generate]').isDisabled(),false);
 await studio.locator('[data-parameters]').evaluate((el:HTMLTextAreaElement)=>{el.value=JSON.stringify({size:'8k',aspectRatio:'1:1'});el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.equal(await studio.locator('[data-generate]').isDisabled(),true);
 assert.match(await studio.locator('[data-validation]').innerText(),/Unsupported model size 8k/);
 await studio.getByLabel('Image size',{exact:true}).selectOption('1k');
 assert.equal(await studio.locator('[data-generate]').isDisabled(),false);
 await page.screenshot({path:'.cache/model-prompt-research/output-controls-mobile.png',fullPage:true});
 assert.equal(await page.evaluate(()=>(window as any).imageFixture.actions.some((a:any)=>a.type==='vn_image_review')),false,'changing sizes never generates');
 for(const theme of ['lumiverse','vaporwave-plaza','boxed-console','paper-novel','midnight-noir','yamaku-classic','literature-club','astral-glass','neon-rain','obsidian-reliquary','sumi-scroll','cobalt-blueprint','botanical-herbarium','velvet-opera']){
  await page.evaluate(theme=>(window as any).imageFixture.stage.setThemePreset(theme),theme);
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:844});await studio.locator('[data-output-size]').scrollIntoViewIfNeeded();
   const box=await studio.locator('[data-output-size]').boundingBox();assert.ok(box&&box.x>=0&&box.x+box.width<=width&&box.height>=44,`${theme} output control fits and has a touch target`);
  }
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:`.cache/model-prompt-research/output-${theme}.png`,fullPage:true});
 }

 await studio.getByRole('tab',{name:'Picture',exact:true}).click();
 await studio.locator('[data-positive]').evaluate((el)=>{const d=el.closest('details');if(d)d.open=true;});
 // Reproduce the reported 5,825 + 192 character draft and repair the edited wording.
 await page.evaluate(profile=>{const f=(window as any).imageFixture;f.turn.imageRequests[0]={...f.turn.imageRequests[0],requestId:'oversized',prompt:'x'.repeat(5825),negativePrompt:'y'.repeat(192),promptProfile:{...profile,maxCharacters:3000},parameters:{seed:12}};f.studio.setTurn(f.turn);},profile);
 await studio.getByLabel('Positive prompt',{exact:true}).fill('Edited cast appearance. '+'x'.repeat(5801));
 if(!await studio.locator('[data-prompt-actions]').evaluate((el:HTMLDetailsElement)=>el.open))await studio.locator('[data-prompt-actions]>summary').click();
 assert.equal(await studio.locator('[data-regenerate-prompt]').innerText(),'Fit to budget');
 const beforeFit=await page.evaluate(()=>(window as any).imageFixture.actions.length);
 await studio.getByRole('button',{name:'Fit to budget',exact:true}).click();
 const fittedPrompt=await studio.getByLabel('Positive prompt',{exact:true}).inputValue(),fittedNegative=await studio.getByLabel('Negative prompt',{exact:true}).inputValue();
 assert.ok(fittedPrompt.length+fittedNegative.length<=3000,'local fit meets the combined budget');assert.ok(fittedPrompt.startsWith('Edited cast appearance.'));
 assert.equal(await page.evaluate(()=>(window as any).imageFixture.actions.length),beforeFit,'local Fit does not spend text or image calls');
 // A separate explicit rewrite carries the selected fitted draft and settings.
 await studio.locator('[data-regenerate-prompt]').click();
 const repair=await page.evaluate(()=>(window as any).imageFixture.actions.at(-1));
 assert.equal(repair.type,'vn_regenerate_image_prompt');assert.equal(repair.edits.prompt,fittedPrompt);assert.equal(repair.edits.negativePrompt,fittedNegative);assert.equal(repair.edits.parameters.seed,12);
 await page.evaluate(()=>(window as any).imageFixture.studio.showError('Prompt repair failed after two attempts: The writer returned 3,511 combined characters; the limit is 3,000. Your previous draft is retained.'));
 assert.equal(await studio.locator('[data-regenerate-prompt]').isEnabled(),true);
 assert.ok((await studio.getByLabel('Positive prompt',{exact:true}).inputValue()).startsWith('Edited cast appearance.'));
 await studio.locator('[data-notice]').scrollIntoViewIfNeeded();await page.screenshot({path:'.cache/model-prompt-research/prompt-repair-mobile.png',fullPage:true});
 await studio.getByRole('button',{name:'Dismiss image prompt notice',exact:true}).click();
 const before=await page.evaluate(()=>(window as any).imageFixture.actions.length);
 await studio.locator('[data-parameters]').evaluate((el:HTMLTextAreaElement)=>{el.value='{invalid';el.dispatchEvent(new Event('input',{bubbles:true}));});
 if(!await studio.locator('[data-prompt-actions]').evaluate((el:HTMLDetailsElement)=>el.open))await studio.locator('[data-prompt-actions]>summary').click();
 await studio.locator('[data-regenerate-prompt]').click();
 assert.equal(await page.evaluate(()=>(window as any).imageFixture.actions.length),before,'invalid JSON never starts repair or leaves it busy');
 assert.equal(await studio.locator('[data-regenerate-prompt]').isEnabled(),true);
 await studio.locator('[data-parameters]').evaluate((el:HTMLTextAreaElement)=>{el.value='{"seed":12}';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.evaluate(()=>{const f=(window as any).imageFixture;f.turn.imageRequests[0].state='cancelled';f.turn.assets[0].status='failed';f.studio.setTurn(f.turn);});
 if(await studio.locator('[data-live-editor-wrap]').isHidden())await studio.locator('[data-live-expand]').click();
 if(!await studio.locator('[data-prompt-actions]').evaluate((el:HTMLDetailsElement)=>el.open))await studio.locator('[data-prompt-actions]>summary').click();
 await studio.locator('[data-regenerate-prompt]').click();
 const replacement=await page.evaluate(()=>(window as any).imageFixture.actions.at(-1));assert.equal(replacement.type,'vn_prepare_image');assert.equal(replacement.regeneratePrompt,true);assert.ok(replacement.edits.prompt.startsWith('Edited cast appearance.'));
 assert.equal(await page.evaluate(()=>(window as any).imageFixture.actions.some((a:any)=>a.type==='vn_image_review')),false,'repair stays separate from image approval');
 // A failed automatic Z-Image fit explains why the original draft was retained.
 await page.evaluate(profile=>{const f=(window as any).imageFixture;f.turn.imageRequests[0]={...f.turn.imageRequests[0],requestId:'z-image-blocked',state:'review',prompt:'x'.repeat(2796),negativePrompt:'y'.repeat(118),promptAdaptationError:'Automatic model adaptation could not finish. Your complete draft is retained.',promptProfile:{...profile,family:'z-image',source:'live',maxCharacters:1200,negativeMode:'positive-only'},parameters:{size:'720*1280'}};f.studio.setTurn(f.turn);},profile);
 assert.match(await studio.locator('[data-combined-count]').innerText(),/2,914 \/ 1,200/);
 assert.match(await studio.locator('[data-validation]').innerText(),/Automatic model adaptation could not finish/);
 assert.equal(await studio.locator('[data-generate]').isDisabled(),true);
 assert.equal(await studio.locator('[data-studio-footer] [data-regenerate-prompt]').isVisible(),true,'repair is always reachable outside collapsed tools');
 assert.equal(await studio.locator('[data-queue-retry]').isVisible(),false,'quick image retry is not offered in place of prompt repair');
 await page.screenshot({path:'.cache/model-prompt-research/z-image-repair-primary-mobile.png',fullPage:true});
 await studio.getByLabel('Positive prompt',{exact:true}).fill('One silver-haired traveller waits at the station in natural daylight.');
 await studio.getByLabel('Negative prompt',{exact:true}).fill('');
 assert.equal(await studio.locator('[data-validation]').isVisible(),false);
 assert.equal(await studio.locator('[data-generate]').isDisabled(),false);
 assert.equal(await studio.locator('[data-studio-footer] [data-regenerate-prompt]').count(),0,'ordinary rewrite returns to prompt tools after repair');
 await page.screenshot({path:'.cache/model-prompt-research/z-image-fitted-mobile.png',fullPage:true});
 await page.evaluate(()=>{const f=(window as any).imageFixture;f.studio.setConfig(f.config);});
 await studio.getByRole('tab',{name:'Picture',exact:true}).click();
 await studio.locator('[data-template]').evaluate((el:HTMLSelectElement)=>{const d=el.closest('details');if(d)d.open=true;});
 await studio.locator('[data-template]').selectOption('environment');
 await studio.locator('[data-use-template]').click();
 if(await studio.locator('[data-template-confirm]').isVisible())await studio.locator('[data-replace]').click();
 await page.evaluate(()=>(window as any).imageFixture.studio.showError('Template preparation failed. Your previous draft is retained.'));
 assert.equal(await studio.locator('[data-use-template]').isEnabled(),true,'a failed template rebuild releases its busy controls');
 assert.equal(await studio.getByLabel('Positive prompt',{exact:true}).inputValue(),'One silver-haired traveller waits at the station in natural daylight.');
 assert.deepEqual(errors,[]);console.log('Model prompt browser QA passed: budget persistence, provider cap, frozen review counts, blocked drafts, Z-Image failure recovery and responsive layout.');
}finally{await browser.close();server.close();}
