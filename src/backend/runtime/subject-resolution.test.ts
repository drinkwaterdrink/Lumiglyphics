import { describe, expect, test } from 'bun:test';
import { normalizeConfig } from '../../config.js';
import { templateSnapshot } from '../../shared/image-templates.js';
import { correctVisualSubject, SubjectCorrectionSchema } from './subject-resolution.js';

const templates = normalizeConfig({}).imageTemplates;
const cue = { cueId:'cue',paragraphIndex:0,sceneId:'scene',sceneRevision:0,kind:'flattened_scene' as const,action:null,expression:null,promptDelta:'',assetJobId:'job',character: 'Rookhaven Academy', resolvedIdentity: '', resolvedAttire: 'old coat', imageTemplate: templateSnapshot(templates[0]!) };
const registry = { aleister: { id: 'aleister', name: 'Aleister', aliases: [], tags: 'black hair, brown eyes', subjectCategory: 'male' as const } };
describe('picture subject correction', () => {
 test('uses the selected person and clears the previous wardrobe', () => {
  const result = correctVisualSubject(cue, {kind:'character',name:'Aleister',saveAppearance:false}, registry, templates);
  expect(result.character).toBe('Aleister'); expect(result.resolvedIdentity).toBe('black hair, brown eyes'); expect(result.resolvedAttire).toBeNull(); expect(result.subjectCategory).toBe('male');
 });
 test('a new name cannot borrow a known appearance', () => {
  expect(() => correctVisualSubject(cue, {kind:'character',name:'Rasha',saveAppearance:false}, registry, templates)).toThrow('appearance');
 });
 test('manual appearance is picture-only unless explicitly saved', () => {
  const result = correctVisualSubject(cue, {kind:'character',name:'Rasha',appearance:'silver hair, green eyes',saveAppearance:false}, registry, templates);
  expect(result.resolvedIdentity).toBe('silver hair, green eyes'); expect(registry.aleister.tags).toBe('black hair, brown eyes');
 });
 test('nonhuman subjects work without gender invention', () => {
  expect(correctVisualSubject(cue, {kind:'character',name:'Dragon',appearance:'silver scales, blue eyes',saveAppearance:false}, {}, templates).resolvedIdentity).toContain('scales');
 });
 test('environment correction bypasses character appearance', () => {
  const environment = templates.find(t=>t.subjectMode==='none')!;
  const result = correctVisualSubject(cue, {kind:'environment',templateId:environment.id}, {}, templates);
  expect(result.imageTemplate?.subjectMode).toBe('none'); expect(result.character).toBeNull(); expect(result.resolvedIdentity).toBe('');
 });
 test('cannot turn a portrait template into a no-people request', () => {
  expect(() => correctVisualSubject(cue,{kind:'environment',templateId:templates[0]!.id},{},templates)).toThrow('no people');
 });
 test('rejects malformed or unbounded actions', () => {
  expect(SubjectCorrectionSchema.safeParse({kind:'character',name:'X',saveAppearance:'yes'}).success).toBe(false);
  expect(SubjectCorrectionSchema.safeParse({kind:'character',name:'x'.repeat(300),saveAppearance:false}).success).toBe(false);
 });
});


test('compiled correction cannot retain the previous subject direction',()=>{
 const old={...cue,visualDescription:'Mira in a silver dress raises her hand',action:'Mira adjusts her silver dress',visualFocus:'Mira'};
 const corrected=correctVisualSubject(old,{kind:'character',name:'Aleister',saveAppearance:false},registry,templates);
 expect(corrected.visualDescription).toBe('');expect(corrected.action).toBeNull();expect(corrected.visualFocus).toBe('');
});


test('explicit appearance can repair an incorrect saved subject class',()=>{
 const result=correctVisualSubject(cue,{kind:'character',name:'Alex',appearance:'male, black hair, blue eyes',saveAppearance:false},{alex:{id:'alex',name:'Alex',aliases:[],tags:'black hair, blue eyes',subjectCategory:'female'}},templates);
 expect(result.subjectCategory).toBe('male');
});

