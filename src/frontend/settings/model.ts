import {
  DEFAULT_CONFIG,
  EFFECT_INTENSITIES,
  REFERENCE_SOURCES,
  SCENE_IMAGE_FITS,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  TEXT_EFFECT_MODES,
  THEME_PRESET_IDS,
  type VisualNovelConfig,
  type VisualNovelEffectIntensity,
  type VisualNovelReferenceSource,
  type VisualNovelSceneImageFit,
  type VisualNovelTextEffectMode,
  type VisualNovelThemePreset,
} from "../../config.js";
import { THEME_PRESET_CSS } from "../theme/presets.js";

/* ------------------------------------------------------------------------ */
/* Image source: one choice that maps onto two stored flags.                 */
/* ------------------------------------------------------------------------ */

export type ImageSource = "card" | "generated" | "text";

export const IMAGE_SOURCE_OPTIONS: ReadonlyArray<{ value: ImageSource; label: string; help: string }> = [
  { value: "card", label: "Use card artwork", help: "Uses the pictures already on the character card. No image generation." },
  { value: "generated", label: "Generate illustrations", help: "Uses your image connection. Budget and review apply to new pictures." },
  { value: "text", label: "Text only", help: "No pictures. Just the novel-style reading view." },
];

export function imageSourceFromConfig(config: Pick<VisualNovelConfig, "generateImages" | "useNativeCardImages">): ImageSource {
  if (config.useNativeCardImages) return "card";
  return config.generateImages ? "generated" : "text";
}

/** Only the flags that must change for the chosen source; nothing else is touched. */
export function imageSourcePatch(source: ImageSource): Partial<Pick<VisualNovelConfig, "useNativeCardImages" | "generateImages">> {
  switch (source) {
    // Card pictures win over generation in the backend, so the generate flag can stay as it was.
    case "card": return { useNativeCardImages: true };
    case "generated": return { useNativeCardImages: false, generateImages: true };
    case "text": return { useNativeCardImages: false, generateImages: false };
  }
}

/* ------------------------------------------------------------------------ */
/* Reference image source (shown only while the reference toggle is on).     */
/* ------------------------------------------------------------------------ */

export const REFERENCE_SOURCE_OPTIONS: ReadonlyArray<{ value: VisualNovelReferenceSource; label: string; help: string }> = [
  { value: "captured", label: "Captured render (default)", help: "The first generated picture of each character becomes their reference." },
  { value: "card", label: "Card sprites", help: "One fixed sprite per character from the card's assets; characters the card does not know still use captured renders." },
];

export function normalizeReferenceSource(value: string): VisualNovelReferenceSource {
  return (REFERENCE_SOURCES as readonly string[]).includes(value)
    ? value as VisualNovelReferenceSource
    : DEFAULT_CONFIG.referenceSource;
}

/* ------------------------------------------------------------------------ */
/* Picture budget presets. 0 (unlimited) is only reachable through Custom.   */
/* ------------------------------------------------------------------------ */

export type BudgetPresetId = "light" | "balanced" | "rich" | "custom";

export const BUDGET_PRESETS: ReadonlyArray<{ id: Exclude<BudgetPresetId, "custom">; label: string; value: number; help: string }> = [
  { id: "light", label: "1", value: 1, help: "1 picture per reply" },
  { id: "balanced", label: "4", value: 4, help: "Up to 4 pictures per reply" },
  { id: "rich", label: "8", value: 8, help: "Up to 8 pictures per reply" },
];

export function budgetPresetFor(maxImagesPerTurn: number): BudgetPresetId {
  return BUDGET_PRESETS.find((preset) => preset.value === maxImagesPerTurn)?.id ?? "custom";
}

export function budgetValueFor(preset: Exclude<BudgetPresetId, "custom">): number {
  return BUDGET_PRESETS.find((candidate) => candidate.id === preset)!.value;
}

export function describeBudget(maxImagesPerTurn: number): string {
  if (maxImagesPerTurn <= 0) return "No limit. Every planned scene gets a picture, so costs can grow with long replies.";
  if (maxImagesPerTurn === 1) return "1 picture per reply.";
  return `Up to ${maxImagesPerTurn} pictures per reply.`;
}

/* ------------------------------------------------------------------------ */
/* Named reading paces.                                                      */
/* ------------------------------------------------------------------------ */

export type NamedStep = { label: string; value: number };

export const TEXT_SPEED_STEPS: readonly NamedStep[] = [
  { label: "Instant", value: 0 },
  { label: "Quick", value: 10 },
  { label: "Normal", value: 20 },
  { label: "Slow", value: 40 },
];

