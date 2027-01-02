import {SceneScrubber} from '../stage/scene-scrubber.js';
import {buildChapterRecap} from '../../shared/chapter-recap.js';
import {sceneHistoryFor,turnHistoryKey} from '../../shared/scene-history.js';
import {progressForCursor} from '../speech/read-along.js';
import {musicTrackForPosition,locationForPosition,atmosphereForPosition,resolveLivingAtmosphere} from '../../shared/scene-atmosphere.js';
import {resumeCardModel} from '../stage/resume-card.js';
import {DnaRequestSchema,DNA_FIELD_LABELS,type DnaRequest,type DnaField} from '../../shared/character-dna-workflow.js';
import { StoryDnaRequestSchema, type StoryDnaRequester, type StoryAutofillResult } from '../../shared/story-dna.js';
import {inspectorState,pictureStateSummary} from '../image-review/inspector-model.js';
import {scopedPictureOperations,type LocalPictureOperations} from '../image-review/local-operations.js';
import type {ImageRetryQueueView} from '../../shared/image-retries.js';
import {selectHeldBackground} from '../../shared/background-hold.js';
import { bindFrontendUuidProvider, createUiId, unbindFrontendUuidProvider, type FrontendUuidContext } from '../request-id.js';
import { parseReaderPresentation, selectPresentationSnapshot } from '../../shared/presentation-selectors.js';
import {NarrativePreviewSchema} from '../../shared/preparation-preview.js';
import {referenceHistoryFor} from '../../shared/reference-history.js';
import { samePresentationTurn } from "../../shared/presentation-entities.js";
import type { SpindleFrontendContext } from "lumiverse-spindle-types";
import { restoreReadingPosition, LoadedReadingCursor } from "./reading-position.js";
import { ResumeRecoveryController } from "./resume-recovery.js";
import type { ReadingPosition } from "../../shared/reading-position.js";
import type { VisualNovelConfig, VisualNovelEffectIntensity, VisualNovelTextEffectMode } from "../../config.js";
import { REFERENCE_IMAGE_MAX_BYTES, REFERENCE_IMAGE_MIMES } from "../../protocol.js";
import type { AssetView, BackendResponse, ConnectionCatalogOption, DirectorStickyNoteView, FrontendRequest, TurnView } from "../../protocol.js";
import { AudioEngine, VnStage, isAmbientEffect, isStageEffect } from "../stage/index.js";
import { resolveProceduralFoley } from "../stage/ambient-synth.js";
import { QuickTunerDrawer } from "../stage/quick-tuner.js";
import { QuickDirectorPopover } from "../stage/quick-director.js";
import { FullscreenLightbox } from "../stage/fullscreen-lightbox.js";
import type { ReaderPreferences } from "../../shared/reader-preferences.js";
import type { AmbientEffect, StageEffect } from "../store/index.js";
import { VisualNovelSettingsPanel } from "../settings/panel.js";
import { ImageStudio } from "../image-review/studio.js";
import { ExternalImageReview } from "../image-review/external-review.js";
import { ImageLibrary } from '../image-library/library.js';
import { CharacterFolio } from '../stage/character-folio.js';
import type { VnChoice, VnTurnInput } from "../store/index.js";
import { createVnHeaderLauncher } from "./manual-launcher.js";
import { captureSimTrackerCards } from "./panel-capture.js";
import { GameBridge } from "./game-bridge.js";
import { connectImageBridge } from "./image-bridge.js";
import { PanelDock } from "../stage/panel-dock.js";
import { sceneImageCandidatesFor, sceneImageUrlFor } from "../stage/image-loader.js";
import { getRegisterComponentOverride, stagingContext, supportsVisualNovelOverlay, type ComponentOverrideHandle } from "./staging-context.js";
import { presentAmbient, presentEffect } from "./effect-presentation.js";
import {
  describeImageFailure,
  describeOperationError,
  describePlanningFailure,
  type HostStageError,
} from "./turn-status.js";
import { SpeechController, type SpeechCursor } from "../speech/controller.js";
import { createSpeechTransport } from "../speech/transport.js";
import { SpeechDock } from "../speech/ui.js";
import { SpeechSettingsSection } from "../speech/settings-ui.js";
import { formatReplyUsage } from "../../shared/reply-usage.js";
import { createDisplayRuleGuard } from "../stage/display-rule-probe.js";

const CLEANUP_KEY = Symbol.for("lumiglyphics.frontend-cleanup");

/** Chunked bytes -> base64 that avoids call-stack limits on large audio files. */
function base64FromBytes(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

/**
 * Answer a backend `vn_reference_fetch`: fetch the card asset from the
 * logged-in origin and relay it as a base64 data URL (the backend cannot
 * read image bytes itself). Always replies exactly once, with `dataUrl` or
 * `error`; no UI is involved and the base64 body is never logged.
 */
const REFERENCE_RELAY_SOFT_BYTES = 2_500_000;

async function downscaleReferenceBlobIfNeeded(blob: Blob): Promise<Blob> {
  if (blob.size <= REFERENCE_RELAY_SOFT_BYTES) return blob;
  if (typeof createImageBitmap !== "function") return blob;
  try {
    const bitmap = await createImageBitmap(blob);
    try {
      const maxEdge = 1280;
      const scale = Math.min(1, maxEdge / Math.max(1, bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      if (typeof OffscreenCanvas === "function") {
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, width, height);
          for (const [mime, quality] of [["image/webp", 0.86], ["image/jpeg", 0.85]] as const) {
            const encoded = await canvas.convertToBlob({ type: mime, quality }).catch(() => null);
            if (encoded && encoded.size > 0 && encoded.size < blob.size) return encoded;
          }
        }
      } else if (typeof document !== "undefined") {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, width, height);
          for (const [mime, quality] of [["image/webp", 0.86], ["image/jpeg", 0.85]] as const) {
            const encoded = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));
            if (encoded && encoded.size > 0 && encoded.size < blob.size) return encoded;
          }
        }
      }
    } finally {
      bitmap.close?.();
    }
  } catch {
    // Headless or unsupported image format: keep original blob.
  }
  return blob;
}

export async function relayReferenceFetch(
  message: { requestId: string; imageId: string },
  fetchImpl: (input: string, init?: RequestInit) => Promise<Response>,
  send: (reply: Extract<FrontendRequest, { type: "vn_reference_image" }>) => void
): Promise<void> {
  try {
    const response = await fetchImpl(`/api/v1/images/${encodeURIComponent(message.imageId)}`, { credentials: "same-origin" });
    if (!response.ok) throw new Error(`Image fetch failed (${response.status}).`);
    const rawBlob = await response.blob();
    if (rawBlob.size > REFERENCE_IMAGE_MAX_BYTES) throw new Error("Reference image exceeds the 8 MiB relay limit.");
    const rawMime = rawBlob.type.toLowerCase();
    if (!REFERENCE_IMAGE_MIMES.has(rawMime)) throw new Error("Reference asset is not a supported image.");
    const blob = await downscaleReferenceBlobIfNeeded(rawBlob);
    const mimeType = (blob.type || rawMime).toLowerCase();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    send({ type: "vn_reference_image", requestId: message.requestId, dataUrl: `data:${mimeType};base64,${base64FromBytes(bytes)}` });
  } catch (error) {
    send({ type: "vn_reference_image", requestId: message.requestId, error: error instanceof Error ? error.message : String(error) });
  }
}

function messageType(value: unknown): string {
  return value !== null && typeof value === "object" && typeof (value as { type?: unknown }).type === "string"
    ? (value as { type: string }).type
    : "";
}

/**
 * Choose the image currently visible for a paragraph cursor.
 *
 * Pure and deterministic: among ready assets with `paragraphIndex <= cursor`,
 * pick the highest paragraph; when several share that paragraph, the FIRST one
 * in the turn's asset order wins (a stable tie) rather than the last. Previously
 * the `>=` comparison let the last asset at a shared paragraph win, so an asset
 * arriving later (or two distinct same-paragraph cues) could flip the background
 * with the cursor frozen.
 */
export function selectCurrentImage(turn: TurnView, paragraphIndex: number): AssetView | null {
  let match: AssetView | null = null;
  for (const asset of turn.assets) {
    if (asset.status !== "generated" && asset.status !== "browser_ready" && !asset.previousImage) continue;
    if (!sceneImageUrlFor(asset) || asset.paragraphIndex > paragraphIndex) continue;
    if (!match || asset.paragraphIndex > match.paragraphIndex) match = asset;
  }
  return match?selectHeldBackground(turn,paragraphIndex,match):null;
}

export function currentAssetError(turn: TurnView, paragraphIndex: number): string | null {
  const visible = turn.assets.filter((asset) => asset.paragraphIndex <= paragraphIndex)
    .sort((a, b) => b.paragraphIndex - a.paragraphIndex);
  const at = visible[0]?.paragraphIndex;
  const current = visible.find(asset=>asset.paragraphIndex===at&&asset.status==='failed')??visible[0];
  return current?.status === "failed" ? current.error || "Image generation failed. Retry this turn." : null;
}

/**
 * Structured form of `currentAssetError`: a friendly message, the raw backend
 * text as detail, and a truthful statement of what "Try again" does (finished
 * images are kept; the whole turn is retried, never a single image).
 */
export function currentAssetFailure(turn: TurnView, paragraphIndex: number): HostStageError | null {
  const visible = turn.assets.filter((asset) => asset.paragraphIndex <= paragraphIndex)
    .sort((a, b) => b.paragraphIndex - a.paragraphIndex);
  const at = visible[0]?.paragraphIndex;
  const current = visible.find(asset=>asset.paragraphIndex===at&&asset.status==='failed')??visible[0];
  return current?.status === "failed" ? { ...describeImageFailure(turn, current.error), ...(current.failureId ? {failureId: current.failureId} : {}) } : null;
}

/**
 * Whether two turn deliveries refer to the same logical turn. Used to guard
 * against a re-broadcast of the same turn (a GENERATION_ENDED followed by a
 * MESSAGE_EDITED/SWIPE_EDITED/MESSAGE_SWIPED reconcile, or a `vn_retry_turn`)
 * resetting the paragraph cursor back to paragraph 0.
 */
export function sameTurnIdentity(
  left: Pick<TurnView, "chatId" | "messageId" | "sourceFingerprint">,
  right: Pick<TurnView, "chatId" | "messageId" | "sourceFingerprint">,
): boolean {
  return left.chatId === right.chatId
    && left.messageId === right.messageId
    && left.sourceFingerprint === right.sourceFingerprint;
}

/**
 * How a received turn should be applied to the stage. Pure so the same-turn
 * guard and load-turn decisions are testable without a DOM.
 *
 * A re-broadcast of the SAME logical turn is applied as "sync at the current
 * cursor" (never reset to paragraph 0); a genuinely different turn is a
 * "load-turn" that resets the narrative cursor while preserving the previous
 * scene's image until the new turn's scene image is generated and ready.
 */
export type TurnApplicationDecision =
  | { kind: "none" }
  | { kind: "planning" }
  | { kind: "error"; error: string }
  | { kind: "same-turn"; paragraphIndex: number }
  | { kind: "revised-turn"; paragraphIndex: number }
  | { kind: "load-turn" };

/**
 * Whether the stage should preserve the currently displayed image across turns.
 * Preserving the image is only safe when advancing to a new turn within the SAME chat
 * and for the same speaker/card, so that the stage does not flash a blank screen while
 * the new turn's scene image generates.
 *
 * It must NEVER preserve the image when switching to a new chat, opening a new card,
 * or on the initial turn delivery.
 */
export function shouldPreserveImage(previous: TurnView | null, next: TurnView): boolean {
  if (!previous) return false;
  if (previous.chatId !== next.chatId) return false;
  const prevSpeaker = (previous.speaker || "").trim().toLowerCase();
  const nextSpeaker = (next.speaker || "").trim().toLowerCase();
  if (prevSpeaker && nextSpeaker && prevSpeaker !== nextSpeaker) return false;
  return true;
}

/**
 * Literal nameplate for one paragraph. The planner attributes a per-paragraph
 * speaker (`paragraphSpeakers`, parallel to `paragraphs`):
 * - a name -> that character/persona name is displayed;
 * - "" -> intentional narrator, the plate is hidden;
 * - null / absent -> unknown, fall back to the turn speaker (card name),
 *   which is exactly the pre-attribution behavior.
 */
export function effectiveSpeakerAttribution(view: TurnView, index: number): string | null | undefined {
  const snapshot = view.presentation ? selectPresentationSnapshot(view.presentation, index) : undefined;
  const key = { chatId: view.chatId, assistantMessageId: view.messageId, swipeId: view.swipeId, sourceFingerprint: view.sourceFingerprint, revision: view.revision };
  if (snapshot && snapshot.at.paragraphIndex === index && samePresentationTurn(snapshot.at.key, key) && snapshot.speakerEntityId) {
    const speaker = snapshot.entities.find((e) => e.id === snapshot.speakerEntityId && e.kind === "npc");
    if (speaker) return speaker.name;
  }
  return view.paragraphSpeakers?.[index];
}

export function nameplateForParagraph(view: TurnView, index: number): string {
  const attributed = effectiveSpeakerAttribution(view, index);
  return attributed === undefined || attributed === null ? view.speaker : attributed;
}

/**
 * Speech cursor for one paragraph of a ready turn. Preserves the raw tri-state
 * paragraph attribution ("" narrator / name / null-undefined unknown) so voice
 * resolution can mirror the nameplate exactly. Returns null for missing
 * paragraphs so planning/error states never produce a speakable cursor.
 */
export function speechCursorFor(
  view: TurnView,
  index: number,
  aliases?: readonly string[],
  poseExpressionId?: string | null,
): SpeechCursor | null {
  const text = view.paragraphs[index];
  if (typeof text !== "string") return null;
  const matchingDirections = view.speechDirections?.filter(cue => cue.paragraphIndex === index);
  const resolvedPose = poseExpressionId
    ?? (view.assets?.find((asset) => asset.paragraphIndex === index)?.stageAsset as { expression?: string } | undefined)?.expression
    ?? null;
  return {
    chatId: view.chatId,
    messageId: view.messageId,
    sourceFingerprint: view.sourceFingerprint,
    swipeId:view.swipeId,revision:view.revision,
    paragraphIndex: index,
    text,
    speechDirection: matchingDirections?.[0],
    ...(matchingDirections?.length ? { speechDirections: matchingDirections } : {}),
    paragraphSpeaker: effectiveSpeakerAttribution(view, index),
    turnSpeaker: view.speaker,
    ...(aliases ? { aliases } : {}),
    ...(resolvedPose ? { poseExpressionId: resolvedPose } : {}),
  };
}

/**
 * The validated one-shot stage effect for a paragraph, as a spreadable object,
 * after the user's effect-presentation preference ("full" keeps every effect).
 */
export function effectForParagraph(
  view: TurnView,
  index: number,
  intensity: VisualNovelEffectIntensity = "full",
): { effect?: StageEffect } {
  const effect = view.effects?.[index];
  if (!isStageEffect(effect)) return {};
  const presented = presentEffect(effect, paragraphEffectIntensity(view,index,intensity));
  return presented ? { effect: presented } : {};
}

function paragraphEffectIntensity(view:TurnView,index:number,global:VisualNovelEffectIntensity):VisualNovelEffectIntensity {
 const cap=view.effectLimits?.length===view.paragraphs.length?view.effectLimits[index]:null;
 return global==='off'||cap==='off'?'off':global==='gentle'||cap==='gentle'?'gentle':'full';
}

export function musicAttenuationForParagraph(view:TurnView|null,index:number):number {
 if(!view||view.musicLimits?.length!==view.paragraphs.length)return 1;
 return view.musicLimits[index]==='mute'?0:view.musicLimits[index]==='quiet'?.35:1;
}

/** The validated ambient effect for a paragraph, as a spreadable object. */
export function ambientForParagraph(
  view: TurnView,
  index: number,
  intensity: VisualNovelEffectIntensity = "full",
): { ambient?: AmbientEffect | null } {
  const ambient = view.ambients?.[index];
  if (ambient === null) return { ambient: null };
  return isAmbientEffect(ambient) ? { ambient: presentAmbient(ambient, paragraphEffectIntensity(view,index,intensity)) } : {};
}

/** The turn-level opening ambient (paragraph 0's ambient, when valid). */
export function firstAmbient(view: TurnView, intensity: VisualNovelEffectIntensity = "full"): AmbientEffect | null {
  const ambient = view.ambients?.[0];
  return isAmbientEffect(ambient) ? presentAmbient(ambient, paragraphEffectIntensity(view,0,intensity)) : null;
}

/** Build the stage input without turning absent ambient data into a clear. */
export function stageTurnInput(
  next: TurnView,
  mode: VnTurnInput["mode"],
  preserveImage: boolean,
  intensity: VisualNovelEffectIntensity = "full",
): VnTurnInput {
  const key={chatId:next.chatId,assistantMessageId:next.messageId,swipeId:next.swipeId,sourceFingerprint:next.sourceFingerprint,revision:next.revision};
  const presentation=parseReaderPresentation(next.presentation,key,next.paragraphs.length);
  const referenceHistory=referenceHistoryFor(next.referenceHistory,key);
  return {
    ...(next.replyCost ? {replyCost: formatReplyUsage(next.replyCost.usage, next.replyCost.imagesGenerated)} : {}),
    mode,
    paragraphs: next.paragraphs.map((text, index) => ({
      id: `${next.sourceFingerprint}:${index}`,
      text,
      speaker: nameplateForParagraph(next, index),
      ...(next.effectLimits?.length===next.paragraphs.length&&(next.effectLimits[index]==='gentle'||next.effectLimits[index]==='off')?{effectLimit:next.effectLimits[index]!}:{}),
      ...effectForParagraph(next, index, intensity),
      ...ambientForParagraph(next, index, intensity)
    })),
    choices: next.choices.map((choice) => ({ id: choice.id, label: choice.label, value: choice.value, ...(choice.source ? { source: choice.source } : {}), ...(choice.disabled ? { disabled: true } : {}), ...(choice.lockedReason ? { lockedReason: choice.lockedReason } : {}), ...(choice.check ? { check: choice.check } : {}), ...(choice.setsFlags ? { setsFlags: choice.setsFlags } : {}) })),
    ...(next.rpgState ? { rpgState: next.rpgState } : {}),
    preserveImage,
    ...(presentation ? {presentation} : {}),
    ...(referenceHistory?{referenceHistory}:{}),
    ...(next.worldAtmosphere ? { worldAtmosphere: next.worldAtmosphere } : {}),
    ...(next.documentAssets ? { documentAssets: next.documentAssets } : {}),
    ...(next.ambients !== undefined ? { ambient: firstAmbient(next, intensity) } : {}),
    ...(next.location ? { location: next.location } : {})
  };
}

