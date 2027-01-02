import { TurnKeySchema, type TurnKey } from "./shared/turn-key.js";
import { IMAGE_OUTPUT_RATIOS } from "./shared/image-output.js";
import type {ImageActivity} from './shared/image-usage.js';
import {StoryDnaRequestSchema,type StoryDnaRequest,type StoryDNASet,type StoryAutofillResult} from './shared/story-dna.js';
import {DnaRequestSchema,type DnaRequest,type DnaProposal} from './shared/character-dna-workflow.js';
import {QueueImageRetriesSchema,type QueueImageRetriesRequest,type ImageRetryQueueView} from './shared/image-retries.js';
import {PresentationRuleRequestSchema,type PresentationRuleRequest,type PresentationRuleCatalog} from './shared/presentation-rules.js';
import {CastGalleryRequestSchema,type CastGallery,CastArtRequestSchema,type CastArtLibrary,type CastContextScan} from './shared/cast-art.js';
import {ImageLibraryRequestSchema,type ImageLibraryPage} from './shared/image-library.js';
import {LocationArtRequestSchema,type LocationArtLibrary} from './shared/stage-assets.js';
import type { CharacterDNA, CharacterDNALibrary } from './shared/character-dna.js';
import type { ContextSourceReport } from './shared/context-sources.js';
import type { ReaderPresentation } from "./shared/presentation-entities.js";
import { z } from "zod";
import type {NarrativePreview} from './shared/preparation-preview.js';
import type {ReferenceHistory} from './shared/reference-history.js';
import type {ReplyUsage} from './shared/reply-usage.js';
import { CardRoleSchema, type CardRole } from "./shared/card-role.js";
import { SubjectCorrectionSchema } from "./shared/subject-correction.js";
import type { VisualNovelConfig } from "./config.js";
import { ReadingPositionSchema, type ReadingPosition } from "./shared/reading-position.js";
import type { PanelArtifact } from "./shared/panels.js";
import type { CueImageRequest, CueImageResult } from "./shared/cue-images.js";
import type { ImageRequestEdits, ImageRequestRecord } from "./shared/image-review.js";
import type { ImageDiagnostic } from './shared/image-diagnostics.js';