export const AUTO_PLAY_STEPS: readonly NamedStep[] = [
  { label: "Short", value: 1000 },
  { label: "Normal", value: 2000 },
  { label: "Long", value: 4000 },
];

/** Returns the matching named step, or null when the stored value is a custom one. */
export function namedStepFor(steps: readonly NamedStep[], value: number): NamedStep | null {
  return steps.find((step) => step.value === value) ?? null;
}

export function describeTextSpeed(value: number): string {
  const step = namedStepFor(TEXT_SPEED_STEPS, value);
  if (step) return step.label;
  return `Custom (${value} ms per letter)`;
}

export function describeAutoPlay(value: number): string {
  const step = namedStepFor(AUTO_PLAY_STEPS, value);
  if (step) return `${step.label} (${value / 1000} s)`;
  return `Custom (${(value / 1000).toFixed(2).replace(/\.?0+$/, "")} s)`;
}

/* ------------------------------------------------------------------------ */
/* Text size and scene effects.                                              */
/* ------------------------------------------------------------------------ */

export const TEXT_SCALE_STEPS: readonly NamedStep[] = [
  { label: "Smaller", value: 0.9 },
  { label: "Normal", value: 1 },
  { label: "Large", value: 1.2 },
  { label: "Largest", value: 1.45 },
];

export function describeTextScale(value: number): string {
  const step = namedStepFor(TEXT_SCALE_STEPS, value);
  return step ? step.label : `Custom (${Math.round(value * 100)}%)`;
}

export const EFFECT_INTENSITY_OPTIONS: ReadonlyArray<{ value: VisualNovelEffectIntensity; label: string; help: string }> = [
  { value: "full", label: "Full", help: "Rain, sparkles, shakes and flashes as the story calls for them." },
  { value: "gentle", label: "Gentle", help: "Softer, slower effects. No flashes or shakes." },
  { value: "off", label: "Off", help: "Pure clean scenes. Disables all weather overlays, mist noise, film grain, shakes and flashes." },
];

export function normalizeEffectIntensity(value: string): VisualNovelEffectIntensity {
  return (EFFECT_INTENSITIES as readonly string[]).includes(value)
    ? value as VisualNovelEffectIntensity
    : DEFAULT_CONFIG.effectIntensity;
}

export { TEXT_SCALE_MIN, TEXT_SCALE_MAX };

/* ------------------------------------------------------------------------ */
/* Inline text effects (<shake>, <rainbow>, ...).                            */
/* ------------------------------------------------------------------------ */

export const TEXT_EFFECT_MODE_OPTIONS: ReadonlyArray<{ value: VisualNovelTextEffectMode; label: string; help: string }> = [
  { value: "animated", label: "Animated", help: "Tagged words move: shake, wave, rainbow and more." },
  { value: "static", label: "Still", help: "Keeps the colour and style of each effect, without movement." },
  { value: "off", label: "Off", help: "Tagged words look like normal dialogue." },
];

export function normalizeTextEffects(value: string): VisualNovelTextEffectMode {
  return (TEXT_EFFECT_MODES as readonly string[]).includes(value)
    ? value as VisualNovelTextEffectMode
    : DEFAULT_CONFIG.textEffects;
}

/* ------------------------------------------------------------------------ */
/* Picture fit in plain words.                                               */
/* ------------------------------------------------------------------------ */

export const SCENE_IMAGE_FIT_OPTIONS: ReadonlyArray<{ value: VisualNovelSceneImageFit; label: string; help: string }> = [
  { value: "cover", label: "Fill the stage", help: "Crops the edges so the picture covers everything." },
  { value: "contain", label: "Show the whole picture", help: "Leaves bars at the sides or top when shapes differ." },
  { value: "fill", label: "Stretch to fit", help: "Fills everything by stretching. Can look distorted." },
  { value: "none", label: "Original size", help: "No scaling. Large pictures get cropped, small ones sit centred." },
  { value: "scale-down", label: "Shrink only if too large", help: "Like the original size, but never bigger than the stage." },
];

export function normalizeSceneImageFit(value: string): VisualNovelSceneImageFit {
  return (SCENE_IMAGE_FITS as readonly string[]).includes(value)
    ? value as VisualNovelSceneImageFit
    : DEFAULT_CONFIG.sceneImageFit;
}

/* ------------------------------------------------------------------------ */
/* Themes.                                                                   */
/* ------------------------------------------------------------------------ */

