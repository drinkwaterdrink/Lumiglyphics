import {PresentationRuleTraceSchema} from './presentation-rules.js';
import { StoryDocumentSchema } from './story-documents.js';
import { StoryReferenceSchema } from "./story-references.js";
import { z } from "zod";
import { ReplyUsageSchema } from "./reply-usage.js";
import { ActionPropFieldSchema, ActionPropSchema, type ActionProp } from "./action-prop.js";
import { PanelArtifactSchema } from "./panels.js";
import { SpeechDirectionSchema } from "./speech-direction.js";
import { ImageTemplateSnapshotSchema } from "./image-templates.js";
import { ShotIntentSchema, ShotSizeSchema, CameraAngleSchema, CompositionModeSchema } from "./image-shot-spec.js";
import { ChoiceRequirementsSchema, SkillCheckSchema, RpgStateSchema } from "./rpg-state.js";
import { TurnKeySchema } from './turn-key.js';
export { TurnKeySchema, type TurnKey } from './turn-key.js';

export { ActionPropFieldSchema, ActionPropSchema, type ActionProp };

const IdentifierSchema = z.string().trim().min(1).max(256);
const PropertyNameSchema = z.string().trim().min(1).max(128);
const TextSchema = z.string().trim().min(1);
const NonNegativeIntegerSchema = z.number().int().nonnegative();

export const ParagraphSchema = z.object({
  index: NonNegativeIntegerSchema,
  sourceIndex: NonNegativeIntegerSchema,
  text: TextSchema
}).strict();
export type Paragraph = z.infer<typeof ParagraphSchema>;

export const ChoiceSourceSchema = z.enum(["authored", "generated"]);
export const ChoiceSchema = z.object({
  id: IdentifierSchema,
  label: TextSchema,
  submission: TextSchema,
  source: ChoiceSourceSchema,
  unlocksAfterParagraph: NonNegativeIntegerSchema,
  check: SkillCheckSchema.optional(),
  requires: ChoiceRequirementsSchema.optional(),
  lockedReason: TextSchema.max(160).optional(),
  disabled: z.boolean().optional(),
  setsFlags: z.record(z.string().trim().min(1).max(120), z.boolean()).optional()
}).strict();
export type Choice = z.infer<typeof ChoiceSchema>;

/**
 * Durable prompt subject class of a character. Persisted separately from
 * anatomy: species and animal-ear tags never decide it. `unknown` lets the
 * compiler fall back to explicit gender words in the identity text.
 */
export const SubjectCategorySchema = z.enum(["female", "male", "nonbinary", "nonhuman", "unknown"]);
export type SubjectCategory = z.infer<typeof SubjectCategorySchema>;

export const CharacterContinuitySchema = z.object({
  present: z.boolean().default(true),
  appearance: z.record(PropertyNameSchema, z.string()).default({}),
  wardrobe: z.record(PropertyNameSchema, z.string()).default({}),
  pose: z.string().trim().nullable().default(null),
  expression: z.string().trim().nullable().default(null),
  props: z.array(TextSchema).default([])
}).strict();
export type CharacterContinuity = z.infer<typeof CharacterContinuitySchema>;

export const ContinuityStateSchema = z.object({
  revision: NonNegativeIntegerSchema,
  characters: z.record(IdentifierSchema, CharacterContinuitySchema).default({}),
  facts: z.record(PropertyNameSchema, z.string()).default({})
}).strict();
export type ContinuityState = z.infer<typeof ContinuityStateSchema>;

export const CharacterContinuityPatchSchema = z.object({
  present: z.boolean().optional(),
  appearance: z.record(PropertyNameSchema, z.string().nullable()).optional(),
  wardrobe: z.record(PropertyNameSchema, z.string().nullable()).optional(),
  pose: z.string().trim().nullable().optional(),
  expression: z.string().trim().nullable().optional(),
  props: z.array(TextSchema).optional()
}).strict();
export type CharacterContinuityPatch = z.infer<typeof CharacterContinuityPatchSchema>;