const recoveryScope={version:z.literal(1),chatId:z.string().min(1).max(200),messageId:z.string().min(1).max(200),swipeId:z.number().int().min(0),sourceFingerprint:z.string().min(1).max(200),requestId:z.string().min(1).max(100)};
export const CorrectImageSubjectRequestSchema=z.object({type:z.literal('vn_correct_image_subject'),...recoveryScope,jobId:z.string().min(1).max(200),reviewRequestId:z.string().min(1).max(100).optional(),templateId:z.string().min(1).max(100).optional(),subject:SubjectCorrectionSchema}).strict();
export const CancelRewriteSchema=z.object({type:z.literal('vn_cancel_rewrite'),...recoveryScope,revision:z.number().int().nonnegative(),jobId:z.string().min(1).max(200),reviewId:z.string().min(1).max(100).optional()}).strict();
export const SetCardRoleRequestSchema=z.object({type:z.literal('vn_set_card_role'),...recoveryScope,role:CardRoleSchema}).strict();
export const ReplanTurnRequestSchema=z.object({type:z.literal('vn_replan_turn'),...recoveryScope}).strict();
export const ContextSourcesRequestSchema = z.object({type:z.literal("vn_get_context_sources"),chatId:z.string().min(1).max(256),requestId:z.string().min(1).max(100)}).strict();
export const RecoverImagesRequestSchema=z.object({type:z.literal('vn_recover_images'),...recoveryScope,revision:z.number().int().nonnegative(),action:z.enum(['stop','retry'])}).strict();
const imageOperationScope = {chatId:z.string().min(1).max(128),messageId:z.string().min(1).max(128),sourceFingerprint:z.string().min(1).max(256)};
const imageOperationEdits = z.object({prompt:z.string().trim().min(1).max(65000).optional(),negativePrompt:z.string().max(65000).optional(),parameters:z.record(z.string(),z.unknown()).optional()}).strict();
const imagePromptOperation = {guidance:z.string().max(400).optional(),edits:imageOperationEdits.optional(),pinnedClauses:z.array(z.string().trim().min(1).max(300)).max(8).optional()};
export const RewriteImagePromptRequestSchema = z.object({type:z.enum(['vn_regenerate_image_prompt','vn_enrich_image_prompt']),...imageOperationScope,requestId:z.string().min(1).max(100),...imagePromptOperation}).strict();
const ManualLightingSchema = z.object({
  timeOfDay: z.string().trim().max(64).optional(),
  keyLightDirection: z.enum(["left", "right", "backlit", "overhead", "ambient"]).optional(),
  mood: z.string().trim().max(64).optional(),
}).strict();
export type ManualLightingSpec = z.infer<typeof ManualLightingSchema>;
export const PrepareImageRequestSchema = z.object({type:z.literal('vn_prepare_image'),...imageOperationScope,jobId:z.string().min(1).max(200),directorScope:z.object({swipeId:z.number().int().nonnegative(),revision:z.number().int().nonnegative(),paragraphIndex:z.number().int().nonnegative(),imageId:z.string().min(1).max(256).optional()}).strict().optional(),templateId:z.string().min(1).max(100).optional(),...imagePromptOperation,regeneratePrompt:z.boolean().optional(),softenForFilter:z.boolean().optional(),promptOperation:z.enum(['rewrite','enrich']).optional(),reframe:z.boolean().optional(),relight:z.boolean().optional(),lockContinuity:z.boolean().optional(),styleId:z.string().max(100).optional(),fitToModel:z.boolean().optional(),model:z.string().max(200).optional(),connectionId:z.string().max(200).optional(),aspectRatio:z.enum(IMAGE_OUTPUT_RATIOS).optional(),quickGenerate:z.boolean().optional(),manualCamera:z.object({shotSize:z.string().optional(),angle:z.string().optional(),lensFeel:z.string().optional(),composition:z.string().optional(),depth:z.string().optional(),dialogueSafeArea:z.enum(['auto','always','off']).optional(),focalPoint:z.object({x:z.number().min(0).max(100),y:z.number().min(0).max(100)}).strict().optional()}).strict().optional(),manualLighting:ManualLightingSchema.optional()}).strict();
export const RestorePreviousImageRequestSchema=z.object({type:z.literal('vn_restore_previous_image'),...imageOperationScope,swipeId:z.number().int().nonnegative().nullable(),revision:z.number().int().nonnegative(),jobId:z.string().min(1).max(200),versionId:z.string().min(1).max(256)}).strict();
export const DeleteImageRequestSchema=z.object({type:z.literal('vn_delete_image'),chatId:z.string().min(1).max(256),imageId:z.string().min(1).max(256).optional(),imageUrl:z.string().min(1).max(2048).optional(),jobId:z.string().min(1).max(256).optional()}).strict();
export const SetLocationArtRequestSchema = z.object({
  type: z.literal("vn_set_location_art"),
  chatId: z.string().min(1).max(256),
  requestId: z.string().min(1).max(160),
  location: z.string().trim().min(1).max(200),
  imageId: z.string().trim().min(1).max(256),
  mode: z.enum(["reuse", "reference", "clear"]),
}).strict();
export const RetrySidecarChannelRequestSchema = z.object({
  type: z.literal("vn_retry_sidecar_channel"),
  chatId: z.string().min(1).max(256),
  messageId: z.string().min(1).max(256),
  swipeId: z.number().int().nonnegative(),
  sourceFingerprint: z.string().min(1).max(256),
  revision: z.number().int().nonnegative(),
  channel: z.literal("speechDirections"),
}).strict();
export const CleanupChatLoreRequestSchema = z.object({
  type: z.literal("vn_cleanup_chat_lore"),
  chatId: z.string().min(1).max(256),
  requestId: z.string().min(1).max(160),
}).strict();
export const PreviewTextFilterRequestSchema = z.object({
  type: z.literal("vn_preview_text_filter"),
  chatId: z.string().min(1).max(256),
  requestId: z.string().min(1).max(160),
  ignoredTags: z.string().max(4096),
  displayRegexRules: z.string().max(32768),
}).strict();
export const SuggestTextFilterRequestSchema = z.object({
  type: z.literal("vn_suggest_text_filter"),
  chatId: z.string().min(1).max(256),
  requestId: z.string().min(1).max(160),
}).strict();
export const GenerateDocumentImageRequestSchema = z.object({
  type: z.literal("vn_generate_document_image"),
  chatId: z.string().min(1).max(200),
  messageId: z.string().min(1).max(200),
  swipeId: z.number().int().nonnegative(),
  sourceFingerprint: z.string().min(1).max(200),
  revision: z.number().int().nonnegative(),
  documentId: z.string().min(1).max(200),
  throughParagraphIndex: z.number().int().nonnegative(),
  requestId: z.string().min(1).max(100),
  forceRegenerate: z.boolean().optional(),
}).strict();
export type GenerateDocumentImageRequest = z.infer<typeof GenerateDocumentImageRequestSchema>;
export type FrontendRequest =
  | QueueImageRetriesRequest
  | PresentationRuleRequest
  | z.infer<typeof ImageLibraryRequestSchema>
  | z.infer<typeof DeleteImageRequestSchema>
  | z.infer<typeof SetLocationArtRequestSchema>
  | z.infer<typeof RetrySidecarChannelRequestSchema>
  | z.infer<typeof CleanupChatLoreRequestSchema>
  | z.infer<typeof PreviewTextFilterRequestSchema>
  | z.infer<typeof SuggestTextFilterRequestSchema>
  | GenerateDocumentImageRequest
  | z.infer<typeof CastGalleryRequestSchema>
  | z.infer<typeof CastArtRequestSchema>
  | z.infer<typeof LocationArtRequestSchema>
  | z.infer<typeof ContextSourcesRequestSchema>
  | z.infer<typeof RecoverImagesRequestSchema>
  | z.infer<typeof ReplanTurnRequestSchema>
  | z.infer<typeof CorrectImageSubjectRequestSchema>
  | z.infer<typeof SetCardRoleRequestSchema>
  | { type: "vn_reading_position"; position: ReadingPosition }
  | { type: "vn_image_review"; chatId: string; messageId: string; swipeId?: number; sourceFingerprint: string; jobId?: string; requestId: string; action: "generate" | "skip" | "preview"; edits?: ImageRequestEdits }
  | { type:'vn_prepare_image';chatId:string;messageId:string;sourceFingerprint:string;jobId:string;directorScope?:{swipeId:number;revision:number;paragraphIndex:number;imageId?:string};templateId?:string;edits?:ImageRequestEdits;regeneratePrompt?:boolean;softenForFilter?:boolean;promptOperation?:'rewrite'|'enrich';guidance?:string;pinnedClauses?:string[]|undefined;reframe?:boolean|undefined;relight?:boolean|undefined;lockContinuity?:boolean|undefined;styleId?:string|undefined;fitToModel?:boolean|undefined;model?:string|undefined;connectionId?:string|undefined;aspectRatio?:import('./shared/image-output.js').ImageOutputRatio|undefined;quickGenerate?:boolean|undefined;manualCamera?:{shotSize?:string|undefined;angle?:string|undefined;lensFeel?:string|undefined;composition?:string|undefined;depth?:string|undefined;dialogueSafeArea?:'auto'|'always'|'off'|undefined;focalPoint?:{x:number;y:number}|undefined}|undefined;manualLighting?:ManualLightingSpec|undefined }
  | { type: "vn_regenerate_image_prompt"; chatId: string; messageId: string; sourceFingerprint: string; requestId: string; edits?: ImageRequestEdits | undefined; guidance?: string | undefined; pinnedClauses?: string[] | undefined }
  | { type: "vn_enrich_image_prompt"; chatId: string; messageId: string; sourceFingerprint: string; requestId: string; guidance?: string | undefined; edits?: ImageRequestEdits | undefined; pinnedClauses?: string[] | undefined }
  | z.infer<typeof RestorePreviousImageRequestSchema>
  | {
      type: "vn_reprepare_image_template";
      chatId: string;
      messageId: string;
      sourceFingerprint: string;
      requestId: string;
      templateId: string;
      reframe?: boolean | undefined;
      relight?: boolean | undefined;
      lockContinuity?: boolean | undefined;
      manualLighting?: ManualLightingSpec | undefined;
      styleId?: string | undefined;
      fitToModel?: boolean | undefined;
      model?: string | undefined;
      connectionId?: string | undefined;
      generate?: boolean | undefined;
      manualCamera?: {
        shotSize?: string | undefined;
        angle?: string | undefined;
        lensFeel?: string | undefined;
        composition?: string | undefined;
        depth?: string | undefined;
        dialogueSafeArea?: "auto" | "always" | "off" | undefined; focalPoint?: { x: number; y: number } | undefined;
      } | undefined;
    }
  | { type: "vn_external_image"; request: CueImageRequest }
  | { type: "vn_external_image_cancel"; request: Pick<CueImageRequest, "version" | "provider" | "chatId" | "requestId"> }
  | ({ type: "vn_external_image_review" } & import("./backend/runtime/external-images.js").ExternalImageReviewAction)
  | { type: "vn_resolve_panel_template"; chatId: string; characterId?: string; requestId: string; template: string }
  /**
   * Announce whether the Cue view is open for a chat. The backend only plans
   * turns and generates images for chats whose view is open; closing the view
   * aborts the in-flight batch. Idempotent; repeats are no-ops.
   */
  | { type: "vn_view"; chatId: string; open: boolean }
  /**
   * `viewOpen` repeats the view announcement on the state request itself.
   * True opens the view, false closes it; absent changes nothing (a state
   * request that says nothing about the view never opens it).
   */
  | { type: "vn_get_state"; chatId?: string; viewOpen?: boolean; prepare?:boolean; requestId?: string }
  /** Strict read-only snapshot lookup for a stored historical turn/swipe; never plans or generates. */
  | { type: "vn_get_turn_snapshot"; chatId: string; messageId: string; swipeId?: number; requestId?: string }
  | { type: "vn_get_connection_catalog" }
  | { type: "vn_get_system_one_key_status" }
  | { type: "vn_set_system_one_key"; key: string }
  | { type: "vn_clear_system_one_key" }
  | { type: "vn_ack_update_notice"; version: string }
  | { type: "vn_set_config"; patch: Partial<VisualNovelConfig>; chatId?: string; requestId?: string }
  | { type: "vn_submit"; chatId: string; content: string; requestId: string; choiceScope?: { key: TurnKey; choiceId: string; paragraphIndex: number } }
  | { type: "vn_asset_ready"; chatId: string; messageId: string; jobId: string; sourceFingerprint: string; swipeId?: number; revision?: number; imageId?: string; imageUrl?: string }
  | z.infer<typeof CancelRewriteSchema>
  | { type: "vn_cancel"; chatId: string }
  | { type: "vn_retry_turn"; chatId: string; messageId: string }
  /** Re-check the chat's latest assistant message (macro selection may have changed). */
  | { type: "vn_refresh"; chatId: string }
  | { type: "vn_scan_audio"; directory?: string }
  | {
      type: "vn_import_audio_file";
      relativePath: string;
      dataBase64: string;
      /** Set when a file is split to fit the host's 4 MB message limit. */
      transferId?: string;
      chunkIndex?: number;
      chunkCount?: number;
    }
  | { type: "vn_import_audio_done"; fileCount: number }
  | {
      /**
       * Reply to a `vn_reference_fetch`: the frontend fetched the card asset
       * bytes and relays them as a base64 data URL. Exactly one of `dataUrl`
       * and `error` is set. The backend cannot read image bytes itself
       * (`spindle.images.get` only returns a URL), so the logged-in frontend
       * does the fetch.
       */
      type: "vn_reference_image";
      requestId: string;
      dataUrl?: string;
      error?: string;
    }
  | DnaRequest
  | StoryDnaRequest;