test('ensemble_member repairs only the selected slot with rosterId disambiguation and preserves other slots and camera', () => {
 const ensembleTemplate = templates.find(t => t.id === 'ensemble')!;
 const multiCue = {
  ...cue,
  imageTemplate: templateSnapshot(ensembleTemplate),
  shotHint: { preferredShotSize: 'wide' as const, preferredAngle: 'eye-level' as const },
  visualDescription: 'Three figures stand by the fountain.',
  ensembleSubjects: [
   { slotId: 'slot-0', rosterId: 'mira-1', name: 'Mira', appearance: 'black hair, brown eyes', attire: 'grey cloak' },
   { slotId: 'slot-1', rosterId: 'mira-2', name: 'Mira Vale', appearance: 'red hair, hazel eyes', attire: 'blue coat' },
   { slotId: 'slot-2', rosterId: 'mira-3', name: 'Lady Mira', appearance: 'blonde hair, blue eyes', attire: 'white gown' },
  ],
 };
 const multiRegistry = {
  'mira-1': { id: 'mira-1', name: 'Mira', aliases: ['Mira'], tags: 'black hair, brown eyes', subjectCategory: 'female' as const },
  'mira-2': { id: 'mira-2', name: 'Mira Vale', aliases: ['Mira'], tags: 'silver hair, green eyes', subjectCategory: 'female' as const },
  'mira-3': { id: 'mira-3', name: 'Lady Mira', aliases: ['Mira'], tags: 'blonde hair, blue eyes', subjectCategory: 'female' as const },
 };
 const repaired = correctVisualSubject(
  multiCue,
  { kind: 'ensemble_member', slotIndex: 1, slotId: 'slot-1', rosterId: 'mira-2', name: 'Mira Vale', appearance: 'silver hair, emerald eyes', attire: 'emerald coat', saveAppearance: false },
  multiRegistry,
  templates
 );
 expect(repaired.ensembleSubjects).toHaveLength(3);
 expect(repaired.ensembleSubjects![0]).toEqual(multiCue.ensembleSubjects[0]);
 expect(repaired.ensembleSubjects![2]).toEqual(multiCue.ensembleSubjects[2]);
 expect(repaired.ensembleSubjects![1]?.name).toBe('Mira Vale');
 expect(repaired.ensembleSubjects![1]?.rosterId).toBe('mira-2');
 expect(repaired.ensembleSubjects![1]?.appearance).toBe('silver hair, emerald eyes');
 expect(repaired.ensembleSubjects![1]?.attire).toBe('emerald coat');
 expect(repaired.ensembleSubjects![1]?.appearanceSource).toBe('manual slot correction');
 expect(repaired.shotHint).toEqual(multiCue.shotHint);
 expect(repaired.visualDescription).toBe(multiCue.visualDescription);
});

test('ensemble_member rejects catch-all labels, insufficient details, and supports legacy scoped reprepare', () => {
 const ensembleTemplate = templates.find(t => t.id === 'ensemble')!;
 const legacyCue = { ...cue, imageTemplate: templateSnapshot(ensembleTemplate), ensembleSubjects: undefined };
 expect(() => correctVisualSubject(legacyCue, { kind: 'ensemble_member', slotIndex: 0, name: 'everyone', appearance: 'tall, blue eyes', saveAppearance: false }, {}, templates, { sceneCast: ['Aleister', 'Mira'] })).toThrow('catch-all');
 expect(() => correctVisualSubject(legacyCue, { kind: 'ensemble_member', slotIndex: 0, name: 'Rasha', appearance: 'tall', saveAppearance: false }, {}, templates, { sceneCast: ['Aleister', 'Mira'] })).toThrow('concrete appearance');
 const scoped = correctVisualSubject(legacyCue, { kind: 'ensemble_member', slotIndex: 1, name: 'Mira', appearance: 'auburn hair, amber eyes', saveAppearance: false }, {}, templates, { sceneCast: ['Aleister', 'Mira'] });
 expect(scoped.ensembleSubjects).toHaveLength(2);
 expect(scoped.ensembleSubjects![0]?.name).toBe('Aleister');
 expect(scoped.ensembleSubjects![1]?.appearance).toBe('auburn hair, amber eyes');
});

test('cast changes rebuild a picture and never import off-camera slots from a solo cue',()=>{
 const val={...cue,character:'Valentina',resolvedIdentity:'brown eyes, curly black hair',resolvedAttire:'burgundy wrap dress'};
 const subject={kind:'cast_change' as const,operation:'add' as const,name:'Aleister',rosterId:'aleister',revision:1,baseRequestId:'review'};
 expect(SubjectCorrectionSchema.safeParse(subject).success).toBe(true);
 const pair=correctVisualSubject(val,subject,registry,templates);
 expect(pair.ensembleSubjects?.map(m=>m.name)).toEqual(['Valentina','Aleister']);
 expect(pair.ensembleSubjects?.[0]?.attire).toBe('burgundy wrap dress');
 expect(()=>correctVisualSubject(pair,subject,registry,templates)).toThrow();
 const solo=correctVisualSubject(pair,{...subject,operation:'remove'},registry,templates);
 expect(solo.imageTemplate?.subjectMode).toBe('one');
 expect(solo.character).toBe('Valentina');
 expect(solo.ensembleSubjects?.map(m=>m.name)).toEqual(['Valentina']);
 expect(correctVisualSubject(solo,subject,registry,templates).ensembleSubjects).toHaveLength(2);
});
