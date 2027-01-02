import { normalizeSidecarCollection, SIDECAR_COLLECTION_LABELS, SIDECAR_OUTPUTS } from "../../shared/sidecar-collection.js";
import { FALLBACK_SCENERY_OPTIONS, normalizeFallbackScenery } from "../stage/fallback-scenery.js";
import { CURRENT_RELEASE_HIGHLIGHTS } from "../../shared/release-notes.js";
import {
  MASTER_SCENE_PLANNER_PROMPT,
  MASTER_LORE_REFERENCE_PROMPT,
  MASTER_CHARACTER_DNA_PROMPT,
  MASTER_CHARACTER_DNA_POLISH_PROMPT,
  MASTER_LOCATION_DNA_PROMPT,
  MASTER_ITEM_DNA_PROMPT,
  MASTER_DOCUMENT_COMPOSER_PROMPT,
  MASTER_PROMPT_SYNTHESIZER_PROMPT,
  MASTER_PROMPT_ENGINEER_PROMPT,
  MASTER_NARRATIVE_DIRECTOR_PROMPT,
  MASTER_FRAMING_DIRECTOR_PROMPT,
} from '../../shared/master-system-prompts.js';
import {renderAdvancedRoutes} from './advanced-routes.js';
import { MAX_SETTINGS_IMPORT_BYTES, parseSettingsImport, prepareSettingsExport, type SettingsExportMode } from "./transfer.js";
import {resolveImagePromptProfile,promptProfileSummary} from "../../shared/image-prompt-profile.js";
import { compileDisplayRules } from '../../shared/display-rules.js';
import { escapeHtml as esc } from '../../shared/html-escape.js';
import { createUiId } from "../request-id.js";
import {SETTINGS_PAGES,SETTINGS_HOME_GROUPS,settingsBreadcrumb,settingsFieldPage,settingsPage,resolveSettingsDestination,type SettingsDestination,type SettingsPageId} from "./routes.js";
import { SETTINGS_SEARCH_ACTIONS, searchPrerequisite } from './search-actions.js';
import { SETTINGS_WORKSPACES } from './workspaces.js';
import {WORKSPACE_CSS} from "./workspace-css.js";
import { APERTURE_SETTINGS_CSS } from "../theme/aperture-theme.js";
import {PresentationRulesPanel} from './presentation-rules.js';
import type {PresentationRuleRequest,PresentationRuleCatalog} from '../../shared/presentation-rules.js';
import {CastArtPanel} from './cast-art.js';
import type {CastArtLibrary,CastArtAction,CastGallery,CastContextScan} from '../../shared/cast-art.js';
import {LocationArtPanel} from './location-art.js';
import type {LocationArtLibrary,LocationArtAction} from '../../shared/stage-assets.js';
import { TooltipSettingsPanel } from "./tooltips.js";
import { TrackerMappingsPanel } from "./tracker-mappings.js";
import { IMAGE_OUTPUT_RATIOS, normalizeImageOutputRatio } from "../../shared/image-output.js";
import { isFlux3KleinSquareModel, isFluxKleinModel } from "../../shared/image-model-output.js";
import { ContextSourcesPanel } from './context-sources.js';
import type { ContextSourceReport } from '../../shared/context-sources.js';
import { BUILTIN_SHARED_STYLES, STYLE_CATEGORY_TABS, applySharedStyle, restoredSharedStyleId } from "../../shared/image-styles.js";
import { ImageTemplateEditor } from "./image-templates.js";
import { normalizeReaderPreferences, READER_TYPOGRAPHY_OPTIONS, type ReaderPreferences } from "../../shared/reader-preferences.js";
import { AmbientSynth, BUILTIN_AMBIENT_AUDITION_LIST, BUILTIN_FOLEY_AUDITION_LIST, type FoleyKind } from "../stage/ambient-synth.js";
import { THEME_PALETTE_SPECS } from "../theme/palette-tokens.js";
import { normalizeRpgMode } from "../../shared/rpg-state.js";
import type { ImagePromptMetadata } from "../../shared/image-templates.js";
import {
  DEFAULT_CONFIG,
  type VisualNovelConfig,
  type VisualNovelPromptPreset,
} from "../../config.js";
import {
  AUTO_PLAY_STEPS,
  BUDGET_PRESETS,
  EFFECT_INTENSITY_OPTIONS,
  SCENE_EFFECT_CATEGORIES,
  ALL_SCENE_EFFECT_IDS,
  IMAGE_SOURCE_OPTIONS,
  SETTINGS_SECTIONS,
  SETTINGS_SECTION_KEY,
  TEXT_EFFECT_MODE_OPTIONS,
  REFERENCE_SOURCE_OPTIONS,
  SCENE_IMAGE_FIT_OPTIONS,
  SETUP_DONE_KEY,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  TEXT_SCALE_STEPS,
  TEXT_SPEED_STEPS,
  THEME_PRESET_LABELS,
  THEME_PRESET_OPTIONS,
  budgetPresetFor,
  buildConnectionSelectOptions,
  connectionReadiness,
  describeAutoPlay,
  describeBudget,
  describeTextScale,
  describeTextSpeed,
  imageSourceFromConfig,
  imageSourcePatch,
  jsonObject,
  namedStepFor,
  normalizeEffectIntensity,
  normalizeReferenceSource,
  normalizeSceneImageFit,
  normalizeSettingsSection,
  normalizeTextEffects,
  normalizeThemePreset,
  searchSettings,
  resetPatch,
  safeStorage,
  themePreviewTokens,
  buildNovelAiSamplerOptions,
  snapDimension,
  effectiveImageConnection,
  isNovelAiConnection,
  readNovelAiParameters,
  NOVELAI_DEFAULT_GUIDANCE,
  NOVELAI_DEFAULT_SAMPLER,
  NOVELAI_DEFAULT_STEPS,
  NOVELAI_GUIDANCE_MAX,
  NOVELAI_GUIDANCE_MIN,
  NOVELAI_NOTICE,
  NOVELAI_RESOLUTION_PRESETS,
  NOVELAI_SEED_MAX,
  parseNovelAiSeed,
  NOVELAI_STEPS_MAX,
  NOVELAI_STEPS_MIN,
  type ConnectionCatalogKind,
  type ConnectionCatalogState,
  type ImageSource,
  type SettingsSearchEntry,
  type SettingsSectionId,
  type SetupFlagStorage,
} from "./model.js";
import { SETTINGS_TOKENS_CSS } from "./controls-css.js";
import { TEXT_EFFECT_AUTHOR_GUIDE, TEXT_EFFECT_CATALOGUE } from "../../shared/text-effects.js";
import { PRESET_SYNERGY_AUTHOR_GUIDE } from "../../shared/preset-synergy-guide.js";
import { formatDialogueText } from "../stage/rich-text.js";
import { applyTextEffects } from "../stage/text-effects.js";
import { VN_TEXT_EFFECTS_CSS } from "../theme/text-effects-css.js";

export {
  THEME_PRESET_LABELS,
  THEME_PRESET_OPTIONS,
  buildConnectionSelectOptions,
  connectionOptionLabel,
  type ConnectionCatalogKind,
  type ConnectionCatalogState,
  type ConnectionOption,
  type ConnectionSelectOption,
  type SettingsSectionId,
} from "./model.js";

export type SaveStatus = { kind: "saved" } | { kind: "error"; error: string };

export type SettingsPanelOptions = {
  mount: HTMLElement;
  /** Receives partial patches. Everyday controls call this on every change; Advanced calls it on Apply. */
  onSave: (patch: Partial<VisualNovelConfig>, requestId?: string) => void;
  onOpenPreview: () => void;
  onRefreshConnections: () => void;
  onPresentationRules?: (request:PresentationRuleRequest)=>void;
  onCastGallery?: (chatId:string,requestId:string,offset:number)=>void;
  onCastArt?: (chatId:string,requestId:string,action:CastArtAction)=>void;
  onCastVoice?: (name:string)=>void;
  onLocationArt?: (chatId:string,requestId:string,action:LocationArtAction)=>void;
  onRetrySidecarChannel?: (receipt: import("../../shared/sidecar-receipt.js").SidecarReceipt, channel: "speechDirections") => void;
  onPreviewTextFilter?: (draft: { ignoredTags: string; displayRegexRules: string }) => void;
  onSuggestTextFilter?: () => void;
  onCleanupChatLore?: () => void;
  onRefreshContextSources?: (chatId:string,requestId:string)=>void;
  getChatId?: ()=>string;
  onSaveSystemOneKey?: (key: string) => void;
  onClearSystemOneKey?: () => void;
  onScanAudio?: (directory: string) => Promise<{ bgmCount: number; sfxCount: number } | void> | void;
  /** Import user-picked audio files into the extension's scoped storage. */
  onImportAudio?: (files: readonly File[]) => Promise<void> | void;
  /** Where the "setup guide done" flag lives. Defaults to localStorage when available. */
  setupStorage?: SetupFlagStorage | null;
};

/** Keys the Advanced section owns. Everything else saves as soon as it changes. */
const ADVANCED_KEYS = [
  "novelAiQualityTags", "novelAiUseDefaultNegative",
  "imageModel", "imageConcurrency", "parserParameters", "imageParameters", "audioDirectory", "systemOneMode", "systemOneApiUrl", "systemOneModel",
  "includeRecentMessages", "includeCharacterContext", "includePersonaContext", "includeLorebookContext", "debugLogging",
  "selectedSharedStyleId", "promptPrefix", "promptSuffix", "negativePrompt", "originalReference", "originalCreationName", "customPlannerInstructions", "referencePromptOverride", "characterDnaPromptOverride", "characterDnaPolishOverride", "locationDnaPromptOverride", "itemDnaPromptOverride", "documentComposerOverride", "promptSynthesizerOverride", "promptEngineerOverride", "narrativeDirectorPromptOverride", "framingDirectorPromptOverride", "activeSystemPromptProfileId",
  "ignoredTags", "displayRegexRules", "customCss",
] as const;
type AdvancedKey = (typeof ADVANCED_KEYS)[number];
const DRAFT_IMPACT = {
  "Reader display after saving": ["customCss", "displayRegexRules"],
  "Future picture preparation and requests": ["novelAiQualityTags", "novelAiUseDefaultNegative", "imageModel", "imageConcurrency", "imageParameters", "selectedSharedStyleId", "promptPrefix", "promptSuffix", "negativePrompt", "originalReference", "originalCreationName", "promptSynthesizerOverride", "promptEngineerOverride", "characterDnaPromptOverride", "characterDnaPolishOverride", "locationDnaPromptOverride", "itemDnaPromptOverride"],
  "The next reply the reader prepares": ["parserParameters", "systemOneMode", "systemOneApiUrl", "systemOneModel", "includeRecentMessages", "includeCharacterContext", "includePersonaContext", "includeLorebookContext", "customPlannerInstructions", "referencePromptOverride", "documentComposerOverride", "narrativeDirectorPromptOverride", "framingDirectorPromptOverride", "activeSystemPromptProfileId", "ignoredTags"],
  "Future audio lookups": ["audioDirectory"],
  "Diagnostics after saving": ["debugLogging"],
} as const satisfies Record<string, readonly AdvancedKey[]>;

const SAMPLE_LINES: ReadonlyArray<{ speaker: string; text: string }> = [
  { speaker: "Mira", text: "The wind picks up as the first stars come out over the valley." },
  { speaker: "Mira", text: "“You came back,” she says, not quite hiding a smile." },
];

/** A local placeholder picture: a wide 16:9 dusk sky, so fit modes visibly differ in a short frame. */
const SAMPLE_PICTURE = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#241b45"/><stop offset=".55" stop-color="#6a3d6a"/><stop offset="1" stop-color="#d7826f"/></linearGradient></defs><rect width="640" height="360" fill="url(#s)"/><g fill="#fff" opacity=".7"><circle cx="80" cy="70" r="1.6"/><circle cx="160" cy="120" r="1.2"/><circle cx="300" cy="60" r="1.4"/><circle cx="420" cy="110" r="1.1"/><circle cx="600" cy="50" r="1.5"/><circle cx="520" cy="90" r="1"/></g><circle cx="520" cy="168" r="34" fill="#ffe9a8" opacity=".9"/><path d="M0 250 Q120 200 250 245 T470 235 T640 225 V360 H0Z" fill="#141a2c" opacity=".9"/><path d="M0 290 Q150 250 320 290 T640 272 V360 H0Z" fill="#090d18"/></svg>`)}`;

const PANEL_CSS = `${SETTINGS_TOKENS_CSS}
[data-shell] { container-type: inline-size; display: grid; gap: .9rem; max-width: 66rem; padding: 1rem 1rem 0; }
h2 { font-size: 1.22rem; font-weight: 680; letter-spacing: -.01em; line-height: 1.25; }
h3 { font-size: .98rem; font-weight: 650; line-height: 1.3; }
code { font-family: var(--lumiverse-font-mono, ui-monospace, "Cascadia Mono", Consolas, monospace); font-size: .82em; }

/* Top bar: find, save status, preview */
[data-topbar] { display: flex; flex-wrap: wrap; align-items: center; gap: .55rem .75rem; }
[data-search] { position: relative; flex: 1 1 10rem; min-width: 0; }
[data-search] > svg { position: absolute; left: .8rem; top: 50%; width: 1rem; height: 1rem; transform: translateY(-50%); color: var(--set-muted); pointer-events: none; }
[data-search] input { padding-left: 2.35rem; border-radius: 999px; }
[data-search] input::-webkit-search-cancel-button { cursor: pointer; }
[data-search-results] { position: absolute; z-index: 20; top: calc(100% + .35rem); left: 0; right: 0; display: grid; gap: .1rem; max-height: min(22rem, 60vh); overflow: auto; margin: 0; padding: .35rem; list-style: none; border: 1px solid var(--set-border); border-radius: var(--set-radius); background: var(--set-field); box-shadow: 0 18px 40px rgba(0,0,0,.35); }
[data-search-results] button { display: grid; grid-template-columns: 1fr auto; gap: .1rem .75rem; align-items: center; width: 100%; min-height: 2.75rem; padding: .45rem .7rem; border: 0; border-radius: .55rem; background: transparent; text-align: left; font-weight: 550; }
[data-search-results] button:is(:hover, :focus-visible, [data-active]) { background: color-mix(in srgb, var(--set-accent) 16%, transparent); }
[data-search-results] button span:last-child { font-size: .78rem; font-weight: 600; color: var(--set-muted); }
[data-search-results] button small { grid-column: 1 / -1; font-size: .78rem; }
[data-search-empty] { padding: .6rem .7rem; font-size: .88rem; color: var(--set-muted); }
[data-status] { flex: 0 1 auto; min-height: 1.4rem; font-size: .88rem; font-weight: 550; }
[data-status][data-kind="saved"] { color: var(--set-success-ink); }
:is([data-status][data-kind="dirty"], [data-status][data-kind="saving"]) { color: var(--set-warning-ink); }
[data-status][data-kind="error"] { color: var(--set-danger-ink); }
[data-topbar] > [data-open-preview] { margin-left: auto; }

/* Layout: rail + panes on wide containers, tab strip on narrow ones */
[data-layout] { display: grid; grid-template-columns: minmax(0, 1fr); gap: .9rem; align-items: start; }
[data-nav] { min-width: 0; }
[data-nav] { position: sticky; top: 0; z-index: 8; margin: 0 -1rem; padding: .35rem 1rem; background: var(--set-field); border-bottom: 1px solid var(--set-border); }
[data-section-selector] { display: grid; gap: .25rem; }
[data-tablist] { display: none; gap: .25rem; overflow-x: auto; scrollbar-width: thin; overscroll-behavior-x: contain; }
[data-tab] { position: relative; flex: none; display: inline-flex; align-items: center; gap: .45rem; min-height: var(--set-control); padding: .4rem .8rem; border: 1px solid transparent; border-radius: .6rem; background: transparent; color: var(--set-muted); font-weight: 600; text-align: left; white-space: nowrap; }
[data-tab] svg { flex: none; width: 1.1rem; height: 1.1rem; }
[data-tab]:focus-visible { outline: 2px solid var(--set-accent); outline-offset: -2px; }
[data-tab]:hover { color: var(--set-text); background: var(--set-hover); border-color: transparent; }
[data-tab][aria-selected="true"] { color: var(--set-text); background: color-mix(in srgb, var(--set-accent) 18%, transparent); }
[data-tab][aria-selected="true"] svg { color: var(--set-accent); }
[data-tab-text] { display: grid; min-width: 0; }
[data-tab-summary] { display: none; }
[data-tab-badge] { min-width: 1.35rem; height: 1.35rem; padding: 0 .35rem; border-radius: 999px; background: var(--set-warning); color: #1b1405; font-size: .72rem; font-weight: 750; line-height: 1.35rem; text-align: center; }
[data-tab-dot] { width: .5rem; height: .5rem; border-radius: 50%; background: var(--set-muted); }
[data-tab-dot][data-level="ready"] { background: var(--set-success); }
[data-tab-dot][data-level="attention"] { background: var(--set-warning); }
[data-tab-dot][data-level="blocked"] { background: var(--set-danger); }

@container (min-width: 700px) {
  [data-layout] { grid-template-columns: 12.5rem minmax(0, 1fr); gap: 1.25rem; }
  [data-nav] { top: .75rem; margin: 0; padding: 0; background: transparent; border: 0; }
  [data-section-selector] { display: none; }
  [data-tablist] { display: flex; flex-direction: column; overflow: visible; }
  [data-tab] { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; width: 100%; min-height: 3.3rem; padding: .5rem .7rem; white-space: normal; }
  [data-tab][aria-selected="true"]::before { content: ""; position: absolute; left: -.2rem; top: .7rem; bottom: .7rem; width: 3px; border-radius: 3px; background: var(--set-accent); }
  [data-tab-summary] { display: block; overflow: hidden; font-size: .76rem; font-weight: 500; color: var(--set-muted); white-space: nowrap; text-overflow: ellipsis; }
}

/* Panes, groups and fields */
[data-picture-group]>summary::before { content: "▸"; margin-right: .5rem; }
[data-picture-group][open]>summary::before { content: "▾"; }
[data-panes] { display: grid; gap: .9rem; min-width: 0; }
[data-pane] { display: grid; gap: .9rem; min-width: 0; padding-bottom: 1rem; }
[data-pane]:focus-visible { outline-offset: 6px; border-radius: .4rem; }
[data-pane-head] { display: grid; gap: .2rem; padding: .1rem .1rem .15rem; }
[data-pane-head] p { color: var(--set-muted); font-size: .9rem; }
[data-group] { display: grid; gap: .85rem; padding: 1rem 1.05rem 1.1rem; border: 1px solid var(--set-border); border-radius: var(--set-radius); background: var(--set-surface); scroll-margin: 4.5rem 0 6rem; }
[data-group-head] { display: flex; flex-wrap: wrap; align-items: baseline; gap: .3rem .65rem; }
[data-group-head] h3 { flex: 1 1 auto; }
[data-group-head] > small { flex-basis: 100%; }
[data-apply-chip] { display: inline-flex; align-items: center; gap: .3rem; padding: .05rem .55rem; border: 1px solid color-mix(in srgb, var(--set-warning) 55%, transparent); border-radius: 999px; color: var(--set-warning-ink); font-size: .72rem; font-weight: 650; letter-spacing: .02em; white-space: nowrap; }
[data-autosave-chip] { display: inline-flex; align-items: center; gap: .25rem; padding: .05rem .5rem; border: 1px solid color-mix(in srgb, var(--set-border) 80%, transparent); border-radius: 999px; color: var(--set-muted); font-size: .72rem; font-weight: 550; letter-spacing: .02em; white-space: nowrap; }
[data-field] { display: grid; gap: .35rem; min-width: 0; }
[data-template-fields] { display: grid; gap: .9rem; padding: .75rem 0; }
[data-template-choices] { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: .2rem .75rem; }
[data-template-editor] summary { min-height: 44px; cursor: pointer; font-weight: 650; display: flex; align-items: center; }
[data-template-editor] { display: grid; gap: .9rem; padding: .75rem 0; }
[data-picture-group] > summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; font-weight: 650; }
[data-picture-group][data-picture-section] { border-top:1px solid var(--set-border); padding-top:.3rem; }
[data-picture-section] > summary { display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.2rem .7rem;padding:.6rem 0;list-style:none;line-height:1.35; }
[data-picture-section] > summary::-webkit-details-marker { display:none; }
[data-picture-group][data-picture-section] > summary::before { content:none;display:none; }
[data-picture-section] > summary small { grid-column:1;font-size:.78rem;font-weight:400; }
[data-picture-section] > summary::after { content:"";grid-column:2;grid-row:1 / 3;width:.45rem;height:.45rem;margin-right:.3rem;border-right:1.5px solid var(--set-muted);border-bottom:1.5px solid var(--set-muted);transform:rotate(45deg); }
[data-picture-section][open] > summary::after { transform:rotate(225deg); }
[data-field] > span:first-child, legend { font-weight: 600; font-size: .93rem; }
[data-field] > span:first-child small { display: inline; }
fieldset { margin: 0; padding: 0; border: 0; min-width: 0; display: grid; gap: .45rem; }
legend { padding: 0; margin-bottom: .45rem; }
label[data-check] { display: grid; grid-template-columns: auto 1fr; align-items: start; gap: .7rem; min-height: var(--set-control); padding: .5rem .2rem; font-weight: 550; cursor: pointer; }
label[data-check] input { margin-top: .17rem; }
label[data-check] small { margin-top: .1rem; }
[data-row] { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .9rem; align-items: start; }
[data-actions] { display: flex; flex-wrap: wrap; gap: .55rem; align-items: center; }
[data-actions] > small { flex: 1 1 12rem; }
:is([data-field], label[data-check], fieldset)[data-dirty] { position: relative; }
:is([data-field], label[data-check], fieldset)[data-dirty]::before { content: ""; position: absolute; left: -.6rem; top: .2rem; bottom: .2rem; width: 3px; border-radius: 3px; background: var(--set-warning); }
[data-flash] { animation: set-flash 1.6s ease-out; }
@keyframes set-flash { 0%, 35% { box-shadow: 0 0 0 3px color-mix(in srgb, var(--set-accent) 70%, transparent); } 100% { box-shadow: 0 0 0 3px transparent; } }

/* Segmented choices */
[data-segments] { display: flex; flex-wrap: wrap; gap: .35rem; }
[data-segments] label { position: relative; display: inline-flex; align-items: center; min-height: var(--set-control); padding: .4rem 1rem; border: 1px solid var(--set-border); border-radius: 999px; cursor: pointer; background: var(--set-field); font-weight: 550; transition: background-color .15s, border-color .15s; }
[data-segments] label:hover { border-color: color-mix(in srgb, var(--set-accent) 45%, var(--set-border)); }
[data-segments] label:has(input:checked) { border-color: var(--set-accent); background: color-mix(in srgb, var(--set-accent) 22%, var(--set-field)); font-weight: 650; }
[data-segments] input { position: absolute; opacity: 0; inset: 0; width: 100%; height: 100%; margin: 0; cursor: pointer; }
:is([data-segments], [data-tiles]) label:has(input:focus-visible) { outline: 2px solid var(--set-accent); outline-offset: 2px; }

/* Option lists */
[data-options] { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr)); gap: .45rem; }
[data-options] label { display: grid; grid-template-columns: auto 1fr; gap: .7rem; align-items: start; min-height: var(--set-control); padding: .65rem .8rem; border: 1px solid var(--set-border); border-radius: .65rem; cursor: pointer; background: var(--set-field); transition: background-color .15s, border-color .15s; }
[data-options] label:hover { border-color: color-mix(in srgb, var(--set-accent) 45%, var(--set-border)); }
[data-options] label:has(input:checked) { border-color: var(--set-accent); background: color-mix(in srgb, var(--set-accent) 13%, var(--set-field)); }
[data-options] label:has(input:focus-visible) { outline: 2px solid var(--set-accent); outline-offset: 2px; }
[data-options] label input { margin-top: .15rem; }
[data-options] label b { display: block; font-weight: 620; }

/* Theme tiles */
[data-tiles] { display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: .55rem; }
[data-tiles] label { position: relative; display: grid; gap: .4rem; padding: .45rem; border: 1px solid var(--set-border); border-radius: min(var(--set-radius, .75rem), 1rem); cursor: pointer; background: var(--set-field); transition: border-color .15s, box-shadow .15s, transform .15s; }
[data-tiles] label:hover { border-color: color-mix(in srgb, var(--set-accent) 55%, var(--set-border)); transform: translateY(-1px); }
[data-tiles] label:has(input:checked) { border-color: var(--set-accent); box-shadow: 0 0 0 1px var(--set-accent), 0 6px 16px var(--set-glow, transparent); }
[data-tiles] label:has(input:checked) > span:last-child::after { content: " ✓"; color: var(--set-accent); }
[data-tiles] input { position: absolute; opacity: 0; inset: 0; width: 100%; height: 100%; margin: 0; cursor: pointer; }
[data-tiles] > label > span:last-child { font-size: .84rem; font-weight: 600; text-align: center; font-family: var(--set-display-font, inherit); }
[data-swatch] { display: grid; align-content: end; height: 3.85rem; padding: .35rem .45rem; border-radius: calc(var(--swatch-radius, .5rem) * .75); background: var(--swatch-surface, linear-gradient(160deg, #2a2140, #0a0b10 70%)); border: 1px solid color-mix(in srgb, var(--swatch-accent, #ffffff) 22%, transparent); overflow: hidden; }
[data-swatch] i { display: block; height: 1.85rem; padding: .22rem .42rem; border-radius: calc(var(--swatch-radius, .35rem) * .6); border: 1px solid var(--swatch-border); background: var(--swatch-bg); color: var(--swatch-text); font: 600 .62rem/1.2 var(--swatch-font); font-style: normal; white-space: nowrap; overflow: hidden; }
[data-swatch] i::before { content: "Mira"; display: block; color: var(--swatch-accent); font-size: .55rem; letter-spacing: .04em; }

/* Setup guide */
[data-setup] { display: grid; gap: 1rem; padding: 1.1rem 1.15rem 1.15rem; border: 1px solid color-mix(in srgb, var(--set-accent) 55%, var(--set-border)); border-radius: calc(var(--set-radius) + .1rem); background: linear-gradient(180deg, color-mix(in srgb, var(--set-accent) 10%, transparent), transparent 9rem), var(--set-surface); }
[data-setup] header { display: grid; gap: .2rem; }
[data-setup] ol { display: grid; gap: 1.1rem; margin: 0; padding: 0; list-style: none; counter-reset: step; }
[data-setup] li { position: relative; display: grid; grid-template-columns: 2rem minmax(0, 1fr); gap: .8rem; }
[data-setup] li::before { counter-increment: step; content: counter(step); display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 50%; background: color-mix(in srgb, var(--set-accent) 22%, var(--set-field)); color: var(--set-text); font-weight: 700; font-size: .9rem; }
[data-setup] li:not(:last-child)::after { content: ""; position: absolute; left: calc(1rem - 1px); top: 2.4rem; bottom: -.75rem; width: 2px; background: var(--set-border); }
[data-setup] li > div { display: grid; gap: .55rem; min-width: 0; }
[data-setup] footer { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; padding-top: .2rem; }
[data-setup] footer small { flex: 1 1 14rem; }

/* Readiness rows */
[data-readiness] { display: grid; grid-template-columns: auto 1fr; gap: .6rem; align-items: start; padding: .55rem .75rem; border-radius: .6rem; background: var(--set-hover); }
[data-readiness]::before { content: ""; width: .6rem; height: .6rem; margin-top: .45rem; border-radius: 50%; background: var(--set-muted); }
[data-readiness][data-level="ready"]::before { background: var(--set-success); }
[data-readiness][data-level="attention"]::before { background: var(--set-warning); }
[data-readiness][data-level="blocked"]::before { background: var(--set-danger); }
[data-readiness] b { font-weight: 600; }
[data-readiness] [data-actions] { margin-top: .3rem; }

/* Live sample */
[data-sample] { display: grid; gap: .35rem; }
[data-sample-stage] { position: relative; height: 8.25rem; border-radius: min(var(--set-radius, .7rem), 1rem); overflow: hidden; background: radial-gradient(circle at 50% 35%, rgba(73,58,91,.55), transparent 48%), #08090d; font-family: var(--sample-font); color: var(--sample-text); border: 1px solid var(--set-border); }
[data-sample-picture] { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: var(--sample-fit, cover); }
[data-sample-dialogue] { position: absolute; left: .55rem; right: .55rem; bottom: .55rem; min-height: 3.9rem; padding: .45rem .8rem .55rem; border: 1px solid var(--sample-border); border-radius: min(var(--set-radius, .55rem), .85rem); background: var(--sample-bg); font-size: calc(.86rem * var(--sample-scale, 1)); line-height: 1.4; transition: all .18s ease; }
[data-sample-stage][data-dialogue-style="cinema-bar"] [data-sample-dialogue] { left: 0; right: 0; bottom: 0; border-radius: 0; border-left: 0; border-right: 0; border-bottom: 0; background: linear-gradient(to top, color-mix(in srgb, var(--set-field, #070a10) 94%, black) 0%, color-mix(in srgb, var(--set-field, #070a10) 72%, transparent) 75%, transparent 100%); }
[data-sample-stage][data-dialogue-style="editorial-page"] [data-sample-dialogue] { border-radius: .25rem; box-shadow: inset 3px 0 0 var(--sample-accent); outline: 1px solid color-mix(in srgb, var(--sample-accent) 25%, transparent); outline-offset: -4px; }
[data-sample-stage][data-dialogue-style="terminal-hud"] [data-sample-dialogue] { border-radius: 2px; background-image: repeating-linear-gradient(0deg, color-mix(in srgb, var(--sample-accent) 5%, transparent) 0 1px, transparent 1px 4px); box-shadow: inset 3px 0 0 var(--sample-accent); }
[data-sample-stage][data-dialogue-style="glass-card"] [data-sample-dialogue] { border-radius: .95rem; backdrop-filter: blur(12px); box-shadow: inset 0 1px 0 rgba(255,255,255,.25); }
[data-sample-speaker] { display: block; color: var(--sample-accent); font-weight: 700; font-size: .8em; letter-spacing: .02em; }
[data-sample-text] { margin: 0; min-height: 2.6em; }
[data-sample-caret] { display: inline-block; width: .5em; height: 1em; margin-left: .15em; vertical-align: -.15em; background: var(--sample-accent); opacity: 0; }
[data-sample-stage][data-typing] [data-sample-caret] { opacity: 1; }
[data-sample-next] { position: absolute; right: .8rem; bottom: .35rem; font-size: .7rem; color: var(--sample-muted); }
[data-sample-label] { display: flex; flex-wrap: wrap; gap: .3rem .8rem; align-items: center; font-size: .8rem; }
[data-sample-label] > .muted { flex: 1 1 12rem; }
[data-sample-label] button { min-height: 2rem; padding: .15rem .8rem; font-size: .8rem; }
[data-sample][data-effects="off"] [data-sample-picture] { filter: saturate(.85); }
[data-sample][data-effects="gentle"] [data-sample-picture] { filter: saturate(.95); }

/* Text effects reference */
[data-text-fx-list] { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15.5rem), 1fr)); gap: .5rem; margin: 0; padding: 0; list-style: none; }
[data-text-fx-item] { display: grid; gap: .4rem; align-content: start; padding: .65rem .7rem .7rem; border: 1px solid var(--set-border); border-radius: .65rem; background: var(--set-field); }
[data-text-fx-item] header { display: flex; align-items: baseline; gap: .5rem; }
[data-text-fx-item] header b { font-weight: 650; }
[data-text-fx-item] header small { margin-left: auto; font-size: .72rem; }
[data-text-fx-preview] { display: grid; align-items: center; min-height: 2.6rem; padding: .4rem .7rem; border: 1px solid var(--vn-dialogue-border, var(--set-border)); border-radius: .5rem; background: var(--vn-dialogue-bg, #10111a); color: var(--vn-text, #fff); font-family: var(--vn-font-family, inherit); font-size: 1rem; overflow: hidden; }
[data-text-fx-code] { display: flex; align-items: center; gap: .4rem; }
[data-text-fx-code] code { flex: 1; min-width: 0; padding: .2rem .45rem; border-radius: .4rem; background: var(--set-hover); overflow-wrap: anywhere; }
[data-text-fx-code] button { min-height: 2.25rem; padding: .2rem .75rem; font-size: .8rem; }
[data-copy-fallback] { display: grid; gap: .35rem; }
[data-copy-fallback] textarea { min-height: 5.5rem; }

/* Advanced jump list */
[data-jump] { display: flex; flex-wrap: wrap; gap: .35rem; }
[data-jump] button { min-height: 2.25rem; padding: .2rem .8rem; font-size: .82rem; font-weight: 550; background: transparent; }

/* Unapplied changes bar */
[data-draft-bar] { position: sticky; bottom: .75rem; z-index: 10; display: flex; flex-wrap: wrap; align-items: center; gap: .55rem .75rem; padding: .6rem .7rem .6rem 1rem; border: 1px solid color-mix(in srgb, var(--set-warning) 50%, var(--set-border)); border-radius: var(--set-radius); background: color-mix(in srgb, var(--set-warning) 9%, var(--set-field)); box-shadow: 0 12px 32px rgba(0,0,0,.35); }
[data-draft-bar] > div:first-child { flex: 1 1 13rem; display: grid; }
[data-draft-count] { font-weight: 650; }
[data-draft-bar] small { font-size: .8rem; }
[data-draft-bar] [data-actions] { flex: none; }

[data-preset-row] { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) auto auto; gap: .5rem; align-items: center; }
[data-preset-row] button { white-space: nowrap; }
[data-style-category-tabs] { display: flex; flex-wrap: wrap; gap: .38rem; margin-bottom: .45rem; }
[data-style-category-tab] { min-height: 2rem; padding: .24rem .68rem; border: 1px solid var(--set-border); border-radius: 999px; background: transparent; color: var(--set-muted); font: 600 .78rem/1.2 inherit; cursor: pointer; transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease; }
[data-style-category-tab]:hover { border-color: color-mix(in srgb, var(--set-accent) 60%, transparent); color: var(--set-text); }
[data-style-category-tab][aria-selected="true"] { border-color: var(--set-accent); background: color-mix(in srgb, var(--set-accent) 18%, transparent); color: var(--set-accent); }
[data-home-shortcuts] { display: flex; flex-wrap: wrap; gap: .42rem; margin: .85rem 0 .25rem; }
[data-home-shortcuts] button { min-height: 2.2rem; padding: .34rem .78rem; border: 1px solid var(--set-border); border-radius: 999px; background: color-mix(in srgb, var(--set-accent) 9%, var(--set-field)); color: var(--set-text); font: 600 .8rem/1.2 inherit; cursor: pointer; }
[data-home-shortcuts] button:hover { border-color: var(--set-accent); background: color-mix(in srgb, var(--set-accent) 18%, var(--set-field)); }
[data-typography-preview-grid] { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(11.5rem, 100%), 1fr)); gap: .45rem; margin-top: .5rem; max-height: 14rem; overflow-y: auto; padding-right: .2rem; }
[data-typography-card] { display: grid; gap: .2rem; text-align: left; padding: .5rem .68rem; min-height: 3.4rem; border: 1px solid var(--set-border); border-radius: .6rem; background: var(--set-field); color: var(--set-text); cursor: pointer; transition: border-color 140ms ease, background-color 140ms ease; }
[data-typography-card]:hover { border-color: color-mix(in srgb, var(--set-accent) 65%, transparent); }
[data-typography-card][aria-pressed="true"] { border-color: var(--set-accent); background: color-mix(in srgb, var(--set-accent) 16%, var(--set-field)); box-shadow: inset 2px 0 0 var(--set-accent); }
[data-typography-card] strong { font-size: .88rem; line-height: 1.25; color: var(--set-text); }
[data-typography-card] span { font-size: .78rem; line-height: 1.3; color: var(--set-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
[data-audio-audition] { display: grid; gap: .55rem; margin-top: .4rem; padding-top: .55rem; border-top: 1px solid color-mix(in srgb, var(--set-border) 65%, transparent); }
[data-audio-audition-row] { display: flex; flex-wrap: wrap; gap: .38rem; }
[data-audio-audition-row] button { min-height: 2.15rem; padding: .28rem .68rem; border: 1px solid var(--set-border); border-radius: 999px; background: var(--set-field); color: var(--set-text); font: 600 .78rem/1.2 inherit; cursor: pointer; }
[data-audio-audition-row] button[aria-pressed="true"] { border-color: var(--set-accent); background: color-mix(in srgb, var(--set-accent) 20%, var(--set-field)); color: var(--set-accent); }
[data-sound-empty] { display: grid; gap: .6rem; padding: 1.1rem 1rem; border: 1px dashed var(--set-border); border-radius: .75rem; text-align: center; justify-items: center; }
[data-sound-empty] svg { width: 1.8rem; height: 1.8rem; color: var(--set-accent); }
[data-sound-empty] p, [data-sound-counts] { font-weight: 600; }
[data-audio-status] { font-style: italic; }
[data-novelai-controls] a { color: var(--set-accent); text-decoration: underline; text-underline-offset: 2px; }
[data-voice-empty] { padding: 1rem; border: 1px dashed var(--set-border); border-radius: .75rem; }
[data-reset][data-confirming] { border-color: var(--set-danger); color: var(--set-danger-ink); background: transparent; }
input, select, textarea, button { scroll-margin: 4.5rem 0 8.5rem; }

@media (pointer: coarse) {
  :is([data-jump], [data-text-fx-code], [data-sample-label], [data-home-shortcuts], [data-audio-audition-row]) button,
  [data-style-category-tab],
  .settings-sub-btn { min-height: 2.75rem; min-width: 2.75rem; }
}
@container (max-width: 520px) {
  [data-row] { grid-template-columns: 1fr; }
  [data-preset-row] { grid-template-columns: 1fr 1fr; }
  [data-preset-row] > :is(select, input) { grid-column: 1 / -1; }
  [data-group] { padding: .85rem .8rem .95rem; }
  [data-topbar] > [data-open-preview] { margin-left: 0; }
  [data-sample-stage] { height: 7.5rem; }
}
@media (max-width: 520px) {
  [data-shell] { padding: .65rem .65rem 0; }
  [data-nav] { margin: 0 -.65rem; padding: .35rem .65rem; }
}
@media (prefers-reduced-motion: reduce) {
  [data-flash] { animation: none; box-shadow: 0 0 0 3px color-mix(in srgb, var(--set-accent) 70%, transparent); }
}

[data-generated-only] { display: grid; gap: .9rem; }
`;