export const ContinuityDeltaSchema = z.object({
  characterUpdates: z.record(IdentifierSchema, CharacterContinuityPatchSchema).default({}),
  forgetCharacters: z.array(IdentifierSchema).default([]),
  factUpdates: z.record(PropertyNameSchema, z.string().nullable()).default({})
}).strict().superRefine((delta, context) => {
  const forgotten = new Set(delta.forgetCharacters);
  for (const name of Object.keys(delta.characterUpdates)) {
    if (forgotten.has(name)) {
      context.addIssue({ code: "custom", path: ["characterUpdates", name], message: "A delta cannot forget and update the same character." });
    }
  }
});
export type ContinuityDelta = z.infer<typeof ContinuityDeltaSchema>;

export const IndexedContinuityDeltaSchema = z.object({
  paragraphIndex: NonNegativeIntegerSchema,
  delta: ContinuityDeltaSchema
}).strict();
export type IndexedContinuityDelta = z.infer<typeof IndexedContinuityDeltaSchema>;

export const WorldAtmosphereSnapshotSchema = z.object({
  time: z.string().trim().max(64).nullable().optional(),
  timeOfDay: z.string().trim().max(64).nullable().optional(),
  date: z.string().trim().max(80).nullable().optional(),
  temperature: z.string().trim().max(48).nullable().optional(),
  weather: z.string().trim().max(120).nullable().optional(),
  season: z.string().trim().max(48).nullable().optional(),
  indoor: z.boolean().optional(),
  source: z.enum(["simtracker", "header", "planner", "prose", "carried"]).optional(),
}).strict();
export type WorldAtmosphereSnapshot = z.infer<typeof WorldAtmosphereSnapshotSchema>;

export const SceneAtmosphereEntrySchema = WorldAtmosphereSnapshotSchema.extend({
  paragraphIndex: NonNegativeIntegerSchema,
}).strict();
export type SceneAtmosphereEntry = z.infer<typeof SceneAtmosphereEntrySchema>;

export const SceneEnvironmentSchema = z.object({
  location: TextSchema,
  timeOfDay: z.string().trim().nullable().default(null),
  time: z.string().trim().max(64).nullable().optional(),
  date: z.string().trim().max(80).nullable().optional(),
  temperature: z.string().trim().max(48).nullable().optional(),
  season: z.string().trim().max(48).nullable().optional(),
  weather: z.string().trim().nullable().default(null),
  lighting: z.string().trim().nullable().default(null),
  description: TextSchema,
  persistentElements: z.array(TextSchema).default([])
}).strict();
export type SceneEnvironment = z.infer<typeof SceneEnvironmentSchema>;

export const CameraLockSchema = z.object({
  framing: TextSchema,
  angle: TextSchema,
  perspective: TextSchema,
  lens: z.string().trim().nullable().default(null),
  subjectAnchor: TextSchema,
  horizon: TextSchema,
  safeDialogueRegion: TextSchema,
  aspectRatio: z.string().regex(/^\d+(?:\.\d+)?:\d+(?:\.\d+)?$/)
}).strict();
export type CameraLock = z.infer<typeof CameraLockSchema>;

export const AmbientEffectSchema = z.enum([
  "rain",
  "heavy_rain",
  "snow",
  "snowstorm",
  "sakura",
  "autumn_leaves",
  "fog",
  "sunbeams",
  "fireflies",
  "embers",
  "floating_runes",
  "underwater_bubbles",
  "shooting_stars",
  "sandstorm",
  "spores",
  "aurora",
  "candlelight_warmth",
  "neon_haze",
  "vignette_dark",
  "sepia_flashback",
  "desaturate",
  "dream_haze",
  "danger_pulse",
  "starfield",
  "dandelion",
  "ash_fall"
]);
export type AmbientEffect = z.infer<typeof AmbientEffectSchema>;