/**
 * Human-readable labels for each built-in theme preset. The order of `values`
 * always mirrors the canonical `THEME_PRESET_IDS`, so the settings selector
 * and the preset CSS map can never drift apart.
 */
export const THEME_PRESET_LABELS: Record<VisualNovelThemePreset, string> = {
  lumiverse: "Aperture Obsidian (Host Default Dark)",
  "vaporwave-plaza": "Vaporwave Plaza (90s Synthwave)",
  "boxed-console": "Aperture Minimal Slate (Phosphor HUD)",
  "paper-novel": "Aperture Sage Editorial (Warm Vellum)",
  "midnight-noir": "Aperture Midnight OLED (Art Deco Noir)",
  "yamaku-classic": "Aperture Cyber Amethyst (Smoked Plum)",
  "literature-club": "Aperture Rose Blossom (Stitched Stationery)",
  "astral-glass": "Astral Glass (Celestial Prism)",
  "neon-rain": "Neon Rain (Cyber Telemetry)",
  "obsidian-reliquary": "Obsidian Reliquary (Silver & Amethyst)",
  "sumi-scroll": "Sumi Scroll (Washi & Vermilion)",
  "cobalt-blueprint": "Cobalt Blueprint (Drafting Cyanotype)",
  "botanical-herbarium": "Botanical Herbarium (Pressed Conservatory)",
  "velvet-opera": "Velvet Opera (Oxblood & Gilded Proscenium)",
};

export const THEME_PRESET_OPTIONS: ReadonlyArray<{
  value: VisualNovelThemePreset;
  label: string;
}> = THEME_PRESET_IDS.map((value) => ({ value, label: THEME_PRESET_LABELS[value] }));

export function normalizeThemePreset(value: string): VisualNovelThemePreset {
  const normalized = value === "golden-hour" ? "vaporwave-plaza" : value;
  return (THEME_PRESET_IDS as readonly string[]).includes(normalized)
    ? normalized as VisualNovelThemePreset
    : DEFAULT_CONFIG.themePreset;
}

export type ThemePreviewTokens = {
  accent: string;
  text: string;
  mutedText: string;
  dialogueBg: string;
  dialogueBorder: string;
  fontFamily: string;
};

const PREVIEW_FALLBACK: ThemePreviewTokens = {
  accent: "var(--lumiverse-primary, #d8a8ff)",
  text: "var(--lumiverse-text, #fff)",
  mutedText: "var(--lumiverse-text-muted, rgba(255, 255, 255, 0.76))",
  dialogueBg: "var(--lumiverse-card-bg, linear-gradient(180deg, rgba(21, 16, 33, 0.78), rgba(8, 9, 15, 0.94)))",
  dialogueBorder: "var(--lumiverse-border, rgba(255, 255, 255, 0.3))",
  fontFamily: "var(--lumiverse-font-family, ui-rounded, \"Segoe UI\", system-ui, sans-serif)",
};

function cssVariable(css: string, name: string): string | null {
  // First declaration wins: each preset opens with its root token block.
  const match = new RegExp(`${name.replace(/[-]/g, "\\-")}\\s*:\\s*([^;]+);`).exec(css);
  return match?.[1]?.trim() ?? null;
}

/**
 * Reads the preview colours straight out of the preset's own CSS, so the sample
 * in settings can never disagree with the stage.
 */
export function themePreviewTokens(preset: VisualNovelThemePreset): ThemePreviewTokens {
  const css = THEME_PRESET_CSS[preset] ?? "";
  return {
    accent: cssVariable(css, "--vn-accent") ?? PREVIEW_FALLBACK.accent,
    text: cssVariable(css, "--vn-text") ?? PREVIEW_FALLBACK.text,
    mutedText: cssVariable(css, "--vn-muted-text") ?? PREVIEW_FALLBACK.mutedText,
    dialogueBg: cssVariable(css, "--vn-dialogue-bg") ?? PREVIEW_FALLBACK.dialogueBg,
    dialogueBorder: cssVariable(css, "--vn-dialogue-border") ?? PREVIEW_FALLBACK.dialogueBorder,
    fontFamily: cssVariable(css, "--vn-font-family") ?? PREVIEW_FALLBACK.fontFamily,
  };
}

/* ------------------------------------------------------------------------ */
/* Connections.                                                              */
/* ------------------------------------------------------------------------ */

export type ConnectionCatalogKind = "planner" | "image";

export type ConnectionOption = {
  id: string;
  name: string;
  provider: string;
  model: string;
  isDefault: boolean;
};