type StatusKind = "idle" | "saved" | "saving" | "dirty" | "error";

function segments(name: string, steps: ReadonlyArray<{ label: string; value: number | string }>, withCustom: boolean): string {
  const items = steps.map((step) => `<label><input type="radio" name="${name}" value="${step.value}" />${esc(step.label)}</label>`);
  if (withCustom) items.push(`<label><input type="radio" name="${name}" value="custom" />Custom</label>`);
  return `<div data-segments>${items.join("")}</div>`;
}

function imageSourceOptions(name: string): string {
  return `<div data-options data-source-options>${IMAGE_SOURCE_OPTIONS.map((option) =>
    `<label><input type="radio" name="${name}" value="${option.value}" /><span><b>${esc(option.label)}</b><small>${esc(option.help)}</small></span></label>`).join("")}</div>`;
}

function themeTiles(name = "themePreset"): string {
  return `<div data-tiles role="radiogroup" aria-label="Theme">${THEME_PRESET_OPTIONS.map(({ value, label }) => {
    const tokens = themePreviewTokens(value);
    const palette = THEME_PALETTE_SPECS[value];
    const style = `--swatch-surface:${palette.surfaceGradient};--swatch-radius:${palette.radius};--swatch-accent:${tokens.accent};--swatch-text:${tokens.text};--swatch-bg:${tokens.dialogueBg};--swatch-border:${tokens.dialogueBorder};--swatch-font:${tokens.fontFamily}`;
    return `<label><input type="radio" name="${name}" value="${value}" /><span data-swatch style="${esc(style)}"><i>The wind picks up…</i></span><span>${esc(label.replace(/ \(.*\)$/, ""))}</span></label>`;
  }).join("")}</div>`;
}


const ICONS: Record<SettingsSectionId, string> = {
  characters: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5"/>',
  reading: '<path d="M4 5.5C6.5 4.5 9.5 4.6 12 6.3c2.5-1.7 5.5-1.8 8-.8v13c-2.5-1-5.5-.9-8 .8-2.5-1.7-5.5-1.8-8-.8z"/><path d="M12 6.3v13"/>',
  look: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.9 1.4-1.9-.5-1.2.3-2.4 1.6-2.4h1.6a3.9 3.9 0 0 0 3.9-3.9C20.5 7.3 16.7 3.5 12 3.5z"/><circle cx="7.6" cy="11.2" r="1.1"/><circle cx="10.6" cy="7.5" r="1.1"/><circle cx="15" cy="8" r="1.1"/>',
  pictures: '<rect x="3.5" y="5" width="17" height="14" rx="2.2"/><circle cx="9" cy="10" r="1.7"/><path d="m4 17 5-4.5 3.5 3 3-2.5L20 17"/>',
  sound: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.8" cy="17.5" r="2.3"/><circle cx="16.8" cy="15.5" r="2.3"/>',
  voice: '<rect x="9" y="3.5" width="6" height="10.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V20.5"/>',
  connections: '<path d="M9.5 14.5 14.5 9.5"/><path d="M11 6.5l1.4-1.4a4 4 0 0 1 5.6 5.6L16.6 12M13 17.5l-1.4 1.4a4 4 0 0 1-5.6-5.6L7.4 12"/>',
  advanced: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/><path d="M4 12h5M13 12h7"/><circle cx="11" cy="12" r="2"/>',
};

function icon(paths: string): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

/** Marks a searchable setting: the label shown in results plus extra words that also find it. */
function find(label: string, keywords = ""): string {
  return `data-find-label="${esc(label)}" data-find="${esc(keywords)}"`;
}

/** Long explanations sit behind a small disclosure so the default view stays scannable. */
function more(html: string): string {
  return `<details data-more><summary>More</summary><div>${html}</div></details>`;
}

function group(title: string, body: string, options: { id?: string; apply?: boolean; help?: string; find?: string } = {}): string {
  const chip = options.apply ? `<span data-apply-chip>Save changes</span>` : options.find !== "" ? `<span data-autosave-chip>Auto-saves</span>` : "";
  const help = options.help ? `<small>${options.help}</small>` : "";
  return `<section data-group${options.id ? ` data-group-id="${options.id}"` : ""}${options.apply ? " data-apply-group" : ""} ${options.find ?? find(title)}><header data-group-head><h3>${esc(title)}</h3>${chip}${help}</header>${body}</section>`;
}

function optionList(name: string, options: ReadonlyArray<{ value: string; label: string; help: string }>): string {
  return `<div data-options>${options.map((option) =>
    `<label><input type="radio" name="${name}" value="${option.value}" /><span><b>${esc(option.label)}</b><small>${esc(option.help)}</small></span></label>`).join("")}</div>`;
}

function readinessRow(kind: ConnectionCatalogKind): string {
  return `<div data-readiness="${kind}" data-level="loading"><div><b data-readiness-title></b><small data-readiness-action></small><div data-actions hidden><button type="button" data-refresh-connections>Refresh</button></div></div></div>`;
}

function paneHead(id: SettingsSectionId): string {
  const section = SETTINGS_SECTIONS.find((candidate) => candidate.id === id) ?? {label: "Speech", blurb: "Read paragraphs aloud with your Lumiverse TTS profiles."};
  return `<header data-pane-head><h2 tabindex="-1" id="pane-${id}-title">${esc(section.label)}</h2><p>${esc(section.blurb)}</p></header>`;
}

function pane(id: SettingsSectionId, body: string, extra = ""): string {
  return `<section role="tabpanel" id="pane-${id}" data-pane="${id}" aria-labelledby="pane-${id}-title" tabindex="-1" hidden${extra}>${paneHead(id)}${body}</section>`;
}

const VOICE_SEARCH_ENTRIES = [
  { field: "enable", label: "Read paragraphs aloud", keywords: "speech tts voice enable speak" },
  { field: "load-profiles", label: "TTS profiles", keywords: "speech load profiles voice connection" },
  { field: "narrator-profile", label: "Narrator voice", keywords: "speech tts narration" },
  { field: "character-default-profile", label: "Character voices", keywords: "speech tts per character override default voice" },
  { field: "delivery-mode", label: "Delivery style", keywords: "speech gemini audio tags whisper emotion cues" },
  { field: "delivery-tag", label: "Manual delivery tag", keywords: "speech manual tag sigh pause cue" },
  { field: "scene-aware-delivery", label: "Scene-aware delivery", keywords: "speech sidecar voice direction cues" },
  { field: "autoplay", label: "Auto-play each new paragraph", keywords: "speech tts autoplay auto-play" },
  { field: "volume", label: "Speech volume", keywords: "speech tts loudness" },
] as const;

const READER_PRESENTATION_PRESETS = [
  { name: "Cinematic", camera: true, intensity: "full", lighting: true, banners: true },
  { name: "Reading", camera: true, intensity: "gentle", lighting: false, banners: false },
  { name: "Quiet", camera: false, intensity: "gentle", lighting: false, banners: false },
] as const;

type ReaderPresentationPatch = Pick<ReaderPreferences,
  "virtualCameraEnabled" | "cameraMotionIntensity" | "atmosphericLighting" | "confidantCutInsEnabled">;

function readerPresentationPatch(preset: (typeof READER_PRESENTATION_PRESETS)[number]): ReaderPresentationPatch {
  return {
    virtualCameraEnabled: preset.camera,
    cameraMotionIntensity: preset.intensity,
    atmosphericLighting: preset.lighting,
    confidantCutInsEnabled: preset.banners,
  };
}

export class VisualNovelSettingsPanel {
  private readonly host: HTMLElement;
  private readonly root: ShadowRoot;
  private readonly form: HTMLFormElement;
  private readonly status: HTMLElement;
  private readonly options: SettingsPanelOptions;
  private readonly storage: SetupFlagStorage | null;
  private config: VisualNovelConfig = DEFAULT_CONFIG;
  private presentationUndo?: { previous: ReaderPresentationPatch; applied: ReaderPresentationPatch };
  private drafts = new Set<AdvancedKey>();
  private promptPresets: VisualNovelPromptPreset[] = [];
  private systemPromptProfiles: NonNullable<VisualNovelConfig["systemPromptProfiles"]> = {};
  private statusTimer: ReturnType<typeof setTimeout> | null = null;
  private resetTimer: ReturnType<typeof setTimeout> | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private sampleTimer: ReturnType<typeof setTimeout> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private sampleLine = 0;
  private section: SettingsSectionId = "reading";
  private page:SettingsPageId="home";
  private voiceReturn=false;
  private enteredFromExternalTool=false;
  private voiceFieldRevealer: ((fieldKey: string, options?: { flash?: boolean; focus?: boolean }) => boolean) | null = null;
  private pageScroll=new Map<SettingsPageId,number>();
  private navigationSequence=0;
  private deferredNavigation:(()=>void)|null=null;
  private afterSaveNavigation:(()=>void)|null=null;
  private voiceMounted = false;
  private resizeObserver: ResizeObserver | null = null;
  private audioLibrary: { bgmCount: number; sfxCount: number } | null = null;
  private readonly connectionStates: Record<ConnectionCatalogKind, ConnectionCatalogState> = {
    planner: { status: "idle", options: [] },
    image: { status: "idle", options: [] },
  };

  private contextSourcesPanel!: ContextSourcesPanel;
  private trackerMappingsPanel!: TrackerMappingsPanel;
  private castArtPanel!: CastArtPanel;
  private locationArtPanel!: LocationArtPanel;
  private tooltipSettingsPanel!: TooltipSettingsPanel;
  private presentationRules!: PresentationRulesPanel;
  private templateEditor!: ImageTemplateEditor;
  private styleCategoryFilter: "all" | "anime" | "painterly" | "photo" | "cinema" = "all";
  private readonly audioAuditionSynth = new AmbientSynth();
  private activeAuditionAmbient: string | null = null;

  constructor(options: SettingsPanelOptions) {
    this.options = options;
    this.storage = options.setupStorage === undefined ? safeStorage() : options.setupStorage;
    this.host = document.createElement("div");
    this.host.setAttribute("data-vn-settings", "");
    this.root = this.host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = PANEL_CSS + WORKSPACE_CSS + READER_SETTINGS_CSS + APERTURE_SETTINGS_CSS;
    const body = document.createElement("div");
    body.innerHTML = this.template();
    this.root.append(style, ...Array.from(body.childNodes));
    const tryFilterBtn = this.root.querySelector<HTMLButtonElement>("[data-try-text-filter]");
    if (tryFilterBtn) {
      tryFilterBtn.addEventListener("click", () => {
        const previewEl = this.root.querySelector<HTMLElement>("[data-text-filter-preview]");
        if (previewEl) {
          previewEl.hidden = false;
          previewEl.textContent = "Previewing on the latest reply…";
        }
        this.options.onPreviewTextFilter?.({
          ignoredTags: this.control<HTMLInputElement>("ignoredTags").value,
          displayRegexRules: this.control<HTMLTextAreaElement>("displayRegexRules").value,
        });
      });
    }
    const suggestFilterBtn = this.root.querySelector<HTMLButtonElement>("[data-suggest-text-filter]");
    if (suggestFilterBtn) {
      suggestFilterBtn.addEventListener("click", () => {
        suggestFilterBtn.disabled = true;
        const previewEl = this.root.querySelector<HTMLElement>("[data-text-filter-preview]");
        if (previewEl) {
          previewEl.hidden = false;
          previewEl.textContent = "Analyzing latest reply for tags & formatting rules…";
        }
        this.options.onSuggestTextFilter?.();
      });
    }
    options.mount.append(this.host);
    this.form = this.root.querySelector("form")!;
    this.status = this.root.querySelector("[data-status]")!;
    this.root.querySelector('[data-pane="look"] [data-sample-slot]')!.append(this.root.querySelector("[data-sample]")!);
    this.composePanels();
    this.tooltipSettingsPanel=new TooltipSettingsPanel(value=>this.save({tooltips:value}));
    const reading=this.root.querySelector('[data-pane="reading"]')!;
    reading.insertAdjacentHTML("beforeend",'<label data-check><input name="collectEntityReferences" type="checkbox"><span>Prepare story references<small>Collect visible NPC, place and object facts within the existing story-reader response.</small></span></label><label data-check><input name="strictDocumentSensing" type="checkbox"><span>Strict readable documents only<small>Only create document tooltips when a prop is explicitly read, quoted, or inspected (suppresses casual noun false positives).</small></span></label>');
    reading.append(this.tooltipSettingsPanel.host);
    this.wire();
    this.wireNavigation();
    this.wireSearch();
    this.renderSetupVisibility();
    this.openPage(this.rememberedSection(), { remember: false });
    this.syncFromConfig(DEFAULT_CONFIG);
  }

  /* ---------------------------------------------------------------------- */
  /* Markup                                                                  */
  /* ---------------------------------------------------------------------- */

  setImagePreviewMetadata(metadata?: ImagePromptMetadata): void { this.templateEditor.setPreviewMetadata(metadata); }
  setTurn(turn: Parameters<PresentationRulesPanel['setTurn']>[0]): void { this.presentationRules.setTurn(turn); }

  private composePanels(): void {
    const mount=(selector:string)=>this.root.querySelector<HTMLElement>(selector)!;
    this.castArtPanel=new CastArtPanel(()=>this.options.getChatId?.()??'',(chat,id,action)=>this.options.onCastArt?.(chat,id,action),(chat,id,offset)=>this.options.onCastGallery?.(chat,id,offset),name=>{this.voiceReturn=true;this.openPage('speech',{focus:true});this.options.onCastVoice?.(name);});
    mount('[data-cast-mount]').append(this.castArtPanel.host);
    this.locationArtPanel=new LocationArtPanel(()=>this.options.getChatId?.()??'',(chat,id,action)=>this.options.onLocationArt?.(chat,id,action));
    mount('[data-places-mount]').append(this.locationArtPanel.host);
    this.templateEditor=new ImageTemplateEditor(mount('[data-templates-mount]'),patch=>this.save(patch),()=>{});
    this.presentationRules=new PresentationRulesPanel(()=>this.options.getChatId?.()??'',request=>this.options.onPresentationRules?.(request),patch=>this.save(patch));
    mount('[data-rules-mount]').append(this.presentationRules.host);
    this.trackerMappingsPanel=new TrackerMappingsPanel(value=>this.save({simTrackerMappings:value}));
    mount('[data-tracker-mount]').append(this.trackerMappingsPanel.host);
    this.contextSourcesPanel=new ContextSourcesPanel(value=>this.save({contextSources:value}),(chat,id)=>this.options.onRefreshContextSources?.(chat,id),()=>this.options.getChatId?.()??'');
    mount('[data-sources-mount]').append(this.contextSourcesPanel.host);
  }
  private pageLink(id:string,title?:string):string {
    const page=settingsPage(id);
    return `<button type="button" data-page-link="${page.id}"><span><b>${esc(title??page.title)}</b><small>${esc(page.description)}</small></span><span aria-hidden="true">›</span></button>`;
  }

