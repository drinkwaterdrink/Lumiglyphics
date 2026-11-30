import { expect, test } from 'bun:test';
import { availableInteractionVerbs, buildInteractionDraft, hasSteeringNote, mergeInteractionDraft, STORY_STEERING_CHIPS, toggleSteeringNote } from './scene-interactions.js';
import type { PresentationSnapshot } from './presentation-entities.js';
const key={chatId:'chat',assistantMessageId:'m1',swipeId:0,sourceFingerprint:'12345678',revision:0};
const npc={id:'n',kind:'npc' as const,name:'Mira',aliases:[],firstParagraph:0,facts:[]};
const snapshot={at:{key,paragraphIndex:0},entities:[npc],stateByEntity:{},presentEntityIds:['n'],locationId:null,speakerEntityId:null,drawableEntityId:null} as PresentationSnapshot;
test('actions create editable intentions without private facts or claimed outcomes',()=>{
 expect(availableInteractionVerbs(npc,snapshot)).toEqual(['ask','approach','custom']);
 const draft=buildInteractionDraft(npc,'ask',snapshot)!;
 expect(draft.text).toBe('I ask Mira about ');
 expect(draft.key).toEqual(key);
 expect(buildInteractionDraft({...npc,kind:'object'},'use',{...snapshot,entities:[{...npc,kind:'object'}]})).toBeNull();
});
test('absent, elsewhere, future and unknown entities cannot acquire proximity actions',()=>{
 expect(availableInteractionVerbs(npc,{...snapshot,stateByEntity:{n:{presence:'absent'}}})).toEqual(['custom']);
 expect(availableInteractionVerbs(npc,{...snapshot,presentEntityIds:[]})).toEqual(['custom']);
 expect(availableInteractionVerbs(npc,{...snapshot,entities:[{...npc,firstParagraph:1}]})).toEqual([]);
 const place={...npc,id:'p',kind:'place' as const,name:'Far away'};
 expect(availableInteractionVerbs(npc,{...snapshot,entities:[npc,place],locationId:'here',stateByEntity:{n:{location:'p'}}})).toEqual(['custom']);
 expect(availableInteractionVerbs({...npc,id:'other'},snapshot)).toEqual([]);
});
test('insert preserves a typed reply and replace is explicit',()=>{
 expect(mergeInteractionDraft('My reply','I examine the key.','insert')).toBe('My reply\n\nI examine the key.');
 expect(mergeInteractionDraft('My reply','I examine the key.','replace')).toBe('I examine the key.');
 expect(mergeInteractionDraft('My reply',' ','replace')).toBeNull();
});
test('story steering chips toggle visible director notes in the draft cleanly',()=>{
 expect(STORY_STEERING_CHIPS.length).toBeGreaterThanOrEqual(4);
 const slow = STORY_STEERING_CHIPS[0]!.note;
 const sensory = STORY_STEERING_CHIPS[2]!.note;
 const added = toggleSteeringNote('I open the cedar door.', slow);
 expect(added).toBe(`I open the cedar door.\n\n${slow}`);
 expect(hasSteeringNote(added, slow)).toBe(true);
 const both = toggleSteeringNote(added, sensory);
 expect(hasSteeringNote(both, slow)).toBe(true);
 expect(hasSteeringNote(both, sensory)).toBe(true);
 const removedFirst = toggleSteeringNote(both, slow);
 expect(hasSteeringNote(removedFirst, slow)).toBe(false);
 expect(hasSteeringNote(removedFirst, sensory)).toBe(true);
 expect(removedFirst).toContain('I open the cedar door.');
 const backToBase = toggleSteeringNote(removedFirst, sensory);
 expect(backToBase).toBe('I open the cedar door.');
});