export type ConnectionCatalogState =
  | { status: "idle" | "loading"; options: readonly ConnectionOption[] }
  | { status: "ready"; options: readonly ConnectionOption[] }
  | { status: "error"; options: readonly ConnectionOption[]; error: string };

export type ConnectionSelectOption = {
  value: string;
  label: string;
  missing?: boolean;
};

export function connectionOptionLabel(option: ConnectionOption): string {
  const details = [option.provider, option.model].filter(Boolean).join(" · ");
  return `${option.name}${details ? ` (${details})` : ""}${option.isDefault ? " · Default" : ""}`;
}

export function buildConnectionSelectOptions(
  options: readonly ConnectionOption[],
  selectedId: string | null,
): ConnectionSelectOption[] {
  const sorted = [...options].sort((left, right) => {
    if (left.isDefault !== right.isDefault) return left.isDefault ? -1 : 1;
    return left.name.localeCompare(right.name);
  });
  const result: ConnectionSelectOption[] = [
    { value: "", label: "Lumiverse default" },
    ...sorted.map((option) => ({ value: option.id, label: connectionOptionLabel(option) })),
  ];
  if (selectedId && !options.some((option) => option.id === selectedId)) {
    result.push({ value: selectedId, label: `Saved connection no longer exists (${selectedId}) — pick another`, missing: true });
  }
  return result;
}

export type ConnectionReadiness = {
  /** ready = usable now; attention = usable but worth a look; blocked = will not work as saved. */
  level: "ready" | "loading" | "attention" | "blocked";
  /** One short line for the summary row. */
  title: string;
  /** What to do about it, when anything. */
  action: string | null;
  /** Which button helps: refresh the list, or pick a different connection. */
  fix: "refresh" | "choose" | null;
};

const KIND_NOUN: Record<ConnectionCatalogKind, string> = {
  planner: "story reader",
  image: "image",
};

export function connectionReadiness(
  kind: ConnectionCatalogKind,
  state: ConnectionCatalogState,
  selectedId: string | null,
): ConnectionReadiness {
  const noun = KIND_NOUN[kind];
  if (state.status === "idle" || state.status === "loading") {
    return { level: "loading", title: `Checking ${noun} connections…`, action: null, fix: null };
  }
  if (state.status === "error") {
    return {
      level: "blocked",
      title: `Could not load ${noun} connections`,
      action: `${state.error} Try again, or keep the Lumiverse default.`,
      fix: "refresh",
    };
  }
  if (selectedId) {
    const selected = state.options.find((option) => option.id === selectedId);
    if (!selected) {
      return {
        level: "blocked",
        title: `Saved ${noun} connection is missing`,
        action: `“${selectedId}” is no longer in Lumiverse. Pick another connection or use the Lumiverse default.`,
        fix: "choose",
      };
    }
    return { level: "ready", title: `Available (not tested) — ${connectionOptionLabel(selected)}`, action: null, fix: null };
  }
  const fallback = state.options.find((option) => option.isDefault);
  if (fallback) {
    return { level: "ready", title: `Lumiverse default — ${connectionOptionLabel(fallback).replace(/ · Default$/, "")} (not tested)`, action: null, fix: null };
  }
  if (state.options.length === 0) {
    return {
      level: "attention",
      title: `No saved ${noun} connections`,
      action: `Add one in Lumiverse settings, then choose Refresh. Refreshing is free.`,
      fix: "refresh",
    };
  }
  return {
    level: "attention",
    title: "Using the Lumiverse default",
    action: `Lumiverse has no default ${noun} connection marked. Pick one of your ${state.options.length} saved connections to be sure.`,
    fix: "choose",
  };
}

/* ------------------------------------------------------------------------ */
/* Reset.                                                                    */
/* ------------------------------------------------------------------------ */

/**
 * Defaults for every setting, except the things people made or imported:
 * prompt presets and the music folder are kept.
 */
export function resetPatch(current: Pick<VisualNovelConfig, "promptPresets" | "audioDirectory">): VisualNovelConfig {
  return {
    ...DEFAULT_CONFIG,
    promptPresets: current.promptPresets.map((preset) => ({ ...preset })),
    audioDirectory: current.audioDirectory,
  };
}

/* ------------------------------------------------------------------------ */
/* Settings navigation and search.                                           */
/* ------------------------------------------------------------------------ */

export type SettingsSectionId = "reading" | "look" | "pictures" | "characters" | "sound" | "voice" | "connections" | "advanced";

