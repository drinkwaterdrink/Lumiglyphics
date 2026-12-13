import { REHEARSAL_PRESET_LIMIT, RehearsalPresetSchema, STAGE_CROP_LIMIT, StageCropPointSchema, type RehearsalCommand, type RehearsalLook, type RehearsalPreset, type StageCropPoint } from './rehearsal-presets.js';

export const READER_DIALOGUE_STYLES = [
  "preset",
  "glass-card",
  "cinema-bar",
  "editorial-page",
  "terminal-hud",
] as const;

export type ReaderDialogueStyle = (typeof READER_DIALOGUE_STYLES)[number];

export const READER_TYPOGRAPHY_OPTIONS = [
  { id: "modern", label: "Modern Clean", sample: "The lantern flickered in the rain.", fontFamily: '-apple-system, BlinkMacSystemFont, "Outfit", "Inter", "Segoe UI", Roboto, sans-serif' },
  { id: "novelist", label: "Classic Novelist", sample: "The lantern flickered in the rain.", fontFamily: 'Georgia, "Times New Roman", Garamond, serif' },
  { id: "editorial", label: "Editorial Book", sample: "The lantern flickered in the rain.", fontFamily: '"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif' },
  { id: "cinematic", label: "Cinematic Drama", sample: "The lantern flickered in the rain.", fontFamily: '"Cinzel", "Baskerville", "Palatino Linotype", "Palatino", serif' },
  { id: "calligraphy", label: "Chronicle Serif", sample: "The lantern flickered in the rain.", fontFamily: '"Didot", "Bodoni MT", "Hoefler Text", "Garamond", Georgia, serif' },
  { id: "fantasy", label: "Dark Fantasy Gothic", sample: "The lantern flickered in the rain.", fontFamily: '"Merriweather", "Crimson Text", "Book Antiqua", Georgia, serif' },
  { id: "noir-slab", label: "Noir Detective Slab", sample: "The lantern flickered in the rain.", fontFamily: '"Rockwell", "Arvo", "Roboto Slab", "Clarendon", Georgia, serif' },
  { id: "humanist", label: "Warm Humanist Sans", sample: "The lantern flickered in the rain.", fontFamily: '"Optima", "Candara", "Gill Sans", "Segoe UI", system-ui, sans-serif' },
  { id: "rounded", label: "Soft Rounded Story", sample: "The lantern flickered in the rain.", fontFamily: 'ui-rounded, "Nunito", "Quicksand", "Trebuchet MS", system-ui, sans-serif' },
  { id: "manga", label: "Anime & Manga", sample: "The lantern flickered in the rain.", fontFamily: '"Comic Neue", "Chalkboard SE", "Chalkboard", "Comic Sans MS", -apple-system, sans-serif' },
  { id: "manuscript", label: "Typewriter Manuscript", sample: "The lantern flickered in the rain.", fontFamily: '"American Typewriter", "Courier Prime", "Courier New", ui-monospace, monospace' },
  { id: "retro", label: "Arcade Monospace", sample: "The lantern flickered in the rain.", fontFamily: '"Courier New", "JetBrains Mono", Consolas, ui-monospace, monospace' },
  { id: "terminal", label: "Cyberpunk Terminal", sample: "The lantern flickered in the rain.", fontFamily: '"Share Tech Mono", "Fira Code", "Source Code Pro", Consolas, monospace' },
  { id: "accessible", label: "Accessible Sans", sample: "The lantern flickered in the rain.", fontFamily: '-apple-system, BlinkMacSystemFont, Arial, sans-serif' },
] as const;

export type ReaderTypographyId = (typeof READER_TYPOGRAPHY_OPTIONS)[number]["id"];

export const READER_TYPOGRAPHY_IDS: readonly ReaderTypographyId[] = READER_TYPOGRAPHY_OPTIONS.map((o) => o.id);

export const TYPEWRITER_AUDIO_MODES = [
  "off",
  "blip",
  "click",
  "pip",
  "quill",
  "mechanical",
  "harp",
  "terminal",
  "soft_chime",
  "adaptive",
] as const;

