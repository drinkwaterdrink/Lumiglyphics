import { z } from 'zod';
import { NANOGPT_PROMPT_CAPABILITIES } from './image-prompt-capabilities.js';
import { ModelOutputCapabilitiesSchema, type ModelOutputCapabilities } from './model-output-capabilities.js';
import { NANOGPT_OUTPUT_CAPABILITIES } from './model-output-catalogue.js';
import type { PromptProfileSettings } from './image-prompt-profile.js';

export const PromptDialectIdSchema = z.enum([
  'flux3-klein',
  'flux3',
  'gpt-image-2.5',
  'grok-imagine-2',
  'qwen-image-3',
  'nano-banana-2.1',
  'seedream-5',
  'recraft-v4',
  'krea-2-turbo',
  'minimax-h3',
  'muse',
  'z-image-turbo',
  'anima',
  'novelai',
  'generic-prose',
  'generic-tags',
  'ideogram-v4'
]);
export type PromptDialectId = z.infer<typeof PromptDialectIdSchema>;

export const NegativePolicySchema = z.enum([
  'native',
  'positive-only',
  'unknown'
]);
export type NegativePolicy = z.infer<typeof NegativePolicySchema>;

export const SoftBudgetsSchema = z.object({
  simple: z.tuple([z.number().int().min(1), z.number().int().min(1)]),
  standard: z.tuple([z.number().int().min(1), z.number().int().min(1)]),
  complex: z.tuple([z.number().int().min(1), z.number().int().min(1)]),
  dense: z.tuple([z.number().int().min(1), z.number().int().min(1)])
}).strict();
export type SoftBudgets = z.infer<typeof SoftBudgetsSchema>;

export const ProfileFeaturesSchema = z.object({
  references: z.boolean().optional(),
  layoutBoxes: z.boolean().optional(),
  exactText: z.boolean().optional(),
  thinking: z.boolean().optional()
}).strict();
export type ProfileFeatures = z.infer<typeof ProfileFeaturesSchema>;

export const ImagePromptProfileV2Schema = z.object({
  version: z.literal(2),
  exactModel: z.string().min(1).max(256),
  family: z.string().min(1).max(64),
  dialect: PromptDialectIdSchema,
  serializerRevision: z.string().min(1).max(64),
  hardMaxCharacters: z.number().int().min(256).max(65000),
  capabilitySource: z.enum(['live', 'catalogue', 'fallback']),
  negativePolicy: NegativePolicySchema,
  softBudgets: SoftBudgetsSchema,
  promptExpansion: z.object({
    supported: z.boolean(),
    enabled: z.boolean().optional()
  }).strict().optional(),
  features: ProfileFeaturesSchema,
  ideogramMode: z.enum(['json', 'structured-prose']).optional(),
  outputCapabilities: ModelOutputCapabilitiesSchema.optional(),
  guidance: z.string().max(2400).optional()
}).strict();
export type ImagePromptProfileV2 = z.infer<typeof ImagePromptProfileV2Schema>;

export const V2_SERIALIZER_REVISION = '2026.10-rev1';

const DIALECT_BUDGETS: Record<PromptDialectId, SoftBudgets> = {
  'flux3-klein': {
    simple: [1100, 2600],
    standard: [1400, 3200],
    complex: [1800, 3600],
    dense: [2100, 4200]
  },
  flux3: {
    simple: [1000, 2400],
    standard: [1300, 3000],
    complex: [1700, 3500],
    dense: [2000, 4000]
  },
  'gpt-image-2.5': {
    simple: [950, 2300],
    standard: [1300, 3000],
    complex: [1650, 3500],
    dense: [2000, 4200]
  },
  'grok-imagine-2': {
    simple: [650, 1800],
    standard: [950, 2400],
    complex: [1200, 2900],
    dense: [1500, 3400]
  },
  'qwen-image-3': {
    simple: [350, 750],
    standard: [480, 760],
    complex: [580, 760],
    dense: [640, 760]
  },
  'nano-banana-2.1': {
    simple: [950, 2200],
    standard: [1350, 2800],
    complex: [1700, 3400],
    dense: [2100, 4000]
  },
  'seedream-5': {
    simple: [850, 2200],
    standard: [1200, 3000],
    complex: [1600, 4000],
    dense: [2000, 4800]
  },
  'recraft-v4': {
    simple: [900, 2600],
    standard: [1500, 4800],
    complex: [2400, 7000],
    dense: [3400, 9500]
  },
  'krea-2-turbo': {
    simple: [700, 1800],
    standard: [1100, 2800],
    complex: [1500, 3800],
    dense: [2000, 4800]
  },
  'minimax-h3': {
    simple: [800, 2000],
    standard: [1200, 3200],
    complex: [1700, 4400],
    dense: [2200, 5600]
  },
  muse: {
    simple: [900, 2600],
    standard: [1500, 4500],
    complex: [2400, 7000],
    dense: [3400, 9500]
  },
  'z-image-turbo': {
    simple: [400, 850],
    standard: [550, 1000],
    complex: [700, 1120],
    dense: [850, 1180]
  },
  anima: {
    simple: [350, 1000],
    standard: [550, 1350],
    complex: [750, 1700],
    dense: [950, 2100]
  },
  novelai: {
    simple: [350, 1000],
    standard: [550, 1350],
    complex: [750, 1750],
    dense: [950, 2100]
  },
  'generic-prose': {
    simple: [850, 2200],
    standard: [1250, 2800],
    complex: [1550, 3200],
    dense: [1850, 3600]
  },
  'generic-tags': {
    simple: [350, 950],
    standard: [500, 1300],
    complex: [700, 1650],
    dense: [850, 2000]
  },
  'ideogram-v4': {
    simple: [800, 2500],
    standard: [1500, 4500],
    complex: [2500, 7000],
    dense: [3500, 9500]
  }
};