export const SETTINGS_SECTIONS: ReadonlyArray<{ id: SettingsSectionId; label: string; blurb: string }> = [
  { id: "reading", label: "Reading", blurb: "Pace, choices, replies, and Adventure Time RPG mode." },
  { id: "look", label: "Appearance", blurb: "Theme, text and scene effects." },
  { id: "pictures", label: "Images", blurb: "Source, budget, styles and templates." },
  { id: "characters", label: "Saved cast & location artwork", blurb: "Manage portrait assignments, variants, and location artwork." },
  { id: "sound", label: "Audio", blurb: "Speech, music, sound effects and typewriter audio." },
  { id: "connections", label: "Connections", blurb: "Story-reader services and context sources." },
  { id: "advanced", label: "Advanced", blurb: "Technical editors and recovery." },
];

/** Where the last open settings section is remembered (same storage as the setup flag). */
export const SETTINGS_SECTION_KEY = "cue.visual-novel.settings-section";

export function normalizeSettingsSection(value: unknown): SettingsSectionId {
  const aliases:Record<string,SettingsSectionId>={appearance:'look',images:'pictures',audio:'sound',cast:'characters'};
  if(value==='voice')return 'voice';
  return typeof value==='string'?(aliases[value]??(SETTINGS_SECTIONS.some(section=>section.id===value)?value as SettingsSectionId:'reading')):'reading';
}

export type SettingsSearchEntry = {
  /** Opaque id the panel uses to find the target element. */
  id: string;
  label: string;
  section: SettingsSectionId;
  breadcrumb?: string;
  /** Extra words that should also find this setting. */
  keywords?: string;
  /** Visible explanatory copy only; never stored settings or secrets. */
  description?: string;
};