  private template(): string {
    const sharedStyle = group("Shared style", `
              <div data-field ${find("Prompt presets", "preset save delete positive negative")}>
                <span>Preset</span>
                <div data-style-category-tabs role="tablist" aria-label="Filter built-in styles by category">
                  ${STYLE_CATEGORY_TABS.map((tab, idx) => `<button type="button" role="tab" data-style-category-tab="${tab.id}" aria-selected="${idx === 0 ? "true" : "false"}">${esc(tab.label)}</button>`).join("")}
                </div>
                <div data-preset-row>
                  <input type="hidden" name="selectedSharedStyleId"><select name="promptPresetSelect" aria-label="Prompt preset"><option value="">Custom (no preset)</option></select>
                  <input name="promptPresetName" type="text" placeholder="Preset name" aria-label="Preset name" />
                  <button type="button" data-preset-save>Save preset</button>
                  <button type="button" data-preset-delete>Delete</button>
                </div>
                <small>Choose a built-in style or your own preset, then Apply to use the edited fields for future pictures. Save preset stores a personal copy immediately; it does not apply it. Held pictures keep their prepared prompts.</small>
              </div>
              <p data-style-description role="status"></p>
              <div data-row>
                <label data-field ${find("Positive prefix", "prompt prefix tags")}><span>Style / positive prefix</span><textarea name="promptPrefix" aria-label="Style / positive prefix" rows="2"></textarea><small>{{style}} inserts this wording. Keep the main medium here.</small></label>
                <label data-field ${find("Positive suffix", "prompt suffix tags")}><span>Finishing details / positive suffix</span><textarea name="promptSuffix" aria-label="Finishing details / positive suffix" rows="3"></textarea><small>{{suffix}} inserts exactly this text wherever the template places it. It comes from this field, not story context.</small></label>
              </div>
              <label data-field ${find("Negative prompt", "negative tags")}><span>Negative prompt</span><textarea name="negativePrompt" aria-label="Shared negative prompt" rows="2"></textarea><small>{{negative}} inserts these exclusions. Support depends on your model; FLUX.2 relies on positive descriptions instead.</small></label>
              <div data-novelai-prompt-controls hidden>
                <label data-check ${find("NovelAI quality tags", "novelai quality tags")}><input name="novelAiQualityTags" type="checkbox" /><span>Add NovelAI model-specific quality tags${more("Tags are included in the sent prompt. V4.5 Curated also adds rating:general and reduces feet emphasis. Turn off for full control.")}</span></label>
                <label data-check ${find("NovelAI default negative", "novelai negative default")}><input name="novelAiUseDefaultNegative" type="checkbox" /><span>Use NovelAI defaults for an unchanged negative prompt${more("Your edited negative prompt is always preserved. An empty field stays empty. Native emphasis and separate character prompts are selected automatically for supported models.")}</span></label>
              </div>
              <label data-check ${find("Series reference tag", "creation series original reference")}><input name="originalReference" type="checkbox" /><span>Include character creation / series reference tag</span></label>
              <label data-field ${find("Creation / series name", "series franchise original")}><span>Creation / series name</span><input name="originalCreationName" type="text" placeholder="e.g. doki doki literature club" />${more("When enabled, NovelAI uses: Character, series name. Other profiles use: Character \\(Creation\\). Appearance tags follow as usual.")}</label>
            `, { id: "prompts", apply: true });
    const storyContext = group("What the story reader sees", `
              <label data-field ${find("Recent messages", "context history messages story reader")}><span>Recent messages</span><input name="includeRecentMessages" type="number" min="0" max="30" step="1" /></label>
              <label data-check ${find("Character-card context", "character card context")}><input name="includeCharacterContext" type="checkbox" /><span>Include character-card context</span></label>
              <label data-check ${find("Persona context", "persona user context")}><input name="includePersonaContext" type="checkbox" /><span>Include active persona context</span></label>
              <label data-check ${find("Lorebook context", "lorebook world info context")}><input name="includeLorebookContext" type="checkbox" /><span>Include activated lorebook context</span></label>
            `, { id: "context", apply: true });
    const systemPrompts = group("AI System Prompts & Master Brains", `
              <p style="font-size:0.85rem;color:var(--set-muted);margin:0 0 0.6rem;">Inspect the deep, production-grade system prompts that serve as the operational brains for scene planning, lore extraction, Character DNA inference, and visual prompt engineering, or supply custom overrides and addenda.</p>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:0.8rem;background:rgba(0,0,0,0.15);padding:8px 12px;border-radius:8px;border:1px solid var(--set-border);flex-wrap:wrap;">
                <div style="flex:1;min-width:200px;">
                  <label data-field ${find("System prompt profile", "system prompt profile brain preset active")}><span>Active Master Brain Profile</span>
                    <select name="activeSystemPromptProfileId" aria-label="System prompt profile" style="width:100%;padding:4px 8px;border-radius:6px;background:var(--set-field);color:inherit;border:1px solid var(--set-border);">
                      <option value="master-director">Master Operational Brain (Default)</option>
                    </select>
                  </label>
                </div>
                <div style="display:flex;gap:6px;align-items:flex-end;">
                  <input type="text" name="systemPromptProfileName" placeholder="Profile name..." style="min-height:44px;padding:8px 10px;font-size:0.8rem;border-radius:6px;background:var(--set-field);color:inherit;border:1px solid var(--set-border);width:140px;box-sizing:border-box;" />
                  <button type="button" data-system-prompt-profile-save class="btn" style="min-height:44px;min-width:44px;padding:8px 12px;font-size:0.8rem;border-radius:6px;border:1px solid var(--set-border);background:var(--set-field);cursor:pointer;">💾 Save</button>
                  <button type="button" data-system-prompt-profile-delete class="btn" style="min-height:44px;min-width:44px;padding:8px 12px;font-size:0.8rem;border-radius:6px;border:1px solid var(--set-border);background:var(--set-field);cursor:pointer;color:#fca5a5;">🗑️</button>
                </div>
              </div>
              
              <div style="margin-bottom:0.8rem;background:rgba(0,0,0,0.15);padding:8px 12px;border-radius:8px;border:1px solid var(--set-border);">
                <label data-field ${find("AI token limit", "ai token limit max tokens budget output headroom director rewrite enrich synthesizer")}><span>AI feature token limit (max output tokens)</span>
                  <div style="display:flex;gap:10px;align-items:center;">
                    <input type="range" data-ai-token-budget-slider min="2000" max="32000" step="1000" value="12000" aria-label="AI feature token limit slider" style="flex:1;min-width:140px;" />
                    <input type="number" name="aiTokenBudget" min="1024" max="65536" step="256" inputmode="numeric" aria-label="AI feature token limit" style="width:96px;" />
                  </div>
                  <small>Ceiling for every Director and AI helper call (rewrite, enrich, synthesizer, framing, narrative director, DNA tools, documents). Models stop when finished, so a high value only adds headroom for reasoning models. Default 12,000; range 1,024–65,536.</small>
                </label>
              </div>

              <details style="border:1px solid var(--set-border);border-radius:6px;padding:0.6rem 0.8rem;background:var(--set-field);margin-bottom:0.5rem;">
                <summary style="cursor:pointer;font-weight:600;font-size:0.88rem;">🎬 Scene Planner & Narrative Director Brain</summary>
                <div style="margin-top:0.5rem;display:grid;gap:0.4rem;">
                  <small style="color:var(--set-muted);">Comprehensive operational prompt (~1,500 words) guiding visual cuts, camera framings (portrait, ensemble, action), dialogue safe area, stage effects hierarchy, and audio orchestration:</small>
                  <pre style="max-height:180px;overflow:auto;padding:8px;background:rgba(0,0,0,0.3);border-radius:4px;font-size:0.75rem;white-space:pre-wrap;user-select:all;">${esc(MASTER_SCENE_PLANNER_PROMPT)}</pre>
                  <label data-field ${find("Story reader instructions", "planner custom instructions prompt system override")}><span>Custom planner addendum / override</span><textarea name="customPlannerInstructions" placeholder="Add custom guidance or rule overrides for scene planning..."></textarea></label>
                </div>
              </details>

              <details style="border:1px solid var(--set-border);border-radius:6px;padding:0.6rem 0.8rem;background:var(--set-field);margin-bottom:0.5rem;">
                <summary style="cursor:pointer;font-weight:600;font-size:0.88rem;">📖 Story Reference & Lore Extraction Brain</summary>
                <div style="margin-top:0.5rem;display:grid;gap:0.4rem;">
                  <small style="color:var(--set-muted);">Live composed Sidecar prompt for your active Background Collection channels (references, documents, perspectives, threads, wardrobe, speech):</small>
                  <pre data-sidecar-prompt-preview style="max-height:180px;overflow:auto;padding:8px;background:rgba(0,0,0,0.3);border-radius:4px;font-size:0.75rem;white-space:pre-wrap;user-select:all;">${esc(MASTER_LORE_REFERENCE_PROMPT)}</pre>
                  <label data-field ${find("Reference extraction prompt", "story references extraction prompt override")}><span>Custom reference extraction instructions</span><textarea name="referencePromptOverride" placeholder="Override or customize reference extraction instructions..."></textarea></label>
                </div>
              </details>

              <details style="border:1px solid var(--set-border);border-radius:6px;padding:0.6rem 0.8rem;background:var(--set-field);margin-bottom:0.5rem;">
                <summary style="cursor:pointer;font-weight:600;font-size:0.88rem;">🧬 Character DNA & Anatomy Inferrer Brain</summary>
                <div style="margin-top:0.5rem;display:grid;gap:0.4rem;">
                  <small style="color:var(--set-muted);">Anatomical extraction engine separating biological invariants (hair, eyes, skin, build) from temporary scene attire and resolving multi-character dialogue:</small>
                  <pre style="max-height:180px;overflow:auto;padding:8px;background:rgba(0,0,0,0.3);border-radius:4px;font-size:0.75rem;white-space:pre-wrap;user-select:all;">${esc(MASTER_CHARACTER_DNA_PROMPT)}</pre>
                  <label data-field ${find("Character DNA inferrer prompt", "character dna inferrer prompt autofill override")}><span>Custom Character DNA inferrer override</span><textarea name="characterDnaPromptOverride" placeholder="Override or customize Character DNA inferrer instructions..."></textarea></label>
                </div>
              </details>

              <details style="border:1px solid var(--set-border);border-radius:6px;padding:0.6rem 0.8rem;background:var(--set-field);margin-bottom:0.5rem;">
                <summary style="cursor:pointer;font-weight:600;font-size:0.88rem;">🎨 Visual Diffusion Prompt Engineer & Rewriter Brain</summary>
                <div style="margin-top:0.5rem;display:grid;gap:0.4rem;">
                  <small style="color:var(--set-muted);">Diffusion prompt engineering instructions for prompt rewrites, Ideogram Direct JSON formatting, optics, textures, and positive-only constraints:</small>
                  <pre style="max-height:180px;overflow:auto;padding:8px;background:rgba(0,0,0,0.3);border-radius:4px;font-size:0.75rem;white-space:pre-wrap;user-select:all;">${esc(MASTER_PROMPT_ENGINEER_PROMPT)}</pre>
                  <label data-field ${find("Prompt engineer override", "prompt engineer override rewrite prompt system instructions")}><span>Custom prompt engineer override</span><textarea name="promptEngineerOverride" placeholder="Override or customize visual diffusion prompt engineering instructions..."></textarea></label>
                </div>
              </details>

              <details style="border:1px solid var(--set-border);border-radius:6px;padding:0.6rem 0.8rem;background:var(--set-field);margin-bottom:0.5rem;">
                <summary style="cursor:pointer;font-weight:600;font-size:0.88rem;">🧭 Pre-Turn Narrative Director Brain</summary>
                <div style="margin-top:0.5rem;display:grid;gap:0.4rem;">
                  <small style="color:var(--set-muted);">Continuity &amp; pacing system prompt used when Narrative Director runs in AI-Assisted mode before a story reply:</small>
                  <pre style="max-height:180px;overflow:auto;padding:8px;background:rgba(0,0,0,0.3);border-radius:4px;font-size:0.75rem;white-space:pre-wrap;user-select:all;">${esc(MASTER_NARRATIVE_DIRECTOR_PROMPT)}</pre>
                  <label data-field ${find("Narrative director prompt override", "narrative director story pacing prompt override")}><span>Custom narrative direction guidance</span><textarea name="narrativeDirectorPromptOverride" placeholder="Optional pacing, tone, or continuity emphasis for Pre-Turn Narrative Director..."></textarea></label>
                </div>
              </details>

              <details style="border:1px solid var(--set-border);border-radius:6px;padding:0.6rem 0.8rem;background:var(--set-field);margin-bottom:0.5rem;">
                <summary style="cursor:pointer;font-weight:600;font-size:0.88rem;">🎥 Specialist Picture Framing Director Brain</summary>
                <div style="margin-top:0.5rem;display:grid;gap:0.4rem;">
                  <small style="color:var(--set-muted);">Specialist cinematography &amp; template selection instructions used when Picture Direction runs in Enhanced AI Framing mode (templates are injected dynamically from your enabled catalog):</small>
                  <pre style="max-height:180px;overflow:auto;padding:8px;background:rgba(0,0,0,0.3);border-radius:4px;font-size:0.75rem;white-space:pre-wrap;user-select:all;">${esc(MASTER_FRAMING_DIRECTOR_PROMPT)}</pre>
                  <label data-field ${find("Framing director prompt override", "framing director camera cinematography prompt override")}><span>Custom framing direction guidance</span><textarea name="framingDirectorPromptOverride" placeholder="Optional camera, lens, or template-selection guidance for Picture Framing Director..."></textarea></label>
                </div>
              </details>

              <details style="border:1px solid var(--set-border);border-radius:6px;padding:0.6rem 0.8rem;background:var(--set-field);margin-bottom:0.5rem;">
                <summary style="cursor:pointer;font-weight:600;font-size:0.88rem;">✨ AI Image Prompt Synthesizer Brain</summary>
                <div style="margin-top:0.5rem;display:grid;gap:0.4rem;">
                  <small style="color:var(--set-muted);">Optional AI prompt composer weaving Framing Director shot specs, Character/Location DNA, active Style DNA, model dialect rules, and prior scene continuity into cohesive prompts:</small>
                  <pre style="max-height:180px;overflow:auto;padding:8px;background:rgba(0,0,0,0.3);border-radius:4px;font-size:0.75rem;white-space:pre-wrap;user-select:all;">${esc(MASTER_PROMPT_SYNTHESIZER_PROMPT)}</pre>
                  <label data-field ${find("AI Prompt Synthesizer override", "prompt synthesizer composer image prompt ai override")}><span>Custom AI Prompt Synthesizer guidance</span><textarea name="promptSynthesizerOverride" placeholder="Optional visual voice or composition guidance for AI Prompt Synthesizer..."></textarea></label>
                </div>
              </details>

              <details style="border:1px solid var(--set-border);border-radius:6px;padding:0.6rem 0.8rem;background:var(--set-field);margin-bottom:0.5rem;">
                <summary style="cursor:pointer;font-weight:600;font-size:0.88rem;">✨ Character DNA Appearance Polisher Brain</summary>
                <div style="margin-top:0.5rem;display:grid;gap:0.4rem;">
                  <small style="color:var(--set-muted);">Compiles structured Character DNA fields into one locked natural-language physical appearance prompt (excluding outfits):</small>
                  <pre style="max-height:180px;overflow:auto;padding:8px;background:rgba(0,0,0,0.3);border-radius:4px;font-size:0.75rem;white-space:pre-wrap;user-select:all;">${esc(MASTER_CHARACTER_DNA_POLISH_PROMPT)}</pre>
                  <label data-field ${find("Character DNA polish override", "character dna polish appearance prompt override")}><span>Custom Character DNA polisher guidance</span><textarea name="characterDnaPolishOverride" placeholder="Optional phrasing guidance for Character DNA AI Polish..."></textarea></label>
                </div>
              </details>

              <details style="border:1px solid var(--set-border);border-radius:6px;padding:0.6rem 0.8rem;background:var(--set-field);margin-bottom:0.5rem;">
                <summary style="cursor:pointer;font-weight:600;font-size:0.88rem;">🏛️ Location &amp; Scenery DNA Extractor Brain</summary>
                <div style="margin-top:0.5rem;display:grid;gap:0.4rem;">
                  <small style="color:var(--set-muted);">Extracts camera-visible architecture, lighting, atmosphere, and landmark props for Story World locations:</small>
                  <pre style="max-height:180px;overflow:auto;padding:8px;background:rgba(0,0,0,0.3);border-radius:4px;font-size:0.75rem;white-space:pre-wrap;user-select:all;">${esc(MASTER_LOCATION_DNA_PROMPT)}</pre>
                  <label data-field ${find("Location DNA prompt override", "location scenery dna extractor prompt override")}><span>Custom Location DNA guidance</span><textarea name="locationDnaPromptOverride" placeholder="Optional guidance for Location DNA Auto-Fill..."></textarea></label>
                </div>
              </details>

              <details style="border:1px solid var(--set-border);border-radius:6px;padding:0.6rem 0.8rem;background:var(--set-field);margin-bottom:0.5rem;">
                <summary style="cursor:pointer;font-weight:600;font-size:0.88rem;">🗝️ Item &amp; Prop DNA Extractor Brain</summary>
                <div style="margin-top:0.5rem;display:grid;gap:0.4rem;">
                  <small style="color:var(--set-muted);">Extracts concrete materials, craftsmanship, wear, and named colors for recurring story objects and artifacts:</small>
                  <pre style="max-height:180px;overflow:auto;padding:8px;background:rgba(0,0,0,0.3);border-radius:4px;font-size:0.75rem;white-space:pre-wrap;user-select:all;">${esc(MASTER_ITEM_DNA_PROMPT)}</pre>
                  <label data-field ${find("Item DNA prompt override", "item prop dna extractor prompt override")}><span>Custom Item DNA guidance</span><textarea name="itemDnaPromptOverride" placeholder="Optional guidance for Item DNA Auto-Fill..."></textarea></label>
                </div>
              </details>

              <details style="border:1px solid var(--set-border);border-radius:6px;padding:0.6rem 0.8rem;background:var(--set-field);">
                <summary style="cursor:pointer;font-weight:600;font-size:0.88rem;">📜 In-Universe Document Composer Brain</summary>
                <div style="margin-top:0.5rem;display:grid;gap:0.4rem;">
                  <small style="color:var(--set-muted);">Writes authentic in-world text for inspectable letters, notices, dossiers, ledgers, and terminal logs grounded in story context and earlier documents:</small>
                  <pre style="max-height:180px;overflow:auto;padding:8px;background:rgba(0,0,0,0.3);border-radius:4px;font-size:0.75rem;white-space:pre-wrap;user-select:all;">${esc(MASTER_DOCUMENT_COMPOSER_PROMPT)}</pre>
                  <label data-field ${find("Document composer prompt override", "document composer prop letter writer prompt override")}><span>Custom Document Composer guidance</span><textarea name="documentComposerOverride" placeholder="Optional tone, era, or formatting guidance for composed story documents..."></textarea></label>
                </div>
              </details>
            `, { id: "system-prompts", apply: true });
    const categories=SETTINGS_SECTIONS.filter(section=>section.id!=='characters');
    const tabs = categories.map(({ id, label }) => `
          <button type="button" role="tab" id="tab-${id}" data-tab="${id}" aria-controls="pane-${id}" aria-selected="false" tabindex="-1" aria-labelledby="tab-${id}-label" aria-describedby="tab-${id}-summary">
            ${icon(ICONS[id])}<span data-tab-text><span id="tab-${id}-label" data-tab-label>${esc(label)}</span><span id="tab-${id}-summary" data-tab-summary></span></span>${id === "connections" ? '<span data-tab-dot data-level="loading" aria-hidden="true"></span>' : ""}<span data-tab-badge hidden></span>
          </button>`).join("");
    return `
    <div data-shell>
      <div data-workspace-header>
        <button type="button" data-all-settings aria-label="All settings">‹ <span>All settings</span></button>
        <button type="button" data-category-picker aria-haspopup="dialog"><span data-page-label>All settings</span><span aria-hidden="true">⌄</span></button>
        <button type="button" data-toggle-search aria-label="Search Lumiglyphics">${icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>')}</button>
      </div>
      <div data-topbar><div data-search role="search" hidden>
          <input type="search" data-settings-search aria-label="Search Lumiglyphics" placeholder="Search Lumiglyphics…" autocomplete="off" spellcheck="false" aria-controls="settings-search-results" />
          <span data-search-announcement role="status" aria-live="polite" class="sr-only"></span>
          <div id="settings-search-results" data-search-results hidden></div>
        </div><span data-status role="status" aria-live="polite"></span>
      </div>
      <dialog data-category-dialog aria-label="Settings categories"><header><h2>All settings</h2><button type="button" data-close-categories aria-label="Close categories">×</button></header><div data-category-options>${categories.map(section=>`<button type="button" data-page-link="${section.id==='sound'?'audio':section.id}">${esc(section.label)}<span>›</span></button>`).join('')}</div></dialog>
      <dialog data-leave-dialog aria-label="Unsaved changes"><h2>Unsaved changes</h2><p>Save this page, discard its edits, or stay here.</p><div data-actions><button type="button" data-leave-save data-primary>Save changes</button><button type="button" data-leave-discard>Discard</button><button type="button" data-leave-stay>Stay</button></div></dialog>

      <section data-setup aria-labelledby="setup-title" hidden>
        <header>
          <h2 id="setup-title">Get started</h2>
          <small>Changes save immediately. Opening the reader can use your selected connections.</small>
        </header>
        <ol>
          <li><div>
            <h3>Story reader</h3>
            <small>Lumiglyphics reads each reply to pick speakers, moods and scenes. This does not replace your chat model.</small>
            ${readinessRow("planner")}
            <label data-field><span>Connection</span><select name="setupParserConnectionId" data-connection-select="planner"><option value="">Lumiverse default</option></select></label>
          </div></li>
          <li><div>
            <h3>Pictures</h3>
            <small>Text and card artwork use no image credits. Generated illustrations may cost credits, including when you open an existing reply.</small>
            <label data-check><input type="checkbox" name="setupReviewImages"><span>Review before generating<small>When off, new illustrations can be requested automatically. This choice only affects generated pictures.</small></span></label>
            ${imageSourceOptions("setupImageSource")}
            <div data-setup-image-connection hidden>
              ${readinessRow("image")}
              <label data-field><span>Image connection</span><select name="setupImageConnectionId" data-connection-select="image"><option value="">Lumiverse default</option></select></label>
            </div>
          </div></li>
          <li><div>
            <h3>Look</h3>
            <small>Text size, text effects and picture fit are in the Look section.</small>
            ${themeTiles("setupThemePreset")}
          </div></li>
        </ol>
        <footer>
          <button type="button" data-primary data-setup-done>Done</button>
          <button type="button" data-open-preview>Open reader</button>
          <small>You can change any of this later. Choices here are saved as you make them.</small>
        </footer>
      </section>

      <div data-layout>
        <nav data-nav aria-label="Settings sections">
          <div role="tablist" data-tablist aria-orientation="vertical">${tabs}
          </div>
        </nav>

        <form novalidate data-panes>
          <section data-home data-workspace-page="home">
            <div class="settings-intro">
              <span class="settings-kicker">APERTURE / PERSONALIZATION</span>
              <svg class="settings-orbit" viewBox="0 0 180 124" aria-hidden="true"><circle cx="111" cy="76" r="67"/><circle cx="111" cy="76" r="47"/><circle cx="111" cy="76" r="26"/><path d="M30 75L177 75M110 0V121"/><circle class="settings-orbit-point" cx="159" cy="51" r="3"/></svg>
              <h1 class="page-title">Make it yours.</h1>
              <p class="page-sub">Personalize the reading experience while keeping the scene in focus.</p>
              <div class="settings-intro-foot"><span>THEMES ACTIVE</span><span>THE WORLD IS YOURS TO FRAME ✦</span></div>
            </div>
            <div data-setup-invite hidden>
              <div><b>Set up your reader</b><small>Choose your theme, connection and picture review preferences.</small></div>
              <div data-actions>
                <button type="button" data-start-setup data-primary>Get started</button>
                <button type="button" data-skip-setup>Skip setup</button>
              </div>
            </div>
            <label data-check><input type="checkbox" name="enabled"><span>Enable Lumiglyphics<small>All chats</small></span></label>
            <div data-update-notice hidden style="margin:10px 0 14px;padding:12px 14px;background:color-mix(in srgb, var(--set-accent) 10%, var(--set-field));border:1px solid var(--set-accent);border-radius:10px;display:grid;gap:6px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <b style="font-size:0.9rem;" data-update-notice-title>${esc(CURRENT_RELEASE_HIGHLIGHTS.title)}</b>
                <button type="button" data-update-notice-dismiss style="min-height:44px;padding:4px 12px;font-size:0.78rem;border-radius:8px;cursor:pointer;">Dismiss</button>
              </div>
              <ul style="margin:0;padding-left:18px;font-size:0.8rem;line-height:1.45;opacity:0.9;">
                ${CURRENT_RELEASE_HIGHLIGHTS.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}
              </ul>
            </div>
            <div data-rpg-home-banner hidden style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;margin:12px 0 16px;background:var(--set-field,rgba(255,255,255,0.05));border:1px solid var(--set-border,rgba(255,255,255,0.12));border-radius:10px;">
              <div>
                <div style="font-weight:650;font-size:0.95rem;display:flex;align-items:center;gap:6px;"><span>🎲</span> <b>Adventure Time RPG Mode</b></div>
                <small style="opacity:0.8;display:block;margin-top:2px;">d20 skill checks, party vitals, quest deadlines &amp; node atlas.</small>
              </div>
              <button type="button" data-goto="reading" data-goto-target="rpgMode" style="font-size:0.82rem;padding:6px 12px;border-radius:6px;cursor:pointer;font-weight:600;">Configure &rarr;</button>
            </div>
            <div data-home-shortcuts aria-label="Quick settings shortcuts">
              <button type="button" data-page-link="director">🎬 Director</button>
              <button type="button" data-page-link="synergy">🔗 Preset Synergy</button>
              <button type="button" data-page-link="style">✨ Styles</button>
              <button type="button" data-page-link="templates">🎭 Templates</button>
              <button type="button" data-page-link="speech">🔊 Voice &amp; Speech</button>
              <button type="button" data-page-link="appearance">🎨 Themes &amp; Fonts</button>
              <button type="button" data-page-link="music">🎵 Soundscapes</button>
              <button type="button" data-page-link="filtering">🧹 Text Filtering</button>
              <button type="button" data-cleanup-lore-home>🧹 Rescan Lore</button>
            </div>
            <div class="section-head" style="margin: 14px 0 11px; font-weight:650; font-size:12px;">Settings workspaces</div>
            <div data-settings-workspaces aria-label="Settings workspaces">
              ${SETTINGS_WORKSPACES.map(({ id, title, links }) => `
                <details data-settings-workspace="${id}">
                  <summary>${esc(title)}</summary>
                  <div class="settings-menu">
                    ${links.map(({ label, page, field }) => `
                      <button type="button" data-workspace-shortcut data-page-link="${page}" ${field ? `data-goto-target="${field}"` : ""}>${esc(label)}</button>
                    `).join("")}
                  </div>
                </details>
              `).join("")}
            </div>
            <details data-legacy-settings open><summary>Previous settings layout</summary>
            <div data-home-categories>${SETTINGS_HOME_GROUPS.map(group=>`<section data-settings-home-group><h2 style="font-size:1rem;margin:1.2rem 0 .5rem">${esc(group.title)}</h2><div class="settings-menu">${group.sections.map(id=>{const section=SETTINGS_SECTIONS.find(s=>s.id===id)!;return `<button type="button" data-page-link="${id==='sound'?'audio':id}">${icon(ICONS[id])}<span><b>${esc(section.label)}</b><small>${esc(section.blurb)}</small></span><span aria-hidden="true">›</span></button>`;}).join('')}</div></section>`).join('')}</div>
            </details>
            <div style="margin-top:16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center"><button type="button" data-open-preview>Open reader</button></div><small data-cleanup-lore-status role="status" style="display:block;margin-top:6px;opacity:0.8"></small><small style="display:block;margin-top:4px;opacity:0.75">Opening the reader can prepare the current reply using your existing settings. Rescan prunes deleted-message or swiped-away NPCs and lore.</small>
          </section>
          ${pane("reading", `
            <div data-page-links>${this.pageLink('director')}</div>
            <label data-check hidden><input name="relationshipTrackerEnabled" type="checkbox"><span>Relationship &amp; presence history<small>Off by default. Adds recorded relationship quotes and separate presence/location history to History. No scores, canon changes or extra generation.</small></span></label>
            ${group("Pace", `
              <fieldset ${find("Text speed", "typing typewriter letters milliseconds")}>
                <legend>Text speed</legend>
                ${segments("textSpeedStep", TEXT_SPEED_STEPS, true)}
                <label data-field data-custom="textSpeed" hidden><span>Milliseconds per letter</span><input name="textSpeed" type="number" min="0" max="100" step="1" /><small>0 shows each line at once.</small></label>
              </fieldset>
              <fieldset ${find("Auto-play pause", "pause next line autoplay delay wait")}>
                <legend>Pause before the next line (auto-play)</legend>
                ${segments("autoPlayStep", AUTO_PLAY_STEPS, true)}
                <label data-field data-custom="autoPlayDelay" hidden><span>Milliseconds</span><input name="autoPlayDelay" type="number" min="500" max="10000" step="250" /></label>
              </fieldset>
              <label data-field ${find("Fast forward", "skip read unread")}><span>Fast forward</span><select name="skipMode"><option value="read">Skip only text you have read</option><option value="all">Skip everything</option></select></label>
              <label data-check ${find("Intelligent dramatic pacing", "smart pacing pause punctuation rhythm typewriter drama timing")}><input name="smartPacing" type="checkbox" /><span>Intelligent dramatic pacing<small>Pauses naturally on punctuation (commas, periods, ellipses) for living visual novel rhythm</small></span></label>
            `, { find: find("Pace", "speed pacing smart pause punctuation") })}
            ${group("Cinematic presentation", `
              <details ${find("Presentation presets", "cinematic reading quiet camera motion lighting bond banners")}>
                <summary>Presentation presets</summary>
                <label data-field><span>Preset</span><select data-presentation-preset>
                  ${READER_PRESENTATION_PRESETS.map((preset, index) => `<option value="${index}">${preset.name}</option>`).join("")}
                </select></label>
                <small data-presentation-description aria-live="polite"></small>
                <button type="button" data-presentation-apply>Apply preset</button>
                <button type="button" data-presentation-undo hidden>Undo preset</button>
              </details>
              <label data-check ${find("Cinematic chapter cards", "cinematic chapter title splash cards location letterbox turn intro splash screen")}><input name="chapterTitleCards" type="checkbox" /><span>Cinematic chapter cards<small>Display elegant letterbox scene & location title splashes on turn start</small></span></label>
              <label data-check ${find("Director AI shot framing", "director ai shot selection framing portrait action scenery intelligent cues")}><input name="directorAi" type="checkbox" /><span>Director AI shot framing<small>Intelligently balances portrait emotion closeups, dynamic action framing, and scenery establishing shots</small></span></label>
              <label data-check ${find("2.5D virtual camera rig", "virtual camera rig pan zoom focal speaker choreography eyeline")}><input name="virtualCameraEnabled" type="checkbox" /><span>2.5D virtual camera rig<small>Subtly pans and zooms artwork toward the active speaker and dramatic focus on stage</small></span></label>
              <label data-field ${find("Camera motion", "virtual camera intensity gentle zoom drift")}><span>Camera motion</span><select name="cameraMotionIntensity"><option value="full">Cinematic</option><option value="gentle">Gentle drift</option></select><small>Gentle drift uses a small, slow zoom. The global stage-effects limit and reduced-motion preference still apply.</small></label>
              <label data-check ${find("Confidant bond banners", "confidant bond banners resonance cut in relationship tier persona")}><input name="confidantCutInsEnabled" type="checkbox" /><span>Confidant bond banners<small>Show celebratory resonance banners on stage when a relationship tier levels up</small></span></label>
            `, { find: find("Cinematic presentation", "chapter cards title splash cinematic intro director ai") })}
            ${group("Smart AI reader & filtering", `
              <details open ${find("Core prose and dialogue", "smart prose filter dialogue extraction beat pacing")}>
                <summary style="cursor:pointer;font-weight:600;padding:4px 0;">Core prose &amp; dialogue</summary>
                <label data-check ${find("Smart prose & metadata filter", "smart prose filter metadata cognition trace neural dock auto clean preset raw")}><input name="smartProseFilter" type="checkbox" /><span>Smart prose & metadata filter<small>Automatically detects and removes AI reasoning, cognition traces, simulation docks, and status headers from story text</small></span></label>
                <label data-check ${find("Smart preset dialogue extraction", "smart dialogue extract tags eidos dialogue speech thought attribute speaker nameplate")}><input name="smartDialogueExtraction" type="checkbox" /><span>Smart preset dialogue extraction<small>Automatically extracts custom preset tags (&lt;dialogue&gt;, &lt;eidos_dialogue&gt;, &lt;thought&gt;) and assigns the correct speaker nameplate</small></span></label>
                <label data-check ${find("Stage beat pacing", "smart beat segmentation chunk split long paragraphs dialogue pacing mobile")}><input name="smartBeatSegmentation" type="checkbox" /><span>Stage beat pacing<small>Breaks dense prose walls and multi-speaker lines into visual novel beats on dialogue and scene transitions</small></span></label>
              </details>
              <details ${find("World and memory systems", "mind ledger chapter codex memory lore")}>
                <summary style="cursor:pointer;font-weight:600;padding:4px 0;">World &amp; memory systems</summary>
                <label data-check ${find("Mind ledger & thought cabinet", "mind ledger thought cabinet secrets known facts false beliefs theory of mind mystery")}><input name="mindLedgerEnabled" type="checkbox" /><span>Mind ledger &amp; thought cabinet<small>Track character secrets, known facts, false beliefs, and narrative mysteries inside Character Folio and World Lens</small></span></label>
                <label data-check ${find("Chapter codex auto-archive", "chapter codex auto archive timeline scene memory summary world lens")}><input name="chapterCodexEnabled" type="checkbox" /><span>Chapter codex auto-archive<small>Automatically archive completed scene locations and key visual moments into the World Lens Chapter Codex</small></span></label>
                <div data-actions><button type="button" data-page-link="synergy">Open Preset Synergy controls</button></div>
              </details>
              <details ${find("Experimental storytelling", "dramatic irony commute mode hands free audio drama experimental")}>
                <summary style="cursor:pointer;font-weight:600;padding:4px 0;">Experimental storytelling</summary>
                <label data-check ${find("Dramatic Irony & Fog-of-War Lens", "dramatic irony fog of war epistemic lens secrets perspectives who knows unaware experimental")}><input name="dramaticIronyLensEnabled" type="checkbox" /><span>Dramatic Irony &amp; Fog-of-War Lens (Experimental)<small>Groups character knowledge by topic inside World Lens Perspectives so you can spot secrets and knowledge gaps at a glance</small></span></label>
                <label data-check ${find("Hands-Free Audio Drama / Commute Mode", "hands free audio drama commute mode listen auto play podcast pocket controls experimental")}><input name="commuteModeEnabled" type="checkbox" /><span>Hands-Free Audio Drama / Commute Mode (Experimental)<small>Shows a calm, thumb-friendly listen-along bar with large Previous / Play-Pause / Next buttons and headphone media controls</small></span></label>
              </details>
            `, { find: find("Smart AI reader & filtering", "smart filter prose dialogue extraction cognition trace preset metadata") })}
            <section data-workspace-page="director">
              ${group("Story Direction (before next reply)", `
                <label data-check ${find("Pre-Turn Narrative Director", "pre turn narrative director interceptor continuity world clocks story threads pacing prompt")}><input name="narrativeDirectorEnabled" type="checkbox" /><span>Pre-Turn Narrative Director<small>Whispers a short, spoiler-safe continuity &amp; pacing note (World Clocks, Story Threads, scene &amp; cast) to the story AI before each reply. Visible in Lumiverse Prompt Breakdown.</small></span></label>
                <label data-field ${find("Narrative Director mode", "narrative director mode deterministic instant ai assisted continuity pacing")}><span>Narrative Director mode</span><select name="narrativeDirectorMode"><option value="deterministic">Instant — State Brief (0 extra AI calls)</option><option value="ai-assisted">AI-Assisted — Tailored Scene Direction (1 optional text call, falls back to Instant)</option></select><small>Instant builds the note directly from tracked state. AI-Assisted asks your planner connection to polish it into 2–4 concise director sentences before the story AI writes.</small></label>
              `, { id: "director-story", find: find("Story Direction", "story direction narrative director continuity pacing before reply") })}
              ${group("Picture Direction (after reply)", `
                <label data-field ${find("Picture Direction", "picture direction framing director ai enhanced standard off camera shot")}><span>Picture Direction mode</span><select name="pictureDirectionMode"><option value="enhanced">Enhanced AI Framing — Specialist shot &amp; template pass (default; up to 1 extra text call per illustrated batch)</option><option value="standard">Standard — Ordinary planner shot selection (0 extra AI calls)</option><option value="off">Off — Manual &amp; fixed camera templates only (0 extra AI calls)</option></select><small>Controls automatic camera framing for new picture cues. Manual template overrides and fixed camera decisions stay authoritative. Turning this off or using Native/Data Saver skips the specialist pass.</small></label>
                <label data-field ${find("AI Image Prompt Synthesizer", "ai image prompt synthesizer batched per-picture deterministic composer")}><span>AI Image Prompt Synthesizer</span><select name="imagePromptSynthesizerMode"><option value="off">Off — Fast Deterministic V2 Compiler (Default, 0 extra AI calls)</option><option value="batched">AI Unified Turn Pass (1 call for all pictures — strongest cross-shot consistency)</option><option value="per-picture">AI Parallel Per-Picture (Simultaneous dedicated call per picture — maximum detail)</option></select><small>Optional AI pass that weaves Framing Director output, Character/Location DNA, active Style DNA, and model dialect rules into seamless prompts — with automatic DNA protection and instant fallback to deterministic V2.</small></label>
                <div data-actions><button type="button" data-page-link="context">Customize Director brain prompts</button></div>
              `, { id: "director-pictures", find: find("Picture Direction", "picture direction framing director ai camera shot selection synthesizer") })}
            </section>
            <section data-workspace-page="synergy">
              ${group("Stage & reader mechanics", `
                <label data-field ${find("In-story HTML visuals and props", "visuals html props artifacts cards auto open inspect pill panels")}><span data-label="In-story HTML visuals &amp; props">In-story HTML visuals &amp; props</span><select name="stageVisualPropsMode"><option value="auto_open">Open automatically on the story beat (with inspect pill)</option><option value="pill">Show compact inspect pill on the beat only</option><option value="off">Off (manual Panels menu only)</option></select><small>Automatically surfaces letters, notices, SMS threads, screens, and HTML props right on the paragraph where they appear</small></label>
                <label data-field ${find("Character private thoughts", "true thoughts mind peek spoiler pill")}><span data-label="Character private thoughts">Character private thoughts</span><select name="characterThoughtsMode"><option value="peek">Mind-peek pill on the story beat (default)</option><option value="hidden">Hidden (never shown on stage)</option></select><small>Lets you optionally peek at hidden &lt;true_thoughts&gt; / [[state:thoughts]] / [[vexa_peek]] blocks without leaking into prose or planning</small></label>
                <label data-check ${find("Interactive blueprint mini-map", "atlas floorplan blueprint minimap room map coordinates exits architecture consistency location pin")}><input name="atlasMiniMapEnabled" type="checkbox" /><span>Interactive blueprint mini-map &amp; spatial rooms<small>Tap the reader location pin to inspect connected room layouts and ground saved room dimensions &amp; doorways in scene artwork</small></span></label>
                <label data-check ${find("Meanwhile cutaway postcards", "meanwhile cutaway postcards off screen vignettes world turns polaroid")}><input name="meanwhileCutawaysEnabled" type="checkbox" /><span>"Meanwhile…" cutaway postcards<small>Surface public off-scene character &amp; world vignettes as an optional cutaway postcard chip on the final beat of a turn</small></span></label>
                <label data-check ${find("Stage inventory and wealth pill", "inventory pack wallet wealth status titles state inv vexa")}><input name="stageInventoryPillEnabled" type="checkbox" /><span>Stage inventory &amp; wealth pill<small>Shows a compact Pack chip from [[state:inv]] or &lt;status&gt; inventory to inspect carried items, active conditions, titles, and wealth tier</small></span></label>
              `, { id: "synergy-stage", find: find("Stage and reader mechanics", "synergy stage props thoughts minimap meanwhile inventory pack") })}
              ${group("Atmosphere, pacing & audio synergy", `
                <label data-check ${find("Arc and pacing BGM and chapter cards", "arc act pacing chapter card bgm intensity slow flow push vexa plotlines")}><input name="arcPacingSynergyEnabled" type="checkbox" /><span>Arc &amp; pacing chapter cards &amp; BGM intensity<small>Triggers chapter cards when [[state:arc]] or &lt;plotlines&gt; advances and subtly eases BGM gain for SLOW / PUSH pacing</small></span></label>
                <label data-check ${find("World weather and lighting rim tint", "weather lighting rim tint ambient particles rain snow fog embers vexa tracker")}><input name="worldWeatherLightingSynergyEnabled" type="checkbox" /><span>World weather &amp; lighting rim tint<small>Maps preset [[weather]] and [[lighting]] directly to procedural stage particles and fallback chromatic rim tint</small></span></label>
                <label data-check ${find("Spatial acoustics from audio zones", "audio occlusion zone muffled echo intimate open indoor outdoor bgm ambient vexa")}><input name="spatialAcousticsSynergyEnabled" type="checkbox" /><span>Spatial acoustics from audio zones<small>Uses preset [[audio]] occlusion zones (closed doors, corridors, open air) to muffle or open ambient sound and BGM</small></span></label>
              `, { id: "synergy-atmosphere", find: find("Atmosphere pacing and audio synergy", "synergy weather lighting rim audio acoustics arc pacing bgm") })}
              ${group("Director & story continuity", `
                <label data-check ${find("Subtext micro-expressions and vocal mask", "subtext poker face inner weather micro expressions voice acting tts mask composure tfdy psych")}><input name="subtextDirectionEnabled" type="checkbox" /><span>Subtext micro-expressions &amp; vocal masks<small>Direct portraits from outward composure plus subtle eye/jaw tells instead of overacting hidden emotions, and drive TTS vocal delivery automatically</small></span></label>
                <label data-check ${find("Live relationship matrix and body-language spacing", "relationships aether matrix emotional dam unspoken tension two shot spacing folio bonds")}><input name="liveRelationshipMatrixEnabled" type="checkbox" /><span>Live relationship matrix &amp; two-shot spacing<small>Sync preset relationship dynamics, unspoken tension, and emotional dams into Character Folio and guide body-language spacing in multi-character shots</small></span></label>
                <label data-check ${find("Temporary physical conditions", "temporary physical conditions rain soaked wet hair flush buzz injuries bandages fatigue dna")}><input name="transientConditionsEnabled" type="checkbox" /><span>Temporary physical conditions<small>Carry wet hair, injuries, bandages, exhaustion, or an intoxicated flush across pictures until healed, dried, or cleared in Character Folio</small></span></label>
                <label data-check ${find("Chekhov visual foreshadowing props", "chekhov gun foreshadowing planted props seeds background details scene art")}><input name="chekhovPropsEnabled" type="checkbox" /><span>Visual foreshadowing ("Chekhov props")<small>Quietly weave planted physical room details and seeds into background scene compositions before they pay off</small></span></label>
              `, { id: "synergy-continuity", find: find("Director and story continuity", "synergy subtext relationships conditions chekhov continuity") })}
            </section>
            ${group("Your turn", `
              <label data-field ${find("How you reply", "reply mode cyoa choose suggestions write standard")}><span>How you reply</span><select name="mode"><option value="standard">Write your own reply</option><option value="cyoa">Choose from suggestions</option></select></label>
              <label data-check ${find("Suggest choices", "choices options cyoa generate")}><input name="generateChoices" type="checkbox" /><span>Suggest choices when the reply has none</span></label>
            `)}
            ${group("Adventure Time RPG & Campaign", `
              <label data-field ${find("Adventure Time RPG & Campaign mode", "adventure time adventuretime rpg campaign d20 dice rolls skill checks quests deadlines vitals party atlas simtracker")}><span>Adventure Time RPG &amp; Campaign mode</span><select name="rpgMode"><option value="off">Off (Standard Visual Novel)</option><option value="lite">Lite — Skill Checks &amp; Dice Roll Theatre (d20 choices)</option><option value="full">Full — Standalone RPG (Party Vitals, Quests, Deadlines &amp; Node Atlas)</option></select><small>Off by default. Inspired by tabletop RPGs: Lite adds d20 skill checks &amp; dice roll theatre to choices; Full adds native party vitals, quest deadlines, pacing pressure, and a world node atlas without requiring SimTracker.</small></label>
            `, { id: "settings-group-adventure-time", find: find("Adventure Time RPG & Campaign", "adventure time adventuretime rpg campaign quests dice vitals") })}
            ${group("Starting", `
              <label data-check ${find("Open automatically", "auto enter open novel view chat start")}><input name="autoEnter" type="checkbox" /><span>Open the novel view automatically when a chat opens</span></label>
              <label data-check ${find("Show reply cost", "cost tokens price billing reply usage estimated")}><input name="showReplyCost" type="checkbox" /><span>Show reply cost<small>Display estimated token usage and model cost for each generated reply</small></span></label>
              <label data-check ${find("Show pin card panels menu", "panels pin card reply menu topbar reader")}><input name="showPanelsMenu" type="checkbox" /><span>Show "Pin a card" menu<small>Display the Panels button next to Voice in the reader top bar to pin cards from a reply</small></span></label>
            `)}
          `)}

          ${pane("look", `
            <div data-sample-slot style="margin: 14px 0 20px;"></div>
            ${group("Theme", themeTiles(), { find: find("Theme", "preset style colours colors skin golden paper noir console yamaku literature") })}
            ${group("Text", `
              <label data-check><input name="adjustableSheetEnabled" type="checkbox" /><span>Adjustable text panel<small>Resize or hide text to see the picture. Drag the handle or choose a panel size.</small></span></label>
              <label data-field ${find("Reader layout", "layout overlay text over picture image first")}><span>Reader layout</span><select name="readerLayout"><option value="overlay">Text over picture</option><option value="image-first">Image first</option></select></label>
              <label data-field ${find("Text panel size", "panel size compact reading expanded sheet")}><span>Text panel size</span><select name="readerSheetSize"><option value="custom" disabled>Custom (dragged)</option><option value="compact">Compact</option><option value="reading">Reading</option><option value="expanded">Expanded</option></select></label>
              <label data-field ${find("Dialogue background opacity", "opacity transparent solid subtitle background")}><span>Dialogue background opacity <output data-opacity-output style="font:11px ui-monospace,monospace;margin-left:6px;"></output></span><input name="readerBackgroundOpacity" type="range" min="0" max="1" step="0.01" /></label>
              <label data-field ${find("Toolbar background opacity", "toolbar top bottom bar opacity transparent solid")}><span>Toolbar background opacity <output data-toolbar-opacity-output style="font:11px ui-monospace,monospace;margin-left:6px;"></output></span><input name="readerToolbarOpacity" type="range" min="0" max="1" step="0.01" /></label>
              <label data-field ${find("Reading typography", "font typography typeface serif sans dyslexic font size style novelist modern retro accessible cinematic terminal manga fantasy editorial manuscript rounded humanist slab calligraphy")}><span>Reading typography</span><select name="readerTypography">${READER_TYPOGRAPHY_OPTIONS.map((opt) => `<option value="${opt.id}" style="font-family:${esc(opt.fontFamily)}">${esc(opt.label)}</option>`).join("")}</select><div data-typography-preview-grid role="group" aria-label="Live font previews">${READER_TYPOGRAPHY_OPTIONS.map((opt) => `<button type="button" data-typography-card="${opt.id}" aria-pressed="false" style="font-family:${esc(opt.fontFamily)}"><strong>${esc(opt.label)}</strong><span>${esc(opt.sample)}</span></button>`).join("")}</div></label>
              <label data-field ${find("Text viewer style", "dialogue box viewer style frame subtitle cinema bar editorial bookplate terminal hud glass card")}><span>Text viewer style</span><select name="readerDialogueStyle"><option value="preset">Theme signature (crafted borders &amp; framing)</option><option value="glass-card">Frosted glass slab (rounded prism edge)</option><option value="cinema-bar">Cinema subtitle ribbon (full-width edge gradient)</option><option value="editorial-page">Editorial bookplate (margin rule &amp; double ink line)</option><option value="terminal-hud">Tactical console HUD (scanlines &amp; crisp frame)</option></select></label>
              <fieldset ${find("Text size", "font scale bigger smaller large")}>
                <legend>Text size</legend>
                ${segments("textScaleStep", TEXT_SCALE_STEPS, true)}
                <label data-field data-custom="textScale" hidden><span>Scale (1 = normal)</span><input name="textScale" type="number" min="${TEXT_SCALE_MIN}" max="${TEXT_SCALE_MAX}" step="0.05" /></label>
              </fieldset>
              <fieldset ${find("Text effects", "shake rainbow wave animated letters still")}>
                <legend>Text effects</legend>
                ${optionList("textEffects", TEXT_EFFECT_MODE_OPTIONS)}
              </fieldset>
            `)}
            ${group("Scene", `
              <label data-check ${find("Dynamic atmospheric lighting", "lighting atmospheric mood firelight night storm color grade ambient scene tint tone")}><input name="atmosphericLighting" type="checkbox" /><span>Dynamic atmospheric lighting<small>Subtly tone-grades scene lighting to match night, firelight, storm, or morning moods</small></span></label>
              <label data-check ${find("Contextual sentiment lighting", "sentiment lighting danger crimson memory sepia romance rose vignette tone")}><input name="sentimentLighting" type="checkbox" /><span>Contextual sentiment lighting<small>Subtly grades visual tone with crimson tension pulses, nostalgic memory sepia, or intimate rose warmth</small></span></label>
              <label data-check ${find("Unified Living Atmosphere", "living atmosphere engine unified weather time of day lighting ambient audio experimental")}><input name="livingAtmosphereEnabled" type="checkbox" /><span>Unified Living Atmosphere (Experimental)<small>Automatically coordinates time-of-day lighting, weather particles, and ambient soundscapes from scene atmosphere while respecting indoor/outdoor spaces</small></span></label>
              <label data-check ${find("Readability scrim gradient", "scrim gradient dark fade top bottom dialogue readability pure artwork clean")}><input name="readabilityScrim" type="checkbox" /><span>Readability scrim gradient<small>Top and bottom dark gradient overlay for text legibility. Turn off for 100% pure, unfiltered artwork.</small></span></label>
              <label data-check><input name="castMode" type="checkbox" /><span>Cast view<small>New replies can allocate an Environment background and up to two selected, present characters within your existing picture budget. Compatible saved art uses no new slot. A budget of one permits one new picture, not one of each. Arranges rectangular portraits and highlights the speaker; action, ensemble and Manga pictures keep their normal view. Off by default.</small></span></label>
              <label data-field ${find('Remember off-scene portraits','absent cast dim hide presence')}><span>Off-scene portraits</span><select name="castAbsenceDisplay"><option value="hide">Hide (default)</option><option value="dim">Dim in a labeled Off scene tray</option></select><small>Cast view only. Shows previously revealed, compatible art from this scene; never adds absent people to new pictures.</small></label>
              <fieldset ${find("Scene effects", "rain sparkles shake flash intensity gentle motion")}>
                <legend>Scene effects</legend>
                ${optionList("effectIntensity", EFFECT_INTENSITY_OPTIONS)}
              </fieldset>
              <label data-check ${find("Film grain filters", "film grain filters analog texture noise clean pure")}><input name="filmGrain" type="checkbox" /><span>Film grain filters<small>Analog film grain texture overlay on mood grades (vignette, sepia flashback, noir, danger pulse). Uncheck for 100% clean, grain-free scene effects.</small></span></label>
              <details class="scene-effects-details" style="margin-top: 10px; border: 1px solid var(--set-border); border-radius: var(--set-radius, 8px); padding: 10px 14px; background: var(--set-field);">
                <summary style="cursor: pointer; font-weight: 500; font-size: 13px; user-select: none; display: flex; align-items: center; justify-content: space-between;">
                  <span>Individual scene effect toggles</span>
                  <small style="opacity: 0.7; font-size: 11px;">Configure per effect</small>
                </summary>
                <div style="margin-top: 10px; display: flex; gap: 8px; align-items: center; margin-bottom: 12px;">
                  <button type="button" data-enable-all-effects class="settings-sub-btn" style="font-size: 12px; min-height: 44px; min-width: 44px; padding: 8px 14px; border-radius: var(--set-radius, 6px); border: 1px solid var(--set-border); background: var(--set-hover); color: inherit; cursor: pointer;">Enable all</button>
                  <button type="button" data-disable-all-effects class="settings-sub-btn" style="font-size: 12px; min-height: 44px; min-width: 44px; padding: 8px 14px; border-radius: var(--set-radius, 6px); border: 1px solid var(--set-border); background: var(--set-hover); color: inherit; cursor: pointer;">Disable all</button>
                </div>
                ${SCENE_EFFECT_CATEGORIES.map(category => `
                  <div style="margin-bottom: 14px;">
                    <div style="font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.85; margin-bottom: 6px; padding-bottom: 2px; border-bottom: 1px solid var(--set-border);">${category.title}</div>
                    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px;">
                      ${category.effects.map(effect => `
                        <label data-check style="display: flex; align-items: flex-start; gap: 6px; font-size: 12px; margin: 0; padding: 4px; cursor: pointer;">
                          <input type="checkbox" name="sceneEffectToggle" data-scene-effect-id="${effect.id}" checked style="margin-top: 2px;" />
                          <span>
                            <span style="font-weight: 500;">${effect.label}</span>
                            <small style="display: block; opacity: 0.7; font-size: 10.5px; line-height: 1.25;">${effect.desc}</small>
                          </span>
                        </label>
                      `).join("")}
                    </div>
                  </div>
                `).join("")}
              </details>
              <fieldset ${find("Picture fit", "image fit cover contain stretch crop scale")}>
                <legend>Picture fit</legend>
                ${optionList("sceneImageFit", SCENE_IMAGE_FIT_OPTIONS)}
              </fieldset>
              <label data-field ${find("Fallback stage pattern", "fallback scenery pattern svg background empty generating data saver")}>
                <span>Fallback stage pattern (when no picture)</span>
                <select name="fallbackScenery" aria-label="Fallback stage pattern">
                  ${FALLBACK_SCENERY_OPTIONS.map((opt) => `<option value="${opt.id}">${esc(opt.label)}</option>`).join("")}
                </select>
                <small>Subtle theme-tinted procedural SVG shown only behind empty, generating, or Data-Saver stage slots.</small>
              </label>
            `)}
            ${group("Text effect tags", `
              <div data-actions><button type="button" data-copy-guide>Copy guide for your chat model</button><small>Paste it into a character card, lorebook entry or preset so the model uses the tags.</small></div>
              <div data-copy-fallback hidden><small data-copy-fallback-label>Copying is blocked here. The text is selected: press Ctrl+C (or ⌘C).</small><textarea readonly spellcheck="false" aria-label="Text to copy"></textarea></div>
              <ul data-text-fx-list data-vn-text-effects="animated"></ul>
            `, { id: "text-fx", help: "Wrap a few words of dialogue in a tag, for example &lt;shake&gt;No!&lt;/shake&gt;.", find: find("Text effect tags", "markup reference copy guide chat model shake rainbow wave glitch whisper shout") })}
          `)}

          ${pane("pictures", `
            ${group("Where pictures come from", imageSourceOptions("imageSource"), { find: find("Picture source", "image source card generated illustrations text only") })}
            <p data-generation-inactive hidden>Generation settings are kept. Choose Generate illustrations to use them.</p>
            <div data-generated-only>
              <label data-check ${find('Data saver','pause automatic images metered network calls activity')}><input name="dataSaverMode" type="checkbox"><span>Data saver<small>Off by default. Pause unsent automatic image calls. Saved artwork and prompt previews remain available. Approve individual pictures to generate them. Calls already sent may finish and bill.</small></span></label>
              <label data-field ${find("Image generation trigger", "image generation trigger per beat scene change only save tokens calls")}><span>When pictures generate</span><select name="imageGenerationTrigger"><option value="per-beat">Every visual beat (Default)</option><option value="scene-change">Scene change only (Reuse backdrop &amp; skip dialogue-only beats)</option></select><small>Every visual beat draws cues as planned. Scene change only generates once per new room or setting jump and reuses saved backdrops when revisiting.</small></label>
              <label data-field ${find("Scene cache reuse", "image reuse policy off exact smart delta scene only cache save calls")}><span>Scene image reuse</span><select name="imageReusePolicy"><option value="off">Off (Skip scene cache)</option><option value="exact">Exact match (Default)</option><option value="smart-delta">Smart delta (Reuse same character &amp; room across minor pose/action shifts)</option><option value="scene-only">Scene only (Backgrounds only, protect character identity)</option></select><small>Saved cast and location artwork can still be reused when enabled. Use Regenerate on one picture to request a fresh version.</small></label>
              ${group("Prompt review", `<label data-check><input name="reviewImages" type="checkbox" /><span>Review before generating<small data-image-review-state></small></span></label>`, { find: find("Prompt review", "inspect approve preview prompts automatic") })}
              ${group("Pictures per reply", `
                <fieldset aria-label="Pictures per reply" tabindex="-1">
                  ${segments("budgetPreset", BUDGET_PRESETS.map((preset) => ({ label: preset.label, value: preset.id })), true)}
                  <small data-budget-help></small>
                  <label data-check data-fill-image-target><input name="fillImageTarget" type="checkbox"><span>Aim for this picture count<small>Use more distinct passages when the planner suggests fewer. This can add image requests within your limit.</small></span></label>
                  <label data-field data-custom="maxImagesPerTurn" hidden><span>Maximum pictures per reply</span><input name="maxImagesPerTurn" type="number" min="0" max="12" step="1" /><small>0 removes the limit. Long replies can then cost more than you expect.</small></label>
                </fieldset>
              `, { find: find("Pictures per reply", "budget limit images cost light balanced rich") })}
              ${group("Image connection", `
                <div data-field>
                  ${readinessRow("image")}
                  <select name="imageConnectionId" data-connection-select="image" aria-label="Image connection"><option value="">Lumiverse default</option></select>
                </div>
              `, { find: find("Image connection", "image model provider stability comfyui novelai") })}

            </div>
            <label data-field ${find("Generated image shape","dimensions resolution aspect ratio mobile 9:16 size smart framing")}><span>Generated image shape</span><select name="imageOutputAspectRatio">${IMAGE_OUTPUT_RATIOS.map(r=>`<option value="${r}">${r==='default'?'Template / connection default':r==='smart'?'Smart Framing (scene-aware)':r}</option>`).join('')}</select><small>Preferred output shape or opt-in Smart Framing. Verified model constraints can limit it. Held pictures keep their prepared size; display fit is separate.</small></label>
            <label data-field ${find("Default image resolution","image resolution quality tier standard 1k high 2k ultra 4k size dimensions")}>
              <span>Default image resolution</span>
              <select name="imageResolutionPreference">
                <option value="high">High (2K / HD — Crisp detail, ~2048px)</option>
                <option value="standard">Standard (1K — Fast &amp; economical, ~1024px)</option>
                <option value="ultra">Maximum / Ultra (4K / Highest published size)</option>
              </select>
              <small data-resolution-hint>Preferred quality tier. When a model offers both 1K and 2K sizes, High selects 2K. If a model only supports 1K, it gracefully uses the model's highest size.</small>
            </label>
            <fieldset data-prompt-model-settings ${find('Automatic image prompting','prompt budget characters limit model profile auto detect prompt engine compiler v1 v2')}><legend>Image prompting</legend>
              <label data-field ${find('Prompt engine','prompt engine compiler v1 v2 model aware shot director')}>
                <span>Prompt engine</span>
                <select name="imagePromptEngineVersion">
                  <option value="2">Version 2 (Model-Aware Compiler &amp; Shot Director)</option>
                  <option value="1">Version 1 (Legacy Static Templates)</option>
                </select>
                <small>V2 compiles prompts specifically for FLUX, Grok, GPT, Qwen, Anima, etc. with dynamic camera angles. V1 uses legacy static string templates.</small>
              </label>
              <label data-field ${find('Ideogram prompt mode','ideogram prompt mode json bbox bounding box structured prose auto')}>
                <span>Ideogram prompting style</span>
                <select name="ideogramPromptMode">
                  <option value="auto">Auto (Direct JSON for Ideogram, standard for others)</option>
                  <option value="json">Direct JSON (Native Ideogram 4 bounding boxes &amp; palettes)</option>
                  <option value="structured-prose">Structured Plain-Text (Ideogram 6-part formula)</option>
                  <option value="off">Off (Standard prose)</option>
                </select>
                <small>Direct JSON uses Ideogram 4's native schema with bounding boxes and color palettes to lock composition and bypass safety refusals. You can also force it for other models to experiment.</small>
              </label>
              <label data-field ${find('FLUX.3 Klein prompt mode','flux klein prompt mode pup caption upsampler bfl 1/6 background bounding box auto')}>
                <span>FLUX.3 Klein prompting style</span>
                <select name="flux3KleinPromptMode">
                  <option value="auto">Auto (Official BFL PUP File-Level format for FLUX.3 Klein)</option>
                  <option value="pup-caption">BFL PUP Caption (Force 7 Golden Rules &amp; Layout Boxes)</option>
                  <option value="off">Off (Standard generic prose)</option>
                </select>
                <small>Uses Black Forest Labs' official 9B Prompt Upsampler format with frame-relative spatial anchors, 1/6th background rule, typography locks, and NanoGPT layout boxes. Force on to test with other models.</small>
              </label>
              <label data-field ${find('Muse 2 prompt mode','muse image 2 prompting style meta 5 part brief @Image1')}>
                <span>Muse Image 2 prompting style</span>
                <select name="musePromptMode">
                  <option value="auto">Auto (Muse 2 native 5-part brief for Muse models)</option>
                  <option value="muse-2-brief">Muse 2 Native Brief (Force 5-part scaffold &amp; @Image tags)</option>
                  <option value="off">Off (Standard generic prose)</option>
                </select>
                <small>Writes connected 5-part paragraphs (shot/medium, subject &amp; action, physical anchoring, lighting consequences, typography lock) with case-sensitive @Image1–@Image10 references and positive-only framing.</small>
              </label>
              <details data-group="model-generation-controls" ${find('Model generation controls','safety checker prompt expansion seed lora loras ideogram magic prompt style type muse thinking recraft')}>
                <summary>Model generation controls (Safety, Expansion, Seed, LoRAs)</summary>
                <div style="display:flex;flex-direction:column;gap:10px;margin-top:8px;">
                  <label data-check ${find('Safety checker','safety checker enable_safety_checker nsfw filter flux seedream')}>
                    <input name="imageSafetyChecker" type="checkbox">
                    <span>Enable provider safety checker<small>Off by default for FLUX &amp; Seedream. Providers or gateways with platform-level moderation may still filter outputs.</small></span>
                  </label>
                  <label data-check ${find('Prompt expansion','prompt expansion upsampler enable_prompt_expansion flux klein')}>
                    <input name="imagePromptExpansion" type="checkbox">
                    <span>Enable model prompt expansion<small>Off by default so FLUX.3 Klein uses Lumiglyphics' full prompt directly instead of rewriting it on the server.</small></span>
                  </label>
                  <label data-field ${find('Default seed','default seed imageSeed random')}>
                    <span>Default seed (blank = random)</span>
                    <input name="imageSeed" type="number" min="0" step="1" inputmode="numeric" placeholder="Random">
                  </label>
                  <div style="display:flex;flex-direction:column;gap:6px;" data-lora-editor>
                    <span style="font-size:12px;font-weight:600;">FLUX.3 Klein LoRAs (up to 3 .safetensors URLs)</span>
                    <div data-lora-list style="display:flex;flex-direction:column;gap:6px;"></div>
                    <button type="button" data-lora-add style="align-self:flex-start;">+ Add LoRA</button>
                  </div>
                  <label data-field ${find('Ideogram magic prompt','ideogram magic_prompt_option auto on off')}>
                    <span>Ideogram Magic Prompt</span>
                    <select name="ideogramMagicPrompt">
                      <option value="OFF">Off (Use Lumiglyphics prompt verbatim)</option>
                      <option value="AUTO">Auto</option>
                      <option value="ON">On</option>
                    </select>
                  </label>
                  <label data-field ${find('Ideogram style type','ideogram style_type auto general realistic design')}>
                    <span>Ideogram Style Type</span>
                    <select name="ideogramStyleType">
                      <option value="AUTO">Auto</option>
                      <option value="GENERAL">General</option>
                      <option value="REALISTIC">Realistic</option>
                      <option value="DESIGN">Design</option>
                    </select>
                  </label>
                  <label data-field ${find('Muse thinking level','muse thinking_level high low')}>
                    <span>Muse Image 2 Thinking Level</span>
                    <select name="museThinkingLevel">
                      <option value="high">High / Best (Recommended for layouts &amp; references)</option>
                      <option value="low">Low / Quick</option>
                    </select>
                  </label>
                  <label data-field ${find('Recraft style','recraft style realistic_image digital_illustration vector_illustration')}>
                    <span>Recraft Style</span>
                    <select name="recraftStyle">
                      <option value="">Auto (Follow scene / shared style)</option>
                      <option value="realistic_image">Realistic Image</option>
                      <option value="digital_illustration">Digital Illustration</option>
                      <option value="vector_illustration">Vector Illustration</option>
                    </select>
                  </label>
                </div>
              </details>
              <label data-field ${find('Content & intimate fidelity','content fidelity nsfw edge safe unfiltered clothing undress boudoir editorial')}>
                <span>Content &amp; attire fidelity</span>
                <select name="contentFidelityMode">
                  <option value="standard">Standard (SFW default)</option>
                  <option value="edge-safe">Edge-Safe (Cinematic editorial — tracks undress with drapery &amp; chiaroscuro to avoid false refusals)</option>
                  <option value="unfiltered">Unfiltered (Literal — exact story attire &amp; undress for permissive models)</option>
                </select>
                <small>Controls how clothing removal and intimate beats are written into image prompts. Edge-Safe uses fine-art framing, shadow occlusion, and textile phrasing for strict models (Muse 2, Ideogram, FLUX); Unfiltered sends literal wording for permissive/local models.</small>
              </label>
              <label data-field ${find('Dialogue safe area','safe area text overlay dialogue speech framing clearance')}>
                <span>Dialogue safe area</span>
                <select name="dialogueSafeArea">
                  <option value="auto">Auto (clears bottom area for narrative dialogue)</option>
                  <option value="always">Always reserve bottom dialogue space</option>
                  <option value="off">Off (full-frame composition)</option>
                </select>
                <small>Composes scene subjects and camera headroom so the lower reading sheet doesn't obscure character faces or props.</small>
              </label>
              <label data-field ${find('Prompt detail level','prompt detail compact standard detailed auto')}>
                <span>Prompt detail level</span>
                <select name="imagePromptDetail">
                  <option value="auto">Auto (adapts to scene complexity)</option>
                  <option value="compact">Compact (concise, focused essentials)</option>
                  <option value="standard">Standard (balanced description)</option>
                  <option value="detailed">Detailed (rich lighting, materials, and textures)</option>
                </select>
                <small>Controls how descriptive the V2 compiler is when writing atmosphere, secondary lighting, and textures.</small>
              </label>
              <label data-field ${find('Document closeup artwork','document flyer closeup prop image generation on click auto')}>
                <span>Document closeup artwork</span>
                <select name="documentImageMode">
                  <option value="on-click">On click (Generate when opened — recommended)</option>
                  <option value="auto">Auto (Render sensed documents in background)</option>
                </select>
                <small>Renders close-up typography-first artwork for flyers, letters, ledgers, phone screens, and maps.</small>
              </label>
              <div data-row>
                <label data-field ${find('Document image connection','document model connection ideogram gpt text prop')}>
                  <span>Document & prop connection (optional)</span>
                  <select name="documentImageConnectionId" data-connection-select="image" data-empty-label="Same as scene image connection" aria-label="Document & prop connection"><option value="">Same as scene image connection</option></select>
                </label>
                <label data-field ${find('Document image model','document model override ideogram gpt qwen seedream')}>
                  <span>Document & prop model (optional)</span>
                  <input type="text" name="documentImageModel" placeholder="e.g. ideogram-v4, gpt-image-1" />
                  <small>Leave blank to use your main image model. Text-strong models (Ideogram, GPT Image, Qwen) render sharper legible lettering.</small>
                </label>
              </div>
              <label data-check><input name="automaticImagePromptSettings" type="checkbox"><span>Automatic model settings<small>Uses model-specific wording guidance and published prompt limits. Existing size controls still apply.</small></span></label>
              <details data-advanced-generation style="margin:8px 0;">
                <summary style="cursor:pointer;font-weight:600;padding:6px 0;">Advanced generation</summary>
                <label data-check ${find("3+N spatial frustum & OTS framing", "spatial frustum layout boxes over the shoulder dorsal ots ensemble") }><input name="spatialFrustumEnabled" type="checkbox" /><span>3+N spatial frustum &amp; OTS framing<small>Bound 1–3 primary subjects in 2D layout boxes, group extras into background silhouettes, and enforce dorsal over-the-shoulder framing</small></span></label>
                <label data-check ${find("Chromatic lighting LUT & affirmative rewriter", "chromatic lighting lut color temperature affirmative anti drift negation") }><input name="chromaticLutEnabled" type="checkbox" /><span>Chromatic lighting LUT &amp; affirmative rewriter<small>Inject cinematic color-temperature tokens per atmosphere and rewrite literary negations into affirmative visual phrasing</small></span></label>
                <label data-check ${find("Optimize saved PNGs as WebP", "webp optimize storage compression png quality") }><input name="optimizeSavedImagesWebp" type="checkbox" /><span>Optimize saved PNGs as WebP (opt-in)<small>Replaces newly generated PNGs only when WebP is strictly smaller and the host runtime supports binary image upload &amp; WebP encoding.</small></span></label>
                <label data-field ${find("WebP quality", "webp quality compression 70 100") }><span>WebP quality (70–100)</span><input name="webpQuality" type="number" min="70" max="100" step="1" inputmode="numeric" /></label>
              </details>
              <label data-check><input name="imagePromptBudgetOverride" type="checkbox"><span>Set a manual prompt budget<small>Combined positive + negative characters. Verified provider ceilings still apply.</small></span></label>
              <label data-field data-prompt-budget-field><span>Character budget</span><input name="imagePromptBudget" type="number" min="256" max="50000" step="1" inputmode="numeric"><small>256–50,000. A ceiling, not a minimum; useful detail matters more than filling it.</small></label>
              <p data-prompt-profile-status role="status"></p><small>Settings summary uses the bundled catalogue. Prepared pictures show live metadata when available. Unknown limits use a 3,000-character fallback. Held pictures keep their prepared budget. Counts use conservative UTF-16 characters, not tokens.</small>
            </fieldset>
            <div data-page-links style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 16px;padding:8px 10px;background:var(--set-field,rgba(0,0,0,0.25));border-radius:8px;border:1px solid var(--set-border);align-items:center;">
              <span style="font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:var(--set-muted);margin-right:4px;">Studio Hub:</span>
              ${this.pageLink('templates', '🎭 Templates')}
              ${this.pageLink('style', '✨ Style & Prompts')}
              ${this.pageLink('rules', '⚙️ Presentation rules')}
              ${this.pageLink('consistency', '🧬 Consistency & DNA')}
              ${this.pageLink('generation', '🎨 Model overrides')}
            </div>
            <section data-workspace-page="templates"><label data-check><input name="dynamicImageTemplates" type="checkbox"><span>Choose templates from story context<small>Only included templates are available. Budget and review remain independent.</small></span></label><div data-templates-mount ${find('Scene templates','manga ensemble character portrait dynamic prompt format')}></div></section>
            <section data-workspace-page="style">${sharedStyle}</section>
            <section data-workspace-page="rules"><div data-rules-mount ${find('Presentation rules','template preferences effects gentle off music quiet mute dialogue arrival priority scope remember')}></div></section>
            <section data-workspace-page="consistency">
              <p>Generation references may be sent to the image model. Compatible picture reuse avoids a new image request. Manage display portrait assignments under Advanced → Saved cast &amp; location artwork.</p>
              ${group("Consistent characters", `
                <label data-check><input name="referenceAnchoring" type="checkbox" /><span>Keep each character looking the same between pictures<small>Reuses a character's first portrait as a reference for later ones.</small></span></label>
                <fieldset data-reference-source hidden>
                  <legend>Reference image source</legend>
                  ${optionList("referenceSource", REFERENCE_SOURCE_OPTIONS)}
                </fieldset>
              `, { find: find("Consistent characters", "reference anchoring portrait same look sprites") })}
              <label data-check><input name="persistentLocationArt" type="checkbox"><span>Reuse saved place art<small>Compatible environment pictures only; new pictures still follow budget and review.</small></span></label>
              <label data-check><input name="persistentCastArt" type="checkbox"><span>Reuse saved portrait art<small>Appearance, outfit, scene, prompt, model and dimensions must match.</small></span></label>
              ${this.pageLink('characters','Manage display portraits and saved art')}
            </section>
            <section data-workspace-page="generation">
              <label data-field ${find('Image model override','checkpoint model')}><span>Image model override</span><input name="imageModel" type="text" placeholder="Use the selected connection model"><small data-image-model-hint>Leave blank to use the connection model.</small></label>
              <label data-field ${find('Images at the same time','concurrency parallel')}><span>Images generated at the same time</span><input name="imageConcurrency" type="number" min="1" max="6"></label>
              <label data-field ${find('Image parameters (JSON)','parameters guidance cfg steps size')}><span>Image parameters (JSON)</span><textarea name="imageParameters" spellcheck="false"></textarea></label>
                            <section data-group data-novelai-controls hidden ${find("NovelAI", "novelai dimensions steps sampler seed guidance cfg anlas")}>
                <header data-group-head><h3>NovelAI</h3><small>Shown because the image connection is NovelAI.</small></header>
                <fieldset>
                  <legend>Image dimensions</legend>
                  ${segments("novelAiResolutionPreset", [
                    { label: "Landscape (1216×832)", value: "landscape" },
                    { label: "Portrait (832×1216)", value: "portrait" },
                    { label: "Square (1024×1024)", value: "square" },
                  ], true)}
                  <div data-custom="novelAiDimensions" data-row hidden>
                    <label data-field><span>Width</span><input name="novelAiWidth" type="number" min="64" max="2048" step="64" /></label>
                    <label data-field><span>Height</span><input name="novelAiHeight" type="number" min="64" max="2048" step="64" /></label>
                  </div>
                  <small data-novelai-cost-notice>${esc(NOVELAI_NOTICE)} <a href="https://docs.novelai.net/en/subscription/" target="_blank" rel="noopener noreferrer">NovelAI subscription docs</a></small>
                </fieldset>
                <div data-row>
                  <label data-field><span>Sampling steps <small data-novelai-steps-help>(≤28 within Opus limit)</small></span><input name="novelAiSteps" type="number" min="${NOVELAI_STEPS_MIN}" max="${NOVELAI_STEPS_MAX}" step="1" /></label>
                  <label data-field><span>Prompt guidance (CFG scale)</span><input name="novelAiGuidance" type="number" min="${NOVELAI_GUIDANCE_MIN}" max="${NOVELAI_GUIDANCE_MAX}" step="0.5" /></label>
                </div>
                <div data-row>
                  <div data-field>
                    <span>Sampler</span>
                    <select name="novelAiSampler" aria-label="NovelAI sampler"></select>
                  </div>
                  <div data-field>
                    <span>Seed <small>(empty = random each image)</small></span>
                    <div data-actions style="flex-wrap: nowrap"><input name="novelAiSeed" type="number" inputmode="numeric" min="0" max="${NOVELAI_SEED_MAX}" step="1" placeholder="Random" aria-label="Seed" /><button type="button" data-novelai-random-seed>Random</button></div>
                  </div>
                </div>
              </section>
            </section>
          `)}
          ${pane("characters", `<p><strong>Character Folio</strong> is the primary home for characters, DNA, wardrobe, and relationships; <strong>World Lens</strong> is the primary home for places, items, and documents.</p><div data-actions style="margin-bottom:10px;"><button type="button" data-open-folio>Open Character Folio</button><button type="button" data-open-world-lens>Open World Lens</button></div><div data-character-tabs><button type="button" data-entity-tab="cast" aria-pressed="true">Characters</button><button type="button" data-entity-tab="places" aria-pressed="false">Places</button></div><div data-cast-mount ${find('Saved cast & location artwork','characters places cast appearance outfits portrait gallery scan context voice')}></div><div data-places-mount hidden></div>`)}
          ${pane("sound", `
            <section data-workspace-page="audio"><div data-page-links>${this.pageLink('speech')}${this.pageLink('music')}</div></section>
            ${group("Typewriter sound effects", `
              <label data-field ${find("Typewriter sound", "typewriter audio click blip pip quill mechanical harp terminal chime typing sfx sound effect sound synthesizer")}><span>Typewriter sound</span><select name="typewriterAudio"><option value="blip">Soft Game Blip</option><option value="click">Tactile Key Click</option><option value="pip">Crystal Digital Pip</option><option value="quill">Fountain Quill</option><option value="mechanical">Vintage Typewriter</option><option value="harp">Soft Plucked Harp</option><option value="terminal">Retro Terminal</option><option value="soft_chime">Warm Glass Chime</option><option value="off">Off (Silent)</option></select></label>
              <label data-field ${find("Typewriter sound volume", "typewriter volume loudness audio typing sound effect")}><span>Typewriter sound volume <output data-typewriter-volume-output style="font:11px ui-monospace,monospace;margin-left:6px;"></output></span><input name="typewriterVolume" type="range" min="0" max="1" step="0.05" /></label>
            `, { find: find("Typewriter sound effects", "typewriter sound typing audio click blip pip sfx volume") })}
            ${group("Music library", `
              <div data-sound-empty>
                ${icon(ICONS.sound)}
                <p>No music yet</p>
                <small>Import a folder of .mp3, .ogg, .wav, .m4a or .flac files. Lumiglyphics plays them as background music and sound effects when a scene calls for them.</small>
                <div data-actions><button type="button" data-primary data-import-audio>Import music folder…</button><button type="button" data-scan-audio>Check library</button></div>
              </div>
              <div data-sound-ready hidden>
                <p data-sound-counts></p>
                <div data-actions><button type="button" data-import-audio>Import more…</button><button type="button" data-scan-audio>Check library</button></div>
              </div>
              <small data-audio-status role="status" aria-live="polite"></small>
            `, { find: find("Music library", "import audio folder bgm sfx scan check") })}
            <label data-field ${find('Music transitions','soundtrack location cue track')}><span>Music transitions</span><select name="musicTransitionPolicy"><option value="cue">Follow story cues (default)</option><option value="location">Keep music within a location</option></select><small>Location mode accepts the first recorded track for each location. Unknown locations follow cues. Choose a recorded track manually in the reader workspace.</small></label>
            ${group("Volume & built-in audio", `
              <label data-check ${find("Built-in procedural soundscapes", "built in audio soundscape foley ambient synth")}><span><input name="builtInAudioEnabled" type="checkbox" />Built-in procedural soundscapes &amp; foley</span><small>Plays subtle offline Web Audio weather beds (with indoor muffling) and tactile UI foley when no custom track is active.</small></label>
              <div data-row>
                <label data-field ${find("Music volume", "bgm loudness audio")}><span>Music volume <span data-bgm-val>70%</span></span><input name="bgmVolume" type="range" min="0" max="1" step="0.05" /></label>
                <label data-field ${find("Sound effects volume", "sfx loudness audio")}><span>Sound effects volume <span data-sfx-val>80%</span></span><input name="sfxVolume" type="range" min="0" max="1" step="0.05" /></label>
                <label data-field ${find("Ambient soundscape volume", "ambient loudness soundscape weather")}><span>Ambient volume <span data-ambient-val>45%</span></span><input name="ambientVolume" type="range" min="0" max="1" step="0.05" /></label>
              </div>
              <div data-audio-audition>
                <small><b>Preview built-in soundscapes</b> (tap again or Stop to silence):</small>
                <div data-audio-audition-row>
                  ${BUILTIN_AMBIENT_AUDITION_LIST.map((item) => `<button type="button" data-audition-ambient="${item.id}" aria-pressed="false">${esc(item.label)}</button>`).join("")}
                  <button type="button" data-audition-ambient-stop>⏹ Stop</button>
                </div>
                <small><b>Preview built-in foley SFX:</b></small>
                <div data-audio-audition-row>
                  ${BUILTIN_FOLEY_AUDITION_LIST.map((item) => `<button type="button" data-audition-foley="${item.id}">${esc(item.label)}</button>`).join("")}
                </div>
              </div>
            `, { find: "" })}
          `)}

          ${pane("voice", `
            <div data-speech-mount></div>
            <p data-voice-empty class="muted">Speech settings are not available in this host.</p>
          `)}

          ${pane("connections", `
            <div data-page-links>${this.pageLink('context')}${this.pageLink('system-one')}</div>
            <div data-actions><button type="button" data-refresh-connections>Refresh connection list</button><small>Refreshing is free. Connections are listed, not tested.</small></div>
            ${group("Story reader", `
              <div data-field>
                ${readinessRow("planner")}
                <select name="parserConnectionId" data-connection-select="planner" aria-label="Story reader connection"><option value="">Lumiverse default</option></select>
                <small>Reads the conversation to choose pictures and speakers. Saves when changed.</small>
              </div>
              <label data-field ${find("Planner reasoning", "thinking effort deepseek reasoning off low medium high auto")}><span>Planner reasoning</span><select name="plannerReasoning" aria-label="Planner reasoning"><option value="off">Off (fastest, default)</option><option value="inherit">Inherit connection</option><option value="auto">Auto</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select><small>Optional thinking effort for reasoning models (for example DeepSeek Thinking). Not all models support every effort level; higher levels take longer.</small></label>
            `, { find: find("Story reader connection", "planner parser model llm connection") })}
            ${group("Sidecar curator (fast post-reply model)", `
              <label data-field>
                <span>Sidecar connection</span>
                <select name="sidecarConnectionId" data-connection-select="sidecar" aria-label="Sidecar curator connection"><option value="">Same as Story reader (default)</option></select>
                <small>Optional smaller/faster model connection that runs asynchronously after a reply renders to curate .reference tooltips, readable documents, NPC secrets, story threads, and wardrobe changes.</small>
              </label>
              <label data-field>
                <span>Sidecar model override (optional)</span>
                <input name="sidecarModel" type="text" placeholder="Leave blank to use connection default">
              </label>
              <label data-field ${find("Sidecar execution mode", "sidecar multi pass unified curator specialist")}>
                <span>Sidecar execution mode</span>
                <select name="sidecarExecutionMode">
                  <option value="unified">Unified curator (1 call per turn)</option>
                  <option value="multi-pass">Multi-pass specialists (3 focused calls)</option>
                </select>
                <small>Multi-pass splits Lore/Documents, Mind Ledger/Threads/Wardrobe, and Speech/Text Effects into dedicated specialist prompts.</small>
              </label>
              <details data-sidecar-collection>
                <summary>Background collection profile</summary>
                <label data-field><span>Collection profile</span><select name="sidecarCollection">
                  <option value="essentials">Essentials</option><option value="worldbuilding">Worldbuilding</option><option value="custom">Custom</option>
                </select></label>
                <small>Background collection runs when story reference collection or tooltips are on.</small>
                <small data-sidecar-profile-summary></small>
                <fieldset data-sidecar-channels hidden><legend>Collect with the background model</legend>
                  ${SIDECAR_OUTPUTS.map(channel => `<label data-check>
                    <input type="checkbox" name="sidecar-channel" value="${channel}"><span>${SIDECAR_COLLECTION_LABELS[channel]}</span>
                  </label>`).join("")}
                </fieldset>
                <p data-sidecar-status role="status" hidden></p>
                <div data-sidecar-receipt hidden></div>
              </details>
              <label data-check>
                <input name="sidecarUseForAutofill" type="checkbox">
                <span>Use Sidecar for manual DNA &amp; Lore Auto-Fill buttons<small>Route Character, Location, and Item DNA auto-fill requests through the Sidecar connection when configured.</small></span>
              </label>
            `, { find: find("Sidecar curator connection", "sidecar fast model tooltips references documents lore autofill") })}
            ${group("Image connection", `
              <div data-actions><small><span data-image-connection-summary>Image connection is listed in Images.</span></small><button type="button" data-goto="pictures" data-goto-target="imageConnectionId">Go to Images</button></div>
            `, { find: "" })}
            <section data-workspace-page="context">${storyContext}${systemPrompts}<label data-check><input name="includeSimTrackerContext" type="checkbox"><span>Include SimTracker visual context<small>Saved appearance overrides retain priority.</small></span></label><div data-tracker-mount ${find("Tracker field mapping","simtracker custom fields hair eyes appearance clothing mappings")}></div><p>Companion status is available reference status only; it does not import private facts.</p><div data-sources-mount ${find("Companion context sources","lumibooks lumiscript endpoint refresh status context")}></div></section>
            <section data-workspace-page="system-one">${group("System One", `
              <label data-field ${find("System One decisions", "jev typesafe mode compare")}><span>System One decisions</span><select name="systemOneMode"><option value="off">Off</option><option value="compare">Compare with story reader</option><option value="on">Use for presentation and familiar scenes</option></select>${more("Jev makes bounded speaker, expression, audio, and scene decisions. Compare logs agreement without changing the turn.")}</label>
              <div data-row>
                <label data-field ${find("System One API URL", "jev endpoint url")}><span>API URL</span><input name="systemOneApiUrl" type="url" placeholder="https://api.typesafe.ai" /><small>Requests go through Lumiverse's HTTP proxy.</small></label>
                <label data-field ${find("System One model", "jev model")}><span>Model</span><input name="systemOneModel" type="text" placeholder="jev-latest" /></label>
              </div>
              <div data-field ${find("System One API key", "jev key secret password")}><span>API key</span><input name="systemOneApiKey" type="password" autocomplete="new-password" placeholder="Enter key" /><div data-actions><button type="button" data-save-system-one-key>Save key</button><button type="button" data-clear-system-one-key>Remove key</button><small data-system-one-key-status>Checking saved key…</small></div><small>The key saves at once, encrypted for this extension. It is never part of Lumiglyphics settings.</small></div>
            `, { apply: true, help: "Optional. Mode, URL and model wait for Apply; the key saves on its own.", find: find("System One", "jev") })}</section>
          `)}

          ${pane("advanced", renderAdvancedRoutes({group,find,more,pageLink:id=>this.pageLink(id)}), " data-advanced-settings")}

          <div data-draft-bar hidden>
            <div><span data-draft-count></span><small>Save or discard edits on this page.</small><small data-draft-impact></small></div>
            <div data-actions>
              <button type="button" data-discard>Discard</button>
              <button type="submit" data-primary data-apply data-apply-bar>Save changes</button>
            </div>
          </div>
        </form>
      </div>

      <section data-sample aria-label="Story sample" data-effects="full">
        <div data-sample-stage>
          <img data-sample-picture alt="" src="${SAMPLE_PICTURE}" />
          <div data-sample-dialogue><span data-sample-speaker>Mira</span><p data-sample-text><span data-sample-words></span><span data-sample-caret aria-hidden="true"></span></p><span data-sample-next aria-hidden="true"></span></div>
        </div>
        <div data-sample-label><span class="muted">Sample only. Rendered here, no connections used.</span><button type="button" data-quiet data-sample-replay>Replay</button></div>
      </section>
    </div>`;
  }

