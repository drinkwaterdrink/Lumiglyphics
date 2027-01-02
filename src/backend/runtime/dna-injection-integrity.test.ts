import {it,expect} from 'bun:test';
import {createEmptyCharacterDNA,findUserPersonaDNA,formatCharacterDNAForImagePrompt} from '../../shared/character-dna.js';
import {boundAppearanceByPriority,buildVisualBrief} from './visual-brief.js';
import {createPromptAnchors,expandPromptAnchors} from './prompt-anchors.js';
import {DEFAULT_CONFIG,normalizeConfig} from '../../config.js';
import {saveCharacterDNA,loadCharacterDNALibrary} from './character-dna-store.js';

it('keeps hair and eye colour even when other clauses reuse their words', () => {
  const d = createEmptyCharacterDNA('Mira');
  d.build.gender = 'woman';
  d.build.skinTone = 'warm brown';
  d.faceFeatures = 'round face, brown hair-framed brow';
  d.hair.color = 'dark brown';
  d.hair.style = 'loose waves';
  d.eyes.color = 'brown';
  const out = formatCharacterDNAForImagePrompt(d);
  expect(out).toContain('dark brown');
  expect(out).toContain('brown eyes');
});

it('over-budget appearance sheds low-value marks first and never the hair or eyes', () => {
  const text = 'Mid forties woman, warm olive complexion, elegant oval face, high cheekbones, deep espresso brown hair, long, falling past the shoulders, gold-flecked amber eyes, beauty mark beneath the left eye, small gold compass pendant';
  const out = boundAppearanceByPriority(text, 150);
  expect(out.length).toBeLessThanOrEqual(150);
  expect(out).toContain('espresso brown hair');
  expect(out).toContain('amber eyes');
  expect(out.startsWith('Mid forties woman')).toBe(true);
  expect(out).not.toContain('pendant');
});

it('repairs an omitted or repeated anchor instead of forcing a second model call', () => {
  const protection: any = { exact: 'Mira: silver hair, violet eyes', facts: [], subjects: [], minimumCharacters: 0 };
  const prompt = 'A quiet hall. Mira: silver hair, violet eyes reads. Use a soft rim light.';
  const anchors = createPromptAnchors(prompt, protection, ['Use a soft rim light.']);
  const cast = anchors.entries[0]!.token;
  const pin = anchors.pinnedEntries![0]!.token;
  const omitted = expandPromptAnchors(`A quiet hall with ${cast} reading`, anchors);
  expect(omitted.prompt).toContain('silver hair, violet eyes');
  expect(omitted.prompt).toContain('Use a soft rim light.');
  const doubled = expandPromptAnchors(`${cast} stands, then ${cast} sits, ${pin}`, anchors);
  expect(doubled.prompt.split('silver hair').length - 1).toBe(1);
});

function makeTestScene(cast: string[] = ['Valentina Vasconcelos']): any {
  return {
    sceneId: 's1',
    revision: 1,
    startParagraph: 0,
    environment: {
      location: 'Suite 4',
      timeOfDay: 'morning',
      weather: 'rain',
      lighting: 'overcast window light',
      description: 'Gothic stone window sill overlooking the courtyard.',
      persistentElements: [],
    },
    cast,
    character: 'Valentina Vasconcelos',
    attire: 'burgundy wrap dress',
    basePrompt: '',
    identityPrompt: 'mid forties woman, olive skin, dark espresso brown hair, amber eyes',
    cameraLock: 'fixed',
    compositionLock: '',
    activeAssetId: null,
    priorSceneId: null,
  };
}