function searchWords(value: string): string[] {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/**
 * Settings matching every word of the query (prefix match per word), best first:
 * label starts with the query, then label words, then keywords and section name.
 */
export function searchSettings(entries: readonly SettingsSearchEntry[], query: string, limit = 8): SettingsSearchEntry[] {
  const terms = searchWords(query);
  if (terms.length === 0) return [];
  const phrase = terms.join(" ");
  const scored: Array<{ entry: SettingsSearchEntry; score: number; order: number }> = [];
  entries.forEach((entry, order) => {
    const labelWords = searchWords(entry.label);
    const sectionLabel = SETTINGS_SECTIONS.find((section) => section.id === entry.section)?.label ?? entry.section;
    const keywordWords=searchWords(entry.keywords??""),otherWords=[...searchWords(entry.description??""),...searchWords(sectionLabel),...searchWords(entry.breadcrumb ?? "")];
    let score = 0;
    for (const term of terms) {
      if (labelWords.some((word) => word.startsWith(term))) score += 3;
      else if (keywordWords.some(word=>word.startsWith(term))) score += 2;
      else if (otherWords.some((word) => word.startsWith(term))) score += 0.5;
      else return;
    }
    if (labelWords.join(" ").startsWith(phrase)) score += 5;
    scored.push({ entry, score, order });
  });
  scored.sort((left, right) => right.score - left.score || left.order - right.order);
  return scored.slice(0, limit).map(({ entry }) => entry);
}

/* ------------------------------------------------------------------------ */
/* First-use guide.                                                          */
/* ------------------------------------------------------------------------ */

export const SETUP_DONE_KEY = "cue.visual-novel.setup-done";

export type SetupFlagStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function safeStorage(): SetupFlagStorage | null {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return null;
    const probe = `${SETUP_DONE_KEY}.probe`;
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

export function jsonObject(value: string, label: string): Record<string, unknown> {
  const trimmed = value.trim();
  if (!trimmed) return {};
  let parsed: unknown;
  try { parsed = JSON.parse(trimmed); }
  catch { throw new Error(`${label} contains invalid JSON. Fix that field in Advanced before applying.`); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${label} must be a JSON object.`);
  }
  return parsed as Record<string, unknown>;
}

/* ------------------------------------------------------------------------ */
/* NovelAI Parameters & Effective Connection                                 */
/* ------------------------------------------------------------------------ */

export function effectiveImageConnection(
  state: ConnectionCatalogState,
  selectedId: string | null,
): ConnectionOption | null {
  if (state.status !== "ready") return null;
  if (selectedId) {
    return state.options.find((option) => option.id === selectedId) ?? null;
  }
  return state.options.find((option) => option.isDefault) ?? null;
}

export function isNovelAiConnection(connection: ConnectionOption | null): boolean {
  return Boolean(connection && connection.provider.trim().toLowerCase() === "novelai");
}

export type NovelAiSamplerOption = {
  value: string;
  label: string;
};

export const NOVELAI_SAMPLER_OPTIONS: readonly NovelAiSamplerOption[] = [
  { value: "k_euler_ancestral", label: "Euler Ancestral (Recommended)" },
  { value: "k_euler", label: "Euler" },
  { value: "k_dpmpp_2m", label: "DPM++ 2M (Recommended)" },
  { value: "k_dpmpp_2s_ancestral", label: "DPM++ 2S Ancestral" },
  { value: "k_dpmpp_sde", label: "DPM++ SDE" },
  { value: "ddim_v3", label: "DDIM" },
];

export const NOVELAI_DEFAULT_SAMPLER = "k_euler_ancestral";
export const NOVELAI_DEFAULT_STEPS = 28;
export const NOVELAI_DEFAULT_GUIDANCE = 5;
export const NOVELAI_STEPS_MIN = 1;
export const NOVELAI_STEPS_MAX = 50;
export const NOVELAI_GUIDANCE_MIN = 1;
export const NOVELAI_GUIDANCE_MAX = 20;

export type NovelAiResolutionPresetId = "landscape" | "portrait" | "square" | "custom";

export type NovelAiResolutionPreset = {
  id: Exclude<NovelAiResolutionPresetId, "custom">;
  label: string;
  resolution: string;
  width: number;
  height: number;
  help: string;
};

export const NOVELAI_RESOLUTION_PRESETS: readonly NovelAiResolutionPreset[] = [
  { id: "landscape", label: "Landscape (1216×832)", resolution: "1216x832", width: 1216, height: 832, help: "1216×832 · Within Opus size limit" },
  { id: "portrait", label: "Portrait (832×1216)", resolution: "832x1216", width: 832, height: 1216, help: "832×1216 · Within Opus size limit" },
  { id: "square", label: "Square (1024×1024)", resolution: "1024x1024", width: 1024, height: 1024, help: "1024×1024 · Within Opus size limit" },
];

export const NOVELAI_DEFAULT_RESOLUTION = "1216x832";
export const NOVELAI_NOTICE = "These sizes fit the Opus size limit. Free generation also depends on your plan, model usage limits, 28 steps or fewer, and generation mode. Reference images or custom settings may cost Anlas.";

export function novelAiResolutionPresetFor(resolution: string | undefined | null): NovelAiResolutionPresetId {
  const norm = (resolution ?? "").trim().toLowerCase();
  const found = NOVELAI_RESOLUTION_PRESETS.find((p) => p.resolution.toLowerCase() === norm);
  return found ? found.id : "custom";
}

export function snapDimension(value: number, fallback = 1024): number {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(2048, Math.max(64, Math.round(value / 64) * 64));
}

export function parseDimensions(resolution: string | undefined | null): { width: number; height: number } {
  const norm = (resolution ?? "").trim();
  const parts = norm.split("x").map((part) => Number(part.trim()));
  const w = parts[0];
  const h = parts[1];
  if (parts.length === 2 && typeof w === "number" && typeof h === "number" && Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
    return { width: Math.round(w), height: Math.round(h) };
  }
  return { width: 1216, height: 832 };
}

export function buildNovelAiSamplerOptions(currentSampler: string): NovelAiSamplerOption[] {
  const norm = currentSampler.trim();
  const exists = NOVELAI_SAMPLER_OPTIONS.some((opt) => opt.value === norm);
  if (exists || !norm) {
    return [...NOVELAI_SAMPLER_OPTIONS];
  }
  return [
    ...NOVELAI_SAMPLER_OPTIONS,
    { value: norm, label: `Custom (${norm})` },
  ];
}

export type NovelAiParameters = {
  steps: number;
  guidance: number;
  sampler: string;
  /** null = random (the provider picks one per image). */
  seed: number | null;
  resolution: string;
  preset: NovelAiResolutionPresetId;
  width: number;
  height: number;
};

/** NovelAI accepts seeds as integers in [0, 2^53]. */
export const NOVELAI_SEED_MAX = 9007199254740992;

/** Parse a seed field; empty, non-integer, negative, or out-of-range means random (null). */
export function parseNovelAiSeed(value: unknown): number | null {
  const n = typeof value === "string" ? (value.trim() === "" ? NaN : Number(value)) : value;
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= NOVELAI_SEED_MAX ? n : null;
}

export function readNovelAiParameters(params: Record<string, unknown> | undefined | null): NovelAiParameters {
  const p = params ?? {};

  let steps = NOVELAI_DEFAULT_STEPS;
  if (typeof p.steps === "number" && Number.isFinite(p.steps)) {
    steps = Math.min(NOVELAI_STEPS_MAX, Math.max(NOVELAI_STEPS_MIN, Math.round(p.steps)));
  } else if (typeof p.steps === "string" && p.steps.trim() !== "") {
    const num = Number(p.steps);
    if (Number.isFinite(num)) {
      steps = Math.min(NOVELAI_STEPS_MAX, Math.max(NOVELAI_STEPS_MIN, Math.round(num)));
    }
  }

  let guidance = NOVELAI_DEFAULT_GUIDANCE;
  const rawGuidance = p.guidance !== undefined ? p.guidance : p.scale;
  if (typeof rawGuidance === "number" && Number.isFinite(rawGuidance)) {
    guidance = Math.min(NOVELAI_GUIDANCE_MAX, Math.max(NOVELAI_GUIDANCE_MIN, rawGuidance));
  } else if (typeof rawGuidance === "string" && rawGuidance.trim() !== "") {
    const num = Number(rawGuidance);
    if (Number.isFinite(num)) {
      guidance = Math.min(NOVELAI_GUIDANCE_MAX, Math.max(NOVELAI_GUIDANCE_MIN, num));
    }
  }

  const sampler = typeof p.sampler === "string" && p.sampler.trim() ? p.sampler.trim() : NOVELAI_DEFAULT_SAMPLER;
  const resStr = typeof p.resolution === "string" && p.resolution.trim() ? p.resolution.trim() : NOVELAI_DEFAULT_RESOLUTION;
  const preset = novelAiResolutionPresetFor(resStr);
  const dims = parseDimensions(resStr);

  return {
    steps,
    guidance,
    sampler,
    seed: parseNovelAiSeed(p.seed),
    resolution: resStr,
    preset,
    width: dims.width,
    height: dims.height,
  };
}

export interface SceneEffectItem {
  id: string;
  label: string;
  desc: string;
}

export interface SceneEffectCategory {
  title: string;
  effects: SceneEffectItem[];
}

export const SCENE_EFFECT_CATEGORIES: ReadonlyArray<SceneEffectCategory> = [
  {
    title: "Atmosphere & Weather",
    effects: [
      { id: "rain", label: "Gentle Rain", desc: "Soft ambient rainfall with window splashes" },
      { id: "heavy_rain", label: "Downpour", desc: "Intense torrential rain and heavy ripples" },
      { id: "snow", label: "Snowfall", desc: "Gently drifting crystalline snowflakes" },
      { id: "snowstorm", label: "Snowstorm", desc: "Swirling windswept snow gusts and frost borders" },
      { id: "sakura", label: "Sakura Petals", desc: "Tumbling spring cherry blossom petals" },
      { id: "autumn_leaves", label: "Autumn Leaves", desc: "Falling golden maple and ginkgo leaves" },
      { id: "fog", label: "Fog & Mist", desc: "Dense atmospheric mist rolling across the scene" },
      { id: "sunbeams", label: "Sunbeams & Dust Motes", desc: "Volumetric light rays with glowing sun motes" },
      { id: "fireflies", label: "Fireflies", desc: "Luminous glowing fireflies softly hovering" },
      { id: "embers", label: "Floating Embers", desc: "Rising fiery sparks and glowing warm cinders" },
      { id: "floating_runes", label: "Floating Runes", desc: "Ethereal mystic sigils and arcane glyphs" },
      { id: "underwater_bubbles", label: "Underwater Bubbles", desc: "Aquatic rising bubbles and water caustics" },
      { id: "shooting_stars", label: "Shooting Stars", desc: "Meteors streaking across starry night skies" },
      { id: "sandstorm", label: "Desert Sandstorm", desc: "Swirling desert grit gusts and warm ochre haze" },
      { id: "spores", label: "Bioluminescent Spores", desc: "Drifting luminous twilight spores for caves and woods" },
      { id: "aurora", label: "Aurora Borealis", desc: "Shimmering emerald and violet polar ribbons across night skies" },
      { id: "candlelight_warmth", label: "Candlelight & Hearth", desc: "Warm flickering amber hearth glow and gentle golden motes" },
      { id: "neon_haze", label: "Neon Haze", desc: "Cyberpunk cyan-magenta prism wash and holographic scan sheen" },
      { id: "starfield", label: "Starfield", desc: "Twinkling parallax starlight across night skies" },
      { id: "dandelion", label: "Dandelion Drift", desc: "Luminous sunlit dandelion seeds drifting on a gentle breeze" },
      { id: "ash_fall", label: "Ashfall", desc: "Drifting volcanic ash and occasional glowing cinders" },
    ]
  },
  {
    title: "Mood Grades & Tone",
    effects: [
      { id: "vignette_dark", label: "Dark Vignette", desc: "Deep cinematic perimeter shadow falloff" },
      { id: "sepia_flashback", label: "Sepia Flashback", desc: "Warm nostalgic sepia tone and projector glow" },
      { id: "desaturate", label: "Desaturate (Noir)", desc: "Moody black-and-white noir monochrome" },
      { id: "dream_haze", label: "Dream Haze", desc: "Soft ethereal bloom and surreal light glow" },
      { id: "danger_pulse", label: "Danger Pulse", desc: "Crimson edge pulse for tension, threats, and alarm" },
    ]
  },
  {
    title: "Camera & Screen Motion",
    effects: [
      { id: "shake", label: "Screen Shake", desc: "Impact shake on thuds, slams, and collisions" },
      { id: "shake_hard", label: "Heavy Impact", desc: "Violent screen shake on explosions and crashes" },
      { id: "rumble", label: "Earthquake Rumble", desc: "Deep continuous vibration and screen tremor" },
      { id: "zoom_in", label: "Camera Push-In", desc: "Smooth cinematic zoom into the scene" },
      { id: "zoom_out", label: "Camera Pull-Back", desc: "Camera pulls back to reveal the wider scene" },
      { id: "zoom_punch", label: "Zoom Punch", desc: "Dramatic snap punch-in on sudden reveals" },
      { id: "tilt", label: "Camera Tilt", desc: "Dutch-angle tilt for disorientation and tension" },
      { id: "blur_pulse", label: "Blur Pulse", desc: "Shock defocus pulse and exposure lift" },
      { id: "speed_lines", label: "Speed Lines", desc: "High-action anime focus speed lines" },
      { id: "cinema_bars", label: "Cinematic Letterbox", desc: "2.39:1 anamorphic widescreen bars slide in" },
      { id: "glitch", label: "Cyber Glitch", desc: "Chromatic aberration split and digital scanline glitch" },
    ]
  },
  {
    title: "Flashes & Transitions",
    effects: [
      { id: "flash_white", label: "White Screen Flash", desc: "Instant white flash for lightning, shocks, or gunshots" },
      { id: "flash_red", label: "Red Screen Flash", desc: "Crimson flash on damage, pain, or danger" },
      { id: "lightning", label: "Lightning Strike", desc: "Double flash with drawn lightning bolts" },
      { id: "heartbeat", label: "Heartbeat Pulse", desc: "Screen thud with red pulse on fear and dread" },
      { id: "fade_to_black", label: "Fade to Black", desc: "Scene blackout cut transition" },
      { id: "fade_from_black", label: "Fade from Black", desc: "Fade in from black" },
      { id: "fade_to_white", label: "Fade to White", desc: "Blinding whiteout transition" },
    ]
  },
  {
    title: "One-Shot Bursts",
    effects: [
      { id: "sparkle_burst", label: "Sparkle Burst", desc: "Twinkling starburst on magic, epiphanies, or joy" },
      { id: "hearts_burst", label: "Hearts Burst", desc: "Floating heart blossoms on romance, kisses, and love" },
      { id: "confetti", label: "Confetti", desc: "Celebration confetti blast on victories and parties" },
      { id: "slash_arc", label: "Blade Slash Arc", desc: "Crisp diagonal sword or claw strike arc with luminous trail" },
      { id: "shockwave", label: "Force Shockwave", desc: "Expanding radial shockwave ripple on magic blasts and impacts" },
      { id: "lens_flare", label: "Anamorphic Flare", desc: "Dramatic optical light flare sweep on heroic entrances and reveals" },
      { id: "shatter", label: "Crystal Shatter", desc: "Jagged ice or glass fracture lines on broken barriers and reveals" },
      { id: "petal_burst", label: "Petal Burst", desc: "Dramatic radial scatter of cherry blossom petals" },
      { id: "iris_focus", label: "Iris Focus", desc: "Cinematic radial iris vignette pulse on sudden realizations" },
    ]
  }
];

export const ALL_SCENE_EFFECT_IDS: ReadonlyArray<string> = SCENE_EFFECT_CATEGORIES.flatMap(cat => cat.effects.map(e => e.id));