import { CharacterAttireStateSchema, SceneStagingStateSchema } from "./content-fidelity.js";
export { CharacterAttireStateSchema, SceneStagingStateSchema };
export const SceneStateSchema = z.object({
  sceneId: IdentifierSchema,
  revision: NonNegativeIntegerSchema,
  startParagraph: NonNegativeIntegerSchema,
  environment: SceneEnvironmentSchema,
  cast: z.array(IdentifierSchema).default([]),
  continuity: ContinuityStateSchema,
  basePrompt: TextSchema,
  identityPrompt: TextSchema.nullable().optional(),
  cameraLock: CameraLockSchema,
  compositionLock: TextSchema,
  activeAssetId: IdentifierSchema.nullable().default(null),
  priorSceneId: IdentifierSchema.nullable().default(null),
  character: TextSchema.nullable().optional(),
  characterId: z.string().trim().min(1).optional(),
  subjectCategory: SubjectCategorySchema.optional(),
  attire: TextSchema.nullable().optional(),
  attireStates: z.record(z.string().trim().max(120), CharacterAttireStateSchema).optional(),
  stagingState: SceneStagingStateSchema.optional(),
  microExpressions: z.record(z.string().trim().max(120), z.string().trim().max(220)).optional(),
  relationshipSpacingHint: z.string().trim().max(220).optional(),
  chekhovProps: z.array(z.string().trim().min(1).max(180)).max(6).optional(),
  ambientSource: z.enum(["explicit","weather"]).optional(),
  ambient: AmbientEffectSchema.nullable().optional()
}).strict();
export type SceneState = z.infer<typeof SceneStateSchema>;

export const SceneBoundaryReasonSchema = z.enum([
  "initial",
  "location_change",
  "major_time_jump",
  "environment_replacement",
  "forced",
  "none"
]);
export const SceneBoundaryProposalSchema = z.object({
  claimedNewScene: z.boolean(),
  reason: SceneBoundaryReasonSchema,
  location: TextSchema,
  timeOfDay: z.string().trim().nullable().default(null),
  majorTimeJump: z.boolean().default(false),
  environmentReplacement: z.boolean().default(false),
  forced: z.boolean().default(false)
}).strict();
export type SceneBoundaryProposal = z.infer<typeof SceneBoundaryProposalSchema>;

export const StageEffectSchema = z.enum([
  "shake",
  "flash_white",
  "flash_red",
  "zoom_in",
  "fade_to_black",
  "shake_hard",
  "rumble",
  "zoom_punch",
  "speed_lines",
  "fade_from_black",
  "fade_to_white",
  "lightning",
  "zoom_out",
  "tilt",
  "heartbeat",
  "blur_pulse",
  "sparkle_burst",
  "hearts_burst",
  "confetti",
  "glitch",
  "cinema_bars",
  "slash_arc",
  "shockwave",
  "lens_flare",
  "shatter",
  "petal_burst",
  "iris_focus"
]);
export type StageEffect = z.infer<typeof StageEffectSchema>;

export const PlannerShotHintSchema = z.object({
  intent: ShotIntentSchema.optional(),
  focalSubject: z.string().max(256).optional(),
  preferredShotSize: ShotSizeSchema.optional(),
  preferredAngle: CameraAngleSchema.optional(),
  preferredCompositionMode: CompositionModeSchema.optional(),
  spatialRelationships: z.array(z.string().max(256)).max(8).optional(),
  sceneStagingNote: z.string().max(300).optional()
}).strict();
export type PlannerShotHint = z.infer<typeof PlannerShotHintSchema>;

export const VisualCueKindSchema = z.enum(["flattened_scene", "background", "sprite"]);
const CueMembersSchema = z.array(z.object({
    moment:z.string().max(1000).optional(),
    slotId:z.string().trim().min(1).max(160).optional(),
    rosterId:z.string().trim().min(1).max(160).optional(),
    name:z.string().trim().min(1).max(256),
    appearance:z.string().max(1200),
    attire:z.string().max(600).optional(),
    persona:z.boolean().optional(),
    appearanceSource:z.string().trim().max(64).optional(),
    attireSource:z.string().trim().max(64).optional(),
    sourceScope:z.string().trim().max(64).optional(),
  }).strict()).max(16);