  /* ---------------------------------------------------------------------- */
  /* Navigation                                                              */
  /* ---------------------------------------------------------------------- */

  /** The section currently shown. */
  getSection(): SettingsSectionId {
    return this.section;
  }

  /**
   * Shows one section (deep link). Remembers it for the next visit unless
   * `remember: false`. `focus: true` moves keyboard focus to the section's tab.
   */
  openSection(id:SettingsSectionId|string,options:{focus?:boolean;remember?:boolean;after?:()=>void}={}):void {this.openPage(id,options);}
  getElement():HTMLElement {return this.host;}
  leaveWorkspace():void {
    // Detaching a shadow host must not leave a native modal in the top layer.
    // Dismiss chrome only: the existing editors keep their unsaved drafts.
    this.navigationSequence++;
    this.deferredNavigation=null;this.afterSaveNavigation=null;
    for(const dialog of this.root.querySelectorAll<HTMLDialogElement>('dialog[open]'))dialog.close();
  }
  private settingsReturn: { destination: SettingsPageId; origin: SettingsPageId; focus: HTMLElement } | null = null;

  backWithinWorkspace():boolean {
    if (this.enteredFromExternalTool) {
      this.enteredFromExternalTool = false;
      return false;
    }
    if (this.settingsReturn?.destination === this.page) {
      const { origin, focus } = this.settingsReturn;
      this.openPage(origin, { after: () => {
        this.settingsReturn = null;
        focus.focus({ preventScroll: true });
      } });
      return true;
    }
    const parent=settingsPage(this.page).parent;if(!parent)return false;this.openPage(parent,{focus:true});return true;
  }
  getPage():SettingsPageId {return this.page;}
  setVoiceFieldRevealer(revealer: ((fieldKey: string, options?: { flash?: boolean; focus?: boolean }) => boolean) | null): void {
    this.voiceFieldRevealer = revealer;
  }
  openDestination(destination: SettingsDestination, options: { preserveDraft?: boolean; fromExternalTool?: boolean; remember?: boolean } = {}): void {
    const pageId = resolveSettingsDestination(destination);
    this.enteredFromExternalTool = Boolean(options.fromExternalTool);
    const field = destination.field;
    const focusAfter = () => {
      if (field && field.startsWith('speech:')) {
        const speechKey = field.slice('speech:'.length);
        if (this.voiceFieldRevealer?.(speechKey, { flash: true, focus: true })) return;
        const speechRoot = this.root.querySelector<HTMLElement>('[data-speech-mount] > *')?.shadowRoot;
        const el = speechRoot?.querySelector<HTMLElement>(`[data-speech-field="${speechKey}"]`);
        if (el && !el.matches(':disabled') && !el.closest('[hidden]')) {
          el.scrollIntoView({ block: 'center' });
          el.focus({ preventScroll: true });
          return;
        }
        this.root.querySelector<HTMLElement>('[data-pane="voice"] [data-pane-head] h2')?.focus();
        return;
      }
      if (field) {
        const budgetPreset = field === "maxImagesPerTurn" && this.control("maxImagesPerTurn").closest("[hidden]")
          ? this.root.querySelector<HTMLElement>('[aria-label="Pictures per reply"]')
          : null;
        const target = budgetPreset ?? this.root.querySelector<HTMLElement>(`[name="${field}"]`)
          ?? this.root.querySelector<HTMLElement>(`[data-field="${field}"]`);
        if (target) {
          this.revealTargetOnCurrentPage(target);
          return;
        }
      }
      this.root.querySelector<HTMLElement>(pageId === 'home' ? '[data-home] h1' : `[data-pane="${settingsPage(pageId).section}"] [data-pane-head] h2`)?.focus({ preventScroll: true });
    };
    if (options.preserveDraft) {
      this.applyPage(pageId, { ...(options.remember !== undefined ? { remember: options.remember } : {}), focus: false, after: focusAfter });
      return;
    }
    this.openPage(pageId, { ...(options.remember !== undefined ? { remember: options.remember } : {}), focus: false, after: focusAfter });
  }
  openPage(id:string,options:{focus?:boolean;remember?:boolean;after?:()=>void}={}):void {
    this.afterSaveNavigation=null;
    const next=settingsPage(id);
    if(this.page==='speech'&&next.id!=='speech')this.voiceReturn=false;
    const proceed=()=>this.applyPage(next.id,options);
    if(next.id===this.page){proceed();return;}
    if(this.page==='characters'){this.castArtPanel.guardNavigation(proceed);return;}
    if(this.page==='templates'){this.templateEditor.guardNavigation(proceed);return;}
    if(this.page==='rules'){this.presentationRules.guardNavigation(proceed);return;}
    if(this.currentDraftKeys().length){
      this.deferredNavigation=proceed;
      const dialog=this.root.querySelector<HTMLDialogElement>('[data-leave-dialog]')!;
      if(!dialog.open)dialog.showModal();
      return;
    }
    proceed();
  }
  private scrollOwner():HTMLElement {
    for(let parent=this.host.parentElement;parent;parent=parent.parentElement){
      if(/auto|scroll/.test(getComputedStyle(parent).overflowY)&&parent.scrollHeight>parent.clientHeight)return parent;
    }
    return document.scrollingElement as HTMLElement;
  }
  private applyPage(id:SettingsPageId,options:{focus?:boolean;remember?:boolean;after?:()=>void}={}):void {
    const navigation=++this.navigationSequence;
    const next=settingsPage(id),owner=this.scrollOwner();
    this.pageScroll.set(this.page,owner.scrollTop);
    this.page=next.id;this.section=next.section;
    if (id !== this.settingsReturn?.destination) this.settingsReturn = null;
    this.renderSetupVisibility();
    this.root.querySelector<HTMLElement>('[data-page-label]')!.textContent=next.title;
    this.root.querySelector<HTMLElement>('[data-all-settings]')!.hidden=next.id==='home';
    const back=this.root.querySelector<HTMLElement>('[data-all-settings]')!,backTitle=next.id==='speech'&&this.voiceReturn?'Character':settingsPage(this.settingsReturn?.destination === id ? this.settingsReturn.origin : next.parent??'home').title;
    back.querySelector('span')!.textContent=backTitle;back.setAttribute('aria-label',`Back to ${backTitle}`);
    const category=next.section==='characters'?'advanced':next.section==='voice'?'sound':next.section;
    for(const tab of this.root.querySelectorAll<HTMLButtonElement>('[data-tab]')){
      const active=tab.dataset.tab===category&&next.id!=='home';
      tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
    }
    this.root.querySelector<HTMLElement>('[data-home]')!.hidden=next.id!=='home';
    const defaults:Record<string,string>={reading:'reading',look:'appearance',pictures:'images',characters:'characters',sound:'music',voice:'speech',connections:'connections',advanced:'advanced'};
    for(const pane of this.root.querySelectorAll<HTMLElement>('[data-pane]')){
      pane.hidden=next.id==='home'||pane.dataset.pane!==next.section;
      for(const child of Array.from(pane.children) as HTMLElement[]){
        if(child.matches('[data-pane-head]'))continue;
        child.toggleAttribute('data-route-hidden',child.dataset.workspacePage?child.dataset.workspacePage!==next.id:(defaults[pane.dataset.pane!]!==next.id&&!(pane.dataset.pane==='sound'&&next.id==='audio')));
      }
      const title=pane.querySelector<HTMLElement>('[data-pane-head] h2'),description=pane.querySelector<HTMLElement>('[data-pane-head] p');
      if(!pane.hidden){if(title)title.textContent=next.title;if(description)description.textContent=next.description;}
      for(const heading of pane.querySelectorAll<HTMLElement>('[data-workspace-page] > [data-group] > [data-group-head] h3')){
        heading.hidden=heading.textContent?.trim().toLocaleLowerCase()===next.title.trim().toLocaleLowerCase();
      }
    }
    if(next.id==='characters')this.castArtPanel.ensureLoaded();
    if(next.id==='rules')this.presentationRules.ensureLoaded();
    if(this.sampleTimer){clearTimeout(this.sampleTimer);this.sampleTimer=null;}
    if (next.id === 'appearance') {
      // Build the animated catalogue once, when a reader first visits Appearance.
      if (!this.root.querySelector('[data-text-fx-css]')) this.renderTextEffectCards();
      this.restartSample();
    }
    if(options.remember!==false){try{this.storage?.setItem(SETTINGS_SECTION_KEY,next.id);}catch{}}
    this.refreshStatus();
    requestAnimationFrame(()=>{
      if(this.page!==id||navigation!==this.navigationSequence)return;
      owner.scrollTop=this.pageScroll.get(id)??Math.max(0,this.host.offsetTop-12);
      options.after?.();
      if(options.focus)this.root.querySelector<HTMLElement>(next.id==='home'?'[data-home] h1':`[data-pane="${next.section}"] [data-pane-head] h2`)?.focus({preventScroll:true});
    });
  }