/** Upper bound for a relayed reference image (decoded bytes, checked on both sides). */
export const REFERENCE_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const REFERENCE_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif", "image/avif"]);

export type ImageVersionView = Omit<import('./shared/image-version-history.js').ImageVersion,'provenance'> & {restorable?:boolean;restoreNotice?:string};

export type AssetView = {
  reuseSource?: "cast" | "location" | "native";
  explanation?: import("./shared/image-diagnostics.js").PictureExplanation;
  failureId?: string;
  stageAsset?: import("./shared/cast-composition.js").StageAssetMetadata;
  diagnostic?: ImageDiagnostic;
  presentation?: "page";
  jobId: string;
  cueId: string;
  paragraphIndex: number;
  status: "queued" | "generating" | "generated" | "browser_ready" | "failed" | "cancelled";
  imageId?: string;
  imageUrl?: string;
  error?: string;
  /**
   * "cache": an extra swap beyond the image cap, served from the temporary
   * scene-image cache without a provider request. Such assets are always
   * terminal; they never count toward generation progress or retry wording.
   */
  source?: "cache";
  previousImage?: boolean;
  previousVersions?: ImageVersionView[];
  currentSummary?: import('./shared/image-version-history.js').ImageVersionSummary;
};

export type AudioCueView = {
  paragraphIndex: number;
  bgm?: string | null;
  sfx?: string | null;
  bgmUrl?: string | null;
  sfxUrl?: string | null;
};

