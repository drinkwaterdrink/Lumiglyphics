import {expect,test} from 'bun:test';
import {resumeCardModel} from './resume-card.js';
import type {TurnView} from '../../protocol.js';
const turn={chatId:'c',messageId:'m',swipeId:0,sourceFingerprint:'abcdef12345678',revision:3,status:'ready',paragraphs:['Previously revealed','Current unseen','Future secret'],speaker:'Mira',location:'Cafe'} as TurnView;
const saved={version:1,key:{chatId:'c',assistantMessageId:'m',swipeId:0,sourceFingerprint:'abcdef12345678',revision:2},paragraphIndex:1};
test('resume uses the previous revealed excerpt and exact recorded cursor',()=>{
 const card=resumeCardModel(saved,turn)!;expect(card.paragraphIndex).toBe(1);expect(card.excerpt).toBe('Previously revealed');expect(card.speaker).toBe('Mira');expect(card.location).toBe('Cafe');expect(JSON.stringify(card)).not.toContain('Current unseen');expect(JSON.stringify(card)).not.toContain('Future secret');
});
test('stale, future, empty and unavailable cursors cannot create a resume card',()=>{
 for(const next of [{...turn,swipeId:1},{...turn,sourceFingerprint:'edit'},{...turn,chatId:'other'},{...turn,revision:1},{...turn,status:'planning'},{...turn,paragraphs:[]}])expect(resumeCardModel(saved,next as TurnView)).toBeNull();
 expect(resumeCardModel({...saved,paragraphIndex:0},turn)).toBeNull();expect(resumeCardModel({...saved,paragraphIndex:90},turn)).toBeNull();expect(resumeCardModel({bad:true},turn)).toBeNull();
});
test('resume shows the location at the excerpt and excludes the next scene',()=>{
 const next={...turn,paragraphs:['Station','Apartment','Current unseen'],sceneLocations:[{paragraphIndex:0,location:'Station'},{paragraphIndex:1,location:'Apartment'},{paragraphIndex:2,location:'Future location'}]};
 expect(resumeCardModel({...saved,paragraphIndex:2},next)).toMatchObject({excerpt:'Apartment',location:'Apartment',paragraphIndex:2});
 const catchUp=resumeCardModel({...saved,paragraphIndex:2},next)!;
 expect(catchUp.earlierPassages).toEqual([{number:1,text:'Station'}]);
 expect(JSON.stringify(catchUp)).not.toContain('Current unseen');
});
test('excerpt is bounded plain text and cannot include an injected element',()=>{const card=resumeCardModel(saved,{...turn,paragraphs:['<script>secret()</script><b>Read</b> '+ 'a'.repeat(1000),'Current']})!;expect(card.excerpt.length).toBeLessThanOrEqual(240);expect(card.excerpt).not.toContain('<');expect(card.excerpt).not.toContain('secret');});

test('resumeCardModel returns null at paragraph 0 by default, and returns an opening-beat card on long hiatus when opted in', () => {
  const atZero = { ...saved, paragraphIndex: 0 };
  expect(resumeCardModel(atZero, turn)).toBeNull();
  const hiatusCard = resumeCardModel(atZero, turn, { allowOpeningBeatOnHiatus: true, isLongHiatus: true });
  expect(hiatusCard).not.toBeNull();
  expect(hiatusCard!.paragraphIndex).toBe(0);
  expect(hiatusCard!.speaker).toBeTruthy();
});