export const VisualCueSchema = z.object({
  cueId: IdentifierSchema,
  paragraphIndex: NonNegativeIntegerSchema,
  sceneId: IdentifierSchema,
  sceneRevision: NonNegativeIntegerSchema,
  kind: VisualCueKindSchema,
  action: ActionPropFieldSchema.default(null),
  expression: z.string().trim().nullable().default(null),
  poseExpressionId: z.string().trim().optional(),
  imageTemplate: ImageTemplateSnapshotSchema.optional(),
  imageTemplateReason: z.string().max(300).optional(),
  presentationRuleTrace: PresentationRuleTraceSchema.optional(),
  visualDescription: z.string().max(4000).optional(),
  visualFocus: z.string().max(1000).optional(),
  ensembleSubjects: CueMembersSchema.optional(),
  // Private to this picture's correction history, never a visible cast source.
  removedSubjects: CueMembersSchema.optional(),
  ensembleOverflow: z.number().int().nonnegative().optional(),
  visualSources: z.array(z.string().max(300)).max(24).optional(),
  trackerStatus: z.enum(["detected", "not_found", "unsupported", "malformed", "disabled"]).optional(),
  trackerSourceMessageId: z.string().max(256).optional(),
  character: z.string().trim().nullable().optional(),
  characterId: z.string().trim().min(1).optional(),
  subjectCategory: SubjectCategorySchema.optional(),
  attire: z.string().trim().nullable().optional(),
  resolvedIdentity: z.string().optional(),
  resolvedAttire: z.string().nullable().optional(),
  effect: StageEffectSchema.optional(),
  shotHint: PlannerShotHintSchema.optional(),
  promptDelta: z.string().trim().default(""),
  assetJobId: IdentifierSchema,
  bgm: z.string().trim().nullable().optional(),
  sfx: z.string().trim().nullable().optional(),
  preferredStyleId: z.string().trim().min(1).max(128).optional(),
  preferredAspectRatio: z.enum(["16:9", "9:16", "1:1", "3:2", "4:3", "4:5"]).optional(),
  preferredCastMode: z.enum(["layered", "illustrated_scene"]).optional(),
  preferredFraming: z.enum(["portrait", "upper body", "full body", "wide", "close-up"]).optional(),
  autoRenderDocument: z.boolean().optional(),
  skipImageGeneration: z.boolean().optional()
}).strict();
export type VisualCue = z.infer<typeof VisualCueSchema>;

export const AssetJobStatusSchema = z.enum([
  "queued",
  "generating",
  "generated",
  "browser_ready",
  "failed",
  "cancelled"
]);
export type AssetJobStatus = z.infer<typeof AssetJobStatusSchema>;

export const AssetJobPrioritySchema = z.enum(["visible", "next", "background"]);
export type AssetJobPriority = z.infer<typeof AssetJobPrioritySchema>;

