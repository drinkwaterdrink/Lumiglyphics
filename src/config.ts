import { DEFAULT_SIDECAR_COLLECTION, normalizeSidecarCollection, type SidecarCollection } from "./shared/sidecar-collection.js";
import { normalizeTooltipPreferences, type TooltipPreferences } from "./shared/dossiers.js";
import { normalizeTrackerMappings, type TrackerMappings } from "./shared/tracker-mappings.js";
import { normalizeImageOutputRatio, type ImageOutputRatio } from "./shared/image-output.js";
import { normalizeContextSources, type ContextSourcesConfig } from './shared/context-sources.js';
import { DEFAULT_SPEECH_SETTINGS, normalizeSpeechSettings, type SpeechSettings } from "./speech-config.js";
import { DEFAULT_READER_PREFERENCES, normalizeReaderPreferences, type ReaderPreferences } from "./shared/reader-preferences.js";
import { BUILTIN_IMAGE_TEMPLATES, migrateImageTemplates, upgradeImageTemplates, type ImageTemplate } from "./shared/image-templates.js";
import { normalizeRpgMode, type RpgMode } from "./shared/rpg-state.js";
import { STAGE_VISUAL_PROPS_MODES, type StageVisualPropsMode } from "./shared/panels.js";

export type VisualNovelMode = "standard" | "cyoa";

export const SCENE_IMAGE_FITS = ["cover", "contain", "fill", "none", "scale-down"] as const;
export type VisualNovelSceneImageFit = (typeof SCENE_IMAGE_FITS)[number];

/**
 * How strongly one-shot stage effects (shake, flash, zoom) are presented.
 * - "full": every planned effect plays (the pre-redesign behavior, the default);
 * - "gentle": strong shakes and screen flashes are dropped or softened;
 * - "off": no one-shot effects at all.
 * The OS `prefers-reduced-motion` setting is honored by the theme CSS on top of
 * this and is never overridden by it.
 */
export const EFFECT_INTENSITIES = ["off", "gentle", "full"] as const;
export type VisualNovelEffectIntensity = (typeof EFFECT_INTENSITIES)[number];
/**
 * How inline text effects (<shake>, <rainbow>, ... see src/shared/text-effects.ts)
 * render in dialogue: "animated" plays them, "static" keeps their colour and
 * styling without motion, "off" shows plain text. OS reduced-motion always
 * downgrades "animated" to "static".
 */
export const TEXT_EFFECT_MODES = ["animated", "static", "off"] as const;
export type VisualNovelTextEffectMode = (typeof TEXT_EFFECT_MODES)[number];
export const IDEOGRAM_PROMPT_MODES = ["auto", "json", "structured-prose", "off"] as const;
export type IdeogramPromptMode = (typeof IDEOGRAM_PROMPT_MODES)[number];
export const FLUX3_KLEIN_PROMPT_MODES = ["auto", "pup-caption", "off"] as const;
export type Flux3KleinPromptMode = (typeof FLUX3_KLEIN_PROMPT_MODES)[number];
import { CONTENT_FIDELITY_MODES, type ContentFidelityMode } from "./shared/content-fidelity.js";
export { CONTENT_FIDELITY_MODES, type ContentFidelityMode };
export const MUSE_PROMPT_MODES = ["auto", "muse-2-brief", "off"] as const;
export type MusePromptMode = (typeof MUSE_PROMPT_MODES)[number];

/**
 * Where a character's reference anchor image comes from.
 * - "captured": the first render of the character in the chat (the default, unchanged behaviour);
 * - "card": one fixed sprite per character resolved from the card's assets. Characters the card
 *   does not know still use captured renders.
 */
export const IMAGE_GENERATION_TRIGGERS = ["per-beat", "scene-change"] as const;
export type ImageGenerationTrigger = (typeof IMAGE_GENERATION_TRIGGERS)[number];

export const IMAGE_REUSE_POLICIES = ["off", "exact", "smart-delta", "scene-only"] as const;
export type VisualNovelImageReusePolicy = (typeof IMAGE_REUSE_POLICIES)[number];

export const REFERENCE_SOURCES = ["captured", "card"] as const;
export type VisualNovelReferenceSource = (typeof REFERENCE_SOURCES)[number];

export const NARRATIVE_DIRECTOR_MODES = ["deterministic", "ai-assisted"] as const;
export type VisualNovelNarrativeDirectorMode = (typeof NARRATIVE_DIRECTOR_MODES)[number];

export const CHARACTER_THOUGHTS_MODES = ["peek", "hidden"] as const;
export type CharacterThoughtsMode = (typeof CHARACTER_THOUGHTS_MODES)[number];

/** Dialogue text scale bounds (multiplier over the theme's dialogue font size). */
export const TEXT_SCALE_MIN = 0.8;
export const TEXT_SCALE_MAX = 1.6;

/**
 * The canonical, host-neutral set of built-in visual-novel theme presets.
 *
 * These identifiers are the single source of truth shared by the backend config
 * normalization (src/config.ts), the frontend preset CSS map, and the stage /
 * settings wiring. They deliberately live here — not in the frontend `theme`
 * module — so the shared config never imports browser or frontend code.
 */
import { THEME_PRESET_IDS } from "./shared/theme-preset-ids.js";
export { THEME_PRESET_IDS };

export type VisualNovelThemePreset = (typeof THEME_PRESET_IDS)[number];

/** A named prompt preset: a positive (prefix) and a negative block. */
export type VisualNovelPromptPreset = {
  id: string;
  name: string;
  positive: string;
  /** Absent on legacy presets: selecting one keeps the existing suffix. */
  suffix?: string;
  negative: string;
};