function makeTestCharacters() {
  const valentina = createEmptyCharacterDNA('Valentina Vasconcelos', 'valentina');
  valentina.build.gender = 'woman';
  valentina.hair.color = 'espresso brown';
  valentina.eyes.color = 'amber';
  valentina.signatureOutfit = 'burgundy wrap dress';

  const aleister = createEmptyCharacterDNA('Aleister Crowley', 'aleister');
  aleister.isUserPersona = true;
  aleister.aliases = ['Al', 'Crowley'];
  aleister.build.gender = 'man';
  aleister.build.skinTone = 'fair';
  aleister.hair.color = 'messy blond';
  aleister.eyes.color = 'blue';
  aleister.signatureOutfit = 'olive field jacket';

  return { valentina, aleister };
}

it('solo template grounds bare user name and alias in visualDescription without forcing a group shot', () => {
  const { valentina, aleister } = makeTestCharacters();
  const config = normalizeConfig({ ...DEFAULT_CONFIG });
  const scene = makeTestScene(['Valentina Vasconcelos']);
  const cue: any = {
    cueId: 'c1',
    paragraphIndex: 0,
    sceneId: 's1',
    sceneRevision: 1,
    kind: 'flattened_scene',
    imageTemplate: {
      id: 'candid-moment',
      name: 'Candid Moment',
      category: 'portrait',
      subjectMode: 'one',
      framing: 'medium',
      cameraPolicy: 'dynamic',
      referencePolicy: 'none',
      positive: '{{subjects}} {{action}}',
      negative: '',
      enabled: true,
      revision: 1,
      useWhen: 'candid',
    },
    character: 'Valentina Vasconcelos',
    ensembleSubjects: [{ name: 'Valentina Vasconcelos', appearance: '' }],
    visualDescription: 'Valentina leans across the desk to hand the brass disc to Al.',
    visualFocus: '',
    promptDelta: '',
    assetJobId: 'j1',
    resolvedIdentity: 'mid forties woman, espresso brown hair, amber eyes',
    resolvedAttire: 'burgundy wrap dress',
  };
  const brief = buildVisualBrief(config, scene, cue, undefined, { version: 2, characters: { valentina, aleister } });
  expect(brief.subjectMode).toBe('one');
  expect(brief.action).toContain('messy blond');
  expect(brief.action).toContain('blue eyes');
});

it('solo template does NOT inject DNA for off-screen mentions like "letter from Aleister"', () => {
  const { valentina, aleister } = makeTestCharacters();
  const config = normalizeConfig({ ...DEFAULT_CONFIG });
  const scene = makeTestScene(['Valentina Vasconcelos']);
  const cue: any = {
    cueId: 'c2',
    paragraphIndex: 0,
    sceneId: 's1',
    sceneRevision: 1,
    kind: 'flattened_scene',
    imageTemplate: {
      id: 'candid-moment',
      name: 'Candid Moment',
      category: 'portrait',
      subjectMode: 'one',
      framing: 'medium',
      cameraPolicy: 'dynamic',
      referencePolicy: 'none',
      positive: '{{subjects}} {{action}}',
      negative: '',
      enabled: true,
      revision: 1,
      useWhen: 'candid',
    },
    character: 'Valentina Vasconcelos',
    ensembleSubjects: [{ name: 'Valentina Vasconcelos', appearance: '' }],
    visualDescription: 'Valentina studies a sealed letter from Aleister.',
    visualFocus: '',
    promptDelta: '',
    assetJobId: 'j2',
    resolvedIdentity: 'mid forties woman, espresso brown hair, amber eyes',
    resolvedAttire: 'burgundy wrap dress',
  };
  const brief = buildVisualBrief(config, scene, cue, undefined, { version: 2, characters: { valentina, aleister } });
  expect(brief.action).not.toContain('messy blond');
});