export type TypewriterAudioMode = (typeof TYPEWRITER_AUDIO_MODES)[number];

export type ReaderPreferences = {
  adjustableSheetEnabled: boolean;
  layout: "overlay" | "image-first";
  sheetSize: "compact" | "reading" | "expanded";
  backgroundOpacity: number;
  toolbarOpacity?: number | undefined;
  heightRatio?: number | undefined;
  theme?: ("light" | "dark") | undefined;
  typography?: ReaderTypographyId | undefined;
  dialogueStyle?: ReaderDialogueStyle | undefined;
  smartPacing?: boolean | undefined;
  typewriterAudio?: TypewriterAudioMode | undefined;
  typewriterVolume?: number | undefined;
  chapterTitleCards?: boolean | undefined;
  atmosphericLighting?: boolean | undefined;
  directorAi?: boolean | undefined;
  sentimentLighting?: boolean | undefined;
  livingAtmosphereEnabled?: boolean | undefined;
  dramaticIronyLensEnabled?: boolean | undefined;
  commuteModeEnabled?: boolean | undefined;
  smartProseFilter?: boolean | undefined;
  smartDialogueExtraction?: boolean | undefined;
  smartBeatSegmentation?: boolean | undefined;
  readabilityScrim?: boolean | undefined;
  virtualCameraEnabled?: boolean | undefined;
  cameraMotionIntensity?: ("gentle" | "full") | undefined;
  confidantCutInsEnabled?: boolean | undefined;
  adaptiveTint?: boolean | undefined;
  rehearsalPresets?: RehearsalPreset[] | undefined;
  stageCrops?: Record<string, StageCropPoint> | undefined;
};
export const DEFAULT_READER_PREFERENCES: ReaderPreferences = {
  adjustableSheetEnabled: false,
  layout: "overlay",
  sheetSize: "reading",
  backgroundOpacity: 0.9,
  toolbarOpacity: 0.86,
  theme: "light",
  smartProseFilter: true,
  smartDialogueExtraction: true,
  smartBeatSegmentation: true,
  readabilityScrim: true,
  virtualCameraEnabled: true,
  confidantCutInsEnabled: true,
  adaptiveTint: true,
};
export function normalizeReaderPreferences(value: unknown): ReaderPreferences {
  const input = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const savedLooks = Array.isArray(input.rehearsalPresets) ? input.rehearsalPresets.slice(0, REHEARSAL_PRESET_LIMIT).flatMap(value => {
    const parsed = RehearsalPresetSchema.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  }) : [];
  const rawCrops = input.stageCrops && typeof input.stageCrops === 'object' && !Array.isArray(input.stageCrops)
    ? Object.entries(input.stageCrops as Record<string, unknown>).slice(0, STAGE_CROP_LIMIT)
    : [];
  const stageCrops: Record<string, StageCropPoint> = {};
  for (const [key, val] of rawCrops) {
    if (!key || key.length > 256) continue;
    const parsed = StageCropPointSchema.safeParse(val);
    if (parsed.success) stageCrops[key] = parsed.data;
  }
  return {
    adjustableSheetEnabled: input.adjustableSheetEnabled === true,
    layout: input.layout === "image-first" ? "image-first" : "overlay",
    sheetSize: input.sheetSize === "compact" || input.sheetSize === "expanded" ? input.sheetSize : "reading",
    backgroundOpacity: typeof input.backgroundOpacity === "number" && Number.isFinite(input.backgroundOpacity)
      ? Math.max(0, Math.min(1, input.backgroundOpacity)) : 0.9,
    toolbarOpacity: typeof input.toolbarOpacity === "number" && Number.isFinite(input.toolbarOpacity)
      ? Math.max(0, Math.min(1, input.toolbarOpacity)) : (DEFAULT_READER_PREFERENCES.toolbarOpacity ?? 0.86),
    theme: input.theme === "dark" ? "dark" : "light",
    ...(typeof input.heightRatio === "number" && Number.isFinite(input.heightRatio) ? { heightRatio: Math.max(.05, Math.min(1, input.heightRatio)) } : {}),
    ...(typeof input.typography === "string" && (READER_TYPOGRAPHY_IDS as readonly string[]).includes(input.typography) ? { typography: input.typography as ReaderTypographyId } : {}),
    ...(typeof input.dialogueStyle === "string" && (READER_DIALOGUE_STYLES as readonly string[]).includes(input.dialogueStyle) ? { dialogueStyle: input.dialogueStyle as ReaderDialogueStyle } : {}),
    ...(input.smartPacing !== undefined ? { smartPacing: input.smartPacing === true } : {}),
    ...(typeof input.typewriterAudio === "string" && (TYPEWRITER_AUDIO_MODES as readonly string[]).includes(input.typewriterAudio) ? { typewriterAudio: input.typewriterAudio as TypewriterAudioMode } : {}),
    ...(typeof input.typewriterVolume === "number" && Number.isFinite(input.typewriterVolume) ? { typewriterVolume: Math.max(0, Math.min(1, input.typewriterVolume)) } : {}),
    ...(input.chapterTitleCards !== undefined ? { chapterTitleCards: input.chapterTitleCards === true } : {}),
    ...(input.atmosphericLighting !== undefined ? { atmosphericLighting: input.atmosphericLighting === true } : {}),
    ...(input.directorAi !== undefined ? { directorAi: input.directorAi === true } : {}),
    ...(input.sentimentLighting !== undefined ? { sentimentLighting: input.sentimentLighting === true } : {}),
    ...(input.livingAtmosphereEnabled !== undefined ? { livingAtmosphereEnabled: input.livingAtmosphereEnabled === true } : {}),
    ...(input.dramaticIronyLensEnabled !== undefined ? { dramaticIronyLensEnabled: input.dramaticIronyLensEnabled === true } : {}),
    ...(input.commuteModeEnabled !== undefined ? { commuteModeEnabled: input.commuteModeEnabled === true } : {}),
    smartProseFilter: input.smartProseFilter !== undefined ? input.smartProseFilter === true : (DEFAULT_READER_PREFERENCES.smartProseFilter ?? true),
    smartDialogueExtraction: input.smartDialogueExtraction !== undefined ? input.smartDialogueExtraction === true : (DEFAULT_READER_PREFERENCES.smartDialogueExtraction ?? true),
    smartBeatSegmentation: input.smartBeatSegmentation !== undefined ? input.smartBeatSegmentation === true : (DEFAULT_READER_PREFERENCES.smartBeatSegmentation ?? true),
    readabilityScrim: input.readabilityScrim !== undefined ? input.readabilityScrim === true : (DEFAULT_READER_PREFERENCES.readabilityScrim ?? true),
    ...(input.cameraMotionIntensity === "gentle" || input.cameraMotionIntensity === "full"
      ? { cameraMotionIntensity: input.cameraMotionIntensity } : {}),
    virtualCameraEnabled: input.virtualCameraEnabled !== undefined ? input.virtualCameraEnabled === true : (DEFAULT_READER_PREFERENCES.virtualCameraEnabled ?? true),
    confidantCutInsEnabled: input.confidantCutInsEnabled !== undefined ? input.confidantCutInsEnabled === true : (DEFAULT_READER_PREFERENCES.confidantCutInsEnabled ?? true),
    adaptiveTint: input.adaptiveTint !== undefined ? input.adaptiveTint === true : (DEFAULT_READER_PREFERENCES.adaptiveTint ?? true),
    ...(savedLooks.length ? { rehearsalPresets: savedLooks } : {}),
    ...(Object.keys(stageCrops).length ? { stageCrops } : {}),
  };
}