export function decideTurnApplication(
  previous: TurnView | null,
  next: TurnView,
  cursor: number,
  active: boolean,
  hasLoadedTurn: boolean,
): TurnApplicationDecision {
  if (!active) return { kind: "none" };
  if (next.status === "planning") return { kind: "planning" };
  if (next.status === "failed") return { kind: "error", error: next.error ?? "Visual planning failed." };
  // Only treat a re-broadcast as the same turn when the stage is actually showing
  // it. A vn_state that arrives while inactive records the turn but never loads
  // the paragraphs, so the first active delivery still needs a real load-turn.
  if (previous && hasLoadedTurn && sameTurnIdentity(previous, next) && previous.swipeId === next.swipeId) {
    if (next.revision < previous.revision) return { kind: "none" };
    if (next.revision !== previous.revision) return { kind: "revised-turn", paragraphIndex: Math.max(0, Math.min(cursor, next.paragraphs.length - 1)) };
    return { kind: "same-turn", paragraphIndex: cursor };
  }
  return { kind: "load-turn" };
}

function replaceAsset(turn: TurnView, asset: AssetView): TurnView {
  const match = (entry: AssetView) => entry.jobId === asset.jobId || (Boolean(asset.cueId) && entry.cueId === asset.cueId);
  const assets = turn.assets.some(match)
    ? turn.assets.map((entry) => match(entry) ? asset : entry)
    : [...turn.assets, asset];
  return { ...turn, assets };
}

export function computeAssetProgress(turn: TurnView | null, queue?:ImageRetryQueueView | null,local?:LocalPictureOperations|null): { current: number; total: number; label?:string; busy?:boolean } | null {
  if (!turn || !turn.assets || turn.assets.length === 0) return null;
  // Cache-served extra swaps never generate; they must not inflate "n of m".
  const budgeted = turn.assets.filter((a) => a.source !== "cache");
  if (budgeted.length === 0) return null;
  const total = budgeted.length;
  const done = budgeted.filter(
    (a) =>
      a.status === "generated" ||
      a.status === "browser_ready" ||
      a.status === "failed" ||
      a.status === "cancelled",
  ).length;
  const scoped=queue&&queue.chatId===turn.chatId&&queue.messageId===turn.messageId&&queue.sourceFingerprint===turn.sourceFingerprint&&queue.swipeId===turn.swipeId&&queue.revision===turn.revision?queue:null;
  const operations=scopedPictureOperations(turn,local);
  const states=budgeted.map(asset=>{const operation=operations.get(asset.jobId)?.kind;return inspectorState({asset,requestState:turn.imageRequests?.filter(record=>record.jobId===asset.jobId).at(-1)?.state,preparing:operation==='prepare',operation:operation==='rewrite'||operation==='template'?operation:undefined,retryQueued:Boolean(scoped?.jobIds.includes(asset.jobId)),retryRunning:scoped?.activeJobId===asset.jobId});});
  const pending=states.some(state=>['held','preparing','rewriting','rebuilding','generating','waiting','retry-queued','retry-running'].includes(state.kind));
  if(pending){
    return {current:Math.min(total,done+1),total,label:pictureStateSummary(states),busy:states.some(state=>['preparing','rewriting','rebuilding','generating','retry-running'].includes(state.kind))};
  }
  return null;
}

/** Actionable reviews only: local preparation/rewrite is work, not approval. */
export function computeReviewAttention(turn:TurnView|null,local?:LocalPictureOperations|null):number {
  if(!turn)return 0;
  const operations=scopedPictureOperations(turn,local);
  return turn.assets.filter(asset=>{
    const operation=operations.get(asset.jobId)?.kind;
    return inspectorState({asset,requestState:turn.imageRequests?.filter(record=>record.jobId===asset.jobId).at(-1)?.state,preparing:operation==='prepare',operation:operation==='rewrite'||operation==='template'?operation:undefined}).kind==='held';
  }).length;
}

/**
 * The subset of VnStage the controller pushes saved-config presentation onto.
 * Keeping this narrow lets tests exercise the live stage calls without a DOM.
 */
export type VisualStageThemeTarget = Pick<
  VnStage,
  "setThemePreset" | "setSceneImageFit" | "setUserCss" | "setDisplayRegexRules"
> & {
  setTextSpeed?: (speed: number) => void;
  setAutoPlayDelay?: (delay: number) => void;
  setSkipMode?: (mode: "read" | "all") => void;
  /** Dialogue text size multiplier (stage sets `--vn-text-scale`). */
  setTextScale?: (scale: number) => void;
  setCastMode?: (enabled:boolean) => void;
  setFallbackScenery?: (mode: VisualNovelConfig["fallbackScenery"]) => void;
  setRpgMode?: (mode: VisualNovelConfig["rpgMode"]) => void;
  setChoiceMode?: (mode: VisualNovelConfig["mode"], generateChoices: boolean) => void;
  setCastAbsenceDisplay?: (value:"hide"|"dim") => void;
  setTooltipPreferences?: (prefs: VisualNovelConfig["tooltips"]) => void;
  setReaderPreferences?: (preferences: VisualNovelConfig["readerPreferences"]) => void;
  /** Lets the stage also gate its own heuristic effects (text-triggered shake). */
  setEffectIntensity?: (level: VisualNovelEffectIntensity) => void;
  /** Inline dialogue text effects mode (stage sets `data-vn-text-effects`). */
  setTextEffects?: (mode: VisualNovelTextEffectMode) => void;
  setFilmGrain?: (enabled: boolean) => void;
  setDisabledSceneEffects?: (disabled: string[]) => void;
  setShowPanelsMenu?: (enabled: boolean) => void;
  setStageVisualPropsMode?: (mode: import("../../shared/panels.js").StageVisualPropsMode) => void;
  setCharacterThoughtsMode?: (mode: import("../../config.js").CharacterThoughtsMode) => void;
  setAtlasMiniMapEnabled?: (enabled: boolean) => void;
  setMeanwhileCutawaysEnabled?: (enabled: boolean) => void;
  setWorldWeatherLightingSynergyEnabled?: (enabled: boolean) => void;
  setStageInventoryPillEnabled?: (enabled: boolean) => void;
  setPresetMechanics?: (mechanics?: {
    thoughtPeeks?: ReadonlyArray<import("../../shared/contracts.js").ThoughtPeek> | undefined;
    sageInsights?: ReadonlyArray<import("../../shared/contracts.js").SageInsight> | undefined;
    fateOutcomes?: ReadonlyArray<import("../../shared/contracts.js").FateOutcome> | undefined;
    meanwhileCutaways?: ReadonlyArray<import("../../shared/contracts.js").MeanwhileCutaway> | undefined;
    atmosphereHint?: import("../../shared/contracts.js").PresetAtmosphereHint | undefined;
    inventorySnapshot?: import("../../shared/contracts.js").PresetInventorySnapshot | undefined;
  }) => void;
};

/**
 * Push a config's presentation settings onto the stage. Applied on every save
 * and on every `vn_state` / `vn_config` response so the stage always mirrors
 * the persisted config: the active theme preset, the scene-image fit, the
 * user's custom CSS (which stays the final cascade layer), custom display regex rules,
 * and dialogue flow parameters (typewriter speed, auto-play delay, skip mode).
 */
/** One guard per stage: custom display rules apply only after their worker probe passes. */
const displayRuleGuards = new WeakMap<VisualStageThemeTarget, (rulesText: string) => void>();
function applyDisplayRulesGuarded(stage: VisualStageThemeTarget, rulesText: string): void {
  let guard = displayRuleGuards.get(stage);
  if (!guard) {
    guard = createDisplayRuleGuard((text) => stage.setDisplayRegexRules(text));
    displayRuleGuards.set(stage, guard);
  }
  guard(rulesText);
}

export function applyVisualConfigToStage(
  stage: VisualStageThemeTarget,
  config: VisualNovelConfig,
): void {
  stage.setThemePreset(config.themePreset);
  stage.setSceneImageFit(config.sceneImageFit);
  stage.setFallbackScenery?.(config.fallbackScenery ?? "auto");
  stage.setCastMode?.(config.castMode);
  stage.setRpgMode?.(config.rpgMode);
  stage.setChoiceMode?.(config.mode, config.generateChoices);
  stage.setCastAbsenceDisplay?.(config.castAbsenceDisplay);
  stage.setUserCss(config.customCss);
  applyDisplayRulesGuarded(stage, config.displayRegexRules);
  stage.setTextSpeed?.(config.textSpeed);
  stage.setAutoPlayDelay?.(config.autoPlayDelay);
  stage.setSkipMode?.(config.skipMode);
  stage.setTextScale?.(config.textScale);
  stage.setReaderPreferences?.(config.readerPreferences);
  stage.setTooltipPreferences?.(config.tooltips);
  stage.setEffectIntensity?.(config.effectIntensity);
  stage.setTextEffects?.(config.textEffects);
  stage.setFilmGrain?.(config.filmGrain !== false);
  stage.setDisabledSceneEffects?.(config.disabledSceneEffects ?? []);
  stage.setShowPanelsMenu?.(config.showPanelsMenu === true);
  stage.setStageVisualPropsMode?.(config.stageVisualPropsMode);
  stage.setCharacterThoughtsMode?.(config.characterThoughtsMode);
  stage.setAtlasMiniMapEnabled?.(config.atlasMiniMapEnabled !== false);
  stage.setMeanwhileCutawaysEnabled?.(config.meanwhileCutawaysEnabled !== false);
  stage.setWorldWeatherLightingSynergyEnabled?.(config.worldWeatherLightingSynergyEnabled !== false);
  stage.setStageInventoryPillEnabled?.(config.stageInventoryPillEnabled !== false);
}

/**
 * The subset of the settings panel the host reports back into. Every member
 * beyond the original three is optional so the host works with a panel that
 * has not adopted the redesign feedback yet.
 */
export type SettingsFeedbackTarget = {
  setConfig(config: VisualNovelConfig, requestId?: string): void;
  setConnectionCatalog(kind: "planner" | "image", state: ConnectionCatalogFeedback): void;
  setSystemOneKeyStatus(saved: boolean, message?: string): void;
  setAudioStatus(message: string): void;
  /** Acknowledged save result: "saved" only after the backend echoes `vn_config`. */
  setSaveStatus?(status: { kind: "saved" } | { kind: "error"; error: string }, requestId?: string): void;
  /** Exact library counts from the last scan/import. */
  setAudioLibrary?(library: { bgmCount: number; sfxCount: number }): void;
};

export type ConnectionCatalogFeedback =
  | { status: "idle" | "loading"; options: readonly ConnectionCatalogOption[] }
  | { status: "ready"; options: readonly ConnectionCatalogOption[] }
  | { status: "error"; options: readonly ConnectionCatalogOption[]; error: string };

/**
 * Truthful catalog states from a `vn_connection_catalog` response. A kind whose
 * listing failed is reported as an error (the backend lists each kind with
 * `allSettled`); "ready" only means "listed by Lumiverse", never "tested".
 */
export function connectionCatalogStates(message: {
  planner?: ConnectionCatalogOption[];
  image?: ConnectionCatalogOption[];
  errors?: { planner?: string; image?: string };
}): Record<"planner" | "image", ConnectionCatalogFeedback> {
  const forKind = (kind: "planner" | "image"): ConnectionCatalogFeedback => {
    const error = message.errors?.[kind];
    if (error) return { status: "error", options: [], error };
    return { status: "ready", options: message[kind] ?? [] };
  };
  return { planner: forKind("planner"), image: forKind("image") };
}

/**
 * The messages one state request sends, in order. The `vn_view` announcement
 * always precedes `vn_get_state` so a (re)started backend learns whether this
 * chat's view is open before it decides to plan; `viewOpen` repeats the flag on
 * the state request itself. Every boot, reconnect, activation, and chat switch
 * goes through this, which is how the backend relearns view state after a
 * restart. Without a chat there is nothing to announce.
 */
export function viewStateMessages(chatId: string, viewOpen: boolean | undefined): FrontendRequest[] {
  // `undefined` = say nothing about the view. Used for the boot request: a
  // page reload must not close a view the backend still holds open (and
  // abort its image batch) before the config says whether autoEnter reopens
  // it. The first vn_state reply settles the view explicitly.
  if (viewOpen === undefined) return [{ type: "vn_get_state", chatId }];
  if (!chatId) return [{ type: "vn_get_state", chatId, viewOpen }];
  return [
    { type: "vn_view", chatId, open: viewOpen },
    { type: "vn_get_state", chatId, viewOpen },
  ];
}