  /**
   * Where the speech settings section mounts: inside the Voice section.
   * Calling it marks the Voice section as provided by the host.
   */
  voiceMount(): HTMLElement {
    this.voiceMounted = true;
    this.root.querySelector<HTMLElement>("[data-voice-empty]")!.hidden = true;
    return this.root.querySelector<HTMLElement>("[data-speech-mount]")!;
  }

  private rememberedSection():string {
    try{return this.storage?.getItem(SETTINGS_SECTION_KEY)??'home';}catch{return 'home';}
  }
  private wireNavigation():void {
    for(const type of ['pointerdown','keydown','input','focusin'])this.root.addEventListener(type,()=>{this.navigationSequence++;},{capture:true});
    const categories=this.root.querySelector<HTMLDialogElement>('[data-category-dialog]')!;
    const leave=this.root.querySelector<HTMLDialogElement>('[data-leave-dialog]')!;
    const cancelLeave=()=>{leave.close();this.deferredNavigation=null;this.afterSaveNavigation=null;};
    this.root.querySelector<HTMLElement>('[data-leave-stay]')!.onclick=cancelLeave;
    leave.oncancel=()=>{this.deferredNavigation=null;this.afterSaveNavigation=null;};
    this.root.querySelector<HTMLElement>('[data-leave-discard]')!.onclick=()=>{const next=this.deferredNavigation;cancelLeave();this.discardAdvanced();next?.();};
    this.root.querySelector<HTMLElement>('[data-leave-save]')!.onclick=()=>{const next=this.deferredNavigation;cancelLeave();this.afterSaveNavigation=next;this.applyAdvanced();};
    this.root.querySelector<HTMLElement>('[data-all-settings]')!.onclick=()=>{this.enteredFromExternalTool=false;if(this.page==='speech'&&this.voiceReturn){this.voiceReturn=false;this.openPage('characters');}else this.backWithinWorkspace();};
    this.root.querySelector<HTMLElement>('[data-category-picker]')!.onclick=()=>categories.showModal();
    this.root.querySelector<HTMLElement>('[data-close-categories]')!.onclick=()=>categories.close();
    this.root.querySelector<HTMLElement>('[data-toggle-search]')!.onclick=()=>{
      const search=this.root.querySelector<HTMLElement>('[data-search]')!;search.hidden=!search.hidden;
      if(!search.hidden)this.root.querySelector<HTMLInputElement>('[data-settings-search]')!.focus();
    };
    this.root.addEventListener('click',event=>{
      const element=(event.target as Element)?.closest<HTMLElement>('[data-page-link],[data-tab],[data-goto],[data-jump-to]');
      if(!element)return;
      this.enteredFromExternalTool=false;
      categories.close();
      if (element.hasAttribute("data-workspace-shortcut")) {
        const page = settingsPage(element.dataset.pageLink).id;
        if (page !== this.page) this.settingsReturn = { destination: page, origin: this.page, focus: element };
        this.openDestination({ page, ...(element.dataset.gotoTarget ? { field: element.dataset.gotoTarget } : {}) });
        return;
      }
      if(element.dataset.gotoTarget){const target=this.root.querySelector<HTMLElement>(`[name="${element.dataset.gotoTarget}"]`);if(target){this.reveal(target);return;}}
      this.openPage(element.dataset.pageLink??(element.dataset.tab==='sound'?'audio':element.dataset.tab)??element.dataset.goto??element.dataset.jumpTo??'home',{focus:!element.matches('[data-tab]')});
    });
    const tablist=this.root.querySelector<HTMLElement>('[data-tablist]')!;
    tablist.onkeydown=event=>{
      const tabs=[...tablist.querySelectorAll<HTMLButtonElement>('[data-tab]')],index=tabs.indexOf(this.root.activeElement as HTMLButtonElement);
      let next=index;
      if(event.key==='ArrowDown'||event.key==='ArrowRight')next=(index+1)%tabs.length;
      else if(event.key==='ArrowUp'||event.key==='ArrowLeft')next=(index-1+tabs.length)%tabs.length;
      else if(event.key==='Home')next=0;else if(event.key==='End')next=tabs.length-1;else return;
      event.preventDefault();const target=tabs[next];if(target){this.enteredFromExternalTool=false;this.openPage(target.dataset.tab==='sound'?'audio':target.dataset.tab!);target.focus();}
    };
    const previewDetails = this.root.querySelector<HTMLDetailsElement>('[data-appearance-preview]');
    if (previewDetails) previewDetails.ontoggle = () => this.restartSample();
    for(const button of this.root.querySelectorAll<HTMLButtonElement>('[data-entity-tab]'))button.onclick=()=>{
      const apply=()=>{const places=button.dataset.entityTab==='places';this.root.querySelector<HTMLElement>('[data-cast-mount]')!.hidden=places;this.root.querySelector<HTMLElement>('[data-places-mount]')!.hidden=!places;for(const tab of this.root.querySelectorAll('[data-entity-tab]'))tab.setAttribute('aria-pressed',String(tab===button));if(places)this.locationArtPanel.ensureLoaded();else this.castArtPanel.ensureLoaded();};
      this.castArtPanel.guardNavigation(apply);
    };
    this.host.addEventListener("lumiglyphics:navigate", (e: Event) => {
      const d = (e as CustomEvent<{page?:string;field?:string;preserveDraft?:boolean;fromExternalTool?:boolean}>).detail;
      if (d?.page || d?.field) this.openDestination(d, {
        ...(d.preserveDraft !== undefined ? { preserveDraft: d.preserveDraft } : {}),
        ...(d.fromExternalTool !== undefined ? { fromExternalTool: d.fromExternalTool } : {}),
      });
    });
  }

  /** Opens the section holding `element`, any closed disclosure around it, scrolls to it and focuses it. */
  private revealTargetOnCurrentPage(element: HTMLElement, options: { flash?: boolean; focus?: boolean } = {}): void {
    const pane = element.closest<HTMLElement>('[data-pane]');
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
    // Conditionally hidden settings (e.g. NovelAI-only) fall back to their nearest shown ancestor.
    let target: HTMLElement = element;
    while (target.parentElement && target !== pane && target.closest("[hidden]") && target.closest("[hidden]") !== pane) {
      target = target.parentElement;
    }
    target.scrollIntoView({ block: "center" });
    if (options.flash !== false) {
      const flashTarget = target.matches("[data-group], [data-field], fieldset, label") ? target : target.closest<HTMLElement>("[data-field], fieldset, label[data-check], [data-group]") ?? target;
      flashTarget.removeAttribute("data-flash");
      void flashTarget.offsetWidth;
      flashTarget.setAttribute("data-flash", "");
      if (this.flashTimer) clearTimeout(this.flashTimer);
      this.flashTimer = setTimeout(() => flashTarget.removeAttribute("data-flash"), 1700);
    }
    if (options.focus !== false) {
      const focusable = target.matches("input, select, textarea, button, [tabindex]")
        ? target
        : target.querySelector<HTMLElement>("input:checked, input:not([type=hidden]), select, textarea, button");
      focusable?.focus({ preventScroll: true });
    }
  }
  private reveal(element:HTMLElement,options:{flash?:boolean;focus?:boolean}={}):void {
    const pane=element.closest<HTMLElement>('[data-pane]');
    const name=element.matches('[name]')?element.getAttribute('name'):element.querySelector('[name]')?.getAttribute('name');
    const destination=element.closest<HTMLElement>('[data-workspace-page]')?.dataset.workspacePage ?? settingsFieldPage(name) ?? pane?.dataset.pane ?? 'home';
    this.openPage(destination,{after:()=>this.revealTargetOnCurrentPage(element,options)});
  }

  /* ---------------------------------------------------------------------- */
  /* Search                                                                  */
  /* ---------------------------------------------------------------------- */

  private searchTargets = new Map<string, { element: HTMLElement; page: SettingsPageId }>();

  private searchEntries(): SettingsSearchEntry[] {
    const entries: SettingsSearchEntry[] = [];
    this.searchTargets.clear();
    let index = 0;
    for (const element of this.root.querySelectorAll<HTMLElement>("[data-pane] [data-find-label]")) {
      const section = element.closest<HTMLElement>("[data-pane]")!.dataset.pane as SettingsSectionId;
      const id = `s${index++}`;

      const name=element.matches('[name]')?element.getAttribute('name'):element.querySelector('[name]')?.getAttribute('name');
      const page=settingsPage(element.closest<HTMLElement>('[data-workspace-page]')?.dataset.workspacePage ?? settingsFieldPage(name) ?? section);
      this.searchTargets.set(id, { element, page: page.id });
      // Index visible copy, never control values (which may contain credentials or private context).
      const description=Array.from(element.querySelectorAll('small, [data-help]')).filter(node=>node.closest('[data-find-label]')===element).map(node=>node.textContent??'').join(' ').slice(0,2000);
      entries.push({ id, label: element.dataset.findLabel!, section, breadcrumb: settingsBreadcrumb(page.id), description: `${description} ${page.title} ${page.description}`, keywords: element.dataset.find ?? "" });
    }
    for (const control of this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input[name], select[name], textarea[name]')) {
      const pageId=settingsFieldPage(control.name);
      if (!pageId) continue;
      const field=control.closest<HTMLElement>('[data-find-label]');
      if (field && new Set(Array.from(field.querySelectorAll('[name]')).map(node=>node.getAttribute('name'))).size===1) continue;
      const label=control.labels?.[0];
      const labelCopy=(label?.querySelector('span,legend')??label)?.cloneNode(true) as HTMLElement|undefined;
      labelCopy?.querySelectorAll('small,input,select,textarea,button').forEach(node=>node.remove());
      const humanLabel=control.getAttribute('aria-label') ?? labelCopy?.textContent;
      if (!humanLabel?.trim()) continue;
      const page=settingsPage(pageId),id=`s${index++}`;
      this.searchTargets.set(id, { element: control, page: page.id });
      entries.push({id,label:humanLabel.trim().slice(0,160),section:page.section,breadcrumb:settingsBreadcrumb(page.id),description:`${label?.querySelector('small')?.textContent??''} ${page.title} ${page.description}`});
    }
    for (const action of SETTINGS_SEARCH_ACTIONS) {
      const element = this.root.querySelector<HTMLElement>(action.selector);
      if (!element) continue;
      const id = `action:${action.id}`;
      this.searchTargets.set(id, { element, page: action.page });
      entries.push({
        id,
        label: action.label,
        section: settingsPage(action.page).section,
        breadcrumb: settingsBreadcrumb(action.page),
        ...(action.aliases ? { keywords: action.aliases } : {}),
      });
    }
    if (this.voiceMounted) {
      for (const entry of VOICE_SEARCH_ENTRIES) {
        entries.push({ id: `speech:${entry.field}`, label: entry.label, section: "voice", breadcrumb: settingsBreadcrumb("speech"), keywords: entry.keywords });
      }
    }
    return entries;
  }