const TimestampSchema = z.string().datetime({ offset: true });
export const AssetJobSchema = z.object({
  reuseSource: z.enum(["cast", "location"]).optional(),
  jobId: IdentifierSchema,
  ownerTurnKey: TurnKeySchema,
  sceneId: IdentifierSchema,
  sceneRevision: NonNegativeIntegerSchema,
  paragraphIndex: NonNegativeIntegerSchema,
  promptFingerprint: z.string().trim().min(8).max(256),
  provider: IdentifierSchema,
  priority: AssetJobPrioritySchema.default("background"),
  status: AssetJobStatusSchema,
  imageId: IdentifierSchema.nullable().default(null),
  imageUrl: z.string().trim().min(1).nullable().default(null),
  error: z.string().trim().min(1).nullable().default(null),
  queuedAt: TimestampSchema,
  startedAt: TimestampSchema.nullable().default(null),
  generatedAt: TimestampSchema.nullable().default(null),
  readyAt: TimestampSchema.nullable().default(null),
  finishedAt: TimestampSchema.nullable().default(null)
}).strict().superRefine((job, context) => {
  const needsStart = ["generating", "generated", "browser_ready", "failed"].includes(job.status);
  if (needsStart && !job.startedAt) {
    context.addIssue({ code: "custom", path: ["startedAt"], message: "This job state needs startedAt." });
  }
  if (["generated", "browser_ready"].includes(job.status) && (!job.imageId || !job.generatedAt)) {
    context.addIssue({ code: "custom", path: ["imageId"], message: "A generated job needs imageId and generatedAt." });
  }
  if (job.status === "browser_ready" && (!job.readyAt || !job.finishedAt)) {
    context.addIssue({ code: "custom", path: ["readyAt"], message: "A browser-ready job needs readyAt and finishedAt." });
  }
  if (job.status === "failed" && (!job.error || !job.finishedAt)) {
    context.addIssue({ code: "custom", path: ["error"], message: "A failed job needs error and finishedAt." });
  }
  if (job.status === "cancelled" && !job.finishedAt) {
    context.addIssue({ code: "custom", path: ["finishedAt"], message: "A cancelled job needs finishedAt." });
  }
  if (["queued", "generating"].includes(job.status) && (job.imageId || job.imageUrl || job.generatedAt || job.readyAt || job.finishedAt || job.error)) {
    context.addIssue({ code: "custom", path: ["status"], message: "An unfinished job cannot contain completion evidence." });
  }
  if (job.status === "generated" && (job.readyAt || job.finishedAt || job.error)) {
    context.addIssue({ code: "custom", path: ["status"], message: "A generated job has not finished browser loading." });
  }
  if ((job.status === "failed" || job.status === "cancelled") && (job.imageId || job.imageUrl || job.generatedAt || job.readyAt)) {
    context.addIssue({ code: "custom", path: ["status"], message: "A failed or cancelled job cannot contain image completion evidence." });
  }
});
export type AssetJob = z.infer<typeof AssetJobSchema>;

export const PlanningStatusSchema = z.enum(["planned", "partial", "failed"]);

export const AudioCueSchema = z.object({
  paragraphIndex: NonNegativeIntegerSchema,
  bgm: z.string().trim().nullable().default(null),
  sfx: z.string().trim().nullable().default(null)
}).strict();
export type AudioCue = z.infer<typeof AudioCueSchema>;

export const EffectCueSchema = z.object({
  paragraphIndex: NonNegativeIntegerSchema,
  effect: StageEffectSchema
}).strict();
export type EffectCue = z.infer<typeof EffectCueSchema>;

/** Upper bound on reuse-only candidates kept per turn (beyond the image cap). */
export const MAX_CACHE_CUES_PER_TURN = 16;

export const ThoughtPeekSchema = z.object({
  paragraphIndex: z.number().int().min(0),
  character: z.string().trim().min(1).max(120),
  color: z.string().trim().max(32).optional(),
  icon: z.string().trim().min(1).max(8).optional(),
  text: z.string().trim().min(1).max(2000),
}).strict();
export type ThoughtPeek = z.infer<typeof ThoughtPeekSchema>;

export const SageInsightSchema = z.object({
  tag: z.enum(["World", "Character"]),
  phrase: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(160),
  insight: z.string().trim().min(1).max(1000),
}).strict();
export type SageInsight = z.infer<typeof SageInsightSchema>;

export const FateOutcomeSchema = z.object({
  paragraphIndex: z.number().int().min(0),
  odds: z.number().int().min(0).max(100),
  roll: z.number().int().min(0).max(100),
  passed: z.boolean(),
  label: z.string().trim().min(1).max(120).optional(),
  die: z.string().trim().min(1).max(16).optional(),
  dc: z.number().int().min(-100).max(200).optional(),
  modifier: z.number().int().min(-100).max(100).optional(),
  total: z.number().int().min(-200).max(400).optional(),
  tier: z.enum(["crit_success", "success", "near_miss", "failure", "crit_failure"]).optional(),
  source: z.enum(["fate", "vexa_roll"]).optional(),
  note: z.string().trim().min(1).max(240).optional(),
}).strict();
export type FateOutcome = z.infer<typeof FateOutcomeSchema>;