it('unknown new character names not in Character DNA pass through untouched without error', () => {
  const { valentina } = makeTestCharacters();
  const config = normalizeConfig({ ...DEFAULT_CONFIG });
  const scene = makeTestScene(['Valentina Vasconcelos']);
  const cue: any = {
    cueId: 'c3',
    paragraphIndex: 0,
    sceneId: 's1',
    sceneRevision: 1,
    kind: 'flattened_scene',
    imageTemplate: {
      id: 'candid-moment',
      name: 'Candid Moment',
      category: 'portrait',
      subjectMode: 'one',
      framing: 'medium',
      cameraPolicy: 'dynamic',
      referencePolicy: 'none',
      positive: '{{subjects}} {{action}}',
      negative: '',
      enabled: true,
      revision: 1,
      useWhen: 'candid',
    },
    character: 'Valentina Vasconcelos',
    ensembleSubjects: [{ name: 'Valentina Vasconcelos', appearance: '' }],
    visualDescription: 'Valentina turns toward Marcus standing near the doorway.',
    visualFocus: '',
    promptDelta: '',
    assetJobId: 'j3',
    resolvedIdentity: 'mid forties woman, espresso brown hair, amber eyes',
    resolvedAttire: 'burgundy wrap dress',
  };
  const brief = buildVisualBrief(config, scene, cue, undefined, { version: 2, characters: { valentina } });
  expect(brief.action).toContain('Marcus');
  expect(brief.action).not.toContain('Marcus (');
});

it('ensemble template promotes omitted {{user}} DNA member mentioned in visualDescription', () => {
  const { valentina, aleister } = makeTestCharacters();
  const config = normalizeConfig({ ...DEFAULT_CONFIG });
  const scene = makeTestScene(['Valentina Vasconcelos']);
  const cue: any = {
    cueId: 'c4',
    paragraphIndex: 0,
    sceneId: 's1',
    sceneRevision: 1,
    kind: 'flattened_scene',
    imageTemplate: {
      id: 'two-shot',
      name: 'Two-shot',
      category: 'dialogue',
      subjectMode: 'ensemble',
      framing: 'medium',
      cameraPolicy: 'dynamic',
      referencePolicy: 'none',
      positive: '{{subjects}} {{action}}',
      negative: '',
      enabled: true,
      revision: 1,
      useWhen: 'dialogue',
    },
    character: 'Valentina Vasconcelos',
    ensembleSubjects: [{ name: 'Valentina Vasconcelos', appearance: '' }],
    visualDescription: 'Valentina sits beside {{user}} on the cold stone sill.',
    visualFocus: '',
    promptDelta: '',
    assetJobId: 'j4',
    resolvedIdentity: 'mid forties woman, espresso brown hair, amber eyes',
    resolvedAttire: 'burgundy wrap dress',
  };
  const brief = buildVisualBrief(config, scene, cue, undefined, { version: 2, characters: { valentina, aleister } });
  expect(brief.ensembleCast?.some((m) => m.name === 'Aleister Crowley')).toBe(true);
  const aleisterEntry = brief.ensembleCast?.find((m) => m.name === 'Aleister Crowley');
  expect(aleisterEntry?.appearance).toContain('messy blond');
  expect(aleisterEntry?.persona).toBe(true);
});

it('saveCharacterDNA keeps isUserPersona mutually exclusive across the chat', async () => {
  const store = new Map<string, any>();
  const spindle: any = {
    userStorage: {
      getJson: async (key: string, opts?: { fallback?: any }) => store.has(key) ? structuredClone(store.get(key)) : opts?.fallback ?? null,
      setJson: async (key: string, value: any) => { store.set(key, structuredClone(value)); },
    },
  };
  const { valentina, aleister } = makeTestCharacters();
  await saveCharacterDNA(spindle, 'chat-1', aleister, 'user-1');
  let lib = await loadCharacterDNALibrary(spindle, 'chat-1', 'user-1');
  expect(findUserPersonaDNA(lib.characters)?.id).toBe('aleister');

  valentina.isUserPersona = true;
  await saveCharacterDNA(spindle, 'chat-1', valentina, 'user-1');
  lib = await loadCharacterDNALibrary(spindle, 'chat-1', 'user-1');
  expect(findUserPersonaDNA(lib.characters)?.id).toBe('valentina');
  expect(lib.characters['aleister']?.isUserPersona).toBe(false);
});
