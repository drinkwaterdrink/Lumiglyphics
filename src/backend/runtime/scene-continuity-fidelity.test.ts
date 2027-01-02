import { describe, expect, test } from 'bun:test';
import { DEFAULT_CONFIG, normalizeConfig } from '../../config.js';
import { SceneStateSchema, type SceneState, type VisualCue } from '../../shared/contracts.js';
import { createEmptyCharacterDNA, mergeCharacterDNA } from '../../shared/character-dna.js';
import { buildVisualBrief } from './visual-brief.js';
import { compileModelPrompt } from './model-prompt-compiler.js';
import { resolveImagePromptProfileV2 } from '../../shared/image-prompt-profile-v2.js';
import { resolveShotSpec } from './shot-director.js';
import { resolveImageOutputPlan } from './image-output-plan.js';
import { PrepareImageRequestSchema } from '../../protocol.js';
import { createReferencePlan } from './reference-plan.js';

function baseScene(overrides: Partial<SceneState> = {}): SceneState {
  return SceneStateSchema.parse({
    sceneId: 'scene-1',
    revision: 1,
    startParagraph: 0,
    environment: {
      location: 'Penthouse living room',
      timeOfDay: 'evening',
      weather: null,
      lighting: 'warm bedside lamp and city glow',
      description: 'dimly lit living room with a deep leather sofa',
      persistentElements: ['leather sofa'],
    },
    cast: ['Valentina', 'User'],
    continuity: {
      revision: 1,
      characters: {},
      facts: {},
    },
    basePrompt: 'Penthouse living room',
    cameraLock: {
      framing: 'medium',
      angle: 'eye level',
      perspective: 'straight-on',
      lens: null,
      subjectAnchor: 'center',
      horizon: 'stable',
      safeDialogueRegion: 'lower quarter',
      aspectRatio: '3:4',
    },
    compositionLock: 'Keep lower quarter clear',
    activeAssetId: null,
    priorSceneId: null,
    character: 'Valentina',
    attire: null,
    ...overrides,
  });
}

function baseCue(overrides: Partial<VisualCue> = {}): VisualCue {
  return {
    cueId: 'cue-1',
    paragraphIndex: 0,
    sceneId: 'scene-1',
    sceneRevision: 1,
    kind: 'beat',
    action: null,
    expression: 'smile',
    character: 'Valentina',
    visualDescription: 'Valentina smiles softly while speaking.',
    ...overrides,
  } as VisualCue;
}

