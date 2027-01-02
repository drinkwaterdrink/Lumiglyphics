import { normalizeConfig, type VisualNovelConfig } from "../../config.js";

export const MAX_SETTINGS_IMPORT_BYTES = 256 * 1024;

export type SettingsExportMode = "share" | "backup";

export const SHARE_SAFE_SETTINGS_KEYS = [
  "themePreset",
  "enabled",
  "autoEnter",
  "mode",
  "rpgMode",
  "sceneImageFit",
  "imageReusePolicy",
  "castMode",
  "castAbsenceDisplay",
  "dataSaverMode",
  "showReplyCost",
  "showPanelsMenu",
  "stageVisualPropsMode",
  "characterThoughtsMode",
  "generateImages",
  "imageGenerationTrigger",
  "fillImageTarget",
  "reviewImages",
  "dynamicImageTemplates",
  "defaultImageTemplateId",
  "presentationRulesAllowStyleOverride",
  "imagePromptEngineVersion",
  "ideogramPromptMode",
  "flux3KleinPromptMode",
  "musePromptMode",
  "contentFidelityMode",
  "dialogueSafeArea",
  "imageFramingDirector",
  "spatialFrustumEnabled",
  "chromaticLutEnabled",
  "mindLedgerEnabled",
  "chapterCodexEnabled",
  "atlasMiniMapEnabled",
  "subtextDirectionEnabled",
  "liveRelationshipMatrixEnabled",
  "transientConditionsEnabled",
  "chekhovPropsEnabled",
  "meanwhileCutawaysEnabled",
  "arcPacingSynergyEnabled",
  "worldWeatherLightingSynergyEnabled",
  "spatialAcousticsSynergyEnabled",
  "stageInventoryPillEnabled",
  "narrativeDirectorEnabled",
  "narrativeDirectorMode",
  "imagePromptDetail",
  "imagePromptFormat",
  "automaticImagePromptSettings",
  "imagePromptBudgetOverride",
  "imagePromptBudget",
  "imageOutputAspectRatio",
  "imageResolutionPreference",
  "collectEntityReferences",
  "persistentLocationArt",
  "persistentCastArt",
  "documentImageMode",
  "tooltips",
  "strictDocumentSensing",
  "includeSimTrackerContext",
  "referenceAnchoring",
  "referenceSource",
  "generateChoices",
  "plannerReasoning",
  "sidecarCollection",
  "sidecarExecutionMode",
  "sidecarUseForAutofill",
  "maxImagesPerTurn",
  "imageConcurrency",
  "includeRecentMessages",
  "includeCharacterContext",
  "includePersonaContext",
  "includeLorebookContext",
  "selectedSharedStyleId",
  "originalReference",
  "novelAiQualityTags",
  "novelAiUseDefaultNegative",
  "useNativeCardImages",
  "textSpeed",
  "autoPlayDelay",
  "skipMode",
  "effectIntensity",
  "filmGrain",
  "disabledSceneEffects",
  "textEffects",
  "textScale",
  "readerPreferences",
  "musicTransitionPolicy",
  "bgmVolume",
  "sfxVolume",
  "ambientVolume",
  "builtInAudioEnabled",
  "speech",
] as const satisfies readonly (keyof VisualNovelConfig)[];

const SHARE_SAFE_KEY_SET: ReadonlySet<string> = new Set<string>(SHARE_SAFE_SETTINGS_KEYS);

const SAFE_SPEECH_KEYS = [
  "enabled",
  "autoplay",
  "volume",
  "deliveryMode",
  "sceneAwareDelivery",
  "deliveryAllProviders",
  "deliveryTagSyntax",
] as const;

const SAFE_TOOLTIP_KEYS = [
  "enabled",
  "rememberReferences",
  "actionsEnabled",
  "categories",
  "fieldGroups",
  "detail",
  "linking",
  "maxLinksPerParagraph",
  "maxFactsPerEntity",
  "maxFactChars",
] as const;

const SAFE_READER_PREF_KEYS = [
  "adjustableSheetEnabled",
  "layout",
  "sheetSize",
  "backgroundOpacity",
  "toolbarOpacity",
  "heightRatio",
  "theme",
  "typography",
  "dialogueStyle",
  "smartPacing",
  "typewriterAudio",
  "typewriterVolume",
  "chapterTitleCards",
  "atmosphericLighting",
  "directorAi",
  "sentimentLighting",
  "livingAtmosphereEnabled",
  "dramaticIronyLensEnabled",
  "commuteModeEnabled",
  "smartProseFilter",
  "smartDialogueExtraction",
  "smartBeatSegmentation",
  "readabilityScrim",
  "virtualCameraEnabled",
  "cameraMotionIntensity",
  "confidantCutInsEnabled",
  "adaptiveTint",
  "cinemaLetterbox",
  "rememberStoryTheme",
] as const;

