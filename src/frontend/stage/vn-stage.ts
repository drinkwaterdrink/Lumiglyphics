import type { ScenePassage } from "./scene-recap.js";
import { renderStageBacklogContent } from "./stage-backlog.js";
import { CommuteAudioBar } from "./commute-bar.js";
import type { QuickDirectorOutfitOption } from "./quick-director.js";
import {ParagraphReadAlong,type SpeechPlaybackProgress} from '../speech/read-along.js';
import type {SpeechTagMarker} from '../speech/controller.js';
import { anchorBounds, type SpeechTagPlacement } from '../../shared/speech-direction.js';
import type {ChoiceEcho} from '../../shared/choice-echoes.js';
import { createUiId } from '../request-id.js';
import {DisplayRuleExecutor,type DisplayEvaluation} from './display-rule-executor.js';
import {prepareDialogueSource} from './rich-text.js';
import {formatReplyUsage} from '../../shared/reply-usage.js';
import { ReaderWorkspace } from "./reader-workspace.js";
import {presentEffect} from '../host/effect-presentation.js';
import {CastStage} from "./cast-stage.js";
import {PreparationPreview,formatPreparationElapsed} from './preparation-preview.js';
import type {NarrativePreview} from '../../shared/preparation-preview.js';
import type {ReferenceHistory} from '../../shared/reference-history.js';
import type {TurnView,AssetView} from "../../protocol.js";
import { StageDossiers } from "./dossiers.js";
import { extractSceneRimTint } from "./chromatic-rim.js";
import { FullscreenLightbox } from "./fullscreen-lightbox.js";
import { createScenePostcardPopover, renderWorldAtmosphereStrip } from "./world-strip.js";
import { atmosphereForPosition, resolveLivingAtmosphere } from "../../shared/scene-atmosphere.js";
import type { TooltipPreferences } from "../../shared/dossiers.js";
import { inferredSceneOutfits, type StoryDnaRequester, type StoryDNASet } from "../../shared/story-dna.js";
import type { LocationArtAction, LocationArtLibrary } from "../../shared/stage-assets.js";
import { findCharacterDNA, type CharacterDNA } from "../../shared/character-dna.js";
import { gameMoveKey, type GameMoveSnapshot } from '../../shared/game-moves.js';
import { buildContextStoryChoices, hasSteeringNote, mergeInteractionDraft, STORY_STEERING_CHIPS, toggleContextChoiceDraft, toggleSteeringNote } from '../../shared/scene-interactions.js';
import { ReplyDraftEditor } from './interaction-tray.js';
import {
  escapeHtml,
  formatDialogueText,
  stripUnknownPresetTags,
} from "./rich-text.js";
import { applyTextEffects } from "./text-effects.js";
import { stripTextEffectTags } from "../../shared/text-effects.js";
import { TypewriterController } from "./typewriter-controller.js";
import { DialogueSheet } from "./dialogue-sheet.js";
import { TypewriterAudioSynthesizer } from "./typewriter-audio.js";
import { APERTURE_STAGE_PRESET_PALETTES } from "../theme/aperture/sheets-stage-palettes.js";
import type { FoleyKind } from "./ambient-synth.js";
import { normalizeReaderPreferences, type ReaderPreferences } from "../../shared/reader-preferences.js";
import {
  createInitialVnStageState,
  reduceVnStage,
  selectVnStageView,
  availableChoices,
  type VnActivity,
  type VnAssetProgress,
  type VnChoice,
  type VnPhase,
  type VnSceneImage,
  type AmbientEffect,
  type StageEffect,
  type VnParagraph,
  type VnStageAction,
  type VnStageState,
  type VnTurnInput,
} from "../store";
import { generateAmbientMarkup, generateCueEffectMarkup } from "./procedural-particles.js";
let cueFxUid = 0;
import { RpgStageController, RPG_HUD_CSS } from "./rpg-hud.js";
import { computeRpgTensionLevel, type RpgMode, type RpgState } from "../../shared/rpg-state.js";
import { buildPlayerEpistemicLeverageOptions } from "../../shared/dramatic-irony.js";
import type { PanelArtifact, StageVisualPropsMode } from "../../shared/panels.js";
import type { FateOutcome, MeanwhileCutaway, PresetAtmosphereHint, PresetInventorySnapshot, SageInsight, ThoughtPeek } from "../../shared/contracts.js";
import type { CharacterThoughtsMode } from "../../config.js";
import { StagePropOverlay } from "./stage-prop-overlay.js";
import { BlueprintMiniMapDrawer } from "./blueprint-minimap.js";

export type { StageEffect };
export type { AmbientEffect };

/** Retained formatted history per reading session; oldest entries drop past it. */
const MAX_BACKLOG_ENTRIES = 200;

import { STAGE_EFFECT_IDS, AMBIENT_EFFECT_IDS, isStageEffect, isAmbientEffect, THEME_MARKUP, queryRequired, isInteractiveTarget, phaseLoadingLabel, type VnStageErrorSource, type VnStageErrorDetails, type VnStageErrorInput, type VnEffectIntensity, errorTitle, restatesTitle, skipDescription, createBadgeIconSvg } from "./stage-markup.js";
export { isStageEffect, isAmbientEffect, type VnStageErrorSource, type VnStageErrorDetails, type VnStageErrorInput, type VnEffectIntensity };

export {TYPEWRITER_REST_ATTRIBUTE,TYPEWRITER_PENDING_ATTRIBUTE} from './typewriter-controller.js';

export const TEXT_SHAKE_HEURISTIC_REGEX = /\*\s*(?:thud|slam|crash|smack|shake)[!?.,]*\s*\*/i;
import {
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  type VisualNovelEffectIntensity,
  type VisualNovelSceneImageFit,
  type VisualNovelTextEffectMode,
  type VisualNovelThemePreset,
} from "../../config.js";
import {
  applyVnUserCss,
  VN_BASE_CSS,
  VN_ORNAMENT_LAYER_MARKUP,
  VN_OUTER_CSS,
  THEME_PRESET_CSS,
  THEME_STYLE_LAYER_ATTRIBUTE,
  THEME_STYLE_LAYER_ORDER,
  type ThemeStyleLayer,
} from "../theme";
import { THEME_PALETTE_SPECS } from "../theme/palette-tokens.js";
import { computeChromeContrastVars, extractHexFromCssValue } from "../theme/chrome-contrast.js";
import { fallbackSceneryDataUrl, type FallbackSceneryId } from "./fallback-scenery.js";
import {
  loadVnImageCandidates,
  type VnImageFactory,
} from "./image-loader";

/** A move offered by a game-engine extension (see host/game-bridge.ts). */
export interface VnGameChoice extends GameMoveSnapshot {
  id: string;
  label: string;
  group: string | null;
  detail: string | null;
  /** 0–1 chance of success, shown as a badge. */
  odds: number | null;
}

export interface VnStageCallbacks {
  onTooltipPreferencesChange?: (preferences: TooltipPreferences) => void;
  onReaderPreferencesChange?: (preferences: ReaderPreferences) => void;
  onAutoPlayChange?: (active: boolean) => void;
  onAdvance?: (paragraphIndex: number, inputUnlocked: boolean) => void;
  onPrevious?: (paragraphIndex: number) => void;
  onSeekForward?: (paragraphIndex: number) => void;
  onChoice?: (choice: VnChoice) => void | Promise<void>;
  onGameChoice?: (choice: VnGameChoice) => void | Promise<void>;
  onGameCancel?: (provider?: string) => void;
  onSubmit?: (text: string) => void | Promise<void>;
  onExit?: () => void;
  onReroll?: () => void | Promise<void>;
  onReviewImages?: () => void;
  onSwipe?: () => void | Promise<void>;
  onFoley?: (kind: FoleyKind, volumeScale?: number) => void;
}

export interface VnStageOptions extends VnStageCallbacks {
  mount: HTMLElement;
  initialState?: VnStageState;
  userCss?: string;
  createImage?: VnImageFactory;
  exitLabel?: string;
  sceneImageFit?: VisualNovelSceneImageFit;
  /** Visual theme preset applied to the stage root. Defaults to "lumiverse". */
  themePreset?: VisualNovelThemePreset;
  textSpeed?: number;
  autoPlayDelay?: number;
  skipMode?: "read" | "all";
  /** Optional predicate indicating an external hold on auto-play advance (e.g. speech loading/playing). */
  isAutoAdvanceHeld?: () => boolean;
  /** Optional predicate muting procedural typewriter audio while speech is playing/loading. */
  isTypewriterAudioMuted?: () => boolean;
}

export interface VnSceneImageRequest {
  presentation?: "page";
  url: string;
  fallbackUrls?: readonly string[];
  alt?: string;
  requestId?: string;
}



const errorMessage = (error: unknown): string =>
  error instanceof Error && error.message.trim()
    ? error.message
    : "The request failed. Try again.";

type BondCelebration = { key: string; relationshipKey: string; name: string; target: string; label: string; affinity: number; tier: string };

function bondTier(affinity: number): string {
  if (affinity >= 85) return "Soulbound";
  if (affinity >= 60) return "Devoted";
  if (affinity >= 35) return "Trusted";
  if (affinity >= 15) return "Warming";
  return affinity <= -50 ? "Rival / Hostile" : "Guarded";
}

const SCENE_LIGHTS: Record<string, { glow: string; tint: string }> = {
  danger_crimson: { glow: "rgba(244, 63, 94, 0.45)", tint: "rgba(225, 29, 72, 0.12)" },
  sepia_flashback: { glow: "rgba(217, 119, 6, 0.40)", tint: "rgba(180, 83, 9, 0.12)" },
  romance_rose: { glow: "rgba(244, 114, 182, 0.45)", tint: "rgba(236, 72, 153, 0.12)" },
  cold_mist: { glow: "rgba(56, 189, 248, 0.40)", tint: "rgba(14, 165, 233, 0.12)" },
  warm_amber: { glow: "rgba(245, 158, 11, 0.45)", tint: "rgba(217, 119, 6, 0.12)" },
  nocturne: { glow: "rgba(99, 102, 241, 0.40)", tint: "rgba(79, 70, 229, 0.12)" },
  neon_violet: { glow: "rgba(217, 70, 239, 0.45)", tint: "rgba(168, 85, 247, 0.14)" },
};

const sharedStyleSheets = new Map<string, CSSStyleSheet>();
function sharedStyleSheet(key: string, css: string): CSSStyleSheet | null {
  const existing = sharedStyleSheets.get(key);
  if (existing) return existing;
  if (typeof CSSStyleSheet !== "function" || typeof CSSStyleSheet.prototype.replaceSync !== "function") return null;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    sharedStyleSheets.set(key, sheet);
    return sheet;
  } catch {
    return null;
  }
}

export class VnStage {
  readonly panelMount: HTMLElement;
  historyOpener?: (opener: HTMLElement) => void;
  private state: VnStageState;
  private pendingChoiceId: string | null = null;
  private passagePickerParagraphs?: VnStageState["paragraphs"];
  private readonly callbacks: VnStageCallbacks;
  private dialogueSheet: DialogueSheet | null = null;
  private resumeNotice: HTMLElement | null = null;
  private readonly host: HTMLDivElement;
  private readonly shadow: ShadowRoot;
  private readonly presetStyle: HTMLStyleElement;
  private readonly outerRoot: ShadowRoot;
  private readonly themeRoot: ShadowRoot;
  private readonly userStyle: HTMLStyleElement;
  private readonly baseSheet: CSSStyleSheet | null;
  private presetSheet: CSSStyleSheet | null = null;
  private readonly userSheet: CSSStyleSheet | null;
  private readonly root: HTMLElement;
  private readonly preparationPreview:PreparationPreview;
  private readonly scene: HTMLElement;
  private readonly sceneImages: HTMLImageElement[];
  private pageBackdrop?: HTMLImageElement;
  private pageViewButton?: HTMLButtonElement;
  private activeImageEl: HTMLImageElement;
  private incomingImageEl: HTMLImageElement;
  private sceneImage: HTMLImageElement;
  private readonly flashOverlay: HTMLElement;
  private readonly fxOverlay: HTMLElement;
  private readonly ambientOverlay: HTMLElement;
  private readonly speechReadAlong:ParagraphReadAlong;
  private speechTag: SpeechTagMarker | undefined;
  private choiceEchoes: readonly ChoiceEcho[] = [];
  private readonly chapterCard: HTMLElement;
  private chapterCardTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly typewriterAudio = new TypewriterAudioSynthesizer();
  private readonly bookmarkedIndices = new Set<number>();
  private readonly activeSteeringIds = new Set<string>();
  private pendingAfterChapterCard: (() => void) | null = null;
  private pendingRpgRoll: { paragraphs: readonly VnParagraph[]; choiceId: string; value: string } | null = null;
  private readerPreferences: ReaderPreferences | null = null;
  private currentAmbient: AmbientEffect | null = null;
  private turnLocation: string | null = null;
  private lastChapterLocation = "";
  private ambientOverride: AmbientEffect | null | undefined = undefined;
  private sceneFxTimer: ReturnType<typeof setTimeout> | null = null;
  private fxBurstTimer: ReturnType<typeof setTimeout> | null = null;
  private characterDnaLibrary: Record<string, CharacterDNA> = {};
  private folioOpenCallback: ((charName: string) => void) | null = null;
  private dnaSaveRequester: ((dna: CharacterDNA) => void) | null = null;
  private bondSnapshots = new Map<string, number>();
  private bondBranch: string | undefined;
  private bondAffinities = new Map<string, number>();
  private seenBondCelebrations = new Set<string>();
  private pendingBondCelebration: BondCelebration | undefined;
  private speakerPeekEl: HTMLElement | null = null;
  private bondBannerEl: HTMLElement | null = null;
  private bondBannerTimer: ReturnType<typeof setTimeout> | null = null;
  private scenePostcardEl: HTMLElement | null = null;
  private scenePostcardCleanup: (() => void) | null = null;
  private paragraphArtStates = new Map<number, "ready" | "generating" | "none">();
  private paragraphAudioCues = new Map<number, { bgm?: string; sfx?: string }>();
  private lastScrubberKey = "";
  private lastScrubberParagraphs: ReadonlyArray<VnParagraph> | null = null;
  private readonly predecodedUrls = new Set<string>();
  private readonly statusStack: HTMLElement;
  private readonly emptyState: HTMLElement;
  private readonly narrative: HTMLElement;
  private readonly speaker: HTMLElement;
  private readonly dialogueText: HTMLElement;
  private readonly dialogueLive: HTMLElement | null;
  private readonly replyCostEl = document.createElement("div");
  private activityTimer: ReturnType<typeof setTimeout> | undefined;
  private composeToggle: HTMLButtonElement | null = null;
  private composeBadge: HTMLElement | null = null;
  private quickReplyDrawer: HTMLElement | null = null;
  private quickReplyInput: HTMLTextAreaElement | null = null;
  private dossiers!: StageDossiers;
  private propOverlay!: StagePropOverlay;
  private blueprintMiniMap!: BlueprintMiniMapDrawer;
  private stageVisualPropsMode: StageVisualPropsMode = "auto_open";
  private characterThoughtsMode: CharacterThoughtsMode = "peek";
  private atlasMiniMapEnabled = true;
  private meanwhileCutawaysEnabled = true;
  private worldWeatherLightingSynergyEnabled = true;
  private stageInventoryPillEnabled = true;
  private presetRimTint: string | null = null;
  private presetAmbientEffect: AmbientEffect | null = null;
  private turnInventorySnapshot: PresetInventorySnapshot | null = null;
  private inventoryOverlayEl: HTMLDivElement | null = null;
  private turnVisualProps: PanelArtifact[] = [];
  private turnThoughtPeeks: ThoughtPeek[] = [];
  private turnFateOutcomes: FateOutcome[] = [];
  private turnMeanwhileCutaways: MeanwhileCutaway[] = [];
  private meanwhileOverlayEl: HTMLDivElement | null = null;
  private thoughtPopoverEl: HTMLElement | null = null;
  private openThoughtKey: string | null = null;
  private diceStageEl: HTMLDivElement | null = null;
  private diceTimer: ReturnType<typeof setTimeout> | null = null;
  private diceFrameTimers: ReturnType<typeof setTimeout>[] = [];
  private animatedRollKeys = new Set<string>();
  private turnVisualPropIdentity = "";
  private readonly beatPillsEl: HTMLElement | null;
  readonly workspace: ReaderWorkspace;
  private readonly commuteBar: CommuteAudioBar;
  private readonly progress: HTMLElement;
  private readonly readingState: HTMLElement;
  private readonly sceneHud: HTMLElement | null;
  private readonly scrubber: HTMLElement | null;
  private readonly cleanToggle: HTMLButtonElement | null;
  private readonly cleanRestore: HTMLButtonElement | null;
  private isCleanView = false;
  private cleanViewReturnFocus: HTMLElement | null = null;
  private readonly interactionHint: HTMLElement;
  private readonly skipDescriptionEl: HTMLElement;
  private readonly continueButton: HTMLButtonElement;
  private readonly previousButton: HTMLButtonElement;
  private isRewinding = false;
  private readonly interaction: HTMLElement;
  private readonly choiceList: HTMLOListElement;
  private readonly gameChoiceList: HTMLElement;
  private gameChoices: readonly VnGameChoice[] = [];
  private readonly gameMoves: HTMLDetailsElement;
  private readonly gameMovesSummary: HTMLElement;
  private readonly moveDraftEditor: ReplyDraftEditor;
  private moveDraftSelection: {key:string;epoch:number} | null = null;
  private moveDraftEpoch = 0;
  private actionDraftsEnabled = false;
  private gameBusy = false;
  private gameBusyTimedOut = false;
  private readonly inputForm: HTMLFormElement;
  private readonly steeringBar: HTMLElement;
  private readonly steeringButtons: Array<{ chip: (typeof STORY_STEERING_CHIPS)[number]; button: HTMLButtonElement }> = [];
  private readonly contextChoicesBar: HTMLElement;
  private turnPresentation: TurnView["presentation"] | undefined;
  private contextChoicesSignature = "";
  private readonly input: HTMLTextAreaElement;
  private readonly submitButton: HTMLButtonElement;
  private readonly exitButton: HTMLButtonElement;
  private readonly logButton: HTMLButtonElement;
  private readonly autoButton: HTMLButtonElement;
  private readonly autoBar: HTMLElement | null;
  private readonly skipButton: HTMLButtonElement;
  private readonly backlogModal: HTMLElement;
  private readonly backlogClose: HTMLButtonElement;
  private readonly backlogContent: HTMLElement;
  private readonly createImage: VnImageFactory | undefined;
  private imageRequestSequence = 0;
  private sceneLoad:AbortController|null=null;
  private destroyed = false;
  private readonly castStage: CastStage;
  private readonly rpgHud = new RpgStageController();
  private rpgMode: RpgMode = "off";
  private rpgState: RpgState | null = null;
  private displayRulesText='';
  private readonly displayExecutor=new DisplayRuleExecutor();
  private displayEpoch=0;
  private displayPending:{key:string;source:string;controller:AbortController}|null=null;
  private displayRequestSequence=0;
  private displayCache=new Map<string,{result:DisplayEvaluation;source:string;bytes:number}>();
  private displayCacheBytes=0;
  private readonly displayNotice=document.createElement('div');
  private textSpeed = 20;
  private autoPlayDelay = 2000;
  private skipMode: "read" | "all" = "read";
  private readonly isAutoAdvanceHeld: (() => boolean) | undefined;
  private readonly isTypewriterAudioMuted: (() => boolean) | undefined;
  private isAutoPlay = false;
  private isSkipping = false;
  private isBacklogOpen = false;
  private isTyping = false;
  private typewriterTimer: ReturnType<typeof setInterval> | null = null;
  private autoPlayTimer: ReturnType<typeof setTimeout> | null = null;
  private autoReadAlongTimer: ReturnType<typeof setInterval> | null = null;
  private longPressTimer: ReturnType<typeof setTimeout> | null = null;
  private skipTimer: ReturnType<typeof setTimeout> | null = null;
  private crossfadeTimer: ReturnType<typeof setTimeout> | null = null;
  private currentDisplayedUrl: string | null = null;
  private shakeTimer: ReturnType<typeof setTimeout> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private fadeTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
  private phaseStartedAt: number | null = null;
  private phaseTimer: ReturnType<typeof setInterval> | null = null;
  private sceneBackdropEl: HTMLImageElement | null = null;
  private fallbackSceneryEl: HTMLElement | null = null;
  private fallbackSceneryMode: FallbackSceneryId = "auto";
  private currentPreset: VisualNovelThemePreset = "lumiverse";
  private readonly readParagraphIds = new Set<string>();
  /** Reading-session history. Capped so long mobile sessions cannot retain
   *  formatted HTML for every paragraph indefinitely (oldest entries drop). */
  private readonly backlogEntries: Array<{ speaker?: string | undefined; text: string; formatted: string; paragraphIndex?: number | undefined }> = [];
  private readonly typewriter = new TypewriterController();
  private currentRenderedParagraphId = "";
  private pendingLoreParagraphId: string | null = null;
  private currentRenderedFormatted = "";
  private effectIntensity: VnEffectIntensity = "full";
  private textEffectMode: VisualNovelTextEffectMode = "animated";
  private textScale = 1;
  private filmGrain = false;
  private swipeNumber = 0;
  private disabledSceneEffects = new Set<string>();
  /** Structured details for the error currently stored in state (message only). */
  private errorDetails: VnStageErrorDetails | null = null;
  /** Host-reported image failure that must not stop reading. */
  private hostImageError: VnStageErrorDetails | null = null;
  private dismissedErrors = new Set<string>();
  private lastSkipStop: "unread" | null = null;

