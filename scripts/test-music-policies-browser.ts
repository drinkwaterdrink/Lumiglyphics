import {chromium} from 'playwright';import assert from 'node:assert/strict';
import {browserFixtureServer} from './browser-fixture-server.ts';
const server=await browserFixtureServer('scripts/music-policies-fixture.ts');
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(`http://127.0.0.1:${server.port}`);
 const initial=await page.evaluate(()=>{const f=(window as any).hostFixture;f.config.bgmVolume=.8;const view=f.turn('A',0,{musicLimits:['mute','quiet',null,null,null,null],audioCues:[{paragraphIndex:0,bgm:'theme',sfx:'bell',sfxUrl:'blob:fixture-bell'}]});f.state(view);f.open();f.state(view);return (window as any).musicFixture;});
 assert.ok(initial.calls.some((c:any)=>c.kind==='bgm'&&c.factor===0&&c.volume===.8),'opening cue receives mute before playback');assert.ok(initial.calls.some((c:any)=>c.kind==='sfx'&&c.volume===.8),'sound effects retain their own volume');
 const forward=await page.evaluate(()=>{const f=(window as any).hostFixture,m=(window as any).musicFixture;const count=m.calls.filter((c:any)=>c.kind==='bgm').length;f.stage().advance();const quiet=m.factor;f.stage().advance();return {quiet,normal:m.factor,count,after:m.calls.filter((c:any)=>c.kind==='bgm').length};});
 assert.equal(forward.quiet,.35);assert.equal(forward.normal,1);assert.equal(forward.count,forward.after,'paragraphs without cues only change gain, never restart music');
 const previous=await page.evaluate(()=>{const f=(window as any).hostFixture,m=(window as any).musicFixture;const before=m.calls.filter((c:any)=>c.kind==='bgm').length;f.stage().previous();return {factor:m.factor,before,after:m.calls.filter((c:any)=>c.kind==='bgm').length};});
 assert.equal(previous.factor,.35);
 assert.equal(previous.after,previous.before,'backward navigation changes gain without restarting the same track');
 const changed=await page.evaluate(()=>{const f=(window as any).hostFixture,m=(window as any).musicFixture;f.receive({type:'vn_config',config:{...f.config,bgmVolume:0}});const muted=m.calls.at(-1);f.changeChat('B');f.state(f.turn('B'));return {muted,factor:m.factor};});assert.equal(changed.muted.volume,0);assert.equal(changed.muted.factor,.35);assert.equal(changed.factor,1,'another chat cannot inherit the previous cap');
 await page.getByRole('button',{name:'Back to Lumiverse chat',exact:true}).click();assert.deepEqual(errors,[]);console.log('PASS music policies: cue-free forward and backward gain, live global mute, SFX isolation, chat reset and close.');
}finally{await browser.close();await server.stop();}