const OMITTED_SHARE_CATEGORIES = [
  "Provider parameters & connections",
  "Custom prompts, styles & templates",
  "Custom CSS, regex & ignored tags",
  "Voice IDs, audio directory & story overrides",
] as const;

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function pickKeys(
  source: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in source && source[key] !== undefined) {
      out[key] = source[key];
    }
  }
  return out;
}

function projectShareSafeConfig(normalized: VisualNovelConfig): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of SHARE_SAFE_SETTINGS_KEYS) {
    if (key === "speech") {
      out.speech = pickKeys(normalized.speech as unknown as Record<string, unknown>, SAFE_SPEECH_KEYS);
    } else if (key === "tooltips") {
      out.tooltips = pickKeys(normalized.tooltips as unknown as Record<string, unknown>, SAFE_TOOLTIP_KEYS);
    } else if (key === "readerPreferences") {
      out.readerPreferences = pickKeys(normalized.readerPreferences as unknown as Record<string, unknown>, SAFE_READER_PREF_KEYS);
    } else {
      out[key] = structuredClone(normalized[key]);
    }
  }
  return out;
}

function mergeShareSafeIntoConfig(
  base: VisualNovelConfig,
  candidate: Record<string, unknown>,
): { merged: VisualNovelConfig; omittedFields: string[]; changedCategories: string[] } {
  const next: Record<string, unknown> = structuredClone(base) as unknown as Record<string, unknown>;
  const omittedFields: string[] = [];
  const categories = new Set<string>();

  for (const [key, value] of Object.entries(candidate)) {
    if (!SHARE_SAFE_KEY_SET.has(key)) {
      omittedFields.push(key);
      continue;
    }
    if (key === "speech" && isPlainRecord(value)) {
      const safeSpeech = pickKeys(value, SAFE_SPEECH_KEYS);
      for (const subKey of Object.keys(value)) {
        if (!(SAFE_SPEECH_KEYS as readonly string[]).includes(subKey)) omittedFields.push(`speech.${subKey}`);
      }
      next.speech = { ...(base.speech as unknown as Record<string, unknown>), ...safeSpeech };
      categories.add("Look & sound");
      continue;
    }
    if (key === "tooltips" && isPlainRecord(value)) {
      const safeTooltips = pickKeys(value, SAFE_TOOLTIP_KEYS);
      for (const subKey of Object.keys(value)) {
        if (!(SAFE_TOOLTIP_KEYS as readonly string[]).includes(subKey)) omittedFields.push(`tooltips.${subKey}`);
      }
      next.tooltips = { ...(base.tooltips as unknown as Record<string, unknown>), ...safeTooltips };
      categories.add("Reading & World Lens");
      continue;
    }
    if (key === "readerPreferences" && isPlainRecord(value)) {
      const safeReader = pickKeys(value, SAFE_READER_PREF_KEYS);
      for (const subKey of Object.keys(value)) {
        if (!(SAFE_READER_PREF_KEYS as readonly string[]).includes(subKey)) omittedFields.push(`readerPreferences.${subKey}`);
      }
      next.readerPreferences = { ...(base.readerPreferences as unknown as Record<string, unknown>), ...safeReader };
      categories.add("Reading & display");
      continue;
    }
    next[key] = structuredClone(value);
    if (key.includes("Audio") || key.includes("Volume") || key === "musicTransitionPolicy") {
      categories.add("Look & sound");
    } else if (key.includes("Image") || key.includes("image") || key.includes("Prompt") || key.includes("Reference") || key.includes("reference")) {
      categories.add("Artwork");
    } else if (key.includes("Director") || key.includes("sidecar") || key.includes("Context") || key.includes("Messages")) {
      categories.add("Director & sources");
    } else {
      categories.add("Reading & display");
    }
  }

  return {
    merged: normalizeConfig(next),
    omittedFields,
    changedCategories: [...categories],
  };
}

export type PreparedSettingsExport =
  | {
      ok: true;
      mode: SettingsExportMode;
      json: string;
      bytes: number;
      limit: number;
      filename: string;
      omittedCategories: readonly string[];
    }
  | {
      ok: false;
      mode: SettingsExportMode;
      bytes: number;
      limit: number;
      error: string;
    };