const QWEN3_NO_EXPANSION_BUDGETS: SoftBudgets = {
  simple: [600, 1200],
  standard: [750, 1500],
  complex: [900, 1750],
  dense: [1050, 2000]
};

interface RouteDialectResolution {
  dialect: PromptDialectId;
  family: string;
  negativePolicy: NegativePolicy;
  features: ProfileFeatures;
  promptExpansion?: { supported: boolean; enabled?: boolean };
}

/**
 * Exact route matching takes absolute priority over generic family regex matching.
 * Models are explicitly distinguished to prevent cross-generational collisions
 * (e.g. FLUX.3 Klein != FLUX.2 Klein, Qwen 3 != Qwen 2.1, Grok != Animagine).
 */
export function resolveRouteDialect(
  provider: string,
  modelId: string,
  parameters?: Record<string, unknown>,
  settings?: PromptProfileSettings
): RouteDialectResolution {
  const normModel = modelId.trim().toLowerCase();
  const normProvider = provider.trim().toLowerCase();
  const ideogramMode = settings?.ideogramPromptMode ?? 'auto';
  const flux3KleinMode = settings?.flux3KleinPromptMode ?? 'auto';
  const museMode = settings?.musePromptMode ?? 'auto';

  // Manual Muse 2 override takes precedence:
  if (museMode === 'muse-2-brief') {
    return {
      dialect: 'muse',
      family: 'muse',
      negativePolicy: 'positive-only',
      features: { references: true, exactText: true, thinking: true }
    };
  }

  // Manual FLUX.3 Klein override takes precedence:
  if (flux3KleinMode === 'pup-caption') {
    return {
      dialect: 'flux3-klein',
      family: 'flux',
      negativePolicy: 'positive-only',
      features: { references: true, layoutBoxes: true, exactText: true }
    };
  }

  // Manual Ideogram override:
  if (ideogramMode === 'json' || ideogramMode === 'structured-prose') {
    return {
      dialect: 'ideogram-v4',
      family: 'ideogram',
      negativePolicy: 'positive-only',
      features: { references: true, exactText: true, layoutBoxes: true }
    };
  }

  if (ideogramMode === 'off' && normModel.includes('ideogram')) {
    return {
      dialect: 'generic-prose',
      family: 'ideogram',
      negativePolicy: 'positive-only',
      features: { references: true }
    };
  }

  if (museMode === 'off' && /(?:^|[\/._-])muse(?:[\/._-]|$)/.test(normModel)) {
    return {
      dialect: 'generic-prose',
      family: 'muse',
      negativePolicy: 'positive-only',
      features: { references: true, exactText: true }
    };
  }

  if (
    flux3KleinMode === 'off' &&
    (normModel === 'blackforestlabs/flux-3/klein/text-to-image' ||
      normModel === 'blackforestlabs/flux-3/klein/edit-image' ||
      normModel === 'blackforestlabs/flux-3/klein/base/text-to-image' ||
      normModel === 'blackforestlabs/flux-3/klein/base/edit-image' ||
      /(?:^|[\/._-])flux[-_.]?3.*klein/.test(normModel))
  ) {
    return {
      dialect: 'generic-prose',
      family: 'flux',
      negativePolicy: 'positive-only',
      features: { references: true }
    };
  }

  // Ideogram routes (NanoGPT & hosted endpoints)
  if (normModel.includes('ideogram')) {
    return {
      dialect: 'ideogram-v4',
      family: 'ideogram',
      negativePolicy: 'positive-only',
      features: { references: true, exactText: true, layoutBoxes: true }
    };
  }

  // NovelAI native provider
  if (normProvider === 'novelai') {
    return {
      dialect: 'novelai',
      family: 'novelai',
      negativePolicy: 'native',
      features: { references: true }
    };
  }

  // 1. FLUX.3 Klein vs FLUX.2 Klein vs generic FLUX
  // Exact routes: blackforestlabs/flux-3/klein/text-to-image, blackforestlabs/flux-3/klein/base/text-to-image, etc.
  if (
    normModel === 'blackforestlabs/flux-3/klein/text-to-image' ||
    normModel === 'blackforestlabs/flux-3/klein/edit-image' ||
    normModel === 'blackforestlabs/flux-3/klein/base/text-to-image' ||
    normModel === 'blackforestlabs/flux-3/klein/base/edit-image' ||
    /(?:^|[\/._-])flux[-_.]?3.*klein/.test(normModel)
  ) {
    return {
      dialect: 'flux3-klein',
      family: 'flux',
      negativePolicy: 'positive-only',
      features: { references: true, layoutBoxes: true, exactText: true }
    };
  }

  // General FLUX.3 routes (NOT Klein)
  if (
    normModel === 'black-forest-labs/flux-3/text-to-image' ||
    normModel === 'blackforestlabs/flux-3/pro/text-to-image' ||
    normModel === 'blackforestlabs/flux-3/dev/text-to-image' ||
    /(?:^|[\/._-])flux[-_.]?3/.test(normModel)
  ) {
    return {
      dialect: 'flux3',
      family: 'flux',
      negativePolicy: 'positive-only',
      features: { references: true }
    };
  }

  // FLUX.2 Klein or generic FLUX (FLUX.2 is NOT FLUX.3 Klein!)
  if (normModel.includes('flux-2') || normModel.includes('flux')) {
    return {
      dialect: 'generic-prose',
      family: 'flux',
      negativePolicy: normModel.startsWith('flux-2-') ? 'positive-only' : 'positive-only',
      features: { references: true }
    };
  }

  // 2. OpenAI GPT Image (1 / 2 / 2.5 Flare and Sunburst share dialect, distinct exactModel)
  if (
    normModel === 'openai/gpt-image-2.5/flare/text-to-image' ||
    normModel === 'openai/gpt-image-2.5/flare/edit' ||
    normModel === 'openai/gpt-image-2.5/sunburst/text-to-image' ||
    normModel === 'openai/gpt-image-2.5/sunburst/edit' ||
    /gpt-image-(?:1|2(?:\.5)?)(?:[\/._-]|$)/.test(normModel)
  ) {
    return {
      dialect: 'gpt-image-2.5',
      family: 'gpt-image',
      negativePolicy: 'positive-only',
      features: { exactText: true, references: true }
    };
  }

  // 3. xAI Grok Imagine (Animagine MUST NOT match Grok!)
  if (
    !normModel.includes('animagine') &&
    (normModel === 'xai/grok-imagine-image/v2.0/text-to-image' ||
      normModel === 'xai/grok-imagine-image/v2.0/edit' ||
      normModel === 'grok-imagine-image/v2.0' ||
      /(?:^|[\/._-])grok.*imagine/.test(normModel))
  ) {
    return {
      dialect: 'grok-imagine-2',
      family: 'grok',
      negativePolicy: 'positive-only',
      features: { references: true, exactText: true }
    };
  }

  // 4. Qwen Image 3 / 3 Pro vs Qwen 2.1
  // Qwen Image 3 supports native negatives; Qwen 2.1 is positive-only!
  if (
    normModel === 'qwen-image-3' ||
    normModel === 'qwen-image-3-pro' ||
    /(?:^|\/)qwen-image-3(?:-pro)?(?:\/|$)/.test(normModel)
  ) {
    const expansionEnabled = parameters?.prompt_expansion !== false;
    return {
      dialect: 'qwen-image-3',
      family: 'qwen',
      negativePolicy: 'native',
      features: { references: true, exactText: true },
      promptExpansion: {
        supported: true,
        enabled: expansionEnabled
      }
    };
  }

  // Qwen 2.1 and earlier Qwen
  if (/qwen/.test(normModel)) {
    return {
      dialect: 'generic-prose',
      family: 'qwen',
      negativePolicy: 'positive-only',
      features: { references: true }
    };
  }

  // 5. Nano Banana 2 / 2.1 / Pro (Google / provider aliases)
  if (
    normModel === 'nano-banana-2.1' ||
    normModel === 'gemini-nano-banana-2.1' ||
    normModel === 'google/nano-banana-2.1' ||
    normModel.includes('nano-banana-2.1') ||
    /^(?:google\/)?(?:gemini-)?nano-banana-(?:2(?:\.1)?|pro)(?:\/.*)?$/.test(normModel)
  ) {
    return {
      dialect: 'nano-banana-2.1',
      family: 'nano-banana',
      negativePolicy: 'positive-only',
      features: { references: true, thinking: true, exactText: true }
    };
  }

  // 6. ByteDance Seedream (v5 Flash/Pro/Lite & v4.x)
  if (/see[\s_-]?dream/.test(normModel)) {
    return {
      dialect: 'seedream-5',
      family: 'seedream',
      negativePolicy: 'positive-only',
      features: { references: true, exactText: true }
    };
  }

  // 7. Recraft (v4 / v4.1 Flash v2 / Pro vs v3)
  if (/recraft/.test(normModel)) {
    if (/v3/i.test(normModel)) {
      return {
        dialect: 'generic-prose',
        family: 'recraft',
        negativePolicy: 'positive-only',
        features: { references: true, exactText: true }
      };
    }
    return {
      dialect: 'recraft-v4',
      family: 'recraft',
      negativePolicy: 'positive-only',
      features: { references: true, exactText: true }
    };
  }

  // 8. Krea (Krea 2 / 3 Turbo)
  if (/(?:^|[\/._-])krea(?:[\/._-]|$)/.test(normModel)) {
    return {
      dialect: 'krea-2-turbo',
      family: 'krea',
      negativePolicy: 'positive-only',
      features: { references: true }
    };
  }

  // 9. MiniMax (H3 / Image-01)
  if (/minimax/.test(normModel)) {
    return {
      dialect: 'minimax-h3',
      family: 'minimax',
      negativePolicy: 'positive-only',
      features: { references: true, exactText: true }
    };
  }

  // 10. Meta Muse Image
  if (/(?:^|[\/._-])muse(?:[\/._-]|$)/.test(normModel)) {
    return {
      dialect: 'muse',
      family: 'muse',
      negativePolicy: 'positive-only',
      features: { references: true, exactText: true, thinking: true }
    };
  }

  // 11. Z-Image Turbo (S3-DiT, positive-only)
  if (/z[\s_-]?image/.test(normModel)) {
    return {
      dialect: 'z-image-turbo',
      family: 'z-image',
      negativePolicy: 'positive-only',
      features: { references: normModel.includes('image-to-image') }
    };
  }

  // 12. Anima (explicit tag-driven anime model)
  if (
    normModel === 'anima/text-to-image' ||
    normModel === 'anima/text-to-image-lora' ||
    /^anima(?:\/|$)/.test(normModel)
  ) {
    return {
      dialect: 'anima',
      family: 'anima',
      negativePolicy: 'positive-only',
      features: { references: false }
    };
  }

  // 13. Google Imagen / Gemini Flash Image & Midjourney aliases
  if (/imagen[-_.]?[34]/.test(normModel) || /gemini-2\.5-flash-image/.test(normModel)) {
    return {
      dialect: 'generic-prose',
      family: 'google',
      negativePolicy: 'positive-only',
      features: { references: true, exactText: true }
    };
  }
  if (/midjourney/.test(normModel)) {
    return {
      dialect: 'generic-prose',
      family: 'midjourney',
      negativePolicy: 'positive-only',
      features: { references: true }
    };
  }

  // 14. Tag-driven community models
  if (
    /(?:danbooru|pony|illustrious|animagine|aniflatmix|artiwaifu|wai-illustrious|hentai|anime|tags)/.test(normModel)
  ) {
    return {
      dialect: 'generic-tags',
      family: normModel.includes('pony') ? 'pony' : normModel.includes('illustrious') ? 'illustrious' : 'anime-generic',
      negativePolicy: 'unknown',
      features: {}
    };
  }

  // 14. Generic prose fallback
  return {
    dialect: 'generic-prose',
    family: 'generic',
    negativePolicy: 'unknown',
    features: {}
  };
}