export function setupVisualNovelFrontend(baseContext: SpindleFrontendContext): () => void {
  const previousCleanup = (globalThis as Record<PropertyKey, unknown>)[CLEANUP_KEY];
  if (typeof previousCleanup === "function") previousCleanup();

  const ctx = stagingContext(baseContext);
  const app = ctx.ui.mountApp({ className: "visual-novel-preview-mount", position: "app-overlay" });
  const externalReviewMount = ctx.ui.mountApp({ className: "lumiglyphics-external-review", position: "app-overlay" });
  Object.assign(externalReviewMount.root.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "10020" });
  externalReviewMount.setVisible(true);
  let externalReviewOpen = false;
  const externalReview = new ExternalImageReview(externalReviewMount.root, request => {
    if(request.type === "vn_external_image_cancel") imageBridge.cancelRequest(request.request.chatId, request.request.requestId);
    else ctx.sendToBackend(request);
  }, open => {
    externalReviewOpen = open;
    if (open) { stage.toggleSkip(false); stage.holdAutoPlay(); }
    else if (active) stage.checkAutoPlay();
  });
  Object.assign(app.root.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    // Divide by the Lumiverse UI scale: the mount sits under `body > * { zoom }`.
    height: "calc(100dvh / var(--lumiverse-ui-scale, 1))",
    zIndex: "9990"
  });
  app.setVisible(false);

  bindFrontendUuidProvider(ctx as unknown as FrontendUuidContext);
  let active = false;
  const configRef: { current: VisualNovelConfig | null } = { current: null };
  // Browser-console mirror of the backend "listening" trace. Gated by the same
  // debugLogging setting; shows every backend message the frontend listens to.
  const vnDebug = (...parts: unknown[]): void => {
    if (configRef.current?.debugLogging) console.info("[VN]", ...parts);
  };
  let pendingChoice: {
    requestId: string;
    source: TurnView;
    text: string;
    timer: ReturnType<typeof setTimeout>;
    resolve: () => void;
    reject: (cause: Error) => void;
  } | null = null;
  function clearPendingChoice(reason: string): void {
    const pending = pendingChoice;
    if (!pending) return;
    pendingChoice = null;
    clearTimeout(pending.timer);
    pending.reject(new Error(reason));
  }
  let turn: TurnView | null = null;
  let retryQueue:ImageRetryQueueView|null=null;
  let localPictureOperations:LocalPictureOperations|null=null;
  const loadedReadingCursor = new LoadedReadingCursor();
  let savedReadingPosition: ReadingPosition | null = null;
  let readingPositionTimer: ReturnType<typeof setTimeout> | null = null;
  let latestStoryDnaRequestId: string | null = null;
  const storyAutofillRequests = new Map<string, {
    position: ReadingPosition;
    finish: (result: StoryAutofillResult) => void;
    timer: ReturnType<typeof setTimeout>;
  }>();
  const pendingStoryDnaWrites = new Set<string>();
  function saveCursor(paragraphIndex: number, immediate = false): void {
    if (stage.isReadingUserParagraph()) return;
    const position = loadedReadingCursor.position(paragraphIndex);
    if (!position) return;
    if (!immediate) {
      latestStoryDnaRequestId = null;
      if (savedReadingPosition && position.paragraphIndex < savedReadingPosition.paragraphIndex) clearStoryLore();
    }
    savedReadingPosition = position;
    if (readingPositionTimer) clearTimeout(readingPositionTimer);
    readingPositionTimer = null;
    const send = () => {
      readingPositionTimer = null;
      if (destroyed) return;
      ctx.sendToBackend({ type: "vn_reading_position", position });
      if (!immediate) refreshStoryLore();
    };
    if (immediate) send(); else readingPositionTimer = setTimeout(send, 250);
  }
  let pendingNextTurn: TurnView | null = null;
  let overrideHandles: ComponentOverrideHandle[] = [];
  const acknowledgedAssets = new Set<string>();
  let destroyed = false;
  const audioEngine = new AudioEngine({
    bgmVolume: configRef.current?.bgmVolume ?? 0.7,
    sfxVolume: configRef.current?.sfxVolume ?? 0.8,
    ambientVolume: configRef.current?.ambientVolume ?? 0.45,
    builtInAudioEnabled: configRef.current?.builtInAudioEnabled ?? true,
  });

  let speech: SpeechController;
  let speechDock: SpeechDock;
  let quickTuner: QuickTunerDrawer | null = null;
  let quickDirector: QuickDirectorPopover | null = null;
  let latestDirectorNote: DirectorStickyNoteView | null = null;
  const uiAbort = new AbortController();

  const syncQuickDirectorNote = (target: QuickDirectorPopover | null = quickDirector): void => {
    if (!target) return;
    const cfg = configRef.current;
    target.setDirectorNote({
      enabled: cfg?.narrativeDirectorEnabled === true,
      mode: cfg?.narrativeDirectorMode === "ai-assisted" ? "ai-assisted" : "deterministic",
      latest: latestDirectorNote && latestDirectorNote.chatId === chatId() ? latestDirectorNote : null,
    });
  };

  const isSpeechHoldingAuto = (): boolean => {
    if (!speech) return false;
    const s = speech.getStatus();
    return s.kind === "loading" || s.kind === "playing";
  };

  const characterAliasesMap = new Map<string, readonly string[]>();
  const cursorForTurn = (view: TurnView, index: number): SpeechCursor | null => {
    const speaker = (effectiveSpeakerAttribution(view, index) || view.speaker || "").trim().toLocaleLowerCase();
    const aliases = speaker ? characterAliasesMap.get(speaker) : undefined;
    return speechCursorFor(view, index, aliases);
  };

  const syncSpeechCursor = (view: TurnView | null, paragraphIndex: number): void => {
    const nextCursor = view && view.status === "ready" ? cursorForTurn(view, paragraphIndex) : null;
    speech?.setCursor(nextCursor);
    if (nextCursor && configRef.current?.speech.enabled && (stage?.isAutoPlaying() || configRef.current.speech.autoplay)) {
      const kind = speech?.getStatus().kind;
      if (kind === "idle") {
        void speech?.playCurrent({ auto: true });
      }
    }
  };
  const onVisibilityChanged = (): void => {
    if (speech) speech.setVisible(!document.hidden);
  };
  document.addEventListener("visibilitychange", onVisibilityChanged);
  const resumeRecovery = new ResumeRecoveryController({
    shouldRecover: () => {
      if (destroyed || !(active || imageStudioOpen) || !chatId()) return false;
      if (!turn) return true;
      if (turn.status === "planning") return true;
      if (turn.assets.some((a) => a.status === "queued" || a.status === "generating")) return true;
      return Boolean(turn.imageRequests?.some((r) => r.state === "approved" || r.state === "prepared"));
    },
    sendSync: (requestId) => {
      const current = chatId();
      if (!current) return;
      stateRequestId = requestId;
      ctx.sendToBackend({ type: "vn_get_state", chatId: current, viewOpen: active, requestId, prepare: false });
    },
    createRequestId: createUiId,
  });

  let currentBgm: string | null = null;
  let turnOpeningBgm: string | null = null;
  let turnOpeningLocation:string|null=null,musicScope='',lastSynergyArcKey='';
  const musicScopeFor=(view:TurnView)=>JSON.stringify([view.chatId,view.messageId,view.swipeId,view.sourceFingerprint]);
  const effectiveBgmAttenuation=(activeTurn:TurnView|null,paragraphIndex:number):number=>{
    let gain=musicAttenuationForParagraph(activeTurn,paragraphIndex);
    if(activeTurn){
      if(configRef.current?.arcPacingSynergyEnabled!==false&&activeTurn.arcPacing?.pacing){
        if(activeTurn.arcPacing.pacing==='SLOW')gain*=0.84;
        else if(activeTurn.arcPacing.pacing==='PUSH')gain*=1.10;
      }
      if(configRef.current?.spatialAcousticsSynergyEnabled!==false&&activeTurn.atmosphereHint?.acousticMode==='muffled'){
        gain*=0.86;
      }
    }
    return Math.max(0,Math.min(1,gain));
  };
  function syncMusicChoices(view:TurnView,_index:number):boolean{const changed=musicScope!==musicScopeFor(view);if(changed){musicScope=musicScopeFor(view);}return changed;}

  function paragraphArtStatesForTurn(activeTurn: TurnView): Record<number, "ready" | "generating" | "none"> {
    const out: Record<number, "ready" | "generating" | "none"> = {};
    for (const asset of activeTurn.assets ?? []) {
      const idx = asset.paragraphIndex;
      if (!Number.isInteger(idx) || idx < 0) continue;
      if ((asset.status === "browser_ready" || asset.status === "generated") && asset.imageUrl) {
        out[idx] = "ready";
      } else if ((asset.status === "queued" || asset.status === "generating") && out[idx] !== "ready") {
        out[idx] = "generating";
      }
    }
    return out;
  }

  function syncAudioForParagraph(activeTurn: TurnView, paragraphIndex: number,playSfx=true): void {
    audioEngine.setBgmAttenuation(effectiveBgmAttenuation(activeTurn,paragraphIndex));
    const atmo = activeTurn.worldAtmosphere?.length
      ? atmosphereForPosition({ worldAtmosphere: [...activeTurn.worldAtmosphere] }, paragraphIndex)
      : null;
    const ambientCue = activeTurn.ambients?.[paragraphIndex] ?? activeTurn.ambients?.[0] ?? null;
    const sceneLocation = locationForPosition(activeTurn, paragraphIndex);
    const presetAcoustic = configRef.current?.spatialAcousticsSynergyEnabled !== false
      ? activeTurn.atmosphereHint?.acousticMode
      : undefined;
    const resolveIndoor = (base: boolean): boolean =>
      presetAcoustic === "muffled" || presetAcoustic === "intimate"
        ? true
        : presetAcoustic === "open"
          ? false
          : base;
    const presetWeather = configRef.current?.worldWeatherLightingSynergyEnabled !== false
      ? (activeTurn.atmosphereHint?.ambientEffect ?? activeTurn.atmosphereHint?.weather)
      : undefined;
    if (configRef.current?.readerPreferences?.livingAtmosphereEnabled === true) {
      const living = resolveLivingAtmosphere({
        snapshot: atmo,
        explicitAmbient: isAmbientEffect(ambientCue) ? ambientCue : null,
        location: sceneLocation,
      });
      audioEngine.setAtmosphere(living.audioCue ?? presetWeather ?? null, { indoor: resolveIndoor(living.indoor) });
    } else {
      audioEngine.setAtmosphere(ambientCue ?? atmo?.weather ?? presetWeather ?? sceneLocation ?? (atmo?.indoor ? "room_tone" : null), { indoor: resolveIndoor(Boolean(atmo?.indoor)) });
    }
    stage.setSharedAudioContext(audioEngine.getSharedAudioContext());
    const bgmSrc=musicTrackForPosition({turn:activeTurn,index:paragraphIndex,policy:configRef.current?.musicTransitionPolicy??'cue',openingTrack:turnOpeningBgm,openingLocation:turnOpeningLocation,manualTrack:null});
    if(bgmSrc!==currentBgm){currentBgm=bgmSrc;if(bgmSrc)audioEngine.playBgm(bgmSrc);else audioEngine.stopBgm();}
    const cue=activeTurn.audioCues?.find(c=>c.paragraphIndex===paragraphIndex);
    if(!playSfx||!cue)return;
    const sfxSrc = cue.sfxUrl || (cue.sfx && /^(?:https?:|data:|blob:)/i.test(cue.sfx) ? cue.sfx : null);
    if (sfxSrc) {
      vnDebug("audio", `p${paragraphIndex}`, "sfx ->", sfxSrc);
      audioEngine.playSfx(sfxSrc);
    } else if (cue.sfx) {
      const foley = resolveProceduralFoley(cue.sfx);
      if (foley) {
        vnDebug("audio", `p${paragraphIndex}`, "foley fallback ->", foley);
        audioEngine.playFoley(foley);
      }
    }
  }

  // Moves from game-engine extensions (Warp etc.): shown on the stage, picked back to their owner.
  let gameBridge: GameBridge | null = null;
  const syncGameChoices = (): void => {
    const id = chatId();
    const choices = gameBridge?.choicesFor(id) ?? [];
    const status = gameBridge?.busyStatusFor(id) ?? { busy: false, timedOut: false, providers: [], busyLabel: null };
    stage.setGameChoices(choices, { busy: status.busy, timedOut: status.timedOut });
  };

  let imageLibraryOpen=false;
  let imageStudioOpen=false;
  let readerPictureReviewOpen = false;
  let preparationActive=false;
  let invalidatedReferenceTurn:string|null=null;
  const referenceTurnToken=(value:TurnView)=>JSON.stringify([value.chatId,value.messageId,value.swipeId,value.sourceFingerprint,value.revision]);
  const withoutReferenceHistory=(value:TurnView):TurnView=>{const {referenceHistory:_,...rest}=value;return rest;};
  const stage = new VnStage({
    mount: app.root,
    themePreset: configRef.current?.themePreset ?? "lumiverse",
    isAutoAdvanceHeld: () => isSpeechHoldingAuto()||imageLibraryOpen||imageStudioOpen||readerPictureReviewOpen||externalReviewOpen||quickDirector?.isOpen()===true||quickTuner?.isOpen()===true,
    isTypewriterAudioMuted: () => {
      const kind = speech?.getStatus().kind;
      return kind === "loading" || kind === "playing";
    },
    onExit: () => deactivate(),
    onFoley: (kind, scale) => audioEngine.playFoley(kind, scale),
    onTooltipPreferencesChange: tooltips => { ctx.sendToBackend({type:"vn_set_config",patch:{tooltips},chatId:chatId()}); },
    onReaderPreferencesChange: readerPreferences => {
      ctx.sendToBackend({ type: "vn_set_config", patch: { readerPreferences }, chatId: chatId() });
    },
    onAutoPlayChange: (autoActive) => {
      if (!speech) return;
      if (autoActive) {
        if (configRef.current?.speech.enabled) {
          syncSpeechCursor(turn, stage.getState().currentParagraphIndex);
          if (speech.getStatus().kind === "paused") {
            void speech.playCurrent({ auto: true });
          }
        }
      } else {
        const kind = speech.getStatus().kind;
        if (kind === "playing" || kind === "loading") {
          speech.pause();
        }
      }
    },
    onPrevious: (paragraphIndex) => {
      saveCursor(paragraphIndex);
      imageStudio.setCursor(paragraphIndex);
      if (imageLibrary.isOpen()) imageLibrary.setCurrentScenePassages(stage.getBacklogEntries(), (idx) => seekLoadedHistory(idx));
      imageLibrary.setContext(turn,stage.getState().currentParagraphIndex);
      imageLibrary.setCurrentScenePassages(stage.getBacklogEntries(), (idx) => seekLoadedHistory(idx));
      panels.setCursor(paragraphIndex);
      syncSpeechCursor(turn, paragraphIndex);
      audioEngine.setBgmAttenuation(effectiveBgmAttenuation(turn,paragraphIndex));
      if(turn){syncMusicChoices(turn,paragraphIndex);syncAudioForParagraph(turn,paragraphIndex,false);}
      void syncImageForParagraph(paragraphIndex);
    },
    onSeekForward: (paragraphIndex) => {
      saveCursor(paragraphIndex);
      imageStudio.setCursor(paragraphIndex);
      if (imageLibrary.isOpen()) imageLibrary.setCurrentScenePassages(stage.getBacklogEntries(), (idx) => seekLoadedHistory(idx));
      imageLibrary.setContext(turn,stage.getState().currentParagraphIndex);
      imageLibrary.setCurrentScenePassages(stage.getBacklogEntries(), (idx) => seekLoadedHistory(idx));
      panels.setCursor(paragraphIndex);
      syncSpeechCursor(turn, paragraphIndex);
      audioEngine.setBgmAttenuation(effectiveBgmAttenuation(turn,paragraphIndex));
      if(turn){syncMusicChoices(turn,paragraphIndex);syncAudioForParagraph(turn,paragraphIndex,true);}
      void syncImageForParagraph(paragraphIndex);
    },
    onAdvance: (paragraphIndex) => {
      stage.workspace.setResume(null);
      imageStudio.setCursor(paragraphIndex);
      if (imageLibrary.isOpen()) imageLibrary.setCurrentScenePassages(stage.getBacklogEntries(), (idx) => seekLoadedHistory(idx));
      imageLibrary.setContext(turn,stage.getState().currentParagraphIndex);
      imageLibrary.setCurrentScenePassages(stage.getBacklogEntries(), (idx) => seekLoadedHistory(idx));
      panels.setCursor(paragraphIndex);
      if (pendingNextTurn) {
        const next = pendingNextTurn;
        pendingNextTurn = null;
        applyTurn(next, turn);
        return;
      }
      saveCursor(paragraphIndex);
      syncSpeechCursor(turn, paragraphIndex);
      if (turn){syncMusicChoices(turn,paragraphIndex);syncAudioForParagraph(turn, paragraphIndex);}
      void syncImageForParagraph(paragraphIndex);
    },
    onChoice: async (choice: VnChoice) => {
      audioEngine.playFoley("lock_click", 0.32);
      const raw = choice.value?.trim() ?? "";
      const isNumeric = /^\s*(?:\d+|choice[_-]?\d+|option\s*\d+)\s*$/i.test(raw);
      const submission = (!raw || isNumeric) ? choice.label : raw;
      await commitChoice(choice.id, submission);
    },
    onSubmit: async (content: string) => {
      await handleUserSubmission(content);
    },
    onGameChoice: async (choice) => {
      audioEngine.playFoley("lock_click", 0.32);
      const activeChatId = chatId();
      const picked = gameBridge?.resolve(activeChatId,choice);
      if (!picked || !gameBridge) {gameBridge?.request(activeChatId);throw new Error("That move changed or isn't available anymore. Refresh the available moves and choose again.");}
      if (!gameBridge.pick(activeChatId,picked)) throw new Error("That move is no longer available. Refresh the available moves.");
      speech.setCursor(null);
      stage.presentUserParagraph(picked.label, turn?.userSpeaker || "You");
    },
    onGameCancel: (provider) => {
      const activeChatId = chatId();
      if (activeChatId) gameBridge?.cancelBusy(activeChatId, provider);
    },
    onReviewImages:()=>{if(!imageStudio.openQuickReview())imageStudio.open();},
    onReroll: () => {
      const activeChatId = chatId();
      if (!activeChatId) return;
      stage.setPhase("planning");
      if (!turn) {
        // No turn exists (an unselected macro greeting): re-check the latest
        // message instead of retrying a turn that was never planned.
        ctx.sendToBackend({ type: "vn_refresh", chatId: activeChatId });
        return;
      }
      ctx.sendToBackend({
        type: "vn_retry_turn",
        chatId: activeChatId,
        messageId: turn.messageId,
      });
    },
    onSwipe: () => {
      const activeChatId = chatId();
      if (!activeChatId || !turn) return;
      stage.setPhase("planning");
      ctx.sendToBackend({
        type: "vn_retry_turn",
        chatId: activeChatId,
        messageId: turn.messageId,
      });
    },
  });

  let panelCapture: { chatId: string; messageId: string; fingerprint: string | null; cards: Array<{ title: string; html: string }> } | null = null;
  // Speech (default-off TTS). Own player and lifecycle; never the SFX channel.
  // Mounted into stage.panelMount so it renders in front of the stage scene and background.
  function ensureQuickTuner(): QuickTunerDrawer {
    if (quickTuner) return quickTuner;
    quickTuner = new QuickTunerDrawer({
      mount: stage.panelMount,
      onPatch: (patch) => {
        const current = configRef.current;
        if (current) {
          const next = { ...current, ...patch };
          configRef.current = next;
          applyVisualConfigToStage(stage, next);
          audioEngine.setBgmVolume(next.bgmVolume);
          audioEngine.setAmbientVolume(next.ambientVolume);
          audioEngine.setBuiltInAudioEnabled(next.builtInAudioEnabled);
          if (patch.themePreset) {
            const cid = chatId();
            if (cid) {
              try { globalThis.localStorage?.setItem(`lumiglyphics.storyTheme.${cid}`, patch.themePreset); } catch {}
            }
          }
          if (patch.speech) speech?.setSettings(next.speech);
        }
        ctx.sendToBackend({ type: "vn_set_config", patch, chatId: chatId() });
      },
      onSwitchToDirector: () => onQuickDirectorEvent(new CustomEvent("lumiglyphics:quick-director")),
      onCinemaLetterbox: (enabled) => stage.setCinemaLetterbox(enabled),
    });
    return quickTuner;
  }
  try {
    if (globalThis.localStorage?.getItem("lumiglyphics.cinemaLetterbox") === "true") {
      stage.setCinemaLetterbox(true);
    }
  } catch {}
  const onQuickTunerEvent = (event: Event) => {
    const opener = (event as CustomEvent<{ opener?: HTMLElement }>).detail?.opener ?? null;
    const tuner = ensureQuickTuner();
    tuner.setConfig(configRef.current);
    tuner.open(opener);
  };
  stage.panelMount.closest("[data-vn-shell]")?.addEventListener("lumiglyphics:quick-tuner", onQuickTunerEvent, { signal: uiAbort.signal });

  let directorDnaChat: string | null = null;
  let directorScope: { token: string; paragraphIndex: number; jobId: string; imageId: string } | null = null;
  const directorAssets = (source: TurnView, index: number) => source.assets.filter(asset => asset.paragraphIndex === index);
  const directorSubject = (source: TurnView, jobId: string) => {
    const brief = source.imageRequests?.filter(request => request.jobId === jobId && (request.state === "approved" || request.state === "prepared")).at(-1)?.imagePromptMetadata?.brief;
    return brief?.subjectMode === "one" ? brief.subjectPreparation?.name : undefined;
  };
  const directorOutfits = (source: TurnView, jobId: string) => directorDnaChat === source.chatId
    ? stage.getDirectorOutfits(directorSubject(source, jobId)) : [];
  function ensureQuickDirector(): QuickDirectorPopover {
    if (quickDirector) return quickDirector;
    quickDirector = new QuickDirectorPopover({
      onSwitchToTuner: () => onQuickTunerEvent(new CustomEvent("lumiglyphics:quick-tuner")),
      onOpenDirectorSettings: () => {
        stage.workspace.open("settings");
        settingsPanel?.openDestination({ field: "narrativeDirectorEnabled" }, { preserveDraft: true, fromExternalTool: true });
      },
      onRescanLore: () => {
        const owner = chatId();
        if (!owner) return;
        ctx.sendToBackend({ type: "vn_cleanup_chat_lore", chatId: owner, requestId: createUiId() });
        stage.setActivity?.("Rescanning story lore…", "loading");
      },
      onReplanTurn: () => {
        if (!turn) return;
        ctx.sendToBackend({
          type: "vn_replan_turn",
          version: 1,
          requestId: createUiId(),
          chatId: turn.chatId,
          messageId: turn.messageId,
          sourceFingerprint: turn.sourceFingerprint,
          swipeId: turn.swipeId ?? 0,
        });
        stage.setActivity?.("Replanning reply…", "loading");
      },
      mount: stage.panelMount,
      onOpenArtwork: () => {
        const candidates = turn ? directorAssets(turn, stage.getState().currentParagraphIndex) : [];
        if (candidates.length === 1 && candidates[0]) imageStudio.openPicture(candidates[0].jobId);
        else imageStudio.open();
      },
      onVisibility: (open) => {
        if (open) {
          stage.toggleSkip(false);
          stage.holdAutoPlay();
        } else if (active) stage.checkAutoPlay();
      },
      onDirect: (cmd) => {
        const scope = directorScope;
        directorScope = null;
        if (!turn || !scope || scope.token !== referenceTurnToken(turn) || scope.paragraphIndex !== stage.getState().currentParagraphIndex) {
          stage.setActivity?.("This passage changed. Reopen Quick Director to continue.", "warning");
          return;
        }
        const candidates = directorAssets(turn, scope.paragraphIndex);
        if (candidates.length !== 1 || candidates[0]?.jobId !== scope.jobId || candidates[0].imageId !== scope.imageId ||
            candidates[0].previousImage || candidates[0].source === "cache") {
          stage.setActivity?.("This picture changed. Reopen Quick Director to continue.", "warning");
          return;
        }
        if (imageStudio.hasDraftForPicture(scope.jobId)) {
          imageStudio.openPicture(scope.jobId);
          return;
        }
        if (cmd.kind === "outfit" && !directorOutfits(turn, scope.jobId)
          .some(outfit => outfit.charId === cmd.charId && outfit.key === cmd.wardrobeKey && outfit.outfit === cmd.outfit)) {
          stage.setActivity?.("This saved outfit changed. Reopen Quick Director to choose it again.", "warning");
          return;
        }
        imageStudio.prepareDirectedPicture({
          type: "vn_prepare_image",
          chatId: turn.chatId,
          messageId: turn.messageId,
          sourceFingerprint: turn.sourceFingerprint,
          jobId: scope.jobId,
          directorScope: { swipeId: turn.swipeId, revision: turn.revision, paragraphIndex: scope.paragraphIndex, imageId: scope.imageId },
          regeneratePrompt: true,
          promptOperation: "rewrite",
          guidance: cmd.guidance,
          reframe: cmd.kind === "shot",
          relight: cmd.kind === "relight",
          lockContinuity: true,
        });
      },
    });
    return quickDirector;
  }
  const onQuickDirectorEvent = (event: Event) => {
    const opener = (event as CustomEvent<{ opener?: HTMLElement }>).detail?.opener ?? null;
    const director = ensureQuickDirector();
    if (configRef.current) director.setPreset(configRef.current.themePreset);
    syncQuickDirectorNote(director);
    const paragraphIndex = stage.getState().currentParagraphIndex;
    const candidates = turn ? directorAssets(turn, paragraphIndex) : [];
    const selected = candidates.length === 1 ? candidates[0] : undefined;
    directorScope = null;
    if (turn && selected?.imageId && !selected.previousImage && selected.source !== "cache" &&
        (selected.status === "generated" || selected.status === "browser_ready") && !imageStudio.hasDraftForPicture(selected.jobId)) {
      directorScope = { token: referenceTurnToken(turn), paragraphIndex, jobId: selected.jobId, imageId: selected.imageId };
      director.setPicture({
        label: "Artwork for passage " + (paragraphIndex + 1),
        imageUrl: sceneImageUrlFor(selected) ?? "",
      });
      director.setOutfits(directorOutfits(turn, selected.jobId));
    } else {
      const waiting = selected && imageStudio.hasDraftForPicture(selected.jobId);
      director.setPicture({
        unavailable: waiting ? "This picture has a prompt draft waiting in Artwork Studio."
          : candidates.length > 1 ? "There is more than one picture for this passage. Choose one in Artwork Studio."
          : "There is no saved picture to direct for this passage.",
        artworkLabel: waiting ? "Review existing draft" : "Open Artwork Studio",
      });
      director.setOutfits([]);
    }
    director.open(opener);
  };
  stage.panelMount.closest("[data-vn-shell]")?.addEventListener("lumiglyphics:quick-director", onQuickDirectorEvent, { signal: uiAbort.signal });
  stage.workspace.onWorkspaceOpen = () => stage.dismissScenePostcard();

  function syncSpeechDockSetup(): void {
    const sp = configRef.current?.speech;
    if (!sp) return;
    const hasVoiceProfile = Boolean(
      sp.narrator?.connectionId ||
      sp.characterDefault?.connectionId ||
      Object.values(sp.characters).some((ref) => Boolean(ref?.connectionId)),
    );
    speechDock.setSetupState({ settings: sp, hasVoiceProfile });
  }

  speechDock = new SpeechDock({
    mount: stage.panelMount,
    onPlay: () => { void speech.playCurrent(); },
    onPause: () => { stage.toggleAutoPlay(false); speech.pause(); },
    onStop: () => { stage.toggleAutoPlay(false); speech.stop("user-stop"); },
    onSpeedChange: (rate) => {
      speech.setPlaybackRate(rate);
      try { globalThis.localStorage?.setItem("lumiglyphics.speech.playbackRate", String(speech.getPlaybackRate())); } catch {}
    },
    onSpeechTag: marker => stage.setSpeechTag(marker),
    onAudition: (mode) => { void speech.playCurrent({ deliveryOverride: mode }); },
    onSetupSceneDirected: () => {
      const current = configRef.current;
      if (!current || current.speech.deliveryTag.trim()) return;
      const nextSpeech = {
        ...current.speech,
        deliveryMode: "gemini-audio-tags" as const,
        sceneAwareDelivery: true,
      };
      configRef.current = { ...current, speech: nextSpeech };
      speech.setSettings(nextSpeech);
      syncSpeechDockSetup();
      speechSettings?.setConfig(nextSpeech);
      ctx.sendToBackend({ type: "vn_set_config", patch: { speech: nextSpeech }, chatId: chatId() ?? "" });
    },
    onEnableAndPlay: () => {
      if (configRef.current && !configRef.current.speech.enabled) {
        const nextSpeech = { ...configRef.current.speech, enabled: true };
        configRef.current = { ...configRef.current, speech: nextSpeech };
        speech.setSettings(nextSpeech);
        speechDock.setEnabled(true);
        syncSpeechDockSetup();
        ctx.sendToBackend({ type: "vn_set_config", patch: { speech: nextSpeech }, chatId: chatId() ?? "" });
      }
      void speech.playCurrent();
    },
  });
  let wasSpeechPlaying = false;
  let speechDuckReleaseTimer: ReturnType<typeof setTimeout> | null = null;
  speech = new SpeechController({
    transport: createSpeechTransport(),
    onDelivery: delivery => speechDock.setDelivery(delivery),
    onProgress:progress=>{const loaded=loadedReadingCursor.turn;const current=loaded&&!stage.isReadingUserParagraph()?cursorForTurn(loaded,stage.getState().currentParagraphIndex):null;const valid=progressForCursor(progress,current);stage.setSpeechProgress(valid);speechDock.setProgress(valid);},
    onStatus: (status) => {
      speechDock.setStatus(status);
      if (status.kind === "playing") {
        if (speechDuckReleaseTimer !== null) {
          clearTimeout(speechDuckReleaseTimer);
          speechDuckReleaseTimer = null;
        }
        audioEngine.setSpeechDucking(true);
      } else if (speechDuckReleaseTimer === null) {
        speechDuckReleaseTimer = setTimeout(() => {
          speechDuckReleaseTimer = null;
          audioEngine.setSpeechDucking(false);
        }, 650);
      }
      if (status.kind === "loading" || status.kind === "playing") {
        wasSpeechPlaying = true;
        stage.holdAutoPlay();
        if (status.kind === "playing" && stage.isAutoPlaying()) {
          const loaded = loadedReadingCursor.turn;
          const nextIdx = stage.getState().currentParagraphIndex + 1;
          if (loaded && !stage.isReadingUserParagraph() && nextIdx < loaded.paragraphs.length) {
            speech.prefetchCursor(cursorForTurn(loaded, nextIdx));
          }
        }
      } else if (status.kind === "paused") {
        wasSpeechPlaying = false;
        stage.holdAutoPlay();
      } else if (active) {
        const finishedSpeakingParagraph = wasSpeechPlaying && status.kind === "idle";
        wasSpeechPlaying = false;
        if (finishedSpeakingParagraph && stage.isAutoPlaying()) {
          stage.advanceAfterSpeech();
        } else {
          stage.checkAutoPlay();
        }
      } else {
        wasSpeechPlaying = false;
      }
    },
  });
  try {
    const savedRate = Number(globalThis.localStorage?.getItem("lumiglyphics.speech.playbackRate"));
    if (Number.isFinite(savedRate) && savedRate >= 0.5 && savedRate <= 2) {
      speech.setPlaybackRate(savedRate);
      speechDock.setPlaybackRate(savedRate);
    }
  } catch {}

  gameBridge = new GameBridge(window, syncGameChoices);
  const imageBridge = connectImageBridge(window, chatId, (request) => ctx.sendToBackend(request), (chatId, requestId) => externalReview.result(chatId, requestId));

  const panels = new PanelDock(stage.panelMount);
  const imageLibrary=new ImageLibrary(stage.panelMount,request=>ctx.sendToBackend(request),open=>{
    imageLibraryOpen=open;
    if(open){stage.panelMount.dataset.vnHistoryOpen='true';stage.workspace.open('history');}else{delete stage.panelMount.dataset.vnHistoryOpen;stage.workspace.toolClosed('history');}
    if(open){stage.toggleSkip(false);stage.holdAutoPlay();}else if(active)stage.checkAutoPlay();
  });
  imageLibrary.useHistoryEntry();
  const readingHistory=document.createElement('div');readingHistory.dataset.currentReadingHistory='';readingHistory.style.cssText='padding:12px;border:1px solid var(--vn-shell-border,#456);border-radius:12px;overflow-wrap:anywhere';
  const sceneScrubber=new SceneScrubber(seekHistory);
  const readingStyle=document.createElement('style');readingStyle.textContent='[data-current-reading-history] button{min-height:44px;font:inherit;max-width:100%;white-space:normal;overflow-wrap:anywhere}[data-current-reading-history]{min-width:0;overflow-wrap:anywhere}[data-current-reading-history] h3{font-size:1rem;margin:12px 0}[data-current-reading-history] article{border-top:1px solid var(--vn-shell-border,#456);padding:10px 0}[data-current-reading-history] small{display:block}';readingHistory.append(readingStyle,sceneScrubber.element);imageLibrary.setReadingHistorySurface(readingHistory);
  function syncReadingHistory():void{const source=loadedReadingCursor.turn;if(!source||source.chatId!==chatId()||stage.getState().isUserTurn){sceneScrubber.clear();return;}const index=stage.getState().currentParagraphIndex,through=stage.getRevealedThrough(),model=sceneHistoryFor(source,through),recap=buildChapterRecap(source,through);sceneScrubber.setModel(model,index,stage.getBookmarkedParagraphs(),recap);}
  function seekHistory(key:import('../../shared/contracts.js').TurnKey,index:number):boolean{const source=loadedReadingCursor.turn,current=source?turnHistoryKey(source):null;if(!current||!samePresentationTurn(current,key)||!Number.isInteger(index)||index<0||index>stage.getRevealedThrough()||stage.getState().isUserTurn)return false;stage.toggleAutoPlay(false);stage.toggleSkip(false);speech.stop("history-seek");speech.setCursor(cursorForTurn(source!,index),{autoplay:false});imageLibrary.close();stage.jumpToParagraph(index);stage.focus();return stage.getState().currentParagraphIndex===index;}
  function seekLoadedHistory(index:number):void{const source=loadedReadingCursor.turn,key=source?turnHistoryKey(source):null;if(key)seekHistory(key,index);}
  imageLibrary.onReadingHistoryRefresh=()=>{syncReadingHistory();};
  imageLibrary.onReadingHistoryHidden=()=>{};

  stage.historyOpener=opener=>{imageLibrary.setCurrentScenePassages(stage.getBacklogEntries(),(idx)=>seekLoadedHistory(idx));imageLibrary.open('story',opener);};
  const imageStudio = new ImageStudio(stage.panelMount, (request) => ctx.sendToBackend(request), (enabled) => {
    ctx.sendToBackend({ type: "vn_set_config", patch: { reviewImages: enabled }, chatId: chatId() ?? "" });
  },open=>{imageStudioOpen=open;if(open){stage.panelMount.dataset.vnStudioOpen='true';stage.workspace.open('artwork');stage.toggleSkip(false);stage.holdAutoPlay();}else{delete stage.panelMount.dataset.vnStudioOpen;stage.workspace.toolClosed('artwork');if(active)stage.checkAutoPlay();}},operations=>{
    localPictureOperations=operations;stage.setAssetProgress(computeAssetProgress(turn,retryQueue,operations));
    stage.workspace.setAttention(computeReviewAttention(turn,operations));
  }, open => {
    readerPictureReviewOpen = open;
    if (open) { stage.toggleSkip(false); stage.holdAutoPlay(); }
    else if (active) stage.checkAutoPlay();
  }, (field, trigger) => {
    stage.workspace.open('settings', trigger);
    settingsPanel?.openDestination({ field }, { preserveDraft: true, fromExternalTool: true });
  });
  stage.workspace.register('artwork',{element:imageStudio.getElement(),hideAtHome:true,enter:()=>imageStudio.open(),leave:()=>imageStudio.close()});
  stage.workspace.register('history',{element:imageLibrary.getElement(),hideAtHome:true,enter:()=>{imageLibrary.setCurrentScenePassages(stage.getBacklogEntries(),(idx)=>seekLoadedHistory(idx));if(!imageLibrary.isOpen())imageLibrary.openWorkspace();},leave:()=>imageLibrary.close(),back:()=>imageLibrary.backWithinWorkspace()});
  imageLibrary.setDocked();
  imageLibrary.setStudioOpener(target => {
    if (imageStudio.openPicture(target.jobId, { ...(target.versionId ? { versionId: target.versionId } : {}), imageId: target.imageId })) {
      imageLibrary.close();
      return;
    }
    imageLibrary.showStatus("This picture's live job is no longer active on the current reply. Saved details remain readable here.");
  });
  imageStudio.setLibraryOpener(()=>imageLibrary.open('images'));
  imageStudio.setHostCharacterIdProvider(()=>ctx.getActiveChat().characterId??null);
  imageLibrary.setCastMaintenanceOpener(()=>{stage.workspace.open('settings');settingsPanel.openPage('characters',{focus:true});});
  const dnaRequests=new Map<string,{chatId:string;action:DnaRequest['action'];turnToken:string;saved?:{id:string;updatedAt:number}}>();
  let dnaTurnToken='',dnaChangedThisTurn=false,dnaRevision=0;
  const dnaTurnScoped=(action:DnaRequest['action'])=>['list','propose','autofill','harvest'].includes(action);
  type DnaBody<T=DnaRequest>=T extends DnaRequest?Omit<T,'type'|'chatId'|'requestId'>:never;
  const sendDna=(body:DnaBody)=>{
    const owner=characterFolio.getContext();if(!owner)return;
    const requestId=createUiId();const outgoing={type:'vn_character_dna',chatId:owner,requestId,...body};const checked=DnaRequestSchema.safeParse(outgoing);if(!checked.success){const issue=checked.error.issues[0],path=issue?.path.slice(1).join('.') as DnaField;characterFolio.showError(`${DNA_FIELD_LABELS[path]??'Character profile'}: ${issue?.message??'Check the field values'}. Your draft is retained.`);return;}if(dnaRequests.size>100)dnaRequests.delete(dnaRequests.keys().next().value!);
    dnaRequests.set(requestId,{chatId:owner,action:body.action,turnToken:dnaTurnToken,...(body.action==='save'?{saved:{id:body.dna.id,updatedAt:body.dna.lastUpdated}}:{})});
    ctx.sendToBackend(checked.data);
  };
  function finishStoryAutofill(requestId: string, result: StoryAutofillResult): boolean {
    const pending = storyAutofillRequests.get(requestId);
    if (!pending) return false;
    storyAutofillRequests.delete(requestId);
    clearTimeout(pending.timer);
    const current = loadedReadingCursor.position(stage.getState().currentParagraphIndex);
    pending.finish(JSON.stringify(current) === JSON.stringify(pending.position)
      ? result : { error: "The reading position changed. Run autofill again." });
    return true;
  }
  const sendStoryDna: StoryDnaRequester = (body, onReview) => {
    const owner = chatId();
    const needsPassage = body.action === "review_autofill" || body.action === "apply_autofill";
    const position = needsPassage && active
      ? loadedReadingCursor.position(stage.getState().currentParagraphIndex) : null;
    if (!owner || (needsPassage && !position)) {
      onReview?.({ error: "Open a prepared passage first." });
      return;
    }
    const requestId = createUiId();
    const checked = StoryDnaRequestSchema.safeParse({ type: 'vn_story_dna', chatId: owner, requestId, ...body,
      ...(position ? { readingPosition: position } : {}) });
    if (!checked.success) {
      const error = checked.error.issues[0]?.message ?? 'Invalid location or item DNA field.';
      if (onReview) onReview({ error });
      else stage.setStoryDnaError(error);
      return;
    }
    if (position && onReview) {
      const timeoutMessage = body.action === "apply_autofill"
        ? "The save did not respond. Refresh the current entry before retrying."
        : "Autofill timed out. Run it again to retry.";
      const timer = setTimeout(() => finishStoryAutofill(requestId, { error: timeoutMessage }), 60_000);
      storyAutofillRequests.set(requestId, { position, finish: onReview, timer });
    } else if (body.action === 'list') latestStoryDnaRequestId = requestId;
    else pendingStoryDnaWrites.add(requestId);
    try {
      ctx.sendToBackend(checked.data);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!finishStoryAutofill(requestId, { error: message })) throw error;
    }
  };
  function clearStoryLore(): void {
    settingsPanel?.setSidecarStatus("");
    for (const [requestId, pending] of storyAutofillRequests) {
      clearTimeout(pending.timer);
      storyAutofillRequests.delete(requestId);
      pending.finish({ error: "The reading position changed. Run autofill again." });
    }
    latestStoryDnaRequestId = null;
    stage.setStoryDna({ locations: {}, items: {}, revision: 0 });
  }
  function refreshStoryLore(): void {
    if (!active) return;
    const position = loadedReadingCursor.position(stage.getState().currentParagraphIndex);
    if (position) sendStoryDna({ action: 'list', readingPosition: position });
  }
  const characterFolio = new CharacterFolio({
    onSaveDNA:(dna,revision)=>sendDna({action:'save',dna,revision}),
    onCompilePromptDNA:(dna)=>sendDna({action:'compile_prompt',dna}),
    onAutoFillDNA:(characterName,characterId,fields)=>sendDna({action:'propose',characterName,characterId,...(fields?{fields}:{})}),
    onApplyDNA:(proposalId,fields)=>sendDna({action:'apply',proposalId,fields}),
    onCancelDNA:()=>{const owner=characterFolio.getContext();for(const[id,r]of dnaRequests)if(r.chatId===owner&&['propose','autofill','harvest'].includes(r.action))dnaRequests.delete(id);if(owner)ctx.sendToBackend({type:'vn_character_dna',action:'cancel',chatId:owner,requestId:createUiId()});},
    onDeleteDNA:(dna,revision)=>sendDna({action:'delete',characterId:dna.id,dna,revision}),
    onRestoreDNA:(characterId,revision)=>sendDna({action:'restore',characterId,revision}),
    onMergeDNA:(characterId,otherId,revision)=>sendDna({action:'merge',characterId,otherId,revision}),
    onScrubSwipesDNA:()=>sendDna({action:'scrub_swipes'}),
    onDeleteImage:(imageUrl)=>{
      const owner=chatId();
      if(owner){
        ctx.sendToBackend({type:'vn_delete_image',chatId:owner,imageUrl});
      }
    },
    onConfigureVoice:(charName)=>{
      stage.workspace.open('settings', characterFolio.element);
      settingsPanel?.openDestination({ page: 'speech' }, { preserveDraft: true, fromExternalTool: true });
      speechSettings?.prepareCharacter(charName);
    },
    onClose:()=>stage.workspace.close()
  });
  stage.workspace.register('character', characterFolio);
  characterFolio.setHostCharacterIdProvider(()=>ctx.getActiveChat().characterId??null);
  stage.setNpcActionToolsHandler((tools, charName) => {
    characterFolio.setSceneActionTools(tools, charName);
  });
  characterFolio.setSceneActionResolver((charName) => stage.buildNpcSceneActionTools(charName));
  stage.setFolioOpener((charName) => {
    characterFolio.setSceneActionTools(stage.buildNpcSceneActionTools(charName), charName);
    characterFolio.setActiveCharacter(charName);
    stage.workspace.open('character');
  });
  stage.panelMount.addEventListener("lumiglyphics:open-folio", () => {
    stage.workspace.open("character");
  }, { signal: uiAbort.signal });
  stage.panelMount.addEventListener("lumiglyphics:open-world-lens", () => {
    stage.workspace.open("story");
  }, { signal: uiAbort.signal });
  stage.setStoryDnaRequester(sendStoryDna);
  stage.setRescanLoreRequester(() => {
    const owner = chatId();
    if (!owner) return;
    ctx.sendToBackend({ type: "vn_cleanup_chat_lore", chatId: owner, requestId: createUiId() });
    stage.setActivity?.("Rescanning story lore…", "loading");
  });
  stage.setLocationArtRequester((action) => {
    const owner = chatId();
    if (!owner) return;
    ctx.sendToBackend({ type: 'vn_location_art', version: 1, chatId: owner, requestId: createUiId(), ...action });
  });
  stage.setCharacterDnaSaver((dna) => sendDna({ action: 'save', dna, revision: dnaRevision }));
  const documentArtRequests = new Map<string, { documentId: string; chatId: string; messageId: string; swipeId: number; sourceFingerprint: string; revision: number }>();
  stage.setDocumentArtRequester?.((documentId, throughParagraphIndex, forceRegenerate) => {
    if (!turn) return;
    const requestId = createUiId();
    if (documentArtRequests.size > 64) documentArtRequests.delete(documentArtRequests.keys().next().value!);
    documentArtRequests.set(requestId, {
      documentId,
      chatId: turn.chatId,
      messageId: turn.messageId,
      swipeId: turn.swipeId,
      sourceFingerprint: turn.sourceFingerprint,
      revision: turn.revision,
    });
    ctx.sendToBackend({
      type: "vn_generate_document_image",
      chatId: turn.chatId,
      messageId: turn.messageId,
      swipeId: turn.swipeId,
      sourceFingerprint: turn.sourceFingerprint,
      revision: turn.revision,
      documentId,
      throughParagraphIndex,
      requestId,
      ...(forceRegenerate ? { forceRegenerate: true } : {}),
    });
  });
  const panelRequests = new Map<string, { resolve: (template: string) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  panels.onResolveTemplate = (template) => new Promise((resolve, reject) => {
    const requestId = createUiId();
    const timer = setTimeout(() => { panelRequests.delete(requestId); reject(new Error("Host template resolution timed out.")); }, 10_000);
    panelRequests.set(requestId, { resolve, reject, timer });
    const context = ctx.getActiveChat();
    ctx.sendToBackend({ type: "vn_resolve_panel_template", chatId: context.chatId ?? "", ...(context.characterId ? { characterId: context.characterId } : {}), requestId, template });
  });
  panels.onCapture = () => {
    if (!turn) return [];
    const mounted = captureSimTrackerCards(ctx.dom.findMessageElement(turn.messageId), document);
    if (mounted.length) return mounted;
    return panelCapture?.chatId === turn.chatId && panelCapture.messageId === turn.messageId && panelCapture.fingerprint === turn.sourceFingerprint ? panelCapture.cards : [];
  };

  const action = ctx.ui.registerInputBarAction({
    id: "lumiglyphics-toggle",
    label: "Open visual novel",
    subtitle: "Open this chat in the full-screen visual novel view",
    enabled: true
  });
  let headerLauncherMounted = false;
  let headerLauncher = createVnHeaderLauncher(null, () => toggleVisualNovel());
  function ensureHeaderLauncher(): void {
    if (destroyed || headerLauncherMounted) return;
    const mount = ctx.ui.mount("chat_header_right");
    if (!mount) return;
    headerLauncher = createVnHeaderLauncher(mount, () => toggleVisualNovel());
    headerLauncherMounted = true;
    headerLauncher.setActive(active);
  }
  ensureHeaderLauncher();
  const settingsHandle = ctx.ui.registerSettingsTab?.({
    id: "lumiglyphics",
    title: "Lumiglyphics",
    shortName: "LG",
    description: "Visual-novel presentation, generation, and custom CSS settings",
    keywords: ["visual novel", "cyoa", "images", "custom css"],
    position: "after-display"
  });
  const settingsPanel: VisualNovelSettingsPanel & SettingsFeedbackTarget = new VisualNovelSettingsPanel({
    getChatId:()=>chatId(),
    onPresentationRules:request=>ctx.sendToBackend(request),
    onCastGallery:(chatId,requestId,offset)=>ctx.sendToBackend({type:'vn_cast_gallery',chatId,requestId,offset}),
    onCastVoice:name=>speechSettings?.prepareCharacter(name),
    onCastArt:(chatId,requestId,action)=>ctx.sendToBackend({type:'vn_cast_art',version:1,chatId,requestId,...action}),
    onLocationArt:(chatId,requestId,action)=>ctx.sendToBackend({type:'vn_location_art',version:1,chatId,requestId,...action}),
    onRetrySidecarChannel: (receipt, channel) => ctx.sendToBackend({
      type: "vn_retry_sidecar_channel",
      chatId: receipt.chatId,
      messageId: receipt.messageId,
      swipeId: receipt.swipeId,
      sourceFingerprint: receipt.sourceFingerprint,
      revision: receipt.revision,
      channel,
    }),
    onPreviewTextFilter: (draft) => ctx.sendToBackend({
      type: "vn_preview_text_filter",
      chatId: chatId(),
      requestId: createUiId(),
      ignoredTags: draft.ignoredTags,
      displayRegexRules: draft.displayRegexRules,
    }),
    onSuggestTextFilter: () => ctx.sendToBackend({
      type: "vn_suggest_text_filter",
      chatId: chatId(),
      requestId: createUiId(),
    }),
    onCleanupChatLore: () => ctx.sendToBackend({
      type: "vn_cleanup_chat_lore",
      chatId: chatId(),
      requestId: createUiId(),
    }),
    onRefreshContextSources:(chatId,requestId)=>ctx.sendToBackend({type:"vn_get_context_sources",chatId,requestId}),
    mount: settingsHandle?.root ?? stage.panelMount,
    onOpenPreview: () => activate(),
    onRefreshConnections: () => requestConnectionCatalog(),
    onSaveSystemOneKey: (key) => ctx.sendToBackend({ type: "vn_set_system_one_key", key }),
    onClearSystemOneKey: () => ctx.sendToBackend({ type: "vn_clear_system_one_key" }),
    onScanAudio: (directory) => {
      ctx.sendToBackend({ type: "vn_scan_audio", directory });
    },
    onImportAudio: async (files) => {
      const supported = [".mp3", ".ogg", ".wav", ".m4a", ".flac"];
      const audioFiles = files.filter((file) => supported.some((extension) => file.name.toLowerCase().endsWith(extension)));
      if (audioFiles.length === 0) {
        settingsPanel?.setAudioStatus("No supported audio files (.mp3/.ogg/.wav/.m4a/.flac) in that folder.");
        return;
      }
      let sent = 0;
      let skipped = 0;
      for (const file of audioFiles) {
        if (file.size > 30 * 1024 * 1024) {
          skipped += 1;
          continue;
        }
        settingsPanel?.setAudioStatus(`Importing ${sent + 1}/${audioFiles.length}: ${file.name}â€¦`);
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const relativePath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
          const dataBase64 = base64FromBytes(bytes);
          // The host WebSocket bridge rejects frontend->backend messages over
          // 4 MB, so larger files are sent as ordered chunks and reassembled.
          const chunkSize = 3_000_000;
          if (dataBase64.length <= chunkSize) {
            ctx.sendToBackend({ type: "vn_import_audio_file", relativePath, dataBase64 });
          } else {
            const chunkCount = Math.ceil(dataBase64.length / chunkSize);
            const transferId = createUiId();
            for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex += 1) {
              ctx.sendToBackend({
                type: "vn_import_audio_file",
                relativePath,
                dataBase64: dataBase64.slice(chunkIndex * chunkSize, (chunkIndex + 1) * chunkSize),
                transferId,
                chunkIndex,
                chunkCount
              });
            }
          }
          sent += 1;
          vnDebug("audio import", relativePath, `${bytes.length} bytes`, dataBase64.length > chunkSize ? `(${Math.ceil(dataBase64.length / chunkSize)} chunks)` : "");
        } catch {
          skipped += 1;
        }
      }
      ctx.sendToBackend({ type: "vn_import_audio_done", fileCount: sent });
      settingsPanel?.setAudioStatus(`Sent ${sent} file(s)${skipped ? `, skipped ${skipped}` : ""}; scanning…`);
    },
    onSave: (patch, requestId) => {
      const current = configRef.current;
      if (current) {
        const next = { ...current, ...patch };
        configRef.current = next;
        applyVisualConfigToStage(stage, next);
        audioEngine.setBgmVolume(next.bgmVolume);
        audioEngine.setSfxVolume(next.sfxVolume);
        audioEngine.setAmbientVolume(next.ambientVolume);
        audioEngine.setBuiltInAudioEnabled(next.builtInAudioEnabled);
        // Preview stage changes locally; only backend messages confirm persistence.
      }
      ctx.sendToBackend({ type: "vn_set_config", patch, chatId: chatId(), requestId });
    }
  });
  // Speech settings render inside the panel's Voice section (own shadow root,
  // own save path). Profile/voice listing happens only on explicit button
  // presses inside it (metadata calls, no synthesis).
  const speechTransport = createSpeechTransport();
  stage.workspace.register('settings',{element:settingsPanel.getElement(),hideAtHome:!settingsHandle,enter:()=>{settingsPanel.getElement().dataset.vnWorkspaceTool='settings';},leave:()=>{settingsPanel.leaveWorkspace();delete settingsPanel.getElement().dataset.vnWorkspaceTool;},back:()=>settingsPanel.backWithinWorkspace()});
  delete settingsPanel.getElement().dataset.vnWorkspaceTool;
  stage.workspace.onSettingsPage=page=>settingsPanel.openPage(page,{focus:true});
  stage.workspace.onOpenSettingsDestination=(destination,options)=>settingsPanel.openDestination(destination,options);
  stage.workspace.onReopenSpeechDock=(focusSelector)=>speechDock.openPopover(focusSelector);
  const speechSettings = new SpeechSettingsSection({
    mount: settingsPanel.voiceMount(),
    onSave: (speechPatch) => {
      ctx.sendToBackend({ type: "vn_set_config", patch: { speech: speechPatch }, chatId: chatId() });
    },
    listProfiles: () => speechTransport.listProfiles(new AbortController().signal),
    listVoices: (connectionId) => speechTransport.listVoices(connectionId, new AbortController().signal),
    getChatId: () => chatId(),
    getCast: () => {
      if (!turn) return [];
      const names = new Set<string>();
      if (turn.speaker?.trim()) names.add(turn.speaker.trim());
      for (const sp of turn.paragraphSpeakers ?? []) {
        if (sp && sp.trim()) names.add(sp.trim());
      }
      for (const c of turn.rpgState?.vitals?.companions ?? []) {
        if (c?.name?.trim()) names.add(c.name.trim());
      }
      return [...names].map((name) => ({ name }));
    },
  });
  settingsPanel.setVoiceFieldRevealer((fieldKey, options) => speechSettings.revealField(fieldKey, options));

  function chatId(): string {
    return ctx.getActiveChat().chatId ?? "";
  }

  let lastAnnouncedChatId = "";
  // True until the first vn_state answers the boot request; that reply decides
  // whether the view opens (autoEnter) or is explicitly closed.
  let bootPending = true;
  let stateRequestId: string | undefined;
  function requestState(options: { boot?: boolean;prepare?:boolean } = {}): void {
    const current = chatId();
    // Leaving a chat (home screen, or another chat) closes the previous view
    // explicitly; the backend must not keep paying for a chat nobody is watching.
    if (lastAnnouncedChatId && lastAnnouncedChatId !== current && active) {
      ctx.sendToBackend({ type: "vn_view", chatId: lastAnnouncedChatId, open: false });
    }
    lastAnnouncedChatId = current;
    stateRequestId = createUiId();
    for (const message of viewStateMessages(current, options.boot ? undefined : active)) {
      ctx.sendToBackend(message.type === "vn_get_state" ? { ...message, requestId: stateRequestId,...(options.prepare!==undefined?{prepare:options.prepare}:{}) } : message);
    }
    syncGameChoices();
    gameBridge?.request(current);
  }

  const connectionOptions: Record<"planner" | "image", readonly ConnectionCatalogOption[]> = { planner: [], image: [] };
  function requestConnectionCatalog(): void {
    // Listing is free (no model call). Keep the previous options visible while loading.
    settingsPanel?.setConnectionCatalog("planner", { status: "loading", options: connectionOptions.planner });
    settingsPanel?.setConnectionCatalog("image", { status: "loading", options: connectionOptions.image });
    imageStudio.setConnectionCatalog({ status: "loading", options: connectionOptions.image });
    ctx.sendToBackend({ type: "vn_get_connection_catalog" });
  }

  /**
   * Hand a host error to the stage as a structured `VnStageErrorInput`: the
   * stage renders the title, a collapsed technical detail, and a user-initiated
   * "Try again" only when `retryable` is true. Never retries by itself.
   */
  function reportStageError(error: HostStageError | null): void {
    if(error&&preparationActive){preparationActive=false;imageStudio.setPlanning(chatId(),false);stage.stopPreparationPreview();}
    stage.setError(error);
  }

  function registerOverrides(): void {
    const registerFn = getRegisterComponentOverride(ctx);
    if (!registerFn || overrideHandles.length > 0) return;
    const hiddenComponent = () => null;
    overrideHandles = (["BubbleMessage", "MinimalMessage", "InputArea"] as const).map((host) => registerFn({
      host,
      mode: "replace",
      priority: 10,
      component: hiddenComponent
    }));
  }

  function toggleVisualNovel(): void {
    try {
      if (active) deactivate();
      else activate();
    } catch (error) {
      stage.setError(error instanceof Error ? error.message : String(error));
      app.setVisible(true);
    }
  }

  function destroyOverrides(): void {
    for (const handle of overrideHandles.splice(0)) handle.destroy();
  }

  function activate(): void {
    if (destroyed || active) return;
    if (!supportsVisualNovelOverlay(ctx)) {
      throw new Error("This Lumiverse build does not expose the staging component override contract.");
    }
    active = true;
    stage.resume();
    const captureMessageId = turn?.messageId ?? ctx.messages.getLatestMessageId();
    panelCapture = captureMessageId ? { chatId: chatId(), messageId: captureMessageId, fingerprint: turn?.sourceFingerprint ?? null, cards: captureSimTrackerCards(ctx.dom.findMessageElement(captureMessageId), document) } : null;
    registerOverrides();
    app.setVisible(true);
    ensureHeaderLauncher();
    action.setLabel("Exit visual novel");
    headerLauncher.setActive(true);
    const activeChatId = chatId();
    if (!turn || turn.chatId !== activeChatId) {
      turn = null;
      imageStudio.setTurn(null);
    imageLibrary.setContext(null,0);
      settingsPanel?.setImagePreviewMetadata();
      loadedReadingCursor.load(null);
      stage.reset();
    }
    speech.setActive(true);
    speechDock.setOverlayActive(true);
    if (turn && activeChatId === turn.chatId) {
      void syncImageForParagraph(stage.getState().currentParagraphIndex);
    }
    requestState();
    stage.focus();
  }

  function deactivate(): void {
    pendingStoryDnaWrites.clear();
    clearStoryLore();
    if(turn){invalidatedReferenceTurn=referenceTurnToken(turn);turn=withoutReferenceHistory(turn);}stage.setReferenceHistory(undefined);
    characterFolio.setContext(null);imageStudio.setCharacterDnaLibrary(null);dnaRequests.clear();dnaTurnToken='';dnaChangedThisTurn=false;
    preparationActive=false;stage.clearPreparationPreview();imageStudio.setPlanning(chatId(),false);
    imageLibrary.close();sceneScrubber.clear();if(loadedReadingCursor.turn)loadedReadingCursor.load(withoutReferenceHistory(loadedReadingCursor.turn));
    if (destroyed) return;
    const wasActive = active;
    stage.suspend();
    imageStudio.closeQuickReview();
    if (wasActive) saveCursor(stage.getState().currentParagraphIndex, true);
    stage.showReaderText();
    active = false;
    clearPendingChoice("The reader closed before the choice was confirmed.");
    directorScope = null;
    directorDnaChat = null;
    quickDirector?.close(false);
    quickTuner?.close(false);
    // Tell the backend this chat's view closed so it stops paying for the
    // in-flight batch and skips upcoming replies. Only when actually open;
    // repeats would be harmless (the backend close is idempotent).
    const activeChatId = chatId();
    if (wasActive && activeChatId) ctx.sendToBackend({ type: "vn_view", chatId: activeChatId, open: false });
    // Closing the view stops speech, aborts any request, and clears the session cache.
    stage.toggleAutoPlay(false);
    speech.setActive(false);
    speechDock.setOverlayActive(false);
    audioEngine.stopAll();currentBgm=null;turnOpeningBgm=null;turnOpeningLocation=null;musicScope="";lastSynergyArcKey="";
    destroyOverrides();
    app.setVisible(false);
    stage.setCastTurn(null,0);
    action.setLabel("Open visual novel");
    headerLauncher.setActive(false);
  }

  async function submit(content: string): Promise<void> {
    const activeChatId = chatId();
    if (!activeChatId) throw new Error("No chat is active.");
    const trimmed = content.trim();
    if (!trimmed) throw new Error("Enter a response first.");
    const requestId = createUiId();
    ctx.sendToBackend({ type: "vn_submit", chatId: activeChatId, content: trimmed, requestId });
  }

  async function commitChoice(choiceId: string, content: string): Promise<void> {
    const source = loadedReadingCursor.turn;
    const position = loadedReadingCursor.position(stage.getState().currentParagraphIndex);
    if (!source || !position || position.key.chatId !== chatId() || pendingChoice || configRef.current?.mode !== "cyoa") {
      throw new Error("This choice is no longer available.");
    }
    const requestId = createUiId();
    const completion = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => clearPendingChoice("Choice status is unknown. Check the chat before trying again."), 20_000);
      pendingChoice = { requestId, source, text: content, timer, resolve, reject };
    });
    try {
      ctx.sendToBackend({ type: "vn_submit", chatId: source.chatId, requestId, content,
        choiceScope: { key: position.key, choiceId, paragraphIndex: position.paragraphIndex } });
    } catch (error) {
      clearPendingChoice(error instanceof Error ? error.message : String(error));
    }
    await completion;
  }

  async function handleUserSubmission(content: string): Promise<void> {
    const trimmed = content.trim();
    if (!trimmed) throw new Error("Enter a response first.");
    const userSpeaker = turn?.userSpeaker || "You";
    speech.setCursor(null);
    stage.presentUserParagraph(trimmed, userSpeaker);
    await submit(trimmed);
  }

  async function syncImageForParagraph(paragraphIndex: number): Promise<void> {
    if (!turn) return;
    characterFolio.syncFromTurn(turn,paragraphIndex);
    const sourceTurn = turn;
    const assetFailure = currentAssetFailure(turn, paragraphIndex);
    if (assetFailure) reportStageError(assetFailure);
    // Both selectors are reveal-bounded; never substitute an unread ready image.
    const castAsset = stage.setCastTurn(turn,paragraphIndex);
    const fallbackAsset = selectCurrentImage(turn, paragraphIndex);
    const hasPendingCastBackground = Boolean(configRef.current?.castMode && turn.assets.some(a => a.paragraphIndex <= paragraphIndex && a.stageAsset?.role === "background" && (a.status === "queued" || a.status === "generating")));
    const asset = castAsset ?? (hasPendingCastBackground && fallbackAsset?.stageAsset?.role === "portrait" ? null : fallbackAsset);
    const candidates = asset ? sceneImageCandidatesFor(asset) : [];
    const sceneUrl = candidates[0] ?? null;
    const upcomingUrls: string[] = [];
    for (const candidateAsset of sourceTurn.assets) {
      if ((candidateAsset.paragraphIndex === paragraphIndex + 1 || candidateAsset.paragraphIndex === paragraphIndex + 2) && (candidateAsset.status === 'generated' || candidateAsset.status === 'browser_ready')) {
        const nextUrl = sceneImageCandidatesFor(candidateAsset)[0];
        if (nextUrl) upcomingUrls.push(nextUrl);
      }
    }
    if (upcomingUrls.length > 0) stage.predecodeUpcomingImages(upcomingUrls);
    if (!asset || !sceneUrl) {
      vnDebug("image sync", `p${paragraphIndex}`, "no decodable asset yet");
      return;
    }
    vnDebug("image sync", `p${paragraphIndex}`, `using cue p${asset.paragraphIndex}`, asset.status, sceneUrl, asset.imageUrl ?? "(no host url)");
    const loaded = await stage.setSceneImage({
      url: sceneUrl,
      ...(candidates.length > 1 ? { fallbackUrls: candidates.slice(1) } : {}),
      ...(asset.presentation ? { presentation: asset.presentation } : {}),
      alt: `Generated scene for paragraph ${asset.paragraphIndex + 1}`,
      requestId: `${sourceTurn.chatId}:${sourceTurn.messageId}:${sourceTurn.swipeId}:${sourceTurn.sourceFingerprint}:${sourceTurn.revision}:${asset.jobId}:${asset.imageId ?? asset.imageUrl}`
    });
    if (!loaded || asset.status === "browser_ready" || !turn || !active
      || !sameTurnIdentity(sourceTurn, turn) || sourceTurn.revision !== turn.revision || sourceTurn.swipeId !== turn.swipeId
      || !turn.assets.some(candidate => candidate.jobId === asset.jobId && candidate.imageId === asset.imageId && candidate.imageUrl === asset.imageUrl)) return;
    const acknowledgementKey = `${sourceTurn.chatId}:${sourceTurn.messageId}:${sourceTurn.swipeId}:${sourceTurn.sourceFingerprint}:${sourceTurn.revision}:${asset.jobId}:${asset.imageId ?? asset.imageUrl}`;
    if (acknowledgedAssets.has(acknowledgementKey)) return;
    acknowledgedAssets.add(acknowledgementKey);
    ctx.sendToBackend({
      type: "vn_asset_ready",
      chatId: sourceTurn.chatId,
      messageId: sourceTurn.messageId,
      jobId: asset.jobId,
      sourceFingerprint: sourceTurn.sourceFingerprint,
      swipeId: sourceTurn.swipeId,
      revision: sourceTurn.revision,
      imageId: asset.imageId,
      imageUrl: asset.imageUrl
    });
  }

  /**
   * Apply an incoming turn delivery. Re-broadcasting the SAME logical turn must
   * not reset the cursor back to paragraph 0 (a GENERATION_ENDED followed by a
   * MESSAGE_EDITED/SWIPE_EDITED/MESSAGE_SWIPED reconcile, or a `vn_retry_turn`,
   * re-sends the identical turn). A genuinely different turn within the same
   * chat preserves the previous scene image until the new turn's scene image is
   * generated, preventing a blank screen between turns.
   */
  function applyTurn(next: TurnView, previous: TurnView | null): void {
    if (next.chatId !== chatId()) return;
    if (turn && sameTurnIdentity(turn, next) && turn.swipeId === next.swipeId && next.revision < turn.revision) return;
    preparationActive=false;imageStudio.setPlanning(next.chatId,false);
    const previewCursor=stage.preparationCursorFor(next);
    if (panelCapture) {
      if (panelCapture.chatId !== next.chatId || panelCapture.messageId !== next.messageId || (panelCapture.fingerprint !== null && panelCapture.fingerprint !== next.sourceFingerprint)) panelCapture = null;
      else panelCapture.fingerprint = next.sourceFingerprint;
    }
    if(!turn||turn.chatId!==next.chatId||turn.messageId!==next.messageId||turn.sourceFingerprint!==next.sourceFingerprint||turn.swipeId!==next.swipeId||turn.revision!==next.revision)retryQueue=null;
    if (pendingChoice && referenceTurnToken(pendingChoice.source) !== referenceTurnToken(next)) {
      clearPendingChoice("The active reply changed.");
    }
    turn = next;
    stage.setBondBranch(JSON.stringify([next.chatId, next.messageId, next.sourceFingerprint, next.swipeId]));
    imageStudio.setTurn(next);
    const nextDnaToken=JSON.stringify([next.chatId,next.messageId,next.sourceFingerprint,next.swipeId,next.revision]);dnaChangedThisTurn=nextDnaToken!==dnaTurnToken;if(dnaChangedThisTurn){characterFolio.invalidateContext();for(const[id,r]of dnaRequests)if(dnaTurnScoped(r.action))dnaRequests.delete(id);dnaTurnToken=nextDnaToken;}
    characterFolio.setContext(next.chatId);
    imageStudio.setCharacterDnaLibrary(null);

    if (dnaChangedThisTurn && next?.chatId) {
      if (readingPositionTimer) clearTimeout(readingPositionTimer);
      readingPositionTimer = null;
      sendDna({action:'list'});
      ctx.sendToBackend({ type: 'vn_location_art', version: 1, chatId: next.chatId, requestId: createUiId(), action: 'list' });
      clearStoryLore();
    }
    imageLibrary.setContext(next,stage.getState().currentParagraphIndex);
    settingsPanel?.setImagePreviewMetadata(next?.imageRequests?.at(-1)?.imagePromptMetadata);
    imageStudio.setCursor(stage.getState().currentParagraphIndex);
    stage.setAssetProgress(computeAssetProgress(next,retryQueue,localPictureOperations));
    stage.workspace.setAttention(computeReviewAttention(next,localPictureOperations));
    const decision = decideTurnApplication(loadedReadingCursor.turn, next, stage.getState().currentParagraphIndex, active, stage.getState().paragraphs.length > 0);
    vnDebug("turn decision", decision.kind, {
      message: next.messageId,
      paragraphs: next.paragraphs.length,
      choices: next.choices.length,
      status: next.status
    });
    if (decision.kind === "none") return;
    if (decision.kind === "planning") {
      stage.workspace.setResume(null);
      speech.setCursor(null);
      stage.setPhase("planning");
      return;
    }
    if (decision.kind === "error") {
      stage.workspace.setResume(null);
      stage.stopPreparationPreview();
      speech.setCursor(null);
      reportStageError(describePlanningFailure(next));
      return;
    }
    const recovering = decision.kind === "same-turn" && (stage.getState().phase === "planning" || stage.getState().phase === "error");
    if (decision.kind === "same-turn" && !recovering) {
      stage.setReferenceHistory(next.referenceHistory);
      audioEngine.setBgmAttenuation(effectiveBgmAttenuation(next,decision.paragraphIndex));
      syncMusicChoices(next,decision.paragraphIndex);syncAudioForParagraph(next,decision.paragraphIndex,false);
      loadedReadingCursor.load(next);
      if (!latestStoryDnaRequestId) refreshStoryLore();
      if(imageLibrary.isOpen())syncReadingHistory();
      // Identical cursor identity: SpeechController treats this as a no-op, so
      // a same-turn rebroadcast (e.g. an image/asset update) never replays speech.
      syncSpeechCursor(next, decision.paragraphIndex);
      panels.setTurn(next, decision.paragraphIndex);
      stage.setTurnPanels?.(next.panels, `${next.chatId}:${next.messageId}:${next.swipeId}:${next.sourceFingerprint}`);
      stage.setPresetMechanics?.({ thoughtPeeks: next.thoughtPeeks, sageInsights: next.sageInsights, fateOutcomes: next.fateOutcomes, meanwhileCutaways: next.meanwhileCutaways, atmosphereHint: next.atmosphereHint, inventorySnapshot: next.inventorySnapshot });
      void syncImageForParagraph(decision.paragraphIndex);
      return;
    }
    const requestedMode = configRef.current?.mode ?? "standard";
    panels.setTurn(next, 0);
    stage.setTurnPanels?.(next.panels, `${next.chatId}:${next.messageId}:${next.swipeId}:${next.sourceFingerprint}`);
    const mode = requestedMode;
    const preserveImage = shouldPreserveImage(previous, next);
    if(syncMusicChoices(next,0)){turnOpeningBgm=preserveImage?currentBgm:null;turnOpeningLocation=preserveImage&&loadedReadingCursor.turn?locationForPosition(loadedReadingCursor.turn,stage.getState().currentParagraphIndex):null;}
    const revised = decision.kind === "revised-turn" || recovering;
    const draft = revised ? stage.getState().draft : "";
    const restored = decision.kind === "revised-turn" || decision.kind === "same-turn" ? Math.min(decision.paragraphIndex, Math.max(0, next.paragraphs.length - 1)) : restoreReadingPosition(savedReadingPosition, next);
    const cursor = previewCursor ?? restored ?? 0;
    const resume = !loadedReadingCursor.turn && previewCursor===null && restored!==null ? resumeCardModel(savedReadingPosition,next,{allowOpeningBeatOnHiatus:true}) : null;
    if (restored !== null || previewCursor!==null) { stage.toggleAutoPlay(false); stage.toggleSkip(false); }
    stage.clearPreparationPreview();
    stage.showReaderText();
    stage.setSwipeIndex(next.swipeId);
    stage.setTurnPanels?.(undefined, "");
    stage.loadTurn({ ...stageTurnInput(next, mode, preserveImage, configRef.current?.effectIntensity ?? "full"), initialParagraphIndex: cursor, suppressResumeNotice: Boolean(resume) });
    stage.setTurnPanels?.(next.panels, `${next.chatId}:${next.messageId}:${next.swipeId}:${next.sourceFingerprint}`);
    stage.setPresetMechanics?.({ thoughtPeeks: next.thoughtPeeks, sageInsights: next.sageInsights, fateOutcomes: next.fateOutcomes, meanwhileCutaways: next.meanwhileCutaways, atmosphereHint: next.atmosphereHint, inventorySnapshot: next.inventorySnapshot });
    if (configRef.current?.arcPacingSynergyEnabled !== false && next.arcPacing && (next.arcPacing.arc || next.arcPacing.act)) {
      const arcKey = `${next.arcPacing.arc ?? ""}::${next.arcPacing.act ?? ""}`;
      if (arcKey !== lastSynergyArcKey) {
        lastSynergyArcKey = arcKey;
        const eyebrow = next.arcPacing.act ? `ACT · ${next.arcPacing.act.toUpperCase()}` : "STORY ARC";
        const title = next.arcPacing.arc || `Act: ${next.arcPacing.act}`;
        const subtitle = [next.arcPacing.genre, next.arcPacing.pacing].filter(Boolean).join(" · ");
        stage.triggerChapterCard?.(title, subtitle, eyebrow);
      }
    }
    stage.setChoiceEchoes(next.choiceEchoes);
    // Loading a turn resets store progress. Restore it after the new stage exists.
    stage.setAssetProgress(computeAssetProgress(next,retryQueue,localPictureOperations));
    stage.setParagraphArtStates?.(paragraphArtStatesForTurn(next));
    stage.setParagraphAudioCues?.(next.audioCues);
    stage.workspace.setAttention(computeReviewAttention(next,localPictureOperations));
    if (revised) stage.restoreReplyDraft(draft);
    loadedReadingCursor.load(next);
    refreshStoryLore();
    if(imageLibrary.isOpen())syncReadingHistory();
    stage.workspace.setResume(resume);
    syncMusicChoices(next,cursor);
    panels.setCursor(cursor);
    imageStudio.setCursor(cursor);
      imageLibrary.setContext(turn,stage.getState().currentParagraphIndex);
    if (restored !== null || previewCursor!==null) speech.setCursor(cursorForTurn(next, cursor), { autoplay: false }); else syncSpeechCursor(next, 0);
    void syncImageForParagraph(cursor);
    audioEngine.setBgmAttenuation(effectiveBgmAttenuation(next,cursor));
    syncAudioForParagraph(next,cursor,restored===null&&previewCursor===null);
  }

  function routeBackend(payload: unknown): void {
    const type = messageType(payload);
    if(type==='vn_narrative_preview'){
      const parsed=NarrativePreviewSchema.safeParse(payload);if(!parsed.success)return;
      const preview=parsed.data;
      if(!active||!preparationActive||preview.chatId!==chatId()||(preview.sessionId!==stateRequestId&&preview.sessionId!=='__open__')||stage.isReadingUserParagraph())return;
      const latest=ctx.messages.getLatestMessageId();if(latest&&latest!==preview.messageId)return;
      // Replanning an already displayed reply keeps its existing controls and local draft.
      if(turn&&turn.chatId===preview.chatId&&turn.messageId===preview.messageId&&turn.swipeId===preview.swipeId&&turn.sourceFingerprint===preview.sourceFingerprint)return;
      speech.setCursor(null);stage.showPreparationPreview(preview);return;
    }
    const message = payload as BackendResponse;
    if(message.type==='vn_image_activity'){if(message.chatId===chatId())imageStudio.setImageActivity(message.chatId,message.activity);return;}
    if(message.type==='vn_reference_history_invalidated'){
      if(message.chatId!==chatId())return;
      if(turn){invalidatedReferenceTurn=referenceTurnToken(turn);turn=withoutReferenceHistory(turn);}
      stage.setReferenceHistory(undefined);if(loadedReadingCursor.turn)loadedReadingCursor.load(withoutReferenceHistory(loadedReadingCursor.turn));if(imageLibrary.isOpen())syncReadingHistory();if(active)requestState({prepare:false});return;
    }
    if(message.type==='vn_image_library'){imageLibrary.receive(message.chatId,message.requestId,message.page);return;}
    if(message.type==='vn_error'&&message.operation==='vn_image_library'){imageLibrary.error(message.chatId??'',message.requestId,message.error);return;}
    if(message.type==='vn_location_look'){imageLibrary.setLocationArtResult(message.note??`Saved look for ${message.location}.`);return;}
    if(message.type==='vn_error'&&message.operation==='vn_set_location_art'){imageLibrary.setLocationArtResult(message.error);return;}
    if (message.type === "vn_external_image") {
      if (message.result.status !== "accepted") externalReview.result(message.result.chatId, message.result.requestId);
      imageBridge.result(message.result); return;
    }
    if (message.type === "vn_external_image_review") {
      if (message.chatId === chatId() && imageBridge.owns(message.chatId, message.requestId)) externalReview.receive(message);
      return;
    }
    if (message.type === "vn_error" && message.operation === "vn_external_image_review") {
      externalReview.error(message.chatId, message.requestId, message.error); return;
    }
    if (message.type === "vn_panel_template") {
      const pending = panelRequests.get(message.requestId);
      if (!pending) return;
      panelRequests.delete(message.requestId); clearTimeout(pending.timer);
      if (message.error || message.chatId !== chatId()) pending.reject(new Error(message.error ?? "The active chat changed."));
      else pending.resolve(message.template ?? "");
      return;
    }
    if (type && type !== "vn_asset") vnDebug("received", type, payload);
    if (type === "vn_connection_catalog" && message.type === "vn_connection_catalog") {
      const states = connectionCatalogStates(message);
      connectionOptions.planner = states.planner.options;
      connectionOptions.image = states.image.options;
      settingsPanel?.setConnectionCatalog("planner", states.planner);
      settingsPanel?.setConnectionCatalog("image", states.image);
      imageStudio.setConnectionCatalog(states.image);
      return;
    }
    if(type==='vn_presentation_rules'&&message.type==='vn_presentation_rules'){settingsPanel?.setPresentationRules(message.chatId,message.requestId,message.catalog);imageStudio.setPresentationRules(message.chatId,message.requestId,message.catalog);return;}
    if(type==='vn_error'&&message.type==='vn_error'&&message.operation==='vn_presentation_rules'){settingsPanel?.presentationRulesError(message.error,message.requestId);imageStudio.presentationRulesError(message.error,message.requestId);return;}
    if(type==='vn_cast_context'&&message.type==='vn_cast_context'){settingsPanel?.setCastContext(message.chatId,message.requestId,message.scan);return;}
    if(type==='vn_character_dna'&&message.type==='vn_character_dna'){
      const owner=dnaRequests.get(message.requestId);dnaRequests.delete(message.requestId);
      if(!owner||(dnaTurnScoped(owner.action)&&owner.turnToken!==dnaTurnToken)||owner.chatId!==message.chatId||message.chatId!==chatId()||message.chatId!==characterFolio.getContext())return;
      dnaRevision=message.library.revision??0;
      if(message.compiledPrompt&&message.compiledForId){characterFolio.applyCompiledPrompt(message.compiledForId,message.compiledPrompt);return;}
      characterFolio.setLibrary(message.library,owner.action!=='list',owner.saved);
      characterFolio.setGalleries(message.characterGalleries);
      directorDnaChat = message.chatId;
      characterAliasesMap.clear();
      for (const dna of Object.values(message.library.characters)) {
        const allNames = [dna.name, ...(dna.aliases ?? [])].map((n) => n.trim()).filter(Boolean);
        for (const key of allNames) characterAliasesMap.set(key.toLocaleLowerCase(), allNames);
      }
      stage.setCharacterDnaLibrary(message.library.characters, owner.turnToken === dnaTurnToken);
      imageStudio.setCharacterDnaLibrary(message.library.characters);
      if(message.proposal)characterFolio.setProposal(message.proposal);
      return;
    }
    if(type==='vn_character_dna_progress'&&message.type==='vn_character_dna_progress'){
      const owner=dnaRequests.get(message.requestId);
      if(!owner||(dnaTurnScoped(owner.action)&&owner.turnToken!==dnaTurnToken)||owner.chatId!==message.chatId||message.chatId!==chatId()||message.chatId!==characterFolio.getContext())return;
      characterFolio.setProgress(message);
      return;
    }
    if(type==='vn_error'&&message.type==='vn_error'&&message.operation==='vn_character_dna'){
      const owner=message.requestId?dnaRequests.get(message.requestId):undefined;if(message.requestId)dnaRequests.delete(message.requestId);
      if(owner&&(!dnaTurnScoped(owner.action)||owner.turnToken===dnaTurnToken)&&owner.chatId===chatId()&&owner.chatId===characterFolio.getContext()){characterFolio.showError(message.error);if(message.error.includes('DNA changed'))sendDna({action:'list'});}
      return;
    }
    if (type === 'vn_story_autofill' && message.type === 'vn_story_autofill') {
      if (message.chatId === chatId() && finishStoryAutofill(message.requestId, message.result) && 'saved' in message.result) {
        refreshStoryLore();
      }
      return;
    }
    if (type === 'vn_story_dna' && message.type === 'vn_story_dna') {
      if (message.chatId !== chatId()) return;
      if (!message.requestId || message.requestId === latestStoryDnaRequestId) {
        stage.setStoryDna(message.storyDna);
        characterFolio.setStoryDna(message.storyDna);
      }
      else if (pendingStoryDnaWrites.delete(message.requestId)) refreshStoryLore();
      return;
    }
    if (type === 'vn_error' && message.type === 'vn_error' && message.operation === 'vn_story_dna') {
      if (message.requestId && message.chatId === chatId() && finishStoryAutofill(message.requestId, { error: message.error })) return;
      const accepted = !message.requestId || message.requestId === latestStoryDnaRequestId || pendingStoryDnaWrites.delete(message.requestId);
      if (accepted && (!message.chatId || message.chatId === chatId())) stage.setStoryDnaError(message.error);
      return;
    }
    if(type==='vn_cast_art'&&message.type==='vn_cast_art'){const accepted=settingsPanel?.setCastArt(message.chatId,message.requestId,message.library);if(accepted&&active&&turn&&message.chatId===chatId())ctx.sendToBackend({type:'vn_get_state',chatId:message.chatId,viewOpen:true,prepare:false});return;}
    if(type==='vn_cast_gallery'&&message.type==='vn_cast_gallery'){settingsPanel?.setCastGallery(message.chatId,message.requestId,message.gallery);return;}
    if(type==='vn_error'&&message.type==='vn_error'&&message.operation==='vn_cast_gallery'){if(message.chatId===chatId())settingsPanel?.castArtError(message.error,message.requestId);return;}
    if(type==='vn_cast_art_notice'&&message.type==='vn_cast_art_notice'){if(message.chatId===chatId())settingsPanel?.castArtNotice(message.error);return;}
    if(type==='vn_error'&&message.type==='vn_error'&&message.operation==='vn_cast_art'){if(!message.chatId||message.chatId===chatId())settingsPanel?.castArtError(message.error,message.requestId);return;}
    if(type==='vn_location_art'&&message.type==='vn_location_art'){settingsPanel?.setLocationArt(message.chatId,message.requestId,message.library);if(message.chatId===chatId())stage.setLocationArtLibrary(message.library);return;}
    if(type==='vn_location_art_notice'&&message.type==='vn_location_art_notice'){if(message.chatId===chatId())settingsPanel?.locationArtNotice(message.error);return;}
    if(type==='vn_error'&&message.type==='vn_error'&&message.operation==='vn_location_art'){if(!message.chatId||message.chatId===chatId())settingsPanel?.locationArtError(message.error,message.requestId);return;}
    if(type==='vn_context_sources' && message.type==='vn_context_sources') {settingsPanel?.setContextSourceReport(message.report);return;}
    if(type==='vn_error' && message.type==='vn_error' && message.operation==='vn_get_context_sources') {if(!message.chatId||message.chatId===chatId())settingsPanel?.contextSourceError(message.requestId);return;}
    if (type === "vn_system_one_key_status" && message.type === "vn_system_one_key_status") {
      settingsPanel?.setSystemOneKeyStatus(message.saved);
      return;
    }
    if (type === "vn_audio_scanned" && message.type === "vn_audio_scanned") {
      settingsPanel?.setAudioStatus(`Scanned ${message.bgmCount} BGM, ${message.sfxCount} SFX.`);
      settingsPanel?.setAudioLibrary?.({ bgmCount: message.bgmCount, sfxCount: message.sfxCount });
      return;
    }
    if (type === "vn_state" && message.type === "vn_state") {
      if (message.chatId !== chatId() || (message.requestId !== undefined && message.requestId !== stateRequestId)) return;
      resumeRecovery.acknowledge(message.requestId);
      configRef.current = message.config;
      syncQuickDirectorNote();
      try {
        const rememberStory = configRef.current.readerPreferences?.rememberStoryTheme !== undefined
          ? configRef.current.readerPreferences.rememberStoryTheme
          : globalThis.localStorage?.getItem("lumiglyphics.rememberStoryTheme") !== "false";
        if (rememberStory) {
          const rememberedPreset = globalThis.localStorage?.getItem(`lumiglyphics.storyTheme.${message.chatId}`);
          if (rememberedPreset && rememberedPreset !== configRef.current.themePreset) {
            configRef.current = { ...configRef.current, themePreset: rememberedPreset as VisualNovelConfig["themePreset"] };
          }
        }
        if (configRef.current.readerPreferences?.cinemaLetterbox !== undefined) {
          stage.setCinemaLetterbox(configRef.current.readerPreferences.cinemaLetterbox);
        }
      } catch {}
      savedReadingPosition = message.readingPosition ?? null;
      imageStudio.setReview(message.config.reviewImages);
      imageStudio.setConfig(message.config);
      imageBridge.fit(message.config.sceneImageFit);
      applyVisualConfigToStage(stage, configRef.current);
      if(imageLibrary.isOpen())syncReadingHistory();

      audioEngine.setBgmVolume(configRef.current.bgmVolume);
      audioEngine.setSfxVolume(configRef.current.sfxVolume);
      audioEngine.setAmbientVolume(configRef.current.ambientVolume);
      audioEngine.setBuiltInAudioEnabled(configRef.current.builtInAudioEnabled);
      if (turn && active) syncAudioForParagraph(turn, stage.getState().currentParagraphIndex, false);
      speech.setSettings(configRef.current.speech);
      speechDock.setEnabled(configRef.current.speech.enabled);
      syncSpeechDockSetup();
      speechSettings?.setConfig(configRef.current.speech);
      settingsPanel?.setConfig(configRef.current);
      if (message.lastSeenReleaseVersion !== undefined) {
        settingsPanel?.setUpdateNotice(message.lastSeenReleaseVersion, (version) => {
          ctx.sendToBackend({ type: "vn_ack_update_notice", version });
        });
      }
      quickTuner?.setConfig(configRef.current);
      quickDirector?.setPreset(configRef.current.themePreset);
      syncQuickDirectorNote();
      if (configRef.current?.autoEnter && !active) activate();
      if (bootPending) {
        // The boot request said nothing about the view. Now that the config is
        // known: autoEnter has just reopened it; otherwise the view the backend
        // may still hold open from before the reload is closed for real.
        bootPending = false;
        const bootChatId = chatId();
        if (!active && bootChatId) ctx.sendToBackend({ type: "vn_view", chatId: bootChatId, open: false });
      }
      if(message.imageActivity)imageStudio.setImageActivity(message.chatId,message.imageActivity);
      if (message.turn && message.turn.chatId === chatId()) {
        const next=invalidatedReferenceTurn===referenceTurnToken(message.turn)&&message.requestId!==stateRequestId?withoutReferenceHistory(message.turn):message.turn;
        applyTurn(next, turn);
      } else {
        turn = null;
        imageStudio.setTurn(null);
    imageLibrary.setContext(null,0);
      settingsPanel?.setImagePreviewMetadata();
        speech.setCursor(null);
        panels.setTurn(null);
    stage.setTurnPanels?.(undefined, "");
        loadedReadingCursor.load(null);
        stage.reset();
        if (active) stage.setPhase("idle");
      }
      return;
    }
    if (type === "vn_config" && message.type === "vn_config") {
      if (JSON.stringify(configRef.current?.sidecarCollection) !== JSON.stringify(message.config.sidecarCollection)) {
        settingsPanel?.setSidecarStatus("");
      }
      imageBridge.fit(message.config.sceneImageFit);
      // The echo of a persisted config is the only save acknowledgment the
      // transport offers; "saved" is claimed here and nowhere earlier.
      const castWasEnabled=configRef.current?.castMode??false;
      const rememberedBefore=Boolean(configRef.current?.tooltips.enabled&&configRef.current.tooltips.rememberReferences);
      configRef.current = message.config;
      syncQuickDirectorNote();
      if(!rememberedBefore&&message.config.tooltips.enabled&&message.config.tooltips.rememberReferences&&active)requestState({prepare:false});
      if(!castWasEnabled&&message.config.castMode&&active&&turn)ctx.sendToBackend({type:"vn_get_state",chatId:chatId(),viewOpen:true});
      imageStudio.setReview(message.config.reviewImages);
      imageStudio.setConfig(message.config);
      applyVisualConfigToStage(stage, configRef.current);
      if(imageLibrary.isOpen())syncReadingHistory();
      if(turn && active)void syncImageForParagraph(stage.getState().currentParagraphIndex);
      audioEngine.setBgmVolume(configRef.current.bgmVolume);
      audioEngine.setSfxVolume(configRef.current.sfxVolume);
      audioEngine.setAmbientVolume(configRef.current.ambientVolume);
      audioEngine.setBuiltInAudioEnabled(configRef.current.builtInAudioEnabled);
      if (turn && active) syncAudioForParagraph(turn, stage.getState().currentParagraphIndex, false);
      speech.setSettings(configRef.current.speech);
      speechDock.setEnabled(configRef.current.speech.enabled);
      syncSpeechDockSetup();
      speechSettings?.setConfig(configRef.current.speech);
      settingsPanel?.setConfig(configRef.current, message.requestId);
      quickTuner?.setConfig(configRef.current);
      quickDirector?.setPreset(configRef.current.themePreset);
      syncQuickDirectorNote();
      settingsPanel?.setSaveStatus?.({ kind: "saved" }, message.requestId);
      return;
    }
    if (type === "vn_turn" && message.type === "vn_turn") {
      if (message.turn.chatId !== chatId()) return;
      // Uncorrelated late turn broadcasts cannot restore invalidated history.
      // A fresh correlated vn_state may restore it after read-only validation.
      const next=invalidatedReferenceTurn===referenceTurnToken(message.turn)?withoutReferenceHistory(message.turn):message.turn;
      if (stage.isReadingUserParagraph()) {
        pendingNextTurn = next;
      } else {
        applyTurn(next, turn);
        if (next.plannerMode === "fallback") {
          stage.setActivity?.("Scene planner fell back to basic mode — open Art Studio or Replan to retry cast & location detection.", "warning");
        }
      }
      return;
    }
    if (type === "vn_choice_saved" && message.type === "vn_choice_saved") {
      const pending = pendingChoice;
      if (!pending || message.chatId !== chatId() || message.requestId !== pending.requestId) return;
      pendingChoice = null;
      clearTimeout(pending.timer);
      if (active && turn && referenceTurnToken(turn) === referenceTurnToken(pending.source)) {
        speech.setCursor(null);
        stage.presentUserParagraph(pending.text, turn.userSpeaker || "You");
        if (message.generationError) reportStageError({
          message: "Your choice was saved. Lumiverse could not start the next reply.",
          detail: message.generationError, source: "generation", retryable: false,
        });
      }
      pending.resolve();
      return;
    }
    if (type === "vn_sidecar_status" && message.type === "vn_sidecar_status") {
      if (turn && turn.chatId === message.chatId && turn.messageId === message.messageId &&
          turn.swipeId === message.swipeId && turn.sourceFingerprint === message.sourceFingerprint && turn.revision === message.revision) {
        settingsPanel?.setSidecarStatus(message.notice, message.receipt);
      }
      return;
    }
    if (type === "vn_text_filter_preview" && message.type === "vn_text_filter_preview") {
      if (message.chatId === chatId()) {
        settingsPanel?.setTextFilterPreview(message);
      }
      return;
    }
    if (type === "vn_text_filter_suggestion" && message.type === "vn_text_filter_suggestion") {
      if (message.chatId === chatId()) {
        settingsPanel?.setTextFilterSuggestion(message);
      }
      return;
    }
    if (type === "vn_chat_lore_cleaned" && message.type === "vn_chat_lore_cleaned") {
      if (message.chatId === chatId()) {
        settingsPanel?.setCleanupLoreStatus(message.summary);
      }
      return;
    }
    if (type === "vn_turn_lore_patch" && message.type === "vn_turn_lore_patch") {
      if (!turn || turn.chatId !== message.chatId || turn.messageId !== message.messageId || turn.swipeId !== message.swipeId || turn.sourceFingerprint !== message.sourceFingerprint || turn.revision !== message.revision) return;
      if (message.speechDirections !== undefined) {
        const loaded = loadedReadingCursor.turn;
        turn = { ...turn, speechDirections: message.speechDirections };
        if (loaded && loaded.chatId === turn.chatId && loaded.messageId === turn.messageId
          && loaded.swipeId === turn.swipeId && loaded.sourceFingerprint === turn.sourceFingerprint && loaded.revision === turn.revision) {
          const refreshed = { ...loaded, speechDirections: message.speechDirections };
          loadedReadingCursor.load(refreshed);
          if (!stage.isReadingUserParagraph()) speech.setCursor(cursorForTurn(refreshed, stage.getState().currentParagraphIndex), { autoplay: false });
        }
      }
      const allowReferenceHistory = invalidatedReferenceTurn !== referenceTurnToken(turn);
      const nextReferenceHistory = allowReferenceHistory ? message.referenceHistory : undefined;
      const patchedParagraphs = message.paragraphTexts?.length
        ? turn.paragraphs.map((p, idx) => {
            const patch = message.paragraphTexts?.find((entry) => entry.index === idx);
            return patch ? patch.text : p;
          })
        : turn.paragraphs;
      turn = {
        ...turn,
        paragraphs: patchedParagraphs,
        ...(message.presentation !== undefined ? { presentation: message.presentation } : {}),
        ...(nextReferenceHistory !== undefined ? { referenceHistory: nextReferenceHistory } : {}),
      };
      loadedReadingCursor.load(turn);
      stage.patchTurnLore({
        presentation: message.presentation,
        referenceHistory: nextReferenceHistory,
        paragraphTexts: message.paragraphTexts,
      });
      refreshStoryLore();
      return;
    }
    if (type === "vn_document_image" && message.type === "vn_document_image") {
      if (message.requestId) documentArtRequests.delete(message.requestId);
      if (!turn || turn.chatId !== message.chatId || turn.messageId !== message.messageId || turn.swipeId !== message.swipeId || turn.sourceFingerprint !== message.sourceFingerprint) return;
      if (message.revision !== undefined && message.revision !== turn.revision) return;
      if (message.status === "ready" && message.imageId && message.imageUrl) {
        turn = {
          ...turn,
          documentAssets: {
            ...(turn.documentAssets ?? {}),
            [message.documentId]: {
              documentId: message.documentId,
              contentHash: message.contentHash,
              imageId: message.imageId,
              imageUrl: message.imageUrl,
            },
          },
        };
      }
      stage.applyDocumentImageStatus?.(message);
      return;
    }
    if (type === "vn_asset" && message.type === "vn_asset") {
      vnDebug("received vn_asset", `p${message.asset.paragraphIndex}`, message.asset.status, message.asset.imageUrl ?? "(no url)", (!turn || turn.chatId !== message.chatId || turn.messageId !== message.messageId) ? "(ignored: not the active turn)" : "");
      if (!turn || turn.chatId !== message.chatId || turn.messageId !== message.messageId) return;
      if ((message.sourceFingerprint !== undefined && message.sourceFingerprint !== turn.sourceFingerprint)
        || (message.revision !== undefined && message.revision !== turn.revision)
        || (message.swipeId !== undefined && message.swipeId !== turn.swipeId)) return;
      turn = replaceAsset(turn, message.asset);
      imageStudio.setTurn(turn);
      imageLibrary.setContext(turn,stage.getState().currentParagraphIndex);
      settingsPanel?.setImagePreviewMetadata(turn?.imageRequests?.at(-1)?.imagePromptMetadata);
      stage.setAssetProgress(computeAssetProgress(turn,retryQueue,localPictureOperations));
      stage.workspace.setAttention(computeReviewAttention(turn,localPictureOperations));
      const cursor = stage.getState().currentParagraphIndex;
      if (message.asset.paragraphIndex <= cursor || !stage.getState().displayedImage) void syncImageForParagraph(cursor);
      return;
    }
    if(type==="vn_image_retry_queue"&&message.type==="vn_image_retry_queue"){
      if(!turn||message.queue.chatId!==turn.chatId||message.queue.messageId!==turn.messageId||message.queue.sourceFingerprint!==turn.sourceFingerprint||message.queue.swipeId!==turn.swipeId||message.queue.revision!==turn.revision)return;
      retryQueue=message.queue;imageStudio.setRetryQueue(message.queue);stage.setAssetProgress(computeAssetProgress(turn,retryQueue,localPictureOperations));
      stage.workspace.setAttention(computeReviewAttention(turn,localPictureOperations));return;
    }
    if (type === "vn_image_requests" && message.type === "vn_image_requests") {
      if (!turn || turn.chatId !== message.chatId || turn.messageId !== message.messageId || turn.sourceFingerprint !== message.sourceFingerprint) return;
      turn = { ...turn, imageRequests: message.requests };
      stage.setAssetProgress(computeAssetProgress(turn,retryQueue,localPictureOperations));
      stage.workspace.setAttention(computeReviewAttention(turn,localPictureOperations));
      imageStudio.setTurn(turn);
      imageLibrary.setContext(turn,stage.getState().currentParagraphIndex);
      settingsPanel?.setImagePreviewMetadata(turn?.imageRequests?.at(-1)?.imagePromptMetadata);
      return;
    }
    if (type === "vn_waiting" && message.type === "vn_waiting") {
      if (message.chatId !== chatId()) return;
      preparationActive=false;imageStudio.setPlanning(message.chatId,false);
      turn = null;
      imageStudio.setTurn(null);
    imageLibrary.setContext(null,0);
      settingsPanel?.setImagePreviewMetadata();
      pendingNextTurn = null;
      panels.setTurn(null);
    stage.setTurnPanels?.(undefined, "");
      loadedReadingCursor.load(null);
      stage.reset();
      reportStageError({
        message: "This opening message holds several scenes, and none is selected yet. Pick a starting scene in the chat view, then use Try again or reopen Lumiglyphics.",
        source: "waiting",
        retryable: true,
        retryScope: "Checks the latest message again.",
      });
      return;
    }
    if (type === "vn_reference_fetch" && message.type === "vn_reference_fetch") {
      // Data relay for card-sourced reference anchoring. Served regardless of
      // the active chat: the backend keeps generating for its own chat and the
      // image id came from the backend, not from user input.
      void relayReferenceFetch(message, (input, init) => fetch(input, init), (reply) => ctx.sendToBackend(reply));
      return;
    }
    if (type === "vn_planning" && message.type === "vn_planning") {
      if (message.chatId === chatId() && active) {preparationActive=true;imageStudio.setPlanning(message.chatId,true);stage.setPhase("planning");}
      return;
    }
    if (type === "vn_director_note" && message.type === "vn_director_note") {
      if (message.chatId === chatId()) {
        latestDirectorNote = {
          chatId: message.chatId,
          note: message.note,
          mode: message.mode,
          usedAi: message.usedAi,
          generationType: message.generationType,
          updatedAt: message.updatedAt,
        };
        syncQuickDirectorNote();
      }
      return;
    }
    if (type === "vn_generation" && message.type === "vn_generation") {
      if (message.chatId !== chatId()) return;
      if (message.active) {
        stage.setError(null);
        stage.setAssetProgress(null);stage.workspace.setAttention(0);
        if (!pendingChoice && !stage.isReadingUserParagraph()) {
          stage.setPhase("waiting-for-response");
        }
      } else if (message.error) {
        reportStageError({
          message: "The reply finished, but the scene could not be updated.",
          detail: message.error,
          source: "generation",
          retryable: false,
        });
      }
      return;
    }
    if (type === "vn_permission" && message.type === "vn_permission") {
      if (!message.granted) handlePermissionRevoked(message.permission);
      return;
    }
    if (type === "vn_error" && message.type === "vn_error") {
      if (message.operation === "vn_choice_submit") {
        if (pendingChoice && message.requestId === pendingChoice.requestId && message.chatId === chatId()) clearPendingChoice(message.error);
        return;
      }
      if(message.operation==='vn_replan_turn'&&(!message.chatId||message.chatId===chatId())){preparationActive=false;imageStudio.setPlanning(chatId(),false);stage.stopPreparationPreview();}
      if (message.operation === "vn_enrich_image_prompt" || message.operation === "vn_regenerate_image_prompt") {
        if (!message.chatId || message.chatId === chatId()) imageStudio.showRewriteError(message.error,message.requestId);
        return;
      }
      if (message.operation === "vn_image_review") {
        if (!message.chatId || message.chatId === chatId()) imageStudio.showReviewError(message.error, message.requestId);
        return;
      }
      if (message.operation === "vn_queue_image_retries" || message.operation === "queue_image_retry" || message.operation === "vn_recover_images" || message.operation === "vn_replan_turn" || message.operation === "vn_correct_image_subject" || message.operation === "vn_set_card_role" || message.operation === "vn_reprepare_image_template" || message.operation === "vn_prepare_image" || message.operation === "prepare_image") {
        if (!message.chatId || message.chatId === chatId()) imageStudio.showError(message.error);
        return;
      }
      if (message.operation === "vn_set_config") {
        settingsPanel?.setSaveStatus?.({ kind: "error", error: message.error }, message.requestId);
        return;
      }
      if (message.operation === "vn_set_system_one_key" || message.operation === "vn_clear_system_one_key" || message.operation === "vn_get_system_one_key_status") {
        settingsPanel?.setSystemOneKeyStatus(false, message.error);
        return;
      }
      if (message.operation === "vn_get_connection_catalog") {
        settingsPanel?.setConnectionCatalog("planner", { status: "error", options: [], error: message.error });
        settingsPanel?.setConnectionCatalog("image", { status: "error", options: [], error: message.error });
        imageStudio.setConnectionCatalog({ status: "error", options: [], error: message.error });
        return;
      }
      if (message.operation === "vn_generate_document_image") {
        const pending = message.requestId ? documentArtRequests.get(message.requestId) : undefined;
        if (message.requestId) documentArtRequests.delete(message.requestId);
        if (pending && turn && pending.chatId === turn.chatId && pending.messageId === turn.messageId && pending.swipeId === turn.swipeId && pending.sourceFingerprint === turn.sourceFingerprint) {
          stage.applyDocumentImageStatus?.({
            documentId: pending.documentId,
            contentHash: "",
            status: "failed",
            error: message.error,
          });
          return;
        }
      }
      if (!message.chatId || message.chatId === chatId()) {
        reportStageError(describeOperationError(message.operation, message.error, turn));
      }
    }
  }

  const unsubBackend = ctx.onBackendMessage(routeBackend);
  const unsubAction = action.onClick(toggleVisualNovel);
  const resetChatState = (ensureLauncher = false): void => {
    clearPendingChoice("The active chat changed.");
    if (speechDuckReleaseTimer !== null) {
      clearTimeout(speechDuckReleaseTimer);
      speechDuckReleaseTimer = null;
    }
    audioEngine.setSpeechDucking(false);
    audioEngine.stopBgm();
    audioEngine.setAtmosphere(null);
    currentBgm = null;
    turnOpeningBgm = null;
    turnOpeningLocation = null;
    musicScope = "";
    retryQueue = null;
    directorScope = null;
    directorDnaChat = null;
    quickDirector?.close(false);
    quickTuner?.close(false);
    characterFolio.setContext(null);
    imageStudio.setCharacterDnaLibrary(null);
    dnaRequests.clear();
    dnaTurnToken = "";
    pendingStoryDnaWrites.clear();
    clearStoryLore();
    dnaChangedThisTurn = false;
    documentArtRequests.clear();
    preparationActive = false;
    stage.clearPreparationPreview();
    externalReview.cancel();
    imageBridge.cancelAll();
    settingsPanel?.clearCastArt();
    settingsPanel?.clearPresentationRules();
    settingsPanel?.clearLocationArt();
    settingsPanel?.clearContextSources();
    imageStudio.setTurn(null);
    imageLibrary.setContext(null, 0);
    settingsPanel?.setImagePreviewMetadata();
    panelCapture = null;
    panels.setTurn(null);
    stage.setTurnPanels?.(undefined, "");
    turn = null;
    pendingNextTurn = null;
    speech.onChatChanged();
    loadedReadingCursor.load(null);
    stage.reset();
    if (ensureLauncher) ensureHeaderLauncher();
    requestState();
  };
  const unsubChat = ctx.events.on("CHAT_SWITCHED", () => resetChatState(true));
  const unsubFork = ctx.events.on("CHAT_FORKED", () => resetChatState(false));
  function handlePermissionRevoked(permission: string): void {
    if (permission === "app_manipulation" || permission === "chat_mutation" || permission === "chats") {
      externalReview.cancel();
      imageBridge.cancelAll();
      deactivate();
      reportStageError({
        message: "Visual novel mode needs a permission that was turned off.",
        detail: "Permission revoked: " + permission + ". Re-enable it before reopening visual novel mode.",
        source: "permission",
        retryable: false,
      });
    } else {
      if (permission === "image_gen") imageBridge.cancelAll();
      stage.setActivity?.('Optional permission "' + permission + '" was turned off. Reading can continue.', "warning");
    }
  }
  const unsubPermission = ctx.events.on("PERMISSION_CHANGED", (payload) => {
    if (!payload || typeof payload !== "object") return;
    const detail = payload as { permission?: unknown; granted?: unknown };
    if (detail.granted === false && typeof detail.permission === "string") handlePermissionRevoked(detail.permission);
  });

  requestConnectionCatalog();
  ctx.sendToBackend({ type: "vn_get_system_one_key_status" });
  requestState({ boot: true });
  ctx.ready();

  const cleanup = (): void => {
    if (destroyed) return;
    if (readingPositionTimer) {
      clearTimeout(readingPositionTimer);
      readingPositionTimer = null;
    }
    if (speechDuckReleaseTimer !== null) {
      clearTimeout(speechDuckReleaseTimer);
      speechDuckReleaseTimer = null;
    }
    characterFolio.setContext(null);imageStudio.setCharacterDnaLibrary(null);dnaRequests.clear();dnaTurnToken='';dnaChangedThisTurn=false;documentArtRequests.clear();
    deactivate();
    stage.workspace.destroy();
    destroyed = true;
    uiAbort.abort();
    for (const pending of storyAutofillRequests.values()) clearTimeout(pending.timer);
    storyAutofillRequests.clear();
    unbindFrontendUuidProvider();
    unsubBackend();
    unsubAction();
    unsubChat();
    unsubFork();
    unsubPermission();
    headerLauncher.destroy();
    action.destroy();
    document.removeEventListener("visibilitychange", onVisibilityChanged);
    resumeRecovery.destroy();
    speech.dispose();
    speechDock.destroy();
    quickTuner?.destroy();
    quickDirector?.destroy();
    FullscreenLightbox.destroyActive();
    speechSettings?.destroy();
    settingsPanel?.destroy();
    imageStudio.destroy();
    sceneScrubber.destroy();
    imageLibrary.destroy();
    settingsHandle?.destroy();
    audioEngine.destroy();
    panels.destroy();
    gameBridge?.destroy();
    imageBridge.destroy();
    externalReview.destroy();
    externalReviewMount.destroy();
    for (const pending of panelRequests.values()) { clearTimeout(pending.timer); pending.reject(new Error("Panel layer closed.")); }
    panelRequests.clear();
    stage.destroy();
    app.destroy();
    if ((globalThis as Record<PropertyKey, unknown>)[CLEANUP_KEY] === cleanup) {
      delete (globalThis as Record<PropertyKey, unknown>)[CLEANUP_KEY];
    }
  };
  (globalThis as Record<PropertyKey, unknown>)[CLEANUP_KEY] = cleanup;
  return cleanup;
}