export function prepareSettingsExport(
  config: VisualNovelConfig,
  options: { mode?: SettingsExportMode } = {},
): PreparedSettingsExport {
  const mode: SettingsExportMode = options.mode === "backup" ? "backup" : "share";
  const normalized = normalizeConfig(config);
  const payloadConfig = mode === "share" ? projectShareSafeConfig(normalized) : normalized;
  const omittedCategories = mode === "share" ? [...OMITTED_SHARE_CATEGORIES] : [];
  const envelope = {
    schemaVersion: 2,
    mode,
    exportedAt: new Date().toISOString(),
    config: payloadConfig,
    ...(mode === "share" ? { omittedCategories } : {}),
  };
  const json = JSON.stringify(envelope, null, 2);
  const bytes = utf8ByteLength(json);
  if (bytes > MAX_SETTINGS_IMPORT_BYTES) {
    const recovery =
      mode === "backup"
        ? "Use Share settings (safe) instead, or trim Custom CSS, regex rules, or prompt presets."
        : "Reduce oversized settings lists before exporting.";
    return {
      ok: false,
      mode,
      bytes,
      limit: MAX_SETTINGS_IMPORT_BYTES,
      error: `Export is ${bytes.toLocaleString("en-US")} bytes, which exceeds the ${MAX_SETTINGS_IMPORT_BYTES.toLocaleString("en-US")}-byte (256 KiB) limit. ${recovery}`,
    };
  }
  return {
    ok: true,
    mode,
    json,
    bytes,
    limit: MAX_SETTINGS_IMPORT_BYTES,
    filename: mode === "backup" ? "lumiglyphics-settings-backup.json" : "lumiglyphics-settings-share.json",
    omittedCategories,
  };
}

export function serializeSettingsExport(
  config: VisualNovelConfig,
  mode: SettingsExportMode = "share",
): string {
  const prepared = prepareSettingsExport(config, { mode });
  if (!prepared.ok) {
    throw new Error(prepared.error);
  }
  return prepared.json;
}

export type ParsedSettingsImport =
  | {
      ok: true;
      config: VisualNovelConfig;
      schemaVersion: 1 | 2;
      mode: SettingsExportMode;
      changedCategories: string[];
      omittedFields: string[];
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
    };

export function parseSettingsImport(
  rawJson: string,
  currentConfig?: VisualNovelConfig,
): ParsedSettingsImport {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { ok: false, error: "Settings file is empty." };
  }
  const bytes = utf8ByteLength(rawJson);
  if (bytes > MAX_SETTINGS_IMPORT_BYTES) {
    return {
      ok: false,
      error: `Settings file is ${bytes.toLocaleString("en-US")} bytes, exceeding the ${MAX_SETTINGS_IMPORT_BYTES.toLocaleString("en-US")}-byte (256 KiB) import limit.`,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: "Settings file is not valid JSON." };
  }
  if (!isPlainRecord(parsed)) {
    return { ok: false, error: "Settings JSON must be an object." };
  }

  let schemaVersion: 1 | 2 = 1;
  let mode: SettingsExportMode = "backup";
  let candidate: Record<string, unknown> = parsed;

  if ("config" in parsed) {
    const rawVersion = "schemaVersion" in parsed ? parsed.schemaVersion : 1;
    if (rawVersion !== 1 && rawVersion !== 2) {
      return {
        ok: false,
        error: `Unsupported settings export schema version: ${typeof rawVersion === "number" || typeof rawVersion === "string" ? String(rawVersion).slice(0, 32) : "invalid"}.`,
      };
    }
    schemaVersion = rawVersion;
    if (schemaVersion === 2) {
      if (parsed.mode !== "share" && parsed.mode !== "backup") {
        return { ok: false, error: "Settings export v2 must declare mode \"share\" or \"backup\"." };
      }
      mode = parsed.mode;
    }
    if (!isPlainRecord(parsed.config)) {
      return { ok: false, error: "Settings export is missing a valid config object." };
    }
    candidate = parsed.config;
  }

  if (schemaVersion === 2 && mode === "share") {
    const base = normalizeConfig(currentConfig ?? {});
    const { merged, omittedFields, changedCategories } = mergeShareSafeIntoConfig(base, candidate);
    const warnings = omittedFields.length > 0
      ? [`Omitted ${omittedFields.length} non-shareable or unknown field(s).`]
      : [];
    return {
      ok: true,
      config: merged,
      schemaVersion,
      mode,
      changedCategories,
      omittedFields,
      warnings,
    };
  }

  const normalized = currentConfig
    ? normalizeConfig({ ...(normalizeConfig(currentConfig) as unknown as Record<string, unknown>), ...candidate })
    : normalizeConfig(candidate);

  return {
    ok: true,
    config: normalized,
    schemaVersion,
    mode,
    changedCategories: ["Full configuration"],
    omittedFields: [],
    warnings: mode === "backup" ? ["Imported full backup settings (including custom text and parameters)."] : [],
  };
}