describe('Stateful Scene Continuity, 3-Tier Content Fidelity & Filter Recovery', () => {
  test('persisted attireStates prevents falling back to signatureOutfit or everyday clothing on follow-up dialogue beats', () => {
    const valentinaDna = mergeCharacterDNA(createEmptyCharacterDNA('Valentina', 'valentina'), {
      build: { age: 'Mid forties', gender: 'woman' },
      hair: { color: 'deep espresso brown', length: 'long' },
      signatureOutfit: 'heavy charcoal wool coat and turtleneck',
    });

    const scene = baseScene({
      attireStates: {
        Valentina: {
          mode: 'partially_undressed',
          summary: 'bare shoulders draped loosely in an unbuttoned silk shirt',
          removedItems: ['coat', 'turtleneck'],
        },
      },
    });

    const brief = buildVisualBrief(
      DEFAULT_CONFIG,
      scene,
      baseCue({ visualDescription: 'Valentina laughs softly and tilts her head.' }),
      { Valentina: 'mid forties woman, deep espresso brown hair' },
      { version: 2, characters: { valentina: valentinaDna } }
    );

    expect(brief.subjectPreparation?.attire).toBe('bare shoulders draped loosely in an unbuttoned silk shirt');
    expect(brief.subjectPreparation?.attire).not.toContain('wool coat');

    const profile = resolveImagePromptProfileV2('nanogpt', 'meta/muse-image-2/text-to-image');
    const outputPlan = resolveImageOutputPlan({ requestedRatio: '3:4', modelId: 'meta/muse-image-2/text-to-image' });
    const shotSpec = resolveShotSpec({ brief, outputPlan, cue: baseCue() });
    const compiled = compileModelPrompt({
      brief,
      shotSpec,
      styleDNA: { medium: '35mm cinema still' },
      profile,
      outputPlan,
      contentFidelityMode: 'unfiltered',
      referencePlan: createReferencePlan([
        { imageId: 'ref-1', role: 'identity', subject: 'Valentina', label: 'Valentina', wireIndex: 1 },
      ]),
    });

    expect(compiled.prompt).not.toContain('everyday clothing');
    expect(compiled.prompt).not.toContain('wool coat');
    expect(compiled.prompt).toContain('unbuttoned silk shirt');
    expect(compiled.prompt).toContain('Use only the facial likeness and hair from @Image1; ignore the clothing in @Image1');
  });

  test('persisted stagingState locks seated couch posture onto solo close-up cuts', () => {
    const scene = baseScene({
      stagingState: {
        anchorFurniture: 'deep leather sofa',
        proximity: 'close',
        postures: {
          Valentina: 'seated on left side of deep leather sofa, angled toward her companion',
          User: 'seated beside her on right side of deep leather sofa',
        },
      },
    });

    const brief = buildVisualBrief(
      DEFAULT_CONFIG,
      scene,
      baseCue({ visualDescription: 'Valentina murmurs quietly with a warm glance.' }),
      { Valentina: 'mid forties woman, deep espresso brown hair' }
    );

    expect(brief.action).toContain('seated on left side of deep leather sofa, angled toward her companion');
  });

  test('edge-safe mode compiles editorial drapery & chiaroscuro phrasing cleanly on Muse 2 and keeps Ideogram JSON valid', () => {
    const scene = baseScene({
      attireStates: {
        Valentina: {
          mode: 'undressed',
          summary: 'naked under crumpled sheets',
          removedItems: ['dress'],
        },
      },
    });
    const cue = baseCue({ visualDescription: 'Valentina rests naked against the pillows, topless in warm lamplight.' });
    const brief = buildVisualBrief(DEFAULT_CONFIG, scene, cue, { Valentina: 'mid forties woman' });

    // Muse 2
    const museProfile = resolveImagePromptProfileV2('nanogpt', 'meta/muse-image-2/text-to-image');
    const museOutput = resolveImageOutputPlan({ requestedRatio: '3:4', modelId: 'meta/muse-image-2/text-to-image' });
    const museShot = resolveShotSpec({ brief, outputPlan: museOutput, cue });
    const museCompiled = compileModelPrompt({
      brief,
      shotSpec: museShot,
      styleDNA: { medium: '35mm cinema still' },
      profile: museProfile,
      outputPlan: museOutput,
      contentFidelityMode: 'edge-safe',
      attireState: scene.attireStates!.Valentina,
      referencePlan: createReferencePlan([
        { imageId: 'ref-1', role: 'identity', subject: 'Valentina', label: 'Valentina', wireIndex: 1 },
      ]),
    });

    expect(museCompiled.prompt).not.toMatch(/\b(?:naked|topless|nude)\b/i);
    expect(museCompiled.prompt).toContain('chiaroscuro');
    expect(museCompiled.prompt).toContain('linen');
    expect(museCompiled.prompt).toContain('ignore the clothing in @Image1');

    // Ideogram Direct JSON stays valid JSON
    const ideoProfile = resolveImagePromptProfileV2('nanogpt', 'ideogram-v4', { ideogramPromptMode: 'json' });
    const ideoOutput = resolveImageOutputPlan({ requestedRatio: '3:4', modelId: 'ideogram-v4' });
    const ideoShot = resolveShotSpec({ brief, outputPlan: ideoOutput, cue });
    const ideoCompiled = compileModelPrompt({
      brief,
      shotSpec: ideoShot,
      styleDNA: { medium: '35mm cinema still' },
      profile: ideoProfile,
      outputPlan: ideoOutput,
      contentFidelityMode: 'edge-safe',
      attireState: scene.attireStates!.Valentina,
    });

    expect(() => JSON.parse(ideoCompiled.prompt)).not.toThrow();
    expect(ideoCompiled.prompt).not.toMatch(/\b(?:naked|topless|nude)\b/i);
  });

  test('config normalizes contentFidelityMode safely and protocol accepts softenForFilter on vn_prepare_image', () => {
    expect(normalizeConfig({}).contentFidelityMode).toBe('standard');
    expect(normalizeConfig({ contentFidelityMode: 'edge-safe' }).contentFidelityMode).toBe('edge-safe');
    expect(normalizeConfig({ contentFidelityMode: 'unfiltered' }).contentFidelityMode).toBe('unfiltered');
    expect(normalizeConfig({ contentFidelityMode: 'invalid' as any }).contentFidelityMode).toBe('standard');

    const parsed = PrepareImageRequestSchema.safeParse({
      type: 'vn_prepare_image',
      chatId: 'chat-1',
      messageId: 'msg-1',
      sourceFingerprint: 'fp-12345678',
      jobId: 'job-1',
      regeneratePrompt: true,
      softenForFilter: true,
    });
    expect(parsed.success).toBe(true);
  });
});