export type DocumentAssetView = {
  documentId: string;
  contentHash: string;
  imageId: string;
  imageUrl: string;
};

export type TurnView = {
  plannerMode?: "fallback" | "model";
  /** True when returned from a strictly read-only historical inspection request (`vn_get_turn_snapshot`). */
  historical?: boolean;
  sceneLocations?: import("./shared/scene-atmosphere.js").SceneLocation[];
  worldAtmosphere?: import("./shared/scene-atmosphere.js").SceneAtmosphereEntry[];
  documentAssets?: Record<string, DocumentAssetView>;
  referenceHistory?:ReferenceHistory;
  /** Present only when the reply-cost setting is on. */
  replyCost?: { usage: ReplyUsage; imagesGenerated: number };
  presentation?: ReaderPresentation;
  cardRole?: CardRole;
  cardRoleAvailable?: boolean;
  subjectCandidates?: Array<{name:string;appearance:string;rosterId?:string;aliases?:string[];attire?:string;source?:string}>;
  chatId: string;
  messageId: string;
  swipeId: number;
  sourceFingerprint: string;
  revision: number;
  location?: string;
  speaker: string;
  userSpeaker?: string;
  paragraphs: string[];
  speechDirections?: import("./shared/speech-direction.js").SpeechDirection[];
  panels?: PanelArtifact[];
  panelSource?: string;
  /** Per-paragraph nameplate override; null entries fall back to `speaker`. */
  paragraphSpeakers?: Array<string | null>;
  /** Per-paragraph one-shot stage effect ids; null entries mean no effect. */
  effects?: Array<string | null>;
  effectLimits?: Array<'gentle'|'off'|null>;
  backgroundHoldStarts?: Array<number|null>;
  musicLimits?: Array<'quiet'|'mute'|null>;
  /** Per-paragraph persistent ambient effect ids; null entries mean no ambient. */
  ambients?: Array<string | null>;
  choices: Array<{ id: string; label: string; value: string; source?: "authored" | "generated"; disabled?: boolean; lockedReason?: string; check?: import("./shared/rpg-state.js").SkillCheck; setsFlags?: Record<string, boolean> }>;
  choiceEchoes?: import("./shared/choice-echoes.js").ChoiceEcho[];
  rpgState?: import("./shared/rpg-state.js").RpgState;
  thoughtPeeks?: import("./shared/contracts.js").ThoughtPeek[];
  sageInsights?: import("./shared/contracts.js").SageInsight[];
  fateOutcomes?: import("./shared/contracts.js").FateOutcome[];
  meanwhileCutaways?: import("./shared/contracts.js").MeanwhileCutaway[];
  arcPacing?: import("./shared/contracts.js").PresetArcPacing;
  atmosphereHint?: import("./shared/contracts.js").PresetAtmosphereHint;
  inventorySnapshot?: import("./shared/contracts.js").PresetInventorySnapshot;
  assets: AssetView[];
  imageRequests?: ImageRequestRecord[];
  audioCues?: AudioCueView[];
  status: "planning" | "ready" | "failed" | "cancelled";
  error?: string;
};

