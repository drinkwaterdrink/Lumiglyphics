import {test,expect} from 'bun:test';
import {filterStrictStoryDocuments,isIdiomaticDocumentMention,normalizeStoryDocuments,senseDocumentsDeterministically,validateStoryDocuments,visibleStoryDocuments} from './story-documents.js';
const paragraphs=[{text:'The sealed letter lies on the desk.'},{text:'The sealed letter reads: Meet me at dawn.'},{text:'The sealed letter continues: Bring the blue key.'}];
const proposal={name:'sealed letter',kind:'letter',paragraphIndex:0,sections:[{paragraphIndex:1,text:'Meet me at dawn.',evidence:paragraphs[1]!.text},{paragraphIndex:2,text:'Bring the blue key.',evidence:paragraphs[2]!.text}]};
test('literal document passages preserve exact text and reveal incrementally',()=>{
 const docs=normalizeStoryDocuments([proposal],paragraphs);
 expect(docs).toHaveLength(1);
 expect(visibleStoryDocuments(docs,0)[0]?.sections).toEqual([]);
 expect(visibleStoryDocuments(docs,1)[0]?.sections.map(s=>s.text)).toEqual(['Meet me at dawn.']);
 expect(visibleStoryDocuments(docs,2)[0]?.sections).toHaveLength(2);
 expect(visibleStoryDocuments(docs,1)[0]?.sections).toHaveLength(1);
 expect(visibleStoryDocuments(docs,-1)).toEqual([]);
});
test('invented, unclassified, earlier and ambiguous contents fail closed',()=>{
 expect(normalizeStoryDocuments([{...proposal,sections:[{...proposal.sections[0],text:'The secret password is 123.'}]}],paragraphs)[0]?.sections).toEqual([]);
 expect(normalizeStoryDocuments([{...proposal,visibility:'private'}],paragraphs)).toEqual([]);
 expect(normalizeStoryDocuments([{...proposal,sections:[{...proposal.sections[0],paragraphIndex:0}]}],paragraphs)[0]?.sections).toEqual([]);
 expect(normalizeStoryDocuments([{...proposal,paragraphIndex:2}],paragraphs)[0]?.sections).toHaveLength(1);
 const repeated=[{text:'letter says: A. letter says: A.'}];
 expect(normalizeStoryDocuments([{name:'letter',kind:'letter',paragraphIndex:0,sections:[{paragraphIndex:0,text:'A.',evidence:'letter says: A.'}]}],repeated)[0]?.sections).toEqual([]);
 expect(normalizeStoryDocuments({bad:true},paragraphs)).toEqual([]);
});
test('saved offsets are revalidated against actual source; missing text stays missing',()=>{
 const docs=normalizeStoryDocuments([proposal],paragraphs);
 expect(validateStoryDocuments(docs,paragraphs)).toEqual(docs);
 const removed=paragraphs.map(p=>({text:p.text.replace('Meet me at dawn.','Nothing remains.')}));
 expect(validateStoryDocuments(docs,removed)[0]?.sections.map(s=>s.text)).toEqual(['Bring the blue key.']);
 expect(validateStoryDocuments(docs,[{text:'A blank table.'}])).toEqual([]);
 expect(validateStoryDocuments([{...docs[0],sections:[{...docs[0]!.sections[0],start:0}]}],paragraphs)[0]?.sections).toEqual([]);
 expect(normalizeStoryDocuments([{...proposal,sections:[]}],paragraphs)[0]?.sections).toEqual([]);
});
test('documents with no surviving observation do not show the old evidence', () => {
  const docs = normalizeStoryDocuments([{ ...proposal, observations: [{ paragraphIndex: 0,
    evidence: paragraphs[0]!.text, summary: 'The sealed letter lies on the desk.' }] }], paragraphs);
  expect(docs[0]?.observations).toHaveLength(1);
  const edited = [{ text: 'The sealed letter arrived.' }, ...paragraphs.slice(1)];
  expect(validateStoryDocuments(docs, edited)[0]?.observations).toBeUndefined();
});
test('source evidence does not authorize invented observation details', () => {
  const docs = normalizeStoryDocuments([{ ...proposal, visualDetails: 'gold leaf', observations: [{
    paragraphIndex: 0, evidence: paragraphs[0]!.text, summary: 'written in violet ink', material: 'gold leaf',
  }] }], paragraphs);
  expect(docs[0]?.visualDetails).toBeUndefined();
  expect(docs[0]?.observations).toEqual([{ paragraphIndex: 0, evidence: paragraphs[0]!.text }]);
});
test('Unicode, literal hostile markup, bounded long text and duplicate records',()=>{
 const body='灯台 🌙 <script>alert(1)</script>\nKeep  two spaces.';
 const ps=[{text:`phone shows: ${body}`}];
 const p={name:'phone',kind:'phone',paragraphIndex:0,sections:[{paragraphIndex:0,text:body,evidence:ps[0]!.text}]};
 const docs=normalizeStoryDocuments([p,p],ps);
 expect(docs).toHaveLength(1);expect(docs[0]!.sections[0]!.text).toBe(body);
 expect(ps[0]!.text.slice(docs[0]!.sections[0]!.start,docs[0]!.sections[0]!.end)).toBe(body);
 expect(normalizeStoryDocuments([{...p,sections:[{...p.sections[0],text:'a'.repeat(6001)}]}],ps)[0]?.sections).toEqual([]);
 expect(normalizeStoryDocuments(Array.from({length:30},(_,i)=>({...p,name:`phone${i}`})),[{text:Array.from({length:30},(_,i)=>`phone${i}`).join(' ')}]).length).toBeLessThanOrEqual(12);
});

