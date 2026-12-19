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

test('order changes within the paragraph, persist events beyond the cue, and isolate swipes',()=>{
 const source=['Aleister stands by the window.', 'Aleister might change. Aleister removes his jacket. Aleister rolls up one sleeve.', 'Aleister hands Valentina the key.', 'Aleister puts on a dry coat.'];
 const base={paragraphs:4,source,proposals:[],roster:[{name:'Aleister',description:'gray eyes'},{name:'Valentina',description:'brown eyes'}],appearances:{},baseline:{name:'Aleister',identity:'strawberry-blond hair'},previousCharacter:'Aleister',previousAttire:'damp jacket over gray shirt, ring',continuity:{revision:0,characters:{},facts:{}},isPersona:()=>false,isReset:()=>false,cues:[{paragraphIndex:1,character:'Valentina',depictedThrough:'removes his jacket',attire:'burgundy wrap dress'}]};
 const timeline=resolveCueTimeline({...base,changes:[
  {subject:'Aleister',paragraphIndex:3,operation:'add',item:'dry coat',evidence:source[3]},
  {subject:'Aleister',paragraphIndex:1,operation:'remove',item:'jacket',evidence:'Aleister removes his jacket'},
  {subject:'Aleister',paragraphIndex:1,operation:'modify',item:'sleeve',value:'one rolled sleeve',evidence:'Aleister rolls up one sleeve'},
  {subject:'Aleister',paragraphIndex:2,operation:'transfer',item:'key',recipient:'Valentina',evidence:source[2]},
  {subject:'Aleister',paragraphIndex:1,operation:'replace',item:'dress',evidence:'Aleister might change.'}
 ]});
 const conflicting=resolveCueTimeline({...base,cues:[{paragraphIndex:1,character:'Aleister',depictedThrough:'might change',attire:'dry coat'}],changes:[
  {subject:'Aleister',paragraphIndex:1,operation:'remove',item:'jacket',evidence:'Aleister removes his jacket'},
  {subject:'Aleister',paragraphIndex:1,operation:'modify',item:'sleeve',value:'purple sleeve',evidence:'Aleister rolls up one sleeve'}
 ]});
 expect(conflicting.attireAt('Aleister',1)).toBe(base.previousAttire);
 expect(conflicting.attireAt('Aleister',2)).toBe('gray shirt, ring');
 expect(timeline.attireAt('Aleister',3)).toContain('dry coat');
 expect(timeline.attireAt('Aleister',1)).toBe('gray shirt, ring');
 expect(timeline.attireAt('Aleister',2)).toContain('one rolled sleeve');
 expect(timeline.heldAt('Valentina',2)).toEqual(['key']);
 expect(timeline.heldAt('Aleister',2)).toEqual([]);
 expect(timeline.heldAt('Valentina',1)).toEqual([]);
 expect(timeline.attireAt('Valentina',3)).toBe('burgundy wrap dress');
 expect(timeline.attireAt('Aleister',0)).toBe(base.previousAttire);
 expect(resolveCueTimeline(base).attireAt('Aleister',3)).toBe(base.previousAttire);
});