  constructor(options: VnStageOptions) {
    this.state = options.initialState ?? createInitialVnStageState();
    this.callbacks = options;
    this.createImage = options.createImage;
    this.isAutoAdvanceHeld = options.isAutoAdvanceHeld;
    this.isTypewriterAudioMuted = options.isTypewriterAudioMuted;

    this.host = document.createElement("div");
    this.host.setAttribute("data-vn-stage-host", "");
    this.shadow = this.host.attachShadow({ mode: "open" });
    this.outerRoot = this.shadow;

    const outerStyle = document.createElement("style");
    const outerSheet = "adoptedStyleSheets" in this.outerRoot ? sharedStyleSheet("outer", VN_OUTER_CSS) : null;
    if (outerSheet) {
      this.outerRoot.adoptedStyleSheets = [outerSheet];
      outerStyle.textContent = "";
    } else {
      outerStyle.textContent = VN_OUTER_CSS;
    }
    const shell = document.createElement("div");
    this.panelMount = shell;
    shell.setAttribute("data-vn-shell", "");

    const themeHost = document.createElement("div");
    themeHost.setAttribute("data-vn-theme-host", "");
    this.themeRoot = themeHost.attachShadow({ mode: "open" });

    const baseCss = VN_BASE_CSS + "\n" + RPG_HUD_CSS;
    const baseStyle = document.createElement("style");
    baseStyle.setAttribute(THEME_STYLE_LAYER_ATTRIBUTE.base, "");
    this.baseSheet = "adoptedStyleSheets" in this.themeRoot ? sharedStyleSheet("base", baseCss) : null;
    if (this.baseSheet) {
      baseStyle.textContent = "";
      this.userSheet = new CSSStyleSheet();
    } else {
      baseStyle.textContent = baseCss;
      this.userSheet = null;
    }

    this.presetStyle = document.createElement("style");
    this.presetStyle.setAttribute(THEME_STYLE_LAYER_ATTRIBUTE.preset, "");

    this.userStyle = document.createElement("style");
    this.userStyle.setAttribute(THEME_STYLE_LAYER_ATTRIBUTE.user, "");
    this.syncUserCss(options.userCss);

    /**
     * The theme shadow root layers its styles in the reference order from
     * THEME_STYLE_LAYER_ORDER: base -> preset -> user. The preset element is
     * created inert here and filled in by applyThemePreset, and the user layer
     * is always appended last so custom CSS stays the final cascade layer.
     */
    const layers: Record<ThemeStyleLayer, HTMLStyleElement> = {
      base: baseStyle,
      preset: this.presetStyle,
      user: this.userStyle,
    };

    const content = document.createElement("div");
    content.innerHTML = THEME_MARKUP;
    this.themeRoot.append(
      ...THEME_STYLE_LAYER_ORDER.map((layer) => layers[layer]),
      ...Array.from(content.childNodes),
    );

    this.exitButton = document.createElement("button");
    this.exitButton.type = "button";
    this.exitButton.setAttribute("data-vn-exit", "");
    this.exitButton.setAttribute("aria-label", options.exitLabel ?? "Back to chat");
    this.exitButton.textContent = "Back to chat";

    shell.append(themeHost, this.exitButton);
    this.outerRoot.append(outerStyle, shell);
    options.mount.append(this.host);

    this.root = queryRequired(this.themeRoot, "[data-vn-root]");
    this.root.dataset.vnReaderFirst = "true";
    this.workspace = new ReaderWorkspace(shell, themeHost, () => { this.toggleSkip(false); this.toggleAutoPlay(false); }, () => this.focus(), () => this.callbacks.onExit?.());
    shell.addEventListener("lumiglyphics:bookmark-toggle", () => { this.toggleBookmark(); });
    shell.addEventListener("lumiglyphics:skip-toggle", () => { this.toggleSkip(); });
    this.preparationPreview=new PreparationPreview(this.root);
    this.commuteBar = new CommuteAudioBar({
      onPrevious: () => this.previous(),
      onTogglePlay: () => this.toggleAutoPlay(),
      onNext: () => this.advance(),
      onExit: () => {
        this.toggleAutoPlay(false);
        this.callbacks.onReaderPreferencesChange?.(
          normalizeReaderPreferences({ ...this.readerPreferences, commuteModeEnabled: false }),
        );
      },
    });
    this.root.append(this.commuteBar.element);
    this.applyThemePreset(options.themePreset ?? "lumiverse");
    this.scene = queryRequired(this.themeRoot, "[data-vn-scene]");
    this.castStage = new CastStage(this.root,this.createImage);
    this.castStage.setOpenCharacterHandler((name) => this.folioOpenCallback?.(name));
    this.rpgHud.mount(this.root, this.root);
    this.sceneImages = Array.from(this.themeRoot.querySelectorAll<HTMLImageElement>("[data-vn-scene-image]"));
    this.sceneBackdropEl = this.themeRoot.querySelector<HTMLImageElement>("[data-vn-scene-backdrop]");
    this.fallbackSceneryEl = this.themeRoot.querySelector<HTMLElement>("[data-vn-fallback-scenery]");
    this.syncFallbackScenery();
    this.activeImageEl = queryRequired(this.themeRoot, "[data-vn-scene-image][data-vn-layer='active']");
    this.incomingImageEl = queryRequired(this.themeRoot, "[data-vn-scene-image][data-vn-layer='incoming']");
    this.sceneImage = this.activeImageEl;
    this.flashOverlay = queryRequired(this.themeRoot, "[data-vn-flash]");
    this.fxOverlay = queryRequired(this.themeRoot, "[data-vn-fx]");
    this.ambientOverlay = queryRequired(this.themeRoot, "[data-vn-ambient]");
    this.root.dataset.vnFilmGrain = "false";
    this.ambientOverlay.dataset.vnFilmGrain = "false";
    this.chapterCard = queryRequired(this.themeRoot, "[data-vn-chapter-card]");
    this.chapterCard.onclick = () => this.dismissChapterCard();
    this.setSceneImageFit(options.sceneImageFit ?? "cover");
    this.statusStack = queryRequired(this.themeRoot, "[data-vn-status-stack]");
    this.emptyState = queryRequired(this.themeRoot, "[data-vn-empty-state]");
    this.narrative = queryRequired(this.themeRoot, "[data-vn-narrative]");
    this.beatPillsEl = this.themeRoot.querySelector<HTMLElement>("[data-vn-beat-pills]");
    this.speaker = queryRequired(this.themeRoot, "[data-vn-speaker]");
    this.dialogueText = queryRequired(this.themeRoot, "[data-vn-dialogue-text]");
    this.dialogueLive = this.themeRoot.querySelector<HTMLElement>("[data-vn-dialogue-live]");
    this.speechReadAlong=new ParagraphReadAlong(this.dialogueText);
    this.progress = queryRequired(this.themeRoot, "[data-vn-progress]");
    this.readingState = queryRequired(this.themeRoot, "[data-vn-reading-state]");
    this.sceneHud = this.themeRoot.querySelector<HTMLElement>("[data-vn-scene-hud]");
    this.scrubber = this.themeRoot.querySelector<HTMLElement>("[data-vn-scrubber]");
    this.cleanToggle = this.themeRoot.querySelector<HTMLButtonElement>("[data-vn-clean-toggle]");
    this.cleanRestore = this.themeRoot.querySelector<HTMLButtonElement>("[data-vn-clean-restore]");
    this.interactionHint = queryRequired(this.themeRoot, "[data-vn-interaction-hint]");
    this.skipDescriptionEl = queryRequired(this.themeRoot, "[data-vn-skip-description]");
    this.continueButton = queryRequired(this.themeRoot, "[data-vn-continue]");
    this.previousButton = queryRequired(this.themeRoot, "[data-vn-control='previous']");
    this.interaction = queryRequired(this.themeRoot, "[data-vn-interaction]");
    this.choiceList = queryRequired(this.themeRoot, "[data-vn-choice-list]");
    this.gameChoiceList = queryRequired(this.themeRoot, "[data-vn-game-choices]");
    this.gameMoves=document.createElement('details');this.gameMoves.dataset.vnGameMoves='';
    this.gameMovesSummary=document.createElement('summary');this.gameMovesSummary.textContent='Available moves';
    this.gameChoiceList.parentElement!.insertBefore(this.gameMoves,this.gameChoiceList);this.gameMoves.append(this.gameMovesSummary,this.gameChoiceList);
    this.inputForm = queryRequired(this.themeRoot, "[data-vn-input-form]");
    this.input = queryRequired(this.themeRoot, "[data-vn-input]");
    this.steeringBar = document.createElement("div");
    this.steeringBar.dataset.vnSteeringChips = "";
    this.steeringBar.setAttribute("role", "group");
    this.steeringBar.setAttribute("aria-label", "Story direction chips");
    for (const chip of STORY_STEERING_CHIPS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.vnSteeringChip = chip.id;
      btn.setAttribute("aria-pressed", "false");
      btn.title = `${chip.note} (attaches as tone seal on send)`;
      btn.textContent = `${chip.icon} ${chip.label}`;
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        if (this.activeSteeringIds.has(chip.id)) this.activeSteeringIds.delete(chip.id);
        else this.activeSteeringIds.add(chip.id);
        btn.setAttribute("aria-pressed", String(this.activeSteeringIds.has(chip.id)));
        this.input.focus();
      });
      this.steeringBar.append(btn);
      this.steeringButtons.push({ chip, button: btn });
    }
    this.contextChoicesBar = document.createElement("div");
    this.contextChoicesBar.dataset.vnContextChoices = "";
    this.contextChoicesBar.setAttribute("role", "group");
    this.contextChoicesBar.setAttribute("aria-label", "Suggested story actions");
    this.contextChoicesBar.hidden = true;
    this.inputForm.insertBefore(this.contextChoicesBar, this.input);
    this.inputForm.insertBefore(this.steeringBar, this.input);
    this.submitButton = queryRequired(this.themeRoot, "[data-vn-submit]");
    this.moveDraftEditor=new ReplyDraftEditor(()=>this.state.draft,(text,mode)=>{
      const selection=this.moveDraftSelection;
      if(!selection||selection.epoch!==this.moveDraftEpoch||!this.actionDraftsEnabled||this.gameBusy||!selectVnStageView(this.state).acceptsInput||!this.gameChoices.some(choice=>gameMoveKey(choice)===selection.key))return false;
      const merged=mergeInteractionDraft(this.state.draft,text,mode);
      if(merged===null||!this.storeReplyDraft(merged))return false;
      this.closeMoveDraft();this.input.focus();return true;
    },()=>{this.closeMoveDraft();if(!this.gameMoves.hidden)this.gameMovesSummary.focus();else if(selectVnStageView(this.state).showStandardInput)this.input.focus();else this.focus();});
    this.moveDraftEditor.host.dataset.vnMoveDraft='';
    const moveHelp=document.createElement('p');moveHelp.textContent='Edit as an ordinary story reply. Move odds and automatic checks do not apply; nothing is sent until Send.';
    this.moveDraftEditor.host.prepend(moveHelp);this.interaction.insertBefore(this.moveDraftEditor.host,this.gameMoves);
    this.logButton = queryRequired(this.themeRoot, "[data-vn-control='log']");
    this.autoButton = queryRequired(this.themeRoot, "[data-vn-control='auto']");
    this.autoBar = this.themeRoot.querySelector<HTMLElement>(".vn-auto-bar");
    this.skipButton = queryRequired(this.themeRoot, "[data-vn-control='skip']");
    this.backlogModal = queryRequired(this.themeRoot, "[data-vn-backlog]");
    this.backlogClose = queryRequired(this.themeRoot, "[data-vn-backlog-close]");
    this.backlogContent = queryRequired(this.themeRoot, "[data-vn-backlog-content]");

    if (typeof options.textSpeed === "number") this.setTextSpeed(options.textSpeed);
    if (typeof options.autoPlayDelay === "number") this.setAutoPlayDelay(options.autoPlayDelay);
    if (options.skipMode) this.setSkipMode(options.skipMode);
    this.skipDescriptionEl.textContent = skipDescription(this.skipMode);

    const onDocumentToggle = (open: boolean) => {
      if (open) this.panelMount.dataset.vnDocumentOpen = "true";
      else delete this.panelMount.dataset.vnDocumentOpen;
    };
    const onDossierToggle = (open: boolean) => {
      if (open) shell.dataset.vnDossierOpen = "true";
      else delete shell.dataset.vnDossierOpen;
    };
    this.dossiers=new StageDossiers(this.root,this.dialogueText,queryRequired(this.themeRoot,"[data-vn-controls]"),()=>{this.toggleSkip(false);this.holdAutoPlay();},()=>this.checkAutoPlay(),prefs=>this.callbacks.onTooltipPreferencesChange?.(prefs),{
      current:()=>this.state.draft,
      apply:text=>this.storeReplyDraft(text),
      focus:()=>{this.syncComposeUi();if(selectVnStageView(this.state).showStandardInput)this.input.focus();else{const p=this.state.draft.trim().slice(0,36);this.setActivity(p?`Drafted: "${p}…" (tap the message bar to edit/send)`:'Action saved to Reply Draft (tap the message bar to edit).','success');this.focus();}}
    },onDocumentToggle,onDossierToggle,()=>null);
    this.dossiers.connectWorkspace(this.workspace, shell);
    this.dossiers.setParagraphJumper((idx) => { this.jumpToParagraph(idx); this.focus(); });
    this.dossiers.setLightboxOpener((src, title) => FullscreenLightbox.open({ src, title, subtitle: "Document Close-up Inspection", themeSource: this.root }));
    this.blueprintMiniMap = new BlueprintMiniMapDrawer(this.root, () => {
      this.dossiers.openTrayFromStage();
    });
    const captionSceneTrigger = this.themeRoot.querySelector<HTMLElement>("[data-vn-caption-scene]");
    if (captionSceneTrigger) {
      const activateBlueprint = (e: Event) => {
        if (captionSceneTrigger.getAttribute("data-vn-blueprint-trigger") !== "true") return;
        e.stopPropagation();
        e.preventDefault();
        const locLabel = (captionSceneTrigger.textContent || "SCENE").trim();
        this.blueprintMiniMap.open(this.storyDnaSnapshot, locLabel, captionSceneTrigger);
      };
      captionSceneTrigger.addEventListener("click", activateBlueprint);
      captionSceneTrigger.addEventListener("keydown", (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") activateBlueprint(e);
      });
    }
    this.propOverlay = new StagePropOverlay(this.panelMount, {
      onOpenChange: (open) => {
        if (open) { this.toggleSkip(false); this.holdAutoPlay(); }
        else if (!this.destroyed) { this.checkAutoPlay(); }
      },
      onQuoteInReply: (card) => this.quoteVisualPropInReply(card),
      getThemeVars: () => {
        const cs = typeof getComputedStyle === "function" ? getComputedStyle(this.root) : null;
        const vars: import("./panel-document.js").PanelThemeVars = {};
        const paper = cs?.getPropertyValue("--vn-shell-panel").trim(); if (paper) vars["--vn-paper"] = paper;
        const ink = cs?.getPropertyValue("--vn-shell-text").trim(); if (ink) vars["--vn-ink"] = ink;
        const muted = cs?.getPropertyValue("--vn-shell-muted").trim(); if (muted) vars["--vn-muted"] = muted;
        const accent = cs?.getPropertyValue("--vn-shell-accent").trim(); if (accent) vars["--vn-accent"] = accent;
        const border = cs?.getPropertyValue("--vn-shell-border").trim(); if (border) vars["--vn-border"] = border;
        return vars;
      },
    });
    this.composeToggle = this.themeRoot.querySelector<HTMLButtonElement>("[data-vn-compose-toggle]");
    this.composeBadge = this.themeRoot.querySelector<HTMLElement>("[data-vn-compose-badge]");
    this.quickReplyDrawer = this.themeRoot.querySelector<HTMLElement>("[data-vn-quick-reply]");
    this.quickReplyInput = this.themeRoot.querySelector<HTMLTextAreaElement>("[data-vn-quick-reply-input]");
    const inlineComposer = this.themeRoot.querySelector<HTMLFormElement>("[data-vn-inline-composer]");
    const inlineInput = this.themeRoot.querySelector<HTMLInputElement>("[data-vn-inline-message]");
    const inlineSend = this.themeRoot.querySelector<HTMLButtonElement>("[data-vn-inline-send]");
    if (inlineComposer && inlineInput) {
      inlineComposer.addEventListener("click", (e) => e.stopPropagation());
      inlineInput.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          inlineInput.blur();
          return;
        }
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          const text = (inlineInput.value || this.state.draft).trim();
          if (!text || selectVnStageView(this.state).isBusy || this.state.isUserTurn) return;
          inlineInput.value = "";
          if (inlineSend) inlineSend.disabled = true;
          void this.submitQuickReply(text);
        }
      });
      inlineInput.addEventListener("input", () => {
        this.storeReplyDraft(inlineInput.value);
        if (inlineSend) inlineSend.disabled = !inlineInput.value.trim();
      });
      const triggerInlineSubmit = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        const text = (inlineInput.value || this.state.draft).trim();
        if (!text || selectVnStageView(this.state).isBusy || this.state.isUserTurn) return;
        inlineInput.value = "";
        if (inlineSend) inlineSend.disabled = true;
        void this.submitQuickReply(text);
      };
      inlineComposer.addEventListener("submit", triggerInlineSubmit);
      inlineSend?.addEventListener("click", triggerInlineSubmit);
    }
    if (!this.dialogueSheet) {
      this.dialogueSheet = new DialogueSheet(this.root, queryRequired(this.themeRoot, "[data-vn-dialogue]"), () => {
        this.toggleAutoPlay(false);
        this.toggleSkip(false);
      }, next => this.callbacks.onReaderPreferencesChange?.(next), () => this.toggleAutoPlay());
      this.dialogueSheet.setAutoPlayActive(this.isAutoPlay);
    }
    this.bindEvents();
    this.updateControlButtons();
    this.render(null);
  }

  setDocumentArtRequester(fn: (documentId: string, throughParagraphIndex: number, forceRegenerate?: boolean) => void): void {
    this.dossiers.setDocumentArtRequester(fn);
  }

  applyDocumentImageStatus(msg: { documentId: string; contentHash: string; status: "generating" | "ready" | "failed"; imageId?: string; imageUrl?: string; error?: string }): void {
    this.dossiers.applyDocumentImageStatus(msg);
  }

  setFolioOpener(fn: (charName: string) => void): void {
    this.folioOpenCallback = fn; this.dossiers.setFolioOpener(fn);
  }
  setNpcActionToolsHandler(fn: Parameters<StageDossiers["setNpcActionToolsHandler"]>[0]): void {
    this.dossiers.setNpcActionToolsHandler(fn);
  }
  buildNpcSceneActionTools(charName: string): ReturnType<StageDossiers["buildNpcActionTools"]> {
    return this.dossiers.buildNpcActionTools(charName);
  }

  private inferredOutfits: ReadonlyMap<string, string> = new Map();
  private storyDnaSnapshot: StoryDNASet | null = null;
  setStoryDna(storyDna: StoryDNASet): void {
    this.storyDnaSnapshot = storyDna;
    this.inferredOutfits = inferredSceneOutfits(storyDna);
    this.dossiers.setStoryDna(storyDna);
    this.syncCaptionBlueprintAffordance();
    if (this.state.phase === "awaiting-input") this.renderContextChoices();
  }
  setStoryDnaRequester(fn: StoryDnaRequester): void { this.dossiers.setStoryDnaRequester(fn); }
  setRescanLoreRequester(fn: () => void): void { this.dossiers.setRescanLoreRequester(fn); }
  setStoryDnaError(error: string): void { this.dossiers.setStoryDnaError(error); }
  setLocationArtLibrary(library: LocationArtLibrary): void { this.dossiers.setLocationArtLibrary(library); }
  setLocationArtRequester(fn: (action: LocationArtAction) => void): void { this.dossiers.setLocationArtRequester(fn); }

  setBondBranch(branch: string): void {
    if (this.bondBranch === branch) return;
    this.bondBranch = branch;
    this.bondAffinities.clear();
    this.pendingBondCelebration = undefined;
    this.dismissBondBanner();
  }

  setCharacterDnaLibrary(library: Record<string, CharacterDNA>, celebrate = true): void {
    const nextSnapshots = new Map<string, number>();
    const nextAffinities = new Map<string, number>();
    const canCelebrate = celebrate && this.bondBranch !== undefined
      && this.readerPreferences?.confidantCutInsEnabled !== false && !this.isSuspended;
    for (const character of Object.values(library)) {
      for (const relationship of character.relationships ?? []) {
        const affinity = relationship.affinity ?? 0;
        if (Math.abs(affinity) >= Math.abs(nextSnapshots.get(character.id) ?? 0)) {
          nextSnapshots.set(character.id, affinity);
        }
        const key = JSON.stringify([character.id, relationship.targetName.trim().toLowerCase()]);
        nextAffinities.set(key, affinity);
        const oldAffinity = this.bondAffinities.get(key);
        if (!canCelebrate || oldAffinity === undefined || affinity <= oldAffinity) continue;
        const tier = bondTier(affinity);
        if (tier === bondTier(oldAffinity) && affinity - oldAffinity < 12) continue;
        const eventKey = JSON.stringify([this.bondBranch, key, tier, affinity]);
        if (this.seenBondCelebrations.has(eventKey)) continue;
        this.pendingBondCelebration = {
          key: eventKey, relationshipKey: key, name: character.name, target: relationship.targetName,
          label: relationship.dynamicLabel || tier, affinity, tier,
        };
      }
    }
    this.bondSnapshots = nextSnapshots;
    if (celebrate) this.bondAffinities = nextAffinities;
    this.characterDnaLibrary = { ...library };
    this.dossiers.setCharacterDnaLibrary(this.characterDnaLibrary);
    if (this.state.phase === "awaiting-input") this.flushBondCelebration();
  }

  private flushBondCelebration(): void {
    const pending = this.pendingBondCelebration;
    if (!pending || this.destroyed || this.isSuspended || this.isTyping || this.isAutoPlay || this.isSkipping
      || this.isRewinding || this.isBacklogOpen || this.workspace.isOpen() || this.dossiers.isOpen()
      || this.root.dataset.vnCleanView === "true" || this.dialogueSheet?.isHidden()) return;
    this.pendingBondCelebration = undefined;
    if (this.readerPreferences?.confidantCutInsEnabled === false
      || this.bondAffinities.get(pending.relationshipKey) !== pending.affinity) return;
    this.seenBondCelebrations.add(pending.key);
    if (this.seenBondCelebrations.size > 128) {
      const oldest = this.seenBondCelebrations.values().next().value;
      if (oldest !== undefined) this.seenBondCelebrations.delete(oldest);
    }
    this.showBondResonanceBanner(pending);
  }

  getDirectorOutfits(subject: string | undefined): QuickDirectorOutfitOption[] {
    if (!subject) return [];
    const character = findCharacterDNA(this.characterDnaLibrary, subject);
    const saved: QuickDirectorOutfitOption[] = character
      ? Object.entries(character.wardrobeStates ?? {})
          .filter(([key, outfit]) => key.trim() && outfit.trim())
          .map(([key, outfit]) => ({
            charId: character.id,
            charName: character.name,
            key,
            outfit,
            active: character.activeWardrobeKey === key || character.activeOutfit === outfit,
          }))
      : [];
    const candidateNames = [character?.name, subject].filter((v): v is string => Boolean(v?.trim()));
    let inferred: string | undefined;
    for (const candidate of candidateNames) {
      const hit = this.inferredOutfits.get(candidate.trim().toLowerCase());
      if (hit?.trim()) {
        inferred = hit.trim();
        break;
      }
    }
    if (inferred && !saved.some((opt) => opt.outfit.trim().toLowerCase() === inferred!.toLowerCase())) {
      saved.unshift({
        charId: character?.id ?? "",
        charName: character?.name ?? subject,
        key: "__scene_inferred__",
        outfit: inferred,
        active: false,
        sceneInferred: true,
      });
    }
    return saved;
  }

  setCharacterDnaSaver(fn: (dna: CharacterDNA) => void): void {
    this.dnaSaveRequester = fn;
    this.dossiers.setCharacterDnaSaver(fn);
  }

  predecodeUpcomingImages(urls: readonly string[]): void {
    if (typeof Image !== "function") return;
    let scheduled = 0;
    for (const raw of urls) {
      const url = typeof raw === "string" ? raw.trim() : "";
      if (!url || this.predecodedUrls.has(url)) continue;
      this.predecodedUrls.add(url);
      if (this.predecodedUrls.size > 96) {
        const first = this.predecodedUrls.values().next().value;
        if (first) this.predecodedUrls.delete(first);
      }
      try {
        const img = new Image();
        img.decoding = "async";
        img.src = url;
        if (typeof img.decode === "function") img.decode().catch(() => {});
      } catch {
        // Pre-decoding is opportunistic.
      }
      scheduled += 1;
      if (scheduled >= 3) break;
    }
  }

  private dismissBondBanner(): void {
    this.bondBannerEl?.remove();
    this.bondBannerEl = null;
    if (this.bondBannerTimer) { clearTimeout(this.bondBannerTimer); this.bondBannerTimer = null; }
  }

  public dismissScenePostcard(): void {
    this.scenePostcardCleanup?.();
    this.scenePostcardCleanup = null;
    this.scenePostcardEl?.remove();
    this.scenePostcardEl = null;
    this.workspace?.worldStrip?.setAttribute("aria-expanded", "false");
  }

  private toggleScenePostcard(): void {
    if (this.scenePostcardEl) {
      this.dismissScenePostcard();
      return;
    }
    const atmo = this.state.worldAtmosphere?.length
      ? atmosphereForPosition({ worldAtmosphere: [...this.state.worldAtmosphere] }, this.state.currentParagraphIndex)
      : null;
    const summary = this.dossiers.scenePostcardSummary();
    if (!atmo && !summary.locationName && !summary.documents.length && !summary.presentCast.length) return;
    const pop = createScenePostcardPopover(
      {
        locationName: summary.locationName ?? this.turnLocation ?? undefined,
        locationImageUrl: summary.locationImageUrl ?? this.state.displayedImage?.url,
        lighting: summary.lighting,
        atmosphere: atmo,
        presentCast: summary.presentCast,
        documents: summary.documents,
      },
      {
        onClose: () => this.dismissScenePostcard(),
        onOpenLens: () => {
          if (!this.dossiers.openTrayFromStage()) {
            this.workspace.open("story", this.workspace.worldStrip);
          }
        },
        onOpenCharacter: (charName) => {
          if (this.folioOpenCallback) {
            this.folioOpenCallback(charName);
          } else {
            this.workspace.open("character", this.workspace.worldStrip);
          }
        },
        onOpenDocument: (docId) => {
          if (!this.dossiers.openDocumentById(docId, this.workspace.worldStrip)) {
            this.dossiers.openTrayFromStage();
          }
        },
      },
    );
    const hostEl = this.root;
    hostEl.append(pop);
    this.scenePostcardEl = pop;
    this.workspace.worldStrip.setAttribute("aria-expanded", "true");
    const doc = this.root.ownerDocument;
    const onOutside = () => this.dismissScenePostcard();
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        this.dismissScenePostcard();
      }
    };
    doc?.addEventListener?.("click", onOutside);
    doc?.addEventListener?.("keydown", onEsc, { capture: true });
    this.scenePostcardCleanup = () => {
      doc?.removeEventListener?.("click", onOutside);
      doc?.removeEventListener?.("keydown", onEsc, { capture: true });
    };
  }

  private dismissTransientOverlays(): void {
    this.dismissChapterCard();
    this.closeSpeakerPeek();
    this.closeThoughtPopover();
    this.dismissBondBanner();
    this.dismissScenePostcard();
    this.propOverlay?.close();
  }

  private showBondResonanceBanner(info: BondCelebration): void {
    if (this.destroyed || this.readerPreferences?.confidantCutInsEnabled === false) return;
    this.dismissBondBanner();
    this.callbacks.onFoley?.("bond_chime", 0.35);
    const el = document.createElement("div");
    el.dataset.vnBondBanner = "";
    el.setAttribute("role", "status");
    const avatarUrl = this.dossiers.speakerAvatarUrl?.(info.name);
    if (avatarUrl) {
      const av = document.createElement("img");
      av.src = avatarUrl;
      av.alt = "";
      av.style.cssText = "width:32px;height:32px;border-radius:50%;object-fit:cover;float:left;margin-right:10px;border:1px solid var(--vn-shell-accent,#85d9fa);";
      el.append(av);
    }
    const eyebrow = document.createElement("div");
    eyebrow.dataset.vnBondTier = "";
    eyebrow.textContent = `✦ Bond Resonance · ${info.tier}`;
    const title = document.createElement("strong");
    title.textContent = `${info.name} → ${info.target}`;
    const meta = document.createElement("small");
    meta.textContent = `${info.label} (${info.affinity >= 0 ? `+${info.affinity}` : info.affinity})`;
    el.append(eyebrow, title, meta);
    el.style.cursor = "pointer";
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      this.dismissBondBanner();
      this.folioOpenCallback?.(info.name);
    });
    this.root.append(el);
    this.bondBannerEl = el;
    this.bondBannerTimer = setTimeout(() => {
      this.bondBannerEl?.remove();
      this.bondBannerEl = null;
      this.bondBannerTimer = null;
    }, 4200);
  }

  private closeSpeakerPeek(): void {
    this.speakerPeekEl?.remove();
    this.speakerPeekEl = null;
  }

  private toggleSpeakerPeek(): void {
    if (this.speakerPeekEl) { this.closeSpeakerPeek(); return; }
    const name = this.speaker.textContent?.trim() || "";
    if (!name) return;
    const char = findCharacterDNA(this.characterDnaLibrary, name);
    const card = document.createElement("div");
    card.dataset.vnSpeakerPeek = "";
    card.style.cssText = "position:relative;margin-top:6px;padding:10px 12px;border-radius:12px;border:1px solid var(--vn-shell-border, rgba(255,255,255,0.16));background:var(--vn-shell-panel, rgba(15,23,42,0.95));color:var(--vn-shell-text, #f8fafc);box-shadow:var(--vn-shell-shadow, 0 12px 28px rgba(0,0,0,0.45));display:flex;flex-direction:column;gap:8px;max-width:340px;z-index:24;";
    card.addEventListener("click", (e) => e.stopPropagation());

    const head = document.createElement("div");
    head.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const title = document.createElement("strong");
    title.style.cssText = "font-size:13px;color:var(--vn-shell-text, #fff);";
    title.textContent = char ? char.name : name;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", "Close quick peek");
    closeBtn.style.cssText = "border:none;background:transparent;color:var(--vn-shell-muted, #94a3b8);font-size:16px;cursor:pointer;min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;padding:0 10px;";
    closeBtn.addEventListener("click", () => this.closeSpeakerPeek());
    head.append(title, closeBtn);
    card.append(head);

    if (char) {
      const authoredOutfit = char.locked || char.activeWardrobeKey || (char.activeOutfit && !char.autoDiscovered);
      const outfit = (authoredOutfit ? char.activeOutfit : this.inferredOutfits.get(name.toLowerCase()) ?? char.activeOutfit)
        || char.signatureOutfit;
      const summary = [
        char.demeanor ? char.demeanor : "",
        outfit ? `Wearing: ${outfit}` : ""
      ].filter(Boolean).join(" · ");
      if (summary) {
        const sub = document.createElement("div");
        sub.style.cssText = "font-size:11px;color:var(--vn-shell-muted,#cbd5e1);line-height:1.4;";
        sub.textContent = summary;
        card.append(sub);
      }
      const wardrobeEntries = Object.entries(char.wardrobeStates ?? {});
      if (wardrobeEntries.length > 0 && this.dnaSaveRequester) {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;";
        const lbl = document.createElement("span");
        lbl.style.cssText = "font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:var(--vn-shell-muted,#94a3b8);";
        lbl.textContent = "Wardrobe:";
        row.append(lbl);
        for (const [key, outfit] of wardrobeEntries.slice(0, 6)) {
          const btn = document.createElement("button");
          btn.type = "button";
          const active = char.activeWardrobeKey === key || char.activeOutfit === outfit;
          btn.textContent = key;
          btn.style.cssText = `min-height:44px;padding:6px 12px;border-radius:999px;font-size:11px;cursor:pointer;border:1px solid ${active ? "var(--vn-shell-accent,rgba(110,231,183,0.75))" : "var(--vn-shell-border,rgba(255,255,255,0.18))"};background:${active ? "color-mix(in srgb,var(--vn-shell-accent,#6ee7b7) 18%,transparent)" : "var(--vn-shell-button,rgba(255,255,255,0.06))"};color:var(--vn-shell-text,#f8fafc);`;
          btn.addEventListener("click", () => {
            const nextDna: CharacterDNA = { ...char, activeWardrobeKey: key, activeOutfit: outfit, lastUpdated: Date.now() };
            this.characterDnaLibrary[char.id] = nextDna;
            this.dnaSaveRequester?.(nextDna);
            this.closeSpeakerPeek();
            this.toggleSpeakerPeek();
          });
          row.append(btn);
        }
        card.append(row);
      }
    }

    const quickRow = document.createElement("div");
    quickRow.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;";
    const draftIntoComposer = (snippet: string) => {
      const merged = mergeInteractionDraft(this.state.draft, snippet, "insert") ?? snippet;
      this.dispatch({ type: "set-draft", draft: merged });
      const input = this.themeRoot.querySelector<HTMLInputElement>("[data-vn-inline-message]");
      if (input) {
        input.value = merged;
        input.focus?.();
      }
      this.closeSpeakerPeek();
    };
    const askBtn = document.createElement("button");
    askBtn.type = "button";
    askBtn.dataset.vnQuickAsk = "";
    askBtn.textContent = `Ask ${name}`;
    askBtn.style.cssText = "min-height:44px;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:650;cursor:pointer;border:1px solid var(--vn-shell-border,rgba(255,255,255,0.18));background:var(--vn-shell-button,rgba(255,255,255,0.08));color:var(--vn-shell-text,#f8fafc);";
    askBtn.addEventListener("click", () => draftIntoComposer(`${name}, `));
    const examBtn = document.createElement("button");
    examBtn.type = "button";
    examBtn.dataset.vnQuickExamine = "";
    examBtn.textContent = "Examine";
    examBtn.style.cssText = "min-height:44px;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:650;cursor:pointer;border:1px solid var(--vn-shell-border,rgba(255,255,255,0.18));background:var(--vn-shell-button,rgba(255,255,255,0.08));color:var(--vn-shell-text,#f8fafc);";
    examBtn.addEventListener("click", () => draftIntoComposer(`*looks closely at ${name}* `));
    quickRow.append(askBtn, examBtn);
    card.append(quickRow);

    if (this.folioOpenCallback) {
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.textContent = "📖 Open Character Folio";
      openBtn.style.cssText = "align-self:flex-start;min-height:44px;padding:8px 14px;border-radius:6px;border:1px solid rgba(110,231,183,0.45);background:rgba(110,231,183,0.12);color:#a7f3d0;font-size:12px;font-weight:600;cursor:pointer;";
      openBtn.addEventListener("click", () => {
        this.closeSpeakerPeek();
        this.folioOpenCallback?.(name);
      });
      card.append(openBtn);
    }

    if (this.speaker.parentElement) {
      this.speaker.parentElement.style.position ||= "relative";
    }
    card.style.position = "absolute";
    card.style.bottom = "100%";
    card.style.left = "0";
    card.style.zIndex = "30";
    this.speaker.parentElement?.append(card);
    this.speakerPeekEl = card;
  }
  setTooltipPreferences(prefs:TooltipPreferences):void {this.actionDraftsEnabled=prefs.enabled&&prefs.actionsEnabled;this.dossiers.setPreferences(prefs);if(!this.actionDraftsEnabled)this.closeMoveDraft();const view=selectVnStageView(this.state);this.renderInteraction(view.showChoices,view.showStandardInput,view.isBusy);}

  private storeReplyDraft(text:string):boolean {if(this.destroyed||selectVnStageView(this.state).isBusy||this.state.isUserTurn)return false;this.toggleAutoPlay(false);this.toggleSkip(false);this.dispatch({type:'set-draft',draft:text});return true;}
  private closeMoveDraft():void {this.moveDraftSelection=null;this.moveDraftEditor.close();delete this.panelMount.dataset.vnMoveDraftOpen;}

  setSpeechProgress(progress:SpeechPlaybackProgress|null):void{if(this.speechReadAlong.update(progress))this.dismissChapterCard();}
  setSpeechTag(marker:SpeechTagMarker|undefined):void {
    this.speechTag=marker;
    this.renderSpeechTag();
  }
  setChoiceEchoes(echoes: readonly ChoiceEcho[] | undefined): void {
    this.choiceEchoes = echoes ?? [];
    this.renderChoiceEcho();
  }
  private renderChoiceEcho(): void {
    const existing = this.themeRoot.querySelector<HTMLElement>("[data-vn-choice-echo]");
    const match = this.state.mode === "cyoa" && !this.isReadingUserParagraph()
      ? this.choiceEchoes.find((e) => e.paragraphIndex === this.state.currentParagraphIndex)
      : undefined;
    if (!match) {
      existing?.remove();
      return;
    }
    const badge = existing ?? document.createElement("div");
    badge.dataset.vnChoiceEcho = "";
    badge.style.cssText = "font-size:12px;opacity:.88;margin:4px 0 6px;color:var(--vn-shell-accent,#85d9fa);";
    badge.textContent = `✦ An echo of «${match.choiceLabel}» lingers here.`;
    if (!existing) {
      this.dialogueText.parentElement?.insertBefore(badge, this.dialogueText);
    }
  }

  private renderSpeechTag():void {
    const previous = this.dialogueText.querySelectorAll('[data-vn-speech-tag]');
    if (previous.length) {
      for (const badge of previous) badge.remove();
      this.dialogueText.normalize();
      this.speechReadAlong.invalidateWords();
    }
    const marker = this.speechTag;
    const paragraph = selectVnStageView(this.state).paragraph;
    if (!marker || this.isTyping || paragraph?.id !== marker.paragraphId) return;
    for (const placement of [marker, ...(marker.additional ?? [])]) {
      this.insertSpeechTag(placement);
    }
    this.speechReadAlong.invalidateWords();
  }

  private insertSpeechTag(marker: SpeechTagPlacement): void {
    const badge=document.createElement('span');
    badge.dataset.vnSpeechTag=marker.tag;
    badge.setAttribute('role','img');
    badge.setAttribute('aria-label',`Speech tag ${marker.tag}`);
    const anchor = marker.before ?? marker.after;
    if(!anchor){
      this.dialogueText.prepend(badge);
    }else{
      const text=this.dialogueText.textContent??'';
      const bounds=anchorBounds(text,anchor);
      if(!bounds){
        badge.dataset.vnSpeechTag=`${marker.tag} · ${marker.before ? 'before' : 'after'} “${anchor}” in speech`;
        badge.setAttribute('aria-label',badge.dataset.vnSpeechTag);
        this.dialogueText.append(badge);
      }else{
        let remaining=marker.before ? bounds.start : bounds.end;
        const walker=document.createTreeWalker(this.dialogueText,NodeFilter.SHOW_TEXT);
        for(let node=walker.nextNode();node;node=walker.nextNode()){
          const length=node.textContent?.length??0;
          if(remaining<=length){
            const range=document.createRange();
            range.setStart(node,remaining);
            range.insertNode(badge);
            break;
          }
          remaining-=length;
        }
      }
    }
  }

  getState(): Readonly<VnStageState> {
    return this.state;
  }

  /** Keep a local unsent reply when only its presentation plan was revised. */
  restoreReplyDraft(draft: string): void {
    this.dispatch({ type: "set-draft", draft });
  }

  private isSuspended = false;

  resume(): void {
    this.isSuspended = false;
    if (this.isTyping) this.completeTypewriter();
    this.render(this.state.phase);
  }

  /** Freeze the reader before hiding it; reopening loads the saved cursor. */
  suspend(): void {
    this.pendingBondCelebration = undefined;
    this.speechReadAlong.clear();
    this.workspace.suspend();
    this.toggleAutoPlay(false);
    this.toggleSkip(false);
    this.clearAllTimers();
    this.dismissTransientOverlays();
    this.resetEffects();
    this.isSuspended = true;
  }

  getElement(): HTMLElement {
    return this.host;
  }

  focus(): void {
    this.root.focus({ preventScroll: true });
  }

  private syncAdoptedSheets(): void {
    if (!this.baseSheet || !("adoptedStyleSheets" in this.themeRoot)) return;
    const sheets: CSSStyleSheet[] = [this.baseSheet];
    if (this.presetSheet) sheets.push(this.presetSheet);
    if (this.userSheet) sheets.push(this.userSheet);
    this.themeRoot.adoptedStyleSheets = sheets;
  }

  private syncUserCss(css?: string): void {
    applyVnUserCss(this.userStyle, css);
    if (this.userSheet) {
      this.userSheet.replaceSync(this.userStyle.textContent ?? "");
      this.userStyle.textContent = "";
      this.syncAdoptedSheets();
    }
  }

  setUserCss(css: string): void {
    this.syncUserCss(css);
  }

  private resetDisplayEvaluation():void{
    this.displayEpoch++;this.displayPending?.controller.abort();this.displayPending=null;this.displayCache.clear();this.displayCacheBytes=0;this.displayNotice.hidden=true;
  }
  private showDisplayIssues(messages:string[]):void{
    if(!this.displayNotice.parentElement){this.displayNotice.dataset.vnDisplayRuleNotice='';this.displayNotice.setAttribute('role','status');this.displayNotice.style.cssText='font-size:12px;line-height:1.4;margin-top:6px;opacity:.8';this.dialogueText.after(this.displayNotice);}
    this.displayNotice.hidden=!messages.length;this.displayNotice.textContent=messages.slice(0,3).join(' ');
  }

  setDisplayRegexRules(rulesText: string): void {
    if(this.displayRulesText===rulesText)return;
    this.displayRulesText=rulesText;this.resetDisplayEvaluation();
    this.renderDialogueContent();
    if(!this.isTyping)this.dossiers.refresh(this.state.currentParagraphIndex);
  }

  setTextSpeed(speed: number): void {
    this.textSpeed = Math.max(0, Math.min(100, Math.round(speed)));
  }

  setAutoPlayDelay(delay: number): void {
    this.autoPlayDelay = Math.max(500, Math.min(10000, Math.round(delay)));
  }

  setSkipMode(mode: "read" | "all"): void {
    this.skipMode = mode === "all" ? "all" : "read";
    this.skipDescriptionEl.textContent = skipDescription(this.skipMode);
    this.skipButton.title = this.skipMode === "all" ? "Skip all text (S)" : "Skip read text (S)";
  }

  /** Reader text size multiplier (config `textScale`). Clamped to the config range. */
  setTextScale(scale: number): void {
    const next = Number.isFinite(scale) ? Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, scale)) : 1;
    this.textScale = Math.round(next * 100) / 100;
    this.root.style.setProperty("--vn-text-scale", String(this.textScale));
    this.root.style.setProperty("--reader-font", `${15 * this.textScale}px`);
    this.root.dataset.vnTextScale = String(this.textScale);
  }

  setReaderPreferences(rawPreferences: Partial<ReaderPreferences>): void { const preferences = normalizeReaderPreferences({ ...this.readerPreferences, ...rawPreferences });
    this.dossiers.setDramaticIronyLens(preferences.dramaticIronyLensEnabled === true);
    const commuteOn = preferences.commuteModeEnabled === true;
    if (commuteOn) this.root.dataset.vnCommuteMode = "true";
    else delete this.root.dataset.vnCommuteMode;
    this.commuteBar.setEnabled(commuteOn);
    if (preferences.readabilityScrim === false) {
      this.root.dataset.vnScrimEnabled = "false";
    } else {
      delete this.root.dataset.vnScrimEnabled;
    }
    if (preferences.atmosphericLighting === false) {
      this.root.dataset.vnAtmosphericLighting = "false";
      delete this.scene.dataset.vnAtmosphere;
    } else {
      delete this.root.dataset.vnAtmosphericLighting;
    }
    this.readerPreferences = preferences;
    if (this.state.displayedImage) this.updateSceneImage(this.state.displayedImage);
    this.root.dataset.vnCameraEnabled = String(preferences.virtualCameraEnabled !== false);
    this.root.dataset.vnCameraIntensity = preferences.cameraMotionIntensity ?? "full";
    if (preferences.confidantCutInsEnabled === false) {
      this.pendingBondCelebration = undefined;
      this.dismissBondBanner();
    }
    this.root.dataset.vnDialogueStyle = preferences.dialogueStyle ?? "preset";
    this.panelMount.dataset.vnDialogueStyle = preferences.dialogueStyle ?? "preset";
    if (preferences.typography) this.root.dataset.vnTypography = preferences.typography;
    if (preferences.typewriterAudio) this.typewriterAudio.setMode(preferences.typewriterAudio);
    if (typeof preferences.typewriterVolume === "number") this.typewriterAudio.setVolume(preferences.typewriterVolume);
    if (typeof preferences.backgroundOpacity === "number") {
      this.root.style.setProperty("--vn-sheet-opacity", String(preferences.backgroundOpacity));
      this.root.style.setProperty("--caption-opacity", String(preferences.backgroundOpacity));
      this.panelMount.style.setProperty("--vn-sheet-opacity", String(preferences.backgroundOpacity));
      this.panelMount.style.setProperty("--caption-opacity", String(preferences.backgroundOpacity));
      if (preferences.backgroundOpacity < 0.6) {
        this.root.dataset.vnLowOpacitySheet = "true";
      } else {
        delete this.root.dataset.vnLowOpacitySheet;
      }
    }
    const toolbarOpacity = typeof preferences.toolbarOpacity === "number" ? preferences.toolbarOpacity : 0.86;
    this.root.style.setProperty("--vn-toolbar-opacity", String(toolbarOpacity));
    this.panelMount.style.setProperty("--vn-toolbar-opacity", String(toolbarOpacity));
    if (toolbarOpacity < 0.6) {
      this.root.dataset.vnLowOpacityToolbar = "true";
    } else {
      delete this.root.dataset.vnLowOpacityToolbar;
    }
    if (!this.dialogueSheet) {
      this.dialogueSheet = new DialogueSheet(this.root, queryRequired(this.themeRoot, "[data-vn-dialogue]"), () => {
        this.toggleAutoPlay(false);
        this.toggleSkip(false);
      }, next => this.callbacks.onReaderPreferencesChange?.(next), () => this.toggleAutoPlay());
      this.dialogueSheet.setAutoPlayActive(this.isAutoPlay);
    }
    this.dialogueSheet?.setPreferences(preferences);
  }

  setSharedAudioContext(ctx: AudioContext | null): void {
    this.typewriterAudio.setSharedContext(ctx);
  }

  getBookmarkedParagraphs(): ReadonlySet<number> {
    return this.bookmarkedIndices;
  }

  toggleBookmark(): boolean {
    const idx = this.state.currentParagraphIndex;
    const cur = this.narrative.dataset.bookmarked === "true";
    const next = !cur;
    this.narrative.dataset.bookmarked = String(next);
    if (next) this.bookmarkedIndices.add(idx);
    else this.bookmarkedIndices.delete(idx);
    try {
      const key = `lumiglyphics.bookmark.${this.currentRenderedParagraphId || "default"}.${idx}`;
      if (next) globalThis.localStorage?.setItem(key, "1");
      else globalThis.localStorage?.removeItem(key);
    } catch {}
    return next;
  }

  triggerChapterCard(title: string, subtitle = "", eyebrow = "SCENE"): void {
    if (this.destroyed || this.readerPreferences?.chapterTitleCards === false) return;
    if (!title.trim()) return;
    this.callbacks.onFoley?.("bell_toll", 0.35);
    const eyebrowEl = this.chapterCard.querySelector<HTMLElement>("[data-vn-chapter-eyebrow]");
    const titleEl = this.chapterCard.querySelector<HTMLElement>("[data-vn-chapter-title]");
    const subEl = this.chapterCard.querySelector<HTMLElement>("[data-vn-chapter-subtitle]");
    if (eyebrowEl) eyebrowEl.textContent = eyebrow;
    if (titleEl) titleEl.textContent = title;
    const trimmedSub = subtitle.length > 96 ? `${subtitle.slice(0, 96).replace(/\s+\S*$/, "")}…` : subtitle;
    if (subEl) subEl.textContent = trimmedSub;
    this.chapterCard.hidden = false;
    this.chapterCard.dataset.vnActive = "true";
    if (this.chapterCardTimer !== null) clearTimeout(this.chapterCardTimer);
    this.chapterCardTimer = setTimeout(() => {
      this.dismissChapterCard();
    }, 2800);
  }

  dismissChapterCard(): void {
    if (this.chapterCardTimer !== null) {
      clearTimeout(this.chapterCardTimer);
      this.chapterCardTimer = null;
    }
    delete this.chapterCard.dataset.vnActive;
    this.chapterCard.hidden = true;
    const pending = this.pendingAfterChapterCard;
    this.pendingAfterChapterCard = null;
    pending?.();
  }

  showReaderText(): void {
    delete this.narrative.dataset.hidden;
    const view = selectVnStageView(this.state);
    this.narrative.hidden = view.paragraph === null;
    this.dialogueSheet?.setHidden(false);
  }

  getTextScale(): number {
    return this.textScale;
  }

  /**
   * Effect presentation level (config `effectIntensity`). The host already
   * filters explicit paragraph effects; "off" additionally silences the text
   * shake heuristic and any one-shot triggerEffect. Ambient overlays and the
   * OS reduced-motion preference are untouched.
   */
  setEffectIntensity(level: VnEffectIntensity): void {
    this.effectIntensity = level === "off" || level === "gentle" ? level : "full";
    this.root.dataset.vnEffectIntensity = this.effectIntensity;
    this.castStage.setMotionEnabled(this.effectIntensity !== "off");
    if (this.effectIntensity === "off") {
      delete this.scene.dataset.vnAtmosphere;
    }
  }

  getEffectIntensity(): VnEffectIntensity {
    return this.effectIntensity;
  }

  setFilmGrain(enabled: boolean): void {
    this.filmGrain = enabled;
    this.root.dataset.vnFilmGrain = enabled ? "true" : "false";
    this.ambientOverlay.dataset.vnFilmGrain = enabled ? "true" : "false";
  }

  setCinemaLetterbox(enabled: boolean): void {
    this.root.dataset.vnLetterbox = enabled ? "true" : "false";
    try { globalThis.localStorage?.setItem("lumiglyphics.cinemaLetterbox", enabled ? "true" : "false"); } catch {}
  }

  setSwipeIndex(swipeId: number | undefined): void {
    this.swipeNumber = typeof swipeId === "number" && Number.isFinite(swipeId) && swipeId > 0 ? Math.floor(swipeId) : 0;
  }

  getFilmGrain(): boolean {
    return this.filmGrain;
  }

  setDisabledSceneEffects(disabled: string[]): void {
    this.disabledSceneEffects = new Set(disabled);
    if (this.currentAmbient && this.disabledSceneEffects.has(this.currentAmbient)) {
      this.applyAmbient(null);
    }
  }

  getDisabledSceneEffects(): string[] {
    return [...this.disabledSceneEffects];
  }

  /**
   * Inline text effects mode (config `textEffects`). Written to the root as
   * `data-vn-text-effects` so CSS can play, freeze, or neutralize the
   * `[data-vn-text-fx]` spans produced by the dialogue formatter.
   */
  setTextEffects(mode: VisualNovelTextEffectMode): void {
    this.textEffectMode = mode === "static" || mode === "off" ? mode : "animated";
    this.root.dataset.vnTextEffects = this.textEffectMode;
    this.syncBacklogTextEffects();
  }

  /** History never animates text effects: "off" stays off, anything else is "static". */
  private syncBacklogTextEffects(): void {
    this.backlogContent.dataset.vnTextEffects = this.textEffectMode === "off" ? "off" : "static";
  }

  getTextEffects(): VisualNovelTextEffectMode {
    return this.textEffectMode;
  }

  isAutoPlaying(): boolean {
    return this.isAutoPlay;
  }

  advanceAfterSpeech(): void {
    if (this.destroyed || !this.isAutoPlay || this.isSkipping) return;
    if (this.isTyping) {
      this.completeTypewriter();
    }
    this.clearAutoPlayTimer();
    this.speechReadAlong.clear();
    const view = selectVnStageView(this.state);
    if (!view.canAdvance) {
      this.toggleAutoPlay(false);
      return;
    }
    this.autoPlayTimer = setTimeout(() => {
      this.autoPlayTimer = null;
      if (!this.destroyed && this.isAutoPlay) {
        this.advance();
      }
    }, 110);
  }

  toggleAutoPlay(force?: boolean): void {
    if (this.destroyed) return;
    this.lastSkipStop = null;
    const next = force !== undefined ? force : !this.isAutoPlay;
    const changed = next !== this.isAutoPlay;
    this.isAutoPlay = next;
    if (this.isAutoPlay) {
      this.isSkipping = false;
      this.clearSkipTimer();
      this.settleSceneCrossfade();
      this.updateControlButtons();
      if (this.isTyping) {
        this.completeTypewriter();
      }
      if (changed) this.callbacks.onAutoPlayChange?.(true);
      if (!this.isTyping) {
        this.onTextRenderFinished();
      }
    } else {
      this.clearAutoPlayTimer();
      this.speechReadAlong.clear();
      this.updateControlButtons();
      if (changed) this.callbacks.onAutoPlayChange?.(false);
    }
  }

  toggleSkip(force?: boolean): void {
    if (this.destroyed) return;
    this.lastSkipStop = null;
    this.isSkipping = force !== undefined ? force : !this.isSkipping;
    if (this.isSkipping) {
      const wasAutoPlay = this.isAutoPlay;
      this.isAutoPlay = false;
      this.clearAutoPlayTimer();
      this.updateControlButtons();
      if (wasAutoPlay) this.callbacks.onAutoPlayChange?.(false);
      if (this.isTyping) {
        this.completeTypewriter();
      } else {
        this.scheduleSkipAdvance();
      }
    } else {
      this.clearSkipTimer();
    this.settleSceneCrossfade();
      this.updateControlButtons();
    }
  }

  openEntity(id: string, trigger?: HTMLElement): void {
    if (this.destroyed) return;
    if (this.isTyping) this.completeTypewriter();
    this.dossiers.refresh(this.state.currentParagraphIndex);
    this.renderContextChoices();
    const shell = this.outerRoot.querySelector<HTMLElement>("[data-vn-shell]");
    if (shell) shell.dataset.vnDossierOpen = "true";
    this.dossiers.openEntityFromStage(id, trigger ?? this.root);
  }

  getRevealedThrough():number{return this.state.paragraphs.length?Math.min(this.state.highestRevealedIndex,this.state.paragraphs.length-1):-1;}

  getBacklogEntries(): ReadonlyArray<ScenePassage & { formatted: string }> {
    const through = this.state.currentParagraphIndex - (this.isTyping || this.displayPending ? 1 : 0);
    const images = this.dossiers.recapImages();
    const choices = new Map(this.state.mode === "cyoa" ? this.choiceEchoes.map(echo => [echo.paragraphIndex, echo.choiceLabel]) : []);
    return this.backlogEntries
      .filter(entry => entry.paragraphIndex !== undefined && entry.paragraphIndex <= through)
      .map(entry => ({
        ...entry,
        recapImageId: images.get(entry.paragraphIndex!),
        choiceLabel: choices.get(entry.paragraphIndex!),
      }));
  }

  openBacklog(): void {
    if (this.destroyed) return;
    this.callbacks.onFoley?.("page_turn", 0.32);
    if(this.historyOpener){this.historyOpener(this.logButton);return;}
    this.isBacklogOpen = true;
    this.panelMount.dataset.vnHistoryOpen='true';
    this.backlogModal.hidden = false;
    this.logButton.setAttribute("aria-expanded", "true");
    renderStageBacklogContent({
      container: this.backlogContent,
      themeRoot: this.themeRoot,
      entries: this.getBacklogEntries(),
      onJump: (pIdx) => {
        this.closeBacklog();
        this.jumpToParagraph(pIdx);
      },
      onSyncEffects: () => this.syncBacklogTextEffects(),
    });
    this.backlogClose.focus({ preventScroll: true });
  }

  closeBacklog(): void {
    if (this.destroyed) return;
    this.isBacklogOpen = false;
    delete this.panelMount.dataset.vnHistoryOpen;
    this.backlogModal.hidden = true;
    this.logButton.setAttribute("aria-expanded", "false");
    // Return focus to the control that opened the dialog so keyboard readers
    // land where they left off; fall back to the stage root.
    if (this.narrative.hidden) this.root.focus({ preventScroll: true });
    else this.logButton.focus({ preventScroll: true });
  }

  private updateControlButtons(): void {
    this.autoButton.dataset.vnActive = String(this.isAutoPlay);
    this.autoButton.setAttribute("aria-pressed", String(this.isAutoPlay));
    this.dialogueSheet?.setAutoPlayActive(this.isAutoPlay);
    this.autoButton.title = this.isAutoPlay ? "Pause auto play (A)" : "Auto play (A)";
    const autoLabel = this.autoButton.querySelector<HTMLElement>("[data-vn-control-label]");
    const autoText = this.isAutoPlay ? "Pause" : "Auto";
    if (autoLabel && autoLabel.textContent !== autoText) autoLabel.textContent = autoText;
    this.skipButton.dataset.vnActive = String(this.isSkipping);
    this.skipButton.setAttribute("aria-pressed", String(this.isSkipping));
    if (!this.isAutoPlay) {
      this.resetAutoRing();
    }
    this.renderReadingState();
    const view = selectVnStageView(this.state);
    this.commuteBar.update({
      playing: this.isAutoPlay,
      current: this.state.currentParagraphIndex + 1,
      total: Math.max(1, this.state.paragraphs.length),
      canPrevious: this.state.currentParagraphIndex > 0,
      canNext: view.canAdvance,
    });
  }

  /** Footer line that names the current playback mode in plain words. */
  private renderReadingState(): void {
    let text = "";
    let kind = "";
    if (this.isAutoPlay) {
      text = "Auto play on";
      kind = "auto";
    } else if (this.isSkipping) {
      text = this.skipMode === "all" ? "Skipping all text" : "Skipping text you have read";
      kind = "skip";
    } else if (this.lastSkipStop === "unread") {
      text = "Skip stopped: new text ahead";
      kind = "skip-stopped";
    }
    if (this.readingState.textContent !== text) this.readingState.textContent = text;
    if (kind) this.readingState.dataset.vnPlayback = kind;
    else delete this.readingState.dataset.vnPlayback;
    this.readingState.hidden = text.length === 0;
  }

  private updateContinueButton(): void {
    const view = selectVnStageView(this.state);
    const canAdvance = view.canAdvance;
    const isReady = canAdvance && !this.isTyping;
    // Keep the control in place so the layout does not jump between phases.
    // It is only removed when there is no paragraph at all.
    this.continueButton.hidden = view.paragraph === null;
    this.continueButton.disabled = !canAdvance;
    this.continueButton.setAttribute("aria-disabled", String(!canAdvance));
    this.previousButton.disabled = !view.canGoBack;
    this.continueButton.dataset.vnReady = String(isReady);
  }

  setSceneImageFit(fit: VisualNovelSceneImageFit): void {
    this.scene.dataset.vnImageFit = fit;
    for (const img of this.sceneImages) {
      img.dataset.vnSceneImageFit = fit;
    }
  }

  /**
   * Apply a built-in theme preset. Safe to call repeatedly; the latest
   * preset wins and the style element is reused.
   */
  setThemePreset(preset: VisualNovelThemePreset): void {
    this.applyThemePreset(preset);
  }

  setFallbackScenery(mode: FallbackSceneryId): void {
    this.fallbackSceneryMode = mode;
    this.syncFallbackScenery();
  }

  private syncFallbackScenery(): void {
    if (!this.fallbackSceneryEl) return;
    const hasArt = Boolean(this.currentDisplayedUrl);
    if (hasArt || this.fallbackSceneryMode === "none") {
      this.fallbackSceneryEl.dataset.vnHidden = "true";
      if (this.fallbackSceneryMode === "none") {
        this.fallbackSceneryEl.style.backgroundImage = "";
      }
      return;
    }
    const spec = THEME_PALETTE_SPECS[this.currentPreset];
    const tint = extractHexFromCssValue(spec?.accent) ?? "#a8c7b8";
    const bgUrl = fallbackSceneryDataUrl(this.fallbackSceneryMode, tint, this.currentPreset);
    if (this.fallbackSceneryEl.style.backgroundImage !== bgUrl) {
      this.fallbackSceneryEl.style.backgroundImage = bgUrl;
    }
    this.fallbackSceneryEl.dataset.vnHidden = "false";
  }

  private applyThemePreset(preset: VisualNovelThemePreset): void {
    this.currentPreset = preset;
    const presetCss = (THEME_PRESET_CSS[preset] ?? "") + "\n" + APERTURE_STAGE_PRESET_PALETTES;
    if (this.baseSheet) {
      this.presetSheet = sharedStyleSheet(`preset:${preset}`, presetCss);
      this.presetStyle.textContent = "";
      this.syncAdoptedSheets();
    } else {
      this.presetStyle.textContent = presetCss;
    }
    this.root.dataset.vnPreset = preset;
    // Mirror the preset on the outer shell and every mounted tool/panel host so
    // menus, settings, studio, library, dossiers, and dock stay visually cohesive.
    this.panelMount.dataset.vnPreset = preset;
    const spec = THEME_PALETTE_SPECS[preset];
    if (spec) {
      const bg = extractHexFromCssValue(spec.panel) ?? extractHexFromCssValue(spec.dialogueBg) ?? "#111a1e";
      const text = extractHexFromCssValue(spec.text) ?? "#eff4e9";
      const accent = extractHexFromCssValue(spec.accent) ?? "#dcebad";
      const muted = extractHexFromCssValue(spec.muted) ?? "#9cb5a8";
      const contrastVars = computeChromeContrastVars(bg, text, accent, muted);
      for (const [k, v] of Object.entries(contrastVars)) {
        this.root.style.setProperty(k, v);
      }
    }
    this.syncFallbackScenery();
    delete this.root.dataset.apertureMode;
    delete this.panelMount.dataset.apertureMode;
    for (const child of this.panelMount.querySelectorAll?.<HTMLElement>(
      "[data-vn-settings], [data-image-library], [data-image-studio], [data-vn-panel-layer], [data-vn-speech-dock], [data-vn-workspace], [data-vn-dossier], [data-vn-reference-sheet], [data-vn-dossier-card], [data-character-folio], [data-vn-quick-tuner], [data-vn-quick-director], [data-vn-batch-review], .vn-speech-settings"
    ) ?? []) {
      child.dataset.vnPreset = preset;
      delete child.dataset.apertureMode;
      for (const nested of child.shadowRoot?.querySelectorAll<HTMLElement>(".vn-speech-settings") ?? []) {
        nested.dataset.vnPreset = preset;
        delete nested.dataset.apertureMode;
      }
    }
  }

  /** Moves from a game-engine extension, shown with the reply options whenever it's the player's turn. */
  setGameChoices(choices: readonly VnGameChoice[], busy: boolean | { busy: boolean; timedOut?: boolean } = false): void {
    this.gameChoices = choices.map(choice=>({...choice}));
    const busyFlag = typeof busy === "boolean" ? busy : busy.busy;
    const timedOutFlag = typeof busy === "boolean" ? false : Boolean(busy.timedOut);
    this.gameBusy = busyFlag;
    this.gameBusyTimedOut = busyFlag && timedOutFlag;
    const view = selectVnStageView(this.state);
    this.renderInteraction(view.showChoices, view.showStandardInput, view.isBusy);
  }

  setCastAbsenceDisplay(value:'hide'|'dim'):void{this.castStage.setAbsenceDisplay(value);}
  setCastMode(enabled:boolean):void {this.castStage.setEnabled(enabled);}
  setShowPanelsMenu(enabled: boolean): void { this.workspace.setShowPanelsMenu(enabled); }
  setStageVisualPropsMode(mode: StageVisualPropsMode): void {
    this.stageVisualPropsMode = mode === "pill" || mode === "off" ? mode : "auto_open";
    if (this.stageVisualPropsMode === "off") this.propOverlay.close();
    this.renderBeatVisualProps(false);
  }
  setCharacterThoughtsMode(mode: CharacterThoughtsMode): void {
    this.characterThoughtsMode = mode === "hidden" ? "hidden" : "peek";
    if (this.characterThoughtsMode === "hidden") this.closeThoughtPopover();
    this.renderBeatVisualProps(false);
  }
  setAtlasMiniMapEnabled(enabled: boolean): void {
    this.atlasMiniMapEnabled = enabled !== false;
    if (!this.atlasMiniMapEnabled) this.blueprintMiniMap?.close();
    this.syncCaptionBlueprintAffordance();
  }
  setMeanwhileCutawaysEnabled(enabled: boolean): void {
    this.meanwhileCutawaysEnabled = enabled !== false;
    if (!this.meanwhileCutawaysEnabled) this.closeMeanwhileOverlay();
    this.renderBeatVisualProps(false);
  }
  setWorldWeatherLightingSynergyEnabled(enabled: boolean): void {
    this.worldWeatherLightingSynergyEnabled = enabled !== false;
    if (!this.worldWeatherLightingSynergyEnabled) {
      this.presetAmbientEffect = null;
      this.applyAmbient(this.ambientOverride !== undefined ? this.ambientOverride : this.state.ambient);
    } else if (this.presetAmbientEffect && !this.ambientOverride && !this.state.ambient) {
      this.applyAmbient(this.presetAmbientEffect);
    }
    this.updateChromaticRim();
  }
  setStageInventoryPillEnabled(enabled: boolean): void {
    this.stageInventoryPillEnabled = enabled !== false;
    if (!this.stageInventoryPillEnabled) this.closeInventoryOverlay();
    this.renderBeatVisualProps(false);
  }
  private closeInventoryOverlay(restoreTrigger?: HTMLElement | null): void {
    this.inventoryOverlayEl?.remove();
    this.inventoryOverlayEl = null;
    restoreTrigger?.focus?.();
  }
  private openInventoryOverlay(snapshot: PresetInventorySnapshot, trigger?: HTMLElement | null): void {
    this.closeInventoryOverlay();
    this.closeMeanwhileOverlay();
    this.closeThoughtPopover();
    this.closeDiceStage();

    const backdrop = document.createElement("div");
    backdrop.className = "vn-meanwhile-backdrop vn-inv-backdrop";
    backdrop.setAttribute("data-vn-inventory-overlay", "");
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-label", "Pack and status");
    backdrop.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.target === backdrop) this.closeInventoryOverlay(trigger);
    });
    backdrop.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.closeInventoryOverlay(trigger);
      }
    });

    const card = document.createElement("div");
    card.className = "vn-meanwhile-sheet vn-inv-sheet";
    card.addEventListener("click", (e) => e.stopPropagation());

    const head = document.createElement("div");
    head.className = "vn-meanwhile-head";
    const titleWrap = document.createElement("div");
    titleWrap.className = "vn-meanwhile-title-wrap";
    const iconEl = document.createElement("span");
    iconEl.className = "vn-meanwhile-icon";
    iconEl.setAttribute("aria-hidden", "true");
    iconEl.textContent = "🎒";
    const titleEl = document.createElement("h3");
    titleEl.className = "vn-meanwhile-title";
    titleEl.textContent = snapshot.wealth ? `Pack · ${snapshot.wealth}` : "Pack & Status";
    titleWrap.append(iconEl, titleEl);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "vn-meanwhile-close";
    closeBtn.setAttribute("aria-label", "Close pack");
    closeBtn.textContent = "×";
    closeBtn.onclick = () => this.closeInventoryOverlay(trigger);
    head.append(titleWrap, closeBtn);
    card.append(head);

    const body = document.createElement("div");
    body.className = "vn-meanwhile-list";
    const addSection = (label: string, entries: readonly string[], tone = "") => {
      if (!entries.length) return;
      const section = document.createElement("div");
      section.className = "vn-inv-section";
      const heading = document.createElement("div");
      heading.className = "vn-inv-label";
      heading.textContent = label;
      const chips = document.createElement("div");
      chips.className = "vn-inv-chips";
      for (const entry of entries) {
        const chip = document.createElement("span");
        chip.className = `vn-inv-chip${tone ? ` is-${tone}` : ""}`;
        chip.textContent = entry;
        chips.append(chip);
      }
      section.append(heading, chips);
      body.append(section);
    };
    if (snapshot.wealth) addSection("Wealth tier", [snapshot.wealth], "wealth");
    addSection("Inventory", snapshot.items);
    addSection("Active status & conditions", snapshot.status, "status");
    addSection("Titles & traits", snapshot.titles, "title");
    card.append(body);
    backdrop.append(card);
    this.root.appendChild(backdrop);
    this.inventoryOverlayEl = backdrop;
    closeBtn.focus?.();
  }
  private syncCaptionBlueprintAffordance(): void {
    const sceneSpan = this.themeRoot.querySelector<HTMLElement>("[data-vn-caption-scene]");
    if (!sceneSpan) return;
    const loc = (sceneSpan.textContent || "SCENE").trim();
    const available = this.atlasMiniMapEnabled && Boolean(loc) && this.blueprintMiniMap?.hasAvailableMap(this.storyDnaSnapshot, loc);
    if (available) {
      sceneSpan.setAttribute("data-vn-blueprint-trigger", "true");
      sceneSpan.setAttribute("role", "button");
      sceneSpan.setAttribute("tabindex", "0");
      sceneSpan.title = `${loc} — tap to open floorplan`;
    } else {
      sceneSpan.removeAttribute("data-vn-blueprint-trigger");
      sceneSpan.removeAttribute("role");
      sceneSpan.removeAttribute("tabindex");
      sceneSpan.title = loc;
    }
  }
  private closeMeanwhileOverlay(restoreTrigger?: HTMLElement | null): void {
    this.meanwhileOverlayEl?.remove();
    this.meanwhileOverlayEl = null;
    restoreTrigger?.focus?.();
  }
  private openMeanwhileOverlay(cutaways: readonly MeanwhileCutaway[], trigger?: HTMLElement | null): void {
    if (!cutaways.length) return;
    this.closeMeanwhileOverlay();
    this.closeThoughtPopover();
    this.closeDiceStage();

    const backdrop = document.createElement("div");
    backdrop.className = "vn-meanwhile-backdrop";
    backdrop.setAttribute("data-vn-meanwhile-overlay", "");
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-label", "Meanwhile off-scene vignettes");
    backdrop.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.target === backdrop) this.closeMeanwhileOverlay(trigger);
    });

    const card = document.createElement("div");
    card.className = "vn-meanwhile-sheet";
    card.addEventListener("click", (e) => e.stopPropagation());

    const head = document.createElement("div");
    head.className = "vn-meanwhile-head";
    const titleWrap = document.createElement("div");
    titleWrap.className = "vn-meanwhile-title-wrap";
    const iconEl = document.createElement("span");
    iconEl.className = "vn-meanwhile-icon";
    iconEl.setAttribute("aria-hidden", "true");
    iconEl.innerHTML = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="15" height="12" rx="2"/><line x1="6.5" y1="4" x2="6.5" y2="16"/><line x1="13.5" y1="4" x2="13.5" y2="16"/></svg>`;
    const titleEl = document.createElement("h3");
    titleEl.className = "vn-meanwhile-title";
    titleEl.textContent = "Meanwhile…";
    titleWrap.append(iconEl, titleEl);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "vn-meanwhile-close";
    closeBtn.setAttribute("aria-label", "Close cutaways");
    closeBtn.textContent = "×";
    closeBtn.onclick = () => this.closeMeanwhileOverlay(trigger);
    head.append(titleWrap, closeBtn);
    card.append(head);

    const list = document.createElement("div");
    list.className = "vn-meanwhile-list";
    for (const item of cutaways) {
      const post = document.createElement("article");
      post.className = "vn-meanwhile-postcard";
      const postHead = document.createElement("div");
      postHead.className = "vn-meanwhile-post-head";
      const subj = document.createElement("strong");
      subj.textContent = item.subject;
      const badge = document.createElement("span");
      badge.className = "vn-meanwhile-kind";
      badge.textContent = item.location ? `${item.kind} · ${item.location}` : item.kind;
      postHead.append(subj, badge);
      const body = document.createElement("p");
      body.className = "vn-meanwhile-post-text";
      body.textContent = item.text;
      post.append(postHead, body);
      list.append(post);
    }
    card.append(list);
    backdrop.append(card);
    this.root.appendChild(backdrop);
    this.meanwhileOverlayEl = backdrop;
    closeBtn.focus?.();
  }
  setPresetMechanics(mechanics?: {
    thoughtPeeks?: ReadonlyArray<ThoughtPeek> | undefined;
    sageInsights?: ReadonlyArray<SageInsight> | undefined;
    fateOutcomes?: ReadonlyArray<FateOutcome> | undefined;
    meanwhileCutaways?: ReadonlyArray<MeanwhileCutaway> | undefined;
    atmosphereHint?: PresetAtmosphereHint | undefined;
    inventorySnapshot?: PresetInventorySnapshot | undefined;
  }): void {
    this.turnThoughtPeeks = mechanics?.thoughtPeeks ? [...mechanics.thoughtPeeks] : [];
    this.turnFateOutcomes = mechanics?.fateOutcomes ? [...mechanics.fateOutcomes] : [];
    this.turnMeanwhileCutaways = mechanics?.meanwhileCutaways ? [...mechanics.meanwhileCutaways] : [];
    this.turnInventorySnapshot = mechanics?.inventorySnapshot ?? null;
    this.presetRimTint = mechanics?.atmosphereHint?.rimTint ?? null;
    const rawAmbient = mechanics?.atmosphereHint?.ambientEffect;
    this.presetAmbientEffect = rawAmbient && isAmbientEffect(rawAmbient) ? rawAmbient : null;
    this.closeThoughtPopover();
    this.closeMeanwhileOverlay();
    this.closeInventoryOverlay();
    this.updateChromaticRim();
    if (this.worldWeatherLightingSynergyEnabled && this.presetAmbientEffect && !this.ambientOverride && !this.state.ambient) {
      this.applyAmbient(this.presetAmbientEffect);
    }
    this.dossiers.setSageInsights(mechanics?.sageInsights);
    this.renderBeatVisualProps(false);
  }
  setTurnPanels(panels: ReadonlyArray<PanelArtifact> | undefined, turnIdentity = ""): void {
    this.turnVisualProps = (panels ?? []).filter((p) => p.kind === "visual_prop");
    if (!turnIdentity) {
      this.turnThoughtPeeks = [];
      this.turnFateOutcomes = [];
      this.turnMeanwhileCutaways = [];
      this.turnInventorySnapshot = null;
      this.presetRimTint = null;
      this.presetAmbientEffect = null;
      this.closeThoughtPopover();
      this.closeMeanwhileOverlay();
      this.closeInventoryOverlay();
      this.dossiers.setSageInsights(undefined);
    }
    this.turnVisualPropIdentity = turnIdentity;
    this.animatedRollKeys.clear();
    this.closeDiceStage();
    this.propOverlay.setTurnIdentity(turnIdentity);
    this.lastScrubberKey = "";
    this.renderScrubber();
    this.renderBeatVisualProps(true);
    this.renderContextChoices();
  }
  private closeThoughtPopover(): void {
    this.thoughtPopoverEl?.remove();
    this.thoughtPopoverEl = null;
    this.openThoughtKey = null;
  }
  private closeDiceStage(): void {
    if (this.diceTimer !== null) {
      clearTimeout(this.diceTimer);
      this.diceTimer = null;
    }
    for (const t of this.diceFrameTimers) clearTimeout(t);
    this.diceFrameTimers = [];
    this.diceStageEl?.remove();
    this.diceStageEl = null;
  }
  private formatDiceTierLabel(fate: FateOutcome): string {
    if (fate.tier === "crit_success") return "CRITICAL SUCCESS";
    if (fate.tier === "success") return "SUCCESS";
    if (fate.tier === "near_miss") return "NEAR MISS";
    if (fate.tier === "failure") return "FAILURE";
    if (fate.tier === "crit_failure") return "CRITICAL FAILURE";
    return fate.passed ? "PASSED" : "FAILED";
  }
  private formatDicePillLabel(fate: FateOutcome): string {
    if (fate.source === "vexa_roll") {
      const check = fate.label ?? "Roll";
      const die = fate.die ?? "d20";
      const shown = fate.total ?? fate.roll;
      const vs = fate.dc !== undefined ? ` vs DC ${fate.dc}` : "";
      const outcome = fate.tier === "crit_success" ? "Crit!"
        : fate.tier === "crit_failure" ? "Crit Fail"
          : fate.tier === "near_miss" ? "Near Miss"
            : fate.passed ? "Pass" : "Fail";
      return `🎲 ${check} · ${die} (${shown}${vs}) — ${outcome}`;
    }
    return `🎲 Fate · ${fate.odds}% — ${fate.passed ? "Passed" : "Failed"}`;
  }
  private showDiceRollAnimation(fate: FateOutcome, rollKey: string, trigger?: HTMLButtonElement | null): void {
    this.closeDiceStage();
    this.closeThoughtPopover();
    this.animatedRollKeys.add(rollKey);
    const tierClass = fate.tier ?? (fate.passed ? "success" : "failure");
    const isD100 = !fate.die || /d100|%/i.test(fate.die);
    const dieMax = isD100 ? 100 : (Number.parseInt((fate.die ?? "d20").replace(/\D/g, ""), 10) || 20);
    const reducedMotion = typeof window !== "undefined"
      && typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canAnimate = !reducedMotion && typeof window !== "undefined" && typeof window.matchMedia === "function";

    const stage = document.createElement("div");
    stage.className = `vn-dice-stage vn-dice-tier-${tierClass}${canAnimate ? " is-rolling" : " is-settled"}`;
    stage.setAttribute("data-vn-dice-stage", "");
    stage.setAttribute("data-vn-dice-tier", tierClass);
    stage.setAttribute("role", "status");
    stage.setAttribute("aria-live", "polite");
    stage.addEventListener("click", (e) => {
      e.stopPropagation();
      this.closeDiceStage();
    });

    const dieWrap = document.createElement("div");
    dieWrap.className = "vn-die-wrap";
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 64 64");
    svg.setAttribute("class", "vn-die-svg");
    svg.setAttribute("aria-hidden", "true");
    const outerPoly = document.createElementNS(svgNS, "polygon");
    outerPoly.setAttribute("points", isD100 ? "32,4 58,24 48,58 16,58 6,24" : "32,4 57,18 57,46 32,60 7,46 7,18");
    outerPoly.setAttribute("class", "vn-die-shell");
    const innerPoly = document.createElementNS(svgNS, "polygon");
    innerPoly.setAttribute("points", isD100 ? "32,12 49,27 42,50 22,50 15,27" : "32,13 48,25 42,46 22,46 16,25");
    innerPoly.setAttribute("class", "vn-die-facet");
    svg.append(outerPoly, innerPoly);
    const numEl = document.createElement("span");
    numEl.className = "vn-die-number";
    numEl.textContent = String(fate.roll);
    dieWrap.append(svg, numEl);

    const info = document.createElement("div");
    info.className = "vn-dice-info";
    const head = document.createElement("div");
    head.className = "vn-dice-head";
    const badge = document.createElement("span");
    badge.className = "vn-dice-badge";
    badge.textContent = this.formatDiceTierLabel(fate);
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "vn-dice-close";
    closeBtn.setAttribute("aria-label", "Dismiss dice roll");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.closeDiceStage();
      trigger?.focus();
    });
    head.append(badge, closeBtn);

    const title = document.createElement("div");
    title.className = "vn-dice-title";
    title.textContent = fate.label ?? "Fate Roll";

    const breakdown = document.createElement("div");
    breakdown.className = "vn-dice-breakdown";
    if (fate.source === "vexa_roll") {
      const modStr = fate.modifier !== undefined && fate.modifier !== 0
        ? ` ${fate.modifier > 0 ? "+" : "−"} ${Math.abs(fate.modifier)} = ${fate.total ?? fate.roll + fate.modifier}`
        : "";
      const dcStr = fate.dc !== undefined ? ` vs DC ${fate.dc}` : "";
      breakdown.textContent = `${fate.die ?? "d20"}: ${fate.roll}${modStr}${dcStr}`;
    } else {
      breakdown.textContent = `Rolled ${fate.roll} against ${fate.odds}% odds`;
    }
    info.append(head, title, breakdown);
    if (fate.note) {
      const note = document.createElement("div");
      note.className = "vn-dice-note";
      note.textContent = fate.note;
      info.append(note);
    }

    stage.append(dieWrap, info);
    this.beatPillsEl?.after(stage);
    this.diceStageEl = stage;

    if (canAnimate) {
      const ticks = 6;
      const stepMs = 80;
      for (let i = 0; i < ticks; i += 1) {
        const fake = ((fate.roll + (i + 1) * 7) % dieMax) + 1;
        this.diceFrameTimers.push(setTimeout(() => {
          numEl.textContent = String(fake);
        }, i * stepMs));
      }
      this.diceFrameTimers.push(setTimeout(() => {
        numEl.textContent = String(fate.roll);
        stage.classList.remove("is-rolling");
        stage.classList.add("is-settled");
      }, ticks * stepMs + 40));
    }

    this.diceTimer = setTimeout(() => {
      this.closeDiceStage();
    }, canAnimate ? 3800 : 3200);
  }
  private toggleThoughtPopover(peek: ThoughtPeek, key: string, trigger: HTMLButtonElement): void {
    if (this.openThoughtKey === key && this.thoughtPopoverEl) {
      this.closeThoughtPopover();
      trigger.setAttribute("aria-expanded", "false");
      return;
    }
    this.closeThoughtPopover();
    for (const btn of this.beatPillsEl?.querySelectorAll<HTMLButtonElement>("[data-vn-thought-pill]") ?? []) {
      btn.setAttribute("aria-expanded", "false");
    }
    const card = document.createElement("div");
    card.setAttribute("data-vn-thought-popover", "");
    card.setAttribute("role", "note");
    card.setAttribute("aria-label", `${peek.character} private thoughts`);
    if (peek.color) card.style.borderLeftColor = peek.color;
    card.addEventListener("click", (e) => e.stopPropagation());
    const head = document.createElement("div");
    head.className = "vn-thought-popover-head";
    const title = document.createElement("strong");
    title.textContent = `💭 ${peek.character} (Private Thought)`;
    if (peek.color) title.style.color = peek.color;
    const close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Close private thought");
    close.textContent = "×";
    close.addEventListener("click", (e) => {
      e.stopPropagation();
      this.closeThoughtPopover();
      trigger.setAttribute("aria-expanded", "false");
    });
    head.append(title, close);
    const body = document.createElement("p");
    body.className = "vn-thought-popover-body";
    body.textContent = peek.text;
    card.append(head, body);
    this.beatPillsEl?.after(card);
    if (this.dialogueText.parentElement) this.dialogueText.parentElement.scrollTop = 0;
    this.thoughtPopoverEl = card;
    this.openThoughtKey = key;
    trigger.setAttribute("aria-expanded", "true");
  }
  private quoteVisualPropInReply(card: PanelArtifact): void {
    const label = card.title && card.title !== "Inline card" ? card.title : "Story visual";
    const excerpt = (card.plainTextExcerpt ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
    const snippet = excerpt ? `Regarding "${label}": "${excerpt}"` : `Regarding "${label}":`;
    const merged = mergeInteractionDraft(this.state.draft, snippet, "insert");
    if (merged === null || !this.storeReplyDraft(merged)) return;
    this.propOverlay.close();
    this.syncComposeUi();
    if (selectVnStageView(this.state).showStandardInput) {
      this.input.focus();
    } else {
      const preview = this.state.draft.trim().slice(0, 36);
      this.setActivity(preview ? `Drafted: "${preview}…" (tap the message bar to edit/send)` : "Prop quote saved to Reply Draft (tap the message bar to edit).", "success");
      this.focus();
    }
  }
  private renderBeatVisualProps(allowAutoOpen: boolean): void {
    const beatIndex = this.state.currentParagraphIndex;
    const props = this.stageVisualPropsMode === "off"
      ? []
      : this.turnVisualProps.filter((p) => p.paragraphIndex === beatIndex);
    const peeks = this.characterThoughtsMode === "hidden"
      ? []
      : this.turnThoughtPeeks.filter((p) => p.paragraphIndex === beatIndex);
    const fates = this.turnFateOutcomes.filter((f) => f.paragraphIndex === beatIndex);
    const isFinalBeat = beatIndex >= Math.max(0, this.state.paragraphs.length - 1);
    const meanwhiles = this.meanwhileCutawaysEnabled && isFinalBeat ? this.turnMeanwhileCutaways : [];
    const inv = this.stageInventoryPillEnabled && this.turnInventorySnapshot
      && (this.turnInventorySnapshot.items.length > 0
        || this.turnInventorySnapshot.status.length > 0
        || this.turnInventorySnapshot.titles.length > 0
        || Boolean(this.turnInventorySnapshot.wealth))
      ? this.turnInventorySnapshot
      : null;
    const propTitles = new Set(props.map((p) => (p.title ?? "").trim().toLowerCase()).filter(Boolean));
    const beatDocs = this.dossiers.beatDocuments(beatIndex).filter(
      (doc) => !propTitles.has(doc.name.trim().toLowerCase()),
    );
    this.closeThoughtPopover();
    this.closeDiceStage();
    if (this.beatPillsEl) {
      if ((props.length === 0 && beatDocs.length === 0 && peeks.length === 0 && fates.length === 0 && meanwhiles.length === 0 && !inv) || this.narrative.hidden) {
        this.beatPillsEl.hidden = true;
        this.beatPillsEl.replaceChildren();
      } else {
        this.beatPillsEl.hidden = false;
        const nodes: HTMLElement[] = [];
        props.forEach((card, idx) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "vn-beat-prop-pill";
          btn.setAttribute("data-vn-prop-pill", card.id);
          const label = card.title && card.title !== "Inline card" ? card.title : "Story visual";
          btn.textContent = `📜 ${label}`;
          btn.title = `Inspect ${label}`;
          btn.onclick = (event) => {
            event.stopPropagation();
            this.propOverlay.open(props, idx, btn);
          };
          nodes.push(btn);
        });
        beatDocs.forEach((doc) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "vn-beat-prop-pill vn-beat-doc-pill";
          btn.setAttribute("data-vn-doc-pill", doc.id);
          const icon = doc.kind === "map" ? "🗺️" : doc.kind === "letter" ? "✉️" : doc.kind === "phone" ? "📱" : doc.kind === "terminal" ? "💻" : doc.kind === "journal" ? "📖" : "📜";
          btn.textContent = `${icon} ${doc.name}`;
          btn.title = doc.kind === "map" ? `Inspect or generate ${doc.name}` : `Read ${doc.name}`;
          btn.onclick = (event) => {
            event.stopPropagation();
            this.dossiers.openDocumentById(doc.id, btn);
          };
          nodes.push(btn);
        });
        peeks.forEach((peek, idx) => {
          const key = `${beatIndex}:${idx}:${peek.character}`;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "vn-beat-prop-pill vn-beat-thought-pill";
          btn.setAttribute("data-vn-thought-pill", key);
          btn.setAttribute("aria-expanded", "false");
          if (peek.color) btn.style.borderColor = peek.color;
          btn.textContent = `${peek.icon || "💭"} ${peek.character}`;
          btn.title = peek.icon === "🐻"
            ? `${peek.character}'s commentary`
            : `Peek at ${peek.character}'s private thought`;
          btn.onclick = (event) => {
            event.stopPropagation();
            this.toggleThoughtPopover(peek, key, btn);
          };
          nodes.push(btn);
        });
        fates.forEach((fate, idx) => {
          const rollKey = `${this.turnVisualPropIdentity}:${beatIndex}:${idx}:${fate.roll}:${fate.label ?? "fate"}`;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `vn-beat-prop-pill vn-beat-fate-pill${fate.tier ? ` vn-fate-tier-${fate.tier}` : ""}`;
          btn.setAttribute("data-vn-fate-pill", fate.passed ? "passed" : "failed");
          btn.textContent = this.formatDicePillLabel(fate);
          btn.title = fate.source === "vexa_roll"
            ? `${fate.die ?? "d20"} rolled ${fate.roll}${fate.dc !== undefined ? ` vs DC ${fate.dc}` : ""} — tap to replay dice roll`
            : `Rolled ${fate.roll} against ${fate.odds}% odds — tap to replay dice roll`;
          btn.onclick = (event) => {
            event.stopPropagation();
            this.showDiceRollAnimation(fate, rollKey, btn);
          };
          nodes.push(btn);
        });
        if (meanwhiles.length > 0) {
          const mwBtn = document.createElement("button");
          mwBtn.type = "button";
          mwBtn.className = "vn-beat-prop-pill vn-beat-meanwhile-pill";
          mwBtn.setAttribute("data-vn-meanwhile-pill", String(meanwhiles.length));
          mwBtn.innerHTML = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.8" y="3" width="12.4" height="10" rx="1.6"/><line x1="5.2" y1="3" x2="5.2" y2="13"/><line x1="10.8" y1="3" x2="10.8" y2="13"/></svg><span>Meanwhile… (${meanwhiles.length})</span>`;
          mwBtn.title = "View off-scene cutaway postcards";
          mwBtn.onclick = (event) => {
            event.stopPropagation();
            this.openMeanwhileOverlay(meanwhiles, mwBtn);
          };
          nodes.push(mwBtn);
        }
        if (inv) {
          const invBtn = document.createElement("button");
          invBtn.type = "button";
          invBtn.className = "vn-beat-prop-pill vn-beat-inv-pill";
          invBtn.setAttribute("data-vn-inventory-pill", String(inv.items.length));
          invBtn.textContent = inv.wealth
            ? (inv.items.length > 0 ? `🎒 ${inv.wealth} (${inv.items.length})` : `🎒 ${inv.wealth}`)
            : `🎒 Pack${inv.items.length > 0 ? ` (${inv.items.length})` : ""}`;
          invBtn.title = "Inspect pack, status, titles, and wealth";
          invBtn.onclick = (event) => {
            event.stopPropagation();
            this.openInventoryOverlay(inv, invBtn);
          };
          nodes.push(invBtn);
        }
        this.beatPillsEl.replaceChildren(...nodes);
        if (
          allowAutoOpen
          && fates.length > 0
          && !this.narrative.hidden
          && !this.isSkipping
          && !this.isRewinding
          && !this.isCleanView
          && !this.isBacklogOpen
          && !this.workspace.isOpen()
          && !this.dossiers.isOpen()
        ) {
          const firstUnseenIdx = fates.findIndex((f, idx) => {
            const key = `${this.turnVisualPropIdentity}:${beatIndex}:${idx}:${f.roll}:${f.label ?? "fate"}`;
            return !this.animatedRollKeys.has(key);
          });
          if (firstUnseenIdx >= 0) {
            const fate = fates[firstUnseenIdx]!;
            const key = `${this.turnVisualPropIdentity}:${beatIndex}:${firstUnseenIdx}:${fate.roll}:${fate.label ?? "fate"}`;
            this.showDiceRollAnimation(fate, key, null);
          }
        }
      }
    }
    if (
      allowAutoOpen
      && this.stageVisualPropsMode === "auto_open"
      && props.length > 0
      && !this.narrative.hidden
      && !this.isSkipping
      && !this.isRewinding
      && !this.isCleanView
      && !this.isBacklogOpen
      && !this.workspace.isOpen()
      && !this.dossiers.isOpen()
    ) {
      const unseenIdx = props.findIndex((card) => this.propOverlay.shouldAutoOpen(this.turnVisualPropIdentity, card));
      if (unseenIdx >= 0) {
        for (const card of props) this.propOverlay.markAutoOpened(this.turnVisualPropIdentity, card);
        const pillTrigger = this.beatPillsEl?.querySelectorAll<HTMLButtonElement>("[data-vn-prop-pill]")?.[unseenIdx] ?? this.beatPillsEl?.querySelector<HTMLButtonElement>("[data-vn-prop-pill]") ?? null;
        this.propOverlay.open(props, unseenIdx, pillTrigger);
      }
    }
  }
  setChoiceMode(mode: VnStageState["mode"], generateChoices: boolean): void {
    if (this.state.mode !== mode || this.state.generateChoices !== generateChoices) {
      this.dispatch({ type: "set-mode", mode, generateChoices });
    }
  }

  setRpgMode(mode: RpgMode): void {
    this.rpgMode = mode;
    this.rpgHud.update(this.rpgMode, this.rpgState);
    const view = selectVnStageView(this.state);
    this.renderInteraction(view.showChoices, view.showStandardInput, view.isBusy);
  }
  setRpgState(state: RpgState | null | undefined): void {
    this.rpgState = state ?? null;
    this.rpgHud.update(this.rpgMode, this.rpgState);
  }
  setCastTurn(turn:TurnView|null,index:number):AssetView|null {
    this.dossiers.setTurnMedia(turn);
    return this.castStage.set(turn,index);
  }

  reset(): void {
    this.pendingChoiceId = null;
    this.turnPresentation = undefined;
    this.renderContextChoices();
    this.bondBranch = undefined;
    this.bondAffinities.clear();
    this.bondSnapshots.clear();
    this.seenBondCelebrations.clear();
    this.pendingBondCelebration = undefined;
    this.speechReadAlong.setParagraph('',-1);
    this.workspace.setResume(null);
    this.resetDisplayEvaluation();
    this.replyCostEl.hidden = true;
    this.replyCostEl.textContent = "";
    if (this.quickReplyDrawer) this.quickReplyDrawer.hidden = true;
    if (this.activityTimer !== undefined) { clearTimeout(this.activityTimer); this.activityTimer = undefined; }
    this.syncComposeUi();
    this.sceneLoad?.abort();this.sceneLoad=null;
    this.workspace.suspend();
    this.preparationPreview.clear();
    this.moveDraftEpoch++;this.closeMoveDraft();
    if(this.isBacklogOpen)this.closeBacklog();
    this.castStage.set(null,0);
    this.rpgState = null;
    this.rpgHud.update(this.rpgMode, null);
    this.dossiers.setTurnMedia(null);this.dossiers.setContext(undefined,[]);
    this.clearAllTimers();
    this.dismissTransientOverlays();
    this.resetEffects();
    this.clearSceneImages();
    this.isAutoPlay = false;
    this.isSkipping = false;
    this.isTyping = false;
    this.currentRenderedParagraphId = "";
    this.lastScrubberKey = "";
    this.lastScrubberParagraphs = null;


    this.setCleanView(false);
    this.currentRenderedFormatted = "";
    this.errorDetails = null;
    this.hostImageError = null;
    this.lastSkipStop = null;
    this.updateControlButtons();
    this.updateContinueButton();


    renderWorldAtmosphereStrip(this.workspace.worldStrip, null);
    this.activeSteeringIds.clear();
    this.choiceEchoes = [];
    this.backlogEntries.length = 0; this.readParagraphIds.clear(); this.dispatch({ type: "reset" });
  }

  loadTurn(turn: VnTurnInput): void {
    this.pendingChoiceId = null;
    this.choiceEchoes = [];
    this.activeSteeringIds.clear();
    this.turnPresentation = undefined;
    this.renderContextChoices();
    // A new reply/branch must not inherit another turn's read flags or backlog.
    this.readParagraphIds.clear();this.backlogEntries.length=0;this.currentRenderedParagraphId="";this.currentRenderedFormatted="";
    this.lastScrubberKey = "";
    this.lastScrubberParagraphs = null;
    this.speechReadAlong.setParagraph('',-1);
    this.resetDisplayEvaluation();
    this.sceneLoad?.abort();this.sceneLoad=null;
    if (!this.replyCostEl.parentElement) {
      this.replyCostEl.dataset.vnReplyCost = "";
      this.replyCostEl.style.cssText = "font-size:11px;line-height:1.35;margin-top:6px;opacity:.72;";
      this.dialogueText.after(this.replyCostEl);
    }
    if (turn.replyCost) {
      this.replyCostEl.hidden = false;
      this.replyCostEl.textContent = turn.replyCost;
    } else {
      this.replyCostEl.hidden = true;
      this.replyCostEl.textContent = "";
    }
    this.turnLocation = turn.location ?? null;
    this.preparationPreview.clear();
    this.moveDraftEpoch++;this.closeMoveDraft();
    this.dismissedErrors.clear();
    this.castStage.set(null,0);
    this.dossiers.setTurnMedia(null);this.dossiers.setContext(turn.presentation,turn.paragraphs.map(p=>p.text),turn.referenceHistory);
    this.turnPresentation = turn.presentation;
    if(turn.documentAssets)this.dossiers.setDocumentAssets(turn.documentAssets);
    if (turn.rpgMode !== undefined) this.rpgMode = turn.rpgMode;
    this.rpgState = turn.rpgState ?? null;
    this.rpgHud.update(this.rpgMode, this.rpgState);
    this.dialogueSheet?.setHidden(false);
    this.setCleanView(false);
    this.resumeNotice?.remove();
    this.resumeNotice = null;
    if ((turn.initialParagraphIndex ?? 0) > 0 && !turn.suppressResumeNotice) {
      this.toggleAutoPlay(false);
      this.toggleSkip(false);
      this.isRewinding = true;
    }
    this.resetZoom();
    this.ambientOverride = undefined;
    this.errorDetails = null;
    this.hostImageError = null;
    this.lastSkipStop = null;
    try { this.dispatch({ type: "load-turn", turn }); }
    finally { this.isRewinding = false; }
    // A refreshed source may keep identical prose; its new references still need hydration.
    if(!this.isTyping)this.dossiers.refresh(this.state.currentParagraphIndex);
    if ((turn.initialParagraphIndex ?? 0) > 0 && !turn.suppressResumeNotice) {
      this.completeTypewriter();
      this.resumeNotice = document.createElement("div");
      this.resumeNotice.dataset.vnResumeNotice = "";
      this.resumeNotice.setAttribute("role", "status");
      this.resumeNotice.textContent = `Resumed at paragraph ${this.state.currentParagraphIndex + 1}. `;
      const restart = document.createElement("button");
      restart.type = "button";
      restart.textContent = "Start reply over";
      restart.addEventListener("click", event => {
        event.stopPropagation();
        const draft = this.state.draft;
        this.loadTurn({ ...turn, initialParagraphIndex: 0, preserveImage: true });
        this.dispatch({ type: "set-draft", draft });
        this.callbacks.onPrevious?.(0);
      });
      this.resumeNotice.append(restart);
      this.root.append(this.resumeNotice);
    }
    this.focus();
  }

  presentUserParagraph(text: string, speaker: string = "You"): void {
    this.moveDraftEpoch++;this.closeMoveDraft();
    this.dossiers.setTurnMedia(null);this.dossiers.setContext(undefined,[]);
    this.dispatch({
      type: "present-user-paragraph",
      paragraph: {
        id: `user-${createUiId()}`,
        text,
        speaker,
      },
    });
  }

  isReadingUserParagraph(): boolean {
    return Boolean(this.state.isUserTurn && this.state.phase === "revealing");
  }

  setPhase(phase: VnPhase): void {
    this.dispatch({ type: "set-phase", phase });
  }

  showPreparationPreview(rawPreview: Omit<NarrativePreview, "type" | "sessionId"> & Partial<Pick<NarrativePreview, "type" | "sessionId">>):void { const preview: NarrativePreview = { type: "vn_narrative_preview", sessionId: "", ...rawPreview };
    this.toggleAutoPlay(false);
    this.toggleSkip(false);
    this.narrative.hidden = true;
    this.narrative.dataset.hidden = "true";
    this.preparationPreview.show(preview);
  }
  preparationCursorFor(turn:TurnView):number|null{return this.preparationPreview.cursorFor(turn);}
  clearPreparationPreview():void{
    this.preparationPreview.clear();
    const view = selectVnStageView(this.state);
    this.narrative.hidden = !view.paragraph;
    delete this.narrative.dataset.hidden;
  }
  stopPreparationPreview():void{this.preparationPreview.stopped();}
  setReferenceHistory(history:ReferenceHistory|undefined):void{this.dossiers.setHistory(history);}
  patchTurnLore(patch:{presentation?:TurnView["presentation"]|undefined;referenceHistory?:ReferenceHistory|undefined;paragraphTexts?:ReadonlyArray<{index:number;text:string}>|undefined}):void{
    let currentParagraphChanged = false;
    if (patch.paragraphTexts?.length) {
      let anyChanged = false;
      const shouldStripMarkdown = this.readerPreferences?.smartProseFilter !== false;
      const stripUnknown = this.readerPreferences?.smartDialogueExtraction !== false;
      const nextParagraphs = this.state.paragraphs.map((existing, idx) => {
        const entry = patch.paragraphTexts?.find((item) => item.index === idx);
        if (!entry || existing.text === entry.text) return existing;
        anyChanged = true;
        if (idx === this.state.currentParagraphIndex) currentParagraphChanged = true;
        for (const b of this.backlogEntries) {
          if (b.paragraphIndex === idx) {
            b.text = stripTextEffectTags(entry.text);
            b.formatted = formatDialogueText(entry.text, [], {
              prepared: true,
              stripMarkdown: shouldStripMarkdown,
              forceQuotes: shouldStripMarkdown,
              hasSpeaker: Boolean(existing.speaker && existing.speaker.trim()),
              stripUnknownTags: stripUnknown,
            });
          }
        }
        return { ...existing, text: entry.text };
      });
      if (anyChanged) {
        this.state = { ...this.state, paragraphs: nextParagraphs };
      }
    }
    const paragraphs=this.state.paragraphs.map(p=>p.text);
    if (patch.presentation !== undefined) {
      this.turnPresentation = patch.presentation;
      this.renderContextChoices();
    }
    this.dossiers.patchLore(patch.presentation,paragraphs,patch.referenceHistory);
    this.renderSceneHud();
    const sceneSpan=this.themeRoot.querySelector<HTMLElement>("[data-vn-caption-scene]");
    const activePlace=this.dossiers.sceneHudEntries().find(e=>e.kind==="place")?.name;
    if (sceneSpan && activePlace) {
      sceneSpan.textContent = activePlace.trim();
      this.syncCaptionBlueprintAffordance();
    }
    if (currentParagraphChanged && !this.isReadingUserParagraph()) {
      if (this.isTyping) {
        this.pendingLoreParagraphId = this.state.paragraphs[this.state.currentParagraphIndex]?.id ?? null;
      } else {
        const rewinding = this.isRewinding;
        this.isRewinding = true;
        try {
          this.renderDialogueContent();
        } finally {
          this.isRewinding = rewinding;
        }
      }
    }
  }

  private syncComposeUi(): void {
    const hasDraft = Boolean(this.state.draft.trim());
    if (this.composeBadge) this.composeBadge.hidden = !hasDraft;
    if (this.quickReplyInput && document.activeElement !== this.quickReplyInput) {
      this.quickReplyInput.value = this.state.draft;
    }
    const inlineInput = this.themeRoot.querySelector<HTMLInputElement>("[data-vn-inline-message]");
    const inlineSend = this.themeRoot.querySelector<HTMLButtonElement>("[data-vn-inline-send]");
    const activeShadowEl = (this.themeRoot as unknown as { activeElement?: Element | null }).activeElement;
    if (inlineInput && activeShadowEl !== inlineInput && inlineInput.value !== this.state.draft) {
      inlineInput.value = this.state.draft;
    }
    if (inlineSend) {
      inlineSend.disabled = !hasDraft;
    }
  }

  setActivity(
    label: string | null,
    kind: "loading" | "error" | "success" | "warning" | "reroll" | "prompt" = "loading",
  ): void {
    if (this.activityTimer !== undefined) {
      clearTimeout(this.activityTimer);
      this.activityTimer = undefined;
    }
    this.dispatch({
      type: "set-activity",
      activity: label ? { kind, label } : null,
    });
    if (label && (kind === "success" || kind === "warning")) {
      this.activityTimer = setTimeout(() => {
        this.activityTimer = undefined;
        this.setActivity(null);
      }, 3600);
    }
  }

  setAssetProgress(progress: VnAssetProgress | null): void {
    this.dispatch({
      type: "set-asset-progress",
      progress,
    });
  }

  setTurnFinished(finished: boolean): void {
    this.dispatch({
      type: "set-turn-finished",
      finished,
    });
  }

  setNoValidOutput(noValidOutput: boolean): void {
    this.dispatch({
      type: "set-no-valid-output",
      noValidOutput,
    });
  }

  setRerollPrompt(show: boolean): void {
    this.dispatch({
      type: "set-reroll-prompt",
      show,
    });
  }

  /**
   * Show an error. Strings keep the legacy behavior (the stage enters the
   * "error" phase). Structured errors with `source: "image"` are shown as a
   * card but never block reading: the paragraph, Continue and Previous stay
   * usable while the host decides what to do next.
   */
  setError(error: VnStageErrorInput): void {
    if (error === null) {
      this.dismissedErrors.clear();
      this.errorDetails = null;
      this.hostImageError = null;
      this.dispatch({ type: "set-error", error: null });
      return;
    }
    if (typeof error === "string") {
      this.errorDetails = null;
      this.dispatch({ type: "set-error", error });
      return;
    }
    const message = error.message.trim() || "The request failed.";
    if (error.source === "image") {
      if (error.failureId && error.failureId !== this.hostImageError?.failureId) this.dismissedErrors.clear();
      this.hostImageError = { ...error, message };
      this.render(this.state.phase);
      return;
    }
    this.errorDetails = { ...error, message };
    this.dispatch({ type: "set-error", error: message });
  }

  async setSceneImage(request: VnSceneImageRequest): Promise<boolean> {
    if (this.destroyed) return false;
    this.sceneLoad?.abort();const controller=new AbortController();this.sceneLoad=controller;

    const image: VnSceneImage = {
      url: request.url,
      ...(request.presentation ? { presentation: request.presentation } : {}),
      alt: request.alt ?? "",
      requestId: request.requestId ?? `vn-image-${++this.imageRequestSequence}`,
    };
    this.dispatch({ type: "image-requested", image });

    let loadedUrl:string|null=null;let lastError:unknown=null;
    try{loadedUrl=await loadVnImageCandidates([request.url,...(request.fallbackUrls??[])],this.createImage,controller.signal);}
    catch(error){lastError=error;}
    if(controller.signal.aborted||this.sceneLoad!==controller||this.destroyed)return false;
    this.sceneLoad=null;

    if (loadedUrl === null) {
      if (this.destroyed) return false;
      // A picture that never loaded must not become the displayed image: that
      // produced a blank scene layer with no message. The previous picture
      // stays on screen while the error is reported.
      this.dispatch({
        type: "image-failed",
        requestId: image.requestId,
        error: errorMessage(lastError),
      });
      return false;
    }

    if (this.destroyed) return false;
    const readyImage: VnSceneImage = loadedUrl === image.url ? image : { ...image, url: loadedUrl };
    const wasCurrent = !this.state.pendingImage || this.state.pendingImage.requestId === image.requestId;
    this.dispatch({ type: "image-ready", requestId: image.requestId, image: readyImage });
    this.updateChromaticRim();
    return wasCurrent;
  }

  setParagraphArtStates(states: Record<number, "ready" | "generating" | "none">): void {
    this.paragraphArtStates.clear();
    for (const [key, val] of Object.entries(states)) {
      const idx = Number(key);
      if (Number.isInteger(idx) && idx >= 0) this.paragraphArtStates.set(idx, val);
    }
    this.renderScrubber();
  }

  setParagraphAudioCues(cues: ReadonlyArray<{ paragraphIndex: number; bgm?: string | null; sfx?: string | null }> | undefined): void {
    this.paragraphAudioCues.clear();
    for (const cue of cues ?? []) {
      if (!Number.isInteger(cue.paragraphIndex) || cue.paragraphIndex < 0) continue;
      if (cue.bgm || cue.sfx) {
        this.paragraphAudioCues.set(cue.paragraphIndex, {
          ...(cue.bgm ? { bgm: cue.bgm } : {}),
          ...(cue.sfx ? { sfx: cue.sfx } : {}),
        });
      }
    }
    this.renderScrubber();
  }

  private updateChromaticRim(): void {
    const enabled = this.readerPreferences?.adaptiveTint !== false && this.effectIntensity !== "off";
    const tint = enabled
      ? (extractSceneRimTint(this.activeImageEl) ?? (this.worldWeatherLightingSynergyEnabled ? this.presetRimTint : null))
      : null;
    const shell = this.root.closest<HTMLElement>("[data-vn-shell]");
    if (tint) {
      if (typeof this.root.style.setProperty === "function") this.root.style.setProperty("--vn-scene-rim-tint", tint);
      if (shell && typeof shell.style.setProperty === "function") shell.style.setProperty("--vn-scene-rim-tint", tint);
    } else {
      if (typeof this.root.style.removeProperty === "function") this.root.style.removeProperty("--vn-scene-rim-tint");
      if (shell && typeof shell.style.removeProperty === "function") shell.style.removeProperty("--vn-scene-rim-tint");
    }
  }

  destroy(): void {
    this.closeDiceStage();
    this.closeThoughtPopover();
    this.closeMeanwhileOverlay();
    this.closeInventoryOverlay();
    this.blueprintMiniMap?.destroy();
    this.speechReadAlong.clear();
    this.resetDisplayEvaluation();this.displayExecutor.dispose();
    this.sceneLoad?.abort();this.sceneLoad=null;
    this.workspace.destroy();
    this.commuteBar.destroy();
    this.castStage.destroy();
    this.rpgHud.destroy();
    this.dossiers.destroy();
    this.propOverlay.destroy();
    this.dialogueSheet?.destroy();
    this.clearAllTimers();
    this.dismissTransientOverlays();
    this.typewriterAudio.destroy();
    this.resetEffects();
    if (this.crossfadeTimer !== null) {
      clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }
    if (this.destroyed) return;
    this.destroyed = true;
    this.preparationPreview.clear();
    if (this.phaseTimer !== null) {
      clearInterval(this.phaseTimer);
      this.phaseTimer = null;
    }
    this.phaseStartedAt = null;
    this.host.remove();
  }

  getActiveSceneImage(): HTMLImageElement {
    return this.activeImageEl;
  }

  getIncomingSceneImage(): HTMLImageElement {
    return this.incomingImageEl;
  }

  getFlashOverlay(): HTMLElement {
    return this.flashOverlay;
  }

  isCrossfading(): boolean {
    return this.crossfadeTimer !== null;
  }

  triggerEffect(effect: StageEffect): void {
    if (this.destroyed) return;
    if (this.disabledSceneEffects.has(effect)) return;
    const limit=this.state.paragraphs[this.state.currentParagraphIndex]?.effectLimit;
    const intensity=this.effectIntensity==='off'||limit==='off'?'off':this.effectIntensity==='gentle'||limit==='gentle'?'gentle':'full';
    const presented=presentEffect(effect,intensity);if(!presented)return;effect=presented;
    switch (effect) {
      case "shake":
        this.triggerShake();
        break;
      case "flash_white":
        this.triggerFlash("white");
        break;
      case "flash_red":
        this.triggerFlash("red");
        break;
      case "zoom_in":
        this.triggerZoomIn();
        break;
      case "fade_to_black":
        this.triggerFadeToBlack();
        break;
      case "shake_hard":
        this.triggerTimedShake("vn-shake-hard", "hard", 500);
        break;
      case "rumble":
        this.triggerTimedShake("vn-rumble", "rumble", 800);
        break;
      case "zoom_out":
        this.triggerZoomOut();
        break;
      case "zoom_punch":
        this.triggerSceneAnimation("vnZoom", "punch", "vn-zoom-punch", 450);
        break;
      case "tilt":
        this.triggerSceneAnimation("vnTilt", "true", "vn-tilt", 700);
        break;
      case "blur_pulse":
        this.triggerSceneAnimation("vnBlur", "true", "vn-blur-pulse", 650);
        break;
      case "heartbeat":
        this.triggerHeartbeat();
        this.callbacks.onFoley?.("heartbeat", 0.45);
        break;
      case "fade_from_black":
        this.triggerFlashPreset("fade_from_black", 800);
        break;
      case "fade_to_white":
        this.triggerFlashPreset("fade_to_white", 800);
        break;
      case "lightning":
        // Double flash on the flash overlay plus a drawn bolt under the dialogue box.
        this.triggerFlashPreset("lightning", 550);
        this.triggerFxBurst("lightning", 550);
        this.callbacks.onFoley?.("thunder_crack", 0.42);
        break;
      case "speed_lines":
        this.triggerFxBurst("speed_lines", 650);
        break;
      case "sparkle_burst":
        this.triggerFxBurst("sparkle_burst", 850);
        break;
      case "hearts_burst":
        this.triggerFxBurst("hearts_burst", 950);
        break;
      case "confetti":
        this.triggerFxBurst("confetti", 1200);
        break;
      case "glitch":
        this.triggerSceneAnimation("vnGlitch", "true", "vn-glitch", 350);
        this.triggerFxBurst("glitch", 350);
        break;
      case "cinema_bars":
        this.triggerFxBurst("cinema_bars", 1200);
        break;
      case "slash_arc":
        this.triggerFxBurst("slash_arc", 520);
        this.callbacks.onFoley?.("sword_draw", 0.38);
        break;
      case "shockwave":
        this.triggerFxBurst("shockwave", 680);
        break;
      case "lens_flare":
        this.triggerFxBurst("lens_flare", 880);
        break;
      case "shatter":
        this.triggerFxBurst("shatter", 680);
        break;
      case "petal_burst":
        this.triggerFxBurst("petal_burst", 860);
        this.callbacks.onFoley?.("magic_cast", 0.3);
        break;
      case "iris_focus":
        this.triggerFxBurst("iris_focus", 740);
        break;
    }
  }

  /** Timed whole-stage shake variants (hard impact / rumble). */
  private triggerTimedShake(className: string, datasetValue: string, duration: number): void {
    if (this.shakeTimer !== null) {
      clearTimeout(this.shakeTimer);
      this.shakeTimer = null;
    }
    const classes = ["vn-shake", "vn-shake-hard", "vn-rumble"];
    for (const el of [this.root, this.scene]) {
      el.classList.remove(...classes);
      delete el.dataset.vnShake;
    }
    if (typeof this.root.offsetWidth === "number") {
      void this.root.offsetWidth;
    }
    for (const el of [this.root, this.scene]) {
      el.classList.add(className);
      el.dataset.vnShake = datasetValue;
    }
    this.shakeTimer = setTimeout(() => {
      if (this.destroyed) return;
      for (const el of [this.root, this.scene]) {
        el.classList.remove(className);
        delete el.dataset.vnShake;
      }
      this.shakeTimer = null;
    }, duration);
  }

  private triggerZoomOut(): void {
    this.resetZoom();
    this.scene.classList.add("vn-zoom-out");
    this.scene.dataset.vnZoom = "out";
    for (const img of this.sceneImages) {
      img.classList.add("vn-zoom-out");
      img.dataset.vnZoom = "out";
    }
  }

  /** Short scene-level dataset animation (zoom punch, tilt, blur pulse). */
  private triggerSceneAnimation(datasetKey: "vnZoom" | "vnTilt" | "vnBlur" | "vnGlitch", datasetValue: string, className: string, duration: number): void {
    if (this.sceneFxTimer !== null) {
      clearTimeout(this.sceneFxTimer);
      this.sceneFxTimer = null;
    }
    this.scene.classList.remove("vn-zoom-punch", "vn-tilt", "vn-blur-pulse", "vn-glitch");
    delete this.scene.dataset.vnGlitch;
    delete this.scene.dataset.vnTilt;
    delete this.scene.dataset.vnBlur;
    if (this.scene.dataset.vnZoom === "punch") delete this.scene.dataset.vnZoom;
    if (typeof this.scene.offsetWidth === "number") {
      void this.scene.offsetWidth;
    }
    this.scene.classList.add(className);
    this.scene.dataset[datasetKey] = datasetValue;
    this.sceneFxTimer = setTimeout(() => {
      if (this.destroyed) return;
      this.scene.classList.remove(className);
      if (datasetKey === "vnZoom") {
        if (this.scene.dataset.vnZoom === "punch") delete this.scene.dataset.vnZoom;
      } else {
        delete this.scene.dataset[datasetKey];
      }
      this.sceneFxTimer = null;
    }, duration);
  }

  private triggerHeartbeat(): void {
    this.scene.classList.remove("vn-heartbeat");
    if (typeof this.scene.offsetWidth === "number") void this.scene.offsetWidth;
    this.scene.classList.add("vn-heartbeat");
    this.scene.dataset.vnHeartbeat = "true";
    this.flashOverlay.classList.remove("vn-heartbeat-flash");
    if (typeof this.flashOverlay.offsetWidth === "number") {
      void this.flashOverlay.offsetWidth;
    }
    this.flashOverlay.classList.add("vn-heartbeat-flash");
    if (this.heartbeatTimer !== null) clearTimeout(this.heartbeatTimer);
    this.heartbeatTimer = setTimeout(() => {
      this.heartbeatTimer = null;
      if (this.destroyed) return;
      delete this.scene.dataset.vnHeartbeat;
      this.flashOverlay.classList.remove("vn-heartbeat-flash");
    }, 900);
  }

  /** Full-screen flash overlay presets driven by data-vn-flash values. */
  private triggerFlashPreset(value: "fade_from_black" | "fade_to_white" | "lightning", duration: number): void {
    if (this.fadeTimer !== null) {
      clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.flashOverlay.classList.remove("vn-flash-white", "vn-flash-red", "vn-fade-to-black", "vn-fade-from-black", "vn-fade-to-white", "vn-lightning");
    delete this.flashOverlay.dataset.vnFlash;
    if (typeof this.flashOverlay.offsetWidth === "number") {
      void this.flashOverlay.offsetWidth;
    }
    this.flashOverlay.dataset.vnFlash = value;
    this.fadeTimer = setTimeout(() => {
      if (this.destroyed) return;
      delete this.flashOverlay.dataset.vnFlash;
      this.fadeTimer = null;
    }, duration);
  }

  /** One-shot procedural particle bursts rendered into the fx overlay. */
  private triggerFxBurst(effect: StageEffect, duration: number): void {
    if (this.heartbeatTimer !== null) {
      clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.fxBurstTimer !== null) {
      clearTimeout(this.fxBurstTimer);
      this.fxBurstTimer = null;
    }
    delete this.fxOverlay.dataset.vnEffect;
    this.fxOverlay.innerHTML = "";
    if (typeof this.fxOverlay.offsetWidth === "number") {
      void this.fxOverlay.offsetWidth;
    }
    this.fxOverlay.innerHTML = generateCueEffectMarkup(effect, ++cueFxUid);
    this.fxOverlay.dataset.vnEffect = effect;
    this.fxBurstTimer = setTimeout(() => {
      if (this.destroyed) return;
      delete this.fxOverlay.dataset.vnEffect;
      this.fxOverlay.innerHTML = "";
      this.fxBurstTimer = null;
    }, duration);
  }

  /** Apply (or clear) the persistent scene-level ambient overlay. */
  applyAmbient(effect: AmbientEffect | null): void {
    if (this.destroyed) return;
    if (effect && this.disabledSceneEffects.has(effect)) effect = null;

    if (effect === this.currentAmbient) return;
    this.currentAmbient = effect;
    const sealParent = this.speaker.parentElement;
    let seal = sealParent?.querySelector<HTMLElement>("[data-vn-tone-seal]") ?? null;
    if (this.currentAmbient === null) {
      if (seal) seal.hidden = true;
      delete this.scene.dataset.vnSceneAmbient;
      delete this.ambientOverlay.dataset.vnAmbient;
      this.ambientOverlay.className = "";
      this.ambientOverlay.innerHTML = "";
      return;
    }
    if (sealParent) {
      if (!seal) {
        seal = document.createElement("span");
        seal.dataset.vnToneSeal = "";
        seal.style.cssText = "font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;padding:2px 8px;border-radius:999px;border:1px solid var(--vn-shell-border,rgba(255,255,255,0.22));color:var(--vn-shell-accent,#85d9fa);margin-left:8px;vertical-align:middle;";
        this.speaker.after(seal);
      }
      seal.textContent = `✦ ${String(effect).replace(/_/g, " ")}`;
      seal.hidden = false;
    }
    this.scene.dataset.vnSceneAmbient = effect as string;
    this.ambientOverlay.dataset.vnAmbient = effect as string;
    this.ambientOverlay.className = `vn-ambient-${effect}`;
    this.ambientOverlay.innerHTML = generateAmbientMarkup(this.currentAmbient);
  }

  getAmbientOverlay(): HTMLElement {
    return this.ambientOverlay;
  }

  getFxOverlay(): HTMLElement {
    return this.fxOverlay;
  }

  getCurrentAmbient(): AmbientEffect | null {
    return this.currentAmbient;
  }

  resetZoom(): void {
    this.scene.classList.remove("vn-zoom-in", "vn-zoom-out");
    delete this.scene.dataset.vnZoom;
    for (const img of this.sceneImages) {
      img.classList.remove("vn-zoom-in", "vn-zoom-out");
      delete img.dataset.vnZoom;
    }
  }

  resetEffects(preserveAmbient = false): void {
    if (this.shakeTimer !== null) {
      clearTimeout(this.shakeTimer);
      this.shakeTimer = null;
    }
    if (this.flashTimer !== null) {
      clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
    if (this.fadeTimer !== null) {
      clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.sceneFxTimer !== null) {
      clearTimeout(this.sceneFxTimer);
      this.sceneFxTimer = null;
    }
    if (this.fxBurstTimer !== null) {
      clearTimeout(this.fxBurstTimer);
      this.fxBurstTimer = null;
    }
    this.root.classList.remove("vn-shake", "vn-shake-hard", "vn-rumble");
    this.scene.classList.remove("vn-shake", "vn-shake-hard", "vn-rumble", "vn-zoom-punch", "vn-tilt", "vn-blur-pulse", "vn-heartbeat");
    delete this.root.dataset.vnShake;
    delete this.scene.dataset.vnShake;
    delete this.scene.dataset.vnTilt;
    delete this.scene.dataset.vnBlur;
    delete this.scene.dataset.vnHeartbeat;

    this.flashOverlay.classList.remove("vn-flash-white", "vn-flash-red", "vn-fade-to-black", "vn-fade-from-black", "vn-fade-to-white", "vn-lightning", "vn-heartbeat-flash");
    delete this.flashOverlay.dataset.vnFlash;

    delete this.fxOverlay.dataset.vnEffect;
    this.fxOverlay.innerHTML = "";

    if(!preserveAmbient){this.ambientOverride = undefined;this.applyAmbient(null);}

    this.resetZoom();
  }

  private triggerShake(): void {
    if (this.shakeTimer !== null) {
      clearTimeout(this.shakeTimer);
      this.shakeTimer = null;
    }
    this.root.classList.remove("vn-shake");
    this.scene.classList.remove("vn-shake");
    delete this.root.dataset.vnShake;
    delete this.scene.dataset.vnShake;

    if (typeof this.root.offsetWidth === "number") {
      void this.root.offsetWidth;
    }

    this.root.classList.add("vn-shake");
    this.scene.classList.add("vn-shake");
    this.root.dataset.vnShake = "true";
    this.scene.dataset.vnShake = "true";

    this.shakeTimer = setTimeout(() => {
      if (this.destroyed) return;
      this.root.classList.remove("vn-shake");
      this.scene.classList.remove("vn-shake");
      delete this.root.dataset.vnShake;
      delete this.scene.dataset.vnShake;
      this.shakeTimer = null;
    }, 300);
  }

  private triggerFlash(color: "white" | "red"): void {
    if (this.flashTimer !== null) {
      clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
    this.flashOverlay.classList.remove("vn-flash-white", "vn-flash-red", "vn-fade-to-black");
    delete this.flashOverlay.dataset.vnFlash;

    if (typeof this.flashOverlay.offsetWidth === "number") {
      void this.flashOverlay.offsetWidth;
    }

    const className = color === "white" ? "vn-flash-white" : "vn-flash-red";
    this.flashOverlay.classList.add(className);
    this.flashOverlay.dataset.vnFlash = color;

    this.flashTimer = setTimeout(() => {
      if (this.destroyed) return;
      this.flashOverlay.classList.remove(className);
      delete this.flashOverlay.dataset.vnFlash;
      this.flashTimer = null;
    }, 500);
  }

  private triggerFadeToBlack(): void {
    if (this.fadeTimer !== null) {
      clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.flashOverlay.classList.remove("vn-flash-white", "vn-flash-red", "vn-fade-to-black");
    delete this.flashOverlay.dataset.vnFlash;

    if (typeof this.flashOverlay.offsetWidth === "number") {
      void this.flashOverlay.offsetWidth;
    }

    this.flashOverlay.classList.add("vn-fade-to-black");
    this.flashOverlay.dataset.vnFlash = "fade_to_black";

    this.fadeTimer = setTimeout(() => {
      if (this.destroyed) return;
      this.flashOverlay.classList.remove("vn-fade-to-black");
      delete this.flashOverlay.dataset.vnFlash;
      this.fadeTimer = null;
    }, 1000);
  }

  private triggerZoomIn(): void {
    this.scene.classList.add("vn-zoom-in");
    this.scene.dataset.vnZoom = "in";
    for (const img of this.sceneImages) {
      img.classList.add("vn-zoom-in");
      img.dataset.vnZoom = "in";
    }
  }

  private triggerParagraphEffects(paragraph: VnParagraph): void {
    if(paragraph.effectLimit)this.resetEffects(true);
    let triggeredEffect: StageEffect | null = null;
    const explicitEffect = paragraph.effect ?? paragraph.cue?.effect;
    if (explicitEffect && isStageEffect(explicitEffect)) {
      this.triggerEffect(explicitEffect);
      triggeredEffect = explicitEffect;
    }

    if (
      this.effectIntensity !== "off" &&
      !this.disabledSceneEffects.has("shake") &&
      triggeredEffect !== "shake" &&
      TEXT_SHAKE_HEURISTIC_REGEX.test(paragraph.text)
    ) {
      this.triggerEffect("shake");
    }

    const paragraphAmbient = paragraph.ambient !== undefined ? paragraph.ambient : paragraph.cue?.ambient;
    if (paragraphAmbient === null || isAmbientEffect(paragraphAmbient)) {
      this.ambientOverride = paragraphAmbient;
      this.applyAmbient(paragraphAmbient);
    }
  }

  private settleSceneCrossfade(): void {
    if (this.crossfadeTimer !== null) {
      clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = null;
      if (this.incomingImageEl.dataset.vnEmpty !== "true" && this.incomingImageEl.getAttribute("src")) {
        const temp = this.activeImageEl;
        this.activeImageEl = this.incomingImageEl;
        this.incomingImageEl = temp;
        this.activeImageEl.setAttribute("data-vn-layer", "active");
        this.incomingImageEl.setAttribute("data-vn-layer", "incoming");
        this.incomingImageEl.dataset.vnEmpty = "true";
        this.incomingImageEl.removeAttribute("src");
        this.incomingImageEl.alt = "";
        this.sceneImage = this.activeImageEl;
      }
    }
  }

  private clearSceneImages(): void {
    this.settleSceneCrossfade();
    if (this.crossfadeTimer !== null) {
      clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }
    this.activeImageEl.removeAttribute("src");
    this.activeImageEl.alt = "";
    this.activeImageEl.dataset.vnEmpty = "true";

    this.incomingImageEl.removeAttribute("src");
    this.incomingImageEl.alt = "";
    this.incomingImageEl.dataset.vnEmpty = "true";

    if (this.sceneBackdropEl) {
      this.sceneBackdropEl.removeAttribute("src");
      this.sceneBackdropEl.dataset.vnEmpty = "true";
    }
    this.currentDisplayedUrl = null;
    this.syncFallbackScenery();
    this.setPagePresentation(null);
  }

  private setPagePresentation(image: VnSceneImage | null): void {
    const page = image?.presentation === "page";
    this.root.dataset.vnPage = String(page);
    if (!page) this.root.dataset.vnPageFocus = "false";
    if (page && !this.pageBackdrop) {
      this.pageBackdrop = document.createElement("img");
      this.pageBackdrop.dataset.vnPageBackdrop = "";
      this.pageBackdrop.alt = "";
      this.pageBackdrop.setAttribute("aria-hidden", "true");
      this.scene.prepend(this.pageBackdrop);
      const button = document.createElement("button");
      button.type = "button"; button.dataset.vnPageView = "";
      button.textContent = "⛶";
      button.setAttribute("aria-label", "View whole page");
      button.title = "View whole page";
      button.setAttribute("aria-pressed", "false");
      const toggle = () => {
        this.toggleAutoPlay(false); this.toggleSkip(false);
        const focused = this.root.dataset.vnPageFocus !== "true";
        this.root.dataset.vnPageFocus = String(focused);
        button.setAttribute("aria-pressed", String(focused));
        button.setAttribute("aria-label", focused ? "Return to reading" : "View whole page");
        button.title = focused ? "Return to reading" : "View whole page";
      };
      button.addEventListener("click", event => { event.stopPropagation(); toggle(); });
      button.addEventListener("keydown", event => { if (event.key === "Escape" && this.root.dataset.vnPageFocus === "true") { event.stopPropagation(); toggle(); } });
      this.pageViewButton = button; this.root.append(button);
    }
    if (this.pageBackdrop) { this.pageBackdrop.hidden = !page; if (page) this.pageBackdrop.src = image!.url; else this.pageBackdrop.removeAttribute("src"); }
    if (this.pageViewButton) {
      this.pageViewButton.hidden = !page;
      if (this.root.dataset.vnPageFocus !== "true") { this.pageViewButton.setAttribute("aria-pressed", "false"); this.pageViewButton.setAttribute("aria-label", "View whole page"); this.pageViewButton.title = "View whole page"; }
    }
  }

  private updateSceneImage(displayedImage: VnSceneImage): void {
    this.setPagePresentation(displayedImage);
    const cropKey = displayedImage.url.match(/\/api\/v1\/images\/([^/?#]+)/)?.[1];
    const crop = cropKey ? this.readerPreferences?.stageCrops?.[decodeURIComponent(cropKey)] : undefined;
    const pos = crop ? `${crop.x}% ${crop.y}%` : "";
    for (const img of [this.activeImageEl, this.incomingImageEl, this.sceneBackdropEl]) {
      if (img) img.style.objectPosition = pos;
    }
    if (this.sceneBackdropEl) {
      if (this.sceneBackdropEl.getAttribute("src") !== displayedImage.url) {
        this.sceneBackdropEl.src = displayedImage.url;
      }
      this.sceneBackdropEl.dataset.vnEmpty = "false";
    }
    this.fallbackSceneryEl && (this.fallbackSceneryEl.dataset.vnHidden = "true");
    if (this.currentDisplayedUrl === displayedImage.url) {
      const activeShowing = this.activeImageEl.dataset.vnEmpty !== "true" && this.activeImageEl.getAttribute("src") === displayedImage.url;
      const incomingShowing = this.crossfadeTimer !== null && this.incomingImageEl.dataset.vnEmpty !== "true" && this.incomingImageEl.getAttribute("src") === displayedImage.url;
      if (activeShowing || incomingShowing) {
        this.activeImageEl.alt = displayedImage.alt;
        return;
      }
    }

    // First image (empty stage): show directly on active layer
    if (!this.currentDisplayedUrl || this.activeImageEl.dataset.vnEmpty === "true" || !this.activeImageEl.getAttribute("src")) {
      this.currentDisplayedUrl = displayedImage.url;
      this.activeImageEl.src = displayedImage.url;
      this.activeImageEl.alt = displayedImage.alt;
      this.activeImageEl.dataset.vnEmpty = "false";
      this.incomingImageEl.removeAttribute("src");
      this.incomingImageEl.alt = "";
      this.incomingImageEl.dataset.vnEmpty = "true";
      return;
    }

    // Previous image exists: smooth crossfade to incoming layer
    this.settleSceneCrossfade();
    if (this.crossfadeTimer !== null) {
      clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = null;
      const temp = this.activeImageEl;
      this.activeImageEl = this.incomingImageEl;
      this.incomingImageEl = temp;
      this.activeImageEl.setAttribute("data-vn-layer", "active");
      this.incomingImageEl.setAttribute("data-vn-layer", "incoming");
    }

    this.currentDisplayedUrl = displayedImage.url;
    this.incomingImageEl.src = displayedImage.url;
    this.incomingImageEl.alt = displayedImage.alt;
    this.incomingImageEl.dataset.vnEmpty = "false";

    this.crossfadeTimer = setTimeout(() => {
      if (this.destroyed) return;
      const temp = this.activeImageEl;
      this.activeImageEl = this.incomingImageEl;
      this.incomingImageEl = temp;

      this.activeImageEl.setAttribute("data-vn-layer", "active");
      this.incomingImageEl.setAttribute("data-vn-layer", "incoming");
      this.incomingImageEl.dataset.vnEmpty = "true";
      this.incomingImageEl.removeAttribute("src");
      this.incomingImageEl.alt = "";
      this.sceneImage = this.activeImageEl;
      this.crossfadeTimer = null;
      this.updateChromaticRim();
    }, 350);
  }

  private bindEvents(): void {
    this.previousButton.addEventListener("click", (event) => {
      event.stopPropagation();
      this.previous();
    });
    this.exitButton.addEventListener("click", () => this.callbacks.onExit?.());
    this.speaker.setAttribute("role", "button");
    this.speaker.tabIndex = 0;
    this.speaker.addEventListener("click", (event) => {
      event.stopPropagation();
      this.toggleSpeakerPeek();
    });
    this.speaker.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        this.toggleSpeakerPeek();
      }
    });
    this.rpgHud.onRollEffect = (fx) => this.triggerEffect(fx);
    const passagePicker = this.themeRoot.querySelector<HTMLSelectElement>("[data-vn-passage-picker]");
    passagePicker?.addEventListener("change", () => {
      this.jumpToParagraph(Number(passagePicker.value));
    });
    const scrubber = this.scrubber;
    if (scrubber) {
      let drag: { pointerId: number; lanes: { index: number; right: number }[] } | undefined;
      const seekFromPointer = (event: PointerEvent) => {
        if (drag?.pointerId !== event.pointerId) return;
        const lane = drag.lanes.find(({ right }) => event.clientX < right) ?? drag.lanes.at(-1);
        if (lane && lane.index <= this.state.highestRevealedIndex && lane.index !== this.state.currentParagraphIndex) {
          this.jumpToParagraph(lane.index);
        }
      };
      scrubber.addEventListener("pointerdown", (event) => {
        if (drag || event.button !== 0) return;
        // Keep the hit regions stable as the active pill and visible window shift.
        const lanes = Array.from(scrubber.querySelectorAll<HTMLButtonElement>("[data-vn-scrub-dot]"), dot => ({
          index: Number(dot.dataset.vnScrubIndex),
          right: dot.getBoundingClientRect().right,
        }));
        drag = { pointerId: event.pointerId, lanes };
        scrubber.setPointerCapture?.(event.pointerId);
        seekFromPointer(event);
      });
      scrubber.addEventListener("pointermove", seekFromPointer);
      const stopScrub = (event: PointerEvent) => {
        if (drag?.pointerId === event.pointerId) drag = undefined;
      };
      scrubber.addEventListener("pointerup", stopScrub);
      scrubber.addEventListener("pointercancel", stopScrub);
      scrubber.addEventListener("lostpointercapture", stopScrub);
      scrubber.addEventListener("keydown", (event) => {
        const current = this.state.currentParagraphIndex;
        const highest = this.state.highestRevealedIndex;
        let target: number;
        switch (event.key) {
          case "ArrowLeft": target = Math.max(0, current - 1); break;
          case "ArrowRight": target = Math.min(highest, current + 1); break;
          case "Home": target = 0; break;
          case "End": target = highest; break;
          default: return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (target !== current) this.jumpToParagraph(target);
      });
    }
    this.continueButton.addEventListener("click", (event) => {
      event.stopPropagation();
      this.advance();
    });

    this.logButton.addEventListener("click", (event) => {
      event.stopPropagation();
      this.openBacklog();
    });

    this.workspace.worldStrip.addEventListener("click", (event) => {
      event.stopPropagation();
      this.toggleScenePostcard();
    });
    this.workspace.worldStrip.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      this.toggleScenePostcard();
    });

    const lensBtn = this.themeRoot.querySelector<HTMLButtonElement>("[data-vn-control='lens']");
    lensBtn?.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!this.dossiers.openTrayFromStage()) {
        this.workspace.open("story", lensBtn);
      }
    });

    const castBtn = this.themeRoot.querySelector<HTMLButtonElement>("[data-vn-control='cast']");
    castBtn?.addEventListener("click", (event) => {
      event.stopPropagation();
      this.workspace.open("character", castBtn);
    });

    this.outerRoot.addEventListener("lumiglyphics:cast-toggle", () => {
      this.castStage.toggle();
    });

    const settingsBtn = this.themeRoot.querySelector<HTMLButtonElement>("[data-vn-control='settings']");
    settingsBtn?.addEventListener("click", (event) => {
      event.stopPropagation();
      this.workspace.open("settings", settingsBtn);
    });

    const studioBtn = this.themeRoot.querySelector<HTMLButtonElement>("[data-vn-control='studio']");
    studioBtn?.addEventListener("click", (event) => {
      event.stopPropagation();
      this.workspace.open("artwork", studioBtn);
    });

    this.autoButton.addEventListener("click", (event) => {
      event.stopPropagation();
      this.toggleAutoPlay();
    });

    this.skipButton.addEventListener("click", (event) => {
      event.stopPropagation();
      this.toggleSkip();
    });

    this.backlogClose.addEventListener("click", (event) => {
      event.stopPropagation();
      this.closeBacklog();
    });
    queryRequired<HTMLButtonElement>(this.themeRoot,'[data-vn-backlog-return]').addEventListener('click',event=>{event.preventDefault();event.stopPropagation();this.closeBacklog();});
    this.cleanToggle?.addEventListener("click", (event) => { event.stopPropagation(); this.setCleanView(!this.isCleanView); });
    this.cleanRestore?.addEventListener("click", (event) => { event.stopPropagation(); this.setCleanView(false); this.cleanToggle?.focus({ preventScroll: true }); });

    this.backlogModal.addEventListener("click", (event) => {
      if (event.target === this.backlogModal) {
        this.closeBacklog();
      }
    });

    this.root.addEventListener("wheel", (event) => {
      if(event.target instanceof Element&&event.target.closest("[data-vn-interaction]"))return;
      if (this.root.dataset.vnPageFocus === "true" || this.dialogueSheet?.isHidden() || (this.root.dataset.vnAdjustableSheet === "true" && event.target instanceof Element && event.target.closest("[data-vn-dialogue]"))) return;
      if (this.workspace.isOpen() || this.isBacklogOpen || this.dossiers.isOpen()) return;
      if (this.isCleanView) { this.setCleanView(false); return; }
      if (event.deltaY < -30) {
        this.openBacklog();
      }
    }, { passive: true });

    // A tap advances; dragging/scrolling the sheet must not become a tap on release.
    let sheetGesture: { id: number; x: number; y: number; moved: boolean } | null = null;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let isTouchSwiping = false;
    let longPressHandled = false;
    let longPressStart: { id: number; x: number; y: number } | null = null;
    const cancelLongPress = () => {
      if (this.longPressTimer !== null) {
        globalThis.clearTimeout(this.longPressTimer);
        this.longPressTimer = null;
      }
      longPressStart = null;
    };

    this.root.addEventListener("touchstart", (event: TouchEvent) => {
      const touch = event.touches[0];
      if (event.touches.length === 1 && touch) {
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
        touchStartTime = performance.now();
        isTouchSwiping = false;
      }
    }, { passive: true });

    this.root.addEventListener("touchend", (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (event.changedTouches.length === 1 && touch && !this.workspace.isOpen() && !this.isBacklogOpen && !this.dossiers.isOpen()) {
        const dx = touch.clientX - touchStartX;
        const dy = touch.clientY - touchStartY;
        const dt = performance.now() - touchStartTime;

        // Android edge-back gesture exclusion zone (24px on left/right edges)
        const vw = globalThis.innerWidth || 0;
        if (touchStartX < 24 || (vw > 0 && touchStartX > vw - 24)) return;

        // Check if user is scrolling inside dialogue text or scrollable card
        const target = event.target as HTMLElement | null;
        if (isInteractiveTarget(target)) return;
        const scrollable = target?.closest(".scroll-copy, [data-vn-dialogue-text], [data-workspace-content], [data-vn-backlog-dialog]");
        const isScrollingText = scrollable && scrollable.scrollHeight > scrollable.clientHeight && Math.abs(dy) > 15;

        if (!isScrollingText && dt < 450 && Math.abs(dx) > 45 && Math.abs(dx) > 1.6 * Math.abs(dy)) {
          cancelLongPress();
          isTouchSwiping = true;
          setTimeout(() => { isTouchSwiping = false; }, 350);
          if (sheetGesture) sheetGesture.moved = true; // suppress tap advance
          if (dx < -45) {
            this.advance();
          } else if (dx > 45) {
            this.previous();
          }
        }
      }
    }, { passive: true });

    this.scene.addEventListener("dblclick", (event) => {
      if (this.workspace.isOpen() || this.isBacklogOpen || this.dossiers.isOpen() || isInteractiveTarget(event.target)) return;
      event.preventDefault();
      this.toggleHud();
    });
    this.scene.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch" || this.effectIntensity === "off" || this.workspace.isOpen()) return;
      const rect = this.scene.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 12;
      const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 8;
      this.scene.style.setProperty("--vn-px", `${nx.toFixed(1)}px`);
      this.scene.style.setProperty("--vn-py", `${ny.toFixed(1)}px`);
    }, { passive: true });
    this.scene.addEventListener("pointerleave", () => {
      this.scene.style.setProperty("--vn-px", "0px");
      this.scene.style.setProperty("--vn-py", "0px");
    }, { passive: true });
    this.root.addEventListener("pointerdown", event => {
      sheetGesture = event.target instanceof Element && event.target.closest("[data-vn-dialogue]")
        ? { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false } : null;
      cancelLongPress();
      longPressHandled = false;
    }, { passive: true });
    this.root.addEventListener("pointermove", event => {
      if (sheetGesture?.id === event.pointerId && Math.hypot(event.clientX - sheetGesture.x, event.clientY - sheetGesture.y) > 8) sheetGesture.moved = true;
      if (longPressStart?.id === event.pointerId && Math.hypot(event.clientX - longPressStart.x, event.clientY - longPressStart.y) > 8) cancelLongPress();
    }, { passive: true });
    this.root.addEventListener("pointerup", () => { cancelLongPress(); }, { passive: true });
    this.root.addEventListener("pointercancel", () => { cancelLongPress(); if (sheetGesture) sheetGesture.moved = true; }, { passive: true });
    this.root.addEventListener("click", (event) => {
      if (longPressHandled) {
        longPressHandled = false;
        event.preventDefault();
        return;
      }
      if (isTouchSwiping) {
        isTouchSwiping = false;
        return;
      }
      const dragged = sheetGesture?.moved;
      sheetGesture = null;
      if (this.root.dataset.vnPageFocus === "true") return;

      if (this.dialogueSheet?.isHidden() || this.root.dataset.vnHudHidden === "true") {
        if (!isInteractiveTarget(event.target)) this.toggleHud(false);
        return;
      }
      if (this.workspace.isOpen() || this.isBacklogOpen || this.dossiers.isOpen()) return;
      if (this.isCleanView) { this.setCleanView(false); return; }
      if (event.target instanceof Element && event.target.closest("[data-vn-dialogue]")) {
        const selection = window.getSelection();
        if (dragged || (selection && !selection.isCollapsed)) return;
      }
      if (!isInteractiveTarget(event.target)) this.advance();
    });

    this.root.addEventListener("keydown", (event) => {
      if (this.root.dataset.vnPageFocus === "true") return;
      if (this.dialogueSheet?.isHidden() || this.root.dataset.vnHudHidden === "true") {
        if (event.key === "Escape" || event.key === "h" || event.key === "H") {
          event.preventDefault();
          this.toggleHud(false);
        }
        return;
      }
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || this.workspace.isOpen()) return;
      if (this.speakerPeekEl && event.key === "Escape") {
        event.preventDefault();
        this.closeSpeakerPeek();
        return;
      }
      if (this.isBacklogOpen) {
        if (event.key === "Escape") {
          event.preventDefault();
          this.closeBacklog();
        }
        return;
      }
      if (this.isCleanView && (event.key === "Escape" || event.key === "h" || event.key === "H")) { event.preventDefault(); this.setCleanView(false); return; }
      if (isInteractiveTarget(event.target)) return;
      if (event.key === "h" || event.key === "H") { event.preventDefault(); this.setCleanView(!this.isCleanView); return; }
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        const inlineInput = this.themeRoot.querySelector<HTMLInputElement>("[data-vn-inline-message]");
        if (inlineInput) inlineInput.focus();
        else this.toggleQuickReplyDrawer();
        return;
      }
      if (event.key === "w" || event.key === "W") { if (this.dossiers.openTrayFromStage()) event.preventDefault(); return; }
      if (event.key === "b" || event.key === "B") {
        event.preventDefault();
        this.toggleBookmark();
        return;
      }
      if (this.state.mode === "cyoa" && (event.key === "1" || event.key === "2" || event.key === "3" || event.key === "4")) {
        const idx = Number(event.key) - 1;
        const buttons = Array.from(this.choiceList.querySelectorAll<HTMLButtonElement>("[data-vn-choice]:not(:disabled)"));
        if (buttons[idx]) {
          event.preventDefault();
          buttons[idx]!.click();
          return;
        }
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        this.previous();
        return;
      }
      if (event.key === "l" || event.key === "L") {
        event.preventDefault();
        this.openBacklog();
        return;
      }
      if (event.key === "a" || event.key === "A") {
        event.preventDefault();
        this.toggleAutoPlay();
        return;
      }
      if (event.key === "s" || event.key === "S") {
        event.preventDefault();
        this.toggleSkip();
        return;
      }
      if (event.key !== "Enter" && event.key !== " " && event.key !== "ArrowRight") return;

      event.preventDefault();
      this.advance();
    });

    this.choiceList.addEventListener("click", (event) => {
      const button =
        event.target instanceof Element
          ? event.target.closest<HTMLButtonElement>("[data-vn-choice]")
          : null;
      if (!button || button.disabled) return;
      const choice = this.state.choices.find((item) => item.id === button.dataset.vnChoiceId);
      if (choice) void this.submitChoice(choice);
    });

    this.gameChoiceList.addEventListener("click", (event) => {
      const button =
        event.target instanceof Element
          ? event.target.closest<HTMLButtonElement>("[data-vn-game-choice]")
          : null;
      if (!button || button.disabled) return;
      const choice = this.gameChoices.find((item) => gameMoveKey(item) === button.dataset.vnGameChoiceKey);
      if (choice) void this.submitGameChoice(choice);
    });

    this.input.addEventListener("input", () => {
      this.dispatch({ type: "set-draft", draft: this.input.value });
    });

    this.input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || (!event.ctrlKey && !event.metaKey)) return;
      event.preventDefault();
      this.inputForm.requestSubmit();
    });

    this.inputForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.submitDraft();
    });
  }

  private dispatch(action: VnStageAction): void {
    if (this.destroyed) return;
    if (action.type === "set-draft") {
      const prevCustomOpen = this.state.customReplyOpen;
      this.state = reduceVnStage(this.state, action);
      if (this.input.value !== this.state.draft) this.input.value = this.state.draft;
      const view = selectVnStageView(this.state);
      this.submitButton.disabled = view.isBusy || this.state.draft.trim().length === 0;
      this.syncSteeringChips(view.isBusy);
      if (prevCustomOpen !== this.state.customReplyOpen) {
        this.renderInteraction(view.showChoices, view.showStandardInput, view.isBusy);
      }
      return;
    }
    const previousPhase = this.state.phase;
    const previousIndex = this.state.currentParagraphIndex;
    this.state = reduceVnStage(this.state, action);
    if (previousIndex !== this.state.currentParagraphIndex) {
      this.dialogueText.scrollTop = 0;
      if (this.dialogueText.parentElement) this.dialogueText.parentElement.scrollTop = 0;
      this.resumeNotice?.remove();
      this.resumeNotice = null;
    }
    this.render(previousPhase);
  }

  setCleanView(active: boolean): void {
    const view = selectVnStageView(this.state);
    const next = Boolean(active && view.paragraph !== null);
    if (next === this.isCleanView) return;
    this.isCleanView = next;
    if (this.isCleanView) {
      let active: Element | null = document.activeElement;
      while (active && (active as HTMLElement).shadowRoot?.activeElement) {
        active = (active as HTMLElement).shadowRoot!.activeElement;
      }
      this.cleanViewReturnFocus = active instanceof HTMLElement && active !== this.cleanRestore ? active : null;
      this.toggleAutoPlay(false);
      this.toggleSkip(false);
      this.root.dataset.vnCleanView = "true";
      this.panelMount.dataset.vnCleanView = "true";
    } else {
      delete this.root.dataset.vnCleanView;
      delete this.panelMount.dataset.vnCleanView;
    }
    this.cleanToggle?.setAttribute("aria-pressed", String(this.isCleanView));
    if (this.cleanRestore) this.cleanRestore.hidden = !this.isCleanView;
    if (this.isCleanView) {
      this.cleanRestore?.focus({ preventScroll: true });
    } else {
      const target = this.cleanViewReturnFocus && this.cleanViewReturnFocus.isConnected ? this.cleanViewReturnFocus : (this.cleanToggle ?? this.root);
      this.cleanViewReturnFocus = null;
      target?.focus({ preventScroll: true });
    }
  }

  toggleHud(hidden?: boolean): void {
    if (this.destroyed) return;
    const isCurrentlyHidden = this.root.dataset.vnHudHidden === "true" || this.isCleanView || Boolean(this.dialogueSheet?.isHidden());
    const nextHidden = hidden !== undefined ? hidden : !isCurrentlyHidden;
    const shell = this.outerRoot.querySelector<HTMLElement>("[data-vn-shell]");
    if (nextHidden) {
      this.toggleAutoPlay(false);
      this.toggleSkip(false);
      this.root.dataset.vnHudHidden = "true";
      if (shell) shell.dataset.vnHudHidden = "true";
      this.dialogueSheet?.setHidden(true);
    } else {
      delete this.root.dataset.vnHudHidden;
      if (shell) delete shell.dataset.vnHudHidden;
      this.dialogueSheet?.setHidden(false);
      this.setCleanView(false);
    }
  }

  jumpToParagraph(targetIndex: number): void {
    if (this.destroyed || this.isBacklogOpen || this.dossiers.isOpen()) return;
    this.dismissTransientOverlays();
    const total = this.state.paragraphs.length;
    if (targetIndex < 0 || targetIndex >= total) return;
    const current = this.state.currentParagraphIndex;
    if (targetIndex === current) return;
    const targetPara = this.state.paragraphs[targetIndex];
    if (!targetPara) return;
    if (targetIndex > this.state.highestRevealedIndex) return;
    // A decoded image from the old cursor must not reappear after this seek.
    this.sceneLoad?.abort();this.sceneLoad=null;
    this.isSkipping = false;
    const wasAutoPlay = this.isAutoPlay;
    this.isAutoPlay = false;
    this.lastSkipStop = null;
    this.clearAllTimers();
    this.dismissTransientOverlays();
    this.isTyping = false;
    this.typewriter.reset();
    this.updateControlButtons();
    if (wasAutoPlay) this.callbacks.onAutoPlayChange?.(false);
    const previousPhase = this.state.phase;
    this.ambientOverride = this.state.ambient;
    for (const paragraph of this.state.paragraphs.slice(0, targetIndex + 1)) {
      const ambient = paragraph.ambient !== undefined ? paragraph.ambient : paragraph.cue?.ambient;
      if (ambient === null || isAmbientEffect(ambient)) this.ambientOverride = ambient;
    }
    this.isRewinding = true;
    try {
      while (this.state.currentParagraphIndex > targetIndex && selectVnStageView(this.state).canGoBack) {
        this.state = reduceVnStage(this.state, { type: "previous" });
      }
      while (this.state.currentParagraphIndex < targetIndex && selectVnStageView(this.state).canAdvance) {
        this.state = reduceVnStage(this.state, { type: "advance" });
      }
      this.dialogueText.scrollTop = 0;
      if (this.dialogueText.parentElement) this.dialogueText.parentElement.scrollTop = 0;
      this.resumeNotice?.remove();
      this.resumeNotice = null;
      this.render(previousPhase);
    } finally {
      this.isRewinding = false;
    }
    if (targetIndex > current && this.callbacks.onSeekForward) {
      this.callbacks.onSeekForward(this.state.currentParagraphIndex);
    } else {
      this.callbacks.onPrevious?.(this.state.currentParagraphIndex);
    }
  }

  private renderScrubber(): void { if (!this.scrubber) return;
    const view = selectVnStageView(this.state);
    const total = view.paragraphCount;
    const current = this.state.currentParagraphIndex;
    const stepLeft = this.themeRoot.querySelector<HTMLElement>("[data-vn-step-left]");
    const stepRight = this.themeRoot.querySelector<HTMLElement>("[data-vn-step-right]");
    if (stepLeft) {
      const base = total > 0 ? `${current + 1} / ${total}` : "1 / 1";
      stepLeft.textContent = this.swipeNumber > 0 ? `${base} · Swipe ${this.swipeNumber + 1}` : base;
    }
    if (stepRight) stepRight.textContent = total > 0 ? `${Math.round(((current + 1) / total) * 100)}%` : "0%";
    const picker = this.themeRoot.querySelector<HTMLSelectElement>("[data-vn-passage-picker]");
    if (picker) {
      const revealedCount = Math.min(total, this.state.highestRevealedIndex + 1);
      if (this.passagePickerParagraphs !== this.state.paragraphs || picker.children.length !== revealedCount) {
        const options = this.state.paragraphs.slice(0, revealedCount).map((paragraph, index) => {
          const option = document.createElement("option");
          option.value = String(index);
          option.textContent = paragraph.speaker ? `Paragraph ${index + 1} · ${paragraph.speaker}` : `Paragraph ${index + 1}`;
          return option;
        });
        picker.replaceChildren(...options);
        this.passagePickerParagraphs = this.state.paragraphs;
      }
      picker.value = String(current);
      picker.disabled = revealedCount < 2;
    }
    this.scrubber.hidden = false;
    const count = total > 0 ? total : 4;
    const start = Math.max(0, Math.min(current - 20, count - 40));
    const end = Math.min(count, start + 40);
    let artSig = "";
    for (let idx = start; idx < end; idx++) {
      const p = this.state.paragraphs[idx];
      const artState = this.paragraphArtStates.get(idx) ?? "none";
      const audioCue = this.paragraphAudioCues.get(idx);
      const hasCue = Boolean(p && idx <= this.state.highestRevealedIndex && (p.cue || p.effect || p.ambient !== undefined || audioCue?.bgm || audioCue?.sfx));
      const hasProp = Boolean(p && idx <= this.state.highestRevealedIndex && this.stageVisualPropsMode !== "off" && this.turnVisualProps.some((prop) => prop.paragraphIndex === idx));
      artSig += `${artState[0]}${hasCue ? 1 : 0}${hasProp ? "p" : ""}${audioCue?.bgm ? "b" : ""}${audioCue?.sfx ? "s" : ""}`;
    }
    const scrubberKey = `${total}:${current}:${this.state.highestRevealedIndex}:${artSig}`;
    if (this.lastScrubberParagraphs === this.state.paragraphs && this.lastScrubberKey === scrubberKey) return;
    this.lastScrubberParagraphs = this.state.paragraphs;
    this.lastScrubberKey = scrubberKey;

    const restoreFocus = this.scrubber.contains(this.themeRoot.activeElement);
    const dots: HTMLButtonElement[] = [];
    for (let idx = start; idx < end; idx++) {
      const p = this.state.paragraphs[idx];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-vn-scrub-dot", "");
      const isRead = Boolean(p) && idx <= this.state.highestRevealedIndex;
      const isActive = idx === current;
      btn.tabIndex = isRead && isActive ? 0 : -1;
      btn.dataset.read = String(isRead);
      btn.dataset.active = String(isActive);
      btn.dataset.vnScrubIndex = String(idx);
      const artState = this.paragraphArtStates.get(idx) ?? "none";
      btn.dataset.artState = artState;
      const audioCue = this.paragraphAudioCues.get(idx);
      if (isRead && p && (p.cue || p.effect || p.ambient !== undefined || audioCue?.bgm || audioCue?.sfx)) btn.dataset.hasCue = "true";
      const hasProp = isRead && Boolean(p) && this.stageVisualPropsMode !== "off" && this.turnVisualProps.some((prop) => prop.paragraphIndex === idx);
      if (hasProp) btn.dataset.hasProp = "true";
      btn.disabled = !isRead;
      const artSuffix = artState === "ready" ? " · Art ready" : artState === "generating" ? " · Generating art" : "";
      const audioSuffix = isRead ? [audioCue?.bgm ? " · BGM" : "", audioCue?.sfx ? " · SFX" : ""].join("") : "";
      const propSuffix = hasProp ? " · Story visual" : "";
      const label = `Paragraph ${idx + 1} of ${count}${isRead&&p?.speaker ? ` (${p.speaker})` : ""}${artSuffix}${audioSuffix}${propSuffix}`;
      btn.setAttribute("aria-label", label);
      btn.title = label;
      if (isActive) btn.setAttribute("aria-current", "step");
      if (p) {
        btn.addEventListener("click", (event) => {
          event.stopPropagation();
          // Pointer seeking runs on the track; a post-touch click can land on a different marker after rerender.
          if (event.detail === 0) this.jumpToParagraph(idx);
        });
      }
      dots.push(btn);
    }
    this.scrubber.replaceChildren(...dots);
    if (restoreFocus) dots[current - start]?.focus({ preventScroll: true });
  }

  private renderSceneHud(): void {
    const atmo = this.narrative.hidden || !this.state.worldAtmosphere?.length
      ? null
      : atmosphereForPosition({ worldAtmosphere: [...this.state.worldAtmosphere] }, this.state.currentParagraphIndex);
    this.ambientOverlay.dataset.vnIndoor = atmo?.indoor ? "true" : "false";
    if (
      this.readerPreferences?.livingAtmosphereEnabled === true &&
      this.effectIntensity !== "off" &&
      this.ambientOverride === undefined &&
      !this.currentAmbient &&
      atmo
    ) {
      const living = resolveLivingAtmosphere({
        snapshot: atmo,
        explicitAmbient: null,
        location: this.dossiers.scenePostcardSummary().locationName,
      });
      if (living.ambientEffect) this.applyAmbient(living.ambientEffect);
    }
    renderWorldAtmosphereStrip(this.workspace.worldStrip, atmo, {
      documentCount: this.dossiers.scenePostcardSummary().documents.length,
      expanded: Boolean(this.scenePostcardEl),
    });
    if (!this.workspace.worldStrip.hidden) {
      this.workspace.worldStrip.title = "Tap for scene mood, location & present cast";
    }
    if (!this.sceneHud) return;
    const entries = this.dossiers.sceneHudEntries();
    if (!entries.length || this.narrative.hidden) {
      this.sceneHud.hidden = true;
      if (this.sceneHud.childElementCount > 0) this.sceneHud.replaceChildren();
      return;
    }
    this.sceneHud.hidden = false;
    const pills = entries.map((entry) => {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.setAttribute("data-vn-hud-pill", "");
      pill.dataset.kind = entry.kind;
      if (entry.pinned) pill.dataset.pinned = "true";
      const icon = document.createElement("span");
      icon.setAttribute("data-vn-hud-icon", "");
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = entry.kind === "place" ? "📍" : entry.kind === "npc" ? "👤" : "✦";
      const label = document.createElement("span");
      label.textContent = entry.name + (entry.pinned ? " 📌" : "");
      pill.append(icon, label);
      pill.title = `Inspect ${entry.name}`;
      pill.setAttribute("aria-label", `Inspect ${entry.name}`);
      pill.addEventListener("click", (event) => {
        event.stopPropagation();
        this.dossiers.openEntityFromStage(entry.id, pill);
      });
      return pill;
    });
    this.sceneHud.replaceChildren(...pills);
  }

  previous(): void {
    if (this.destroyed || this.workspace.isOpen() || this.isBacklogOpen || this.dossiers.isOpen() || !selectVnStageView(this.state).canGoBack) return;
    // Cancel before clearing the pending image in the previous-paragraph state.
    this.sceneLoad?.abort();this.sceneLoad=null;
    this.isSkipping = false;
    const wasAutoPlay = this.isAutoPlay;
    this.isAutoPlay = false;
    this.lastSkipStop = null;
    this.clearAllTimers();
    this.dismissTransientOverlays();
    this.isTyping = false;
    this.typewriter.reset();
    this.updateControlButtons();
    if (wasAutoPlay) this.callbacks.onAutoPlayChange?.(false);
    // Restore persistent atmosphere without replaying a future one-shot effect.
    this.ambientOverride = this.state.ambient;
    for (const paragraph of this.state.paragraphs.slice(0, this.state.currentParagraphIndex)) {
      const ambient = paragraph.ambient !== undefined ? paragraph.ambient : paragraph.cue?.ambient;
      if (ambient === null || isAmbientEffect(ambient)) this.ambientOverride = ambient;
    }
    this.isRewinding = true;
    try { this.dispatch({ type: "previous" }); }
    finally { this.isRewinding = false; }
    this.callbacks.onFoley?.("page_turn", 0.32);
    this.callbacks.onPrevious?.(this.state.currentParagraphIndex);
  }

  private advance(): void {
    this.dismissTransientOverlays();
    if (this.isSuspended||this.displayPending) return;
    if (this.workspace.isOpen() || this.isBacklogOpen || this.dossiers.isOpen()) return;
    if (this.lastSkipStop !== null) {
      this.lastSkipStop = null;
      this.renderReadingState();
    }
    if (this.isTyping) {
      this.completeTypewriter();
      return;
    }
    if (this.isAutoPlay) {
      this.clearAutoPlayTimer();
    }

    const before = this.state;
    const view = selectVnStageView(before);
    if (!view.canAdvance) return;

    const wasSkipping = this.isSkipping;
    this.dispatch({ type: "advance" });
    if (!wasSkipping) this.callbacks.onFoley?.("page_turn", 0.32);
    const stillReading = this.state.phase === "revealing" || this.state.phase === "error";
    if (!stillReading && (this.isSkipping || this.isAutoPlay)) {
      // Reading handed over to the reader (Your turn) or to the host: playback
      // stops here and never submits on its own.
      this.isSkipping = false;
      const wasAutoPlay = this.isAutoPlay;
      this.isAutoPlay = false;
      this.clearAutoPlayTimer();
      this.clearSkipTimer();
      this.settleSceneCrossfade();
      this.updateControlButtons();
      if (wasAutoPlay) this.callbacks.onAutoPlayChange?.(false);
    }
    this.callbacks.onAdvance?.(
      this.state.currentParagraphIndex,
      this.state.phase === "awaiting-input",
    );
  }

  private async submitChoice(choice: VnChoice): Promise<void> {
    if (this.pendingChoiceId || !selectVnStageView(this.state).showChoices || choice.disabled ||
        !availableChoices(this.state).some(item => item.id === choice.id) || !this.callbacks.onChoice) return;
    const paragraphs = this.state.paragraphs;
    this.pendingChoiceId = choice.id;
    this.dispatch({ type: "submit-started" });
    try {
      const cachedRoll = this.pendingRpgRoll?.paragraphs === paragraphs && this.pendingRpgRoll?.choiceId === choice.id
        ? this.pendingRpgRoll.value
        : await this.rpgHud.resolveChoiceSubmissionAsync(choice);
      this.pendingRpgRoll = { paragraphs, choiceId: choice.id, value: cachedRoll };
      await this.callbacks.onChoice({ ...choice, value: cachedRoll });
      this.pendingRpgRoll = null;
    } catch (error) {
      if (this.state.paragraphs === paragraphs && this.state.phase === "submitting") {
        this.pendingChoiceId = null;
    this.turnPresentation = undefined;
    this.renderContextChoices();
        this.dispatch({ type: "submit-failed", error: errorMessage(error) });
        [...this.choiceList.querySelectorAll<HTMLButtonElement>("[data-vn-choice]")]
          .find(button => button.dataset.vnChoiceId === choice.id)?.focus({ preventScroll: true });
      }
    } finally {
      if (this.state.paragraphs === paragraphs && this.pendingChoiceId === choice.id) this.pendingChoiceId = null;
    }
  }

  private async submitGameChoice(choice: VnGameChoice): Promise<void> {
    const view = selectVnStageView(this.state);
    if (!view.acceptsInput || view.isBusy || this.gameBusy || !this.callbacks.onGameChoice || !this.gameChoices.some(item=>gameMoveKey(item)===gameMoveKey(choice))) return;
    this.dispatch({ type: "submit-started" });
    try {
      await this.callbacks.onGameChoice(choice);
    } catch (error) {
      this.dispatch({ type: "submit-failed", error: errorMessage(error) });
    }
  }

  private toggleQuickReplyDrawer(): void {
    if (!this.quickReplyDrawer) return;
    const nextOpen = this.quickReplyDrawer.hidden;
    this.quickReplyDrawer.hidden = !nextOpen;
    if (nextOpen && this.quickReplyInput) {
      this.quickReplyInput.value = this.state.draft;
      this.quickReplyInput.focus();
    } else if (!nextOpen) {
      this.composeToggle?.focus?.();
    }
  }

  private closeQuickReplyDrawer(restoreFocus = false): void {
    if (!this.quickReplyDrawer || this.quickReplyDrawer.hidden) return;
    const hadFocus = this.quickReplyDrawer.contains(document.activeElement);
    this.quickReplyDrawer.hidden = true;
    if (restoreFocus || hadFocus) {
      this.composeToggle?.focus?.();
    }
  }

  private async submitQuickReply(text: string): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed || !this.callbacks.onSubmit) return;
    const view = selectVnStageView(this.state);
    if (view.isBusy) {
      this.storeReplyDraft(trimmed);
      this.dispatch({ type: "submit-failed", error: "Waiting for current response — draft saved." });
      return;
    }
    let outbound = trimmed;
    for (const { chip, button } of this.steeringButtons) {
      if (this.activeSteeringIds.has(chip.id)) {
        outbound = toggleSteeringNote(outbound, chip.note);
        button.setAttribute("aria-pressed", "false");
      }
    }
    this.closeQuickReplyDrawer(false);
    this.storeReplyDraft(trimmed);
    this.dispatch({ type: "submit-started" });
    try {
      await this.callbacks.onSubmit(outbound);
      this.activeSteeringIds.clear();
      this.storeReplyDraft("");
      this.syncComposeUi();
    } catch (error) {
      this.dispatch({ type: "submit-failed", error: errorMessage(error) });
    }
  }

  private async submitDraft(): Promise<void> {
    const text = this.state.draft.trim();
    if (!selectVnStageView(this.state).showStandardInput || !text || !this.callbacks.onSubmit) {
      return;
    }
    let outbound = text;
    for (const { chip, button } of this.steeringButtons) {
      if (this.activeSteeringIds.has(chip.id)) {
        outbound = toggleSteeringNote(outbound, chip.note);
        button.setAttribute("aria-pressed", "false");
      }
    }
    this.dispatch({ type: "submit-started" });

    try {
      await this.callbacks.onSubmit(outbound);
      this.activeSteeringIds.clear();
    } catch (error) {
      this.dispatch({ type: "submit-failed", error: errorMessage(error) });
    }
  }

  private renderContextChoices(): void {
    const view = selectVnStageView(this.state);
    if (!view.showStandardInput || this.state.isUserTurn || (!this.turnPresentation && !this.storyDnaSnapshot)) {
      this.contextChoicesBar.hidden = true;
      if (this.contextChoicesSignature !== "") {
        this.contextChoicesBar.replaceChildren();
        this.contextChoicesSignature = "";
      }
      return;
    }
    const turnKey = this.turnPresentation
      ? (this.turnPresentation.version === 2
          ? this.turnPresentation.key
          : this.turnPresentation.snapshots[0]?.at.key)
      : undefined;
    const baseChoices = this.turnPresentation
      ? buildContextStoryChoices(this.turnPresentation, this.state.currentParagraphIndex, { ...(turnKey ? { turnKey } : {}), maxChoices: 3 })
      : [];
    const revealedPropTopics = this.turnVisualProps
      .filter((prop) => prop.paragraphIndex <= this.getRevealedThrough() && prop.title && prop.title !== "Inline card" && prop.title !== "SVG illustration")
      .map((prop) => prop.title);
    const leverageChoices = buildPlayerEpistemicLeverageOptions(this.storyDnaSnapshot, {
      activeSpeaker: view.paragraph?.speaker ?? null,
      maxOptions: 2,
      ...(revealedPropTopics.length > 0 ? { revealedDocumentTopics: revealedPropTopics } : {}),
    }).map((opt) => ({
      id: opt.id,
      kind: "leverage" as const,
      entityId: opt.id,
      label: opt.label,
      icon: opt.icon,
      draft: opt.draft,
    }));
    const choices = [...baseChoices, ...leverageChoices];
    const draft = this.state.draft;
    const signature = JSON.stringify(choices.map((c) => [c.id, c.label, c.draft, c.kind !== "document" && draft.includes(c.draft.trim())]));
    if (signature === this.contextChoicesSignature) {
      this.contextChoicesBar.hidden = choices.length === 0;
      return;
    }
    this.contextChoicesSignature = signature;
    this.contextChoicesBar.replaceChildren();
    this.contextChoicesBar.hidden = choices.length === 0;
    for (const choice of choices) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.vnContextChoice = choice.id;
      const isActive = choice.kind !== "document" && draft.includes(choice.draft.trim());
      if (choice.kind === "document") {
        btn.dataset.vnStoryObject = choice.entityId;
        btn.title = "Open document reader (with reply actions inside)";
      } else {
        btn.setAttribute("aria-pressed", String(isActive));
        if (isActive) btn.dataset.active = "true";
        btn.title = isActive ? "Tap to remove from your reply" : "Insert into your reply (editable before sending)";
      }
      btn.textContent = `${choice.icon} ${choice.label}`;
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        if (choice.kind === "document" && this.dossiers.openDocumentById(choice.entityId, btn)) {
          return;
        }
        const toggled = toggleContextChoiceDraft(this.state.draft, choice.draft);
        if (toggled === null || !this.storeReplyDraft(toggled.next)) return;
        this.renderContextChoices();
        this.input.focus();
        this.input.setSelectionRange?.(toggled.next.length, toggled.next.length);
      });
      this.contextChoicesBar.append(btn);
    }
  }

  private render(previousPhase: VnPhase | null): void {
    if (this.isSuspended) return;
    if (this.state.phase !== previousPhase) {
      if (this.phaseTimer !== null) {
        clearInterval(this.phaseTimer);
        this.phaseTimer = null;
      }
      if (this.state.phase === "planning") {
        this.phaseStartedAt = Date.now();
        this.phaseTimer = setInterval(() => {
          if (!this.destroyed) this.renderStatus();
        }, 1000);
      } else {
        this.phaseStartedAt = null;
      }
    }
    const view = selectVnStageView(this.state);
    this.root.dataset.vnMode = this.state.mode;
    this.root.dataset.vnPhase = this.state.phase;
    this.root.dataset.vnImageStatus = this.state.pendingImage
      ? "loading"
      : this.state.imageError
        ? "error"
        : this.state.displayedImage
          ? "ready"
          : "empty";
    this.root.setAttribute("aria-busy", String(view.isBusy));

    const displayedImage = this.state.displayedImage;
    if (displayedImage) {
      this.updateSceneImage(displayedImage);
    } else {
      this.clearSceneImages();
    }

    const effectiveAmbient = this.ambientOverride !== undefined
      ? this.ambientOverride
      : (this.state.ambient ?? (this.worldWeatherLightingSynergyEnabled ? this.presetAmbientEffect : null));
    this.applyAmbient(effectiveAmbient);

    this.narrative.hidden = view.paragraph === null;
    this.emptyState.hidden = view.paragraph !== null || this.state.phase !== "idle";
    this.dossiers.cursor(this.state.currentParagraphIndex);
    this.renderBeatVisualProps(true);
    this.renderDialogueContent();
    this.renderChoiceEcho();
    this.dialogueText.dataset.vnParagraphId = view.paragraph?.id ?? "";
    this.speechReadAlong.setParagraph(view.paragraph?.id??"",view.paragraph?this.state.currentParagraphIndex:-1);
    this.dialogueText.dataset.vnParagraphIndex = String(
      view.paragraph ? this.state.currentParagraphIndex : -1,
    );
    const speaker = view.paragraph?.speaker ?? "";
    if (this.speaker.textContent !== speaker) { this.speaker.textContent = speaker; this.closeSpeakerPeek(); }
    this.workspace.setCaption(speaker ? `${speaker} · ${view.paragraphNumber} / ${view.paragraphCount}` : view.paragraph ? `Reading · ${view.paragraphNumber} / ${view.paragraphCount}` : "Visual novel");
    this.speaker.title = speaker;
    this.speaker.hidden = !view.paragraph?.speaker;
    const avatarEl = this.themeRoot.querySelector<HTMLElement>("[data-vn-speaker-avatar]");
    if (avatarEl) {
      if (!speaker) {
        avatarEl.hidden = true;
        avatarEl.replaceChildren();
        delete avatarEl.dataset.resonance;
        delete avatarEl.dataset.vnAvatarKey;
      } else {
        const avatarUrl = this.dossiers.speakerAvatarUrl(speaker);
        avatarEl.hidden = false;
        avatarEl.setAttribute("role", "button");
        avatarEl.tabIndex = 0;
        avatarEl.setAttribute("aria-haspopup", "dialog");
        avatarEl.setAttribute("aria-label", `Inspect ${speaker}`);
        avatarEl.dataset.resonance = this.speakerResonance(speaker);
        avatarEl.onclick = (event) => {
          event.stopPropagation();
          this.toggleSpeakerPeek();
        };
        avatarEl.onkeydown = (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            this.toggleSpeakerPeek();
          }
        };
        const nextAvatarKey = avatarUrl ? `url:${avatarUrl}` : `mono:${speaker.trim().charAt(0).toUpperCase() || "•"}`;
        if (avatarEl.dataset.vnAvatarKey !== nextAvatarKey) {
          avatarEl.dataset.vnAvatarKey = nextAvatarKey;
          avatarEl.replaceChildren();
          if (avatarUrl) {
            const img = document.createElement("img");
            img.src = avatarUrl;
            img.alt = "";
            img.decoding = "async";
            avatarEl.append(img);
            avatarEl.classList.remove("is-monogram");
          } else {
            const initial = speaker.trim().charAt(0).toUpperCase() || "•";
            avatarEl.textContent = initial;
            avatarEl.classList.add("is-monogram");
          }
        }
      }
    }
    const sceneSpan = this.themeRoot.querySelector<HTMLElement>("[data-vn-caption-scene]");
    const splitSpan = this.themeRoot.querySelector<HTMLElement>(".caption-split");
    const activePlace = this.dossiers.sceneHudEntries().find(e => e.kind === "place")?.name;
    const sceneLoc = (activePlace || "SCENE").trim();
    if (sceneSpan) {
      sceneSpan.textContent = sceneLoc;
      this.syncCaptionBlueprintAffordance();
    }
    if (splitSpan) {
      splitSpan.hidden = !sceneLoc;
    }
    const progress = view.paragraph
      ? `PASSAGE ${String(view.paragraphNumber).padStart(2, '0')}`
      : "";
    if (this.progress.textContent !== progress) this.progress.textContent = progress;
    const footerSpeaker = this.themeRoot.querySelector<HTMLElement>("[data-vn-footer-speaker]");
    if (footerSpeaker) footerSpeaker.textContent = speaker ? speaker.toUpperCase() : "PROSE";
    this.renderScrubber();
    this.renderSceneHud();
    this.updateContinueButton();

    this.syncComposeUi();
    this.renderStatus();
    this.renderInteraction(view.showChoices, view.showStandardInput, view.isBusy);

    if (previousPhase !== "awaiting-input" && this.state.phase === "awaiting-input") {
      queueMicrotask(() => {
        if (this.destroyed || this.workspace.isOpen() || this.dossiers.isOpen() || this.isBacklogOpen) return;
        if (this.state.mode === "cyoa") {
          this.choiceList.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
        } else {
          this.input.focus({ preventScroll: true });
        }
      });
    }
  }

  private clearAllTimers(): void {
    if (this.activityTimer !== undefined) {
      clearTimeout(this.activityTimer);
      this.activityTimer = undefined;
    }
    if (this.longPressTimer !== null) {
      globalThis.clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
    this.clearTypewriter();
    this.clearAutoPlayTimer();
    this.clearSkipTimer();
    this.settleSceneCrossfade();
    if (this.crossfadeTimer !== null) {
      clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }
    this.resetEffects();
  }

  private clearTypewriter(): void {
    if (this.typewriterTimer !== null) {
      clearInterval(this.typewriterTimer);
      this.typewriterTimer = null;
    }
  }

  private clearAutoPlayTimer(): void {
    if (this.autoPlayTimer !== null) {
      clearTimeout(this.autoPlayTimer);
      this.autoPlayTimer = null;
    }
    if (this.autoReadAlongTimer !== null) {
      clearInterval(this.autoReadAlongTimer);
      this.autoReadAlongTimer = null;
    }
    this.resetAutoRing();
  }

  private resetAutoRing(): void {
    if (this.autoBar) {
      const circumference = 37.7;
      this.autoBar.style.transition = "none";
      this.autoBar.style.strokeDashoffset = String(circumference);
    }
  }

  private startAutoCountdown(delayMs: number): void {
    if (this.autoPlayTimer !== null) {
      clearTimeout(this.autoPlayTimer);
      this.autoPlayTimer = null;
    }
    if (this.autoReadAlongTimer !== null) {
      clearInterval(this.autoReadAlongTimer);
      this.autoReadAlongTimer = null;
    }
    this.resetAutoRing();

    if (delayMs >= 800 && !this.isAutoAdvanceHeld?.() && !this.isTypewriterAudioMuted?.() && this.dialogueText.dataset.vnSpeechSpeaking !== "true") {
      const startAt = Date.now();
      this.speechReadAlong.setFraction(0);
      this.autoReadAlongTimer = setInterval(() => {
        if (this.destroyed || !this.isAutoPlay || this.isAutoAdvanceHeld?.() || this.isTypewriterAudioMuted?.() || this.dialogueText.dataset.vnSpeechSpeaking === "true") {
          if (this.autoReadAlongTimer !== null) {
            clearInterval(this.autoReadAlongTimer);
            this.autoReadAlongTimer = null;
          }
          return;
        }
        const frac = Math.min(1, (Date.now() - startAt) / Math.max(1, delayMs * 0.9));
        this.speechReadAlong.setFraction(frac);
      }, 65);
    }

    if (this.autoBar) {
      const circumference = 37.7;
      const bar = this.autoBar;
      bar.style.transition = "none";
      bar.style.strokeDashoffset = String(circumference);
      // Wait for next animation frame so the browser commits the full circumference before animating to 0
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => {
          if (!this.destroyed && this.isAutoPlay && bar) {
            bar.style.transition = `stroke-dashoffset ${delayMs}ms linear`;
            bar.style.strokeDashoffset = "0";
          }
        });
      } else {
        if (!this.destroyed && this.isAutoPlay && bar) {
          bar.style.transition = `stroke-dashoffset ${delayMs}ms linear`;
          bar.style.strokeDashoffset = "0";
        }
      }
    }

    this.autoPlayTimer = setTimeout(() => {
      if (!this.destroyed && this.isAutoPlay) {
        this.resetAutoRing();
        this.advance();
      }
    }, delayMs);
  }

  private clearSkipTimer(): void {
    if (this.skipTimer !== null) {
      clearTimeout(this.skipTimer);
      this.skipTimer = null;
    }
  }

  private recordBacklogAndRead(
    id: string,
    speaker: string | undefined,
    text: string,
    formatted: string,
    paragraphIndex?: number,
  ): void {
    if (this.readParagraphIds.has(id)) return;
    this.readParagraphIds.add(id);
    const last = this.backlogEntries[this.backlogEntries.length - 1];
    if (!last || last.text !== text || last.speaker !== speaker) {
      this.backlogEntries.push({ speaker, text, formatted, paragraphIndex });
      if (this.backlogEntries.length > MAX_BACKLOG_ENTRIES) this.backlogEntries.shift();
    }
  }

  private completeTypewriter(): void {
    if(this.displayPending)return;
    this.clearTypewriter();
    this.typewriter.complete();
    this.isTyping = false;
    this.updateContinueButton();
    if (this.pendingLoreParagraphId && this.pendingLoreParagraphId === this.currentRenderedParagraphId) {
      this.pendingLoreParagraphId = null;
      const rewinding = this.isRewinding;
      this.isRewinding = true;
      try {
        this.renderDialogueContent();
      } finally {
        this.isRewinding = rewinding;
      }
      return;
    }
    this.pendingLoreParagraphId = null;
    this.onTextRenderFinished();
  }

  private onTextRenderFinished(): void {
    if (this.destroyed) return;
    if (this.dialogueLive) {
      const current = selectVnStageView(this.state);
      const rendered = (this.dialogueText.textContent ?? "").trim();
      const speaker = current.paragraph?.speaker?.trim() || "";
      const spoken = speaker ? `${speaker}: ${rendered}` : rendered;
      if (spoken && this.dialogueLive.textContent !== spoken) {
        this.dialogueLive.textContent = spoken;
      }
    }
    this.dossiers.refresh(this.state.currentParagraphIndex);
    this.renderSceneSuggestions();
    this.renderContextChoices();
    this.renderSceneHud();
    this.renderScrubber();
    this.speechReadAlong.invalidateWords();
    this.renderSpeechTag();
    this.flushBondCelebration();
    if (this.isSkipping) {
      this.scheduleSkipAdvance();
    } else if (this.isAutoPlay) {
      const view = selectVnStageView(this.state);
      if (view.canAdvance) {
        if (this.workspace.isOpen() || this.dossiers.isOpen() || this.isAutoAdvanceHeld?.()) {
          this.resetAutoRing();
          return;
        }
        const charCount = view.paragraph?.text.length ?? 0;
        const adaptiveDelay = this.readerPreferences?.smartPacing !== false ? Math.max(this.autoPlayDelay, Math.min(9000, charCount * 38)) : this.autoPlayDelay;
        this.startAutoCountdown(adaptiveDelay);
      } else {
        this.resetAutoRing();
      }
    }
  }

  /**
   * Re-evaluates the auto-play countdown. Call this when an external hold (such as
   * speech playback or synthesis) releases or transitions. If auto-play is active,
   * text typing is done, and no hold remains, starts the auto-play countdown.
   */
  checkAutoPlay(): void {
    if (this.destroyed || !this.isAutoPlay || this.isTyping || this.isSkipping) return;
    const view = selectVnStageView(this.state);
    if (!view.canAdvance) return;
    if (this.workspace.isOpen() || this.dossiers.isOpen() || this.isAutoAdvanceHeld?.()) {
      this.clearAutoPlayTimer();
      return;
    }
    const charCount = view.paragraph?.text.length ?? 0;
    const adaptiveDelay = this.readerPreferences?.smartPacing !== false ? Math.max(this.autoPlayDelay, Math.min(9000, charCount * 38)) : this.autoPlayDelay;
    this.startAutoCountdown(adaptiveDelay);
  }

  /**
   * Immediately clears any active auto-play advance timer (e.g. speech began
   * loading or playing while the countdown was active, or speech was paused).
   */
  holdAutoPlay(): void {
    if (this.destroyed) return;
    this.clearAutoPlayTimer();
  }

  private scheduleSkipAdvance(): void {
    this.clearSkipTimer();
    this.settleSceneCrossfade();
    if (!this.isSkipping) return;
    const view = selectVnStageView(this.state);
    if (!view.canAdvance) {
      this.isSkipping = false;
      this.updateControlButtons();
      return;
    }
    if (this.skipMode === "read") {
      const nextIdx = this.state.currentParagraphIndex + 1;
      const nextPara = this.state.paragraphs[nextIdx];
      if (nextPara && !this.readParagraphIds.has(nextPara.id)) {
        this.isSkipping = false;
        this.lastSkipStop = "unread";
        this.updateControlButtons();
        return;
      }
    }
    this.skipTimer = setTimeout(() => {
      if (this.destroyed || !this.isSkipping) return;
      this.advance();
    }, 60);
  }

  private startTypewriter(formatted: string): void {
    this.clearTypewriter();
    this.resetAutoRing();
    if (this.dialogueLive) this.dialogueLive.textContent = "";
    this.dialogueText.innerHTML = formatted;
    // Split effect letters first so the typewriter reveals them one by one.
    applyTextEffects(this.dialogueText);
    this.typewriterAudio.setSpeaker(this.speaker.textContent);
    if ((this.isAutoPlay && this.isTypewriterAudioMuted?.()) || !this.typewriter.prepare(this.dialogueText)) {
      this.isTyping = false;
      this.updateContinueButton();
      this.onTextRenderFinished();
      return;
    }
    this.isTyping = true;
    this.updateContinueButton();
    this.typewriterTimer = setInterval(() => {
      if (this.destroyed) {
        this.clearTypewriter();
        return;
      }
      // Pause reveal while the tab is hidden: no invisible DOM writes or
      // timer churn in the background; ticks resume and catch up on return.
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const complete = this.typewriter.step(this.readerPreferences?.smartPacing !== false, (char, effectLetter) => {
        if ((effectLetter || char.trim()) && !this.isSkipping && !this.isRewinding && !this.isTypewriterAudioMuted?.()) this.typewriterAudio.play();
      });
      if (complete) this.completeTypewriter();
    }, this.textSpeed);
  }

  private renderDialogueContent(): void {
    const view = selectVnStageView(this.state);
    const paragraph = view.paragraph;
    if (!paragraph) {
      this.displayPending?.controller.abort();this.displayPending=null;
      this.clearTypewriter();
      this.dialogueText.innerHTML = "";
      this.currentRenderedParagraphId = "";


    this.setCleanView(false);
      this.currentRenderedFormatted = "";
      return;
    }
    const currentPreset = this.root.dataset.vnPreset;
    const shouldStripMarkdown = currentPreset === "literature-club" || currentPreset === "yamaku-classic";
    const stripUnknown = this.readerPreferences?.smartProseFilter !== false;
    const cleanText = stripUnknown ? stripUnknownPresetTags(paragraph.text) : paragraph.text;
    const prepared=prepareDialogueSource(cleanText,stripUnknown);
    let displayText=prepared;
    const displayKey=JSON.stringify([this.displayEpoch,paragraph.id]);
    if(this.displayPending&&(this.displayPending.key!==displayKey||this.displayPending.source!==prepared)){this.displayPending.controller.abort();this.displayPending=null;}
    if(this.displayRulesText.trim()&&(prepared.length>100000||this.displayRulesText.length>20000))this.showDisplayIssues(['Display rule input exceeded its size limit; original text is shown.']);
    if(this.displayRulesText.trim()&&prepared.length<=100000&&this.displayRulesText.length<=20000){
      const key=displayKey;
      const cached=this.displayCache.get(key);
      if(cached&&cached.source===prepared){displayText=cached.result.text;this.showDisplayIssues(cached.result.issues.map(i=>i.message));}
      else{
        if(this.displayPending?.key===key&&this.displayPending.source===prepared)return;
        this.displayPending?.controller.abort();const controller=new AbortController();this.displayPending={key,source:prepared,controller};
        const refreshOnly=this.currentRenderedParagraphId===paragraph.id;
        this.clearTypewriter();this.isTyping=true;this.dialogueText.textContent='';if(this.dialogueLive)this.dialogueLive.textContent='';this.currentRenderedParagraphId='';this.currentRenderedFormatted='';
        this.showDisplayIssues(['Applying display rules…']);
        void this.displayExecutor.evaluate({text:prepared,rulesSource:this.displayRulesText,generation:`${key}:${++this.displayRequestSequence}`},controller.signal).then(result=>{
          if(controller.signal.aborted||this.destroyed||this.displayPending?.key!==key)return;
          this.displayPending=null;const bytes=(key.length+prepared.length+result.text.length)*2;
          const previous=this.displayCache.get(key);if(previous){this.displayCacheBytes-=previous.bytes;this.displayCache.delete(key);}
          while(this.displayCache.size>=8||this.displayCacheBytes+bytes>1000000){const first=this.displayCache.keys().next().value;if(first===undefined)break;this.displayCacheBytes-=this.displayCache.get(first)!.bytes;this.displayCache.delete(first);}
          this.displayCache.set(key,{result,source:prepared,bytes});this.displayCacheBytes+=bytes;
          const rewinding=this.isRewinding;this.isRewinding=refreshOnly||rewinding;try{this.renderDialogueContent();}finally{this.isRewinding=rewinding;}
        }).catch(()=>{if(!controller.signal.aborted&&this.displayPending?.key===key){this.displayPending=null;const fallback={text:prepared,issues:[{line:0,message:'Display rule execution failed; original text is shown.'}],generation:key};const bytes=(key.length+prepared.length*2)*2;this.displayCache.set(key,{result:fallback,source:prepared,bytes});this.displayCacheBytes+=bytes;this.showDisplayIssues(['Display rule execution failed; original text is shown.']);this.renderDialogueContent();}});
        return;
      }
    }
    const formatted = formatDialogueText(displayText, [], {
      prepared:true,
      stripMarkdown: shouldStripMarkdown,
      forceQuotes: shouldStripMarkdown,
      hasSpeaker: Boolean(paragraph.speaker && paragraph.speaker.trim()),
      stripUnknownTags: stripUnknown,
      surfaceTone: this.dialogueSurfaceTone(),
    });
    if (
      this.currentRenderedParagraphId === paragraph.id &&
      this.currentRenderedFormatted === formatted
    ) {
      return;
    }
    this.currentRenderedParagraphId = paragraph.id;
    this.currentRenderedFormatted = formatted;
    this.renderSceneHud();
    this.recordBacklogAndRead(paragraph.id, paragraph.speaker, cleanText, formatted, this.state.currentParagraphIndex);
    if (!this.isRewinding) {
      this.triggerParagraphEffects(paragraph);
      const locNorm = (this.turnLocation ?? "").trim().toLowerCase();
      if (this.state.currentParagraphIndex === 0 && !this.isSkipping && Boolean(locNorm) && locNorm !== this.lastChapterLocation) {
        this.lastChapterLocation = locNorm;
        const title = this.turnLocation || paragraph.speaker || "Scene";
        const excerpt = paragraph.text.replace(/["“”][^"“”]*["“”]/g, " ").replace(/[*_#`]/g, "").replace(/\s{2,}/g, " ").trim().slice(0, 80);
        const eyebrow = this.turnLocation && paragraph.speaker ? paragraph.speaker.toUpperCase() : `SCENE ${this.state.paragraphs.length > 0 ? "START" : ""}`;
        this.triggerChapterCard(title, excerpt, eyebrow);
      }
      if (this.readerPreferences?.atmosphericLighting !== false) {
        this.updateAtmosphericLighting(paragraph.text, paragraph.ambient ?? paragraph.cue?.ambient);
      }
    }

    this.applyVirtualCameraMotion(paragraph.text, Boolean(paragraph.speaker), paragraph.effect ?? paragraph.cue?.effect);
    if (this.textSpeed <= 0 || this.isSkipping || this.isRewinding) {
      this.clearTypewriter();
      this.dialogueText.innerHTML = formatted;
      applyTextEffects(this.dialogueText);
      this.isTyping = false;
      this.updateContinueButton();
      this.onTextRenderFinished();
    } else if (!this.chapterCard.hidden && this.chapterCard.dataset.vnActive === "true") {
      this.pendingAfterChapterCard = () => {
        if (!this.destroyed) this.startTypewriter(formatted);
      };
    } else {
      this.startTypewriter(formatted);
    }
  }

  private dialogueSurfaceTone(): "dark" | "light" {
    const preset = this.root.dataset.vnPreset;
    if (preset === "paper-novel" || preset === "sumi-scroll" || preset === "botanical-herbarium") {
      return "light";
    }
    return "dark";
  }

  private speakerResonance(speaker: string): "warmth" | "trust" | "tension" | "neutral" {
    const key = speaker.trim().toLowerCase();
    const affinity = this.bondSnapshots.get(key);
    if (affinity === undefined) return "neutral";
    if (affinity <= -20) return "tension";
    if (affinity >= 60) return "warmth";
    if (affinity >= 25) return "trust";
    return "neutral";
  }

  private applyVirtualCameraMotion(text: string, hasSpeaker: boolean, explicitEffect?: StageEffect | null): void {
    if (this.isSkipping) {
      delete this.activeImageEl.dataset.vnCameraMotion;
      delete this.scene.dataset.vnKenBurns;
      return;
    }
    const fit = this.scene.dataset.vnImageFit;
    const lower = text.toLowerCase();
    if (fit !== "contain") {
      if (/\b(wide|panoramic|skyline|horizon|hallway|courtyard|establishing)\b/.test(lower)) {
        this.scene.dataset.vnKenBurns = "establishing";
      } else if (hasSpeaker && text.length < 180) {
        this.scene.dataset.vnKenBurns = "close_up";
      } else if (hasSpeaker) {
        this.scene.dataset.vnKenBurns = "over_shoulder";
      } else {
        this.scene.dataset.vnKenBurns = "drift";
      }
    } else {
      delete this.scene.dataset.vnKenBurns;
    }
    if (explicitEffect || /\b(explodes?|shatters?|lunges?|strikes?|slashes?|screams?|crashes?)\b/.test(lower)) {
      this.activeImageEl.dataset.vnCameraMotion = "push-in";
    } else if (hasSpeaker) {
      this.activeImageEl.dataset.vnCameraMotion = "pan-focus";
    } else {
      this.activeImageEl.dataset.vnCameraMotion = "drift";
    }
  }

  private atmosphereFor(text: string, ambient?: AmbientEffect | null): string {
    const lower = text.toLocaleLowerCase();
    const unquotedLower = text.replace(/["“”][^"“”]*["“”]/g, " ").toLocaleLowerCase();
    let atmosphere = "";
    if (this.readerPreferences?.livingAtmosphereEnabled === true) {
      const atmo = this.state.worldAtmosphere?.length
        ? atmosphereForPosition({ worldAtmosphere: [...this.state.worldAtmosphere] }, this.state.currentParagraphIndex)
        : null;
      const living = resolveLivingAtmosphere({
        snapshot: atmo,
        explicitAmbient: ambient ?? null,
        location: this.dossiers.scenePostcardSummary().locationName,
      });
      if (living.lightingMood) atmosphere = living.lightingMood;
    }
    if (!atmosphere && this.readerPreferences?.sentimentLighting !== false) {
      if (/\b(blood|bleed|danger|threat|kill|strike|weapon|blade|sword|gun|attack|peril|scream|wound|fatal)\b/.test(unquotedLower)) {
        atmosphere = "danger_crimson";
      } else if (/\b(remember|memory|flashback|years ago|past|once upon|nostalgia|forgotten|reminisce|childhood)\b/.test(unquotedLower)) {
        atmosphere = "sepia_flashback";
      } else if (/\b(kiss|heart|love|blush|embrace|caress|whisper|tender|intimate|warmth|passion|breath against)\b/.test(unquotedLower)) {
        atmosphere = "romance_rose";
      } else if (computeRpgTensionLevel(this.rpgState) === "critical") {
        atmosphere = "danger_crimson";
      }
    }
    if (!atmosphere) {
      if (ambient === "rain" || ambient === "heavy_rain" || ambient === "snow" || ambient === "fog" || /\b(rain|storm|fog|mist|snow|blizzard|downpour)\b/.test(lower)) {
        atmosphere = "cold_mist";
      } else if (ambient === "embers" || ambient === "fireflies" || /\b(sunset|dusk|torch|fire|candle|fireplace|amber|golden)\b/.test(lower)) {
        atmosphere = "warm_amber";
      } else if (/\b(night|midnight|moon|moonlight|stars|nocturne|darkness)\b/.test(lower)) {
        atmosphere = "nocturne";
      } else if (/\b(neon|cyber|hologram|violet|glow|arcade|synth)\b/.test(lower)) {
        atmosphere = "neon_violet";
      }
    }
    return atmosphere;
  }

  private updateAtmosphericLighting(text: string, ambient?: AmbientEffect | null): void {
    if (this.readerPreferences?.atmosphericLighting === false || this.effectIntensity === "off") {
      delete this.scene.dataset.vnAtmosphere;
      return;
    }
    const atmosphere = this.atmosphereFor(text, ambient);
    if (atmosphere) {
      this.scene.dataset.vnAtmosphere = atmosphere;
      const shell = this.outerRoot.querySelector<HTMLElement>("[data-vn-shell]");
      const conf = SCENE_LIGHTS[atmosphere];
      if (conf) {
        if (typeof this.root.style?.setProperty === "function") {
          this.root.style.setProperty("--vn-atmosphere-glow", conf.glow);
          this.root.style.setProperty("--vn-atmosphere-tint", conf.tint);
        }
        if (shell && typeof shell.style?.setProperty === "function") {
          shell.style.setProperty("--vn-atmosphere-glow", conf.glow);
        }
      }
    } else {
      delete this.scene.dataset.vnAtmosphere;
      const shell = this.outerRoot.querySelector<HTMLElement>("[data-vn-shell]");
      if (typeof this.root.style?.removeProperty === "function") {
        this.root.style.removeProperty("--vn-atmosphere-glow");
        this.root.style.removeProperty("--vn-atmosphere-tint");
      } else if (typeof this.root.style?.setProperty === "function") {
        this.root.style.setProperty("--vn-atmosphere-glow", "");
        this.root.style.setProperty("--vn-atmosphere-tint", "");
      }
      if (shell) {
        if (typeof shell.style?.removeProperty === "function") {
          shell.style.removeProperty("--vn-atmosphere-glow");
        } else if (typeof shell.style?.setProperty === "function") {
          shell.style.setProperty("--vn-atmosphere-glow", "");
        }
      }
    }
  }

  private renderStatus(): void {
    type BadgeSpec = {
      kind: "loading" | "error" | "image" | "success" | "warning" | "reroll";
      label: string;
      icon?: "spinner" | "image" | "check" | "alert" | "reroll";
      interactive?: boolean;
      action?: () => void;
      /** Error-card extras. Presence forces a full rebuild instead of a text reconcile. */
      title?: string;
      detail?: string;
      actions?: Array<{ label: string; action: () => void; note?: string }>;
      dismissible?: boolean;
      dismissLabel?: string;
    };

    const badges: BadgeSpec[] = [];
    const phaseLabel = phaseLoadingLabel(this.state.phase);
    if (phaseLabel) {
      const elapsedMs = this.state.phase === "planning" && this.phaseStartedAt !== null ? Date.now() - this.phaseStartedAt : 0;
      const elapsed = elapsedMs >= 1000 ? ` (${formatPreparationElapsed(elapsedMs)})` : "";
      const stageDetail = this.state.phase === "planning" ? this.preparationPreview.getStageLabel() : undefined;
      const isPlanning = this.state.phase === "planning";
      badges.push({
        kind: "loading",
        label: `${stageDetail ? `${phaseLabel} · ${stageDetail}` : phaseLabel}${elapsed}`,
        icon: "spinner",
        ...(isPlanning ? { interactive: true, action: () => this.preparationPreview.openInspector() } : {}),
      });
    }

    if (this.state.assetProgress && this.state.assetProgress.total > 0) {
      badges.push({
        kind: "image",
        label: this.state.assetProgress.label??`Creating image ${this.state.assetProgress.current} of ${this.state.assetProgress.total}`,
        icon: this.state.assetProgress.busy===false?"image":"spinner",
        ...(this.callbacks.onReviewImages?{interactive:true,action:this.callbacks.onReviewImages}:{}),
      });
    } else if (this.state.pendingImage) {
      badges.push({ kind: "loading", label: "Loading the scene image\u2026", icon: "spinner" });
    }

    if (this.state.activity) {
      const actKind = this.state.activity.kind;
      const icon =
        actKind === "error"
          ? "alert"
          : actKind === "success"
            ? "check"
            : actKind === "warning"
              ? "alert"
              : actKind === "reroll" || actKind === "prompt"
                ? "reroll"
                : "spinner";
      const canDismiss = actKind === "success" || actKind === "warning" || actKind === "error";
      badges.push({
        kind: actKind === "prompt" ? "reroll" : actKind,
        label: canDismiss ? `${this.state.activity.label}  ×` : this.state.activity.label,
        icon,
        ...(canDismiss ? { interactive: true, action: () => this.setActivity(null) } : {}),
      });
    }

    if (this.state.noValidOutput) {
      badges.push({ kind: "warning", label: "This reply had no story text to show.", icon: "alert" });
    }

    const canReroll = Boolean(this.callbacks.onReroll || this.callbacks.onSwipe);
    const handleReroll = () => {
      this.dismissedErrors.clear();
      if (this.callbacks.onReroll) {
        void this.callbacks.onReroll();
      } else if (this.callbacks.onSwipe) {
        void this.callbacks.onSwipe();
      }
    };

    if (this.state.showRerollPrompt && canReroll) {
      badges.push({
        kind: "reroll",
        label: "Regenerate reply",
        icon: "reroll",
        interactive: true,
        action: handleReroll,
      });
    }

    const errorCard = (message: string, details: VnStageErrorDetails | null, fallbackSource?: VnStageErrorSource): BadgeSpec => {
      const spec: BadgeSpec = {
        kind: "error",
        title: errorTitle(details?.source ?? fallbackSource),
        label: message,
        icon: "alert",
        dismissible: true,
        dismissLabel: (details?.source ?? fallbackSource) === "image" ? "Dismiss image error" : "Dismiss error",
      };
      if (details?.detail && details.detail.trim() && details.detail.trim() !== message) {
        spec.detail = details.detail.trim();
      }
      if (Boolean(details?.retryable) && canReroll) {
        spec.actions = [{ label: "Try again", action: handleReroll, ...(details?.retryScope ? { note: details.retryScope } : {}) }];
      }
      if((details?.source??fallbackSource)==='image'&&this.callbacks.onReviewImages){
        spec.actions=[{label:'Review picture',action:()=>this.callbacks.onReviewImages?.()},...(spec.actions??[])];
      }
      return spec;
    };

    if (this.state.imageError) {
      badges.push(errorCard(this.state.imageError, null, "image"));
    }
    if (this.hostImageError) {
      // Reading is not blocked, so the body says what the reader can do
      // instead of restating the title.
      const details = this.hostImageError;
      const retryable = Boolean(details.retryable) && canReroll;
      const guidance = retryable && !details.retryScope
        ? "You can keep reading. Try again remakes only the unfinished image."
        : "You can keep reading.";
      const title = errorTitle(details.source);
      const body = restatesTitle(details.message, title) ? guidance : `${details.message} ${guidance}`;
      badges.push(errorCard(body, details));
    }
    if (this.state.error) {
      const details = this.errorDetails && this.errorDetails.message === this.state.error ? this.errorDetails : null;
      // While the error card is shown the reader may still go back over the
      // revealed text; say so when there is anything to reread.
      const hasRevealedText = this.state.paragraphs.length > 0 && selectVnStageView(this.state).paragraph !== null;
      const isSubmitFailure = this.state.phase === "awaiting-input";
      const body = isSubmitFailure
        ? `${this.state.error} Check your reply and send it again.`
        : hasRevealedText
          ? `${this.state.error} You can reread what has already been shown.`
          : this.state.error;
      badges.push(errorCard(body, details));
    }

    const errorSignature = (b: Pick<BadgeSpec, "label"> & { title?: string | undefined; detail?: string | undefined; actions?: BadgeSpec["actions"] | undefined }): string =>
      JSON.stringify([b.title ?? "", b.label, b.detail ?? "", (b.actions ?? []).map((a) => [a.label, a.note ?? ""])]);

    for (let i = badges.length - 1; i >= 0; i--) {
      if (badges[i]!.dismissible && this.dismissedErrors.has(errorSignature(badges[i]!))) badges.splice(i, 1);
    }

    // Reconcile status badges in-place if structure matches to prevent restarting spinner/dash animations
    const currentElements = Array.from(this.statusStack.children) as HTMLElement[];
    const canReconcile = currentElements.length === badges.length &&
      currentElements.every((el, i) => {
        const b = badges[i]!;
        if (b.kind === "error") return el.dataset.vnBadgeSignature === errorSignature(b);
        const hasInteractiveMatch = Boolean(b.interactive) === (el.tagName.toLowerCase() === "button");
        const hasKindMatch = el.dataset.vnBadgeKind === b.kind;
        const iconEl = el.querySelector("[data-vn-badge-icon]");
        const hasIconMatch = (iconEl?.getAttribute("data-vn-badge-icon") ?? undefined) === b.icon;
        return hasInteractiveMatch && hasKindMatch && hasIconMatch;
      });

    if (canReconcile) {
      currentElements.forEach((el, i) => {
        if (badges[i]!.kind === "error") return;
        const textSpan = el.querySelector("[data-vn-badge-text]") ?? el.querySelector("span:not([data-vn-badge-icon])") ?? el.lastChild;
        if (textSpan && textSpan.textContent !== badges[i]!.label) textSpan.textContent = badges[i]!.label;
      });
      return;
    }

    this.statusStack.replaceChildren(
      ...badges.map(({ kind, label, icon, interactive, action, title, detail, actions, dismissible, dismissLabel }) => {
        const badge = document.createElement(interactive ? "button" : "span");
        if (interactive) {
          (badge as HTMLButtonElement).type = "button";
          badge.setAttribute("data-vn-badge-interactive", "true");
          if (action) {
            badge.addEventListener("click", (e) => {
              e.stopPropagation();
              action();
            });
          }
        }
        badge.setAttribute("data-vn-badge", "");
        badge.dataset.vnBadgeKind = kind;
        if (icon) {
          badge.appendChild(createBadgeIconSvg(icon));
        }
        if (kind !== "error") {
          const textSpan = document.createElement("span");
          textSpan.setAttribute("data-vn-badge-text", "");
          textSpan.textContent = label;
          badge.appendChild(textSpan);
          return badge;
        }

        // Error card: title, message, optional technical details, optional actions.
        badge.setAttribute("role", "alert");
        badge.dataset.vnBadgeSignature = errorSignature({ label, title, detail, actions });
        const body = document.createElement("span");
        body.setAttribute("data-vn-badge-body", "");
        if (title) {
          const titleEl = document.createElement("strong");
          titleEl.setAttribute("data-vn-badge-title", "");
          titleEl.textContent = title;
          body.appendChild(titleEl);
        }
        const textSpan = document.createElement("span");
        textSpan.setAttribute("data-vn-badge-text", "");
        textSpan.textContent = label;
        body.appendChild(textSpan);
        if (detail) {
          const details = document.createElement("details");
          details.setAttribute("data-vn-badge-details", "");
          const summary = document.createElement("summary");
          summary.textContent = "Technical details";
          const pre = document.createElement("pre");
          pre.textContent = detail;
          details.append(summary, pre);
          details.addEventListener("click", (e) => e.stopPropagation());
          body.appendChild(details);
        }
        if (actions && actions.length > 0) {
          const row = document.createElement("span");
          row.setAttribute("data-vn-badge-actions", "");
          for (const item of actions) {
            const button = document.createElement("button");
            button.type = "button";
            button.setAttribute("data-vn-badge-action", "");
            button.textContent = item.label;
            button.addEventListener("click", (e) => {
              e.stopPropagation();
              item.action();
            });
            row.appendChild(button);
            if (item.note) {
              const note = document.createElement("span");
              note.setAttribute("data-vn-badge-note", "");
              note.textContent = item.note;
              row.appendChild(note);
            }
          }
          body.appendChild(row);
        }
        badge.appendChild(body);
        if (dismissible) {
          const close = document.createElement("button");
          close.type = "button";
          close.setAttribute("data-vn-dismiss-error", "");
          close.setAttribute("aria-label", dismissLabel ?? "Dismiss error");
          close.title = dismissLabel ?? "Dismiss error";
          close.textContent = "×";
          close.addEventListener("click", event => {
            event.stopPropagation();
            if (this.dismissedErrors.size >= 32) this.dismissedErrors.clear();
            this.dismissedErrors.add(errorSignature({ label, title, detail, actions }));
            this.renderStatus();
            this.focus();
          });
          badge.append(close);
        }
        return badge;
      }),
    );
  }

  private renderGameChoices(show: boolean, isBusy: boolean): void {
    this.gameMoves.hidden=!show;
    this.gameMovesSummary.textContent = this.gameBusyTimedOut
      ? `Moves paused (${this.gameChoices.length})`
      : `Available moves (${this.gameChoices.length})`;
    if (!show) {
      if (this.gameChoiceList.childElementCount > 0) this.gameChoiceList.replaceChildren();
      return;
    }
    const groups = new Map<string, VnGameChoice[]>();
    for (const choice of this.gameChoices) {
      const key = choice.group ?? "";
      groups.set(key, [...(groups.get(key) ?? []), choice]);
    }
    const items: HTMLElement[] = [];
    if (this.gameBusyTimedOut) {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.dataset.vnGameCancel = "";
      cancel.textContent = "Stuck? Refresh moves";
      cancel.addEventListener("click", (event) => {
        event.stopPropagation();
        this.callbacks.onGameCancel?.();
      });
      items.push(cancel);
    }
    for (const [group, choices] of groups) {
      const section = document.createElement("div");
      section.setAttribute("data-vn-game-group", "");
      if (group && groups.size > 1) {
        const heading = document.createElement("span");
        heading.setAttribute("data-vn-game-group-label", "");
        heading.textContent = group;
        section.append(heading);
      }
      for (const choice of choices) {
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("data-vn-game-choice", "");
        button.dataset.vnGameChoiceId = choice.id;
        button.dataset.vnGameChoiceKey = gameMoveKey(choice);
        button.disabled = isBusy;
        if (choice.detail) button.title = choice.detail;
        const label = document.createElement("span");
        label.textContent = choice.label;
        if(choice.provider){const provider=document.createElement('small');provider.dataset.vnGameProvider='';provider.textContent=choice.provider;label.append(provider);}
        button.append(label);
        if (choice.odds !== null) {
          const odds = document.createElement("span");
          odds.setAttribute("data-vn-game-odds", choice.odds >= 0.7 ? "good" : choice.odds >= 0.4 ? "fair" : "poor");
          odds.textContent = `${Math.round(choice.odds * 100)}%`;
          button.append(odds);
        }
        const row=document.createElement('div');row.dataset.vnGameMoveRow='';row.append(button);
        let detailPanel: HTMLDivElement | null = null;
        if (choice.detail) {
          const info = document.createElement("button");
          info.type = "button";
          info.dataset.vnGameDetailToggle = "";
          info.setAttribute("aria-expanded", "false");
          info.setAttribute("aria-label", `Inspect ${choice.label} details`);
          info.title = "Move details";
          info.textContent = "ⓘ";
          detailPanel = document.createElement("div");
          detailPanel.dataset.vnGameDetail = "";
          detailPanel.hidden = true;
          detailPanel.textContent = choice.detail;
          info.addEventListener("click", (event) => {
            event.stopPropagation();
            if (!detailPanel) return;
            const nextHidden = !detailPanel.hidden;
            detailPanel.hidden = nextHidden;
            info.setAttribute("aria-expanded", String(!nextHidden));
          });
          row.append(info);
        }
        if(this.actionDraftsEnabled){
          const edit=document.createElement('button');edit.type='button';edit.dataset.vnEditGameMove='';edit.disabled=isBusy;
          edit.setAttribute('aria-label',`Edit ${choice.label} as message`);edit.title='Edit as message';edit.textContent='✎';
          edit.addEventListener('click',event=>{event.stopPropagation();if(!this.actionDraftsEnabled||this.gameBusy||!selectVnStageView(this.state).acceptsInput||!this.gameChoices.some(item=>gameMoveKey(item)===gameMoveKey(choice)))return;
            this.moveDraftSelection={key:gameMoveKey(choice),epoch:this.moveDraftEpoch};this.panelMount.dataset.vnMoveDraftOpen='true';this.moveDraftEditor.open(choice.label);
          });row.append(edit);
        }
        section.append(row);
        if (detailPanel) section.append(detailPanel);
      }
      items.push(section);
    }
    this.gameChoiceList.replaceChildren(...items);
  }

  private renderInteraction(
    showChoices: boolean,
    showStandardInput: boolean,
    isBusy: boolean,
  ): void {
    const savingChoice = this.state.mode === "cyoa" && this.state.phase === "submitting" && this.pendingChoiceId !== null;
    showChoices = showChoices || savingChoice;
    if(!selectVnStageView(this.state).acceptsInput)this.closeMoveDraft();
    const showGame = ((showChoices || showStandardInput) && this.gameChoices.length > 0) || this.gameBusyTimedOut;
    this.interaction.hidden = !showChoices && !showStandardInput;
    this.choiceList.hidden = !showChoices;
    this.gameChoiceList.hidden = !showGame;
    this.renderGameChoices(showGame, isBusy || this.gameBusy);
    this.inputForm.hidden = !showStandardInput;
    const hasCoarsePointer = typeof window !== "undefined" && Boolean(window.matchMedia?.("(pointer: coarse)").matches);
    const sendHint = hasCoarsePointer ? "" : " Ctrl+Enter sends it.";
    const hint = savingChoice ? "Saving your choice…" : showChoices && showStandardInput
      ? "Choose an available reply or write your own." : showChoices
      ? showGame ? "Pick a move or choose a reply." : "Choose a reply."
      : showStandardInput
        ? showGame ? `Pick a move, or write your own reply.${sendHint}` : `Write your reply.${sendHint}`
        : "";
    if (this.interactionHint.textContent !== hint) this.interactionHint.textContent = hint;

    if (showChoices) {
      this.choiceList.replaceChildren(
        ...availableChoices(this.state).map((choice) => {
          const item = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button";
          button.setAttribute("data-vn-choice", "");
          button.dataset.vnChoiceId = choice.id;
          button.textContent = choice.label;
          if (choice.disabled && !choice.lockedReason) {
            const reason = document.createElement("span");
            reason.dataset.vnChoiceLock = "";
            reason.textContent = "Requirements are unmet";
            button.append(reason);
          }
          button.disabled = Boolean(choice.disabled) || isBusy;
          if (choice.disabled) button.setAttribute("aria-disabled", "true");
          item.append(button);
          this.rpgHud.decorateChoiceButton(button, choice);
          return item;
        }),
      );
    } else if (this.choiceList.childElementCount > 0) {
      this.choiceList.replaceChildren();
    }

    this.input.placeholder = this.state.inputPlaceholder;
    if (this.input.value !== this.state.draft) this.input.value = this.state.draft;
    this.input.disabled = isBusy;
    this.syncSteeringChips(isBusy);
    this.renderSceneSuggestions();
    this.submitButton.disabled = isBusy || this.state.draft.trim().length === 0;
  }

  private renderSceneSuggestions(): void {
    const view = selectVnStageView(this.state);
    const suggestions = view.showStandardInput && !view.isBusy && !this.isTyping && !this.displayPending && !this.state.isUserTurn
      ? this.dossiers.sceneSuggestions() : [];
    const current = Array.from(this.steeringBar.querySelectorAll<HTMLButtonElement>("[data-vn-scene-suggestion]"));
    if (current.length === suggestions.length && current.every((button, i) => button.title === suggestions[i]?.text)) return;
    for (const button of current) button.remove();
    for (const suggestion of suggestions) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.vnSteeringChip = "scene";
      button.dataset.vnSceneSuggestion = "";
      button.title = suggestion.text;
      button.textContent = suggestion.label;
      button.onclick = event => {
        event.stopPropagation();
        if (!button.isConnected || !this.dossiers.sceneSuggestions().some(item => item.text === suggestion.text)) return;
        const merged = mergeInteractionDraft(this.state.draft, suggestion.text, "insert");
        if (merged !== null && this.storeReplyDraft(merged)) this.input.focus();
      };
      this.steeringBar.append(button);
    }
  }

  private syncSteeringChips(isBusy = selectVnStageView(this.state).isBusy): void {
    for (const { chip, button } of this.steeringButtons) {
      button.disabled = isBusy;
      button.setAttribute("aria-pressed", String(this.activeSteeringIds.has(chip.id) || hasSteeringNote(this.state.draft, chip.note)));
    }
  }
}