export type VisualNovelConfig = {
  themePreset: VisualNovelThemePreset;
  fallbackScenery: "auto" | "none" | "celestial" | "botanical" | "deco" | "halftone" | "manuscript" | "ink";
  enabled: boolean;
  autoEnter: boolean;
  mode: VisualNovelMode;
  rpgMode: RpgMode;
  sceneImageFit: VisualNovelSceneImageFit;
  imageReusePolicy: VisualNovelImageReusePolicy;
  castMode: boolean;
  dataSaverMode:boolean;
  relationshipTrackerEnabled:boolean;
  castAbsenceDisplay: "hide"|"dim";
  musicTransitionPolicy: "cue"|"location";
  debugLogging: boolean;
  /** Show a per-reply line of model calls, tokens and images in the reader. Off by default. */
  showReplyCost: boolean;
  /** Show the "Pin a card from this reply" panels menu button in the reader topbar. Off by default. */
  showPanelsMenu: boolean;
  /** How in-story HTML visuals & props surface on the VN stage ("auto_open" | "pill" | "off"). */
  stageVisualPropsMode: StageVisualPropsMode;
  /** How private <true_thoughts> blocks surface on the VN stage ("peek" | "hidden"). */
  characterThoughtsMode: CharacterThoughtsMode;
  generateImages: boolean;
  imageGenerationTrigger: ImageGenerationTrigger;
  fillImageTarget: boolean;
  reviewImages: boolean;
  dynamicImageTemplates: boolean;
  defaultImageTemplateId: string;
  imageTemplates: ImageTemplate[];
  presentationRulesAllowStyleOverride?: boolean;
  imagePromptEngineVersion?: 1 | 2;
  ideogramPromptMode?: IdeogramPromptMode;
  flux3KleinPromptMode?: Flux3KleinPromptMode;
  musePromptMode?: MusePromptMode;
  contentFidelityMode?: ContentFidelityMode;
  dialogueSafeArea: "auto" | "always" | "off";
  imageFramingDirector?: boolean;
  spatialFrustumEnabled: boolean;
  chromaticLutEnabled: boolean;
  mindLedgerEnabled: boolean;
  chapterCodexEnabled: boolean;
  /** Interactive Blueprint Mini-Map drawer on location pin + spatial room geometry grounding. */
  atlasMiniMapEnabled: boolean;
  /** Poker-face vs. inner-feeling micro-expressions in portraits + zero-LLM TTS vocal delivery cues. */
  subtextDirectionEnabled: boolean;
  /** Live Relationship Matrix, Emotional Dams & two-shot body-language spacing in Character Folio & prompts. */
  liveRelationshipMatrixEnabled: boolean;
  /** Temporary physical conditions layer (rain-soaked, flush/buzz, bandages, fatigue) in DNA & prompts. */
  transientConditionsEnabled: boolean;
  /** Quietly weave room-planted Chekhov props / seeds into background scene artwork. */
  chekhovPropsEnabled: boolean;
  /** Surface public <meanwhile> / [[vexa_meanwhile]] off-screen vignettes as cutaway postcards. */
  meanwhileCutawaysEnabled: boolean;
  /** Map preset [[state:arc]] / [[pacing]] to automatic chapter cards and subtle BGM pacing. */
  arcPacingSynergyEnabled: boolean;
  /** Map preset [[weather]] / [[lighting]] to procedural ambient particles and fallback rim tint. */
  worldWeatherLightingSynergyEnabled: boolean;
  /** Map preset [[audio]] occlusion zones to indoor/outdoor muffling for ambient & BGM audio. */
  spatialAcousticsSynergyEnabled: boolean;
  /** Surface preset [[state:inv]] items, status, titles, and wealth tier as a stage pack pill. */
  stageInventoryPillEnabled: boolean;
  narrativeDirectorEnabled: boolean;
  narrativeDirectorMode: VisualNovelNarrativeDirectorMode;
  imagePromptDetail?: "auto" | "compact" | "standard" | "detailed";
  imagePromptFormat: "description" | "tags";
  automaticImagePromptSettings: boolean;
  imagePromptBudgetOverride: boolean;
  imagePromptBudget: number;
  /** Optional opt-in PNG -> WebP conversion after saving generated images. */
  optimizeSavedImagesWebp: boolean;
  /** WebP encoder quality (70–100) when optimizeSavedImagesWebp is enabled. */
  webpQuality: number;
  /** Maximum output tokens for every Director / AI helper text call. */
  aiTokenBudget: number;
  imageOutputAspectRatio: ImageOutputRatio;
  imageResolutionPreference?: "standard" | "high" | "ultra";
  collectEntityReferences: boolean;
  persistentLocationArt: boolean;
  persistentCastArt: boolean;
  documentImageMode?: "on-click" | "auto";
  documentImageConnectionId?: string;
  documentImageModel?: string;
  tooltips: TooltipPreferences;
  strictDocumentSensing: boolean;
  includeSimTrackerContext: boolean;
  simTrackerMappings: TrackerMappings;
  contextSources: ContextSourcesConfig;
  /** Anchor each character's appearance to their captured reference portrait. */
  referenceAnchoring: boolean;
  /** Where the reference anchor image comes from ("captured" render or "card" sprite). */
  referenceSource: VisualNovelReferenceSource;
  generateChoices: boolean;
  parserConnectionId: string | null;
  plannerReasoning: "off" | "inherit" | "auto" | "low" | "medium" | "high";
  sidecarConnectionId: string | null;
  sidecarCollection: SidecarCollection;
  sidecarExecutionMode: "unified" | "multi-pass";
  sidecarModel: string;
  sidecarUseForAutofill: boolean;
  systemOneMode: "off" | "compare" | "on";
  systemOneApiUrl: string;
  systemOneModel: string;
  parserParameters: Record<string, unknown>;
  imageConnectionId: string | null;
  imageModel: string;
  imageParameters: Record<string, unknown>;
  /** Model-level generation controls (forwarded in image parameters when supported). */
  imageSafetyChecker: boolean;
  imagePromptExpansion: boolean;
  imageSeed: number | null;
  imageLoras: Array<{ path: string; scale: number }>;
  ideogramMagicPrompt: "AUTO" | "ON" | "OFF";
  ideogramStyleType: "AUTO" | "GENERAL" | "REALISTIC" | "DESIGN";
  museThinkingLevel: "high" | "low";
  recraftStyle: string;
  maxImagesPerTurn: number;
  imageConcurrency: number;
  includeRecentMessages: number;
  includeCharacterContext: boolean;
  includePersonaContext: boolean;
  includeLorebookContext: boolean;
  promptPrefix: string;
  promptSuffix: string;
  negativePrompt: string;
  selectedSharedStyleId?: string|null;
  promptPresets: VisualNovelPromptPreset[];
  /** Append character creation/source reference to character tags: Character \(Source\) */
  originalReference: boolean;
  /** Creation/source name (e.g. "doki doki literature club") */
  originalCreationName: string;
  novelAiQualityTags: boolean;
  novelAiUseDefaultNegative: boolean;
  customPlannerInstructions: string;
  referencePromptOverride?: string;
  characterDnaPromptOverride?: string;
  characterDnaPolishOverride?: string;
  locationDnaPromptOverride?: string;
  itemDnaPromptOverride?: string;
  documentComposerOverride?: string;
  promptSynthesizerOverride?: string;
  promptEngineerOverride?: string;
  narrativeDirectorPromptOverride?: string;
  framingDirectorPromptOverride?: string;
  /** Optional AI Prompt Synthesizer mode for initial image prompt assembly. */
  imagePromptSynthesizerMode: "off" | "batched" | "per-picture";
  systemPromptProfiles?: Record<string, {
    id: string;
    name: string;
    plannerPrompt?: string;
    referencePrompt?: string;
    characterDnaPrompt?: string;
    characterDnaPolishPrompt?: string;
    locationDnaPrompt?: string;
    itemDnaPrompt?: string;
    documentComposerPrompt?: string;
    promptSynthesizerPrompt?: string;
    promptEngineerPrompt?: string;
    narrativeDirectorPrompt?: string;
    framingDirectorPrompt?: string;
  }>;
  activeSystemPromptProfileId?: string;
  customCss: string;
  ignoredTags: string;
  displayRegexRules: string;
  useNativeCardImages: boolean;
  textSpeed: number;
  autoPlayDelay: number;
  skipMode: "read" | "all";
  /** Presentation strength of one-shot stage effects. Default "full" keeps existing playback. */
  effectIntensity: VisualNovelEffectIntensity;
  filmGrain: boolean;
  disabledSceneEffects: string[];
  /** Inline dialogue text effects (<shake>, <rainbow>, ...). Default "animated". */
  textEffects: VisualNovelTextEffectMode;
  /** Dialogue text size multiplier, 1 = the theme's own size. */
  textScale: number;
  readerPreferences: ReaderPreferences;
  audioDirectory: string;
  bgmVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  builtInAudioEnabled: boolean;
  /** Default-off speech (TTS) settings. See src/speech-config.ts. */
  speech: SpeechSettings;
};