test('journals, phone conversations and terminals keep exact passages without markup execution',()=>{
 for(const kind of ['journal','phone','terminal','note','notice'] as const){
  const text='From: Mira\nMeet me at 09:30.\n> access denied';
  const ps=[{text:`The ${kind} displays: ${text}`}];
  const docs=normalizeStoryDocuments([{name:kind,kind,paragraphIndex:0,sections:[{paragraphIndex:0,text,evidence:ps[0]!.text}]}],ps);
  expect(docs[0]?.kind).toBe(kind);expect(docs[0]?.sections[0]?.text).toBe(text);
 }
});

test('Wave 1: senses Marten House fliers/notices, separates multiple same-kind docs, captures repeat-mention quotes, and detects phones', () => {
  const martenParagraphs = [
    { text: 'A bulletin board by the stairwell is crowded with crooked fliers and a chalked notice about pipe maintenance on the upper floors. Beside the mug sits a sign-in ledger.' },
    { text: 'You unfold one of the crooked fliers. Printed across the bottom it reads: "Fourth-floor radiators bleed at 10 PM sharp."' },
    { text: 'An eviction notice lies beside a curfew notice on the counter, while her smartphone displays a text message: "Don\'t trust Orin."' },
    { text: 'Orin notices the mud on your boots and sighs.' },
  ];
  const sensed = senseDocumentsDeterministically(martenParagraphs);
  const namesLower = sensed.map((d) => d.name.toLowerCase());
  expect(namesLower.some((n) => n.includes('crooked flier'))).toBe(true);
  expect(namesLower.some((n) => n.includes('chalked notice'))).toBe(true);
  expect(namesLower.some((n) => n.includes('ledger'))).toBe(true);
  expect(namesLower.some((n) => n.includes('eviction notice'))).toBe(true);
  expect(namesLower.some((n) => n.includes('curfew notice'))).toBe(true);
  expect(sensed.some((d) => d.kind === 'phone')).toBe(true);
  // Repeat mention in p1 must capture the quoted line onto Crooked Fliers (not drop via early continue)
  const flier = sensed.find((d) => d.name.toLowerCase().includes('crooked flier'))!;
  expect(flier.sections.map((s) => s.text)).toContain('Fourth-floor radiators bleed at 10 PM sharp.');

  // Ambiguous verb "Orin notices the mud..." must NOT spawn a bogus document
  expect(namesLower).not.toContain('notices');

  // Idiom overlap guard must only suppress overlapping words, never nearby real docs
  const nearbyText = 'She made a mental note to burn the crumpled flyer.';
  const idiomStart = nearbyText.indexOf('note');
  expect(isIdiomaticDocumentMention(nearbyText, idiomStart, idiomStart + 4)).toBe(true);
  const flyerStart = nearbyText.indexOf('crumpled flyer');
  expect(isIdiomaticDocumentMention(nearbyText, flyerStart, flyerStart + 14)).toBe(false);
});

test('Wave 1: normalizeStoryDocuments handles continuation quotes, curly quotes, canonical titles, and blockquotes', () => {
  const ps = [
    { text: 'Orin hands over *a torn envelope* before stepping back.' },
    { text: 'It reads:\n> Do not open Room 47 until the boiler settles.' },
  ];
  const docs = normalizeStoryDocuments([{
    name: 'Torn Envelope',
    kind: 'letter',
    paragraph_index: 0,
    aliases: ['torn envelope'],
    sections: [{
      paragraphIndex: 1,
      text: 'Do not open Room 47 until the boiler settles.',
      evidence: 'It reads:\n> Do not open Room 47 until the boiler settles.',
    }],
  }], ps);
  expect(docs).toHaveLength(1);
  expect(docs[0]!.sections[0]!.text).toBe('Do not open Room 47 until the boiler settles.');
});

test('Strict document filter drops casual background props while keeping quoted and distinctive documents', () => {
  const casualParagraphs = [
    { text: 'He checked his phone, glanced at the old sign on the wall, and set a small book beside the note.' },
    { text: 'On the desk sat a letter. The letter reads: "Meet me at the boathouse at midnight."' },
  ];
  const sensed = senseDocumentsDeterministically(casualParagraphs);
  const filtered = filterStrictStoryDocuments(sensed);
  const names = filtered.map((d) => d.name.toLowerCase());
  expect(names.some((n) => n.includes('phone') || n.includes('sign') || n.includes('book') || n.includes('note'))).toBe(false);
  expect(names.some((n) => n.includes('letter'))).toBe(true);
});

test('Rejects spoken dialogue metaphors, inline HTML style attributes, container nouns, and empty folded stubs', () => {
  const paragraphs = [
    { text: '"The Association stamps files from those waters and clerks burn whole file cabinets."' },
    { text: '<span style="color:#CC79A7">"When Jax slides a pen or a ledger across the wood, keep your hands in your pockets."</span>' },
    { text: 'She looks straight at the folded parchment against your chest.' },
    { text: 'He unrolls the stained harbor map across the oak table.' },
    { text: 'The courier letter reads: "Bring the brass disc to Vault 03 at noon."' },
  ];
  const sensed = senseDocumentsDeterministically(paragraphs);
  const filtered = filterStrictStoryDocuments(sensed);
  const names = filtered.map((d) => d.name.toLowerCase());
  const allTexts = filtered.flatMap((d) => d.sections.map((s) => s.text)).join('\n');

  expect(names.some((n) => n.includes('stamps') || n.includes('whole') || n.includes('ledger') || n.includes('parchment'))).toBe(false);
  expect(allTexts).not.toContain('color:#CC79A7');
  expect(names.some((n) => n.includes('map'))).toBe(true);
  expect(names.some((n) => n.includes('letter'))).toBe(true);
});