export type ConnectionCatalogOption = {
  id: string;
  name: string;
  provider: string;
  model: string;
  isDefault: boolean;
};

export type ConnectionCatalogErrors = {
  planner?: string;
  image?: string;
};

export type DirectorStickyNoteView = {
  chatId: string;
  note: string;
  mode: "deterministic" | "ai-assisted";
  usedAi: boolean;
  generationType: string;
  updatedAt: string;
};

export type BackendResponse =
  | {type:'vn_image_activity';chatId:string;activity:ImageActivity}
  | {type:"vn_image_retry_queue";queue:ImageRetryQueueView}
  | {type:"vn_presentation_rules";chatId:string;requestId:string;catalog:PresentationRuleCatalog}
  | {type:'vn_image_library';chatId:string;requestId:string;page:ImageLibraryPage}
  | {type:"vn_cast_gallery";chatId:string;requestId:string;gallery:CastGallery}
  | {type:"vn_cast_context";chatId:string;requestId:string;scan:CastContextScan}
  | {type:"vn_cast_art";chatId:string;requestId:string;library:CastArtLibrary}
  | {type:"vn_cast_art_notice";chatId:string;error:string}
  | {type:"vn_location_art";chatId:string;requestId:string;library:LocationArtLibrary}
  | {type:"vn_location_art_notice";chatId:string;error:string}
  | { type: "vn_context_sources"; report: ContextSourceReport }
  | { type: "vn_image_requests"; chatId: string; messageId: string; sourceFingerprint: string; requests: ImageRequestRecord[] }
  | { type: "vn_external_image"; result: CueImageResult }
  | { type: "vn_external_image_review"; chatId: string; requestId: string; characterName: string; record: ImageRequestRecord }
  | { type: "vn_panel_template"; requestId: string; chatId: string; template?: string; error?: string }
  | { type: "vn_state"; chatId: string; config: VisualNovelConfig; turn: TurnView | null; readingPosition?: ReadingPosition | null; imageActivity?:ImageActivity; requestId?: string; lastSeenReleaseVersion?: string }
  | { type: "vn_config"; config: VisualNovelConfig; requestId?: string }
  | { type: "vn_system_one_key_status"; saved: boolean }
  | {
    type: "vn_connection_catalog";
    planner: ConnectionCatalogOption[];
    image: ConnectionCatalogOption[];
    errors?: ConnectionCatalogErrors;
  }
  | { type: "vn_turn"; turn: TurnView }
  | { type: "vn_choice_saved"; chatId: string; requestId: string; generationError?: string }
  | { type: "vn_sidecar_status"; chatId: string; messageId: string; swipeId: number; sourceFingerprint: string; revision: number; notice: string; receipt?: import("./shared/sidecar-receipt.js").SidecarReceipt }
  | { type: "vn_chat_lore_cleaned"; chatId: string; requestId: string; removedCharacters: number; removedLocations: number; removedItems: number; removedDocuments: number; removedRegistry: number; summary: string }
  | { type: "vn_text_filter_preview"; chatId: string; requestId: string; summary: string; currentCounts: { prose: number; panels: number; metadata: number; hidden: number }; draftCounts: { prose: number; panels: number; metadata: number; hidden: number }; blocks: Array<{ sourceIndex: number; kind: "prose" | "metadata" | "panel" | "hidden"; reason: string; excerpt: string }>; ruleIssues: string[] }
  | { type: "vn_turn_lore_patch"; chatId: string; messageId: string; swipeId: number; sourceFingerprint: string; revision: number; presentation?: ReaderPresentation; referenceHistory?: ReferenceHistory; speechDirections?: TurnView["speechDirections"]; paragraphTexts?: ReadonlyArray<{ index: number; text: string }> }
  | { type: "vn_turn_snapshot"; chatId: string; messageId: string; swipeId: number; turn: TurnView | null; requestId?: string }
  | {type:'vn_reference_history_invalidated';chatId:string}
  | { type: "vn_asset"; chatId: string; messageId: string; asset: AssetView; sourceFingerprint?: string; swipeId?: number; revision?: number }
  | { type: "vn_location_look"; chatId: string; requestId: string; location: string; imageId: string; mode: "reuse" | "reference" | "clear"; note?: string }
  | { type: "vn_planning"; chatId: string }
  | ({ type: "vn_director_note" } & DirectorStickyNoteView)
  | NarrativePreview
  /**
   * The latest assistant message has no narrative left after macro
   * resolution (an unselected multi-scene greeting). Nothing was planned and
   * no images were made; the user picks a scene in the chat first.
   */
  | { type: "vn_waiting"; chatId: string; messageId: string; reason: "greeting_unselected" }
  | { type: "vn_generation"; chatId: string; active: boolean; error?: string }
  | { type: "vn_permission"; permission: string; granted: boolean }
  | { type: "vn_audio_scanned"; bgmCount: number; sfxCount: number }
  | {
      /**
       * Ask the frontend to fetch `/api/v1/images/<imageId>` (same origin,
       * with credentials) and reply with `vn_reference_image` carrying the
       * matching `requestId`. Used only when `referenceSource` is "card".
       */
      type: "vn_reference_fetch";
      chatId: string;
      requestId: string;
      imageId: string;
      characterKey: string;
    }
  | { type: "vn_character_dna"; chatId: string; requestId: string; library: CharacterDNALibrary; activeDna?: CharacterDNA; proposal?: DnaProposal; compiledPrompt?: string; compiledForId?: string; characterGalleries?: Record<string, Array<{ imageUrl: string; imageId?: string; caption?: string; messageId?: string }>>; error?: string }
  | { type: "vn_character_dna_progress"; chatId: string; requestId: string; characterId: string; stage: string; detail?: string; reasoning?: string; completed?: number; total?: number }
  | { type: "vn_story_autofill"; chatId: string; requestId: string; result: Exclude<StoryAutofillResult, { error: string }> }
  | { type: "vn_story_dna"; chatId: string; requestId?: string; storyDna: StoryDNASet }
    | {
      type: "vn_document_image";
      chatId: string;
      messageId: string;
      swipeId: number;
      sourceFingerprint: string;
      revision: number;
      documentId: string;
      contentHash: string;
      status: "generating" | "ready" | "failed";
      cached?: boolean;
      imageId?: string;
      imageUrl?: string;
      error?: string;
      requestId?: string;
    }