export const DEFAULT_CONFIG: VisualNovelConfig = {
  themePreset: "lumiverse",
  fallbackScenery: "auto",
  enabled: true,
  autoEnter: false,
  mode: "standard",
  rpgMode: "off",
  sceneImageFit: "cover",
  imageReusePolicy: "exact",
  castMode: false,
  dataSaverMode:false,
  relationshipTrackerEnabled:false,
  castAbsenceDisplay:"hide",
  musicTransitionPolicy:"cue",
  debugLogging: false,
  showReplyCost: false,
  showPanelsMenu: false,
  stageVisualPropsMode: "auto_open",
  characterThoughtsMode: "peek",
  generateImages: true,
  imageGenerationTrigger: "per-beat",
  fillImageTarget: false,
  reviewImages: true,
  dynamicImageTemplates: false,
  defaultImageTemplateId: "portrait",
  imageTemplates: BUILTIN_IMAGE_TEMPLATES.map(template => ({ ...template })),
  presentationRulesAllowStyleOverride: false,
  imagePromptEngineVersion: 2,
  ideogramPromptMode: "auto",
  flux3KleinPromptMode: "auto",
  musePromptMode: "auto",
  contentFidelityMode: "standard",
  dialogueSafeArea: "auto",
  imageFramingDirector: true,
  spatialFrustumEnabled: true,
  chromaticLutEnabled: true,
  mindLedgerEnabled: true,
  chapterCodexEnabled: true,
  atlasMiniMapEnabled: true,
  subtextDirectionEnabled: true,
  liveRelationshipMatrixEnabled: true,
  transientConditionsEnabled: true,
  chekhovPropsEnabled: true,
  meanwhileCutawaysEnabled: true,
  arcPacingSynergyEnabled: true,
  worldWeatherLightingSynergyEnabled: true,
  spatialAcousticsSynergyEnabled: true,
  stageInventoryPillEnabled: true,
  narrativeDirectorEnabled: false,
  narrativeDirectorMode: "deterministic",
  imagePromptDetail: "auto",
  imagePromptFormat: "description",
  automaticImagePromptSettings: true,
  imagePromptBudgetOverride: false,
  imagePromptBudget: 3000,
  optimizeSavedImagesWebp: false,
  webpQuality: 92,
  aiTokenBudget: 12000,
  imageOutputAspectRatio: "default",
  imageResolutionPreference: "standard",
  collectEntityReferences: false,
  persistentLocationArt: false,
  persistentCastArt: false,
  documentImageMode: "on-click",
  documentImageConnectionId: "",
  documentImageModel: "",
  tooltips: normalizeTooltipPreferences({}),
  strictDocumentSensing: true,
  includeSimTrackerContext: true,
  simTrackerMappings: normalizeTrackerMappings({}),
  contextSources: normalizeContextSources({}),
  referenceAnchoring: true,
  referenceSource: "captured",
  generateChoices: true,
  parserConnectionId: null,
  plannerReasoning: "off",
  sidecarConnectionId: null,
  sidecarCollection: DEFAULT_SIDECAR_COLLECTION,
  sidecarExecutionMode: "unified",
  sidecarModel: "",
  sidecarUseForAutofill: true,
  systemOneMode: "off",
  systemOneApiUrl: "https://api.typesafe.ai",
  systemOneModel: "jev-latest",
  parserParameters: {},
  imageConnectionId: null,
  imageModel: "",
  imageParameters: {},
  imageSafetyChecker: false,
  imagePromptExpansion: false,
  imageSeed: null,
  imageLoras: [],
  ideogramMagicPrompt: "OFF",
  ideogramStyleType: "AUTO",
  museThinkingLevel: "high",
  recraftStyle: "",
  maxImagesPerTurn: 4,
  imageConcurrency: 2,
  includeRecentMessages: 8,
  includeCharacterContext: true,
  includePersonaContext: true,
  includeLorebookContext: false,
  promptPrefix: "masterpiece, best quality, anime visual novel scene",
  promptSuffix: "",
  negativePrompt: "low quality, blurry, malformed hands, text, subtitles, speech bubble, watermark, logo, frame, border",
  selectedSharedStyleId: null,
  promptPresets: [],
  originalReference: false,
  originalCreationName: "",
  novelAiQualityTags: true,
  novelAiUseDefaultNegative: true,
  customPlannerInstructions: "",
  referencePromptOverride: "",
  characterDnaPromptOverride: "",
  characterDnaPolishOverride: "",
  locationDnaPromptOverride: "",
  itemDnaPromptOverride: "",
  documentComposerOverride: "",
  promptSynthesizerOverride: "",
  promptEngineerOverride: "",
  narrativeDirectorPromptOverride: "",
  framingDirectorPromptOverride: "",
  imagePromptSynthesizerMode: "off",
  systemPromptProfiles: {},
  activeSystemPromptProfileId: "default",
  customCss: "",
  ignoredTags: "",
  displayRegexRules: "",
  useNativeCardImages: false,
  textSpeed: 20,
  autoPlayDelay: 2000,
  skipMode: "read",
  effectIntensity: "full",
  filmGrain: false,
  disabledSceneEffects: [],
  textEffects: "animated",
  textScale: 1,
  readerPreferences: DEFAULT_READER_PREFERENCES,
  audioDirectory: "",
  bgmVolume: 0.7,
  sfxVolume: 0.8,
  ambientVolume: 0.45,
  builtInAudioEnabled: true,
  speech: DEFAULT_SPEECH_SETTINGS,
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function nullableString(value: unknown): string | null {
  const normalized = typeof value === "string" ? value.trim() : "";
  return normalized || null;
}

function stringValue(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function floatBetween(value: unknown, minimum: number, maximum: number, fallback: number): number {
  if (value === null || value === undefined || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number)
    ? Math.min(maximum, Math.max(minimum, number))
    : fallback;
}

function integer(value: unknown, minimum: number, maximum: number, fallback: number): number {
  const number = Number(value);
  return Number.isFinite(number)
    ? Math.min(maximum, Math.max(minimum, Math.round(number)))
    : fallback;
}

function promptPresetList(value: unknown): VisualNovelPromptPreset[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const presets: VisualNovelPromptPreset[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const record = raw as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id.trim() : "";
    const name = typeof record.name === "string" ? record.name.trim() : "";
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    presets.push({
      id,
      name,
      positive: typeof record.positive === "string" ? record.positive : "",
      ...(typeof record.suffix === "string" ? { suffix: record.suffix } : {}),
      negative: typeof record.negative === "string" ? record.negative : ""
    });
    if (presets.length >= 32) break;
  }
  return presets;
}

function referenceSource(value: unknown): VisualNovelReferenceSource {
  return typeof value === "string" && (REFERENCE_SOURCES as readonly string[]).includes(value)
    ? value as VisualNovelReferenceSource
    : DEFAULT_CONFIG.referenceSource;
}

function effectIntensity(value: unknown): VisualNovelEffectIntensity {
  return typeof value === "string" && (EFFECT_INTENSITIES as readonly string[]).includes(value)
    ? value as VisualNovelEffectIntensity
    : DEFAULT_CONFIG.effectIntensity;
}

function textEffectMode(value: unknown): VisualNovelTextEffectMode {
  return typeof value === "string" && (TEXT_EFFECT_MODES as readonly string[]).includes(value)
    ? value as VisualNovelTextEffectMode
    : DEFAULT_CONFIG.textEffects;
}

function textScale(value: unknown): number {
  const scale = floatBetween(value, TEXT_SCALE_MIN, TEXT_SCALE_MAX, DEFAULT_CONFIG.textScale);
  return Math.round(scale * 100) / 100;
}

function sceneImageFit(value: unknown): VisualNovelSceneImageFit {
  return typeof value === "string" && (SCENE_IMAGE_FITS as readonly string[]).includes(value)
    ? value as VisualNovelSceneImageFit
    : DEFAULT_CONFIG.sceneImageFit;
}

function imageReusePolicy(value: unknown): VisualNovelImageReusePolicy {
  return typeof value === "string" && (IMAGE_REUSE_POLICIES as readonly string[]).includes(value)
    ? value as VisualNovelImageReusePolicy
    : DEFAULT_CONFIG.imageReusePolicy;
}

function narrativeDirectorMode(value: unknown): VisualNovelNarrativeDirectorMode {
  return typeof value === "string" && (NARRATIVE_DIRECTOR_MODES as readonly string[]).includes(value)
    ? value as VisualNovelNarrativeDirectorMode
    : DEFAULT_CONFIG.narrativeDirectorMode;
}


/**
 * The pre-1.0 default prompt suffix duplicated camera framing as prose. The
 * compact Inlay-style camera tags now own framing, so the exact legacy default
 * is retired to an empty suffix; any user-customized suffix is preserved.
 */
const LEGACY_DEFAULT_PROMPT_SUFFIX = "wide composition, centered subject, stable eye-level camera, dialogue-safe lower frame";

function retiredLegacySuffix(value: string): string {
  return value.trim() === LEGACY_DEFAULT_PROMPT_SUFFIX ? "" : value;
}

/**
 * F9: content-addressed normalization memo. A turn calls `loadConfig` from
 * many sites, and each normalization rebuilds ~62 fields and re-runs the
 * 32-template image upgrade. Normalization is a pure function of its raw
 * input, so identical content can safely reuse one build. The key is a length
 * + 53-bit content signature; hits return a shallow clone so a caller writing
 * a top-level field can never poison the cached build. Non-serializable input
 * (circular refs, BigInt) simply bypasses the memo.
 */
const CONFIG_MEMO_LIMIT = 16;
const configMemo = new Map<string, VisualNovelConfig>();
export function clearConfigMemo(): void { configMemo.clear(); }
function hash53(source: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let index = 0; index < source.length; index += 1) {
    const code = source.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

export const DEFAULT_AI_TOKEN_BUDGET = 12000;

/** Output-token ceiling for AI helper calls; `minimum` keeps feature-specific floors. */
export function resolveAiTokenBudget(config?: { aiTokenBudget?: number } | null, minimum = 0): number {
  const configured = typeof config?.aiTokenBudget === "number" && Number.isFinite(config.aiTokenBudget)
    ? Math.max(1024, Math.min(65536, Math.round(config.aiTokenBudget)))
    : DEFAULT_AI_TOKEN_BUDGET;
  return Math.max(configured, minimum);
}

export function normalizeConfig(value: unknown): VisualNovelConfig {
  const input = record(value);
  let signature: string | null = null;
  try {
    const serialized = JSON.stringify(input);
    signature = `${serialized.length}:${hash53(serialized)}`;
  } catch {
    // Non-serializable input cannot be content-keyed; normalize uncached.
  }
  if (signature !== null) {
    const cached = configMemo.get(signature);
    if (cached) {
      configMemo.delete(signature);
      configMemo.set(signature, cached); // LRU touch
      return structuredClone(cached);
    }
    const built = normalizeConfigUncached(input);
    if (configMemo.size >= CONFIG_MEMO_LIMIT) configMemo.delete(configMemo.keys().next().value!);
    configMemo.set(signature, built);
    return structuredClone(built);
  }
  return normalizeConfigUncached(input);
}

function normalizeConfigUncached(input: Record<string, unknown>): VisualNovelConfig {
  const rawThemePreset = input.themePreset === "golden-hour" ? "vaporwave-plaza" : input.themePreset;
  const themePreset = (THEME_PRESET_IDS as readonly string[]).includes(rawThemePreset as string)
    ? rawThemePreset as VisualNovelThemePreset
    : "lumiverse";
  return {
    themePreset,
    fallbackScenery: typeof input.fallbackScenery === "string" && ["auto", "none", "celestial", "botanical", "deco", "halftone", "manuscript", "ink"].includes(input.fallbackScenery)
      ? input.fallbackScenery as VisualNovelConfig["fallbackScenery"]
      : "auto",
    enabled: bool(input.enabled, DEFAULT_CONFIG.enabled),
    autoEnter: bool(input.autoEnter, DEFAULT_CONFIG.autoEnter),
    mode: input.mode === "cyoa" ? "cyoa" : "standard",
    rpgMode: normalizeRpgMode(input.rpgMode),
    sceneImageFit: sceneImageFit(input.sceneImageFit),
    imageReusePolicy: imageReusePolicy(input.imageReusePolicy),
    castMode: bool(input.castMode, false),
    dataSaverMode:bool(input.dataSaverMode,false),
    relationshipTrackerEnabled:bool(input.relationshipTrackerEnabled,false),
    castAbsenceDisplay:input.castAbsenceDisplay==="dim"?"dim":"hide",
    musicTransitionPolicy:input.musicTransitionPolicy==="location"?"location":"cue",
    debugLogging: bool(input.debugLogging, DEFAULT_CONFIG.debugLogging),
    showReplyCost: bool(input.showReplyCost, DEFAULT_CONFIG.showReplyCost),
    showPanelsMenu: bool(input.showPanelsMenu, DEFAULT_CONFIG.showPanelsMenu),
    stageVisualPropsMode: (STAGE_VISUAL_PROPS_MODES as readonly string[]).includes(input.stageVisualPropsMode as string)
      ? (input.stageVisualPropsMode as StageVisualPropsMode)
      : DEFAULT_CONFIG.stageVisualPropsMode,
    characterThoughtsMode: input.characterThoughtsMode === "hidden" ? "hidden" : "peek",
    generateImages: bool(input.generateImages, DEFAULT_CONFIG.generateImages),
    imageGenerationTrigger: input.imageGenerationTrigger === "scene-change" ? "scene-change" : "per-beat",
    fillImageTarget: input.fillImageTarget === true,
    reviewImages: bool(input.reviewImages, DEFAULT_CONFIG.reviewImages),
    dynamicImageTemplates: bool(input.dynamicImageTemplates, false),
    defaultImageTemplateId: nullableString(input.defaultImageTemplateId) ?? "portrait",
    imageTemplates: input.imageTemplates === undefined ? migrateImageTemplates(promptPresetList(input.promptPresets)) : upgradeImageTemplates(input.imageTemplates),
    presentationRulesAllowStyleOverride: bool(input.presentationRulesAllowStyleOverride, false),
    imagePromptEngineVersion: input.imagePromptEngineVersion === 1 ? 1 : 2,
    ideogramPromptMode: input.ideogramPromptMode === "json" || input.ideogramPromptMode === "structured-prose" || input.ideogramPromptMode === "off" ? input.ideogramPromptMode : "auto",
    flux3KleinPromptMode: input.flux3KleinPromptMode === "pup-caption" || input.flux3KleinPromptMode === "off" ? input.flux3KleinPromptMode : "auto",
    musePromptMode: input.musePromptMode === "muse-2-brief" || input.musePromptMode === "off" ? input.musePromptMode : "auto",
    contentFidelityMode: input.contentFidelityMode === "edge-safe" || input.contentFidelityMode === "unfiltered" ? input.contentFidelityMode : "standard",
    dialogueSafeArea: input.dialogueSafeArea === "always" ? "always" : input.dialogueSafeArea === "off" ? "off" : "auto",
    imageFramingDirector: input.imageFramingDirector === false
      ? false
      : input.imageFramingDirector === true
        ? true
        : (record(input.readerPreferences).directorAi === false ? false : (DEFAULT_CONFIG.imageFramingDirector ?? true)),
    spatialFrustumEnabled: bool(input.spatialFrustumEnabled, DEFAULT_CONFIG.spatialFrustumEnabled),
    chromaticLutEnabled: bool(input.chromaticLutEnabled, DEFAULT_CONFIG.chromaticLutEnabled),
    mindLedgerEnabled: bool(input.mindLedgerEnabled, DEFAULT_CONFIG.mindLedgerEnabled),
    chapterCodexEnabled: bool(input.chapterCodexEnabled, DEFAULT_CONFIG.chapterCodexEnabled),
    atlasMiniMapEnabled: bool(input.atlasMiniMapEnabled, DEFAULT_CONFIG.atlasMiniMapEnabled),
    subtextDirectionEnabled: bool(input.subtextDirectionEnabled, DEFAULT_CONFIG.subtextDirectionEnabled),
    liveRelationshipMatrixEnabled: bool(input.liveRelationshipMatrixEnabled, DEFAULT_CONFIG.liveRelationshipMatrixEnabled),
    transientConditionsEnabled: bool(input.transientConditionsEnabled, DEFAULT_CONFIG.transientConditionsEnabled),
    chekhovPropsEnabled: bool(input.chekhovPropsEnabled, DEFAULT_CONFIG.chekhovPropsEnabled),
    meanwhileCutawaysEnabled: bool(input.meanwhileCutawaysEnabled, DEFAULT_CONFIG.meanwhileCutawaysEnabled),
    arcPacingSynergyEnabled: bool(input.arcPacingSynergyEnabled, DEFAULT_CONFIG.arcPacingSynergyEnabled),
    worldWeatherLightingSynergyEnabled: bool(input.worldWeatherLightingSynergyEnabled, DEFAULT_CONFIG.worldWeatherLightingSynergyEnabled),
    spatialAcousticsSynergyEnabled: bool(input.spatialAcousticsSynergyEnabled, DEFAULT_CONFIG.spatialAcousticsSynergyEnabled),
    stageInventoryPillEnabled: bool(input.stageInventoryPillEnabled, DEFAULT_CONFIG.stageInventoryPillEnabled),
    narrativeDirectorEnabled: bool(input.narrativeDirectorEnabled, DEFAULT_CONFIG.narrativeDirectorEnabled),
    narrativeDirectorMode: narrativeDirectorMode(input.narrativeDirectorMode),
    imagePromptDetail: input.imagePromptDetail === "compact" || input.imagePromptDetail === "standard" || input.imagePromptDetail === "detailed" ? input.imagePromptDetail : "auto",
    imagePromptFormat: input.imagePromptFormat === "tags" ? "tags" : "description",
    automaticImagePromptSettings: bool(input.automaticImagePromptSettings, true),
    imagePromptBudgetOverride: input.imagePromptBudgetOverride === true,
    optimizeSavedImagesWebp: bool(input.optimizeSavedImagesWebp, false),
    webpQuality: typeof input.webpQuality === "number" && Number.isFinite(input.webpQuality)
      ? Math.min(100, Math.max(70, Math.round(input.webpQuality)))
      : 92,
    aiTokenBudget: typeof input.aiTokenBudget === "number" && Number.isFinite(input.aiTokenBudget) ? Math.min(65536, Math.max(1024, Math.round(input.aiTokenBudget))) : 12000,
    imagePromptBudget: typeof input.imagePromptBudget === "number" && Number.isFinite(input.imagePromptBudget) ? Math.min(50000, Math.max(256, Math.trunc(input.imagePromptBudget))) : 3000,
    imageOutputAspectRatio: normalizeImageOutputRatio(input.imageOutputAspectRatio),
    imageResolutionPreference: input.imageResolutionPreference === "high" || input.imageResolutionPreference === "ultra" ? input.imageResolutionPreference : "standard",
    collectEntityReferences: input.collectEntityReferences === true,
    tooltips: normalizeTooltipPreferences(input.tooltips),
    strictDocumentSensing: bool(input.strictDocumentSensing, DEFAULT_CONFIG.strictDocumentSensing),
    persistentLocationArt: input.persistentLocationArt === true,
    persistentCastArt: input.persistentCastArt === true,
    documentImageMode: input.documentImageMode === "auto" ? "auto" : "on-click",
    documentImageConnectionId: typeof input.documentImageConnectionId === "string" ? input.documentImageConnectionId.trim() : "",
    documentImageModel: typeof input.documentImageModel === "string" ? input.documentImageModel.trim() : "",
    includeSimTrackerContext: bool(input.includeSimTrackerContext, true),
    simTrackerMappings: normalizeTrackerMappings(input.simTrackerMappings),
    contextSources: normalizeContextSources(input.contextSources),
    referenceAnchoring: bool(input.referenceAnchoring, DEFAULT_CONFIG.referenceAnchoring),
    referenceSource: referenceSource(input.referenceSource),
    generateChoices: bool(input.generateChoices, DEFAULT_CONFIG.generateChoices),
    parserConnectionId: nullableString(input.parserConnectionId),
    plannerReasoning: input.plannerReasoning === "inherit" || input.plannerReasoning === "auto" || input.plannerReasoning === "low" || input.plannerReasoning === "medium" || input.plannerReasoning === "high" ? input.plannerReasoning : "off",
    sidecarConnectionId: nullableString(input.sidecarConnectionId),
    sidecarCollection: normalizeSidecarCollection(input.sidecarCollection),
    sidecarExecutionMode: input.sidecarExecutionMode === "multi-pass" ? "multi-pass" : "unified",
    sidecarModel: stringValue(input.sidecarModel, DEFAULT_CONFIG.sidecarModel).trim(),
    sidecarUseForAutofill: bool(input.sidecarUseForAutofill, DEFAULT_CONFIG.sidecarUseForAutofill),
    systemOneMode: input.systemOneMode === "compare" || input.systemOneMode === "on" ? input.systemOneMode : "off",
    systemOneApiUrl: stringValue(input.systemOneApiUrl, DEFAULT_CONFIG.systemOneApiUrl).trim() || DEFAULT_CONFIG.systemOneApiUrl,
    systemOneModel: stringValue(input.systemOneModel, DEFAULT_CONFIG.systemOneModel).trim() || DEFAULT_CONFIG.systemOneModel,
    parserParameters: record(input.parserParameters),
    imageConnectionId: nullableString(input.imageConnectionId),
    imageModel: stringValue(input.imageModel, DEFAULT_CONFIG.imageModel),
    imageParameters: record(input.imageParameters),
    imageSafetyChecker: bool(input.imageSafetyChecker, DEFAULT_CONFIG.imageSafetyChecker),
    imagePromptExpansion: bool(input.imagePromptExpansion, DEFAULT_CONFIG.imagePromptExpansion),
    imageSeed: typeof input.imageSeed === "number" && Number.isFinite(input.imageSeed) && input.imageSeed >= 0
      ? Math.floor(input.imageSeed)
      : null,
    imageLoras: Array.isArray(input.imageLoras)
      ? input.imageLoras
          .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object" && !Array.isArray(entry)))
          .map((entry) => ({
            path: typeof entry.path === "string" ? entry.path.trim().slice(0, 512) : "",
            scale: typeof entry.scale === "number" && Number.isFinite(entry.scale) ? Math.min(4, Math.max(0, Math.round(entry.scale * 100) / 100)) : 1,
          }))
          .filter((entry) => entry.path.length > 0)
          .slice(0, 3)
      : DEFAULT_CONFIG.imageLoras,
    ideogramMagicPrompt: input.ideogramMagicPrompt === "ON" || input.ideogramMagicPrompt === "AUTO" ? input.ideogramMagicPrompt : (input.ideogramMagicPrompt === "OFF" ? "OFF" : DEFAULT_CONFIG.ideogramMagicPrompt),
    ideogramStyleType: input.ideogramStyleType === "GENERAL" || input.ideogramStyleType === "REALISTIC" || input.ideogramStyleType === "DESIGN" ? input.ideogramStyleType : "AUTO",
    museThinkingLevel: input.museThinkingLevel === "low" ? "low" : "high",
    recraftStyle: stringValue(input.recraftStyle, DEFAULT_CONFIG.recraftStyle).trim().slice(0, 80),
    maxImagesPerTurn: integer(input.maxImagesPerTurn, 0, 12, DEFAULT_CONFIG.maxImagesPerTurn),
    imageConcurrency: integer(input.imageConcurrency, 1, 6, DEFAULT_CONFIG.imageConcurrency),
    includeRecentMessages: integer(input.includeRecentMessages, 0, 30, DEFAULT_CONFIG.includeRecentMessages),
    includeCharacterContext: bool(input.includeCharacterContext, DEFAULT_CONFIG.includeCharacterContext),
    includePersonaContext: bool(input.includePersonaContext, DEFAULT_CONFIG.includePersonaContext),
    includeLorebookContext: bool(input.includeLorebookContext, DEFAULT_CONFIG.includeLorebookContext),
    promptPrefix: stringValue(input.promptPrefix, DEFAULT_CONFIG.promptPrefix),
    promptSuffix: retiredLegacySuffix(stringValue(input.promptSuffix, DEFAULT_CONFIG.promptSuffix)),
    negativePrompt: stringValue(input.negativePrompt, DEFAULT_CONFIG.negativePrompt),
    selectedSharedStyleId: typeof input.selectedSharedStyleId==='string'?input.selectedSharedStyleId.slice(0,256):null,
    promptPresets: promptPresetList(input.promptPresets),
    originalReference: bool(input.originalReference, DEFAULT_CONFIG.originalReference),
    originalCreationName: stringValue(input.originalCreationName, DEFAULT_CONFIG.originalCreationName).trim(),
    novelAiQualityTags: bool(input.novelAiQualityTags, DEFAULT_CONFIG.novelAiQualityTags),
    novelAiUseDefaultNegative: bool(input.novelAiUseDefaultNegative, DEFAULT_CONFIG.novelAiUseDefaultNegative),
    customPlannerInstructions: stringValue(input.customPlannerInstructions, DEFAULT_CONFIG.customPlannerInstructions),
    referencePromptOverride: stringValue(input.referencePromptOverride, DEFAULT_CONFIG.referencePromptOverride ?? ""),
    characterDnaPromptOverride: stringValue(input.characterDnaPromptOverride, DEFAULT_CONFIG.characterDnaPromptOverride ?? ""),
    characterDnaPolishOverride: stringValue(input.characterDnaPolishOverride, DEFAULT_CONFIG.characterDnaPolishOverride ?? "").slice(0, 24000),
    locationDnaPromptOverride: stringValue(input.locationDnaPromptOverride, DEFAULT_CONFIG.locationDnaPromptOverride ?? "").slice(0, 24000),
    itemDnaPromptOverride: stringValue(input.itemDnaPromptOverride, DEFAULT_CONFIG.itemDnaPromptOverride ?? "").slice(0, 24000),
    documentComposerOverride: stringValue(input.documentComposerOverride, DEFAULT_CONFIG.documentComposerOverride ?? "").slice(0, 24000),
    promptSynthesizerOverride: stringValue(input.promptSynthesizerOverride, DEFAULT_CONFIG.promptSynthesizerOverride ?? "").slice(0, 24000),
    promptEngineerOverride: stringValue(input.promptEngineerOverride, DEFAULT_CONFIG.promptEngineerOverride ?? ""),
    narrativeDirectorPromptOverride: stringValue(input.narrativeDirectorPromptOverride, DEFAULT_CONFIG.narrativeDirectorPromptOverride ?? "").slice(0, 24000),
    framingDirectorPromptOverride: stringValue(input.framingDirectorPromptOverride, DEFAULT_CONFIG.framingDirectorPromptOverride ?? "").slice(0, 24000),
    imagePromptSynthesizerMode: input.imagePromptSynthesizerMode === "batched" || input.imagePromptSynthesizerMode === "per-picture" ? input.imagePromptSynthesizerMode : "off",
    systemPromptProfiles: input.systemPromptProfiles && typeof input.systemPromptProfiles === "object" && !Array.isArray(input.systemPromptProfiles) ? input.systemPromptProfiles as Record<string, any> : {},
    activeSystemPromptProfileId: stringValue(input.activeSystemPromptProfileId, DEFAULT_CONFIG.activeSystemPromptProfileId ?? "default"),
    customCss: stringValue(input.customCss, DEFAULT_CONFIG.customCss),
    ignoredTags: stringValue(input.ignoredTags, DEFAULT_CONFIG.ignoredTags),
    displayRegexRules: stringValue(input.displayRegexRules, DEFAULT_CONFIG.displayRegexRules),
    useNativeCardImages: bool(input.useNativeCardImages, DEFAULT_CONFIG.useNativeCardImages),
    textSpeed: integer(input.textSpeed, 0, 100, DEFAULT_CONFIG.textSpeed),
    autoPlayDelay: integer(input.autoPlayDelay, 500, 10000, DEFAULT_CONFIG.autoPlayDelay),
    skipMode: input.skipMode === "all" ? "all" : "read",
    effectIntensity: effectIntensity(input.effectIntensity),
    filmGrain: bool(input.filmGrain, DEFAULT_CONFIG.filmGrain),
    disabledSceneEffects: Array.isArray(input.disabledSceneEffects)
      ? input.disabledSceneEffects.filter((x): x is string => typeof x === "string" && x.length > 0).slice(0, 100)
      : DEFAULT_CONFIG.disabledSceneEffects,
    textEffects: textEffectMode(input.textEffects),
    textScale: textScale(input.textScale),
    readerPreferences: normalizeReaderPreferences(input.readerPreferences),
    audioDirectory: stringValue(input.audioDirectory, DEFAULT_CONFIG.audioDirectory).trim(),
    bgmVolume: floatBetween(input.bgmVolume, 0, 1, DEFAULT_CONFIG.bgmVolume),
    sfxVolume: floatBetween(input.sfxVolume, 0, 1, DEFAULT_CONFIG.sfxVolume),
    ambientVolume: floatBetween(input.ambientVolume, 0, 1, DEFAULT_CONFIG.ambientVolume),
    builtInAudioEnabled: typeof input.builtInAudioEnabled === "boolean" ? input.builtInAudioEnabled : DEFAULT_CONFIG.builtInAudioEnabled,
    speech: normalizeSpeechSettings(input.speech),
  };
}