export const MeanwhileCutawaySchema = z.object({
  kind: z.enum(["Character", "Event"]),
  subject: z.string().trim().min(1).max(120),
  location: z.string().trim().max(120).optional(),
  text: z.string().trim().min(1).max(600),
}).strict();
export type MeanwhileCutaway = z.infer<typeof MeanwhileCutawaySchema>;

export const PresetArcPacingSchema = z.object({
  arc: z.string().trim().min(1).max(120).optional(),
  act: z.string().trim().min(1).max(40).optional(),
  genre: z.string().trim().min(1).max(60).optional(),
  pacing: z.enum(["SLOW", "FLOW", "PUSH"]).optional(),
}).strict();
export type PresetArcPacing = z.infer<typeof PresetArcPacingSchema>;

export const PresetAtmosphereHintSchema = z.object({
  weather: z.string().trim().min(1).max(120).optional(),
  lighting: z.string().trim().min(1).max(200).optional(),
  ambientEffect: z.string().trim().min(1).max(32).optional(),
  rimTint: z.string().trim().min(1).max(32).optional(),
  audioZone: z.string().trim().min(1).max(200).optional(),
  acousticMode: z.enum(["muffled", "echo", "intimate", "open"]).optional(),
}).strict();
export type PresetAtmosphereHint = z.infer<typeof PresetAtmosphereHintSchema>;

export const PresetInventorySnapshotSchema = z.object({
  items: z.array(z.string().trim().min(1).max(120)).max(32).default([]),
  titles: z.array(z.string().trim().min(1).max(100)).max(16).default([]),
  status: z.array(z.string().trim().min(1).max(140)).max(16).default([]),
  wealth: z.string().trim().min(1).max(60).optional(),
}).strict();
export type PresetInventorySnapshot = z.infer<typeof PresetInventorySnapshotSchema>;