| { type: "vn_text_filter_suggestion"; chatId: string; requestId: string; ignoredTags: string[]; displayRegexRules: string[]; rationale: string; error?: string }
| { type: "vn_error"; chatId?: string; requestId?:string; operation: string; error: string };

export function isFrontendRequest(value: unknown): value is FrontendRequest {
  if((value as {type?:unknown}|null)?.type==='vn_story_dna')return StoryDnaRequestSchema.safeParse(value).success;
  if((value as {type?:unknown}|null)?.type==='vn_character_dna')return DnaRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}|null)?.type === "vn_queue_image_retries") return QueueImageRetriesSchema.safeParse(value).success;
  if ((value as {type?:unknown}|null)?.type === "vn_presentation_rules") return PresentationRuleRequestSchema.safeParse(value).success;
  if (value === null || typeof value !== "object") return false;
  if(['vn_regenerate_image_prompt','vn_enrich_image_prompt'].includes(String((value as {type?:unknown}).type)))return RewriteImagePromptRequestSchema.safeParse(value).success;
  if((value as {type?:unknown}).type==='vn_prepare_image')return PrepareImageRequestSchema.safeParse(value).success;
  if((value as {type?:unknown}).type==='vn_restore_previous_image')return RestorePreviousImageRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_external_image_review") return z.object({type:z.literal("vn_external_image_review"),chatId:z.string().min(1).max(128),requestId:z.string().min(1).max(128),reviewRequestId:z.string().min(1).max(100),action:z.enum(["generate","skip"]),edits:z.object({prompt:z.string().min(1).max(65000).optional(),negativePrompt:z.string().max(65000).optional(),parameters:z.record(z.string(),z.unknown()).optional()}).strict().optional()}).strict().safeParse(value).success;
  if((value as {type?:unknown}).type==='vn_image_library')return ImageLibraryRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_cast_gallery") return CastGalleryRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_cast_art") return CastArtRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_get_context_sources") return ContextSourcesRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === 'vn_replan_turn') return ReplanTurnRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_correct_image_subject") return CorrectImageSubjectRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_set_card_role") return SetCardRoleRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_delete_image") return DeleteImageRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_set_location_art") return SetLocationArtRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_retry_sidecar_channel") return RetrySidecarChannelRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_cleanup_chat_lore") return CleanupChatLoreRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_preview_text_filter") return PreviewTextFilterRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_suggest_text_filter") return SuggestTextFilterRequestSchema.safeParse(value).success;
  if ((value as {type?:unknown}).type === "vn_generate_document_image") return GenerateDocumentImageRequestSchema.safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_get_turn_snapshot") return z.object({ type: z.literal("vn_get_turn_snapshot"), chatId: z.string().min(1).max(128), messageId: z.string().min(1).max(128), swipeId: z.number().int().min(0).optional(), requestId: z.string().min(1).max(128).optional() }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_submit" && "choiceScope" in value) {
    return z.object({
      type: z.literal("vn_submit"), chatId: z.string().min(1).max(256),
      content: z.string().trim().min(1).max(20000), requestId: z.string().min(1).max(160),
      choiceScope: z.object({ key: TurnKeySchema, choiceId: z.string().min(1).max(256), paragraphIndex: z.number().int().nonnegative() }).strict(),
    }).strict().safeParse(value).success;
  }
  if ((value as { type?: unknown }).type === "vn_reading_position") return z.object({ type: z.literal("vn_reading_position"), position: ReadingPositionSchema }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_recover_images") return z.object({ type: z.literal("vn_recover_images"), chatId: z.string().min(1).max(256), messageId: z.string().min(1).max(256), sourceFingerprint: z.string().min(1).max(256), mode: z.enum(["unfinished", "cancelled", "failed"]).optional(), requestId: z.string().max(160).optional() }).passthrough().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_location_art") return z.object({ type: z.literal("vn_location_art"), chatId: z.string().min(1).max(256), requestId: z.string().min(1).max(160) }).passthrough().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_cast_context") return z.object({ type: z.literal("vn_cast_context"), chatId: z.string().min(1).max(256), requestId: z.string().min(1).max(160) }).passthrough().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_image_review") return z.object({ type: z.literal("vn_image_review"), chatId: z.string().min(1).max(256), messageId: z.string().min(1).max(256), sourceFingerprint: z.string().min(1).max(256), requestId: z.string().min(1).max(160), action: z.enum(["generate", "skip", "preview"]), swipeId: z.number().int().nonnegative().optional(), jobId: z.string().min(1).max(256).optional(), edits: z.record(z.string(), z.unknown()).optional() }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_reprepare_image_template") return z.object({ type: z.literal("vn_reprepare_image_template"), chatId: z.string().min(1).max(256), messageId: z.string().min(1).max(256), sourceFingerprint: z.string().min(1).max(256), requestId: z.string().min(1).max(160), templateId: z.string().min(1).max(128) }).passthrough().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_external_image") return z.object({ type: z.literal("vn_external_image"), request: z.record(z.string(), z.unknown()) }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_external_image_cancel") return z.object({ type: z.literal("vn_external_image_cancel"), request: z.object({ version: z.number(), provider: z.string().min(1), chatId: z.string().min(1), requestId: z.string().min(1) }).passthrough() }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_resolve_panel_template") return z.object({ type: z.literal("vn_resolve_panel_template"), chatId: z.string().min(1).max(256), requestId: z.string().min(1).max(160), template: z.string().max(100_000), characterId: z.string().max(256).optional() }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_view") return z.object({ type: z.literal("vn_view"), chatId: z.string().min(1).max(256), open: z.boolean() }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_get_state") return z.object({ type: z.literal("vn_get_state"), chatId: z.string().max(256).optional(), viewOpen: z.boolean().optional(), prepare: z.boolean().optional(), requestId: z.string().max(160).optional() }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_get_connection_catalog") return z.object({ type: z.literal("vn_get_connection_catalog") }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_get_system_one_key_status") return z.object({ type: z.literal("vn_get_system_one_key_status") }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_set_system_one_key") return z.object({ type: z.literal("vn_set_system_one_key"), key: z.string().trim().min(1).max(2048) }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_clear_system_one_key") return z.object({ type: z.literal("vn_clear_system_one_key") }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_ack_update_notice") return z.object({ type: z.literal("vn_ack_update_notice"), version: z.string().min(1).max(64) }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_set_config") return z.object({ type: z.literal("vn_set_config"), patch: z.record(z.string(), z.unknown()), chatId: z.string().max(256).optional(), requestId: z.string().max(160).optional() }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_submit") return z.object({ type: z.literal("vn_submit"), chatId: z.string().min(1).max(256), content: z.string().min(1).max(20000), requestId: z.string().min(1).max(160) }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_asset_ready") return z.object({ type: z.literal("vn_asset_ready"), chatId: z.string().min(1).max(256), messageId: z.string().min(1).max(256), jobId: z.string().min(1).max(256), sourceFingerprint: z.string().min(1).max(256), swipeId: z.number().int().nonnegative().optional(), revision: z.number().int().nonnegative().optional(), imageId: z.string().max(256).optional(), imageUrl: z.string().max(4096).optional() }).strict().safeParse(value).success;
  if ((value as {type?:unknown}).type==="vn_cancel_rewrite")return CancelRewriteSchema.safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_cancel") return z.object({ type: z.literal("vn_cancel"), chatId: z.string().min(1).max(256) }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_retry_turn") return z.object({ type: z.literal("vn_retry_turn"), chatId: z.string().min(1).max(256), messageId: z.string().min(1).max(256) }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_refresh") return z.object({ type: z.literal("vn_refresh"), chatId: z.string().min(1).max(256) }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_scan_audio") return z.object({ type: z.literal("vn_scan_audio"), directory: z.string().max(512).optional() }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_import_audio_file") return z.object({ type: z.literal("vn_import_audio_file"), relativePath: z.string().min(1).max(512), dataBase64: z.string().min(1), transferId: z.string().max(160).optional(), chunkIndex: z.number().int().nonnegative().optional(), chunkCount: z.number().int().positive().optional() }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_import_audio_done") return z.object({ type: z.literal("vn_import_audio_done"), fileCount: z.number().int().nonnegative() }).strict().safeParse(value).success;
  if ((value as { type?: unknown }).type === "vn_reference_image") return z.object({ type: z.literal("vn_reference_image"), requestId: z.string().min(1).max(160), dataUrl: z.string().optional(), error: z.string().max(1000).optional() }).strict().safeParse(value).success;
  return false;
}