export function sceneLook(preferences: ReaderPreferences): RehearsalLook {
  return {
    camera: preferences.virtualCameraEnabled === false ? 'off' : preferences.cameraMotionIntensity ?? 'full',
    lighting: preferences.atmosphericLighting !== false,
    captionOpacity: preferences.backgroundOpacity,
  };
}

export function changeRehearsalPreset(preferences: ReaderPreferences, command: RehearsalCommand): ReaderPreferences {
  if (command.action === 'set_stage_crop') {
    const nextCrops = { ...(preferences.stageCrops ?? {}) };
    if (command.focalPoint === null) {
      delete nextCrops[command.imageId];
    } else {
      delete nextCrops[command.imageId];
      const keys = Object.keys(nextCrops);
      if (keys.length >= STAGE_CROP_LIMIT) delete nextCrops[keys[0]!];
      nextCrops[command.imageId] = command.focalPoint;
    }
    return {
      ...preferences,
      ...(Object.keys(nextCrops).length ? { stageCrops: nextCrops } : { stageCrops: undefined }),
    };
  }
  const presets = preferences.rehearsalPresets ?? [];
  const name = (command.action === 'save' ? command.preset.name : command.name).toLowerCase();
  const saved = presets.find(preset => preset.name.toLowerCase() === name);
  const other = presets.filter(preset => preset.name.toLowerCase() !== name);
  switch (command.action) {
    case 'save':
      if (other.length >= REHEARSAL_PRESET_LIMIT) throw new Error('Remove a saved preset to make room for a new one.');
      return { ...preferences, rehearsalPresets: [command.preset, ...other] };
    case 'remove':
      return { ...preferences, rehearsalPresets: other };
    case 'apply':
      if (!saved) throw new Error('That presentation preset is unavailable.');
      return {
        ...preferences,
        virtualCameraEnabled: saved.camera !== 'off',
        ...(saved.camera !== 'off' ? { cameraMotionIntensity: saved.camera } : {}),
        atmosphericLighting: saved.lighting,
        backgroundOpacity: saved.captionOpacity,
      };
  }
}
export const MOBILE_SHEET_DETENTS = { compact: 48, reading: 142, expandedRatio: 0.65 } as const;
const RATIOS = { compact: 0.22, reading: 0.34, expanded: 0.6 } as const;
export function sheetHeight(size: ReaderPreferences["sheetSize"], usableHeight: number, heightRatio?: number): number {
  const height = Number.isFinite(usableHeight) ? Math.max(0, usableHeight) : 224;
  return Math.round(Math.min(height, Math.max(224, height * (heightRatio ?? RATIOS[size]))));
}
/** Computes pixel height for the 3-detent mobile DialogueSheet (Peek 48px / Reader 142px / Expanded 65vh). */
export function mobileSheetDetentHeight(
  size: ReaderPreferences["sheetSize"],
  usableHeight: number,
  readerHeight?: number,
): number {
  const usable = Number.isFinite(usableHeight) ? Math.max(MOBILE_SHEET_DETENTS.compact, usableHeight) : MOBILE_SHEET_DETENTS.reading;
  if (size === "compact") return Math.min(usable, MOBILE_SHEET_DETENTS.compact);
  if (size === "reading") return Math.min(usable, MOBILE_SHEET_DETENTS.reading);
  const full = Number.isFinite(readerHeight) && (readerHeight ?? 0) > 0 ? readerHeight! : usable;
  return Math.min(usable, Math.max(MOBILE_SHEET_DETENTS.reading, Math.round(full * MOBILE_SHEET_DETENTS.expandedRatio)));
}
/** Snaps an arbitrary mobile sheet drag height to the nearest Peek / Reader / Expanded detent. */
export function snapMobileSheetDetent(
  height: number,
  usableHeight: number,
  readerHeight?: number,
): { detent: ReaderPreferences["sheetSize"]; px: number } {
  const candidates: Array<{ detent: ReaderPreferences["sheetSize"]; px: number }> = (
    ["compact", "reading", "expanded"] as const
  ).map((detent) => ({
    detent,
    px: mobileSheetDetentHeight(detent, usableHeight, readerHeight),
  }));
  return candidates.reduce((best, item) =>
    Math.abs(item.px - height) < Math.abs(best.px - height) ? item : best
  );
}
export function nearestSheetSize(height: number, usableHeight: number): ReaderPreferences["sheetSize"] {
  return (Object.keys(RATIOS) as ReaderPreferences["sheetSize"][]).reduce((best, size) =>
    Math.abs(sheetHeight(size, usableHeight) - height) < Math.abs(sheetHeight(best, usableHeight) - height) ? size : best, "reading");
}
