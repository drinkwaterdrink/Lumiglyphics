import {expect,test} from 'bun:test';
import expected from './fixtures/expected.json';
import {goldenOutputs} from './fixtures/golden-inputs.js';
import {getPromptSerializer} from './index.js';
import {PromptDialectIdSchema} from '../../../shared/image-prompt-profile-v2.js';
import {compileModelPrompt} from '../model-prompt-compiler.js';
import {resolveImagePromptProfileV2} from '../../../shared/image-prompt-profile-v2.js';
import {resolveImageOutputPlan} from '../image-output-plan.js';
import {resolveShotSpec} from '../shot-director.js';
test('all 16 serializer dialect keys retain reviewed wording, negatives, references and framing',()=>{const outputs=goldenOutputs();expect(Object.keys(outputs)).toHaveLength(64);expect(outputs).toEqual(expected);});
test('serializer registry intentionally aliases NovelAI to Anima and has sixteen implementations',()=>{expect(getPromptSerializer('novelai')).toBe(getPromptSerializer('anima'));expect(new Set(PromptDialectIdSchema.options.map(getPromptSerializer)).size).toBe(16);});
test('golden prompts retain identity and budget invariants alongside exact wording',()=>{for(const [key,value]of Object.entries(goldenOutputs())){expect(value.prompt.length).toBeGreaterThan(20);if(key.endsWith('/long'))expect(value.prompt.length+value.negativePrompt.length).toBeLessThanOrEqual(1800);if(key.endsWith('/ensemble')){expect(value.prompt).toContain('Mira');expect(value.prompt).toContain('Jo');}if(key.endsWith('/solo')||key.endsWith('/long')){// Tag dialects intentionally identify a solo person by traits rather than a name.
if(!/^(anima|novelai|generic-tags)\//.test(key))expect(value.prompt).toContain('Mira');expect(value.prompt.toLowerCase()).toContain('silver');expect(value.prompt).toContain('green coat');}}});

test('compileModelPrompt + flux3-klein strips template headers, deduplicates subject names, and avoids duplicate smartphone opening', () => {
  const brief = {
    scene: 'Freecss Tower, Suite 4, Sparse communal dorm room with three iron beds, afternoon, Rain',
    subjects: 'Tavi Hollen, wire-thin build, black hair chopped short, green eyes',
    action: 'Tavi Hollen, a wire-thin young woman with black hair chopped short and green eyes, turning away from the window.',
    composition: 'medium close-up',
    lighting: 'grey window daylight',
    subjectMode: 'one' as const,
    framing: 'upper body' as const,
    referencePolicy: 'none' as const,
    sources: [],
    conflicts: [],
    subjectPreparation: {
      name: 'Tavi Hollen',
      identity: 'wire-thin build, black hair chopped short, green eyes, female',
      identitySource: 'saved appearance' as const,
      attire: null,
      attireSource: 'not supplied' as const,
      direction: 'smug, smirk, :3, closed mouth, crossed arms, from side',
      shortened: false,
      subjectsInPositive: true,
      subjectsInNegative: false,
    },
  };
  const styleDNA = {
    prefix: 'An unedited, candid iPhone 11 camera roll snapshot, taken handheld from a casual eye-level perspective with a 26mm wide-angle smartphone lens',
    suffix: 'Slightly soft focus and no professional grading',
    negative: '',
  };
  const outputPlan = resolveImageOutputPlan({ modelId: 'blackforestlabs/flux-3/klein/text-to-image', requestedRatio: '1:1' });
  const shotSpec = resolveShotSpec({ brief, outputPlan, styleDNA });
  const result = compileModelPrompt({
    brief,
    outputPlan,
    shotSpec,
    template: {
      id: 'custom-candid',
      name: 'Candid',
      useWhen: 'Candid',
      category: 'action',
      subjectMode: 'one',
      framing: 'upper body',
      cameraPolicy: 'directed',
      referencePolicy: 'none',
      safeAreaPolicy: 'none',
      positive: '{{style}}\nA natural candid portrait.\nGESTURE & MOMENT: {{action}}\nENVIRONMENT: {{scene}}\n{{subjects}}',
      negative: '',
      enabled: true,
    },
    styleDNA,
    profile: resolveImagePromptProfileV2('nanogpt', 'blackforestlabs/flux-3/klein/text-to-image'),
  });

  expect(result.prompt).not.toContain('GESTURE & MOMENT:');
  expect(result.prompt).not.toContain('ENVIRONMENT:');
  expect(result.prompt).not.toContain('Tavi Hollen (wire-thin build, black hair chopped short, green eyes, female, wearing everyday clothing suitable for the scene) is Tavi Hollen');
  expect(result.prompt).toContain('is turning away from the window, smug, smirk, closed mouth, crossed arms.');
  expect(result.prompt).not.toContain(':3');
  expect(result.prompt).not.toContain('from side');
  expect(result.prompt).not.toContain('.,');
  expect(result.prompt).not.toContain('Candid handheld smartphone photograph, set in');
  expect(result.prompt).toContain('An unedited, candid iPhone 11 camera roll snapshot, taken handheld from a casual eye-level perspective with a 26mm wide-angle smartphone lens, set in Freecss Tower, Suite 4,');
  expect(result.prompt).toContain('In the background, Freecss Tower, Suite 4 forms silhouettes');
});

test('generic-prose and gpt-image-25 handle regex metacharacter names and preserve ensemble cast + attire', () => {
  const soloBrief = {
    scene: 'Rainy street',
    subjects: 'Kira (Masked): silver hair',
    action: 'Kira (Masked) steps under the awning',
    composition: 'medium shot',
    lighting: 'streetlamps',
    subjectMode: 'one' as const,
    framing: 'upper body' as const,
    referencePolicy: 'none' as const,
    sources: [],
    conflicts: [],
    subjectPreparation: {
      name: 'Kira (Masked)',
      identity: 'silver hair',
      identitySource: 'saved appearance' as const,
      attire: 'raincoat',
      attireSource: 'picture cue' as const,
      direction: '',
      shortened: false,
      subjectsInPositive: true,
      subjectsInNegative: false,
    },
  };
  const outputPlan = resolveImageOutputPlan({ modelId: 'gpt-image-1', requestedRatio: '1:1' });
  const shotSpec = resolveShotSpec({ brief: soloBrief, outputPlan });

  const genericSolo = getPromptSerializer('generic-prose')({
    brief: soloBrief,
    shotSpec,
    styleDNA: {},
    profile: resolveImagePromptProfileV2('test', 'generic'),
    outputPlan,
    complexity: 'standard',
  });
  expect(genericSolo.prompt).toContain('Kira (Masked)');

  const gptProfile = { ...resolveImagePromptProfileV2('test', 'generic'), dialect: 'gpt-image-2.5' as const };
  const gptSolo = getPromptSerializer('gpt-image-2.5')({
    brief: soloBrief,
    shotSpec,
    styleDNA: {},
    profile: gptProfile,
    outputPlan,
    complexity: 'standard',
  });
  expect(gptSolo.prompt).toContain('Kira (Masked)');

  const ensembleBrief = {
    ...soloBrief,
    subjectMode: 'ensemble' as const,
    subjects: 'Brida Kessel: tall, amber eyes; wearing wool coat\nAleister Crowley: strawberry-blonde hair; wearing dark jacket',
    action: 'Brida Kessel holding Aleister Crowley wrist',
  };
  const ensembleShot = resolveShotSpec({ brief: ensembleBrief, outputPlan });

  const genericEns = getPromptSerializer('generic-prose')({
    brief: ensembleBrief,
    shotSpec: ensembleShot,
    styleDNA: {},
    profile: resolveImagePromptProfileV2('test', 'generic'),
    outputPlan,
    complexity: 'standard',
  });
  expect(genericEns.prompt).toContain('wearing wool coat');
  expect(genericEns.prompt).toContain('wearing dark jacket');

  const gptEns = getPromptSerializer('gpt-image-2.5')({
    brief: ensembleBrief,
    shotSpec: ensembleShot,
    styleDNA: {},
    profile: gptProfile,
    outputPlan,
    complexity: 'standard',
  });
  expect(gptEns.prompt).toContain('Brida Kessel');
  expect(gptEns.prompt).toContain('Aleister Crowley');
  expect(gptEns.prompt).toContain('dressed in wool coat');
  expect(gptEns.prompt).toContain('dressed in dark jacket');
});

test('Grok Imagine 2 keeps subject first with style prefix, empty scenes strip skin suffix & use architectural safe area, and custom lens/dof suppresses contradictions', () => {
  const soloBrief = {
    scene: 'Quiet rainy dorm room',
    subjects: 'Mira: silver hair, violet eyes',
    action: 'reading by the window',
    composition: 'medium shot',
    lighting: 'grey daylight',
    subjectMode: 'one' as const,
    framing: 'upper body' as const,
    referencePolicy: 'none' as const,
    sources: [],
    conflicts: [],
    subjectPreparation: {
      name: 'Mira',
      identity: 'silver hair, violet eyes',
      identitySource: 'saved appearance' as const,
      attire: null,
      attireSource: 'not supplied' as const,
      direction: '',
      shortened: false,
      subjectsInPositive: true,
      subjectsInNegative: false,
    },
  };
  const outputPlan = resolveImageOutputPlan({ modelId: 'grok-imagine-2', requestedRatio: '1:1' });
  const shotSpec = resolveShotSpec({ brief: soloBrief, outputPlan });
  const grokProfile = { ...resolveImagePromptProfileV2('test', 'generic'), dialect: 'grok-imagine-2' as const };
  const grokCompiled = compileModelPrompt({
    brief: soloBrief,
    outputPlan,
    shotSpec,
    styleDNA: { prefix: 'Cinematic photograph', suffix: 'subtle film grain' },
    profile: grokProfile,
  });
  expect(grokCompiled.prompt.startsWith('One visible person, named Mira')).toBe(true);
  expect(grokCompiled.prompt).toContain('Cinematic photograph.');
  expect(grokCompiled.warnings.some(w => w.includes('subject-first'))).toBe(false);

  const emptyBrief = {
    ...soloBrief,
    subjects: '',
    action: 'a dented copper kettle on a wooden table',
    subjectMode: 'none' as const,
    framing: 'wide' as const,
    subjectPreparation: undefined,
  };
  const emptyOutputPlan = resolveImageOutputPlan({ modelId: 'seedream-5', requestedRatio: '16:9' });
  const emptyShot = resolveShotSpec({ brief: emptyBrief, outputPlan: emptyOutputPlan, dialogueSafeAreaSetting: 'always' });
  const customPhotoStyle = {
    prefix: 'Candid iPhone 11 snapshot with a 26mm wide-angle smartphone lens and deep depth of field',
    suffix: 'Unretouched skin with visible pores, natural facial asymmetry, and stray flyaway hairs. Mild mobile color processing.',
  };

  const seedreamEmpty = compileModelPrompt({
    brief: emptyBrief,
    outputPlan: emptyOutputPlan,
    shotSpec: emptyShot,
    styleDNA: customPhotoStyle,
    profile: { ...resolveImagePromptProfileV2('test', 'generic'), dialect: 'seedream-5' as const },
  });
  expect(seedreamEmpty.prompt).not.toContain('Unretouched skin');
  expect(seedreamEmpty.prompt).not.toContain('visible pores');
  expect(seedreamEmpty.prompt).not.toContain('Frame faces, hands');
  expect(seedreamEmpty.prompt).toContain('architectural focal points');
  expect(seedreamEmpty.prompt).not.toContain('50mm lens');
  expect(seedreamEmpty.prompt).not.toContain('deep focus across all layers');

  const flux3Empty = compileModelPrompt({
    brief: emptyBrief,
    outputPlan: emptyOutputPlan,
    shotSpec: emptyShot,
    styleDNA: customPhotoStyle,
    profile: { ...resolveImagePromptProfileV2('test', 'generic'), dialect: 'flux3' as const },
  });
  expect(flux3Empty.prompt).not.toContain('Unretouched skin');
  expect(flux3Empty.prompt).toContain('architectural focal points');
  expect(flux3Empty.prompt).not.toContain('50mm lens');
});

test('Wave 1A: built-in styles avoid double affix injection, Ideogram Mode B avoids double prefix/suffix, and isPositiveOnlyModel covers all positive-only families', async () => {
  const { BUILTIN_SHARED_STYLES } = await import('../../../shared/image-styles.js');
  const { resolveStyleDNA } = await import('../../../shared/style-dna.js');
  const { isPositiveOnlyModel } = await import('../../../shared/image-payload-sanitizer.js');
  const { DEFAULT_CONFIG } = await import('../../../config.js');

  for (const preset of BUILTIN_SHARED_STYLES) {
    const resolved = resolveStyleDNA({
      ...DEFAULT_CONFIG,
      selectedSharedStyleId: preset.id,
      promptPrefix: preset.positive,
      promptSuffix: preset.suffix,
    });
    expect(resolved.styleDNA.prefix).toBeUndefined();
    expect(resolved.styleDNA.suffix).toBeUndefined();
  }

  for (const model of ['flux-3/pro', 'gpt-image-2.5', 'grok-imagine-2', 'seedream-5', 'z-image-turbo', 'anima', 'muse']) {
    expect(isPositiveOnlyModel(model)).toBe(true);
  }
  expect(isPositiveOnlyModel('qwen-image-3')).toBe(false);

  const brief = {
    scene: 'Quiet conservatory, rain on glass',
    subjects: 'Mira: silver hair, violet eyes; wearing green coat',
    action: 'Mira gazes through the misty panes.',
    composition: 'medium shot',
    lighting: 'cool overcast daylight',
    subjectMode: 'one' as const,
    framing: 'upper body' as const,
    referencePolicy: 'none' as const,
    sources: [],
    conflicts: [],
  };
  const outputPlan = resolveImageOutputPlan({ modelId: 'ideogram/v4/instant', requestedRatio: '16:9' });
  const shotSpec = resolveShotSpec({ brief, outputPlan, dialogueSafeAreaSetting: 'off' });
  const profile = resolveImagePromptProfileV2('nanogpt', 'ideogram/v4/instant', { ideogramPromptMode: 'structured-prose' });
  const compiled = compileModelPrompt({
    brief,
    outputPlan,
    shotSpec,
    styleDNA: { prefix: 'Editorial ink illustration', suffix: 'Crisp crosshatching' },
    profile,
  });
  expect(compiled.prompt.match(/Editorial ink illustration/g)?.length ?? 0).toBe(1);
  expect(compiled.prompt.match(/Crisp crosshatching/g)?.length ?? 0).toBe(1);
});

test('AI-001: custom promptPrefix/promptSuffix emit once across Ideogram, NovelAI, Grok, and Klein while explicit medium still emits', async () => {
  const { resolveStyleDNA } = await import('../../../shared/style-dna.js');
  const { normalizeConfig } = await import('../../../config.js');
  const resolved = resolveStyleDNA(normalizeConfig({
    promptPrefix: 'Shot on iPhone 11.',
    promptSuffix: 'Muted teal shadows.',
    negativePrompt: '',
  }));
  expect(resolved.styleDNA.mediumDerivedFromPrefix).toBe(true);

  const brief = {
    scene: 'Quiet conservatory, rain on glass',
    subjects: 'Valentina: dark hair; wearing burgundy coat\nAleister: pale hair; wearing navy jacket',
    action: 'Valentina speaks with Aleister.',
    composition: 'medium-wide shot',
    lighting: 'cool overcast daylight',
    subjectMode: 'ensemble' as const,
    framing: 'upper body' as const,
    referencePolicy: 'none' as const,
    sources: [],
    conflicts: [],
  };
  const outputPlan = resolveImageOutputPlan({ modelId: 'ideogram/v4/instant', requestedRatio: '16:9' });
  const shotSpec = resolveShotSpec({ brief, outputPlan, dialogueSafeAreaSetting: 'off' });

  for (const [provider, model, mode] of [
    ['nanogpt', 'ideogram/v4/instant', 'json'],
    ['nanogpt', 'ideogram/v4/instant', 'structured-prose'],
    ['novelai', 'nai-diffusion-4-5-full', undefined],
    ['nanogpt', 'grok-imagine-2', undefined],
    ['nanogpt', 'blackforestlabs/flux-3/klein/text-to-image', undefined],
  ] as const) {
    const profile = resolveImagePromptProfileV2(provider, model, mode ? { ideogramPromptMode: mode } : {});
    const compiled = compileModelPrompt({ brief, outputPlan, shotSpec, styleDNA: resolved.styleDNA, profile });
    const openingCount = compiled.prompt.match(/shot on iphone 11/gi)?.length ?? 0;
    const endingCount = compiled.prompt.match(/muted teal shadows/gi)?.length ?? 0;
    expect(openingCount).toBe(1);
    expect(endingCount).toBe(1);
  }

  // Independently configured medium (without mediumDerivedFromPrefix) still emits normally.
  const explicitIdeogram = compileModelPrompt({
    brief,
    outputPlan,
    shotSpec,
    styleDNA: { prefix: 'Editorial ink illustration', medium: 'gouache painting', suffix: 'Muted teal shadows.' },
    profile: resolveImagePromptProfileV2('nanogpt', 'ideogram/v4/instant', { ideogramPromptMode: 'json' }),
  });
  expect(explicitIdeogram.prompt).toContain('gouache painting');
});
