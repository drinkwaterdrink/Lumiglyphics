import { describe, expect, test } from 'bun:test';
import { serializeMuse } from './muse.js';
import { resolveImagePromptProfileV2 } from '../../../shared/image-prompt-profile-v2.js';
import { resolveImagePromptProfile } from '../../../shared/image-prompt-profile.js';
import type { SerializerInput } from './types.js';

function makeInput(overrides: Partial<SerializerInput> = {}): SerializerInput {
  return {
    brief: {
      subjectMode: 'one',
      subjectPreparation: {
        name: 'Valentina',
        identity: 'mid forties woman, deep espresso brown hair, gold-flecked amber eyes',
        identitySource: 'manual',
        attire: 'nude blouse and sheer silk shawl',
        attireSource: 'manual',
        direction: 'resting one hand on a wooden balustrade',
        shortened: false,
        subjectsInPositive: true,
        subjectsInNegative: false,
      },
      subjects: 'Valentina',
      composition: 'balanced',
      framing: 'upper body',
      action: 'resting one hand on a wooden balustrade while looking toward the harbor',
      scene: 'A sunlit stone terrace overlooking calm water',
      lighting: 'Late afternoon directional sunlight casting crisp shadows across stone and silk',
      referencePolicy: 'character',
      sources: [],
      conflicts: [],
      ...(overrides.brief ?? {}),
    },
    shotSpec: {
      camera: {
        shotSize: 'medium',
        angle: 'eye-level',
        depthOfField: 'moderate',
      },
      composition: { subjectPlacements: [] },
      ...(overrides.shotSpec ?? {}),
    } as any,
    styleDNA: {
      medium: 'photorealistic 35mm cinema still, 8k',
      ...(overrides.styleDNA ?? {}),
    } as any,
    profile: {
      dialect: 'muse',
      family: 'muse',
      negativePolicy: 'positive-only',
      features: { references: true, exactText: true, thinking: true },
      ...(overrides.profile ?? {}),
    } as any,
    cue: {
      character: 'Valentina',
      attire: 'nude blouse and sheer silk shawl',
      appearance: 'mid forties woman, deep espresso brown hair, gold-flecked amber eyes',
      ...(overrides.cue ?? {}),
    } as any,
    outputPlan: {} as any,
    complexity: 'standard',
    referencePlan: overrides.referencePlan,
  };
}

describe('Meta Muse Image 2 prompting engine', () => {
  test('emits connected 5-part prose without diffusion buzzwords, robotic prefixes, or negative prompts', () => {
    const res = serializeMuse(makeInput());
    expect(res.negativePrompt).toBeUndefined();
    expect(res.prompt).not.toContain('Medium:');
    expect(res.prompt).not.toContain('Environment:');
    expect(res.prompt).not.toContain('Lighting & mood:');
    expect(res.prompt).not.toMatch(/\b(photorealistic|8k|masterpiece)\b/i);
    expect(res.prompt).toContain('35mm cinema still');
    expect(res.prompt).toContain('No lettering.');
  });

  test('sanitizes fashion false-positive safety trigger words (nude -> warm beige, sheer -> translucent gauzy)', () => {
    const res = serializeMuse(makeInput());
    expect(res.prompt).not.toMatch(/\bnude\b/i);
    expect(res.prompt).not.toMatch(/\bsheer\b/i);
    expect(res.prompt).toContain('warm beige');
    expect(res.prompt).toContain('translucent gauzy');
  });

  test('formats attached references with case-sensitive @Image1/@Image2 tags and shared lighting', () => {
    const res = serializeMuse(makeInput({
      referencePlan: {
        references: [
          { imageId: 'img-1', role: 'identity', subject: 'Valentina', label: 'Valentina' },
          { imageId: 'img-2', role: 'background', label: 'Terrace' },
        ],
      } as any,
    }));
    expect(res.prompt).toContain('@Image1');
    expect(res.prompt).toContain('@Image2');
    expect(res.prompt).toContain('matching shared scene lighting');
  });

  test('locks quoted typography when explicit quoted text is present', () => {
    const res = serializeMuse(makeInput({
      brief: {
        ...makeInput().brief,
        action: 'standing beside a brass plaque reading "HARBOR GATE"',
        scene: 'Stone pier at dusk',
      },
    }));
    expect(res.prompt).toContain('The quoted text is the only text; no other lettering.');
    expect(res.prompt).not.toContain('No lettering.');
  });

  test('musePromptMode routes meta/muse-image-2/text-to-image cleanly and exposes published Muse 2 sizes', () => {
    const auto = resolveImagePromptProfileV2('nanogpt', 'meta/muse-image-2/text-to-image', { musePromptMode: 'auto' });
    expect(auto.dialect).toBe('muse');
    expect(auto.negativePolicy).toBe('positive-only');

    const off = resolveImagePromptProfileV2('nanogpt', 'meta/muse-image-2/text-to-image', { musePromptMode: 'off' });
    expect(off.dialect).toBe('generic-prose');

    const v1 = resolveImagePromptProfile('nanogpt', 'meta/muse-image-2/text-to-image', { musePromptMode: 'auto' });
    expect(v1.family).toBe('muse');
    expect(v1.output?.sizes).toContain('16:9');
    expect(v1.output?.sizes).toContain('21:9');
  });
});