export const TurnPlanSchema = z.object({
  schemaVersion: z.literal(1),
  storyReferences: z.array(StoryReferenceSchema).max(32).optional(),
  storyDocuments: z.array(StoryDocumentSchema).max(12).optional(),
  speechDirections: z.array(SpeechDirectionSchema).max(32).optional(),
  key: TurnKeySchema,
  paragraphs: z.array(ParagraphSchema).min(1),
  panels: z.array(PanelArtifactSchema).max(12).optional(),
  panelSource: z.string().max(1_000_000).optional(),
  // Literal nameplate per paragraph (parallel to `paragraphs`), attributed by
  // the planner. null = unknown -> frontend falls back to the turn speaker
  // (character card name). "" = intentional narrator (hidden plate). Absent on
  // turns planned before this field existed.
  paragraphSpeakers: z.array(z.string().nullable()).default([]),
  scenes: z.array(SceneStateSchema).min(1),
  visualCues: z.array(VisualCueSchema).default([]),
  // Classifier decisions cover paragraphs independently of the paid-image budget.
  // Only jobs allocated after cache lookup may generate; other cues are reuse-only.
  classifierVisuals: z.literal(true).optional(),
  // Reuse-only candidates beyond `maxImagesPerTurn`. They never create a
  // provider request or a job by themselves: an exact-compatible cached image
  // turns one into a terminal `generated` job (provider "cache"); a miss
  // produces nothing. Absent on turns planned before this field existed.
  cacheCues: z.array(VisualCueSchema).max(MAX_CACHE_CUES_PER_TURN).optional(),
  audioCues: z.array(AudioCueSchema).default([]),
  // Uncapped paragraph effects. Absent on legacy records; [] is authoritative.
  effectCues: z.array(EffectCueSchema).optional(),
  // Optional presentation caps never invalidate primary saved story state.
  effectLimits: z.array(z.enum(['gentle','off']).nullable()).max(10000).optional().catch(undefined),
  backgroundHoldStarts: z.array(z.number().int().nonnegative().max(9999).nullable()).max(10000).optional().catch(undefined),
  musicLimits: z.array(z.enum(['quiet','mute']).nullable()).max(10000).optional().catch(undefined),
  choices: z.array(ChoiceSchema).default([]),
  initialContinuity: ContinuityStateSchema,
  continuityDeltas: z.array(IndexedContinuityDeltaSchema).default([]),
  terminalContinuity: ContinuityStateSchema,
  terminalVisualState: z.object({
    character: z.string(),
    characterId: z.string().trim().min(1).optional(),
    subjectCategory: SubjectCategorySchema.optional(),
    identity: z.string(),
    attire: z.string().nullable()
  }).optional(),
  planningStatus: PlanningStatusSchema,
  rpgState: RpgStateSchema.optional(),
  worldAtmosphereTimeline: z.array(SceneAtmosphereEntrySchema).max(64).optional(),
  resolvedThreads: z.array(z.string().trim().min(1).max(160)).max(8).optional(),
  thoughtPeeks: z.array(ThoughtPeekSchema).max(32).optional(),
  sageInsights: z.array(SageInsightSchema).max(24).optional(),
  fateOutcomes: z.array(FateOutcomeSchema).max(16).optional(),
  meanwhileCutaways: z.array(MeanwhileCutawaySchema).max(12).optional(),
  arcPacing: PresetArcPacingSchema.optional(),
  atmosphereHint: PresetAtmosphereHintSchema.optional(),
  inventorySnapshot: PresetInventorySnapshotSchema.optional(),
  replyUsage: ReplyUsageSchema.optional(),
  createdAt: TimestampSchema
}).strict().superRefine((plan, context) => {
  for (const [index, paragraph] of plan.paragraphs.entries()) {
    if (paragraph.index !== index) {
      context.addIssue({ code: "custom", path: ["paragraphs", index, "index"], message: "Paragraph indexes must be contiguous and zero-based." });
    }
    if (index > 0 && paragraph.sourceIndex < plan.paragraphs[index - 1]!.sourceIndex) {
      context.addIssue({ code: "custom", path: ["paragraphs", index, "sourceIndex"], message: "Source indexes must be non-decreasing." });
    }
  }

  const finalParagraphIndex = plan.paragraphs.length - 1;
  for (const [index, scene] of plan.scenes.entries()) {
    if (scene.startParagraph > finalParagraphIndex) {
      context.addIssue({ code: "custom", path: ["scenes", index, "startParagraph"], message: "Scene starts outside the turn." });
    }
    if (index === 0 && scene.startParagraph !== 0) {
      context.addIssue({ code: "custom", path: ["scenes", index, "startParagraph"], message: "The first scene must start at paragraph zero." });
    }
    if (index > 0 && scene.startParagraph <= plan.scenes[index - 1]!.startParagraph) {
      context.addIssue({ code: "custom", path: ["scenes", index, "startParagraph"], message: "Scene starts must be strictly increasing." });
    }
    if (index > 0 && scene.priorSceneId !== plan.scenes[index - 1]!.sceneId) {
      context.addIssue({ code: "custom", path: ["scenes", index, "priorSceneId"], message: "Each later scene must point to the preceding scene." });
    }
  }
  const sceneIds = new Set(plan.scenes.map(({ sceneId }) => sceneId));
  if (sceneIds.size !== plan.scenes.length) {
    context.addIssue({ code: "custom", path: ["scenes"], message: "Scene IDs must be unique inside a turn." });
  }

  const sceneAt = (paragraphIndex: number): SceneState | undefined => {
    let active: SceneState | undefined;
    for (const scene of plan.scenes) {
      if (scene.startParagraph > paragraphIndex) break;
      active = scene;
    }
    return active;
  };
  const cueIds = new Set<string>();
  const jobIds = new Set<string>();
  for (const [index, cue] of plan.visualCues.entries()) {
    if (cue.paragraphIndex > finalParagraphIndex) {
      context.addIssue({ code: "custom", path: ["visualCues", index, "paragraphIndex"], message: "Visual cue points outside the turn." });
    }
    const scene = sceneAt(cue.paragraphIndex);
    if (scene && (scene.sceneId !== cue.sceneId || scene.revision !== cue.sceneRevision)) {
      context.addIssue({ code: "custom", path: ["visualCues", index, "sceneId"], message: "Visual cue does not belong to the active scene." });
    }
    if (cueIds.has(cue.cueId)) context.addIssue({ code: "custom", path: ["visualCues", index, "cueId"], message: "Cue IDs must be unique." });
    if (jobIds.has(cue.assetJobId)) context.addIssue({ code: "custom", path: ["visualCues", index, "assetJobId"], message: "Asset job IDs must be unique." });
    cueIds.add(cue.cueId);
    jobIds.add(cue.assetJobId);
  }

  const budgetedParagraphs = new Set(plan.visualCues.map((cue) => cue.paragraphIndex));
  for (const [index, cue] of (plan.cacheCues ?? []).entries()) {
    if (cue.paragraphIndex > finalParagraphIndex) {
      context.addIssue({ code: "custom", path: ["cacheCues", index, "paragraphIndex"], message: "Cache cue points outside the turn." });
    }
    const scene = sceneAt(cue.paragraphIndex);
    if (scene && (scene.sceneId !== cue.sceneId || scene.revision !== cue.sceneRevision)) {
      context.addIssue({ code: "custom", path: ["cacheCues", index, "sceneId"], message: "Cache cue does not belong to the active scene." });
    }
    if (budgetedParagraphs.has(cue.paragraphIndex)) {
      context.addIssue({ code: "custom", path: ["cacheCues", index, "paragraphIndex"], message: "Cache cues cannot share a paragraph with a budgeted visual cue." });
    }
    if (cueIds.has(cue.cueId)) context.addIssue({ code: "custom", path: ["cacheCues", index, "cueId"], message: "Cue IDs must be unique." });
    if (jobIds.has(cue.assetJobId)) context.addIssue({ code: "custom", path: ["cacheCues", index, "assetJobId"], message: "Asset job IDs must be unique." });
    cueIds.add(cue.cueId);
    jobIds.add(cue.assetJobId);
  }

  for (const [index, cue] of (plan.effectCues ?? []).entries()) {
    if (cue.paragraphIndex > finalParagraphIndex) {
      context.addIssue({ code: "custom", path: ["effectCues", index, "paragraphIndex"], message: "Effect cue points outside the turn." });
    }
  }

  const choiceIds = new Set<string>();
  for (const [index, choice] of plan.choices.entries()) {
    if (choice.unlocksAfterParagraph !== finalParagraphIndex) {
      context.addIssue({ code: "custom", path: ["choices", index, "unlocksAfterParagraph"], message: "Choices unlock after the final paragraph." });
    }
    if (choiceIds.has(choice.id)) context.addIssue({ code: "custom", path: ["choices", index, "id"], message: "Choice IDs must be unique." });
    choiceIds.add(choice.id);
  }

  let lastDeltaParagraph = -1;
  for (const [index, item] of plan.continuityDeltas.entries()) {
    if (item.paragraphIndex > finalParagraphIndex) {
      context.addIssue({ code: "custom", path: ["continuityDeltas", index, "paragraphIndex"], message: "Continuity delta points outside the turn." });
    }
    if (item.paragraphIndex < lastDeltaParagraph) {
      context.addIssue({ code: "custom", path: ["continuityDeltas", index, "paragraphIndex"], message: "Continuity deltas must be ordered by paragraph." });
    }
    lastDeltaParagraph = item.paragraphIndex;
  }
  if (plan.terminalContinuity.revision !== plan.initialContinuity.revision + plan.continuityDeltas.length) {
    context.addIssue({
      code: "custom",
      path: ["terminalContinuity", "revision"],
      message: "Terminal continuity revision must advance once per delta."
    });
  }
});
export type TurnPlan = z.infer<typeof TurnPlanSchema>;