export function resolveImagePromptProfileV2(
  provider: string | null | undefined,
  model: string | null | undefined,
  settings: PromptProfileSettings = {},
  liveLimits?: ReadonlyMap<string, number>,
  liveOutputs?: ReadonlyMap<string, ModelOutputCapabilities>,
  parameters?: Record<string, unknown>
): ImagePromptProfileV2 {
  const p = provider?.trim().toLowerCase() ?? '';
  const rawModel = model?.trim() ?? 'unknown';
  const id = rawModel;

  const resolution = resolveRouteDialect(p, id, parameters, settings);
  const dialect = resolution.dialect;
  const family = resolution.family;

  // Mechanical capability lookup:
  // Live provider metadata takes absolute precedence over bundled catalogue
  const liveLimit = p === 'nanogpt' ? liveLimits?.get(id) : undefined;
  const catalogueLimit =
    p === 'nanogpt' && Object.hasOwn(NANOGPT_PROMPT_CAPABILITIES, id)
      ? NANOGPT_PROMPT_CAPABILITIES[id]
      : undefined;

  const providerLimit = liveLimit ?? catalogueLimit;

  let capabilitySource: 'live' | 'catalogue' | 'fallback' = 'fallback';
  if (liveLimit !== undefined) {
    capabilitySource = 'live';
  } else if (catalogueLimit !== undefined) {
    capabilitySource = 'catalogue';
  }

  // Fallback defaults per dialect when provider ceiling is unknown
  const dialectFallbackCeiling: Record<PromptDialectId, number> = {
    'flux3-klein': 10000,
    flux3: 6000,
    'gpt-image-2.5': 32000,
    'grok-imagine-2': 8000,
    'qwen-image-3': resolution.promptExpansion?.enabled === false ? 2000 : 800,
    'nano-banana-2.1': 50000,
    'seedream-5': /lite/i.test(rawModel) ? 3000 : 5000,
    'recraft-v4': 10000,
    'krea-2-turbo': 5000,
    'minimax-h3': 6000,
    muse: 10000,
    'z-image-turbo': 1200,
    anima: 3000,
    novelai: 3000,
    'generic-prose': 3000,
    'generic-tags': 3000,
    'ideogram-v4': 10000
  };

  const defaultCeiling = providerLimit ?? dialectFallbackCeiling[dialect] ?? 3000;

  // Manual user budget override is authoritative up to the provider ceiling
  let hardMaxCharacters = defaultCeiling;
  if (settings.imagePromptBudgetOverride && typeof settings.imagePromptBudget === 'number' && Number.isFinite(settings.imagePromptBudget)) {
    const manualBudget = Math.min(65000, Math.max(256, Math.trunc(settings.imagePromptBudget)));
    hardMaxCharacters = providerLimit !== undefined ? Math.min(manualBudget, providerLimit) : manualBudget;
  }

  // Live output capabilities vs bundled catalogue
  const liveOutput = p === 'nanogpt' ? liveOutputs?.get(id) : undefined;
  const catalogueOutput =
    p === 'nanogpt' && Object.hasOwn(NANOGPT_OUTPUT_CAPABILITIES, id)
      ? NANOGPT_OUTPUT_CAPABILITIES[id]
      : undefined;
  const outputCapabilities = liveOutput ?? catalogueOutput;

  // Soft budgets tuning
  let softBudgets = DIALECT_BUDGETS[dialect];
  if (dialect === 'qwen-image-3' && resolution.promptExpansion?.enabled === false) {
    softBudgets = QWEN3_NO_EXPANSION_BUDGETS;
  }

  return ImagePromptProfileV2Schema.parse({
    version: 2,
    exactModel: rawModel,
    family,
    dialect,
    serializerRevision: V2_SERIALIZER_REVISION,
    hardMaxCharacters,
    capabilitySource,
    negativePolicy: resolution.negativePolicy,
    softBudgets,
    ...(resolution.promptExpansion ? { promptExpansion: resolution.promptExpansion } : {}),
    features: resolution.features,
    ...(dialect === 'ideogram-v4' ? { ideogramMode: settings.ideogramPromptMode === 'structured-prose' ? 'structured-prose' : 'json' } : {}),
    ...(outputCapabilities ? { outputCapabilities } : {}),
    guidance: `Dialect: ${dialect}. Model-aware Prompt Engine v2.`
  });
}