  private wireSearch(): void {
    const input = this.root.querySelector<HTMLInputElement>("[data-settings-search]")!;
    const results = this.root.querySelector<HTMLElement>("[data-search-results]")!;
    const announcement = this.root.querySelector<HTMLElement>("[data-search-announcement]")!;
    const close = () => { results.hidden = true; announcement.textContent = ""; };
    const rememberSearch = (destination: SettingsPageId) => {
      if (this.page !== destination) {
        this.settingsReturn = { origin: this.page, destination, focus: input };
      }
    };
    const jump = (id: string | undefined) => {
      const voiceEntry=VOICE_SEARCH_ENTRIES.find(entry=>id===`speech:${entry.field}`);
      if (voiceEntry) {
        close();
        this.enteredFromExternalTool = false;
        rememberSearch("speech");
        this.openDestination({ field: `speech:${voiceEntry.field}` });
        return;
      }
      const target = id ? this.searchTargets.get(id) : undefined;
      if (!target) return;
      close();
      this.enteredFromExternalTool = false;
      const prerequisite = searchPrerequisite(target.element);
      if (prerequisite) {
        rememberSearch(settingsFieldPage(prerequisite.field) ?? target.page);
        this.openDestination({ field: prerequisite.field });
        return;
      }
      rememberSearch(target.page);
      this.openPage(target.page, { after: () => this.revealTargetOnCurrentPage(target.element) });
    };
    const render = () => {
      const query = input.value.trim();
      if (!query) { results.replaceChildren(); close(); return; }
      const matches = searchSettings(this.searchEntries(), query);
      announcement.textContent = matches.length ? `${matches.length} setting${matches.length === 1 ? "" : "s"} found. Use Down Arrow to browse results.` : "No settings found.";
      if (matches.length === 0) {
        const empty = document.createElement("p");
        empty.setAttribute("data-search-empty", "");
        empty.textContent = `No setting matches “${query}”.`;
        results.replaceChildren(empty);
      } else {
        results.replaceChildren(...matches.map((match) => {
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.searchResult = match.id;
          button.dataset.section = match.section;
          const label = document.createElement("span");
          label.textContent = match.label;
          const where = document.createElement("span");
          where.textContent = match.breadcrumb ?? SETTINGS_SECTIONS.find((section) => section.id === match.section)?.label ?? "Audio";
          button.append(label, where);
          const target = this.searchTargets.get(match.id)?.element;
          const pane = target?.closest("[data-pane]");
          const hiddenAncestor = target?.parentElement?.closest("[hidden]");
          const prerequisite = searchPrerequisite(target);
          if (prerequisite || target?.matches(":disabled") || (hiddenAncestor && hiddenAncestor !== pane && !hiddenAncestor.hasAttribute("data-pane"))) {
            const note = document.createElement("small");
            note.textContent = prerequisite ? `Go to prerequisite: ${prerequisite.label}` : "Not shown with your current choices";
            button.append(note);
          }
          button.addEventListener("click", () => jump(match.id));
          return button;
        }));
      }
      results.hidden = false;
    };
    input.addEventListener("input", render);
    input.addEventListener("focus", () => { if (input.value.trim()) render(); });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        if (!results.hidden) jump(results.querySelector<HTMLElement>("[data-search-result]")?.dataset.searchResult);
      } else if (event.key === "Escape") {
        if (input.value) { event.preventDefault(); event.stopPropagation(); input.value = ""; render(); }
      } else if (event.key === "ArrowDown") {
        const first = results.querySelector<HTMLElement>("[data-search-result]");
        if (first) { event.preventDefault(); first.focus(); }
      }
    });
    results.addEventListener("keydown", (event) => {
      const items = Array.from(results.querySelectorAll<HTMLElement>("[data-search-result]"));
      const index = items.indexOf(this.root.activeElement as HTMLElement);
      if (event.key === "ArrowDown" && index >= 0) { event.preventDefault(); items[Math.min(items.length - 1, index + 1)]!.focus(); }
      else if (event.key === "ArrowUp" && index >= 0) { event.preventDefault(); if (index === 0) input.focus(); else items[index - 1]!.focus(); }
      else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); input.focus(); close(); }
    });
    this.root.addEventListener("focusin", (event) => {
      if (!(event.target instanceof Node) || !this.root.querySelector("[data-search]")!.contains(event.target)) close();
    });
    this.root.addEventListener("pointerdown", (event) => {
      if (!(event.target instanceof Node) || !this.root.querySelector("[data-search]")!.contains(event.target)) close();
    });
  }

  /* ---------------------------------------------------------------------- */
  /* Text effects reference                                                  */
  /* ---------------------------------------------------------------------- */

  private renderTextEffectCards(): void {
    // The stage's own effect styles, so previews match the novel view.
    const fxStyle = document.createElement("style");
    fxStyle.setAttribute("data-text-fx-css", "");
    fxStyle.textContent = VN_TEXT_EFFECTS_CSS;
    this.root.prepend(fxStyle);
    const guide = this.root.querySelector<HTMLButtonElement>("[data-copy-guide]")!;
    guide.addEventListener("click", () => void this.copyText(TEXT_EFFECT_AUTHOR_GUIDE, guide));
    const presetGuide = this.root.querySelector<HTMLButtonElement>("[data-copy-preset-guide]");
    presetGuide?.addEventListener("click", () => void this.copyText(PRESET_SYNERGY_AUTHOR_GUIDE, presetGuide));
    const list = this.root.querySelector<HTMLElement>("[data-text-fx-list]")!;
    list.replaceChildren(...TEXT_EFFECT_CATALOGUE.map((effect) => {
      const item = document.createElement("li");
      item.dataset.textFxItem = effect.id;
      const header = document.createElement("header");
      const label = document.createElement("b");
      label.textContent = effect.label;
      const kind = document.createElement("small");
      kind.textContent = effect.motion ? (effect.perLetter ? "Moves · per letter" : "Moves") : "Still";
      header.append(label, kind);
      const description = document.createElement("small");
      description.textContent = effect.description;
      const preview = document.createElement("div");
      preview.dataset.textFxPreview = "";
      preview.setAttribute("aria-hidden", "true");
      preview.innerHTML = formatDialogueText(effect.example);
      applyTextEffects(preview);
      const codeRow = document.createElement("div");
      codeRow.dataset.textFxCode = "";
      const code = document.createElement("code");
      code.textContent = effect.example;
      const copy = document.createElement("button");
      copy.type = "button";
      copy.dataset.copyExample = effect.id;
      copy.textContent = "Copy";
      copy.setAttribute("aria-label", `Copy ${effect.label} example`);
      copy.addEventListener("click", () => void this.copyText(effect.example, copy));
      codeRow.append(code, copy);
      item.append(header, description, preview, codeRow);
      return item;
    }));
  }

  private async copyText(text: string, button: HTMLButtonElement): Promise<void> {
    const fallback = this.root.querySelector<HTMLElement>("[data-copy-fallback]")!;
    const original = button.dataset.label ?? button.textContent ?? "";
    button.dataset.label = original;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      fallback.hidden = true;
      button.textContent = "Copied";
      if (this.copyTimer) clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => { button.textContent = original; }, 1500);
    } catch {
      // Hosts without clipboard permission: show the text selected for a manual copy.
      const area = fallback.querySelector("textarea")!;
      area.value = text;
      fallback.hidden = false;
      area.focus();
      area.select();
    }
  }

  private syncTextEffectMode(config: VisualNovelConfig): void {
    const list = this.root.querySelector<HTMLElement>("[data-text-fx-list]")!;
    list.setAttribute("data-vn-text-effects", config.textEffects);
    const tokens = themePreviewTokens(config.themePreset);
    list.style.setProperty("--vn-accent", tokens.accent);
    list.style.setProperty("--vn-text", tokens.text);
    list.style.setProperty("--vn-muted-text", tokens.mutedText);
    list.style.setProperty("--vn-dialogue-bg", tokens.dialogueBg);
    list.style.setProperty("--vn-dialogue-border", tokens.dialogueBorder);
    list.style.setProperty("--vn-font-family", tokens.fontFamily);
  }

  /* ---------------------------------------------------------------------- */
  /* Wiring                                                                  */
  /* ---------------------------------------------------------------------- */

  private control<T extends HTMLElement>(name: string): T {
    const element = this.root.querySelector<T>(`[name="${name}"]`);
    if (!element) throw new Error(`Missing settings control: ${name}`);
    return element;
  }

  private radioValue(name: string): string {
    const checked = this.root.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`);
    return checked?.value ?? "";
  }

  private setRadio(name: string, value: string): void {
    for (const radio of this.root.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)) {
      radio.checked = radio.value === value;
    }
  }

  private isAdvanced(name: string): name is AdvancedKey {
    return (ADVANCED_KEYS as readonly string[]).includes(name);
  }

  private wire(): void {
    // Everyday controls save the moment they change; Advanced keys become drafts until Apply.
    this.form.addEventListener("change", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;
      if (this.isAdvanced(target.name)) { this.markDraft(target.name); return; }
      this.handleLiveChange(target);
    });
    this.form.addEventListener("input", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      if (this.isAdvanced(target.name)) { this.markDraft(target.name); return; }
      // Sliders and number fields preview while dragging or typing; the save happens on change.
      if (target.name === "bgmVolume" || target.name === "sfxVolume" || target.name === "ambientVolume") this.updateVolumeLabels();
      if (target.name === "textSpeed") this.restartSample();
      if (target.name === "textScale") {
        const val = clamp(Number(target.value), TEXT_SCALE_MIN, TEXT_SCALE_MAX, this.config.textScale);
        this.root.querySelector<HTMLElement>("[data-sample-stage]")?.style.setProperty("--sample-scale", String(val));
        const miniP = this.root.querySelector<HTMLElement>("[data-mini-caption-preview] p");
        if (miniP) miniP.style.fontSize = `calc(13px * ${val})`;
      }
    });
    const presetPicker = this.root.querySelector<HTMLSelectElement>("[data-presentation-preset]")!;
    const presetDescription = this.root.querySelector<HTMLElement>("[data-presentation-description]")!;
    const undoPreset = this.root.querySelector<HTMLButtonElement>("[data-presentation-undo]")!;
    const selectedPreset = () => READER_PRESENTATION_PRESETS[presetPicker.selectedIndex] ?? READER_PRESENTATION_PRESETS[0];
    const describePreset = () => {
      const preset = selectedPreset();
      const camera = preset.camera ? (preset.intensity === "gentle" ? "Gentle drift" : "Cinematic") : "Off (Gentle drift if re-enabled)";
      presetDescription.textContent = `Camera: ${camera}. Atmospheric lighting: ${preset.lighting ? "On" : "Off"}. Bond banners: ${preset.banners ? "On" : "Off"}.`;
    };
    const savePresentation = (readerPreferences: ReaderPreferences) => {
      const preferences = normalizeReaderPreferences(readerPreferences);
      this.config = { ...this.config, readerPreferences: preferences };
      this.syncEveryday(this.config);
      this.save({ readerPreferences: preferences });
    };
    presetPicker.addEventListener("change", describePreset);
    describePreset();
    this.root.querySelector("[data-presentation-apply]")?.addEventListener("click", () => {
      const applied = readerPresentationPatch(selectedPreset());
      const current = this.config.readerPreferences;
      this.presentationUndo = { previous: {
        virtualCameraEnabled: current.virtualCameraEnabled,
        cameraMotionIntensity: current.cameraMotionIntensity,
        atmosphericLighting: current.atmosphericLighting,
        confidantCutInsEnabled: current.confidantCutInsEnabled,
      }, applied };
      undoPreset.hidden = false;
      savePresentation({ ...current, ...applied });
    });
    undoPreset.addEventListener("click", () => {
      if (!this.presentationUndo) return;
      const { previous, applied } = this.presentationUndo;
      const current = this.config.readerPreferences;
      const restored = { ...current };
      // Keep any controls the player changed independently after applying the preset.
      if (current.virtualCameraEnabled === applied.virtualCameraEnabled) restored.virtualCameraEnabled = previous.virtualCameraEnabled;
      if (current.cameraMotionIntensity === applied.cameraMotionIntensity) restored.cameraMotionIntensity = previous.cameraMotionIntensity;
      if (current.atmosphericLighting === applied.atmosphericLighting) restored.atmosphericLighting = previous.atmosphericLighting;
      if (current.confidantCutInsEnabled === applied.confidantCutInsEnabled) restored.confidantCutInsEnabled = previous.confidantCutInsEnabled;
      delete this.presentationUndo;
      undoPreset.hidden = true;
      this.root.querySelector<HTMLButtonElement>("[data-presentation-apply]")?.focus();
      savePresentation(restored);
    });
    // "Random" clears the NovelAI seed and saves (an explicit null overrides a stored seed).
    this.root.querySelector<HTMLButtonElement>("[data-novelai-random-seed]")?.addEventListener("click", () => {
      const seed = this.control<HTMLInputElement>("novelAiSeed");
      seed.value = "";
      this.handleLiveChange(seed);
    });
    this.root.querySelector<HTMLInputElement>("[data-ai-token-budget-slider]")?.addEventListener("input", (event) => {
      const slider = event.currentTarget as HTMLInputElement;
      const numeric = this.control<HTMLInputElement>("aiTokenBudget");
      numeric.value = slider.value;
    });
    this.root.querySelector<HTMLInputElement>("[data-ai-token-budget-slider]")?.addEventListener("change", () => {
      this.handleLiveChange(this.control<HTMLInputElement>("aiTokenBudget"));
    });
    this.root.querySelector<HTMLButtonElement>("[data-lora-add]")?.addEventListener("click", () => {
      const current = [...(this.config.imageLoras ?? [])];
      if (current.length >= 3) return;
      current.push({ path: "", scale: 1 });
      this.renderSettingsLoras(current);
    });
    // Setup-card copies of shared choices live outside the form.
    this.root.querySelector("[data-setup]")!.addEventListener("change", (event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) this.handleLiveChange(target);
    });

    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.applyAdvanced();
    });
    this.root.querySelector<HTMLButtonElement>("[data-save-system-one-key]")?.addEventListener("click", () => {
      const field = this.control<HTMLInputElement>("systemOneApiKey");
      const key = field.value.trim();
      if (!key) { this.setSystemOneKeyStatus(false, "Enter a key first."); return; }
      this.setSystemOneKeyStatus(false, "Saving key…");
      this.options.onSaveSystemOneKey?.(key);
      field.value = "";
    });
    this.root.querySelector<HTMLButtonElement>("[data-clear-system-one-key]")?.addEventListener("click", () => {
      this.setSystemOneKeyStatus(false, "Removing key…");
      this.options.onClearSystemOneKey?.();
      this.control<HTMLInputElement>("systemOneApiKey").value = "";
    });
    this.form.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        this.applyAdvanced();
      }
    });

    for (const button of this.root.querySelectorAll("[data-open-preview]")) {
      button.addEventListener("click", () => this.options.onOpenPreview());
    }
    for (const button of this.root.querySelectorAll("[data-refresh-connections]")) {
      button.addEventListener("click", () => {
        for (const kind of ["planner", "image"] as const) {
          this.setConnectionCatalog(kind, { status: "loading", options: this.connectionStates[kind].options });
        }
        this.options.onRefreshConnections();
      });
    }
    const focusSetup = () => {
      this.root.querySelector<HTMLElement>("[data-setup]")?.scrollIntoView({ block: "start" });
      this.control<HTMLSelectElement>("setupParserConnectionId").focus({ preventScroll: true });
    };
    this.root.querySelector("[data-start-setup]")?.addEventListener("click", () => {
      this.openPage("reset", { after: focusSetup });
    });
    this.root.querySelector("[data-skip-setup]")?.addEventListener("click", () => {
      this.setSetupDone(true);
      this.control<HTMLInputElement>("enabled").focus({ preventScroll: true });
    });
    this.root.querySelector("[data-setup-done]")?.addEventListener("click", () => {
      this.setSetupDone(true);
      this.root.querySelector<HTMLButtonElement>("[data-show-setup]")?.focus({ preventScroll: true });
    });
    this.root.querySelector("[data-show-setup]")?.addEventListener("click", () => {
      this.setSetupDone(false);
      focusSetup();
    });
    this.root.querySelector("[data-sample-replay]")?.addEventListener("click", () => this.restartSample());

    // Sound.
    for (const button of this.root.querySelectorAll("[data-scan-audio]")) {
      button.addEventListener("click", async () => {
        const dir = this.control<HTMLInputElement>("audioDirectory").value.trim();
        this.setAudioStatus("Checking the music folder…");
        try {
          const result = await this.options.onScanAudio?.(dir);
          if (result && typeof result === "object" && "bgmCount" in result) this.setAudioLibrary(result);
        } catch (error) {
          this.setAudioStatus(error instanceof Error ? error.message : String(error));
        }
      });
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-import-audio]")) {
      if (!this.options.onImportAudio) button.disabled = true;
      button.addEventListener("click", () => {
        if (!this.options.onImportAudio) return;
        const picker = document.createElement("input");
        picker.type = "file";
        picker.multiple = true;
        picker.setAttribute("webkitdirectory", "");
        picker.addEventListener("change", () => {
          const files = picker.files ? Array.from(picker.files) : [];
          if (files.length === 0) return;
          void this.options.onImportAudio?.(files);
        });
        picker.click();
      });
    }

    for (const btn of this.root.querySelectorAll<HTMLButtonElement>("[data-open-folio]")) {
      btn.addEventListener("click", () => {
        this.host.dispatchEvent(new CustomEvent("lumiglyphics:open-folio", { bubbles: true, composed: true }));
      });
    }
    for (const btn of this.root.querySelectorAll<HTMLButtonElement>("[data-open-world-lens]")) {
      btn.addEventListener("click", () => {
        this.host.dispatchEvent(new CustomEvent("lumiglyphics:open-world-lens", { bubbles: true, composed: true }));
      });
    }
    for (const cleanupLoreBtn of this.root.querySelectorAll<HTMLButtonElement>("[data-cleanup-lore], [data-cleanup-lore-home]")) {
      cleanupLoreBtn.addEventListener("click", () => {
        for (const status of this.root.querySelectorAll<HTMLElement>("[data-cleanup-lore-status]")) {
          status.textContent = "Scanning active chat branch for dangling lore…";
        }
        cleanupLoreBtn.disabled = true;
        this.options.onCleanupChatLore?.();
      });
    }

    // Reset is destructive, so it needs a second confirming click within four seconds.
    const resetButton = this.root.querySelector<HTMLButtonElement>("[data-reset]")!;
    resetButton.addEventListener("click", () => {
      if (!resetButton.hasAttribute("data-confirming")) {
        resetButton.setAttribute("data-confirming", "");
        resetButton.textContent = "Confirm reset?";
        this.setStatus("Choose Confirm reset? to return every setting to its default. Presets and the music folder stay.", "dirty");
        if (this.resetTimer) clearTimeout(this.resetTimer);
        this.resetTimer = setTimeout(() => {
          resetButton.removeAttribute("data-confirming");
          resetButton.textContent = "Reset defaults";
          this.refreshStatus();
        }, 4000);
        return;
      }
      if (this.resetTimer) clearTimeout(this.resetTimer);
      resetButton.removeAttribute("data-confirming");
      resetButton.textContent = "Reset defaults";
      this.pendingEverydayFields = {};
      this.pendingAdvanced.clear();this.advancedSaveRequestId=undefined;this.advancedSaveUnconfirmed=false;
      const patch = resetPatch(this.config);
      this.drafts.clear();
      this.refreshStatus();
      this.save(patch, "Defaults restored.");
      this.syncFromConfig(patch);
    });

    const transferStatus = this.root.querySelector<HTMLElement>("[data-settings-transfer-status]");
    const exportSettingsButton = this.root.querySelector<HTMLButtonElement>("[data-export-settings]");
    const exportPrivateBackupButton = this.root.querySelector<HTMLButtonElement>("[data-export-private-backup]");
    const importSettingsButton = this.root.querySelector<HTMLButtonElement>("[data-import-settings]");
    const importSettingsInput = this.root.querySelector<HTMLInputElement>("[data-import-settings-file]");
    const runSettingsExport = (mode: SettingsExportMode) => {
      const prepared = prepareSettingsExport(this.config, { mode });
      if (!prepared.ok) {
        if (transferStatus) transferStatus.textContent = prepared.error;
        this.setStatus(prepared.error, "error");
        return;
      }
      const blob = new Blob([prepared.json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = prepared.filename;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (transferStatus) {
        transferStatus.textContent = mode === "share"
          ? `Shared settings exported (${prepared.bytes.toLocaleString("en-US")} bytes). Provider parameters, connections, custom prompts, CSS, and free-text fields were omitted.`
          : `Private backup exported (${prepared.bytes.toLocaleString("en-US")} bytes). Keep this file private: custom prompts, CSS, regex, and raw parameters may contain sensitive text.`;
      }
    };
    if (exportSettingsButton) {
      exportSettingsButton.addEventListener("click", () => runSettingsExport("share"));
    }
    if (exportPrivateBackupButton) {
      exportPrivateBackupButton.addEventListener("click", () => runSettingsExport("backup"));
    }
    if (importSettingsButton && importSettingsInput) {
      importSettingsButton.addEventListener("click", () => {
        importSettingsInput.click();
      });
      importSettingsInput.addEventListener("change", () => {
        const file = importSettingsInput.files?.[0];
        importSettingsInput.value = "";
        if (!file) return;
        if (file.size > MAX_SETTINGS_IMPORT_BYTES) {
          const msg = `Settings file is ${file.size.toLocaleString("en-US")} bytes, exceeding the ${MAX_SETTINGS_IMPORT_BYTES.toLocaleString("en-US")}-byte (256 KiB) import limit.`;
          if (transferStatus) transferStatus.textContent = msg;
          this.setStatus(msg, "error");
          return;
        }
        void file.text().then((raw) => {
          const parsed = parseSettingsImport(raw, this.config);
          if (!parsed.ok) {
            if (transferStatus) transferStatus.textContent = parsed.error;
            this.setStatus(parsed.error, "error");
            return;
          }
          this.pendingEverydayFields = {};
          this.pendingAdvanced.clear();
          this.advancedSaveRequestId = undefined;
          this.advancedSaveUnconfirmed = false;
          this.drafts.clear();
          this.refreshStatus();
          this.save(parsed.config, "Imported settings saved.");
          this.syncFromConfig(parsed.config);
          if (transferStatus) {
            const scopeLabel = parsed.mode === "share" ? "Shared settings" : "Private backup";
            const summary = parsed.changedCategories.length > 0 ? ` Updated: ${parsed.changedCategories.join(", ")}.` : "";
            const omitted = parsed.omittedFields.length > 0 ? ` Omitted ${parsed.omittedFields.length} non-shareable field(s).` : "";
            transferStatus.textContent = `${scopeLabel} applied and saved.${summary}${omitted}`;
          }
        }).catch(() => {
          const msg = "Unable to read the selected settings file.";
          if (transferStatus) transferStatus.textContent = msg;
          this.setStatus(msg, "error");
        });
      });
    }

    
    const profileSelect = this.control<HTMLSelectElement>("activeSystemPromptProfileId");
    const profileName = this.control<HTMLInputElement>("systemPromptProfileName");
    profileSelect.addEventListener("change", () => {
      const selectedId = profileSelect.value;
      this.markDraft("activeSystemPromptProfileId");
      const profile = this.systemPromptProfiles[selectedId];
      if (profile && selectedId !== "master-director") {
        this.control<HTMLTextAreaElement>("customPlannerInstructions").value = profile.plannerPrompt ?? "";
        this.control<HTMLTextAreaElement>("referencePromptOverride").value = profile.referencePrompt ?? "";
        this.control<HTMLTextAreaElement>("characterDnaPromptOverride").value = profile.characterDnaPrompt ?? "";
        this.control<HTMLTextAreaElement>("promptEngineerOverride").value = profile.promptEngineerPrompt ?? "";
        this.control<HTMLTextAreaElement>("promptSynthesizerOverride").value = profile.promptSynthesizerPrompt ?? "";
        this.control<HTMLTextAreaElement>("characterDnaPolishOverride").value = profile.characterDnaPolishPrompt ?? "";
        this.control<HTMLTextAreaElement>("locationDnaPromptOverride").value = profile.locationDnaPrompt ?? "";
        this.control<HTMLTextAreaElement>("itemDnaPromptOverride").value = profile.itemDnaPrompt ?? "";
        this.control<HTMLTextAreaElement>("documentComposerOverride").value = profile.documentComposerPrompt ?? "";
        this.control<HTMLTextAreaElement>("narrativeDirectorPromptOverride").value = profile.narrativeDirectorPrompt ?? "";
        this.control<HTMLTextAreaElement>("framingDirectorPromptOverride").value = profile.framingDirectorPrompt ?? "";
        profileName.value = profile.name;
      } else {
        this.control<HTMLTextAreaElement>("customPlannerInstructions").value = "";
        this.control<HTMLTextAreaElement>("referencePromptOverride").value = "";
        this.control<HTMLTextAreaElement>("characterDnaPromptOverride").value = "";
        this.control<HTMLTextAreaElement>("promptEngineerOverride").value = "";
        this.control<HTMLTextAreaElement>("promptSynthesizerOverride").value = "";
        this.control<HTMLTextAreaElement>("characterDnaPolishOverride").value = "";
        this.control<HTMLTextAreaElement>("locationDnaPromptOverride").value = "";
        this.control<HTMLTextAreaElement>("itemDnaPromptOverride").value = "";
        this.control<HTMLTextAreaElement>("documentComposerOverride").value = "";
        this.control<HTMLTextAreaElement>("narrativeDirectorPromptOverride").value = "";
        this.control<HTMLTextAreaElement>("framingDirectorPromptOverride").value = "";
        profileName.value = "";
      }
      this.markDraft("customPlannerInstructions");
      this.markDraft("referencePromptOverride");
      this.markDraft("characterDnaPromptOverride");
      this.markDraft("promptEngineerOverride");
      this.markDraft("promptSynthesizerOverride");
      this.markDraft("characterDnaPolishOverride");
      this.markDraft("locationDnaPromptOverride");
      this.markDraft("itemDnaPromptOverride");
      this.markDraft("documentComposerOverride");
      this.markDraft("narrativeDirectorPromptOverride");
      this.markDraft("framingDirectorPromptOverride");
    });

    this.root.querySelector("[data-system-prompt-profile-save]")?.addEventListener("click", () => {
      const name = profileName.value.trim();
      if (!name) {
        this.setStatus("Give the profile a name first.", "error");
        return;
      }
      const customPlannerInstructions = this.control<HTMLTextAreaElement>("customPlannerInstructions").value;
      const referencePromptOverride = this.control<HTMLTextAreaElement>("referencePromptOverride").value;
      const characterDnaPromptOverride = this.control<HTMLTextAreaElement>("characterDnaPromptOverride").value;
      const promptEngineerOverride = this.control<HTMLTextAreaElement>("promptEngineerOverride").value;
      const promptSynthesizerOverride = this.control<HTMLTextAreaElement>("promptSynthesizerOverride").value;
      const characterDnaPolishOverride = this.control<HTMLTextAreaElement>("characterDnaPolishOverride").value;
      const locationDnaPromptOverride = this.control<HTMLTextAreaElement>("locationDnaPromptOverride").value;
      const itemDnaPromptOverride = this.control<HTMLTextAreaElement>("itemDnaPromptOverride").value;
      const documentComposerOverride = this.control<HTMLTextAreaElement>("documentComposerOverride").value;
      const narrativeDirectorPromptOverride = this.control<HTMLTextAreaElement>("narrativeDirectorPromptOverride").value;
      const framingDirectorPromptOverride = this.control<HTMLTextAreaElement>("framingDirectorPromptOverride").value;

      const existingKey = Object.keys(this.systemPromptProfiles).find(k => this.systemPromptProfiles[k]?.name.toLowerCase() === name.toLowerCase());
      const id = existingKey ?? `profile-${createUiId()}`;
      this.systemPromptProfiles[id] = {
        id,
        name,
        plannerPrompt: customPlannerInstructions,
        referencePrompt: referencePromptOverride,
        characterDnaPrompt: characterDnaPromptOverride,
        promptEngineerPrompt: promptEngineerOverride,
        promptSynthesizerPrompt: promptSynthesizerOverride,
        characterDnaPolishPrompt: characterDnaPolishOverride,
        locationDnaPrompt: locationDnaPromptOverride,
        itemDnaPrompt: itemDnaPromptOverride,
        documentComposerPrompt: documentComposerOverride,
        narrativeDirectorPrompt: narrativeDirectorPromptOverride,
        framingDirectorPrompt: framingDirectorPromptOverride,
      };
      profileSelect.value = id;
      this.markDraft("activeSystemPromptProfileId");
      this.renderSystemPromptProfileOptions(id);
      this.save({
        systemPromptProfiles: { ...this.systemPromptProfiles },
        activeSystemPromptProfileId: id,
        customPlannerInstructions,
        referencePromptOverride,
        characterDnaPromptOverride,
        promptEngineerOverride,
        promptSynthesizerOverride,
        characterDnaPolishOverride,
        locationDnaPromptOverride,
        itemDnaPromptOverride,
        documentComposerOverride,
        narrativeDirectorPromptOverride,
        framingDirectorPromptOverride,
      }, `Brain profile “${name}” ${existingKey ? "updated" : "saved"}.`);
    });

    this.root.querySelector("[data-system-prompt-profile-delete]")?.addEventListener("click", () => {
      const selectedId = profileSelect.value;
      if (selectedId === "master-director") {
        this.setStatus("Default Master Brain cannot be deleted.", "error");
        return;
      }
      const existing = this.systemPromptProfiles[selectedId];
      if (!existing) return;
      delete this.systemPromptProfiles[selectedId];
      profileSelect.value = "master-director";
      this.markDraft("activeSystemPromptProfileId");
      this.renderSystemPromptProfileOptions("master-director");
      this.save({
        systemPromptProfiles: { ...this.systemPromptProfiles },
        activeSystemPromptProfileId: "master-director"
      }, `Brain profile “${existing.name}” deleted.`);
    });

    // Prompt presets keep their immediate save: they are a small library, not a draft.
    const presetSelect = this.control<HTMLSelectElement>("promptPresetSelect");
    const presetName = this.control<HTMLInputElement>("promptPresetName");
    this.root.querySelectorAll<HTMLButtonElement>("[data-style-category-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const next = (tab.dataset.styleCategoryTab ?? "all") as typeof this.styleCategoryFilter;
        if (this.styleCategoryFilter === next) return;
        this.styleCategoryFilter = next;
        this.root.querySelectorAll<HTMLButtonElement>("[data-style-category-tab]").forEach((btn) => {
          btn.setAttribute("aria-selected", String(btn.dataset.styleCategoryTab === next));
        });
        this.renderPromptPresetOptions(presetSelect.value);
      });
    });

    // Live typography preview cards: clicking a card selects & saves that font immediately.
    this.root.querySelectorAll<HTMLButtonElement>("[data-typography-card]").forEach((card) => {
      card.addEventListener("click", () => {
        const id = card.dataset.typographyCard;
        if (!id) return;
        const select = this.control<HTMLSelectElement>("readerTypography");
        if (select.value !== id) {
          select.value = id;
          select.dispatchEvent(new Event("change", { bubbles: true }));
        }
        this.syncTypographyPreviewCards(id);
      });
    });

    // Built-in procedural soundscape & foley audition controls (100% offline Web Audio).
    const syncAuditionButtons = () => {
      this.root.querySelectorAll<HTMLButtonElement>("[data-audition-ambient]").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(btn.dataset.auditionAmbient === this.activeAuditionAmbient));
      });
    };
    this.root.querySelectorAll<HTMLButtonElement>("[data-audition-ambient]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = btn.dataset.auditionAmbient ?? "";
        if (!preset) return;
        if (this.activeAuditionAmbient === preset) {
          this.activeAuditionAmbient = null;
          this.audioAuditionSynth.stop();
        } else {
          this.activeAuditionAmbient = preset;
          this.audioAuditionSynth.setEnabled(true);
          this.audioAuditionSynth.setVolume(Number(this.control<HTMLInputElement>("ambientVolume").value) || 0.45);
          this.audioAuditionSynth.setAtmosphere(preset, { indoor: false });
        }
        syncAuditionButtons();
      });
    });
    this.root.querySelector("[data-audition-ambient-stop]")?.addEventListener("click", () => {
      this.activeAuditionAmbient = null;
      this.audioAuditionSynth.stop();
      syncAuditionButtons();
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-audition-foley]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kind = btn.dataset.auditionFoley as FoleyKind | undefined;
        if (!kind) return;
        this.audioAuditionSynth.setEnabled(true);
        const sfxVol = Number(this.control<HTMLInputElement>("sfxVolume").value);
        this.audioAuditionSynth.playFoley(kind, Number.isFinite(sfxVol) && sfxVol > 0 ? sfxVol : 0.8);
      });
    });
    presetSelect.addEventListener("change", () => {
      this.control<HTMLInputElement>("selectedSharedStyleId").value=presetSelect.value;
      this.markDraft("selectedSharedStyleId");
      const preset = this.promptPresets.find((candidate) => candidate.id === presetSelect.value) ?? BUILTIN_SHARED_STYLES.find(candidate => candidate.id === presetSelect.value);
      if (!preset) {
        presetName.value = "";
        const description = this.root.querySelector<HTMLElement>("[data-style-description]");
        if (description) description.textContent = "Custom wording. Edit the fields, then Apply.";
        return;
      }
      const fields = applySharedStyle(preset, this.control<HTMLTextAreaElement>("promptSuffix").value);
      this.control<HTMLTextAreaElement>("promptPrefix").value = fields.promptPrefix;
      this.control<HTMLTextAreaElement>("promptSuffix").value = fields.promptSuffix;
      this.control<HTMLTextAreaElement>("negativePrompt").value = fields.negativePrompt;
      const description = this.root.querySelector<HTMLElement>("[data-style-description]");
      if (description) description.textContent = BUILTIN_SHARED_STYLES.find(s => s.id === preset.id)?.description ?? "Your saved style. Edit the fields, then Apply.";
      presetName.value = preset.name;
      this.markDraft("promptPrefix");
      this.markDraft("promptSuffix");
      this.markDraft("negativePrompt");
    });
    this.root.querySelector("[data-preset-save]")?.addEventListener("click", () => {
      const name = presetName.value.trim();
      if (!name) {
        this.setStatus("Give the preset a name first.", "error");
        return;
      }
      const positive = this.control<HTMLTextAreaElement>("promptPrefix").value;
      const negative = this.control<HTMLTextAreaElement>("negativePrompt").value;
      const suffix = this.control<HTMLTextAreaElement>("promptSuffix").value;
      const existing = this.promptPresets.find((candidate) => candidate.name.toLowerCase() === name.toLowerCase());
      let id: string;
      if (existing) {
        existing.name = name;
        existing.positive = positive;
        existing.suffix = suffix;
        existing.negative = negative;
        id = existing.id;
      } else {
        id = `preset-${createUiId()}`;
        this.promptPresets.push({ id, name, positive, suffix, negative });
      }
      this.control<HTMLInputElement>("selectedSharedStyleId").value=id;
      this.markDraft("selectedSharedStyleId");
      this.renderPromptPresetOptions(id);
      this.save({ promptPresets: this.promptPresets.map((preset) => ({ ...preset })) }, `Preset “${name}” ${existing ? "updated" : "saved"}.`);
    });
    this.root.querySelector("[data-preset-delete]")?.addEventListener("click", () => {
      const selected = this.promptPresets.find((candidate) => candidate.id === presetSelect.value);
      if (!selected) {
        this.setStatus("Built-in styles are kept in the library. Save a personal copy to customize or delete it.", "error");
        return;
      }
      this.promptPresets = this.promptPresets.filter((candidate) => candidate.id !== selected.id);
      this.control<HTMLInputElement>("selectedSharedStyleId").value="";
      this.markDraft("selectedSharedStyleId");
      this.renderPromptPresetOptions("");
      presetName.value = "";
      this.save({ promptPresets: this.promptPresets.map((preset) => ({ ...preset })) }, `Preset “${selected.name}” deleted.`);
    });

    // Discard puts every Advanced control back to the last value the host gave us.
    this.root.querySelector("[data-discard]")?.addEventListener("click", () => this.discardAdvanced());
    this.root.querySelector("[data-enable-all-effects]")?.addEventListener("click", () => {
      for (const input of this.root.querySelectorAll<HTMLInputElement>("input[data-scene-effect-id]")) {
        input.checked = true;
      }
      this.save({ disabledSceneEffects: [] });
    });
    this.root.querySelector("[data-disable-all-effects]")?.addEventListener("click", () => {
      const allIds: string[] = [];
      for (const input of this.root.querySelectorAll<HTMLInputElement>("input[data-scene-effect-id]")) {
        input.checked = false;
        if (input.dataset.sceneEffectId) allIds.push(input.dataset.sceneEffectId);
      }
      this.save({ disabledSceneEffects: allIds });
    });

    // A failed validation inside a hidden section must open that section.
    this.form.addEventListener("invalid", (event) => {
      if (event.target instanceof HTMLElement) this.reveal(event.target, { flash: false, focus: false });
    }, true);
  }

  /* ---------------------------------------------------------------------- */
  /* Everyday (immediate) saves                                              */
  /* ---------------------------------------------------------------------- */

  private handleLiveChange(target: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): void {
    const patch = this.livePatchFor(target);
    if (!patch) return;
    const next = { ...this.config, ...patch };
    this.config = next;
    this.syncEveryday(next);
    this.save(patch);
  }

  private livePatchFor(target: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): Partial<VisualNovelConfig> | null {
    const name = target.name;
    const checked = target instanceof HTMLInputElement && target.checked;
    switch (name) {
      case "enabled": return {enabled:checked};
      case "mode": return { mode: target.value === "cyoa" ? "cyoa" : "standard" };
      case "rpgMode": return { rpgMode: normalizeRpgMode(target.value) };
      case "imageGenerationTrigger": return { imageGenerationTrigger: target.value === "scene-change" ? "scene-change" : "per-beat" };
      case "imageReusePolicy": return { imageReusePolicy: target.value === "off" || target.value === "smart-delta" || target.value === "scene-only" ? target.value : "exact" };
      case "fillImageTarget": return { fillImageTarget: checked };
      case "skipMode": return { skipMode: target.value === "all" ? "all" : "read" };
      case "generateChoices": return { generateChoices: checked };
      case "showReplyCost": return { showReplyCost: checked };
      case "showPanelsMenu": return { showPanelsMenu: checked };
      case "stageVisualPropsMode": return { stageVisualPropsMode: target.value === "pill" || target.value === "off" ? target.value : "auto_open" };
      case "characterThoughtsMode": return { characterThoughtsMode: target.value === "hidden" ? "hidden" : "peek" };
      case "autoEnter": return { autoEnter: checked };
      case "referenceAnchoring": return { referenceAnchoring: checked };
      case "setupReviewImages":
      case "reviewImages": return { reviewImages: checked };
      case "dynamicImageTemplates":
        if (checked && !this.config.imageTemplates.some(template => template.enabled)) {
          (target as HTMLInputElement).checked = false;
          this.status.textContent = "Check at least one dynamic template and save your choices first.";
          return null;
        }
        return { dynamicImageTemplates: checked };
      case "imagePromptEngineVersion": return { imagePromptEngineVersion: target.value === "1" ? 1 : 2 };
      case "ideogramPromptMode": return { ideogramPromptMode: target.value as any };
      case "flux3KleinPromptMode": return { flux3KleinPromptMode: target.value as any };
      case "musePromptMode": return { musePromptMode: target.value as any };
      case "imageSafetyChecker": return { imageSafetyChecker: checked };
      case "imagePromptExpansion": return { imagePromptExpansion: checked };
      case "imageSeed": {
        const raw = target.value.trim();
        if (!raw) { target.removeAttribute("aria-invalid"); return { imageSeed: null }; }
        const val = Number(raw);
        if (!Number.isInteger(val) || val < 0) { target.setAttribute("aria-invalid", "true"); return null; }
        target.removeAttribute("aria-invalid");
        return { imageSeed: val };
      }
      case "ideogramMagicPrompt": return { ideogramMagicPrompt: target.value === "ON" || target.value === "AUTO" ? target.value : "OFF" };
      case "ideogramStyleType": return { ideogramStyleType: target.value === "GENERAL" || target.value === "REALISTIC" || target.value === "DESIGN" ? target.value : "AUTO" };
      case "museThinkingLevel": return { museThinkingLevel: target.value === "low" ? "low" : "high" };
      case "recraftStyle": return { recraftStyle: target.value.trim() };
      case "contentFidelityMode": return { contentFidelityMode: target.value === "edge-safe" || target.value === "unfiltered" ? target.value : "standard" };
      case "automaticImagePromptSettings": return {automaticImagePromptSettings:checked};
      case "spatialFrustumEnabled": return { spatialFrustumEnabled: checked };
      case "chromaticLutEnabled": return { chromaticLutEnabled: checked };
      case "optimizeSavedImagesWebp": return { optimizeSavedImagesWebp: checked };
      case "webpQuality": {
        const value = Number(target.value);
        if (!target.value.trim() || !Number.isInteger(value) || value < 70 || value > 100) {
          target.setAttribute("aria-invalid", "true");
          this.status.textContent = "Enter a whole WebP quality from 70 to 100.";
          return null;
        }
        target.removeAttribute("aria-invalid");
        return { webpQuality: value };
      }
      case "mindLedgerEnabled": return { mindLedgerEnabled: checked };
      case "chapterCodexEnabled": return { chapterCodexEnabled: checked };
      case "atlasMiniMapEnabled": return { atlasMiniMapEnabled: checked };
      case "subtextDirectionEnabled": return { subtextDirectionEnabled: checked };
      case "liveRelationshipMatrixEnabled": return { liveRelationshipMatrixEnabled: checked };
      case "transientConditionsEnabled": return { transientConditionsEnabled: checked };
      case "chekhovPropsEnabled": return { chekhovPropsEnabled: checked };
      case "meanwhileCutawaysEnabled": return { meanwhileCutawaysEnabled: checked };
      case "arcPacingSynergyEnabled": return { arcPacingSynergyEnabled: checked };
      case "worldWeatherLightingSynergyEnabled": return { worldWeatherLightingSynergyEnabled: checked };
      case "spatialAcousticsSynergyEnabled": return { spatialAcousticsSynergyEnabled: checked };
      case "stageInventoryPillEnabled": return { stageInventoryPillEnabled: checked };
      case "narrativeDirectorEnabled": return { narrativeDirectorEnabled: checked };
      case "narrativeDirectorMode": return { narrativeDirectorMode: target.value === "ai-assisted" ? "ai-assisted" : "deterministic" };
      case "pictureDirectionMode": {
        const mode = target.value === "off" ? "off" : target.value === "standard" ? "standard" : "enhanced";
        return {
          imageFramingDirector: mode === "enhanced",
          readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, directorAi: mode !== "off" }),
        };
      }
      case "imagePromptSynthesizerMode": return { imagePromptSynthesizerMode: target.value === "batched" || target.value === "per-picture" ? target.value : "off" };
      case "imagePromptBudgetOverride": return {imagePromptBudgetOverride:checked};
      case "aiTokenBudget": {
        const value=Number(target.value);
        if(!target.value.trim()||!Number.isInteger(value)||value<1024||value>65536){target.setAttribute('aria-invalid','true');this.status.textContent='Enter a whole token limit from 1,024 to 65,536.';return null;}
        target.removeAttribute('aria-invalid');
        const slider=this.root.querySelector<HTMLInputElement>('[data-ai-token-budget-slider]');if(slider)slider.value=String(Math.min(32000,Math.max(2000,value)));
        return {aiTokenBudget:value};
      }
      case "imagePromptBudget": {
        const value=Number(target.value);
        if(!target.value.trim()||!Number.isInteger(value)||value<256||value>50000){target.setAttribute('aria-invalid','true');this.status.textContent='Enter a whole character budget from 256 to 50,000.';return null;}
        target.removeAttribute('aria-invalid');return {imagePromptBudget:value};
      }
      case "imageOutputAspectRatio": return { imageOutputAspectRatio: normalizeImageOutputRatio(target.value) };
      case "imageResolutionPreference": {
        const activeModel = this.effectiveImageModel(this.config.imageConnectionId, this.config.imageModel);
        if (isFluxKleinModel(activeModel) && !isFlux3KleinSquareModel(activeModel)) return { imageResolutionPreference: "standard" };
        return { imageResolutionPreference: target.value === "standard" || target.value === "ultra" ? target.value : "high" };
      }
      case "dialogueSafeArea": return { dialogueSafeArea: target.value === "always" ? "always" : target.value === "off" ? "off" : "auto" };
      case "imagePromptDetail": return { imagePromptDetail: target.value === "compact" || target.value === "standard" || target.value === "detailed" ? target.value : "auto" };
      case "documentImageMode": return { documentImageMode: target.value === "auto" ? "auto" : "on-click" };
      case "documentImageConnectionId": return { documentImageConnectionId: target.value.trim() };
      case "documentImageModel": return { documentImageModel: target.value.trim() };
      case "persistentCastArt": return {persistentCastArt:checked};
      case "persistentLocationArt": return {persistentLocationArt:checked};
      case "collectEntityReferences": return { collectEntityReferences: checked };
      case "strictDocumentSensing": return { strictDocumentSensing: checked };
      case "includeSimTrackerContext": return { includeSimTrackerContext: checked };
      case "defaultImageTemplateId": return { defaultImageTemplateId: target.value };
      case "imagePromptFormat": return { imagePromptFormat: target.value === "tags" ? "tags" : "description" };
      case "referenceSource": return { referenceSource: normalizeReferenceSource(target.value) };
      case "themePreset":
      case "setupThemePreset": {
        const preset = normalizeThemePreset(target.value);
        delete this.host.dataset.apertureMode;
        this.host.dataset.vnPreset = preset;
        for (const speechHost of this.root.querySelectorAll<HTMLElement>("[data-speech-mount] > *")) {
          delete speechHost.dataset.apertureMode;
          speechHost.dataset.vnPreset = preset;
        }
        const status = this.root.querySelector<HTMLElement>("[data-aperture-theme-status]");
        if (status) status.textContent = `${THEME_PRESET_LABELS[preset].toUpperCase()} / ACTIVE`;
        return { themePreset: preset };
      }
      case "castMode": return {castMode:checked};
      case "dataSaverMode":return {dataSaverMode:(target as HTMLInputElement).checked};
      case "relationshipTrackerEnabled":return {relationshipTrackerEnabled:checked};
      case "castAbsenceDisplay":return {castAbsenceDisplay:target.value==="dim"?"dim":"hide"};
      case "musicTransitionPolicy":return {musicTransitionPolicy:target.value==="location"?"location":"cue"};
      case "sceneImageFit": return { sceneImageFit: normalizeSceneImageFit(target.value) };
      case "fallbackScenery": return { fallbackScenery: normalizeFallbackScenery(target.value) };
      case "effectIntensity": return { effectIntensity: normalizeEffectIntensity(target.value) };
      case "filmGrain": return { filmGrain: checked };
      case "sceneEffectToggle": {
        const effectId = target.getAttribute("data-scene-effect-id");
        if (effectId) {
          const currentDisabled = new Set(this.config.disabledSceneEffects ?? []);
          if (checked) {
            currentDisabled.delete(effectId);
          } else {
            currentDisabled.add(effectId);
          }
          return { disabledSceneEffects: [...currentDisabled] };
        }
        return null;
      }
      case "textEffects": return { textEffects: normalizeTextEffects(target.value) };
      case "textScaleStep": {
        if (target.value === "custom") { this.showCustom("textScale", true); return null; }
        return { textScale: Number(target.value) };
      }
      case "textScale": return { textScale: clamp(Number(target.value), TEXT_SCALE_MIN, TEXT_SCALE_MAX, DEFAULT_CONFIG.textScale) };
      case "adjustableSheetEnabled": return { readerPreferences: { ...this.config.readerPreferences, adjustableSheetEnabled: checked } };
      case "readerLayout": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, layout: target.value }) };
      case "readerSheetSize": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, sheetSize: target.value, heightRatio: undefined }) };
      case "readerBackgroundOpacity": {
        const opacity = Number(target.value);
        this.host.style.setProperty("--caption-opacity", String(opacity));
        const shell = this.host.closest?.<HTMLElement>("[data-vn-shell]");
        if (shell) shell.style.setProperty("--caption-opacity", String(opacity));
        const out = this.root.querySelector<HTMLElement>("[data-opacity-output]");
        if (out) out.textContent = `${Math.round(opacity * 100)}%`;
        const mini = this.root.querySelector<HTMLElement>("[data-mini-caption-preview]");
        if (mini) mini.style.setProperty("--caption-opacity", String(opacity));
        return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, backgroundOpacity: opacity }) };
      }
      case "readerToolbarOpacity": {
        const opacity = Number(target.value);
        this.host.style.setProperty("--vn-toolbar-opacity", String(opacity));
        const shell = this.host.closest?.<HTMLElement>("[data-vn-shell]");
        if (shell) shell.style.setProperty("--vn-toolbar-opacity", String(opacity));
        const out = this.root.querySelector<HTMLElement>("[data-toolbar-opacity-output]");
        if (out) out.textContent = `${Math.round(opacity * 100)}%`;
        return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, toolbarOpacity: opacity }) };
      }
      case "readerTypography": {
        this.syncTypographyPreviewCards(target.value);
        return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, typography: target.value }) };
      }
      case "readerDialogueStyle": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, dialogueStyle: target.value }) };
      case "typewriterAudio": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, typewriterAudio: target.value }) };
      case "typewriterVolume": {
        const vol = Math.max(0, Math.min(1, parseFloat(target.value) || 0));
        const out = this.root.querySelector<HTMLElement>("[data-typewriter-volume-output]");
        if (out) out.textContent = `${Math.round(vol * 100)}%`;
        return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, typewriterVolume: vol }) };
      }
      case "smartPacing": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, smartPacing: checked }) };
      case "chapterTitleCards": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, chapterTitleCards: checked }) };
      case "atmosphericLighting": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, atmosphericLighting: checked }) };
      case "readabilityScrim": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, readabilityScrim: checked }) };
      case "directorAi": return {
        ...(checked ? {} : { imageFramingDirector: false }),
        readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, directorAi: checked }),
      };
      case "sentimentLighting": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, sentimentLighting: checked }) };
      case "livingAtmosphereEnabled": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, livingAtmosphereEnabled: checked }) };
      case "dramaticIronyLensEnabled": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, dramaticIronyLensEnabled: checked }) };
      case "commuteModeEnabled": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, commuteModeEnabled: checked }) };
      case "smartProseFilter": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, smartProseFilter: checked }) };
      case "smartDialogueExtraction": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, smartDialogueExtraction: checked }) };
      case "smartBeatSegmentation": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, smartBeatSegmentation: checked }) };
      case "cameraMotionIntensity": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, cameraMotionIntensity: target.value }) };
      case "virtualCameraEnabled": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, virtualCameraEnabled: checked }) };
      case "confidantCutInsEnabled": return { readerPreferences: normalizeReaderPreferences({ ...this.config.readerPreferences, confidantCutInsEnabled: checked }) };
      
      case "bgmVolume": return { bgmVolume: clamp(Number(target.value), 0, 1, DEFAULT_CONFIG.bgmVolume) };
      case "sfxVolume": return { sfxVolume: clamp(Number(target.value), 0, 1, DEFAULT_CONFIG.sfxVolume) };
      case "ambientVolume": return { ambientVolume: clamp(Number(target.value), 0, 1, DEFAULT_CONFIG.ambientVolume) };
      case "builtInAudioEnabled": return { builtInAudioEnabled: checked };
      case "imageSource":
      case "setupImageSource":
        return imageSourcePatch(target.value as ImageSource);
      case "parserConnectionId":
      case "setupParserConnectionId":
        return { parserConnectionId: target.value.trim() || null };
      case "plannerReasoning": {
        const v = target.value;
        return { plannerReasoning: v === "inherit" || v === "auto" || v === "low" || v === "medium" || v === "high" ? v : "off" };
      }
      case "sidecarCollection": {
        return { sidecarCollection: normalizeSidecarCollection({ profile: target.value, selected: this.config.sidecarCollection.selected }) };
      }
      case "sidecar-channel": {
        const selected = SIDECAR_OUTPUTS.filter(output => this.root.querySelector<HTMLInputElement>(
          'input[name="sidecar-channel"][value="' + output + '"]',
        )?.checked);
        return { sidecarCollection: normalizeSidecarCollection({ profile: "custom", selected }) };
      }
      case "sidecarConnectionId":
        return { sidecarConnectionId: target.value.trim() || null };
      case "sidecarModel":
        return { sidecarModel: target.value.trim() };
      case "sidecarExecutionMode":
        return { sidecarExecutionMode: target.value === "multi-pass" ? "multi-pass" : "unified" };
      case "sidecarUseForAutofill":
        return { sidecarUseForAutofill: checked };
      case "imageConnectionId":
      case "setupImageConnectionId": {
        const imageConnectionId = target.value.trim() || null;
        const activeModel = this.effectiveImageModel(imageConnectionId, this.config.imageModel);
        if (isFluxKleinModel(activeModel) && !isFlux3KleinSquareModel(activeModel) && this.config.imageResolutionPreference !== "standard") {
          return { imageConnectionId, imageResolutionPreference: "standard" };
        }
        return { imageConnectionId };
      }
      case "textSpeedStep": {
        if (target.value === "custom") { this.showCustom("textSpeed", true); return null; }
        return { textSpeed: Number(target.value) };
      }
      case "textSpeed": return { textSpeed: clamp(Math.round(Number(target.value)), 0, 100, DEFAULT_CONFIG.textSpeed) };
      case "autoPlayStep": {
        if (target.value === "custom") { this.showCustom("autoPlayDelay", true); return null; }
        return { autoPlayDelay: Number(target.value) };
      }
      case "autoPlayDelay": return { autoPlayDelay: clamp(Math.round(Number(target.value)), 500, 10000, DEFAULT_CONFIG.autoPlayDelay) };
      case "budgetPreset": {
        if (target.value === "custom") { this.showCustom("maxImagesPerTurn", true); return null; }
        const preset = BUDGET_PRESETS.find((candidate) => candidate.id === target.value);
        return preset ? { maxImagesPerTurn: preset.value } : null;
      }
      case "maxImagesPerTurn": return { maxImagesPerTurn: clamp(Math.round(Number(target.value)), 0, 12, DEFAULT_CONFIG.maxImagesPerTurn) };
      case "novelAiSteps":
      case "novelAiGuidance":
      case "novelAiSampler":
      case "novelAiSeed":
      case "novelAiResolutionPreset":
      case "novelAiWidth":
      case "novelAiHeight":
        return this.buildNovelAiPatch(target);
      default: return null;
    }
  }

  private buildNovelAiPatch(target: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): Partial<VisualNovelConfig> | null {
    // 1. Everyday onSave merges into the acknowledged host config plus any in-flight
    // pending everyday fields, without overwriting unrelated incoming keys.
    const nextForHost = {
      ...((this.pendingAdvanced.get("imageParameters")?.value as Record<string,unknown> | undefined) ?? this.config.imageParameters ?? {}),
      ...this.pendingEverydayFields,
    };
    const changed = this.applyNovelAiField(target, nextForHost);
    if (changed) {
      this.pendingEverydayFields[changed.key] = changed.value;
    }

    // 2. Rebase or retain Advanced editor draft without wiping or submitting unrelated draft keys.
    const hasDraft = this.drafts.has("imageParameters");
    if (hasDraft) {
      const editorText = this.control<HTMLTextAreaElement>("imageParameters").value;
      try {
        const parsedDraft = jsonObject(editorText, "Image parameters");
        // Valid draft: rebase the everyday field while keeping unrelated draft keys unapplied.
        const rebasedDraft = { ...parsedDraft };
        this.applyNovelAiField(target, rebasedDraft);
        this.control<HTMLTextAreaElement>("imageParameters").value = JSON.stringify(rebasedDraft, null, 2);
      } catch {
        // Invalid draft: retain it completely untouched in the editor.
      }
      // Update the synced baseline to the new host save so the draft remains dirty.
      this.synced.set("imageParameters", JSON.stringify(nextForHost, null, 2));
      this.markDraft("imageParameters");
    } else {
      const formatted = JSON.stringify(nextForHost, null, 2);
      this.control<HTMLTextAreaElement>("imageParameters").value = formatted;
      this.synced.set("imageParameters", formatted);
      this.drafts.delete("imageParameters");
    }
    this.refreshStatus();

    return { imageParameters: nextForHost };
  }

  private applyNovelAiField(
    target: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
    params: Record<string, unknown>,
  ): { key: string; value: unknown } | null {
    switch (target.name) {
      case "novelAiSteps": {
        const val = clamp(Math.round(Number(target.value)), NOVELAI_STEPS_MIN, NOVELAI_STEPS_MAX, NOVELAI_DEFAULT_STEPS);
        params.steps = val;
        return { key: "steps", value: val };
      }
      case "novelAiGuidance": {
        const val = clamp(Number(target.value), NOVELAI_GUIDANCE_MIN, NOVELAI_GUIDANCE_MAX, NOVELAI_DEFAULT_GUIDANCE);
        params.guidance = val;
        return { key: "guidance", value: val };
      }
      case "novelAiSampler": {
        const val = target.value.trim() || NOVELAI_DEFAULT_SAMPLER;
        params.sampler = val;
        return { key: "sampler", value: val };
      }
      case "novelAiSeed": {
        // Empty means random. Send an explicit null: the host merges Cue's
        // parameters over the connection defaults, and Lumiverse stores -1 for
        // "shuffle", which NovelAI rejects. null makes the provider pick a seed.
        const val = parseNovelAiSeed(target.value);
        params.seed = val;
        return { key: "seed", value: val };
      }
      case "novelAiResolutionPreset": {
        if (target.value === "custom") {
          this.showCustom("novelAiDimensions", true);
          if (!params.resolution) {
            const w = snapDimension(Number(this.control<HTMLInputElement>("novelAiWidth").value), 1216);
            const h = snapDimension(Number(this.control<HTMLInputElement>("novelAiHeight").value), 832);
            params.resolution = `${w}x${h}`;
            return { key: "resolution", value: params.resolution };
          }
          return { key: "resolution", value: params.resolution };
        } else {
          this.showCustomQuiet("novelAiDimensions", false);
          const preset = NOVELAI_RESOLUTION_PRESETS.find((p) => p.id === target.value);
          if (preset) {
            params.resolution = preset.resolution;
            this.control<HTMLInputElement>("novelAiWidth").value = String(preset.width);
            this.control<HTMLInputElement>("novelAiHeight").value = String(preset.height);
            return { key: "resolution", value: preset.resolution };
          }
          return null;
        }
      }
      case "novelAiWidth":
      case "novelAiHeight": {
        const w = snapDimension(Number(this.control<HTMLInputElement>("novelAiWidth").value), 1216);
        const h = snapDimension(Number(this.control<HTMLInputElement>("novelAiHeight").value), 832);
        params.resolution = `${w}x${h}`;
        this.control<HTMLInputElement>("novelAiWidth").value = String(w);
        this.control<HTMLInputElement>("novelAiHeight").value = String(h);
        return { key: "resolution", value: params.resolution };
      }
      default:
        return null;
    }
  }

  private syncNovelAiControls(config: VisualNovelConfig, source: ImageSource): void {
    const container = this.root.querySelector<HTMLElement>("[data-novelai-controls]");
    if (!container) return;
    const effective = effectiveImageConnection(this.connectionStates.image, config.imageConnectionId);
    const isNovelAi = source === "generated" && isNovelAiConnection(effective);
    const promptControls = this.root.querySelector<HTMLElement>("[data-novelai-prompt-controls]");
    if (promptControls) promptControls.hidden = !isNovelAi;
    container.hidden = !isNovelAi;
    if (!isNovelAi) return;

    const params = readNovelAiParameters(config.imageParameters);
    this.control<HTMLInputElement>("novelAiSteps").value = String(params.steps);
    this.control<HTMLInputElement>("novelAiGuidance").value = String(params.guidance);

    const samplerSelect = this.control<HTMLSelectElement>("novelAiSampler");
    const samplerOptions = buildNovelAiSamplerOptions(params.sampler);
    samplerSelect.replaceChildren(...samplerOptions.map((opt) => {
      const option = document.createElement("option");
      option.value = opt.value;
      option.textContent = opt.label;
      return option;
    }));
    samplerSelect.value = params.sampler;
    this.control<HTMLInputElement>("novelAiSeed").value = params.seed === null ? "" : String(params.seed);

    this.setRadio("novelAiResolutionPreset", params.preset);
    this.showCustomQuiet("novelAiDimensions", params.preset === "custom");
    this.control<HTMLInputElement>("novelAiWidth").value = String(params.width);
    this.control<HTMLInputElement>("novelAiHeight").value = String(params.height);
  }

  private showCustom(name: string, visible: boolean): void {
    const field = this.root.querySelector<HTMLElement>(`[data-custom="${name}"]`);
    if (!field) return;
    field.hidden = !visible;
    if (visible) this.control<HTMLInputElement>(name).focus();
  }

  private save(patch: Partial<VisualNovelConfig>, savedMessage = "Saved"): void {
    this.pendingSavedMessage = savedMessage;
    const requestId=createUiId();
    this.latestSaveRequestId=requestId;
    if(patch.imageTemplates)this.templateSaveRequestId=requestId;
    if(this.pendingAdvanced.size&&!this.advancedSaveRequestId)this.advancedSaveRequestId=requestId;
    // Set waiting state before dispatch. A local host can confirm inside onSave.
    this.setStatus("Saving…", "saving");
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.pendingSavedMessage = savedMessage;
    // Hosts that do not acknowledge saves still get an honest status line.
    this.saveTimer = setTimeout(() => {
      if(this.pendingAdvanced.size){this.advancedSaveUnconfirmed=true;this.refreshStatus();this.setStatus('Save is unconfirmed. Your draft is kept; retry Apply or wait for confirmation.', 'error');}
      else if (this.status.dataset.kind === "saving") this.setStatus("Sent to Lumiverse. Waiting for confirmation…", "saving");
    }, 5000);
    try {
      this.options.onSave(patch,requestId);
    } catch (error) {
      this.setSaveStatus({kind:'error',error:error instanceof Error?error.message:String(error)},requestId);
    }
  }

  private latestSaveRequestId: string | undefined;
  private templateSaveRequestId:string|undefined;
  private advancedSaveRequestId: string | undefined;
  private pendingSavedMessage = "Saved";
  private pendingEverydayFields: Record<string, unknown> = {};
  private pendingAdvanced=new Map<AdvancedKey,{value:unknown;text:string}>();
  private advancedSaveUnconfirmed=false;

  /** Host acknowledgement of the last save. Optional: older hosts never call it. */
  setSaveStatus(status: SaveStatus, requestId?: string): void {
    if(status.kind==='error'&&requestId!==undefined&&requestId===this.templateSaveRequestId){this.templateEditor.setSaveError(status.error);this.templateSaveRequestId=undefined;}
    // Ignore stale or unrelated acknowledgements while another save owns the draft.
    if(requestId !== (this.pendingAdvanced.size ? this.advancedSaveRequestId : this.latestSaveRequestId)) {
      if(status.kind==='error'&&requestId===this.latestSaveRequestId){
        this.pendingEverydayFields={};
        this.setStatus(`Could not save: ${status.error}. Advanced save is still awaiting confirmation.`, 'error');
      }
      return;
    }
    if (this.saveTimer&&(status.kind==='error'||!this.pendingAdvanced.size)) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    if (status.kind === "saved") {
      if (Object.keys(this.pendingEverydayFields).length > 0||this.pendingAdvanced.size>0) {
        // In-flight edits still pending later echo: keep honest saving status
        this.setStatus("Saving…", "saving");
      } else {
        if(this.drafts.size)this.setStatus(`${this.pendingSavedMessage} ${this.drafts.size} newer change${this.drafts.size===1?' is':'s are'} not applied yet.`, 'dirty');
        else this.setStatus(this.pendingSavedMessage, "saved", 3000);
      }
    } else {
      // Save error: clear pending fields so rejected edits never become phantom state
      this.afterSaveNavigation=null;
      this.pendingEverydayFields = {};
      const retained=this.pendingAdvanced.size>0;this.pendingAdvanced.clear();this.advancedSaveRequestId=undefined;this.advancedSaveUnconfirmed=false;this.refreshStatus();
      this.setStatus(`Could not save: ${status.error}${retained?'. Your advanced draft is kept.':''}`, "error");
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Advanced (draft + Apply)                                                */
  /* ---------------------------------------------------------------------- */

  private markDraft(name: AdvancedKey): void {
    this.afterSaveNavigation=null;
    // A control that reads exactly what the host last gave us is not a draft. This also
    // absorbs the blur-time change event browsers fire after a programmatic value sync.
    if(this.pendingAdvanced.has(name))this.drafts.add(name);
    else if (this.advancedValue(name) === this.synced.get(name)) this.drafts.delete(name);
    else this.drafts.add(name);
    this.refreshStatus();
    if(name==='displayRegexRules')this.refreshDisplayRules();
  }

  private refreshDisplayRules(){
    const field=this.control<HTMLTextAreaElement>('displayRegexRules');
    const result=compileDisplayRules(field.value);
    let feedback=this.root.querySelector<HTMLElement>('[data-display-rules-feedback]');
    if(!feedback){
      feedback=document.createElement('small');feedback.dataset.displayRulesFeedback='';feedback.id='vn-display-rules-feedback';feedback.setAttribute('role','status');feedback.setAttribute('aria-atomic','true');
      field.insertAdjacentElement('afterend',feedback);field.setAttribute('aria-describedby',feedback.id);
    }
    field.setAttribute('aria-invalid',String(result.issues.length>0));
    feedback.style.whiteSpace='pre-line';
    feedback.textContent=result.issues.length?`${result.rules.length} valid rule${result.rules.length===1?'':'s'}. Fix ${result.issues.length} row${result.issues.length===1?'':'s'} before applying.\n${result.issues.slice(0,5).map(issue=>`Line ${issue.line}: ${issue.message}`).join('\n')}${result.issues.length>5?'\nMore invalid rows follow.':''}`:result.rules.length?`${result.rules.length} rule${result.rules.length===1?'':'s'} ready to apply. Syntax checked; patterns have not been run.`:'No custom rules. Dialogue keeps its normal formatting.';
    return result;
  }

  private currentDraftKeys():AdvancedKey[]{return [...this.drafts].filter(key=>settingsFieldPage(key)===this.page);}

  /** Last value written by a host sync, per Advanced control, in the control's own string form. */
  private readonly synced = new Map<AdvancedKey, string>();

  private advancedValue(name: AdvancedKey): string {
    const element = this.control<HTMLInputElement | HTMLTextAreaElement>(name);
    return element instanceof HTMLInputElement && element.type === "checkbox" ? String(element.checked) : element.value;
  }

  private refreshStatus(): void {
    const keys=this.currentDraftKeys();
    const dirty = keys.length > 0;
    const bar = this.root.querySelector<HTMLElement>("[data-draft-bar]")!;
    bar.hidden = !dirty;
    const saving=this.pendingAdvanced.size>0&&!this.advancedSaveUnconfirmed;
    this.root.querySelector<HTMLButtonElement>('[data-apply]')!.disabled=saving;
    this.root.querySelector<HTMLButtonElement>('[data-discard]')!.disabled=saving;
    this.root.querySelector<HTMLElement>("[data-draft-count]")!.textContent =
      `${keys.length} change${keys.length === 1 ? "" : "s"} not applied yet`;
    const impact=Object.entries(DRAFT_IMPACT).filter(([,fields])=>keys.some(key=>(fields as readonly AdvancedKey[]).includes(key))).map(([label])=>label);
    this.root.querySelector<HTMLElement>("[data-draft-impact]")!.textContent =
      impact.length ? `Applies to ${impact.map(label=>label.toLowerCase()).join(" · ")}.` : "";
    // Mark each changed field, and count changes per section for the nav badges.
    const perSection = new Map<string, number>();
    for (const name of ADVANCED_KEYS) {
      const element = this.root.querySelector<HTMLElement>(`[name="${name}"]`);
      const field = element?.closest<HTMLElement>("[data-field], label[data-check], fieldset") ?? null;
      const changed = this.drafts.has(name);
      field?.toggleAttribute("data-dirty", changed);
      if (changed && element) {
        const section = element.closest<HTMLElement>("[data-pane]")?.dataset.pane ?? "advanced";
        perSection.set(section, (perSection.get(section) ?? 0) + 1);
      }
    }
    for (const tab of this.root.querySelectorAll<HTMLElement>("[data-tab]")) {
      const badge = tab.querySelector<HTMLElement>("[data-tab-badge]")!;
      const count = perSection.get(tab.dataset.tab!) ?? 0;
      badge.hidden = count === 0;
      badge.textContent = String(count);
      badge.setAttribute("aria-label", `${count} unapplied`);
    }
    if(this.pendingAdvanced.size&&this.advancedSaveUnconfirmed)this.setStatus('Save is unconfirmed. Your draft is kept; retry Apply or wait for confirmation.','error');
    else if(saving)this.setStatus('Saving advanced settings… You can keep editing.','saving');
    else if (dirty) this.setStatus("Advanced changes are not applied yet.", "dirty");
    else if (this.status.dataset.kind === "dirty") this.setStatus("", "idle");
  }

  private applyAdvanced(): void {
    if(this.pendingAdvanced.size&&!this.advancedSaveUnconfirmed)return;
    const keys=this.currentDraftKeys();
    if (keys.length === 0) {
      this.setStatus("Nothing to apply. Everyday settings save on their own.", "saved", 3000);
      return;
    }
    let patch: Partial<VisualNovelConfig>;
    try {
      const values=this.readAdvanced(keys);
      patch=Object.fromEntries(keys.map(name=>[name,values[name]])) as Partial<VisualNovelConfig>;
      if (Object.prototype.hasOwnProperty.call(patch, "imageModel")) {
        const activeModel = this.effectiveImageModel(this.config.imageConnectionId, String(patch.imageModel ?? ""));
        if (isFluxKleinModel(activeModel) && !isFlux3KleinSquareModel(activeModel) && this.config.imageResolutionPreference !== "standard") {
          patch = { ...patch, imageResolutionPreference: "standard" };
        }
      }
    } catch (error) {
      // Show the field that failed, wherever the user is.
      for (const [name, label] of [["parserParameters", "Story reader parameters"], ["imageParameters", "Image parameters"]] as const) {
        try { if(keys.includes(name))jsonObject(this.control<HTMLTextAreaElement>(name).value, label); }
        catch { this.reveal(this.control<HTMLTextAreaElement>(name)); break; }
      }
      this.setStatus(error instanceof Error ? error.message : String(error), "error");
      return;
    }
    this.pendingEverydayFields = {};
    this.advancedSaveRequestId=undefined;
    this.pendingAdvanced=new Map(keys.map(name=>[name,{value:patch[name],text:this.advancedValue(name)}]));
    this.advancedSaveUnconfirmed=false;
    this.refreshStatus();
    this.save(patch, "Advanced settings applied.");
  }

  private discardAdvanced(): void {
    if(this.pendingAdvanced.size&&!this.advancedSaveUnconfirmed)return;
    this.pendingAdvanced.clear();this.advancedSaveRequestId=undefined;this.advancedSaveUnconfirmed=false;
    const keys=this.currentDraftKeys(),count=keys.length;
    for(const key of keys)this.drafts.delete(key);
    this.syncFromConfig(this.config);
    this.refreshStatus();
    if (count > 0) this.setStatus(`Discarded ${count} change${count === 1 ? "" : "s"}.`, "saved", 3000);
  }

  private readAdvanced(keys:readonly AdvancedKey[]=ADVANCED_KEYS): Partial<VisualNovelConfig> {
    if(keys.includes('displayRegexRules')){
      const result=this.refreshDisplayRules();
      if(result.issues.length){
        const field=this.control<HTMLTextAreaElement>('displayRegexRules'),line=result.issues[0]!.line;
        this.reveal(field);field.focus({preventScroll:true});
        const rows=field.value.split('\n'),start=rows.slice(0,line-1).reduce((sum,row)=>sum+row.length+1,0);
        field.setSelectionRange(start,start+(rows[line-1]?.length??0));
        throw new Error(`Display regex rules: fix line ${line} before applying. Your draft is kept.`);
      }
    }
    return {
      imageModel: this.control<HTMLInputElement>("imageModel").value.trim(),
      imageConcurrency: clamp(Math.round(Number(this.control<HTMLInputElement>("imageConcurrency").value)), 1, 6, DEFAULT_CONFIG.imageConcurrency),
      parserParameters: keys.includes('parserParameters')?jsonObject(this.control<HTMLTextAreaElement>("parserParameters").value, "Story reader parameters"):this.config.parserParameters,
      systemOneMode: this.control<HTMLSelectElement>("systemOneMode").value as VisualNovelConfig["systemOneMode"],
      systemOneApiUrl: this.control<HTMLInputElement>("systemOneApiUrl").value.trim() || DEFAULT_CONFIG.systemOneApiUrl,
      systemOneModel: this.control<HTMLInputElement>("systemOneModel").value.trim() || DEFAULT_CONFIG.systemOneModel,
      imageParameters: keys.includes('imageParameters')?jsonObject(this.control<HTMLTextAreaElement>("imageParameters").value, "Image parameters"):this.config.imageParameters,
      audioDirectory: this.control<HTMLInputElement>("audioDirectory").value.trim(),
      includeRecentMessages: clamp(Math.round(Number(this.control<HTMLInputElement>("includeRecentMessages").value)), 0, 30, DEFAULT_CONFIG.includeRecentMessages),
      includeCharacterContext: this.control<HTMLInputElement>("includeCharacterContext").checked,
      includePersonaContext: this.control<HTMLInputElement>("includePersonaContext").checked,
      includeLorebookContext: this.control<HTMLInputElement>("includeLorebookContext").checked,
      debugLogging: this.control<HTMLInputElement>("debugLogging").checked,
      selectedSharedStyleId: this.control<HTMLInputElement>("selectedSharedStyleId").value,
      promptPrefix: this.control<HTMLTextAreaElement>("promptPrefix").value,
      promptSuffix: this.control<HTMLTextAreaElement>("promptSuffix").value,
      negativePrompt: this.control<HTMLTextAreaElement>("negativePrompt").value,
      novelAiQualityTags: this.control<HTMLInputElement>("novelAiQualityTags").checked,
      novelAiUseDefaultNegative: this.control<HTMLInputElement>("novelAiUseDefaultNegative").checked,
      originalReference: this.control<HTMLInputElement>("originalReference").checked,
      originalCreationName: this.control<HTMLInputElement>("originalCreationName").value.trim(),
      customPlannerInstructions: this.control<HTMLTextAreaElement>("customPlannerInstructions").value,
      referencePromptOverride: this.control<HTMLTextAreaElement>("referencePromptOverride").value,
      characterDnaPromptOverride: this.control<HTMLTextAreaElement>("characterDnaPromptOverride").value,
      characterDnaPolishOverride: this.control<HTMLTextAreaElement>("characterDnaPolishOverride").value,
      locationDnaPromptOverride: this.control<HTMLTextAreaElement>("locationDnaPromptOverride").value,
      itemDnaPromptOverride: this.control<HTMLTextAreaElement>("itemDnaPromptOverride").value,
      documentComposerOverride: this.control<HTMLTextAreaElement>("documentComposerOverride").value,
      promptSynthesizerOverride: this.control<HTMLTextAreaElement>("promptSynthesizerOverride").value,
      promptEngineerOverride: this.control<HTMLTextAreaElement>("promptEngineerOverride").value,
      narrativeDirectorPromptOverride: this.control<HTMLTextAreaElement>("narrativeDirectorPromptOverride").value,
      framingDirectorPromptOverride: this.control<HTMLTextAreaElement>("framingDirectorPromptOverride").value,
      activeSystemPromptProfileId: this.control<HTMLSelectElement>("activeSystemPromptProfileId").value,
      systemPromptProfiles: { ...this.systemPromptProfiles },
      ignoredTags: this.control<HTMLInputElement>("ignoredTags").value,
      displayRegexRules: this.control<HTMLTextAreaElement>("displayRegexRules").value,
      customCss: this.control<HTMLTextAreaElement>("customCss").value,
    };
  }

  /* ---------------------------------------------------------------------- */
  /* Sync from config                                                        */
  /* ---------------------------------------------------------------------- */

  /** Host-driven update. Advanced controls with unapplied drafts keep their draft text. */
  setConfig(config: VisualNovelConfig, requestId?: string): void {
    for(const [name,submitted] of this.pendingAdvanced){
      if(requestId!==undefined&&requestId!==this.advancedSaveRequestId)continue;
      if(JSON.stringify(config[name])!==JSON.stringify(submitted.value))continue;
      this.synced.set(name,submitted.text);
      let matches=this.advancedValue(name)===submitted.text;
      if(!matches&&name==='imageParameters'){
        try{matches=JSON.stringify(jsonObject(this.advancedValue(name),'Image parameters'))===JSON.stringify({...submitted.value as Record<string,unknown>,...this.pendingEverydayFields});}catch{/* Keep invalid or independently edited JSON as a draft. */}
      }
      if(matches)this.drafts.delete(name);else this.drafts.add(name);
      this.pendingAdvanced.delete(name);
    }
    if(!this.pendingAdvanced.size){this.advancedSaveUnconfirmed=false;this.advancedSaveRequestId=undefined;}
    const incoming = config.imageParameters ?? {};
    for (const [k, v] of Object.entries(this.pendingEverydayFields)) {
      if (incoming[k] === v) {
        delete this.pendingEverydayFields[k];
      }
    }
    if (Object.keys(this.pendingEverydayFields).length > 0) {
      this.config = {
        ...config,
        imageParameters: { ...incoming, ...this.pendingEverydayFields },
      };
    } else {
      this.config = config;
      if (this.status.dataset.kind === "saving"&&!this.pendingAdvanced.size) {
        this.setStatus(this.pendingSavedMessage, "saved", 3000);
      }
    }
    this.syncFromConfig(this.config);
    this.refreshStatus();
    if(this.afterSaveNavigation&&!this.pendingAdvanced.size&&!this.currentDraftKeys().length){const next=this.afterSaveNavigation;this.afterSaveNavigation=null;next();}
  }

  private syncFromConfig(config: VisualNovelConfig): void {
    this.control<HTMLSelectElement>("imageOutputAspectRatio").value = config.imageOutputAspectRatio;
    this.control<HTMLSelectElement>("documentImageMode").value = config.documentImageMode === "auto" ? "auto" : "on-click";
    this.control<HTMLSelectElement>("documentImageConnectionId").value = config.documentImageConnectionId ?? "";
    this.control<HTMLInputElement>("documentImageModel").value = config.documentImageModel ?? "";
    this.control<HTMLInputElement>("persistentCastArt").checked = config.persistentCastArt;
    this.control<HTMLInputElement>("persistentLocationArt").checked = config.persistentLocationArt;
    this.control<HTMLInputElement>("collectEntityReferences").checked = config.collectEntityReferences;
    this.control<HTMLInputElement>("strictDocumentSensing").checked = config.strictDocumentSensing;
    this.control<HTMLInputElement>("sidecarModel").value = config.sidecarModel ?? "";
    this.control<HTMLInputElement>("sidecarUseForAutofill").checked = config.sidecarUseForAutofill;
    this.templateEditor.setConfig(config);
    this.presentationRules.setConfig(config);
    this.contextSourcesPanel.setConfig(config.contextSources);
    this.trackerMappingsPanel.setConfig(config.simTrackerMappings);
    this.tooltipSettingsPanel.setConfig(config.tooltips);
    this.syncEveryday(config);
    const set = (name: AdvancedKey, apply: () => void) => {
      if (this.drafts.has(name)) return;
      apply();
      this.synced.set(name, this.advancedValue(name));
    };
    set("imageModel", () => { this.control<HTMLInputElement>("imageModel").value = config.imageModel; });
    set("imageConcurrency", () => { this.control<HTMLInputElement>("imageConcurrency").value = String(config.imageConcurrency); });
    set("parserParameters", () => { this.control<HTMLTextAreaElement>("parserParameters").value = JSON.stringify(config.parserParameters, null, 2); });
    this.control<HTMLSelectElement>("plannerReasoning").value = config.plannerReasoning;
    set("systemOneMode", () => { this.control<HTMLSelectElement>("systemOneMode").value = config.systemOneMode; });
    set("systemOneApiUrl", () => { this.control<HTMLInputElement>("systemOneApiUrl").value = config.systemOneApiUrl; });
    set("systemOneModel", () => { this.control<HTMLInputElement>("systemOneModel").value = config.systemOneModel; });
    set("imageParameters", () => { this.control<HTMLTextAreaElement>("imageParameters").value = JSON.stringify(config.imageParameters, null, 2); });
    this.control<HTMLSelectElement>("castAbsenceDisplay").value=config.castAbsenceDisplay;
    this.control<HTMLSelectElement>("musicTransitionPolicy").value=config.musicTransitionPolicy;
    set("audioDirectory", () => { this.control<HTMLInputElement>("audioDirectory").value = config.audioDirectory; });
    set("includeRecentMessages", () => { this.control<HTMLInputElement>("includeRecentMessages").value = String(config.includeRecentMessages); });
    set("includeCharacterContext", () => { this.control<HTMLInputElement>("includeCharacterContext").checked = config.includeCharacterContext; });
    set("includePersonaContext", () => { this.control<HTMLInputElement>("includePersonaContext").checked = config.includePersonaContext; });
    set("includeLorebookContext", () => { this.control<HTMLInputElement>("includeLorebookContext").checked = config.includeLorebookContext; });
    set("debugLogging", () => { this.control<HTMLInputElement>("debugLogging").checked = config.debugLogging; });
    set("selectedSharedStyleId", () => { this.control<HTMLInputElement>("selectedSharedStyleId").value = restoredSharedStyleId(config); });
    set("promptPrefix", () => { this.control<HTMLTextAreaElement>("promptPrefix").value = config.promptPrefix; });
    set("promptSuffix", () => { this.control<HTMLTextAreaElement>("promptSuffix").value = config.promptSuffix; });
    set("negativePrompt", () => { this.control<HTMLTextAreaElement>("negativePrompt").value = config.negativePrompt; });
    set("novelAiQualityTags", () => { this.control<HTMLInputElement>("novelAiQualityTags").checked = config.novelAiQualityTags; });
    set("novelAiUseDefaultNegative", () => { this.control<HTMLInputElement>("novelAiUseDefaultNegative").checked = config.novelAiUseDefaultNegative; });
    set("originalReference", () => { this.control<HTMLInputElement>("originalReference").checked = config.originalReference; });
    set("originalCreationName", () => { this.control<HTMLInputElement>("originalCreationName").value = config.originalCreationName; });
    set("customPlannerInstructions", () => { this.control<HTMLTextAreaElement>("customPlannerInstructions").value = config.customPlannerInstructions; });
    set("referencePromptOverride", () => { this.control<HTMLTextAreaElement>("referencePromptOverride").value = config.referencePromptOverride ?? ""; });
    set("characterDnaPromptOverride", () => { this.control<HTMLTextAreaElement>("characterDnaPromptOverride").value = config.characterDnaPromptOverride ?? ""; });
    set("characterDnaPolishOverride", () => { this.control<HTMLTextAreaElement>("characterDnaPolishOverride").value = config.characterDnaPolishOverride ?? ""; });
    set("locationDnaPromptOverride", () => { this.control<HTMLTextAreaElement>("locationDnaPromptOverride").value = config.locationDnaPromptOverride ?? ""; });
    set("itemDnaPromptOverride", () => { this.control<HTMLTextAreaElement>("itemDnaPromptOverride").value = config.itemDnaPromptOverride ?? ""; });
    set("documentComposerOverride", () => { this.control<HTMLTextAreaElement>("documentComposerOverride").value = config.documentComposerOverride ?? ""; });
    set("promptSynthesizerOverride", () => { this.control<HTMLTextAreaElement>("promptSynthesizerOverride").value = config.promptSynthesizerOverride ?? ""; });
    set("promptEngineerOverride", () => { this.control<HTMLTextAreaElement>("promptEngineerOverride").value = config.promptEngineerOverride ?? ""; });
    set("narrativeDirectorPromptOverride", () => { this.control<HTMLTextAreaElement>("narrativeDirectorPromptOverride").value = config.narrativeDirectorPromptOverride ?? ""; });
    set("framingDirectorPromptOverride", () => { this.control<HTMLTextAreaElement>("framingDirectorPromptOverride").value = config.framingDirectorPromptOverride ?? ""; });
    this.systemPromptProfiles = { ...(config.systemPromptProfiles ?? {}) };
    set("activeSystemPromptProfileId", () => { this.renderSystemPromptProfileOptions(config.activeSystemPromptProfileId); });
    set("ignoredTags", () => { this.control<HTMLInputElement>("ignoredTags").value = config.ignoredTags; });
    set("displayRegexRules", () => { this.control<HTMLTextAreaElement>("displayRegexRules").value = config.displayRegexRules; });
    this.refreshDisplayRules();
    set("customCss", () => { this.control<HTMLTextAreaElement>("customCss").value = config.customCss; });
    this.promptPresets = config.promptPresets.map((preset) => ({ ...preset }));
    this.renderPromptPresetOptions(this.control<HTMLInputElement>("selectedSharedStyleId").value);
    this.updateImageModelHint();
  }

  private syncEveryday(config: VisualNovelConfig): void {
    const collection = config.sidecarCollection;
    this.control<HTMLSelectElement>("sidecarCollection").value = collection.profile;
    this.control<HTMLSelectElement>("sidecarExecutionMode").value = config.sidecarExecutionMode ?? "unified";
    this.root.querySelector<HTMLElement>("[data-sidecar-channels]")!.hidden = collection.profile !== "custom";
    for (const input of this.root.querySelectorAll<HTMLInputElement>('input[name="sidecar-channel"]')) {
      input.checked = collection.selected.some(output => input.value === output);
    }
    this.root.querySelector<HTMLElement>("[data-sidecar-profile-summary]")!.textContent = collection.selected.length
      ? collection.selected.map(output => SIDECAR_COLLECTION_LABELS[output]).join(", ")
      : "Background model off. Recognized document quotes remain available.";
    this.control<HTMLSelectElement>("imagePromptEngineVersion").value = String(config.imagePromptEngineVersion ?? 2);
    this.control<HTMLSelectElement>("imagePromptSynthesizerMode").value = config.imagePromptSynthesizerMode ?? "off";
    this.control<HTMLSelectElement>("ideogramPromptMode").value = config.ideogramPromptMode ?? "auto";
    this.control<HTMLSelectElement>("flux3KleinPromptMode").value = config.flux3KleinPromptMode ?? "auto";
    this.control<HTMLSelectElement>("musePromptMode").value = config.musePromptMode ?? "auto";
    this.control<HTMLInputElement>("imageSafetyChecker").checked = config.imageSafetyChecker === true;
    this.control<HTMLInputElement>("imagePromptExpansion").checked = config.imagePromptExpansion === true;
    this.control<HTMLInputElement>("imageSeed").value = typeof config.imageSeed === "number" ? String(config.imageSeed) : "";
    this.control<HTMLSelectElement>("ideogramMagicPrompt").value = config.ideogramMagicPrompt ?? "OFF";
    this.control<HTMLSelectElement>("ideogramStyleType").value = config.ideogramStyleType ?? "AUTO";
    this.control<HTMLSelectElement>("museThinkingLevel").value = config.museThinkingLevel ?? "high";
    this.control<HTMLSelectElement>("recraftStyle").value = config.recraftStyle ?? "";
    this.renderSettingsLoras(config.imageLoras ?? []);
    this.control<HTMLSelectElement>("contentFidelityMode").value = config.contentFidelityMode ?? "standard";
    this.syncResolutionPreferenceForModel(config);
    this.control<HTMLSelectElement>("dialogueSafeArea").value = config.dialogueSafeArea ?? "auto";
    this.control<HTMLSelectElement>("imagePromptDetail").value = config.imagePromptDetail ?? "auto";
    this.control<HTMLInputElement>("automaticImagePromptSettings").checked=config.automaticImagePromptSettings;
    this.control<HTMLInputElement>("spatialFrustumEnabled").checked = config.spatialFrustumEnabled !== false;
    this.control<HTMLInputElement>("chromaticLutEnabled").checked = config.chromaticLutEnabled !== false;
    this.control<HTMLInputElement>("optimizeSavedImagesWebp").checked = config.optimizeSavedImagesWebp === true;
    const webpQualityInput = this.control<HTMLInputElement>("webpQuality");
    webpQualityInput.value = String(config.webpQuality ?? 92);
    webpQualityInput.disabled = config.optimizeSavedImagesWebp !== true;
    this.control<HTMLInputElement>("mindLedgerEnabled").checked = config.mindLedgerEnabled !== false;
    this.control<HTMLInputElement>("chapterCodexEnabled").checked = config.chapterCodexEnabled !== false;
    this.control<HTMLInputElement>("atlasMiniMapEnabled").checked = config.atlasMiniMapEnabled !== false;
    this.control<HTMLInputElement>("subtextDirectionEnabled").checked = config.subtextDirectionEnabled !== false;
    this.control<HTMLInputElement>("liveRelationshipMatrixEnabled").checked = config.liveRelationshipMatrixEnabled !== false;
    this.control<HTMLInputElement>("transientConditionsEnabled").checked = config.transientConditionsEnabled !== false;
    this.control<HTMLInputElement>("chekhovPropsEnabled").checked = config.chekhovPropsEnabled !== false;
    this.control<HTMLInputElement>("meanwhileCutawaysEnabled").checked = config.meanwhileCutawaysEnabled !== false;
    this.control<HTMLInputElement>("arcPacingSynergyEnabled").checked = config.arcPacingSynergyEnabled !== false;
    this.control<HTMLInputElement>("worldWeatherLightingSynergyEnabled").checked = config.worldWeatherLightingSynergyEnabled !== false;
    this.control<HTMLInputElement>("spatialAcousticsSynergyEnabled").checked = config.spatialAcousticsSynergyEnabled !== false;
    this.control<HTMLInputElement>("stageInventoryPillEnabled").checked = config.stageInventoryPillEnabled !== false;
    this.control<HTMLInputElement>("narrativeDirectorEnabled").checked = config.narrativeDirectorEnabled === true;
    const directorModeSelect = this.control<HTMLSelectElement>("narrativeDirectorMode");
    directorModeSelect.value = config.narrativeDirectorMode === "ai-assisted" ? "ai-assisted" : "deterministic";
    directorModeSelect.disabled = config.narrativeDirectorEnabled !== true;
    this.control<HTMLInputElement>("aiTokenBudget").value=String(config.aiTokenBudget);
    const aiSlider=this.root.querySelector<HTMLInputElement>('[data-ai-token-budget-slider]');
    if(aiSlider)aiSlider.value=String(Math.min(32000,Math.max(2000,config.aiTokenBudget)));
    this.control<HTMLInputElement>("imagePromptBudgetOverride").checked=config.imagePromptBudgetOverride;
    this.control<HTMLInputElement>("imagePromptBudget").value=String(config.imagePromptBudget);
    this.control<HTMLInputElement>("imagePromptBudget").disabled=!config.imagePromptBudgetOverride;
    this.root.querySelector<HTMLElement>('[data-prompt-budget-field]')!.hidden=!config.imagePromptBudgetOverride;

    this.control<HTMLSelectElement>("mode").value = config.mode;
    this.control<HTMLSelectElement>("rpgMode").value = config.rpgMode;
    const rpgBanner = this.root.querySelector<HTMLElement>("[data-rpg-home-banner]");
    if (rpgBanner) rpgBanner.hidden = config.rpgMode === "off";
    this.control<HTMLSelectElement>("imageGenerationTrigger").value = config.imageGenerationTrigger;
    this.control<HTMLSelectElement>("imageReusePolicy").value = config.imageReusePolicy;
    this.control<HTMLInputElement>("fillImageTarget").checked = config.fillImageTarget;
    this.root.querySelector<HTMLElement>("[data-fill-image-target]")!.hidden = config.imageGenerationTrigger !== "per-beat" || config.maxImagesPerTurn === 0;
    this.control<HTMLSelectElement>("skipMode").value = config.skipMode;
    this.control<HTMLInputElement>("generateChoices").checked = config.generateChoices;
    this.control<HTMLInputElement>("autoEnter").checked = config.autoEnter;
    this.control<HTMLInputElement>("showReplyCost").checked = config.showReplyCost;
    this.control<HTMLInputElement>("showPanelsMenu").checked = config.showPanelsMenu;
    this.control<HTMLSelectElement>("stageVisualPropsMode").value = config.stageVisualPropsMode;
    this.control<HTMLSelectElement>("characterThoughtsMode").value = config.characterThoughtsMode;
    this.control<HTMLInputElement>("referenceAnchoring").checked = config.referenceAnchoring;
    this.control<HTMLInputElement>("reviewImages").checked = config.reviewImages;
    this.control<HTMLInputElement>("setupReviewImages").checked = config.reviewImages;
    const reviewState=this.root.querySelector<HTMLElement>('[data-image-review-state]')!;
    reviewState.textContent=config.reviewImages
      ? "The next image batch waits for your approval in Art Studio."
      : config.dataSaverMode
        ? "Data Saver holds automatic image requests. You can approve individual pictures in Art Studio."
        : "Eligible pictures start automatically. Turn this on to inspect and edit prompts before they generate.";
    this.control<HTMLInputElement>("dynamicImageTemplates").checked = config.dynamicImageTemplates;
    this.control<HTMLInputElement>("includeSimTrackerContext").checked = config.includeSimTrackerContext;
    this.setRadio("referenceSource", config.referenceSource);
    this.root.querySelector<HTMLElement>("[data-reference-source]")!.hidden = !config.referenceAnchoring;

    const speedStep = namedStepFor(TEXT_SPEED_STEPS, config.textSpeed);
    this.setRadio("textSpeedStep", speedStep ? String(speedStep.value) : "custom");
    this.control<HTMLInputElement>("textSpeed").value = String(config.textSpeed);
    this.showCustomQuiet("textSpeed", !speedStep);

    const pauseStep = namedStepFor(AUTO_PLAY_STEPS, config.autoPlayDelay);
    this.setRadio("autoPlayStep", pauseStep ? String(pauseStep.value) : "custom");
    this.control<HTMLInputElement>("autoPlayDelay").value = String(config.autoPlayDelay);
    this.showCustomQuiet("autoPlayDelay", !pauseStep);

    this.setRadio("themePreset", config.themePreset);
    this.setRadio("setupThemePreset", config.themePreset);
    this.setRadio("sceneImageFit", config.sceneImageFit);
    this.control<HTMLSelectElement>("fallbackScenery").value = config.fallbackScenery ?? "auto";
    this.control<HTMLInputElement>("castMode").checked = config.castMode;
    this.control<HTMLInputElement>("dataSaverMode").checked=config.dataSaverMode;
    this.control<HTMLInputElement>("relationshipTrackerEnabled").checked=config.relationshipTrackerEnabled;
    this.setRadio("effectIntensity", config.effectIntensity);
    const grainInput = this.root.querySelector<HTMLInputElement>('input[name="filmGrain"]');
    if (grainInput) grainInput.checked = config.filmGrain !== false;
    const disabledSet = new Set(config.disabledSceneEffects ?? []);
    for (const input of this.root.querySelectorAll<HTMLInputElement>("input[data-scene-effect-id]")) {
      const id = input.dataset.sceneEffectId;
      if (id) input.checked = !disabledSet.has(id);
    }
    this.setRadio("textEffects", config.textEffects);
    this.syncTextEffectMode(config);
    const scaleStep = namedStepFor(TEXT_SCALE_STEPS, config.textScale);
    this.setRadio("textScaleStep", scaleStep ? String(scaleStep.value) : "custom");
    this.control<HTMLInputElement>("textScale").value = String(config.textScale);
    this.control<HTMLInputElement>("adjustableSheetEnabled").checked = config.readerPreferences.adjustableSheetEnabled;
    this.control<HTMLSelectElement>("readerLayout").value = config.readerPreferences.layout;
    this.control<HTMLSelectElement>("readerSheetSize").value = config.readerPreferences.heightRatio === undefined ? config.readerPreferences.sheetSize : "custom";
    this.control<HTMLInputElement>("readerBackgroundOpacity").value = String(config.readerPreferences.backgroundOpacity);
    const opacityOut = this.root.querySelector<HTMLElement>("[data-opacity-output]");
    if (opacityOut) opacityOut.textContent = `${Math.round(config.readerPreferences.backgroundOpacity * 100)}%`;
    const toolbarOpacity = config.readerPreferences.toolbarOpacity ?? 0.86;
    const toolbarOpacityCtrl = this.root.querySelector<HTMLInputElement>('input[name="readerToolbarOpacity"]');
    if (toolbarOpacityCtrl) toolbarOpacityCtrl.value = String(toolbarOpacity);
    const toolbarOpacityOut = this.root.querySelector<HTMLElement>("[data-toolbar-opacity-output]");
    if (toolbarOpacityOut) toolbarOpacityOut.textContent = `${Math.round(toolbarOpacity * 100)}%`;
    const mini = this.root.querySelector<HTMLElement>("[data-mini-caption-preview]");
    if (mini) mini.style.setProperty("--caption-opacity", String(config.readerPreferences.backgroundOpacity));
    this.control<HTMLSelectElement>("readerTypography").value = config.readerPreferences.typography ?? "modern";
    this.syncTypographyPreviewCards(config.readerPreferences.typography ?? "modern");
    const dialogueStyleSelect = this.root.querySelector<HTMLSelectElement>('select[name="readerDialogueStyle"]');
    if (dialogueStyleSelect) dialogueStyleSelect.value = config.readerPreferences.dialogueStyle ?? "preset";
    this.control<HTMLSelectElement>("typewriterAudio").value = config.readerPreferences.typewriterAudio ?? "blip";
    this.control<HTMLInputElement>("typewriterVolume").value = String(config.readerPreferences.typewriterVolume ?? 0.35);
    const twVolOut = this.root.querySelector<HTMLElement>("[data-typewriter-volume-output]");
    if (twVolOut) twVolOut.textContent = `${Math.round((config.readerPreferences.typewriterVolume ?? 0.35) * 100)}%`;
    this.control<HTMLInputElement>("smartPacing").checked = config.readerPreferences.smartPacing !== false;
    this.control<HTMLInputElement>("chapterTitleCards").checked = config.readerPreferences.chapterTitleCards !== false;
    this.control<HTMLInputElement>("atmosphericLighting").checked = config.readerPreferences.atmosphericLighting !== false;
    const scrimCtrl = this.host.querySelector<HTMLInputElement>('input[name="readabilityScrim"]');
    if (scrimCtrl) scrimCtrl.checked = config.readerPreferences.readabilityScrim !== false;
    this.control<HTMLInputElement>("directorAi").checked = config.readerPreferences.directorAi !== false;
    const pictureDirectionSelect = this.root.querySelector<HTMLSelectElement>('select[name="pictureDirectionMode"]');
    if (pictureDirectionSelect) {
      pictureDirectionSelect.value = config.readerPreferences.directorAi === false
        ? "off"
        : config.imageFramingDirector
          ? "enhanced"
          : "standard";
    }
    this.control<HTMLInputElement>("sentimentLighting").checked = config.readerPreferences.sentimentLighting !== false;
    this.control<HTMLInputElement>("livingAtmosphereEnabled").checked = config.readerPreferences.livingAtmosphereEnabled === true;
    this.control<HTMLInputElement>("dramaticIronyLensEnabled").checked = config.readerPreferences.dramaticIronyLensEnabled === true;
    this.control<HTMLInputElement>("commuteModeEnabled").checked = config.readerPreferences.commuteModeEnabled === true;
    this.control<HTMLInputElement>("smartProseFilter").checked = config.readerPreferences.smartProseFilter !== false;
    this.control<HTMLInputElement>("smartDialogueExtraction").checked = config.readerPreferences.smartDialogueExtraction !== false;
    this.control<HTMLInputElement>("smartBeatSegmentation").checked = config.readerPreferences.smartBeatSegmentation !== false;
    this.control<HTMLInputElement>("virtualCameraEnabled").checked = config.readerPreferences.virtualCameraEnabled !== false;
    const cameraIntensity = this.control<HTMLSelectElement>("cameraMotionIntensity");
    cameraIntensity.value = config.readerPreferences.cameraMotionIntensity ?? "full";
    cameraIntensity.disabled = config.readerPreferences.virtualCameraEnabled === false;
    this.control<HTMLInputElement>("confidantCutInsEnabled").checked = config.readerPreferences.confidantCutInsEnabled !== false;
    const themeStatus = this.root.querySelector<HTMLElement>("[data-aperture-theme-status]");
    if (themeStatus) themeStatus.textContent = `${THEME_PRESET_LABELS[config.themePreset].toUpperCase()} / ACTIVE`;
    delete this.host.dataset.apertureMode;
    this.host.dataset.vnPreset = config.themePreset;
    for (const speechHost of this.root.querySelectorAll<HTMLElement>("[data-speech-mount] > *")) {
      delete speechHost.dataset.apertureMode;
      speechHost.dataset.vnPreset = config.themePreset;
    }
    this.showCustomQuiet("textScale", !scaleStep);

    const source = imageSourceFromConfig(config);
    this.setRadio("imageSource", source);
    this.setRadio("setupImageSource", source);
    this.root.querySelector<HTMLElement>("[data-generated-only]")!.hidden = source !== "generated";
    this.root.querySelector<HTMLElement>("[data-generation-inactive]")!.hidden = source === "generated";
    this.control<HTMLInputElement>("enabled").checked=config.enabled;
    this.root.querySelector<HTMLElement>("[data-setup-image-connection]")!.hidden = source !== "generated";

    const budget = budgetPresetFor(config.maxImagesPerTurn);
    this.setRadio("budgetPreset", budget);
    this.control<HTMLInputElement>("maxImagesPerTurn").value = String(config.maxImagesPerTurn);
    this.showCustomQuiet("maxImagesPerTurn", budget === "custom");
    this.root.querySelector<HTMLElement>("[data-budget-help]")!.textContent = config.systemOneMode === "on" && !config.useNativeCardImages
      ? `${config.maxImagesPerTurn > 0 ? `Up to ${config.maxImagesPerTurn} new pictures per reply.` : "No limit on new pictures."} With confident System One expressions, cached pictures can appear on additional paragraphs without using this allowance.`
      : describeBudget(config.maxImagesPerTurn) + (config.fillImageTarget && config.maxImagesPerTurn > 0 && config.imageGenerationTrigger === "per-beat"
        ? " Every visual beat aims for this count when enough passages are available. Reused pictures need fewer new requests."
        : "");

    this.control<HTMLInputElement>("bgmVolume").value = String(config.bgmVolume);
    this.control<HTMLInputElement>("sfxVolume").value = String(config.sfxVolume);
    this.control<HTMLInputElement>("ambientVolume").value = String(config.ambientVolume);
    this.control<HTMLInputElement>("builtInAudioEnabled").checked = config.builtInAudioEnabled;
    this.updateVolumeLabels();

    this.renderConnectionSelects("planner", config.parserConnectionId);
    this.renderConnectionSelects("image", config.imageConnectionId);
    this.syncNovelAiControls(config, source);
    this.updateSummaries(config);
    this.updateSample(config);
    this.updateSidecarPromptPreview(config);
  }

  private updateSidecarPromptPreview(config: VisualNovelConfig): void {
    const pre = this.root.querySelector<HTMLElement>("[data-sidecar-prompt-preview]");
    if (!pre) return;
    const selected = config.sidecarCollection.selected;
    const loreEnabled = config.collectEntityReferences || config.tooltips.enabled;
    const active: string[] = [];
    if (loreEnabled) active.push(...selected);
    if (config.speech.enabled && config.speech.deliveryMode === "gemini-audio-tags" && config.speech.sceneAwareDelivery && !active.includes("speechDirections")) {
      active.push("speechDirections");
    }
    const header = active.length > 0
      ? `Active Sidecar channels: ${JSON.stringify(active)}`
      : "Active Sidecar channels: none (Sidecar background call skipped)";
    const override = (config.referencePromptOverride ?? "").trim();
    const conflict = override && !active.includes("storyDocuments") && /storyDocuments/i.test(override)
      ? "\n⚠ Override mentions storyDocuments while Documents is off; the runtime wraps your override with a strict unselected-key guard.\n"
      : "";
    pre.textContent = `${header}${conflict}\n\n${override || MASTER_LORE_REFERENCE_PROMPT}`;
  }

  private showCustomQuiet(name: string, visible: boolean): void {
    const field = this.root.querySelector<HTMLElement>(`[data-custom="${name}"]`);
    if (field) field.hidden = !visible;
  }

  private updateVolumeLabels(): void {
    const bgm = this.control<HTMLInputElement>("bgmVolume");
    const sfx = this.control<HTMLInputElement>("sfxVolume");
    const ambient = this.control<HTMLInputElement>("ambientVolume");
    this.root.querySelector("[data-bgm-val]")!.textContent = `${Math.round(Number(bgm.value) * 100)}%`;
    this.root.querySelector("[data-sfx-val]")!.textContent = `${Math.round(Number(sfx.value) * 100)}%`;
    const ambEl = this.root.querySelector("[data-ambient-val]");
    if (ambEl) ambEl.textContent = `${Math.round(Number(ambient.value) * 100)}%`;
  }

  private updateSummaries(config: VisualNovelConfig): void {
    const summary = (section: SettingsSectionId, text: string) => {
      const element = this.root.querySelector<HTMLElement>(`[data-tab="${section}"] [data-tab-summary]`);
      if (element) element.textContent = text;
    };
    summary("reading", `${describeTextSpeed(config.textSpeed)} · ${config.mode === "cyoa" ? "Choices" : "Write your own"}`);
    summary("look", `${THEME_PRESET_LABELS[config.themePreset].replace(/ \(.*\)$/, "")} · ${describeTextScale(config.textScale)} text`);
    const source = imageSourceFromConfig(config);
    const sourceLabel = IMAGE_SOURCE_OPTIONS.find((option) => option.value === source)?.label ?? source;
    const budget = budgetPresetFor(config.maxImagesPerTurn);
    const budgetLabel = budget === "custom" ? (config.maxImagesPerTurn === 0 ? "No limit" : `${config.maxImagesPerTurn} per reply`) : BUDGET_PRESETS.find((preset) => preset.id === budget)!.label;
    summary("pictures", source === "generated" ? `Generated · ${budgetLabel}` : sourceLabel);
    const library = this.audioLibrary ? `${this.audioLibrary.bgmCount} track${this.audioLibrary.bgmCount === 1 ? "" : "s"}` : "No music yet";
    summary("sound", `${library} · ${Math.round(config.bgmVolume * 100)}%`);
    summary("voice", config.speech?.enabled ? "On" : "Off");
    summary("advanced", "Focused editors");
  }

  /* ---------------------------------------------------------------------- */
  /* Live sample                                                             */
  /* ---------------------------------------------------------------------- */

  private updateSample(config: VisualNovelConfig): void {
    const stage = this.root.querySelector<HTMLElement>("[data-sample-stage]")!;
    const tokens = themePreviewTokens(config.themePreset);
    stage.style.setProperty("--sample-accent", tokens.accent);
    stage.style.setProperty("--sample-text", tokens.text);
    stage.style.setProperty("--sample-muted", tokens.mutedText);
    stage.style.setProperty("--sample-bg", tokens.dialogueBg);
    stage.style.setProperty("--sample-border", tokens.dialogueBorder);
    stage.style.setProperty("--sample-font", tokens.fontFamily);
    stage.style.setProperty("--sample-fit", config.sceneImageFit);
    stage.style.setProperty("--sample-scale", String(config.textScale));
    this.root.querySelector<HTMLElement>("[data-sample]")!.dataset.effects = config.effectIntensity;
    stage.dataset.preset = config.themePreset;
    stage.dataset.dialogueStyle = config.readerPreferences.dialogueStyle ?? "preset";
    const picture = this.root.querySelector<HTMLElement>("[data-sample-picture]")!;
    picture.hidden = imageSourceFromConfig(config) === "text";

    const mini = this.root.querySelector<HTMLElement>("[data-mini-caption-preview]");
    if (mini) {
      mini.style.setProperty("--caption-opacity", String(config.readerPreferences.backgroundOpacity ?? 0.85));
      mini.style.background = tokens.dialogueBg;
      mini.style.borderColor = tokens.dialogueBorder;
      mini.style.color = tokens.text;
      const speakerSpan = mini.querySelector("span");
      if (speakerSpan) speakerSpan.style.color = tokens.accent;
      const p = mini.querySelector("p");
      if (p) {
        p.style.fontFamily = tokens.fontFamily;
        p.style.color = tokens.text;
        p.style.fontSize = `calc(13px * ${config.textScale})`;
      }
    }
    this.restartSample();
  }

  private restartSample(): void {
    if (this.sampleTimer) { clearTimeout(this.sampleTimer); this.sampleTimer = null; }
    const stage = this.root.querySelector<HTMLElement>("[data-sample-stage]")!;
    const text = this.root.querySelector<HTMLElement>("[data-sample-words]")!;
    const speaker = this.root.querySelector<HTMLElement>("[data-sample-speaker]")!;
    const next = this.root.querySelector<HTMLElement>("[data-sample-next]")!;
    const line = SAMPLE_LINES[this.sampleLine % SAMPLE_LINES.length]!;
    speaker.textContent = line.speaker;
    next.textContent = "";
    // No typing loop while the sample sits in a hidden section.
    const visible = (this.page === 'appearance' || this.section === 'look' || this.page === 'home') && !this.host.hidden;
    const reduced = !visible || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const perChar = reduced ? 0 : clamp(Number(this.control<HTMLInputElement>("textSpeed").value), 0, 100, this.config.textSpeed);
    const pause = clamp(Number(this.control<HTMLInputElement>("autoPlayDelay").value), 500, 10000, this.config.autoPlayDelay);
    let shown = perChar === 0 ? line.text.length : 0;
    const tick = () => {
      text.textContent = line.text.slice(0, shown);
      if (shown < line.text.length) {
        stage.setAttribute("data-typing", "");
        shown += 1;
        this.sampleTimer = setTimeout(tick, perChar);
        return;
      }
      stage.removeAttribute("data-typing");
      next.textContent = `next line in ${(pause / 1000).toFixed(1).replace(/\.0$/, "")} s`;
      this.sampleTimer = setTimeout(() => {
        this.sampleLine = (this.sampleLine + 1) % SAMPLE_LINES.length;
        // Only two lines: after the second, hold instead of looping forever.
        if (this.sampleLine === 0) { next.textContent = ""; return; }
        this.restartSample();
      }, pause);
    };
    tick();
  }

  /* ---------------------------------------------------------------------- */
  /* Connections                                                             */
  /* ---------------------------------------------------------------------- */

  setSidecarStatus(message: string, receipt?: import("../../shared/sidecar-receipt.js").SidecarReceipt): void {
    const status = this.root.querySelector<HTMLElement>("[data-sidecar-status]");
    if (status) {
      status.textContent = message;
      status.hidden = !message;
    }
    const receiptEl = this.root.querySelector<HTMLElement>("[data-sidecar-receipt]");
    if (!receiptEl) return;
    receiptEl.replaceChildren();
    if (!receipt || !receipt.channels.length) {
      receiptEl.hidden = true;
      return;
    }
    const labels: Record<string, string> = {
      storyReferences: "Story references",
      storyDocuments: "Documents",
      suppressedDocumentNouns: "Ignored document nouns",
      npcBeliefs: "Character beliefs",
      threadUpdates: "Story threads",
      wardrobeDeltas: "Outfit changes",
      speechDirections: "Speech directions",
      textEffectAnnotations: "Text effects",
    };
    const statusLabels: Record<string, string> = {
      pending: "Pending",
      checked_empty: "Checked (no findings)",
      applied: "Applied",
      partial: "Partially accepted",
      invalid: "Invalid",
      unavailable: "Unavailable",
      disabled: "Off",
    };
    for (const ch of receipt.channels) {
      if (ch.status === "disabled") continue;
      const row = document.createElement("div");
      row.dataset.sidecarChannel = ch.channel;
      row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;padding:3px 0;";
      const text = document.createElement("span");
      const countNote = ch.acceptedCount > 0 ? ` (${ch.acceptedCount})` : "";
      text.textContent = `${labels[ch.channel] ?? ch.channel}: ${statusLabels[ch.status] ?? ch.status}${countNote}`;
      row.append(text);
      if (ch.retryable && ch.channel === "speechDirections" && this.options.onRetrySidecarChannel) {
        const retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.textContent = "Retry speech directions";
        retryBtn.dataset.retrySidecarChannel = ch.channel;
        retryBtn.onclick = () => {
          retryBtn.disabled = true;
          this.options.onRetrySidecarChannel?.(receipt, "speechDirections");
        };
        row.append(retryBtn);
      }
      receiptEl.append(row);
    }
    receiptEl.hidden = receiptEl.childElementCount === 0;
  }

  setCleanupLoreStatus(summary: string): void {
    for (const btn of this.root.querySelectorAll<HTMLButtonElement>("[data-cleanup-lore], [data-cleanup-lore-home]")) {
      btn.disabled = false;
    }
    for (const status of this.root.querySelectorAll<HTMLElement>("[data-cleanup-lore-status]")) {
      status.textContent = summary;
    }
  }

  setTextFilterPreview(preview: {
    summary: string;
    blocks: Array<{ sourceIndex: number; kind: string; reason: string; excerpt: string }>;
    ruleIssues: string[];
  }): void {
    const el = this.root.querySelector<HTMLElement>("[data-text-filter-preview]");
    if (!el) return;
    el.replaceChildren();
    const summaryEl = document.createElement("p");
    summaryEl.textContent = preview.summary;
    summaryEl.style.cssText = "margin:6px 0;font-size:12px;font-weight:600;";
    el.append(summaryEl);
    if (preview.ruleIssues.length > 0) {
      const issuesEl = document.createElement("p");
      issuesEl.textContent = `Rule issues: ${preview.ruleIssues.join(" · ")}`;
      issuesEl.style.cssText = "margin:4px 0;font-size:12px;color:var(--set-danger-ink);";
      el.append(issuesEl);
    }
    for (const block of preview.blocks.slice(0, 20)) {
      const row = document.createElement("div");
      row.dataset.filterPreviewBlock = block.kind;
      row.style.cssText = "font-size:12px;padding:4px 6px;border-left:2px solid var(--set-border);margin:4px 0;";
      const head = document.createElement("strong");
      head.textContent = `[#${block.sourceIndex} · ${block.kind}] ${block.reason}: `;
      const excerpt = document.createElement("span");
      excerpt.textContent = block.excerpt;
      row.append(head, excerpt);
      el.append(row);
    }
    el.hidden = false;
  }

  setTextFilterSuggestion(result: {
    ignoredTags: string[];
    displayRegexRules: string[];
    rationale: string;
    error?: string;
  }): void {
    const btn = this.root.querySelector<HTMLButtonElement>("[data-suggest-text-filter]");
    if (btn) btn.disabled = false;
    const el = this.root.querySelector<HTMLElement>("[data-text-filter-preview]");
    if (!el) return;
    el.replaceChildren();
    if (result.error) {
      const errEl = document.createElement("p");
      errEl.textContent = result.error;
      errEl.style.cssText = "margin:6px 0;font-size:12px;color:var(--set-danger-ink);";
      el.append(errEl);
      el.hidden = false;
      return;
    }
    const summaryEl = document.createElement("p");
    summaryEl.textContent = result.rationale || "Suggested text-filtering rules:";
    summaryEl.style.cssText = "margin:6px 0;font-size:12px;font-weight:600;";
    el.append(summaryEl);
    if (result.ignoredTags.length > 0) {
      const tagsEl = document.createElement("p");
      tagsEl.textContent = `Ignored tags: ${result.ignoredTags.join(", ")}`;
      tagsEl.style.cssText = "margin:4px 0;font-size:12px;";
      el.append(tagsEl);
    }
    if (result.displayRegexRules.length > 0) {
      const pre = document.createElement("pre");
      pre.textContent = result.displayRegexRules.join("\n");
      pre.style.cssText = "margin:4px 0;padding:6px;font-size:11px;background:rgba(0,0,0,0.28);border-radius:4px;overflow:auto;";
      el.append(pre);
    }
    if (result.ignoredTags.length > 0 || result.displayRegexRules.length > 0) {
      const applyBtn = document.createElement("button");
      applyBtn.type = "button";
      applyBtn.dataset.applyFilterSuggestions = "";
      applyBtn.textContent = "Apply suggestions to draft";
      applyBtn.onclick = () => {
        if (result.ignoredTags.length > 0) {
          const input = this.control<HTMLInputElement>("ignoredTags");
          const existing = input.value.split(",").map((s) => s.trim()).filter(Boolean);
          const merged = Array.from(new Set([...existing, ...result.ignoredTags]));
          input.value = merged.join(", ");
          this.markDraft("ignoredTags");
        }
        if (result.displayRegexRules.length > 0) {
          const area = this.control<HTMLTextAreaElement>("displayRegexRules");
          const existing = area.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          const merged = Array.from(new Set([...existing, ...result.displayRegexRules]));
          area.value = merged.join("\n");
          this.markDraft("displayRegexRules");
        }
        applyBtn.textContent = "Applied to draft (click Apply to save)";
        applyBtn.disabled = true;
      };
      el.append(applyBtn);
    }
    el.hidden = false;
  }

  setConnectionCatalog(kind: ConnectionCatalogKind, state: ConnectionCatalogState): void {
    this.connectionStates[kind] = state;
    this.renderConnectionSelects(kind, kind === "planner" ? this.config.parserConnectionId
        : this.config.imageConnectionId);
    if (kind === "image") {
      this.updateImageModelHint();
      this.syncNovelAiControls(this.config, imageSourceFromConfig(this.config));
    }
  }

  setSystemOneKeyStatus(saved: boolean, message?: string): void {
    const status = this.root.querySelector<HTMLElement>("[data-system-one-key-status]");
    if (status) status.textContent = message ?? (saved ? "API key saved." : "No API key saved.");
  }

  private renderConnectionSelects(kind: ConnectionCatalogKind, selectedId: string | null): void {
    const state = this.connectionStates[kind];
    const options = buildConnectionSelectOptions(state.options, selectedId);
    for (const select of this.root.querySelectorAll<HTMLSelectElement>(`select[data-connection-select="${kind}"]`)) {
      const isDocImageSelect = kind === "image" && select.name === "documentImageConnectionId";
      const targetSelectedId = isDocImageSelect ? (this.config.documentImageConnectionId ?? null) : selectedId;
      const targetOptions = isDocImageSelect ? buildConnectionSelectOptions(state.options, targetSelectedId) : options;
      const emptyLabel = select.dataset.emptyLabel;
      select.replaceChildren(...targetOptions.map((item) => {
        const option = document.createElement("option");
        option.value = item.value;
        option.textContent = item.value === "" && emptyLabel ? emptyLabel : item.label;
        if (item.missing) option.dataset.missing = "true";
        return option;
      }));
      select.value = targetSelectedId ?? "";
    }
    if (kind === "planner") {
      const sidecarId = this.config.sidecarConnectionId;
      const sidecarOptions = buildConnectionSelectOptions(state.options, sidecarId);
      for (const select of this.root.querySelectorAll<HTMLSelectElement>('select[data-connection-select="sidecar"]')) {
        select.replaceChildren(...sidecarOptions.map((item) => {
          const option = document.createElement("option");
          option.value = item.value;
          option.textContent = item.value === "" ? "Same as Story reader (default)" : item.label;
          if (item.missing) option.dataset.missing = "true";
          return option;
        }));
        select.value = sidecarId ?? "";
      }
    }
    const readiness = connectionReadiness(kind, state, selectedId);
    for (const row of this.root.querySelectorAll<HTMLElement>(`[data-readiness="${kind}"]`)) {
      row.dataset.level = readiness.level;
      row.querySelector("[data-readiness-title]")!.textContent = readiness.title;
      const action = row.querySelector<HTMLElement>("[data-readiness-action]")!;
      action.textContent = readiness.action ?? "";
      action.hidden = !readiness.action;
      row.querySelector<HTMLElement>("[data-actions]")!.hidden = readiness.fix !== "refresh";
    }
    if(kind==='image'){
      const selected=state.options.find(option=>option.id===selectedId)??(!selectedId?state.options.find(option=>option.isDefault):undefined);
      const summary=this.root.querySelector<HTMLElement>('[data-image-connection-summary]');
      if(summary)summary.textContent=selected?`${selected.name} · ${selected.provider} · Listed — not tested`:selectedId?'Saved connection unavailable; choose one in Images.':'Lumiverse default · Listed — not tested';
    }
    if (kind === "planner") {
      const dot = this.root.querySelector<HTMLElement>('[data-tab="connections"] [data-tab-dot]');
      if (dot) dot.dataset.level = readiness.level;
      const summary = this.root.querySelector<HTMLElement>('[data-tab="connections"] [data-tab-summary]');
      if (summary) summary.textContent = { ready: "Story reader ready", loading: "Checking…", attention: "Needs a look", blocked: "Needs attention" }[readiness.level];
    }
  }

  private effectiveImageModel(connectionId: string | null, imageModelOverride: string): string {
    const override = imageModelOverride.trim();
    if (override) return override;
    const selected = this.connectionStates.image.options.find((option) =>
      connectionId ? option.id === connectionId : option.isDefault
    );
    return (selected?.model ?? "").trim();
  }

  private syncResolutionPreferenceForModel(config: VisualNovelConfig): void {
    const select = this.control<HTMLSelectElement>("imageResolutionPreference");
    const hint = this.root.querySelector<HTMLElement>("[data-resolution-hint]");
    const activeModel = this.effectiveImageModel(config.imageConnectionId, config.imageModel);
    const isFlux3Klein = isFlux3KleinSquareModel(activeModel);
    const isLegacyKlein = isFluxKleinModel(activeModel) && !isFlux3Klein;
    for (const option of Array.from(select.options)) {
      option.disabled = isLegacyKlein && option.value !== "standard";
    }
    select.value = isLegacyKlein ? "standard" : (config.imageResolutionPreference ?? (isFlux3Klein ? "standard" : "high"));
    if (hint) {
      hint.textContent = isFlux3Klein
        ? `FLUX.3 Klein (${activeModel}) supports square sizes up to 4K (1024×1024, 2048×2048, 4096×4096). Standard (1K) is recommended for speed and reliability; 2K/4K cost more and may take longer.`
        : isLegacyKlein
          ? `FLUX Klein (${activeModel}) detected — automatically locked to Standard (1K) so images generate cleanly.`
          : "Preferred quality tier. When a model offers both 1K and 2K sizes, High selects 2K. If a model only supports 1K, it gracefully uses the model's highest size.";
    }
  }

  private updateImageModelHint(): void {
    const selected = this.connectionStates.image.options.find((option) => this.config.imageConnectionId?option.id === this.config.imageConnectionId:option.isDefault);
    this.root.querySelector<HTMLElement>("[data-prompt-profile-status]")!.textContent=promptProfileSummary(resolveImagePromptProfile(selected?.provider,this.config.imageModel||selected?.model,this.config));
    this.syncResolutionPreferenceForModel(this.config);
    const modelInput = this.control<HTMLInputElement>("imageModel");
    const hint = this.root.querySelector<HTMLElement>("[data-image-model-hint]")!;
    if (selected?.model) {
      modelInput.placeholder = selected.model;
      hint.textContent = `Leave blank to use ${selected.model} from ${selected.name}.`;
    } else {
      modelInput.placeholder = "Use the selected connection model";
      hint.textContent = "Leave blank to use the model configured on the selected image connection.";
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Sound                                                                   */
  /* ---------------------------------------------------------------------- */

  setAudioStatus(message: string): void {
    const status = this.root.querySelector<HTMLElement>("[data-audio-status]");
    if (status) status.textContent = message;
    // Hosts that only report text still drive the empty state.
    const scanned = /(\d+)\s*BGM,\s*(\d+)\s*SFX/i.exec(message);
    if (scanned) this.setAudioLibrary({ bgmCount: Number(scanned[1]), sfxCount: Number(scanned[2]) });
  }

  setAudioLibrary(library: { bgmCount: number; sfxCount: number }): void {
    this.audioLibrary = library;
    const empty = library.bgmCount === 0 && library.sfxCount === 0;
    this.root.querySelector<HTMLElement>("[data-sound-empty]")!.hidden = !empty;
    this.root.querySelector<HTMLElement>("[data-sound-ready]")!.hidden = empty;
    const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
    this.root.querySelector<HTMLElement>("[data-sound-counts]")!.textContent = `${plural(library.bgmCount, "music track")} and ${plural(library.sfxCount, "sound effect")} ready.`;
    this.updateSummaries(this.config);
  }

  /* ---------------------------------------------------------------------- */
  /* Setup guide                                                             */
  /* ---------------------------------------------------------------------- */

  private setupDone(): boolean {
    try { return this.storage?.getItem(SETUP_DONE_KEY) === "1"; } catch { return false; }
  }

  private setSetupDone(done: boolean): void {
    try {
      if (done) this.storage?.setItem(SETUP_DONE_KEY, "1");
      else this.storage?.removeItem(SETUP_DONE_KEY);
    } catch { /* storage is optional */ }
    this.sessionSetupHidden = done;
    this.renderSetupVisibility();
  }

  private sessionSetupHidden = false;

  private renderSetupVisibility(): void {
    const card = this.root.querySelector<HTMLElement>("[data-setup]")!;
    card.hidden = this.sessionSetupHidden || this.setupDone();
    this.root.querySelector<HTMLElement>("[data-show-setup]")!.hidden = !card.hidden;
    this.root.querySelector<HTMLElement>('[data-setup-invite]')!.hidden = card.hidden;
    this.root.querySelector<HTMLElement>('[data-shell]')!.toggleAttribute('data-show-onboarding', !card.hidden && this.page === 'reset');
  }

  /* ---------------------------------------------------------------------- */
  /* Status and lifecycle                                                    */
  /* ---------------------------------------------------------------------- */

  private setStatus(text: string, kind: StatusKind, clearAfterMs?: number): void {
    if (this.statusTimer) { clearTimeout(this.statusTimer); this.statusTimer = null; }
    this.status.textContent = text;
    this.status.dataset.kind = kind;
    if (clearAfterMs) {
      this.statusTimer = setTimeout(() => {
        if (this.status.dataset.kind !== kind) return;
        if (this.drafts.size > 0) this.setStatus("Advanced changes are not applied yet.", "dirty");
        else this.setStatus("", "idle");
      }, clearAfterMs);
    }
  }

  private renderSystemPromptProfileOptions(selectedId?: string): void {
    const select = this.control<HTMLSelectElement>("activeSystemPromptProfileId");
    const nameInput = this.control<HTMLInputElement>("systemPromptProfileName");
    const list = Object.values(this.systemPromptProfiles);
    const options = [
      { id: "master-director", name: "Master Operational Brain (Default)" },
      ...list.filter(p => p.id !== "master-director")
    ];
    select.replaceChildren(...options.map((item) => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.name;
      return option;
    }));
    const active = selectedId || "master-director";
    select.value = options.some(o => o.id === active) ? active : "master-director";
    const current = options.find(o => o.id === select.value);
    nameInput.value = current && current.id !== "master-director" ? current.name : "";
  }

  private renderPromptPresetOptions(selectedId: string): void {
    const select = this.control<HTMLSelectElement>("promptPresetSelect");
    const previousSelection=select.value;
    const filteredBuiltins = this.styleCategoryFilter === "all"
      ? BUILTIN_SHARED_STYLES
      : BUILTIN_SHARED_STYLES.filter(
        (preset) => preset.category === this.styleCategoryFilter || preset.category === "neutral" || preset.id === selectedId,
      );
    const options = [
      { value: "", label: "Custom (no preset)" },
      ...filteredBuiltins.map(preset => ({ value: preset.id, label: `Built-in: ${preset.name}` })),
      ...this.promptPresets.map((preset) => ({ value: preset.id, label: preset.name })),
    ];
    select.replaceChildren(...options.map((item) => {
      const option = document.createElement("option");
      option.value = item.value;
      option.textContent = item.label;
      return option;
    }));
    select.value = [...this.promptPresets, ...BUILTIN_SHARED_STYLES].some((preset) => preset.id === selectedId) ? selectedId : "";
    const chosen=[...this.promptPresets,...BUILTIN_SHARED_STYLES].find(p=>p.id===select.value);
    const name=this.control<HTMLInputElement>("promptPresetName");
    if(previousSelection!==select.value||!name.value)name.value=chosen?.name??'';
    const description=this.root.querySelector<HTMLElement>('[data-style-description]');
    if(description)description.textContent=BUILTIN_SHARED_STYLES.find(p=>p.id===select.value)?.description??(chosen?'Your saved style. Edit the fields, then Apply.':'Custom wording. Edit the fields, then Apply.');
  }

  setUpdateNotice(lastSeenVersion: string, onAck: (version: string) => void): void {
    const banner = this.root.querySelector<HTMLElement>("[data-update-notice]");
    if (!banner) return;
    const isNew = lastSeenVersion !== CURRENT_RELEASE_HIGHLIGHTS.version;
    banner.hidden = !isNew;
    const btn = banner.querySelector<HTMLButtonElement>("[data-update-notice-dismiss]");
    if (btn) {
      btn.onclick = () => {
        banner.hidden = true;
        onAck(CURRENT_RELEASE_HIGHLIGHTS.version);
      };
    }
  }
  setCastContext(chatId:string,requestId:string,scan:CastContextScan):boolean{return this.castArtPanel.receiveScan(chatId,requestId,scan);}
  setCastArt(chatId:string,requestId:string,library:CastArtLibrary):boolean{return this.castArtPanel.receive(chatId,requestId,library);}
  setCastGallery(chatId:string,requestId:string,gallery:CastGallery):void{this.castArtPanel.receiveGallery(chatId,requestId,gallery);}
  castArtError(error:string,requestId?:string):void{this.castArtPanel.fail(error,requestId);}
  castArtNotice(error:string):void{this.castArtPanel.notice(error);}
  setPresentationRules(chat:string,id:string,catalog:PresentationRuleCatalog){return this.presentationRules.receive(chat,id,catalog);}
  presentationRulesError(error:string,id?:string){this.presentationRules.error(error,id);}
  clearPresentationRules(){this.presentationRules.clear();}
  clearCastArt():void{this.castArtPanel.clear();}
  setLocationArt(chatId:string,requestId:string,library:LocationArtLibrary):void{this.locationArtPanel.receive(chatId,requestId,library);}
  locationArtError(error:string,requestId?:string):void{this.locationArtPanel.fail(error,requestId);}
  locationArtNotice(error:string):void{this.locationArtPanel.notice(error);}
  clearLocationArt():void{this.locationArtPanel.clear();}
  setContextSourceReport(report:ContextSourceReport):void{this.contextSourcesPanel.receive(report);}
  contextSourceError(requestId?:string):void{this.contextSourcesPanel.fail(requestId);}
  clearContextSources():void{this.contextSourcesPanel.clear();}

  private syncTypographyPreviewCards(activeId: string): void {
    const select = this.control<HTMLSelectElement>("readerTypography");
    const matched = READER_TYPOGRAPHY_OPTIONS.find((opt) => opt.id === activeId) ?? READER_TYPOGRAPHY_OPTIONS[0];
    if (select && matched) select.style.fontFamily = matched.fontFamily;
    const sampleStage = this.root.querySelector<HTMLElement>("[data-sample-stage]");
    if (sampleStage && matched) sampleStage.style.setProperty("--sample-font", matched.fontFamily);
    this.root.querySelectorAll<HTMLButtonElement>("[data-typography-card]").forEach((card) => {
      card.setAttribute("aria-pressed", String(card.dataset.typographyCard === activeId));
    });
  }

  private renderSettingsLoras(loras: Array<{ path: string; scale: number }>): void {
    const list = this.root.querySelector<HTMLElement>("[data-lora-list]");
    const addBtn = this.root.querySelector<HTMLButtonElement>("[data-lora-add]");
    if (!list) return;
    list.replaceChildren();
    const rows = loras.slice(0, 3);
    const commit = () => {
      const next: Array<{ path: string; scale: number }> = [];
      for (const row of list.querySelectorAll<HTMLElement>("[data-lora-row]")) {
        const path = row.querySelector<HTMLInputElement>("[data-lora-path]")?.value.trim() ?? "";
        const rawScale = Number(row.querySelector<HTMLInputElement>("[data-lora-scale]")?.value ?? 1);
        const scale = Number.isFinite(rawScale) ? Math.min(4, Math.max(0, Math.round(rawScale * 100) / 100)) : 1;
        if (path) next.push({ path, scale });
      }
      this.config = { ...this.config, imageLoras: next };
      this.save({ imageLoras: next });
      if (addBtn) addBtn.disabled = list.querySelectorAll("[data-lora-row]").length >= 3;
    };
    rows.forEach((entry, idx) => {
      const row = document.createElement("div");
      row.dataset.loraRow = String(idx);
      row.style.cssText = "display:grid;grid-template-columns:1fr 78px auto;gap:6px;align-items:center;";
      const pathInput = document.createElement("input");
      pathInput.type = "url";
      pathInput.dataset.loraPath = "";
      pathInput.placeholder = "https://...safetensors";
      pathInput.value = entry.path;
      pathInput.setAttribute("aria-label", `LoRA ${idx + 1} URL`);
      pathInput.onchange = commit;
      const scaleInput = document.createElement("input");
      scaleInput.type = "number";
      scaleInput.dataset.loraScale = "";
      scaleInput.min = "0";
      scaleInput.max = "4";
      scaleInput.step = "0.05";
      scaleInput.value = String(entry.scale);
      scaleInput.setAttribute("aria-label", `LoRA ${idx + 1} strength`);
      scaleInput.onchange = commit;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.textContent = "Remove";
      removeBtn.onclick = () => {
        row.remove();
        commit();
      };
      row.append(pathInput, scaleInput, removeBtn);
      list.append(row);
    });
    if (addBtn) addBtn.disabled = rows.length >= 3;
  }

  destroy(): void {
    this.audioAuditionSynth.dispose();
    this.contextSourcesPanel.destroy();
    this.castArtPanel.destroy();
    this.presentationRules.destroy();
    this.locationArtPanel.destroy();
    this.trackerMappingsPanel.destroy();
    this.tooltipSettingsPanel.destroy();
    for (const timer of [this.statusTimer, this.resetTimer, this.saveTimer, this.sampleTimer, this.flashTimer, this.copyTimer]) if (timer) clearTimeout(timer);
    this.templateEditor.destroy();
    this.resizeObserver?.disconnect();
    this.host.remove();
  }
}

function clamp(value: number, minimum: number, maximum: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(maximum, Math.max(minimum, value)) : fallback;
}

const READER_SETTINGS_CSS=`
:host([data-vn-workspace-tool]){--set-accent:var(--vn-shell-accent);--set-accent-text:var(--vn-shell-accent-contrast);--set-text:var(--vn-shell-text);--set-muted:var(--vn-shell-muted);--set-border:var(--vn-shell-border);--set-surface:var(--vn-shell-panel);--set-field:var(--vn-shell-field);--set-hover:var(--vn-shell-button);font-family:var(--vn-shell-family);}
:host([data-vn-workspace-tool]) [data-shell]{padding:18px;max-width:none}
:host([data-vn-workspace-tool]) [data-options]{grid-template-columns:1fr}
:host([data-vn-workspace-tool]) [data-row]{grid-template-columns:1fr}
:host([data-vn-workspace-tool]) [data-home] h1{font-size:1.5rem}
`;
