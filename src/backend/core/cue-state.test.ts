import {expect,test} from 'bun:test';
import {resolveCueTimeline} from './cue-state.js';

test('wardrobe is bounded by the depicted paragraph even for a supporting character or player',()=>{
 const timeline=resolveCueTimeline({
  paragraphs:5, proposals:[], roster:[], appearances:{}, previousCharacter:'Valentina', previousAttire:'burgundy wrap dress',
  baseline:{name:'Valentina',identity:'dark hair'}, continuity:{revision:0,characters:{},facts:{}},
  isPersona:name=>name==='Player',isReset:text=>text==='reset',
  cues:[
   {paragraphIndex:1,character:'Aleister',attire:'damp jacket over gray shirt, ring'},
   {paragraphIndex:2,character:'Player',attire:'blue coat'},
   {paragraphIndex:3,character:'Aleister',attire:'gray shirt, one rolled sleeve, ring'},
   {paragraphIndex:4,character:'Aleister',attire:'dry coat, ring'}
  ]
 });
 expect([4,0,3,2].map(i=>timeline.attireAt('Aleister',i))).toEqual(['dry coat, ring',null,'gray shirt, one rolled sleeve, ring','damp jacket over gray shirt, ring']);
 expect(timeline.attireAt('Player',2)).toBe('blue coat');
 expect(timeline.attireAt('Valentina',4)).toBe('burgundy wrap dress');
 expect(timeline.snapshots[2]?.character).toBe('Aleister');
});
