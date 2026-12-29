import { isGenericLocation } from "./location-name.js";
import { maybeOptimizeSavedImageWebp } from "./image-webp.js";
import { isFlux3KleinSquareModel, isFluxKleinModel } from '../../shared/image-model-output.js';
import { generateBackendUuid } from '../core/uuid.js';
import {buildV2ImageRequest} from './v2-request-builder.js';
import type {ImageActivityInput} from '../../shared/image-usage.js';
import {castAllocationCandidates} from './cast-allocation.js';
import { loadImagePromptProfile, loadImagePromptProfileV2, prepareCapabilityOutput } from "./image-prompt-profile.js";
import { resolveImageOutputPlan, selectSmartFramingRatio } from './image-output-plan.js';
import { resolveShotSpec } from './shot-director.js';
import { resolveReferencePlan, resolveReferencePlanBudgeted, type ReferencePlan } from './reference-plan.js';
import { resolveStyleDNA, type StyleDNA } from '../../shared/style-dna.js';
import { filterEmptySceneSuffix } from './prompt-serializers/helpers.js';
import type { ImageShotSpec } from '../../shared/image-shot-spec.js';
import { V2_SERIALIZER_REVISION, resolveImagePromptProfileV2 } from "../../shared/image-prompt-profile-v2.js";
import {assertCapabilityOutput} from '../../shared/model-output-capabilities.js';
import {findCastArt,saveCastArt,castArtToken,type CastArtIdentity} from './cast-art.js';
import {findLocationArt,saveLocationArt,locationArtToken,type LocationArtIdentity} from './location-art.js';
import {findBackdropArt,saveBackdropArt,findApprovedLocationArt} from './scene-art-index.js';
import { globalOutputParameters, templateOutputParameters, modelOutputParameters, assertModelOutputParameters, providerOutputParameters } from "./template-output.js";
import { sanitizeImagePayloadParameters } from "../../shared/image-payload-sanitizer.js";
import { applyAttireOverride } from "./attire.js";
export { applyAttireOverride, isClothingTag, cleanClothingFromPhrase } from "./attire.js";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { applyImageEdits, compactImageRequest, type ImageGenerationRequest, type ImagePreparationMetadata, type RebuildOptions } from "./image-review.js";
import { assertPromptLengths, fitPromptToBudget } from '../../shared/prompt-length.js';
import {rewriteImagePrompt,enrichImagePrompt,assertEffectivePromptBudget} from './prompt-rewrite.js';
import {synthesizeImagePrompts, type SynthesizerCueInput, type SynthesizedPromptResult} from './prompt-synthesizer.js';
import {assertEnsembleAppearance} from './prompt-protection.js';
import type { VisualNovelConfig } from "../../config.js";
import { DEFAULT_CONFIG } from "../../config.js";
import { novelAiCapabilities, novelAiQualityTags, NOVELAI_NEGATIVE_DEFAULT, renderNovelAiEmphasis } from "./novelai-prompt.js";
import { AssetJobSchema, MAX_CACHE_CUES_PER_TURN, type AssetJob, type SceneState, type TurnPlan, type VisualCue } from "../../shared/contracts.js";
import { AssetScheduler } from "../core/asset-scheduler.js";
import {
  SceneImageCache,
  backdropDigestOf,
  beatDigestOf,
  canonicalJson,
  cyrb53,
  sceneEpisodeOf,
  sceneImageCacheKey,
  sceneIdentityDigest,
  sceneImageScope,
  shortSceneKey,
  type SceneImageAdmission,
  type SceneImageCacheEntry,
  type SceneImageIdentity,
  type SceneImageMissReason,
  type SceneImageOutcome,
  type SceneImageProvenance
} from "../core/scene-image-cache.js";
import { POSE_EXPRESSION_CATALOGUE, poseById } from "../../shared/character.js";
import { compileActionProp } from "../../shared/action-prop.js";
import { renderImageTemplate, templateSnapshot, type ImagePromptMetadata } from "../../shared/image-templates.js";
import {adaptImagePrompt} from './prompt-adaptation.js';
import {sharedStyleSnapshot} from '../../shared/shared-style-snapshot.js';
import { buildVisualBrief, resolveTemplateIdentity } from "./visual-brief.js";
import { findCharacterDNA, type CharacterDNA, type CharacterDNALibrary } from "../../shared/character-dna.js";
import { loadCharacterDNALibrary } from "./character-dna-store.js";
import { loadStoryDNASet } from "./story-dna-store.js";
import type { StoryDNASet } from "../../shared/story-dna.js";
import {
  appearanceMapKeyFor,
  characterAppearanceKey,
  characterIdFor,
  normalizeCharacterName,
  stripAnatomyCompounds,
  subjectPromptFor,
  type CharacterAppearanceMap,
  type SubjectCategory
} from "../../shared/identity.js";
import { assemblePrompt, normalizeConfig, renderNegativeWithCurrentSelection, renderPrompt, splitTopLevelCsv, parseWeightedGroup, validateAndRepairDelimiters, type Config, type PromptEntry } from "../inlay-prompt/index.js";
import {
  loadCharacterAppearance,
  loadConfig,
  loadPortraits,
  savePortrait,
  VALID_IMAGE_MIMES,
  type StoredPortrait
} from "./storage.js";
import { REFERENCE_IMAGE_MAX_BYTES } from "../../protocol.js";
import {
  fetchReferenceImageViaFrontend,
  loadCardReferenceContext,
  type CardAssetResolution,
  type CardReferenceContext
} from "./reference-source.js";

export type AssetUpdateHandler = (jobs: AssetJob[], changed: AssetJob) => Promise<void> | void;

function hash(source: string): string {
  let value = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    value = Math.imul(value ^ source.charCodeAt(index), 0x01000193) >>> 0;
  }
  return value.toString(16).padStart(8, "0");
}

function hashReverse(source: string): string {
  let value = 0x811c9dc5;
  for (let index = source.length - 1; index >= 0; index -= 1) {
    value = Math.imul(value ^ source.charCodeAt(index), 0x01000193) >>> 0;
  }
  return value.toString(16).padStart(8, "0");
}

export function sceneForCue(plan: TurnPlan, cue: VisualCue): SceneState {
  const scene = plan.scenes.find((candidate) => candidate.sceneId === cue.sceneId && candidate.revision === cue.sceneRevision);
  if (!scene) throw new Error(`No scene owns visual cue ${cue.cueId}.`);
  return scene;
}

export type CueVisualState = {
  characterName: string;
  characterKey: string;
  /** Stable registry id when the planner resolved one; falls back to the name key. */
  characterId: string;
  /** Durable subject class persisted with the cue; `unknown` defers to the identity text. */
  subjectCategory: SubjectCategory;
  baseIdentity: string;
  identity: string;
  attire: string;
};

export function portraitIdentityFingerprint(name: string, identity: string, config: VisualNovelConfig, provider: string | null): string {
  if (!identity.trim()) return "";
  return hash(JSON.stringify(["identity-v2", characterAppearanceKey(name), identity.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean).sort(), provider, config.imageConnectionId, config.imageModel]));
}

export function compatiblePortrait(portrait: StoredPortrait | undefined, fingerprint: string): StoredPortrait | undefined {
  // Card portraits live under their own `card:` key and never satisfy the
  // captured lookup; the guard covers hand-edited stores.
  if (portrait?.source === "card") return undefined;
  return fingerprint && portrait?.identityFingerprint === fingerprint ? portrait : undefined;
}

/** Portrait-store key for a character's card-sourced portrait. */
export function cardPortraitKey(characterKey: string): string {
  return `card:${characterKey}`;
}

/**
 * The cache-key reference descriptor for one cue in card mode: the card
 * sprite actually chosen (image id + asset name), the captured fallback
 * (with its portrait image id when one anchors this render), or none.
 */
export function cardReferenceForCache(
  cardPortrait: StoredPortrait | undefined,
  capturedPortrait: StoredPortrait | undefined
): SceneImageReference {
  if (cardPortrait) {
    return {
      source: "card",
      imageId: cardPortrait.imageId,
      ...(cardPortrait.assetName ? { assetName: cardPortrait.assetName } : {})
    };
  }
  if (capturedPortrait) {
    return {
      source: "captured",
      ...(capturedPortrait.imageId ? { imageId: capturedPortrait.imageId } : {})
    };
  }
  return { source: "none" };
}

/** The stored card portrait for a character, or undefined. */
export function cardPortraitFor(portraits: Record<string, StoredPortrait>, characterKey: string): StoredPortrait | undefined {
  const portrait = portraits[cardPortraitKey(characterKey)];
  return portrait?.source === "card" ? portrait : undefined;
}

export function resolveCueCharacterVisualState(
  scene: SceneState,
  cue: VisualCue,
  characterAppearance?: CharacterAppearanceMap
): CueVisualState {
  const characterName = cueCharacterName(scene, cue);
  const characterKey = characterAppearanceKey(characterName);
  const sceneCharacterName = normalizeCharacterName(scene.character || scene.cast[0] || "");
  const sceneCharacterKey = characterAppearanceKey(sceneCharacterName);

  let baseIdentity = "";
  if (characterKey && sceneCharacterKey && characterKey === sceneCharacterKey) {
    baseIdentity = scene.identityPrompt?.trim() ?? "";
  } else if (characterKey && sceneCharacterKey && characterKey !== sceneCharacterKey) {
    // Cue character differs from the scene's primary character.
    // Do not leak the scene character's identity prompt.
    const mapKey = appearanceMapKeyFor(characterAppearance, characterName);
    if (mapKey && characterAppearance?.[mapKey]) {
      baseIdentity = characterAppearance[mapKey].trim();
    } else if (scene.continuity?.characters) {
      const match = Object.entries(scene.continuity.characters).find(
        ([name]) => characterAppearanceKey(name) === characterKey
      );
      if (match && match[1]?.appearance) {
        baseIdentity = Object.values(match[1].appearance).filter(Boolean).join(", ");
      }
    }
  } else {
    baseIdentity = scene.identityPrompt?.trim() ?? "";
  }

  const savedKey=appearanceMapKeyFor(characterAppearance,characterName);
  if(savedKey&&characterAppearance?.[savedKey])baseIdentity=characterAppearance[savedKey];
  if (cue.resolvedIdentity !== undefined && (!savedKey||cue.visualSources?.includes('manual subject correction'))) baseIdentity = cue.resolvedIdentity;
  if (cue.imageTemplate) baseIdentity = resolveTemplateIdentity(scene, cue, characterAppearance).identity;
  const attire = cue.resolvedAttire !== undefined ? cue.resolvedAttire ?? "" : cue.attire || (characterKey === sceneCharacterKey ? scene.attire : null) || "";
  let identity = baseIdentity;
  if (attire && identity) {
    identity = applyAttireOverride(identity, attire);
  } else if (attire) {
    identity = attire;
  }

  const characterId = cue.characterId?.trim() || (characterKey === sceneCharacterKey && scene.characterId?.trim()) || characterIdFor(characterName);
  const subjectCategory: SubjectCategory = cue.subjectCategory
    ?? (characterKey === sceneCharacterKey ? scene.subjectCategory : undefined)
    ?? "unknown";
  return { characterName, characterKey, characterId, subjectCategory, baseIdentity, identity, attire };
}

/** Compiled camera block. Fixed for every scene image; kept in one place so the cache key sees the same values. */
const CUE_CAMERA = { framing: "upper body", angle: "eye level", perspective: "straight-on" } as const;

/**
 * Everything the prompt compiler consumed for one cue, plus its output. The
 * scene-image cache keys on this structured description, so it must stay the
 * single source for `compileImagePrompt` / `compileNegativePrompt`.
 */
export type CueDescription = {
  visualState: CueVisualState;
  pose: { id: string; suffix: string };
  actionTag: string | null;
  environment: SceneImageIdentity["environment"];
  framing: SceneImageIdentity["framing"];
  entry: PromptEntry;
  promptSyntax: Config["promptSyntax"];
};

export function describeCue(
  config: VisualNovelConfig,
  scene: SceneState,
  cue: VisualCue,
  characterAppearance?: CharacterAppearanceMap,
  provider?: string | null
): CueDescription {
  const promptSyntax = (config as any).promptSyntax ?? "comfyui";
  const compilerConfig = normalizeConfig({
    promptSyntax,
    promptStyle: "anima",
    supplement: true,
    customPositivePrefix: config.promptPrefix,
    customPositiveSuffix: filterEmptySceneSuffix(config.promptSuffix, cue.imageTemplate?.subjectMode),
    customNegative: config.negativePrompt,
    maxCharacters: 1,
    perspectiveMode: "dynamic",
    originalReference: config.originalReference,
    originalCreationName: config.originalCreationName,
    originalReferenceFormat: provider?.trim().toLowerCase() === "novelai" ? "tags" : "parenthetical"
  });
  const visualState = resolveCueCharacterVisualState(scene, cue, characterAppearance);
  const identity = visualState.identity;
  const [label, situation] = classifySubject(identity, visualState.subjectCategory);
  const pose = poseById(POSE_EXPRESSION_CATALOGUE, cue.poseExpressionId);
  const actionTag = compileActionProp(cue.action);
  const timeWeather = [scene.environment.timeOfDay, scene.environment.weather].filter(Boolean).join(", ");
  const desc = scene.environment.description?.trim();
  const isRedundantDesc = !desc || desc.toLowerCase() === `a quiet ${scene.environment.location.toLowerCase()}.` || desc.toLowerCase() === scene.environment.location.toLowerCase();
  const environment: SceneImageIdentity["environment"] = {
    location: scene.environment.location,
    timeWeather,
    lighting: scene.environment.lighting ?? null,
    description: isRedundantDesc ? null : desc,
    persistentElements: [...scene.environment.persistentElements]
  };
  const entry = assemblePrompt({
    environment: {
      location: [environment.location],
      timeWeather,
      lightingMood: environment.lighting ? [environment.lighting] : [],
      backgroundElements: environment.persistentElements,
      ...(environment.description ? { description: [environment.description] } : {})
    }
  }, {
    paragraph: 1,
    situation,
    camera: { ...CUE_CAMERA, focus: [] },
    characters: [{
      ...(config.originalReference && config.originalCreationName?.trim() && visualState.characterName
        ? { name: visualState.characterName }
        : {}),
      label,
      identity,
      expression: pose.suffix,
      ...(actionTag ? { action: actionTag } : {}),
      visibleTags: identity
    }]
  }, compilerConfig, 1, 1);
  return {
    visualState,
    pose: { id: pose.id, suffix: pose.suffix },
    actionTag: actionTag || null,
    environment,
    framing: { ...CUE_CAMERA },
    entry,
    promptSyntax
  };
}

function compilePromptEntry(
  config: VisualNovelConfig,
  scene: SceneState,
  cue: VisualCue,
  characterAppearance?: CharacterAppearanceMap
): PromptEntry {
  return describeCue(config, scene, cue, characterAppearance).entry;
}

export function cueUsesCharacterReference(cue: VisualCue): boolean {
  return !cue.imageTemplate || ((cue.imageTemplate.subjectMode === "one" || cue.imageTemplate.subjectMode === "ensemble") && cue.imageTemplate.referencePolicy === "character");
}

function withoutImageReferences(parameters: Record<string, unknown>): Record<string, unknown> {
  // Explicit empty overrides survive the host's merge with connection defaults.
  const cleared = Object.fromEntries(Object.entries(parameters).map(([key, value]) => [key,
    /(?:reference|(?:resolved|source|input|init)Images?)/i.test(key)
      ? Array.isArray(value) ? [] : typeof value === "string" ? "" : typeof value === "boolean" ? false : typeof value === "number" ? 0 : null
      : value]));
  return { ...cleared, resolvedReferenceImages: [] };
}

export function compileTemplateCue(
  config: VisualNovelConfig,
  scene: SceneState,
  cue: VisualCue,
  appearances?: CharacterAppearanceMap,
  characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA>,
  storyDNASet?: StoryDNASet
) {
  if (!cue.imageTemplate) throw new Error("This cue has no image template snapshot.");
  if (cue.imageTemplate.subjectMode === "ensemble" && cue.ensembleOverflow) throw new Error("This scene exceeds the 16-person ensemble limit. Choose a smaller group or another picture template; no cast members were silently omitted from a generated image.");
  const brief = buildVisualBrief(config, scene, cue, appearances, characterDNALibrary, storyDNASet);
  const format = (value: string) => config.imagePromptFormat === "tags" ? value.replace(/;\s*|\n+/g, ", ") : value;
  const compiled = renderImageTemplate(cue.imageTemplate, { style: config.promptPrefix, scene: format(brief.scene), subjects: format(brief.subjects), action: format(brief.action), composition: format(brief.composition), lighting: brief.lighting, suffix: filterEmptySceneSuffix(config.promptSuffix, brief.subjectMode), negative: config.negativePrompt });
  if (!compiled.prompt.trim()) throw new Error("The image template produced an empty prompt.");
  return { ...compiled, brief };
}

export function compileImagePrompt(
  config: VisualNovelConfig,
  scene: SceneState,
  cue: VisualCue,
  characterAppearance?: CharacterAppearanceMap,
  syntax?: Config["promptSyntax"],
  provider?: string | null,
  characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA>,
  storyDNASet?: StoryDNASet
): string {
  if (cue.imageTemplate) return compileTemplateCue(config, scene, cue, characterAppearance, characterDNALibrary, storyDNASet).prompt;
  if (provider === "novelai") return compileNovelAiRequest(config, scene, cue, characterAppearance, characterDNALibrary, storyDNASet).prompt;
  const selectedSyntax = syntax ?? (config as any).promptSyntax ?? "comfyui";
  const entry = describeCue(config, scene, cue, characterAppearance, provider ?? (selectedSyntax === "nai" ? "novelai" : null)).entry;
  return renderPrompt(entry.prompt, selectedSyntax);
}

/** One compiled payload is shared by generation and cache identity. */
export function compileNovelAiRequest(config: VisualNovelConfig, scene: SceneState, cue: VisualCue, appearances?: CharacterAppearanceMap, characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA>, storyDNASet?: StoryDNASet) {
  if (cue.imageTemplate) {
    const compiled = compileTemplateCue(config, scene, cue, appearances, characterDNALibrary, storyDNASet);
    const model = config.imageModel || "";
    const caps = novelAiCapabilities(model);
    if (config.imagePromptEngineVersion === 2 && caps.structured && compiled.brief.ensembleCast?.length) {
      const subjects = compiled.brief.ensembleCast.filter(subject => subject.appearance);
      const spatialHints = cue.shotHint?.spatialRelationships ?? [];
      const xSlots = subjects.length === 2 ? [0.28, 0.72] : subjects.length === 3 ? [0.20, 0.50, 0.80] : subjects.map((_, i) => Number((0.18 + (0.64 * i) / Math.max(1, subjects.length - 1)).toFixed(2)));
      const characterTags = subjects.map((subject, index) => {
        const nameLower = subject.name.toLowerCase();
        const hintLine = spatialHints.find((h) => h.toLowerCase().includes(nameLower)) ?? "";
        const horiz = /\bfar[- ]left\b/i.test(hintLine) ? "far-left"
          : /\bfar[- ]right\b/i.test(hintLine) ? "far-right"
          : /\bleft\b/i.test(hintLine) ? "left"
          : /\bright\b/i.test(hintLine) ? "right"
          : /\bcenter(?:ed)?\b/i.test(hintLine) ? "center"
          : (index === 0 ? "left" : index === subjects.length - 1 ? "right" : "center");
        const depth = /\bforeground\b/i.test(hintLine) ? "foreground"
          : /\bmidground\b/i.test(hintLine) ? "midground"
          : /\b(background|rear)\b/i.test(hintLine) ? "background"
          : undefined;
        const xMap: Record<string, number> = { "far-left": 0.16, "left": 0.28, "center": 0.50, "right": 0.72, "far-right": 0.84 };
        const yMap: Record<string, number> = { foreground: 0.56, midground: 0.46, background: 0.36 };
        const x = xMap[horiz] ?? xSlots[index] ?? 0.50;
        const y = depth ? (yMap[depth] ?? 0.50) : 0.50;
        const rawTags = [subject.appearance, subject.attire ? `wearing ${subject.attire}` : ""].filter(Boolean).join(", ");
        return {
          tags: renderNovelAiEmphasis(rawTags, model),
          centers: [{ x, y }]
        };
      });
      return { prompt: compiled.prompt, negativePrompt: compiled.negativePrompt, parameters: { qualityToggle: false, negativePrompt: compiled.negativePrompt, characterTags } };
    }
    // The complete self-contained template is the scene caption. Duplicating its
    // subjects into host character captions would silently change that prompt.
    return { prompt: compiled.prompt, negativePrompt: compiled.negativePrompt, parameters: { qualityToggle: false, negativePrompt: compiled.negativePrompt, characterTags: [] as { tags: string; centers?: Array<{ x: number; y: number }> }[] } };
  }
  const model = config.imageModel;
  const caps = novelAiCapabilities(model);
  const adjusted = { ...config, promptPrefix: config.promptPrefix === DEFAULT_CONFIG.promptPrefix ? "anime visual novel scene" : config.promptPrefix };
  const entry = describeCue(adjusted, scene, cue, appearances, "novelai").entry;
  const characterSections = caps.structured ? entry.prompt.characterSections ?? [] : [];
  const base = entry.prompt.sections.filter((section) => !characterSections.includes(section));
  const joined = base.join(", ");
  const quality = config.novelAiQualityTags === false ? [] : splitTopLevelCsv(novelAiQualityTags(model))
    .filter((tag) => !splitTopLevelCsv(joined).some((present) => present.trim().toLowerCase() === tag.trim().toLowerCase()));
  const prompt = renderNovelAiEmphasis([...base, ...quality].join(", "), model);
  const negative = config.novelAiUseDefaultNegative !== false && config.negativePrompt === DEFAULT_CONFIG.negativePrompt
    ? NOVELAI_NEGATIVE_DEFAULT : config.negativePrompt;
  const negativePrompt = renderNovelAiEmphasis(negative, model);
  return { prompt, negativePrompt, parameters: {
    qualityToggle: false, // Explicit tags above make additions visible and avoid duplicate host defaults.
    negativePrompt,
    characterTags: characterSections.map((tags) => ({ tags: renderNovelAiEmphasis(tags, model) }))
  } };
}

export function compileNegativePrompt(
  config: VisualNovelConfig,
  scene: SceneState,
  cue: VisualCue,
  characterAppearance?: CharacterAppearanceMap,
  characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA>,
  storyDNASet?: StoryDNASet
): string {
  if (cue.imageTemplate) return compileTemplateCue(config, scene, cue, characterAppearance, characterDNALibrary, storyDNASet).negativePrompt;
  const entry = compilePromptEntry(config, scene, cue, characterAppearance);
  if (entry.negative) return entry.negative;
  const compilerConfig = normalizeConfig({
    promptSyntax: "comfyui",
    promptStyle: "anima",
    supplement: true,
    customPositivePrefix: config.promptPrefix,
    customPositiveSuffix: config.promptSuffix,
    customNegative: config.negativePrompt,
    maxCharacters: 1,
    perspectiveMode: "dynamic"
  });
  return renderNegativeWithCurrentSelection(entry.shotNegative, entry.prompt.format ?? "ordered", compilerConfig);
}

/** Sort user image parameters deterministically. Internal reference payloads are never part of this map. */
function userImageParameters(config: VisualNovelConfig): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(config.imageParameters).sort()) out[key] = config.imageParameters[key];
  return out;
}

/**
 * Structured exact-compatibility identity for one cue: the effective state
 * the compiler consumed (durable subject, wardrobe, environment incl. lighting,
 * pose, bounded action, framing) AND the exact provider request it produced.
 * `provider` is the resolved image provider id (null when unknown).
 */
/**
 * The reference anchor actually chosen for one cue, carried in the cache key
 * in card mode only (captured-mode default keys keep their exact bytes).
 * "card" pins a fixed sprite (image id + asset name); "captured" is the
 * fallback to a captured portrait (with its image id when one anchors this
 * render); "none" renders unanchored (portrait capture or no identity).
 */
export type SceneImageReference =
  | { source: "card"; imageId: string; assetName?: string }
  | { source: "captured"; imageId?: string }
  | { source: "none" };

export function computeDeterministicV2Plan(input: {
  config: VisualNovelConfig;
  scene: SceneState;
  cue: VisualCue;
  characterAppearance?: CharacterAppearanceMap | undefined;
  characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA> | undefined;
  storyDNASet?: StoryDNASet | undefined;
  provider?: string | null | undefined;
  portraits?: Record<string, StoredPortrait | undefined> | undefined;
  reference?: SceneImageReference | undefined;
  relightRevision?: number | undefined;
  reframeRevision?: number | undefined;
}) {
  const { config, scene, cue, characterAppearance, characterDNALibrary, storyDNASet } = input;
  const compiled = compileTemplateCue(config, scene, cue, characterAppearance, characterDNALibrary, storyDNASet);
  const brief = { ...compiled.brief };
  // Display provenance does not change the rendered image or invalidate saved art.
  delete brief.subjectPreparation;
  const smartFraming = selectSmartFramingRatio({
    globalAspectRatio: (cue.preferredAspectRatio as VisualNovelConfig['imageOutputAspectRatio'] | undefined) || config.imageOutputAspectRatio,
    templateAspectRatio: cue.imageTemplate?.outputAspectRatio,
    templateCategory: cue.imageTemplate?.category,
    templateId: cue.imageTemplate?.id,
    shotIntent: cue.shotHint?.intent,
    subjectCount: cue.ensembleSubjects?.length ?? (cue.characterId ? 1 : 0),
    modelId: config.imageModel,
  });
  const baseOutputPlan = resolveImageOutputPlan({
    requestedRatio: smartFraming.requestedRatio,
    modelId: config.imageModel,
    resolutionPreference: config.imageResolutionPreference,
  });
  const outputPlan = {
    ...baseOutputPlan,
    framingMode: (smartFraming.smartApplied ? "smart" : smartFraming.requestedRatio ? "manual" : "default") as "smart" | "manual" | "default",
    framingReason: smartFraming.reason,
    ...(smartFraming.uncertain ? { uncertain: true } : {}),
  };
  const effectiveStyleId = (config.presentationRulesAllowStyleOverride && cue.preferredStyleId)
    ? cue.preferredStyleId
    : config.selectedSharedStyleId;
  const styleDNA = resolveStyleDNA(
    config,
    cue.imageTemplate?.cameraPolicy === 'fixed' ? cue.imageTemplate.id : effectiveStyleId,
  ).styleDNA;
  const shotSpec = resolveShotSpec({
    brief,
    outputPlan,
    template: cue.imageTemplate,
    cue,
    styleDNA,
    dialogueSafeAreaSetting: config.dialogueSafeArea,
    isDialogueOverlayTarget: !cue.visualSources?.includes('location art') && !cue.visualSources?.includes('cast art'),
  });
  const anchoring = referenceAnchoringEnabled(config) && cueUsesCharacterReference(cue);
  const referencePlan = anchoring
    ? resolveReferencePlan({
        brief,
        cue,
        ...(input.portraits ? { portraits: input.portraits } : {}),
        characterDNALibrary,
      })
    : undefined;
  const rawDnaRefUrls = (() => {
    if (!anchoring || !characterDNALibrary) return [];
    const rawMap = ('characters' in characterDNALibrary && characterDNALibrary.characters && typeof characterDNALibrary.characters === 'object')
      ? (characterDNALibrary as CharacterDNALibrary).characters
      : characterDNALibrary as Record<string, CharacterDNA>;
    const names = [cue.character, ...(cue.ensembleSubjects?.map(s => s.name) ?? [])]
      .filter((n): n is string => Boolean(n && n.trim()));
    return names.map((name) => {
      const dna = findCharacterDNA(rawMap, name);
      if (!dna) return null;
      return {
        id: dna.id,
        primary: dna.referenceImageUrl ?? null,
        secondary: dna.secondaryReferenceImageUrl ?? null,
      };
    }).filter(Boolean);
  })();
  const referencePlanDigest = cyrb53(
    canonicalJson({
      refs: (referencePlan?.references ?? []).map((ref) => ({
        imageId: ref.imageId,
        role: ref.role,
        subject: ref.subject ?? null,
        wireIndex: ref.wireIndex ?? null,
      })),
      dnaRefs: rawDnaRefUrls,
      anchor: anchoring ? (input.reference ?? { source: 'none' }) : null,
    }),
  );
  const v2SettingsSignature = {
    imagePromptDetail: config.imagePromptDetail ?? null,
    imageResolutionPreference: config.imageResolutionPreference ?? null,
    spatialFrustumEnabled: config.spatialFrustumEnabled ?? null,
    ideogramPromptMode: config.ideogramPromptMode ?? null,
    flux3KleinPromptMode: config.flux3KleinPromptMode ?? null,
    musePromptMode: config.musePromptMode ?? null,
    contentFidelityMode: config.contentFidelityMode ?? null,
    originalReference: config.originalReference ?? null,
    originalCreationName: config.originalCreationName ?? null,
    preferredFraming: cue.preferredFraming ?? null,
  };
  const continuityDigest = cyrb53(canonicalJson(scene.continuity ?? null));
  return {
    compiled,
    brief,
    outputPlan,
    styleDNA,
    shotSpec,
    referencePlan,
    shotSpecDigest: cyrb53(canonicalJson(shotSpec)),
    styleDnaDigest: cyrb53(canonicalJson(styleDNA)),
    outputPlanDigest: cyrb53(canonicalJson({ outputPlan, v2SettingsSignature })),
    referencePlanDigest,
    continuityDigest,
    ...(typeof input.relightRevision === 'number' && input.relightRevision > 0 ? { relightRevision: input.relightRevision } : {}),
    ...(typeof input.reframeRevision === 'number' && input.reframeRevision > 0 ? { reframeRevision: input.reframeRevision } : {}),
  };
}

export function sceneImageIdentityFor(
  config: VisualNovelConfig,
  scene: SceneState,
  cue: VisualCue,
  characterAppearance: CharacterAppearanceMap | undefined,
  provider: string | null,
  reference?: SceneImageReference,
  profileRevision?: string,
  characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA>,
  storyDNASet?: StoryDNASet,
  portraits?: Record<string, StoredPortrait | undefined>,
  revisions?: { relightRevision?: number; reframeRevision?: number }
): SceneImageIdentity {
  if (cue.imageTemplate) {
    const v2Plan = computeDeterministicV2Plan({
      config,
      scene,
      cue,
      characterAppearance,
      characterDNALibrary,
      storyDNASet,
      provider,
      portraits,
      reference,
      relightRevision: revisions?.relightRevision,
      reframeRevision: revisions?.reframeRevision,
    });
    const compiled = v2Plan.compiled;
    const brief = v2Plan.brief;
    const visual = resolveCueCharacterVisualState(scene, cue, characterAppearance);
    const { connectionId, workflowId } = splitConnectionSelection(config.imageConnectionId);
    const v2Fields = config.imagePromptEngineVersion === 2 ? {
      promptEngineVersion: 2 as const,
      serializerRevision: V2_SERIALIZER_REVISION,
      shotSpecDigest: v2Plan.shotSpecDigest,
      styleDnaDigest: v2Plan.styleDnaDigest,
      outputPlanDigest: v2Plan.outputPlanDigest,
      referencePlanDigest: v2Plan.referencePlanDigest,
      continuityDigest: v2Plan.continuityDigest,
      ...(v2Plan.relightRevision !== undefined ? { relightRevision: v2Plan.relightRevision } : {}),
      ...(v2Plan.reframeRevision !== undefined ? { reframeRevision: v2Plan.reframeRevision } : {}),
    } : {};
    return {
      ...v2Fields,
      imageTemplate: cue.imageTemplate,
      visualBrief: brief,
      subject: brief.subjectMode === "none" ? { characterId: "none", subjectCategory: "none" } : { characterId: visual.characterId, subjectCategory: visual.subjectCategory },
      appearance: { identity: brief.subjects, attire: brief.subjectMode === "none" ? "" : visual.attire },
      environment: { location: scene.environment.location, timeWeather: [scene.environment.timeOfDay, scene.environment.weather].filter(Boolean).join(", "), lighting: scene.environment.lighting, description: scene.environment.description, persistentElements: scene.environment.persistentElements },
      pose: { id: brief.subjectMode === "none" ? "none" : cue.poseExpressionId ?? "idle", suffix: "" },
      action: brief.action || null,
      framing: { framing: brief.framing, angle: "eye level", perspective: "straight-on" },
      request: { prompt: compiled.prompt, negativePrompt: compiled.negativePrompt, provider, connectionId: connectionId ? workflowId ? `${connectionId}::${workflowId}` : connectionId : null, model: config.imageModel, parameters: { ...templateOutputParameters(cue.imageTemplate, provider, userImageParameters(config), {}), ...(config.imageOutputAspectRatio !== "default" ? { imageOutputAspectRatio: config.imageOutputAspectRatio } : {}) }, promptSyntax: config.imagePromptFormat, ...(profileRevision ? { profileRevision } : {}),
        referenceAnchoring: referenceAnchoringEnabled(config) && cueUsesCharacterReference(cue),
        ...(referenceAnchoringEnabled(config) && cueUsesCharacterReference(cue) ? { reference: reference ?? { source: "none" as const }, ...(config.referenceSource === "card" ? { referenceSource: "card" as const } : {}) } : {}) }
    };
  }
  const description = describeCue(config, scene, cue, characterAppearance, provider);
  const nai = provider === "novelai" ? compileNovelAiRequest(config, scene, cue, characterAppearance) : null;
  const { connectionId, workflowId } = splitConnectionSelection(config.imageConnectionId);
  const v2Fields = config.imagePromptEngineVersion === 2 ? {
    promptEngineVersion: 2 as const,
    serializerRevision: V2_SERIALIZER_REVISION
  } : {};
  return {
    ...v2Fields,
    subject: {
      characterId: description.visualState.characterId,
      subjectCategory: description.visualState.subjectCategory
    },
    appearance: {
      identity: description.visualState.identity,
      attire: description.visualState.attire
    },
    environment: description.environment,
    pose: description.pose,
    action: description.actionTag,
    framing: description.framing,
    request: {
      prompt: nai?.prompt ?? renderPrompt(description.entry.prompt, description.promptSyntax),
      negativePrompt: nai?.negativePrompt ?? compileNegativePrompt(config, scene, cue, characterAppearance),
      provider,
      connectionId: connectionId ? (workflowId ? `${connectionId}::${workflowId}` : connectionId) : null,
      model: config.imageModel,
      parameters: { ...userImageParameters(config), ...(nai?.parameters ?? {}), ...(config.imageOutputAspectRatio !== "default" ? { imageOutputAspectRatio: config.imageOutputAspectRatio } : {}) },
      promptSyntax: nai ? "nai" : description.promptSyntax,
      referenceAnchoring: referenceAnchoringEnabled(config),
      // Only present in card mode, so default ("captured") cache keys keep
      // their exact bytes. Card mode also carries the actually chosen
      // reference, so different sprites - and anchored vs fallback renders -
      // never share entries.
      ...(referenceAnchoringEnabled(config) && config.referenceSource === "card"
        ? { referenceSource: "card" as const, reference: reference ?? ({ source: "none" } as SceneImageReference) }
        : {})
    }
  };
}

/** Provider key used by cache-resolved (reuse-only) jobs. They never touch the scheduler. */
export const CACHE_JOB_PROVIDER = "cache";

export type SceneImageVerifier = (imageId: string) => Promise<boolean>;

/**
 * Default verifier: the image must still exist in Lumiverse. When the host
 * does not expose `images.get`, the asset is unverifiable and treated as
 * missing (normal generation runs instead).
 */
export function defaultSceneImageVerifier(spindle: SpindleAPI, userId?: string): SceneImageVerifier {
  return async (imageId) => {
    const api = (spindle as { images?: { get?: (id: string, userId?: string) => Promise<unknown> } }).images;
    if (!api || typeof api.get !== "function") throw new Error("images.get unavailable");
    return Boolean(await api.get(imageId, userId));
  };
}

export type SceneCacheOptions = {
  waitForDispatch?:(job:Readonly<AssetJob>,signal:AbortSignal)=>Promise<void>;
  canDispatch?:(job:Readonly<AssetJob>)=>boolean;
  requestIdForJob?:(jobId:string)=>string|undefined;
  onActivity?:(event:ImageActivityInput)=>void;
  onScheduler?:(scheduler:AssetScheduler)=>void;

  /** Controller can supersede one picture without aborting unrelated jobs. */
  onJobCancellationReady?:(cancelJob:(jobId:string)=>void)=>void;
  /** Reviewed pictures remain independent and never populate the automatic compiler cache. */
  independentRequests?: boolean;
  disableCacheStore?: boolean;
  /** Explicit prompt repair handles its own draft; avoid rewriting the old compiled prompt first. */
  skipAutomaticPromptRepair?:boolean;
  beforeGenerate?: (job: AssetJob, request: ImageGenerationRequest, metadata: ImagePreparationMetadata, signal: AbortSignal) => Promise<ImageGenerationRequest>;
  /** Exact content used to plan this turn; omitted for legacy records. */
  resolvedSourceText?: string;
  sceneCache?: SceneImageCache | null;
  /** Token minted when the batch was admitted; defaults to a token minted at call time. */
  admission?: SceneImageAdmission;
  /** Jobs that must skip lookup (forced regeneration). They still claim and store. */
  bypassJobIds?: Iterable<string>;
  verifyImage?: SceneImageVerifier;
};

/**
 * Keep only the physical scene episodes this plan can reach. Call whenever a
 * plan is accepted for a chat (planning, retry, batch start). Idempotent.
 */
export function retainPlanEpisodes(cache: SceneImageCache, scope: string, plan: TurnPlan): number {
  return cache.retainEpisodes(scope, plan.scenes.map((scene) => sceneEpisodeOf(scene, cache.generation(scope))));
}

/**
 * Fail closed on identity: the cache only serves cues whose durable identity
 * was persisted by the planner (registry id, resolved appearance, subject
 * class). Legacy or unresolved cues always take normal generation.
 */
export function cacheEligibleCue(cue: VisualCue): boolean {
  if (cue.imageTemplate?.subjectMode === "ensemble") return false;
  if (cue.imageTemplate?.subjectMode === "none") return true;
  return Boolean(cue.characterId?.trim()) && Boolean(cue.resolvedIdentity?.trim()) && cue.subjectCategory !== undefined;
}

/** Resolve the image provider once per batch; null when unknown. */
export async function resolveSceneImageProvider(spindle: SpindleAPI, config: VisualNovelConfig, userId?: string): Promise<string | null> {
  return resolveImageProviderId(spindle, config, userId);
}

/**
 * Deterministic cache lookup for the plan's reuse-only candidates
 * (`plan.cacheCues`, the cues beyond `maxImagesPerTurn`). A hit becomes a
 * terminal `generated` job with provider `cache`; a miss produces nothing: no
 * job, no provider request, no budget change. Candidates that already have a
 * job (any status) are skipped. Never throws.
 */
export async function resolveCacheCues(
  spindle: SpindleAPI,
  plan: TurnPlan,
  config: VisualNovelConfig,
  characterAppearance: CharacterAppearanceMap | undefined,
  existingJobs: readonly AssetJob[],
  cache: SceneImageCache,
  userId?: string,
  options: { resolvedSourceText?: string; provider?: string | null; verifyImage?: SceneImageVerifier; log?: (line: string) => void; includeBudgeted?: boolean; characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA>; storyDNASet?: StoryDNASet } = {}
): Promise<AssetJob[]> {
  if (config.imageReusePolicy === "off") return [];
  const candidates = options.includeBudgeted || (plan.classifierVisuals && config.systemOneMode === "on")
    ? [...plan.visualCues, ...(plan.cacheCues ?? [])]
    : plan.cacheCues ?? [];
  if (candidates.length === 0) return [];
  const scope = sceneImageScope(userId, plan.key.chatId);
  const haveJob = new Set(existingJobs.map((job) => job.jobId));
  const pending = candidates.filter((cue) => !haveJob.has(cue.assetJobId));
  if (pending.length === 0) return [];
  const profile = await resolveImageProfile(spindle, config, userId);
  const provider = options.provider !== undefined ? options.provider : profile.provider;
  if (provider === "novelai") config = { ...config, imageModel: config.imageModel || profile.model || "nai-diffusion-4-5-full" };
  const verify = options.verifyImage ?? defaultSceneImageVerifier(spindle, userId);
  const log = options.log ?? (() => {});
  let [characterDNALibrary, storyDNASet] = await Promise.all([
    options.characterDNALibrary !== undefined
      ? Promise.resolve(options.characterDNALibrary)
      : loadCharacterDNALibrary(spindle, plan.key.chatId, userId).catch(() => ({ version: 1 as const, characters: {} })),
    options.storyDNASet !== undefined
      ? Promise.resolve(options.storyDNASet)
      : loadStoryDNASet(spindle, plan.key.chatId, userId).catch(() => ({ locations: {}, items: {}, revision: 0 }))
  ]);
  // Card mode keys carry the chosen reference, so candidates resolve it the
  // same way the budgeted path does (stored portraits + one context lookup).
  const referenceSource = pending.some(cueUsesCharacterReference) && referenceAnchoringEnabled(config) && provider !== null && REFERENCE_PROVIDERS.has(provider);
  const cardSource = referenceSource && config.referenceSource === "card";
  let candidatePortraits: Record<string, StoredPortrait> = {};
  let candidateResolutions: Map<string, CardAssetResolution> | null = null;
  if (referenceSource) {
    try {
      const [loaded, ctx] = await Promise.all([
        loadPortraits(spindle, plan.key.chatId, userId).catch(() => ({} as Record<string, StoredPortrait>)),
        cardSource ? loadCardReferenceContext(spindle, plan, userId, options).catch(() => null) : Promise.resolve(null)
      ]);
      candidatePortraits = loaded;
      candidateResolutions = ctx?.resolutions ?? null;
    } catch {
      candidatePortraits = {};
      candidateResolutions = null;
    }
  }
  const resolved: AssetJob[] = [];
  for (const cue of pending) {
    let scene: SceneState;
    try {
      scene = sceneForCue(plan, cue);
    } catch {
      continue;
    }
    if (!cacheEligibleCue(cue)) {
      cache.recordMiss("identity_unresolved");
      log(`scene-cache candidate p${cue.paragraphIndex} miss reason=identity_unresolved (no job, no request)`);
      continue;
    }
    let key: string;
    let keyDigest: string | null = null;
    try {
      let reference: SceneImageReference | undefined;
      if (cardSource && cueUsesCharacterReference(cue)) {
        const visualState = resolveCueCharacterVisualState(scene, cue, characterAppearance);
        const cardPortrait = visualState.characterKey
          ? cardPortraitFor(candidatePortraits, visualState.characterKey)
          : undefined;
        // A candidate whose sprite is not stored yet will fetch it on the
        // budgeted path, so key it by the resolution (same image id + asset).
        const pendingResolution = visualState.characterKey
          ? candidateResolutions?.get(visualState.characterKey)
          : undefined;
        const pendingAsPortrait: StoredPortrait | undefined = !cardPortrait && pendingResolution
          ? {
              name: visualState.characterName,
              imageId: pendingResolution.imageId,
              data: "",
              mimeType: "image/png",
              createdAt: new Date().toISOString(),
              source: "card",
              ...(pendingResolution.assetName ? { assetName: pendingResolution.assetName } : {})
            }
          : undefined;
        const fingerprint = portraitIdentityFingerprint(visualState.characterName, visualState.baseIdentity, config, provider);
        const captured = !cardPortrait && !pendingAsPortrait && visualState.characterKey
          ? compatiblePortrait(candidatePortraits[visualState.characterKey], fingerprint)
          : undefined;
        reference = cardReferenceForCache(cardPortrait ?? pendingAsPortrait, captured);
      }
      if (!cardSource && referenceSource && cue.imageTemplate && cueUsesCharacterReference(cue)) {
        const visual = resolveCueCharacterVisualState(scene, cue, characterAppearance);
        const captured = compatiblePortrait(candidatePortraits[visual.characterKey], portraitIdentityFingerprint(visual.characterName, visual.baseIdentity, config, provider));
        reference = captured ? { source: "captured", imageId: captured.imageId } : { source: "none" };
      }
      const cacheIdentity = sceneImageIdentityFor(config, scene, cue, characterAppearance, provider, reference, profile.cacheProfile, characterDNALibrary, storyDNASet, candidatePortraits);
      const reusePolicy = config.imageReusePolicy === "off" ? "exact" : config.imageReusePolicy;
      key = sceneImageCacheKey(cacheIdentity, reusePolicy);
      keyDigest = sceneIdentityDigest(cacheIdentity, reusePolicy);
    } catch {
      continue;
    }
    const locationIdentity=locationArtIdentityFor(config,scene,cue,characterAppearance,provider,profile.cacheProfile,characterDNALibrary,storyDNASet);
    if(locationIdentity){
      const art=await findLocationArt(spindle,plan.key.chatId,locationIdentity,userId).catch(()=>null);
      if(art){resolved.push(locationArtJob(plan,cue,art,locationIdentity.requestFingerprint));continue;}
    }
    const castIdentity=castArtIdentityFor(config,scene,cue,characterAppearance,provider,profile.cacheProfile,characterDNALibrary,storyDNASet);
    if(castIdentity){
      const art=await findCastArt(spindle,plan.key.chatId,castIdentity,userId).catch(()=>null);
      if(art){resolved.push(locationArtJob(plan,cue,art,castIdentity.requestFingerprint,"cast"));continue;}
    }
    const episode = sceneEpisodeOf(scene, cache.generation(scope));
    const found = cache.lookup(scope, key, episode, keyDigest);
    if (found.status === "miss") {
      log(`scene-cache candidate p${cue.paragraphIndex} miss reason=${found.reason} key=${shortSceneKey(key)} (no job, no request)`);
      continue;
    }
    const verdict = await verifyEntry(cache, scope, key, found.entry, verify);
    if (verdict !== "ok") {
      log(`scene-cache candidate p${cue.paragraphIndex} miss reason=${verdict} image=${found.entry.imageId} (no job, no request)`);
      continue;
    }
    const timestamp = new Date().toISOString();
    const job = AssetJobSchema.parse({
      jobId: cue.assetJobId,
      ownerTurnKey: plan.key,
      sceneId: cue.sceneId,
      sceneRevision: cue.sceneRevision,
      paragraphIndex: cue.paragraphIndex,
      promptFingerprint: key,
      provider: CACHE_JOB_PROVIDER,
      priority: "background",
      status: "generated",
      imageId: found.entry.imageId,
      imageUrl: found.entry.imageUrl,
      error: null,
      queuedAt: timestamp,
      startedAt: timestamp,
      generatedAt: timestamp,
      readyAt: null,
      finishedAt: null
    });
    log(`scene-cache candidate p${cue.paragraphIndex} hit key=${shortSceneKey(key)} image=${found.entry.imageId} from message=${found.entry.provenance.assistantMessageId} -> extra swap without a request`);
    resolved.push(job);
  }
  return resolved;
}

/** Confirm a hit still points at a real asset; otherwise retire it. */
async function verifyEntry(
  cache: SceneImageCache,
  scope: string,
  key: string,
  entry: SceneImageCacheEntry,
  verify: SceneImageVerifier
): Promise<"ok" | Extract<SceneImageMissReason, "asset_missing" | "asset_unverifiable">> {
  let reason: "asset_missing" | "asset_unverifiable";
  try {
    if (await verify(entry.imageId)) return "ok";
    reason = "asset_missing";
  } catch {
    reason = "asset_unverifiable";
  }
  cache.revokeHit();
  cache.invalidate(scope, key, reason);
  cache.recordMiss(reason);
  return reason;
}

/** Only explicit environment templates enter the reusable place library. */
export function locationArtIdentityFor(
  config: VisualNovelConfig,
  scene: SceneState,
  cue: VisualCue,
  appearance: CharacterAppearanceMap | undefined,
  provider: string | null,
  profileRevision: string,
  characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA>,
  storyDNASet?: StoryDNASet
): LocationArtIdentity | null {
  if(!config.persistentLocationArt||provider===null||cue.imageTemplate?.category!=='environment'||cue.imageTemplate.subjectMode!=='none'||isGenericLocation(scene.environment.location))return null;
  const identity=sceneImageIdentityFor(config,scene,cue,appearance,provider,{source:'none'},profileRevision,characterDNALibrary,storyDNASet);
  const environment=canonicalJson(scene.environment);
  return {location:scene.environment.location,description:scene.environment.description.slice(0,4000),requestFingerprint:sceneImageCacheKey(identity),environmentFingerprint:`env:${hash(environment)}${hashReverse(environment)}`};
}
/** Whole rectangular portrait reuse; never substitute it for an image reference.
 * Reference-capable providers retain their anchoring/capture pipeline.
 * Strips transient scene/action/location noise so portrait cache hits carry across scenes. */
export function castAppearanceIdentity(scene:SceneState,cue:VisualCue,appearance?:CharacterAppearanceMap):{character:string,fingerprint:string}|null {
 if(cue.imageTemplate?.category!=='portrait'||cue.imageTemplate.subjectMode!=='one'||(cue.resolvedIdentity!==undefined&&!cue.resolvedIdentity.trim()))return null;
 const visual=resolveCueCharacterVisualState(scene,cue,appearance);
 if(!visual.characterName.trim()||!visual.baseIdentity.trim())return null;
 const text=canonicalJson([visual.characterId,visual.baseIdentity,visual.attire]);
 return {character:visual.characterName,fingerprint:`look:${hash(text)}${hashReverse(text)}`};
}
export function castArtIdentityFor(
  config: VisualNovelConfig,
  scene: SceneState,
  cue: VisualCue,
  appearance: CharacterAppearanceMap | undefined,
  provider: string | null,
  profileRevision: string,
  characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA>,
  storyDNASet?: StoryDNASet
): CastArtIdentity | null {
 if(!config.persistentCastArt||provider===null||cue.imageTemplate?.category!=='portrait'||cue.imageTemplate.subjectMode!=='one')return null;
 if(referenceAnchoringEnabled(config)&&cueUsesCharacterReference(cue)&&REFERENCE_PROVIDERS.has(provider))return null;
 if(cue.resolvedIdentity!==undefined&&!cue.resolvedIdentity.trim())return null;
 const visual=resolveCueCharacterVisualState(scene,cue,appearance);
 if(!visual.characterName.trim()||!visual.baseIdentity.trim())return null;
 const canonicalScene: SceneState = {
   ...scene,
   environment: {
     location: 'Portrait study',
     timeOfDay: null,
     weather: null,
     lighting: '',
     description: '',
     persistentElements: [],
   },
   continuity: { revision: 0, characters: {}, facts: {} },
 };
 const canonicalCue: VisualCue = {
   ...cue,
   action: null,
   expression: null,
   poseExpressionId: 'idle',
   visualDescription: undefined,
   shotHint: undefined,
   promptDelta: '',
 };
 const identity=sceneImageIdentityFor(config,canonicalScene,canonicalCue,appearance,provider,{source:'none'},profileRevision,characterDNALibrary,storyDNASet);
 const description=canonicalJson([visual.characterId,visual.baseIdentity,visual.attire]);
 return {character:visual.characterName,description:visual.identity.slice(0,4000),requestFingerprint:sceneImageCacheKey(identity),appearanceFingerprint:`look:${hash(description)}${hashReverse(description)}`};
}
function locationArtJob(plan:TurnPlan,cue:VisualCue,art:{imageId:string,imageUrl:string},key:string, reuseSource: "cast" | "location" = "location"):AssetJob {
 const timestamp=new Date().toISOString();
 return AssetJobSchema.parse({jobId:cue.assetJobId,ownerTurnKey:plan.key,sceneId:cue.sceneId,sceneRevision:cue.sceneRevision,paragraphIndex:cue.paragraphIndex,promptFingerprint:key,provider:CACHE_JOB_PROVIDER,reuseSource,priority:'background',status:'generated',imageId:art.imageId,imageUrl:art.imageUrl,error:null,queuedAt:timestamp,startedAt:timestamp,generatedAt:timestamp,readyAt:null,finishedAt:null});
}

export function createAssetJobs(
  plan: TurnPlan,
  config: VisualNovelConfig,
  characterAppearance?: CharacterAppearanceMap
): AssetJob[] {
  const now = new Date().toISOString();
  return plan.visualCues.map((cue, index) => {
    const scene = sceneForCue(plan, cue);
    const pose = poseById(POSE_EXPRESSION_CATALOGUE, cue.poseExpressionId);
    const promptIdentity = `${compileImagePrompt(config, scene, cue, characterAppearance)}\0${pose.id}${config.imageOutputAspectRatio !== "default" ? `\0${config.imageOutputAspectRatio}` : ""}`;
    return AssetJobSchema.parse({
      jobId: cue.assetJobId,
      ownerTurnKey: plan.key,
      sceneId: cue.sceneId,
      sceneRevision: cue.sceneRevision,
      paragraphIndex: cue.paragraphIndex,
      promptFingerprint: `${hash(promptIdentity)}${hashReverse(promptIdentity)}`,
      provider: "pending",
      priority: index === 0 ? "visible" : index === 1 ? "next" : "background",
      status: "queued",
      imageId: null,
      imageUrl: null,
      error: null,
      queuedAt: now,
      startedAt: null,
      generatedAt: null,
      readyAt: null,
      finishedAt: null
    });
  });
}

function replaceJob(jobs: AssetJob[], next: AssetJob): AssetJob[] {
  return jobs.map((job) => job.jobId === next.jobId ? next : job);
}

// Old index entries may include portraits saved under a room-only key.
export function canIndexBackdrop(scene: SceneState, cue: VisualCue): boolean {
  return cue.imageTemplate?.category === "environment" && cue.imageTemplate.subjectMode === "none"
    && !isGenericLocation(scene.environment.location);
}

function backdropDigestForCue(
  config: VisualNovelConfig,
  scene: SceneState,
  cue: VisualCue,
  characterAppearance: CharacterAppearanceMap | undefined,
  provider: string | null,
  profileRevision: string,
  characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA>,
  storyDNASet?: StoryDNASet,
): string {
  const identity = sceneImageIdentityFor(config, scene, cue, characterAppearance, provider, { source: "none" }, profileRevision, characterDNALibrary, storyDNASet);
  return "bg2:" + backdropDigestOf(identity);
}

/** Allocate classifier turns after cache lookup. Only distinct misses spend slots. */
export async function prepareAssetJobs(
  spindle: SpindleAPI,
  plan: TurnPlan,
  config: VisualNovelConfig,
  characterAppearance: CharacterAppearanceMap | undefined,
  cache: SceneImageCache,
  userId?: string,
  options: Pick<SceneCacheOptions, "resolvedSourceText" | "verifyImage"> = {}
): Promise<AssetJob[]> {
  let [characterDNALibrary, storyDNASet] = await Promise.all([
    loadCharacterDNALibrary(spindle, plan.key.chatId, userId).catch(() => ({ version: 1 as const, characters: {} })),
    loadStoryDNASet(spindle, plan.key.chatId, userId).catch(() => ({ locations: {}, items: {}, revision: 0 })),
  ]);
  if (config.imageGenerationTrigger === "scene-change" && plan.visualCues.length > 0) {
    const profile = await resolveImageProfile(spindle, config, userId);
    const effective = profile.provider === "novelai"
      ? { ...config, imageModel: config.imageModel || profile.model || "nai-diffusion-4-5-full" }
      : config;
    const kept: VisualCue[] = [];
    const deferred: VisualCue[] = [];
    const seenScenes = new Set<string>();
    for (const cue of plan.visualCues) {
      const scene = sceneForCue(plan, cue);
      const digest = backdropDigestForCue(effective, scene, cue, characterAppearance, profile.provider, profile.cacheProfile, characterDNALibrary, storyDNASet);
      const sceneKey = `${cue.sceneId}:${digest}`;
      if (!seenScenes.has(sceneKey)) {
        seenScenes.add(sceneKey);
        kept.push(cue);
      } else {
        deferred.push(cue);
      }
    }
    plan.visualCues = kept;
    const occupied = new Set(kept.map((c) => c.paragraphIndex));
    plan.cacheCues = [...(plan.cacheCues ?? []), ...deferred]
      .filter((c) => !occupied.has(c.paragraphIndex))
      .slice(0, MAX_CACHE_CUES_PER_TURN);
  }
  const castAllocation=castAllocationCandidates(plan,config,characterAppearance);
  if(castAllocation||(config.persistentLocationArt||config.persistentCastArt)&&!(plan.classifierVisuals&&config.systemOneMode==='on')){
    const profile=await resolveImageProfile(spindle,config,userId);
    const effective=profile.provider==='novelai'?{...config,imageModel:config.imageModel||profile.model||'nai-diffusion-4-5-full'}:config;
    const all=castAllocation?.candidates??[...plan.visualCues,...(plan.cacheCues??[])].sort((a,b)=>a.paragraphIndex-b.paragraphIndex);
    const queued=createAssetJobs({...plan,visualCues:all},effective,characterAppearance);
    let warm:AssetJob[]=[];
    if(castAllocation){
      retainPlanEpisodes(cache,sceneImageScope(userId,plan.key.chatId),plan);
      warm=await resolveCacheCues(spindle,{...plan,visualCues:all,cacheCues:[]},effective,characterAppearance,[],cache,userId,{...options,provider:profile.provider,includeBudgeted:true,characterDNALibrary,storyDNASet});
      // A cache hit must not skip a required first reference capture.
      if(referenceAnchoringEnabled(effective)&&profile.provider&&REFERENCE_PROVIDERS.has(profile.provider)){
        const portraits=await loadPortraits(spindle,plan.key.chatId,userId).catch(()=>({} as Record<string,StoredPortrait>));
        warm=warm.filter(job=>{const cue=all.find(c=>c.assetJobId===job.jobId)!;if(!cueUsesCharacterReference(cue))return true;const visual=resolveCueCharacterVisualState(sceneForCue(plan,cue),cue,characterAppearance);return Boolean(effective.referenceSource==='card'&&cardPortraitFor(portraits,visual.characterKey))||Boolean(compatiblePortrait(portraits[visual.characterKey],portraitIdentityFingerprint(visual.characterName,visual.baseIdentity,effective,profile.provider)));});
      }
    }
    const warmById=new Map(warm.map(job=>[job.jobId,job]));
    const selected:AssetJob[]=[],admitted:VisualCue[]=[],remaining:VisualCue[]=[];
    const seen=new Set<string>();let slots=0;const limit=config.maxImagesPerTurn>0?config.maxImagesPerTurn:Infinity;
    for(const cue of all){
      const scene=sceneForCue(plan,cue);
      const place=locationArtIdentityFor(effective,scene,cue,characterAppearance,profile.provider,profile.cacheProfile,characterDNALibrary,storyDNASet);
      const cast=castArtIdentityFor(effective,scene,cue,characterAppearance,profile.provider,profile.cacheProfile,characterDNALibrary,storyDNASet);
      const identity=place??cast;
      const art=place?await findLocationArt(spindle,plan.key.chatId,place,userId).catch(()=>null):cast?await findCastArt(spindle,plan.key.chatId,cast,userId).catch(()=>null):null;
      if(art&&identity){selected.push(locationArtJob(plan,cue,art,identity.requestFingerprint,place ? "location" : "cast"));admitted.push(cue);continue;}
      if(config.imageGenerationTrigger==="scene-change"||(config.persistentLocationArt&&cue.imageTemplate?.subjectMode==="none")){
        const bd=backdropDigestForCue(effective,scene,cue,characterAppearance,profile.provider,profile.cacheProfile,characterDNALibrary,storyDNASet);
        const persisted=await findBackdropArt(spindle,plan.key.chatId,bd,userId).catch(()=>null);
        if(persisted){selected.push(locationArtJob(plan,cue,persisted,bd));admitted.push(cue);continue;}
        const approvedLook=scene?.environment?.location?await findApprovedLocationArt(spindle,plan.key.chatId,scene.environment.location,userId).catch(()=>null):null;
        if(approvedLook?.status==="ready"&&approvedLook.mode==="reuse"){selected.push(locationArtJob(plan,cue,approvedLook,bd));admitted.push(cue);continue;}
      }
      const hit=warmById.get(cue.assetJobId);if(hit){selected.push(hit);admitted.push(cue);continue;}
      if(slots>=limit||(identity&&seen.has(identity.requestFingerprint))){remaining.push(cue);continue;}
      slots++;if(identity)seen.add(identity.requestFingerprint);admitted.push(cue);selected.push(queued.find(j=>j.jobId===cue.assetJobId)!);
    }
    // Allocation owns this newly accepted plan: promote free reuse and funded misses
    // before persisting/scheduling. Failed and retried jobs keep their admitted slots.
    const occupied=new Set(admitted.map(cue=>cue.paragraphIndex));
    plan.visualCues=admitted;
    // An unfunded optional candidate cannot coexist with an admitted cue at its
    // paragraph. Free cache/art hits were already admitted above, with their jobs.
    plan.cacheCues=[...remaining,...(castAllocation?.reuseOnly??[])].filter(cue=>!occupied.has(cue.paragraphIndex)).slice(0,MAX_CACHE_CUES_PER_TURN);
    return selected;
  }
  const rawCandidates = createAssetJobs(plan, config, characterAppearance);
  const candidates: AssetJob[] = [];
  if (config.imageGenerationTrigger === "scene-change" || config.persistentLocationArt) {
    const profile = await resolveImageProfile(spindle, config, userId);
    const effective = profile.provider === "novelai"
      ? { ...config, imageModel: config.imageModel || profile.model || "nai-diffusion-4-5-full" }
      : config;
    for (const job of rawCandidates) {
      const cue = plan.visualCues.find((c) => c.assetJobId === job.jobId);
      if (!cue) { candidates.push(job); continue; }
      const allowBackdropReuse = canIndexBackdrop(sceneForCue(plan, cue), cue);
      if (allowBackdropReuse) {
        const scene = sceneForCue(plan, cue);
        const backdropDigest = backdropDigestForCue(effective, scene, cue, characterAppearance, profile.provider, profile.cacheProfile, characterDNALibrary, storyDNASet);
        const persisted = await findBackdropArt(spindle, plan.key.chatId, backdropDigest, userId).catch(() => null);
        if (persisted) {
          candidates.push(locationArtJob(plan, cue, persisted, backdropDigest));
          continue;
        }
        const approvedLook = scene?.environment?.location
          ? await findApprovedLocationArt(spindle, plan.key.chatId, scene.environment.location, userId).catch(() => null)
          : null;
        if (approvedLook?.status === "ready" && approvedLook.mode === "reuse") {
          candidates.push(locationArtJob(plan, cue, approvedLook, backdropDigest));
          continue;
        }
        if (approvedLook?.status === "missing") {
          spindle.log.warn(`Approved look for "${approvedLook.location}" (${approvedLook.imageId}) is missing from storage; falling back to fresh generation.`);
        }
      }
      candidates.push(job);
    }
  } else {
    candidates.push(...rawCandidates);
  }
  if (!plan.classifierVisuals || config.systemOneMode !== "on") return candidates;
  const scope = sceneImageScope(userId, plan.key.chatId);
  retainPlanEpisodes(cache, scope, plan);
  const profile = await resolveImageProfile(spindle, config, userId);
  const provider = profile.provider;
  if (provider === "novelai") config = { ...config, imageModel: config.imageModel || profile.model || "nai-diffusion-4-5-full" };
  let warm = await resolveCacheCues(spindle, plan, config, characterAppearance, [], cache, userId, { ...options, provider, characterDNALibrary, storyDNASet });
  // Preserve the normal path's requirement to acquire a missing reference portrait.
  if (referenceAnchoringEnabled(config) && provider && REFERENCE_PROVIDERS.has(provider)) {
    const portraits = await loadPortraits(spindle, plan.key.chatId, userId).catch(() => ({} as Record<string, StoredPortrait>));
    warm = warm.filter((job) => {
      const cue = plan.visualCues.find((cue) => cue.assetJobId === job.jobId);
      if (!cue) return false;
      if (!cueUsesCharacterReference(cue)) return true;
      const state = resolveCueCharacterVisualState(sceneForCue(plan, cue), cue, characterAppearance);
      return Boolean(config.referenceSource === "card" && cardPortraitFor(portraits, state.characterKey))
        || Boolean(compatiblePortrait(portraits[state.characterKey], portraitIdentityFingerprint(state.characterName, state.baseIdentity, config, provider)));
    });
  }
  const warmById = new Map(warm.map((job) => [job.jobId, job]));
  const selected: AssetJob[] = [];
  const missingKeys = new Set<string>();
  const limit = config.maxImagesPerTurn > 0 ? config.maxImagesPerTurn : Infinity;
  for (const job of candidates) {
    const hit = warmById.get(job.jobId);
    if (hit) { selected.push(hit); continue; }
    const cue = plan.visualCues.find((cue) => cue.assetJobId === job.jobId)!;
    const scene = sceneForCue(plan, cue);
    const reusePolicy = config.imageReusePolicy === "off" ? "exact" : config.imageReusePolicy;
    const key = cacheEligibleCue(cue)
      ? `${sceneEpisodeOf(scene, cache.generation(scope))}:${sceneImageCacheKey(sceneImageIdentityFor(config, scene, cue, characterAppearance, provider, undefined, profile.cacheProfile), reusePolicy)}`
      : job.jobId;
    if (missingKeys.has(key) || missingKeys.size >= limit) continue;
    missingKeys.add(key);
    selected.push(job);
  }
  return selected;
}

function abortError(signal: AbortSignal): Error {
  const error = new Error(typeof signal.reason === "string" ? signal.reason : "Image generation cancelled.");
  error.name = "AbortError";
  return error;
}

// Cancel local consumption even when an adapter ignores its signal. A pending
// iterator.return() must not block shutdown or launch a second billed request.
async function* cancellableEvents<T>(events:AsyncIterable<T>, signal:AbortSignal) {
  const iterator=events[Symbol.asyncIterator]();
  let finished=false;
  try {
    while(!signal.aborted){
      const next=await waitForAdapter(iterator.next(),signal);
      if(next.done){finished=true;return;}
      yield next.value;
    }
    throw abortError(signal);
  } finally {
    if(!finished)void Promise.resolve().then(()=>iterator.return?.()).catch(()=>{});
  }
}

function waitForAdapter<T>(work:Promise<T>,signal:AbortSignal):Promise<T>{
  return new Promise((resolve,reject)=>{
    const stop=()=>reject(abortError(signal));
    signal.addEventListener("abort",stop,{once:true});
    if(signal.aborted)stop();
    work.then(resolve,reject).finally(()=>signal.removeEventListener("abort",stop));
  });
}

const REFERENCE_PROVIDERS = new Set(["novelai", "comfyui", "swarmui"]);

/** Whether reference anchoring is enabled for this config (default on). */
export function referenceAnchoringEnabled(config: VisualNovelConfig): boolean {
  return config.referenceAnchoring !== false && config.imageParameters.referenceAnchoring !== false;
}

/** The character a cue depicts, used as the portrait lookup key. */
export function cueCharacterName(scene: SceneState, cue: VisualCue): string {
  return normalizeCharacterName(cue.character || scene.character || scene.cast[0] || "");
}

/** Provider-specific reference parameters for one generation. */
export function referenceParametersFor(
  provider: string | null,
  portrait: Pick<StoredPortrait, "data" | "mimeType">,
  config: VisualNovelConfig
): Record<string, unknown> {
  if (!provider || !REFERENCE_PROVIDERS.has(provider)) return {};
  if (provider === "novelai") {
    const raw = Number(config.imageParameters.referenceStrength);
    const strength = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0.6;
    return {
      resolvedReferenceImages: [{
        data: portrait.data,
        strength,
        infoExtracted: 1,
        refType: "character"
      }]
    };
  }
  if (provider === "comfyui") {
    const raw = Number(config.imageParameters.referenceStrength);
    const strength = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0.7;
    return {
      resolvedSourceImages: [{ data: portrait.data, mimeType: portrait.mimeType }],
      ...(config.imageParameters.denoise !== undefined ? {} : { denoise: strength })
    };
  }
  return {
    resolvedSourceImages: [{ data: portrait.data, mimeType: portrait.mimeType }]
  };
}

/** Wire up to 3 bounded, wire-indexed reference payloads onto provider parameters. */
export function multiReferenceParametersFor(
  provider: string | null,
  referencePlan: ReferencePlan | undefined,
  config: VisualNovelConfig,
  fallbackPortrait?: Pick<StoredPortrait, "data" | "mimeType"> | null,
  supportsGenericRefs = false,
): Record<string, unknown> {
  const wired = (referencePlan?.references ?? [])
    .filter((ref) => typeof ref.wireIndex === "number" && Boolean(ref.dataUrl))
    .slice(0, 3);
  const parsed = wired
    .map((ref) => {
      const data = parseDataUrl(ref.dataUrl);
      return data ? { ...data, ref } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (parsed.length === 0) {
    return fallbackPortrait && provider ? referenceParametersFor(provider, fallbackPortrait, config) : {};
  }

  if (provider === "novelai") {
    const raw = Number(config.imageParameters.referenceStrength);
    const strength = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0.6;
    return {
      resolvedReferenceImages: parsed.map(({ data, ref }) => ({
        data,
        strength,
        infoExtracted: 1,
        refType: ref.role === "clothing" ? "style&character" : "character",
      })),
    };
  }
  if (provider === "comfyui") {
    const raw = Number(config.imageParameters.referenceStrength);
    const strength = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0.7;
    return {
      resolvedSourceImages: parsed.map(({ data, mimeType }) => ({ data, mimeType })),
      ...(config.imageParameters.denoise !== undefined ? {} : { denoise: strength }),
    };
  }
  if (provider === "swarmui") {
    return {
      resolvedSourceImages: parsed.map(({ data, mimeType }) => ({ data, mimeType })),
    };
  }
  if (supportsGenericRefs) {
    return {
      resolvedReferenceImages: parsed.map(({ data, mimeType, ref }) => ({
        data: ref.dataUrl ?? `data:${mimeType};base64,${data}`,
        mimeType,
        wireIndex: ref.wireIndex,
        role: ref.role,
        ...(ref.subject ? { subject: ref.subject } : {}),
      })),
    };
  }
  return {};
}

/** Parse a base64 data URL into raw base64 bytes and a MIME type. */
export function parseDataUrl(dataUrl: string | undefined): { data: string; mimeType: string } | null {
  if (typeof dataUrl !== "string") return null;
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1]!.toLowerCase();
  const data = match[2]!;
  if (!VALID_IMAGE_MIMES.has(mimeType)) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  return { mimeType, data };
}

/**
 * Split a settings connection id into the real connection profile id and an
 * optional ComfyUI workflow id. The settings catalog exposes per-workflow
 * entries as compound `<connectionId>::<workflowId>` ids.
 */
export function splitConnectionSelection(raw: string | null): { connectionId?: string; workflowId?: string } {
  if (!raw) return {};
  const separator = raw.indexOf("::");
  if (separator === -1) return { connectionId: raw };
  return { connectionId: raw.slice(0, separator), workflowId: raw.slice(separator + 2) };
}

async function resolveImageProviderId(
  spindle: SpindleAPI,
  config: VisualNovelConfig,
  userId?: string
): Promise<string | null> {
  return (await resolveImageProfile(spindle, config, userId)).provider;
}

function profileCacheIdentity(profile: { id?: string; provider?: string; model?: string; updated_at?: number; default_parameters?: Record<string, unknown> } | null | undefined): string {
  return canonicalJson([profile?.id, profile?.provider, profile?.model, profile?.updated_at, profile?.default_parameters ?? {}]);
}

async function resolveImageProfile(spindle: SpindleAPI, config: VisualNovelConfig, userId?: string): Promise<{ provider: string | null; model: string | null; cacheProfile: string }> {
  try {
    const { connectionId } = splitConnectionSelection(config.imageConnectionId);
    if (connectionId) {
      const connection = await spindle.imageGen.getConnection(connectionId, userId);
      return { provider: connection?.provider?.trim().toLowerCase() ?? null, model: connection?.model ?? null, cacheProfile: profileCacheIdentity(connection) };
    }
    const connections = await spindle.imageGen.listConnections(userId);
    const chosen = connections.find((candidate) => candidate.is_default) ?? connections[0];
    return { provider: chosen?.provider?.trim().toLowerCase() ?? null, model: chosen?.model ?? null, cacheProfile: profileCacheIdentity(chosen) };
  } catch {
    return { provider: null, model: null, cacheProfile: "unavailable" };
  }
}

export async function hydrateDnaReferenceImages(
  spindle: SpindleAPI,
  chatId: string,
  userId: string | undefined,
  dnaLibrary: CharacterDNALibrary | Record<string, CharacterDNA> | undefined,
  cue: VisualCue,
  signal?: AbortSignal,
): Promise<void> {
  if (!dnaLibrary || signal?.aborted) return;
  const chars = "characters" in dnaLibrary ? dnaLibrary.characters : dnaLibrary;
  if (!chars || typeof chars !== "object") return;

  const candidateNames = new Set<string>();
  if (cue.character) candidateNames.add(cue.character.trim().toLowerCase());
  if (cue.ensembleSubjects) {
    for (const sub of cue.ensembleSubjects) {
      if (sub.name) candidateNames.add(sub.name.trim().toLowerCase());
    }
  }

  const hydrateSlot = async (dna: CharacterDNA, field: "referenceImageUrl" | "secondaryReferenceImageUrl", charKey: string) => {
    if (signal?.aborted) return;
    const url = dna[field];
    if (!url || typeof url !== "string") return;
    if (url.startsWith("data:image/")) return;
    if (url.startsWith("http://") || url.startsWith("https://")) return;

    const imageId = url.replace(/^\/?(?:api\/v1\/)?images\//, "").trim();
    if (!imageId) return;

    try {
      const dataUrl = await fetchReferenceImageViaFrontend(spindle, {
        chatId,
        imageId,
        characterKey: charKey,
        ...(userId ? { userId } : {}),
        signal,
      });
      if (dataUrl && dataUrl.startsWith("data:image/")) {
        dna[field] = dataUrl;
      }
    } catch {
      // Fail safe, do not disrupt image generation
    }
  };

  for (const [key, dna] of Object.entries(chars)) {
    if (!dna) continue;
    const names = [dna.name, ...(dna.aliases ?? [])].map(n => n.trim().toLowerCase());
    const isTarget = candidateNames.size === 0 || names.some(n => candidateNames.has(n));
    if (isTarget) {
      await hydrateSlot(dna, "referenceImageUrl", key);
      await hydrateSlot(dna, "secondaryReferenceImageUrl", key);
    }
  }
}

export async function generateAssets(
  spindle: SpindleAPI,
  plan: TurnPlan,
  initialJobs: AssetJob[],
  config: VisualNovelConfig,
  signal: AbortSignal,
  onUpdate: AssetUpdateHandler,
  userId?: string,
  cacheOptions: SceneCacheOptions = {}
): Promise<AssetJob[]> {
  let jobs = [...initialJobs];
  const dispatchedJobs=new Set<string>();
  let previewProviders:Promise<Set<string>>|undefined;
  const supportsPreview=async(provider:string,signal:AbortSignal)=>{
    if(typeof spindle.imageGen?.generateStream!=="function")return false;
    if(provider==="comfyui"||provider==="swarmui")return true;
    if(!provider||typeof spindle.imageGen.getProviders!=="function")return false;
    previewProviders??=spindle.imageGen.getProviders(userId)
      .then(rows=>new Set(rows.filter(row=>row.capabilities?.websocketPreviewStreaming).map(row=>row.id.toLowerCase())))
      .catch(()=>new Set<string>());
    return (await waitForAdapter(previewProviders,signal)).has(provider);
  };
  const activity=(job:Readonly<AssetJob>,kind:ImageActivityInput['kind'])=>cacheOptions.onActivity?.({key:job.ownerTurnKey,jobId:job.jobId,requestId:cacheOptions.requestIdForJob?.(job.jobId),kind});
  for(const job of jobs)if(job.provider==='cache'&&job.imageId)activity(job,'cache-reuse');
  const placeToken=locationArtToken(spindle,plan.key.chatId,userId);
  const castToken=castArtToken(spindle,plan.key.chatId,userId);
  const providerKey = `image:${config.imageConnectionId ?? "default"}`;
  const scheduler = new AssetScheduler({ [providerKey]: { concurrency: config.imageConcurrency } });
  cacheOptions.onScheduler?.(scheduler);
  cacheOptions.onJobCancellationReady?.(jobId=>{scheduler.cancelUnshared(jobId,'A saved version replaced this picture.');});
  const cache = cacheOptions.sceneCache ?? null;
  // Provider detection also selects creation-reference formatting, even when
  // caching and image-reference anchoring are both disabled.
  const profile = await resolveImageProfile(spindle, config, userId);
  const provider = profile.provider;
  if (provider === "novelai") config = { ...config, imageModel: config.imageModel || profile.model || "nai-diffusion-4-5-full" };
  const profileV2ForAnchor = resolveImagePromptProfileV2(provider, config.imageModel || profile.model);
  const anchorable = plan.visualCues.some(cueUsesCharacterReference) && referenceAnchoringEnabled(config) && provider !== null && (REFERENCE_PROVIDERS.has(provider) || Boolean(profileV2ForAnchor?.features.references));
  const cardSource = anchorable && config.referenceSource === "card";

  let dnaWarning="";
  const [initialPortraits, characterAppearance, characterDNALibrary, storyDNASet] = await Promise.all([
    anchorable ? loadPortraits(spindle, plan.key.chatId, userId).catch(() => ({} as Record<string, StoredPortrait>)) : Promise.resolve({} as Record<string, StoredPortrait>),
    loadCharacterAppearance(spindle, userId, plan.key.chatId).catch(() => ({} as CharacterAppearanceMap)),
    loadCharacterDNALibrary(spindle, plan.key.chatId, userId).then(library=>{
      if(library.warnings?.length)dnaWarning="Some character entries could not be read. Check the cast and outfits before approving.";
      return library;
    }).catch(()=>{
      dnaWarning="The character library could not be read. Identity and wardrobe locks are unverified. Check the preview or retry.";
      return {version:1 as const,characters:{}};
    }),
    loadStoryDNASet(spindle, plan.key.chatId, userId).catch(() => ({ locations: {}, items: {}, revision: 0 }))
  ]);
  const portraits: Record<string, StoredPortrait> = { ...initialPortraits };

  if (config.debugLogging) {
    const portraitNames = Object.values(portraits).map((entry) => entry.name).join(", ");
    spindle.log.info(`[VN] reference anchoring ${anchorable ? `active (provider=${provider})` : referenceAnchoringEnabled(config) ? `inactive (provider=${provider ?? "unknown"} unsupported)` : "disabled by config"}; ${Object.keys(portraits).length} portrait(s)${portraitNames ? ` [${portraitNames}]` : ""}`);
  }

  /* ---- referenceSource "card": one fixed card asset per character ---- */
  // Resolution happens once per batch; the per-character relay fetch happens
  // at most once per chat (the stored portrait is the lock). Any failure in
  // here degrades to the captured path and never blocks the batch.
  const cardContext: CardReferenceContext | null = cardSource
    ? await loadCardReferenceContext(spindle, plan, userId, cacheOptions).catch(() => null)
    : null;
  const cardFetchPromises = new Map<string, Promise<StoredPortrait | null>>();
  const connectionMemo = new Map<string, ReturnType<typeof resolveImageConnectionSnapshot>>();
  async function resolveImageConnectionSnapshot(connId: string | null) {
    if (connId && typeof spindle.imageGen.getConnection === "function") {
      return spindle.imageGen.getConnection(connId, userId);
    }
    if (typeof spindle.imageGen.listConnections === "function") {
      return (await spindle.imageGen.listConnections(userId)).find((entry) => entry.is_default) ?? null;
    }
    return null;
  }
  const getBatchConnection = (connId: string | null) => {
    const key = connId ?? "__default__";
    let pending = connectionMemo.get(key);
    if (!pending) {
      pending = resolveImageConnectionSnapshot(connId);
      connectionMemo.set(key, pending);
    }
    return pending;
  };
  // Test escape hatch mirroring `referenceStrength`: not a provider parameter.
  const rawFetchTimeout = Number(config.imageParameters.referenceFetchTimeoutMs);
  const cardFetchTimeoutMs = Number.isFinite(rawFetchTimeout) && rawFetchTimeout > 0 ? rawFetchTimeout : undefined;
  const acquireCardPortrait = (characterName: string, characterKey: string, resolution: CardAssetResolution): Promise<StoredPortrait | null> => {
    const existing = cardFetchPromises.get(characterKey);
    if (existing) return existing;
    const pending = (async (): Promise<StoredPortrait | null> => {
      if (signal.aborted) return null;
      const dataUrl = await fetchReferenceImageViaFrontend(spindle, {
        chatId: plan.key.chatId,
        imageId: resolution.imageId,
        characterKey,
        ...(userId ? { userId } : {}),
        ...(cardFetchTimeoutMs !== undefined ? { timeoutMs: cardFetchTimeoutMs } : {}),
        signal
      });
      // Drop replies after cancellation. Once a storage write has started,
      // cancellation cannot undo that write; the provider boundary checks again.
      if (signal.aborted) return null;
      const parsed = parseDataUrl(dataUrl ?? undefined);
      if (!parsed || Math.floor(parsed.data.length * 3 / 4) > REFERENCE_IMAGE_MAX_BYTES) {
        // Never log the data URL itself; base64 stays out of the logs.
        if (config.debugLogging) spindle.log.info(`[VN] card reference for "${characterName}" unavailable (${dataUrl === null ? "relay timeout or error" : parsed ? "payload too large" : "invalid data URL"}) — using the captured path`);
        return null;
      }
      const stored: StoredPortrait = {
        name: characterName,
        imageId: resolution.imageId,
        data: parsed.data,
        mimeType: parsed.mimeType,
        createdAt: new Date().toISOString(),
        source: "card",
        ...(resolution.assetName ? { assetName: resolution.assetName } : {})
      };
      if (signal.aborted) return null;
      try {
        if (await savePortrait(spindle, plan.key.chatId, stored, userId, { key: cardPortraitKey(characterKey) })) {
          portraits[cardPortraitKey(characterKey)] = stored;
          if (config.debugLogging) spindle.log.info(`[VN] card reference locked for "${characterName}" -> ${resolution.assetName || "card avatar"} (${stored.imageId}, ${stored.mimeType}, ${stored.data.length} base64 chars)`);
        } else {
          const refreshed = await loadPortraits(spindle, plan.key.chatId, userId);
          const winner = cardPortraitFor(refreshed, characterKey);
          if (winner) {
            portraits[cardPortraitKey(characterKey)] = winner;
            return winner;
          }
        }
      } catch {
        // Non-fatal: the in-memory portrait still anchors this batch.
      }
      return stored;
    })();
    cardFetchPromises.set(characterKey, pending);
    return pending;
  };

  /* ---- scene-image cache (temporary, reuse-first, generate-on-miss) ---- */
  const scope = sceneImageScope(userId, plan.key.chatId);
  const admission = cache ? (cacheOptions.admission ?? cache.admission(scope)) : null;
  const bypass = new Set(cacheOptions.bypassJobIds ?? []);
  const verify = cacheOptions.verifyImage ?? defaultSceneImageVerifier(spindle, userId);
  const cacheLog = (line: string): void => {
    if (config.debugLogging) spindle.log.info(`[VN] ${line}`);
  };
  const observedGenerationMs: number[] = [];
  const estimateSavedMs = (): string => {
    if (observedGenerationMs.length === 0) return "unknown (no provider timing observed in this batch yet)";
    const mean = observedGenerationMs.reduce((sum, value) => sum + value, 0) / observedGenerationMs.length;
    return `~${Math.round(mean)}ms, estimate = mean of ${observedGenerationMs.length} provider call(s) in this batch`;
  };
  if (cache) {
    const retired = retainPlanEpisodes(cache, scope, plan);
    if (retired > 0) cacheLog(`scene-cache retired ${retired} entr${retired === 1 ? "y" : "ies"} from earlier physical scenes (episodes now ${plan.scenes.map((scene) => sceneEpisodeOf(scene, cache.generation(scope))).join(",")})`);
    cacheLog(`scene-cache batch admitted scope=${scope} epoch=${admission!.epoch} entries=${cache.size} bypass=${bypass.size}`);
  }
  const provenanceFor = (jobId: string, promptFingerprint: string): SceneImageProvenance => {
    const { connectionId, workflowId } = splitConnectionSelection(config.imageConnectionId);
    return {
      provider,
      connectionId: connectionId ? (workflowId ? `${connectionId}::${workflowId}` : connectionId) : null,
      model: config.imageModel,
      promptFingerprint,
      assistantMessageId: plan.key.assistantMessageId,
      swipeId: plan.key.swipeId,
      jobId
    };
  };
  const stillAdmitted = (): boolean => Boolean(cache && admission && cache.isAdmitted(admission) && !signal.aborted);
  /** After a budgeted store, reuse-only candidates may now hit. Deterministic, no requests. */
  let resolvingCandidates: Promise<void> = Promise.resolve();
  const resolveCandidatesNow = (): Promise<void> => {
    if (!cache || (!plan.cacheCues?.length && !plan.classifierVisuals)) return Promise.resolve();
    resolvingCandidates = resolvingCandidates.then(async () => {
      if (!stillAdmitted()) return;
      const extra = await resolveCacheCues(spindle, plan, config, characterAppearance, jobs, cache, userId, { ...cacheOptions, provider, verifyImage: verify, log: cacheLog, characterDNALibrary, storyDNASet });
      if (!stillAdmitted()) return;
      for (const job of extra) {
        if (jobs.some((existing) => existing.jobId === job.jobId)) continue;
        jobs = [...jobs, job];
        activity(job,'cache-reuse');
        await onUpdate(jobs, job);
      }
    }).catch(() => undefined);
    return resolvingCandidates;
  };

  const capturePromises = new Map<string, Promise<StoredPortrait | null>>();
  const ownedJobIds = new Set(initialJobs.map((job) => job.jobId));
  const unsubscribe = scheduler.subscribe((changed) => {
    if (!ownedJobIds.has(changed.jobId)) return;
    jobs = replaceJob(jobs, changed);
    if(changed.status==='cancelled'&&!dispatchedJobs.has(changed.jobId))activity(changed,'skipped');
    void onUpdate(jobs, changed);
  });
  const abort = (): void => {
    scheduler.cancelTurn((job) => ownedJobIds.has(job.jobId), typeof signal.reason === "string" ? signal.reason : undefined);
  };
  signal.addEventListener("abort", abort, { once: true });

  try {
    if (cache && (plan.cacheCues?.length || plan.classifierVisuals)) await resolveCandidatesNow();
    const scheduledCues = plan.classifierVisuals
      ? plan.visualCues.filter((cue) => initialJobs.some((job) => job.jobId === cue.assetJobId))
      : plan.visualCues;
    const sceneShotChain = new Map<string, { jobId: string; promise: Promise<{ cue: VisualCue; shotSpec: ImageShotSpec; styleDNA: StyleDNA } | undefined> }>();
    const lastScenePromptByScene = new Map<string, string>();
    const startedOrDoneJobIds = new Set<string>(
      initialJobs.filter((j) => j.status === "generated" || j.status === "browser_ready").map((j) => j.jobId),
    );
    // Optional batched AI Prompt Synthesizer: 1 single LLM pass across all pending cues of the turn (deadlock-free at any concurrency).
    let batchedSynthesizedPrompts: Map<string, SynthesizedPromptResult> | undefined;
    if (config.imagePromptSynthesizerMode === "batched" && config.imagePromptEngineVersion === 2 && !signal.aborted) {
      const pendingBatchItems: SynthesizerCueInput[] = [];
      const batchProfileV2 = resolveImagePromptProfileV2(provider, config.imageModel || profile.model);
      for (const cue of scheduledCues) {
        const existing = initialJobs.find((job) => job.jobId === cue.assetJobId);
        if (!existing || existing.status === "generated" || existing.status === "browser_ready" || !cue.imageTemplate) continue;
        const scene = sceneForCue(plan, cue);
        const compiled = compileTemplateCue(config, scene, cue, characterAppearance, characterDNALibrary, storyDNASet);
        const meta: ImagePromptMetadata = {
          template: cue.imageTemplate,
          selectionReason: cue.imageTemplateReason ?? "Default template",
          format: config.imagePromptFormat,
          brief: compiled.brief,
          sharedStyle: sharedStyleSnapshot(config, cue.imageTemplate),
          trackerStatus: cue.trackerStatus ?? (config.includeSimTrackerContext ? "not_found" : "disabled"),
        };
        const baseReq: ImageGenerationRequest = {
          prompt: compiled.prompt,
          ...(compiled.negativePrompt ? { negativePrompt: compiled.negativePrompt } : {}),
          ...(config.imageModel || profile.model ? { model: config.imageModel || profile.model! } : {}),
          parameters: {},
        };
        const builtBatch = buildV2ImageRequest({
          config,
          cue,
          request: baseReq,
          profile: batchProfileV2,
          brief: compiled.brief,
          metadata: meta,
          styleId: config.selectedSharedStyleId,
          portraits: initialPortraits,
          characterDNALibrary,
          shadow: { prompt: compiled.prompt, ...(compiled.negativePrompt ? { negativePrompt: compiled.negativePrompt } : {}) },
          referenceSummary: "Batch synthesis preview",
        });
        const sceneScopeKey = `${cue.sceneId}:${cue.sceneRevision}`;
        pendingBatchItems.push({
          jobId: existing.jobId,
          request: builtBatch.request,
          metadata: builtBatch.metadata,
          referencePlan: builtBatch.referencePlan,
          previousScenePrompt: lastScenePromptByScene.get(sceneScopeKey),
        });
        lastScenePromptByScene.set(sceneScopeKey, builtBatch.request.prompt);
      }
      if (pendingBatchItems.length > 0) {
        batchedSynthesizedPrompts = await synthesizeImagePrompts(spindle, {
          mode: "batched",
          items: pendingBatchItems,
          config,
          userId,
          signal,
        });
      }
    }
    const promises = scheduledCues.map((cue) => {
      const existing = initialJobs.find((job) => job.jobId === cue.assetJobId);
      if (!existing) throw new Error(`Missing asset job ${cue.assetJobId}.`);
      // A retry keeps finished images: such jobs are preserved as-is and never
      // re-scheduled (the scheduler only accepts queued jobs).
      if (existing.status === "generated" || existing.status === "browser_ready") return Promise.resolve(existing);
      const sceneScopeKey = `${cue.sceneId}:${cue.sceneRevision}`;
      const priorSceneShot = sceneShotChain.get(sceneScopeKey);
      let resolveSceneShot: ((value: { cue: VisualCue; shotSpec: ImageShotSpec; styleDNA: StyleDNA } | undefined) => void) | undefined;
      sceneShotChain.set(sceneScopeKey, {
        jobId: existing.jobId,
        promise: new Promise((resolve) => { resolveSceneShot = resolve; }),
      });
      const job = AssetJobSchema.parse({ ...existing, provider: providerKey });
      const scheduled=scheduler.schedule(job, async (scheduledJob, jobSignal) => {
        startedOrDoneJobIds.add(scheduledJob.jobId);
        let settledShotChain = false;
        const releaseSceneShot = (value?: { cue: VisualCue; shotSpec: ImageShotSpec; styleDNA: StyleDNA }) => {
          if (!settledShotChain) {
            settledShotChain = true;
            resolveSceneShot?.(value);
          }
        };
        try {
        if (signal.aborted) throw abortError(signal);
        const scene = sceneForCue(plan, cue);
        const visualState = resolveCueCharacterVisualState(scene, cue, characterAppearance);
        const canAnchor = anchorable && cueUsesCharacterReference(cue);
        if (cue.imageTemplate?.subjectMode !== "none" && cue.imageTemplate?.subjectMode !== "ensemble" && cue.resolvedIdentity !== undefined && !cue.resolvedIdentity.trim()) throw new Error(`No usable appearance was resolved for "${visualState.characterName}". Replan this turn with a character description; the previous character will not be substituted.`);
        const initialCompiled = cue.imageTemplate ? compileTemplateCue(config, scene, cue, characterAppearance, characterDNALibrary, storyDNASet) : null;
        const nai = provider === "novelai" ? compileNovelAiRequest(config, scene, cue, characterAppearance, characterDNALibrary, storyDNASet) : null;
        const prompt = initialCompiled ? initialCompiled.prompt : compileImagePrompt(config, scene, cue, characterAppearance, undefined, provider, characterDNALibrary, storyDNASet);
        const negativePrompt = nai?.negativePrompt ?? (initialCompiled ? initialCompiled.negativePrompt : compileNegativePrompt(config, scene, cue, characterAppearance, characterDNALibrary, storyDNASet));
        const characterName = visualState.characterName;
        const characterKey = visualState.characterKey;

        /* ---- card sprite reference first (referenceSource "card") ---- */
        // The stored card portrait is the per-chat lock; the relay fetch runs
        // at most once per character per batch and times out into the
        // captured path below.
        let cardPortrait: StoredPortrait | undefined;
        if (cardSource && canAnchor && characterKey) {
          cardPortrait = cardPortraitFor(portraits, characterKey);
          if (!cardPortrait) {
            const resolution = cardContext?.resolutions.get(characterKey);
            if (resolution) cardPortrait = (await acquireCardPortrait(characterName, characterKey, resolution)) ?? undefined;
          }
        }

        /* ---- reference anchoring decision first: unchanged, and it gates reuse ---- */
        // If another render is currently capturing this character, wait for it before proceeding.
        // Dependent renders wait; unrelated characters stay concurrent.
        if (!cardPortrait && canAnchor && characterKey && capturePromises.has(characterKey)) {
          try {
            await capturePromises.get(characterKey);
          } catch {
            // Predecessor capture failure is handled gracefully below
          }
        }

        const identityFingerprint = portraitIdentityFingerprint(characterName, visualState.baseIdentity, config, provider);
        let captureCharacterName = characterName;
        let captureCharacterKey = characterKey;
        let captureIdentityFingerprint = identityFingerprint;
        let portrait = cardPortrait ?? (canAnchor && characterKey ? compatiblePortrait(portraits[characterKey], identityFingerprint) : undefined);
        let isCaptureOwner = false;
        let captureResolve: ((val: StoredPortrait | null) => void) | undefined;

        let wantsCapture = canAnchor && Boolean(characterKey) && Boolean(identityFingerprint) && !portrait && !capturePromises.has(characterKey);
        if (wantsCapture) {
          isCaptureOwner = true;
          const promise = new Promise<StoredPortrait | null>((resolve) => {
            captureResolve = resolve;
          });
          capturePromises.set(characterKey, promise);
        }

        /* ---- reuse-first: exact-compatible cached image, or own the generation ---- */
        let cacheKey: string | null = null;
        let cacheDigest: string | null = null;
        let episode = "";
        let settle: ((outcome: SceneImageOutcome) => void) | null = null;
        if (cache && admission && config.imageReusePolicy === "off") {
          cache.recordMiss("disabled");
        } else if (cache && admission) {
          if (!cacheEligibleCue(cue)) {
            cache.recordMiss("identity_unresolved");
            cacheLog(`scene-cache p${cue.paragraphIndex} miss reason=identity_unresolved (planner did not persist a durable identity) -> generating`);
          } else {
            const cacheIdentity = sceneImageIdentityFor(
              config, scene, cue, characterAppearance, provider,
              cardSource ? cardReferenceForCache(cardPortrait, portrait) : cue.imageTemplate ? portrait ? { source: "captured", imageId: portrait.imageId } : { source: "none" } : undefined,
              profile.cacheProfile,
              characterDNALibrary,
              storyDNASet,
              portraits
            );
            const reusePolicy = config.imageReusePolicy === "off" ? "exact" : config.imageReusePolicy;
            cacheKey = sceneImageCacheKey(cacheIdentity, reusePolicy);
            cacheDigest = sceneIdentityDigest(cacheIdentity, reusePolicy);
            episode = sceneEpisodeOf(scene, cache.generation(scope));
            if (bypass.has(scheduledJob.jobId)) {
              cache.recordMiss("bypass");
              cacheLog(`scene-cache p${cue.paragraphIndex} miss reason=bypass (forced regeneration) key=${shortSceneKey(cacheKey)} -> generating`);
            } else if (wantsCapture) {
              // Reference anchoring needs this render to capture the character's
              // portrait. Reuse would skip that capture, so the cache stands aside
              // (the render is still owned and stored for later cues).
              cache.recordMiss("portrait_capture");
              cacheLog(`scene-cache p${cue.paragraphIndex} miss reason=portrait_capture (portrait for "${characterName}" must be captured by this render) key=${shortSceneKey(cacheKey)} -> generating`);
            } else {
              // Loop: a hit may turn out to point at a deleted asset, and a
              // waiter may be released by an aborted owner; both re-enter here.
              for (;;) {
                if (signal.aborted) throw abortError(signal);
                if (jobSignal.aborted) throw abortError(jobSignal);
                const found = cache.lookup(scope, cacheKey, episode, cacheDigest);
                if (found.status === "hit") {
                  const verdict = await verifyEntry(cache, scope, cacheKey, found.entry, verify);
                  if (verdict === "ok") {
                    cacheLog(`scene-cache p${cue.paragraphIndex} hit key=${shortSceneKey(cacheKey)} image=${found.entry.imageId} from message=${found.entry.provenance.assistantMessageId} job=${found.entry.provenance.jobId} -> generation avoided (saved: ${estimateSavedMs()})`);
                    activity(scheduledJob,'cache-reuse');
                    return { imageId: found.entry.imageId, imageUrl: found.entry.imageUrl };
                  }
                  cacheLog(`scene-cache p${cue.paragraphIndex} miss reason=${verdict} image=${found.entry.imageId} -> generating`);
                } else {
                  cacheLog(`scene-cache p${cue.paragraphIndex} miss reason=${found.reason} key=${shortSceneKey(cacheKey)}`);
                }
                const claim = cache.claim(scope, cacheKey, jobSignal);
                if (claim.role === "owner") {
                  settle = claim.settle;
                  cacheLog(`scene-cache p${cue.paragraphIndex} owns generation key=${shortSceneKey(cacheKey)}`);
                  break;
                }
                const waitStarted = Date.now();
                cacheLog(`scene-cache p${cue.paragraphIndex} waiting for in-flight compatible generation key=${shortSceneKey(cacheKey)}`);
                const outcome = await claim.promise;
                const waitedMs = Date.now() - waitStarted;
                if (outcome.kind === "entry") {
                  cacheLog(`scene-cache p${cue.paragraphIndex} shared in-flight result image=${outcome.entry.imageId} after ${waitedMs}ms wait -> generation avoided`);
                  cache.recordHitShared();
                  activity(scheduledJob,'cache-reuse');
                  return { imageId: outcome.entry.imageId, imageUrl: outcome.entry.imageUrl };
                }
                if (outcome.kind === "failed") {
                  cacheLog(`scene-cache p${cue.paragraphIndex} in-flight owner failed after ${waitedMs}ms wait -> failing once, no retry cascade`);
                  throw outcome.error instanceof Error ? outcome.error : new Error(String(outcome.error));
                }
                if (!cache.isAdmitted(admission)) {
                  const stale = new Error("Scene changed while waiting for a compatible image.");
                  stale.name = "AbortError";
                  throw stale;
                }
                cacheLog(`scene-cache p${cue.paragraphIndex} in-flight owner ${outcome.kind} after ${waitedMs}ms wait -> re-claiming`);
              }
            }
          }
        }

        let generationSettled = false;
        try {
          if (config.debugLogging && anchorable) {
            spindle.log.info(`[VN] cue p${cue.paragraphIndex}: ${portrait ? `anchored to portrait ${portrait.imageId} (${portrait.name})` : wantsCapture ? `no portrait for "${characterName}" yet — capturing this render` : `unanchored (character="${characterName}")`}`);
          }
          const compatiblePortraitsFor = (
            targetKey: string,
            resolved: StoredPortrait | undefined,
          ): Record<string, StoredPortrait> | undefined => {
            if (!referenceAnchoringEnabled(config) || !cueUsesCharacterReference(cue)) return undefined;
            const out: Record<string, StoredPortrait> = {};
            for (const [k, p] of Object.entries(portraits)) {
              if (!p) continue;
              const stripped = k.replace(/^card:/, '');
              if (targetKey && stripped === targetKey) {
                if (resolved) out[k] = resolved;
                continue;
              }
              out[k] = p;
            }
            if (targetKey && resolved) out[targetKey] = resolved;
            return out;
          };
          const activePortraits = compatiblePortraitsFor(characterKey, portrait);
          const activeDnaForRefs = !referenceAnchoringEnabled(config) || !cueUsesCharacterReference(cue) || wantsCapture
            ? undefined
            : characterDNALibrary;
          if (activeDnaForRefs) {
            await hydrateDnaReferenceImages(spindle, plan.key.chatId, userId, activeDnaForRefs, cue, signal);
          }
          const canUseV1Refs = provider && (REFERENCE_PROVIDERS.has(provider) || Boolean(profileV2ForAnchor?.features.references));
          const v1RefPlan = canUseV1Refs && (portrait || activeDnaForRefs)
            ? await resolveReferencePlanBudgeted({
                brief: initialCompiled?.brief,
                cue,
                portraits: activePortraits,
                characterDNALibrary: activeDnaForRefs,
              })
            : undefined;
          const supportsGenericRefsForAnchor = Boolean(profileV2ForAnchor?.features.references) && !/text-to-image|txt2img/i.test(config.imageModel || '');
          const multiRefParams = provider && (portrait || (v1RefPlan?.references.length ?? 0) > 0)
            ? multiReferenceParametersFor(provider, v1RefPlan, config, portrait, supportsGenericRefsForAnchor)
            : {};
          const parameters = (portrait || (v1RefPlan?.references.length ?? 0) > 0) && provider
            ? { ...config.imageParameters, ...multiRefParams }
            : {
                ...config.imageParameters,
                ...(provider === "comfyui" && config.imageParameters.denoise === undefined ? { denoise: 0.0 } : {})
              };
          const { connectionId, workflowId } = splitConnectionSelection(config.imageConnectionId);
          // Relay/capture waits and storage operations can outlive cancellation.
          // Never start paid work after either the batch or job was cancelled.
          if (signal.aborted) throw abortError(signal);
          if (jobSignal.aborted) throw abortError(jobSignal);
          const selected = await getBatchConnection(connectionId ?? null);
          const selectedProvider = selected?.provider?.trim().toLowerCase() ?? provider;
          const selectedModel = config.imageModel || selected?.model || "";
          const selectedNai = selectedProvider === "novelai"
            ? nai && selectedModel === config.imageModel ? nai
              : compileNovelAiRequest({ ...config, imageModel: selectedModel }, scene, cue, characterAppearance, characterDNALibrary, storyDNASet)
            : null;
          const effectiveParameters = {
            ...parameters,
            ...(selectedNai?.parameters ?? {}),
            ...(workflowId ? { workflow_id: workflowId } : {}),
          };
          const input: ImageGenerationRequest = {
            ...(connectionId ? { connection_id: connectionId } : {}),
            prompt,
            ...(cue.imageTemplate || negativePrompt ? { negativePrompt } : {}),
            ...(config.imageModel ? { model: config.imageModel } : {}),
            parameters: effectiveParameters,
            owner_chat_id: plan.key.chatId,
            includeDataUrl: wantsCapture,
            ...(userId ? { userId } : {})
          };
          // Freeze exposed profile defaults/model before review, including a default-profile selection.
          let frozen: ImageGenerationRequest = cacheOptions.beforeGenerate || cue.imageTemplate || selected ? {
            ...input,
            ...(selected?.id ? { connection_id: selected.id } : {}),
            ...(config.imageModel || selected?.model ? { model: config.imageModel || selected!.model } : {}),
            parameters: { ...templateOutputParameters(cue.imageTemplate, selected?.provider ?? provider, config.imageParameters, selected?.default_parameters ?? {}, config.imageModel || selected?.model), ...input.parameters }
          } : input;
          if (cue.imageTemplate) {
            frozen = applyImageEdits({...frozen,prompt,negativePrompt,ensembleCast:initialCompiled?.brief.ensembleCast}, {});
            if (negativePrompt) frozen.parameters = { ...frozen.parameters, negativePrompt };
          }
          if (!cueUsesCharacterReference(cue)) frozen = { ...frozen, parameters: withoutImageReferences(frozen.parameters ?? {}) };
          const metadataFor = (selectedCue: VisualCue, targetScene: SceneState = scene, briefOverride?: ReturnType<typeof compileTemplateCue>["brief"]): ImagePromptMetadata | undefined => selectedCue.imageTemplate ? {
            ...(selectedCue.presentationRuleTrace ? {presentationRuleTrace:selectedCue.presentationRuleTrace} : {}),
            template: selectedCue.imageTemplate, selectionReason: selectedCue.imageTemplateReason ?? "Default template", format: config.imagePromptFormat,
            brief: briefOverride ?? ((selectedCue === cue && targetScene === scene && initialCompiled)
              ? initialCompiled.brief
              : compileTemplateCue(config, targetScene, selectedCue, characterAppearance, characterDNALibrary, storyDNASet).brief),
            sharedStyle:sharedStyleSnapshot(config,selectedCue.imageTemplate),
            trackerStatus: selectedCue.trackerStatus ?? (config.includeSimTrackerContext ? "not_found" : "disabled"),
            ...(selectedCue.trackerSourceMessageId ? { trackerSourceMessageId: selectedCue.trackerSourceMessageId } : {})
          } : undefined;
          const baseMetadata: ImagePreparationMetadata = {
            provider: selected?.provider ?? provider ?? "Unknown",
            ...(selected ? { connectionRevision: selected.updated_at } : {}),
            referenceSummary: (() => {
              const parts: string[] = [];
              if (portrait) parts.push(`${portrait.source ?? "captured"} portrait: ${portrait.name} (${portrait.imageId})`);
              for (const ref of v1RefPlan?.references ?? []) {
                if (portrait && ref.imageId === portrait.imageId) continue;
                parts.push(`${ref.role ?? "reference"}: ${ref.subject ?? ref.label ?? ref.imageId} (${ref.imageId})`);
              }
              if (parts.length > 0) return parts.join(" · ");
              return wantsCapture ? "No reference yet; this picture will establish the portrait" : "No extension reference";
            })()
          };
          const initialMetadata = metadataFor(cue);
          const regenerateFor=(selectedCue:VisualCue)=>(request:ImageGenerationRequest,guidance?:string,pinnedClauses?:readonly string[],writerSignal=jobSignal)=>{
            if(guidance)return enrichImagePrompt(spindle,request,metadataFor(selectedCue),config,userId,writerSignal,guidance,pinnedClauses,lastScenePromptByScene.get(sceneScopeKey));
            const maxAllowed=request.promptProfileV2?.hardMaxCharacters??request.promptProfile?.maxCharacters??3000;
            const posOnly=request.promptProfile?.negativeMode==='positive-only'||request.promptProfileV2?.negativePolicy==='positive-only';
            const mode=(request.prompt.length+(request.negativePrompt?.length??0)>maxAllowed)||(posOnly&&Boolean(request.negativePrompt?.trim()))?'fit':'reroll';
            return rewriteImagePrompt(spindle,request,metadataFor(selectedCue),config,userId,writerSignal,mode,pinnedClauses);
          };
          const enrichFor=(selectedCue:VisualCue)=>(request:ImageGenerationRequest,guidance?:string,pinnedClauses?:readonly string[],writerSignal=jobSignal)=>enrichImagePrompt(spindle,request,metadataFor(selectedCue),config,userId,writerSignal,guidance,pinnedClauses,lastScenePromptByScene.get(sceneScopeKey));
          frozen.promptProfile=await loadImagePromptProfile(spindle,config,selected?.provider??provider,frozen.model);
          const frozenFraming = selectSmartFramingRatio({
            globalAspectRatio: config.imageOutputAspectRatio,
            templateAspectRatio: cue.imageTemplate?.outputAspectRatio,
            templateCategory: cue.imageTemplate?.category,
            templateId: cue.imageTemplate?.id,
            shotIntent: cue.shotHint?.intent,
            subjectCount: cue.ensembleSubjects?.length ?? (cue.characterId ? 1 : 0),
            parameters: frozen.parameters,
            capabilities: frozen.promptProfile?.output,
            modelId: frozen.model,
          });
          const frozenTargetRatio = config.imageOutputAspectRatio === 'smart'
            ? (frozenFraming.smartApplied ? (frozenFraming.requestedRatio ?? 'default') : 'default')
            : config.imageOutputAspectRatio;
          frozen.parameters = modelOutputParameters(selected?.provider ?? provider, frozen.model, globalOutputParameters(frozenTargetRatio as import("../../shared/image-output.js").ImageOutputRatio, selected?.provider ?? provider, frozen.model, frozen.parameters ?? {}));
          frozen=prepareCapabilityOutput(frozen,frozenFraming.requestedRatio,config.automaticImagePromptSettings&&isFluxKleinModel(frozen.model)&&!isFlux3KleinSquareModel(frozen.model)?'standard':config.imageResolutionPreference);
          const resolvedFrozenPlan = resolveImageOutputPlan({
            capabilities: frozen.promptProfile?.output,
            parameters: frozen.parameters,
            requestedRatio: frozenFraming.requestedRatio,
            resolutionPreference: config.automaticImagePromptSettings&&isFluxKleinModel(frozen.model)&&!isFlux3KleinSquareModel(frozen.model)?'standard':config.imageResolutionPreference,
            source: frozen.promptProfile?.outputSource === 'live' ? 'live' : frozen.promptProfile?.outputSource === 'catalogue' ? 'catalogue' : 'fallback',
            modelId: frozen.model,
          });
          frozen.outputPlan = {
            ...resolvedFrozenPlan,
            framingMode: frozenFraming.smartApplied ? "smart" : frozenFraming.requestedRatio ? "manual" : "default",
            framingReason: frozenFraming.reason,
            ...(frozenFraming.uncertain ? { uncertain: true } : {}),
          };
          if (config.imagePromptEngineVersion === 2 && cue.imageTemplate) {
            const previousSceneShot = priorSceneShot && startedOrDoneJobIds.has(priorSceneShot.jobId)
              ? await priorSceneShot.promise
              : undefined;
            const profileV2=await loadImagePromptProfileV2(spindle,config,selected?.provider??provider,frozen.model,frozen.parameters);
            const built=buildV2ImageRequest({
              config,
              cue,
              request:frozen,
              profile:profileV2,
              brief:initialMetadata?.brief??initialCompiled!.brief,
              metadata:initialMetadata,
              styleId:config.selectedSharedStyleId,
              portraits: activePortraits,
              characterDNALibrary: activeDnaForRefs,
              ...(previousSceneShot ? { previousSceneShot, shotTransitionMode: 'cross-beat' as const } : {}),
              shadow:{prompt:frozen.prompt,...(frozen.negativePrompt!==undefined?{negativePrompt:frozen.negativePrompt}:{})},
              referenceSummary:portrait?`${portrait.source??'captured'} portrait: ${portrait.name} (${portrait.imageId})`:wantsCapture?'No reference yet; this picture will establish the portrait':'No extension reference'
            });
            frozen=built.request;
            if (config.imagePromptSynthesizerMode === "batched") {
              const synth = batchedSynthesizedPrompts?.get(scheduledJob.jobId);
              if (synth?.synthesized) {
                frozen = applyImageEdits(
                  { ...frozen, prompt: synth.prompt, ...(synth.negativePrompt !== undefined ? { negativePrompt: synth.negativePrompt } : {}) },
                  {},
                );
                if (profileV2.negativePolicy === "positive-only") delete frozen.negativePrompt;
              }
            } else if (config.imagePromptSynthesizerMode === "per-picture") {
              const perMap = await synthesizeImagePrompts(spindle, {
                mode: "per-picture",
                items: [{
                  jobId: scheduledJob.jobId,
                  request: frozen,
                  metadata: built.metadata ?? initialMetadata,
                  referencePlan: built.referencePlan,
                  previousScenePrompt: lastScenePromptByScene.get(sceneScopeKey),
                }],
                config,
                userId,
                signal: jobSignal,
              });
              const synth = perMap.get(scheduledJob.jobId);
              if (synth?.synthesized) {
                frozen = applyImageEdits(
                  { ...frozen, prompt: synth.prompt, ...(synth.negativePrompt !== undefined ? { negativePrompt: synth.negativePrompt } : {}) },
                  {},
                );
                if (profileV2.negativePolicy === "positive-only") delete frozen.negativePrompt;
              }
            }
            if (frozen.prompt?.trim()) lastScenePromptByScene.set(sceneScopeKey, frozen.prompt);
            if (profileV2.features.references === true && referenceAnchoringEnabled(config) && cueUsesCharacterReference(cue) && !wantsCapture && (built.referencePlan?.references.length ?? 0) > 0) {
              const effProv = selected?.provider?.trim().toLowerCase() ?? provider;
              const multi = multiReferenceParametersFor(effProv, built.referencePlan, config, portrait, true);
              if (Object.keys(multi).length > 0) {
                frozen = { ...frozen, parameters: { ...(frozen.parameters ?? {}), ...multi } };
              }
            }
            if(initialMetadata&&built.metadata)Object.assign(initialMetadata,built.metadata);
            if (frozen.shotSpec && frozen.styleSnapshot) {
              releaseSceneShot({ cue, shotSpec: frozen.shotSpec, styleDNA: frozen.styleSnapshot });
            } else {
              releaseSceneShot(undefined);
            }
          } else {
            releaseSceneShot(undefined);
          }
          const adaptation=await adaptImagePrompt(spindle,frozen,initialMetadata,config,userId,jobSignal,cacheOptions.skipAutomaticPromptRepair);
          frozen=adaptation.request;
          const promptWasRewritten=adaptation.rewritten;
          if(adaptation.error)baseMetadata.promptAdaptationError=adaptation.error;
          if(dnaWarning && cue.imageTemplate?.subjectMode!=="none" && (cue.character||cue.ensembleSubjects?.length)){
            baseMetadata.requiresIdentityReview=true;
            baseMetadata.promptAdaptationError=[dnaWarning,adaptation.error].filter(Boolean).join(" ");
          }
          if(!adaptation.error && !config.reviewImages && !cacheOptions.skipAutomaticPromptRepair && (frozen.promptProfileV2 || frozen.promptProfile)) {
            const maxAllowed = frozen.promptProfileV2?.hardMaxCharacters ?? frozen.promptProfile?.maxCharacters ?? 3000;
            const negMode = frozen.promptProfileV2 ? (frozen.promptProfileV2.negativePolicy === 'positive-only' ? 'positive-only' : 'dual') : (frozen.promptProfile?.negativeMode ?? 'dual');
            const isStructuredJsonPrompt = frozen.promptProfileV2?.dialect === 'ideogram-v4' && frozen.prompt.trim().startsWith('{');
            if (!isStructuredJsonPrompt && (frozen.prompt.length + (frozen.negativePrompt?.length ?? 0) > maxAllowed || (negMode === 'positive-only' && Boolean(frozen.negativePrompt?.trim())))) {
              const autoFitted = fitPromptToBudget(frozen.prompt, frozen.negativePrompt ?? '', maxAllowed, negMode);
              frozen = applyImageEdits({ ...frozen, prompt: autoFitted.prompt, negativePrompt: autoFitted.negativePrompt }, {});
            }
          }
          if(promptWasRewritten){cacheKey=null;settle?.({kind:'released'});settle=null;}
          const approved = cacheOptions.beforeGenerate ? await cacheOptions.beforeGenerate(scheduledJob, frozen, {
            ...baseMetadata,
            regeneratePrompt:regenerateFor(cue),
            enrichPrompt:enrichFor(cue),
            ...(initialMetadata ? { imagePromptMetadata: initialMetadata } : {}),
            rebuildTemplate: async (templateId, options?: RebuildOptions) => {
              if (signal.aborted || jobSignal.aborted) throw abortError(jobSignal);
              const latestConfig = await loadConfig(spindle, userId);
              const template = latestConfig.imageTemplates.find(item => item.id === templateId);
              if (!template) throw new Error("This template is unavailable.");
              const relightScene: SceneState = (options?.relight || options?.manualLighting)
                ? {
                    ...scene,
                    environment: {
                      ...scene.environment,
                      ...(options.manualLighting?.timeOfDay ? { timeOfDay: options.manualLighting.timeOfDay } : {}),
                      ...(options.manualLighting?.lightingMood || options.manualLighting?.mood || options.manualLighting?.keyLightDirection
                        ? {
                            lighting: [
                              options.manualLighting?.lightingMood ?? options.manualLighting?.mood ?? scene.environment.lighting,
                              options.manualLighting?.keyLightDirection ? `${options.manualLighting.keyLightDirection} key light` : '',
                            ]
                              .filter(Boolean)
                              .join(', '),
                          }
                        : options?.relight && !scene.environment.lighting
                          ? { lighting: 'atmospheric relit key light' }
                          : {}),
                    },
                  }
                : scene;
              const baseCue = options?.correctedCue ?? cue;
              const nextCue = {
                ...baseCue,
                imageTemplate: templateSnapshot(template),
                imageTemplateReason: options?.correctedCue ? "Manual subject correction" : "Manual template selection",
                presentationRuleTrace: undefined,
              };
              const [latestCharacterDNALibrary, latestStoryDNASet] = await Promise.all([
                loadCharacterDNALibrary(spindle, plan.key.chatId, userId).catch(() => characterDNALibrary),
                loadStoryDNASet(spindle, plan.key.chatId, userId).catch(() => storyDNASet),
              ]);
              const nextCompiled = compileTemplateCue(latestConfig, relightScene, nextCue, characterAppearance, latestCharacterDNALibrary, latestStoryDNASet);
              const effectiveConnectionId = options?.connectionId !== undefined ? (options.connectionId.trim() || undefined) : selected?.id;
              const effectiveSelected = effectiveConnectionId && typeof spindle.imageGen?.getConnection === 'function'
                ? await spindle.imageGen.getConnection(effectiveConnectionId, userId)
                : selected;
              const effectiveProvider = effectiveSelected?.provider?.trim().toLowerCase() ?? selected?.provider ?? provider;
              const nextVisualState = options?.correctedCue
                ? resolveCueCharacterVisualState(relightScene, nextCue, characterAppearance)
                : null;
              const effectiveCharacterName = nextVisualState ? nextVisualState.characterName : characterName;
              const effectiveCharacterKey = nextVisualState ? nextVisualState.characterKey : characterKey;
              const effectiveIdentityFingerprint = nextVisualState
                ? portraitIdentityFingerprint(nextVisualState.characterName, nextVisualState.baseIdentity, latestConfig, effectiveProvider)
                : identityFingerprint;
              const rebuildProfileV2 = resolveImagePromptProfileV2(effectiveProvider, options?.model || latestConfig.imageModel || effectiveSelected?.model);
              const usesReference = referenceAnchoringEnabled(latestConfig) && cueUsesCharacterReference(nextCue) && effectiveProvider !== null && (REFERENCE_PROVIDERS.has(effectiveProvider) || Boolean(rebuildProfileV2?.features.references));
              let nextPortrait: StoredPortrait | undefined;
              if (usesReference) {
                const refreshed = await loadPortraits(spindle, plan.key.chatId, userId).catch(() => ({} as Record<string, StoredPortrait>));
                Object.assign(portraits, refreshed);
                if (latestConfig.referenceSource === "card") {
                  nextPortrait = cardPortraitFor(portraits, effectiveCharacterKey);
                  if (!nextPortrait) {
                    const context = cardContext ?? await loadCardReferenceContext(spindle, { ...plan, visualCues: [nextCue] }, userId, cacheOptions).catch(() => null);
                    const resolution = context?.resolutions.get(effectiveCharacterKey);
                    if (resolution) nextPortrait = (await acquireCardPortrait(effectiveCharacterName, effectiveCharacterKey, resolution)) ?? undefined;
                  }
                }
                nextPortrait ??= compatiblePortrait(portraits[effectiveCharacterKey], effectiveIdentityFingerprint);
              }
              if (signal.aborted || jobSignal.aborted) throw abortError(jobSignal);
              portrait = nextPortrait;
              captureCharacterName = effectiveCharacterName;
              captureCharacterKey = effectiveCharacterKey;
              captureIdentityFingerprint = effectiveIdentityFingerprint;
              wantsCapture = usesReference && Boolean(effectiveCharacterKey) && Boolean(effectiveIdentityFingerprint) && !nextPortrait;
              const nextPortraitsForCue = compatiblePortraitsFor(effectiveCharacterKey, nextPortrait);
              const nextDnaForRefs = !referenceAnchoringEnabled(latestConfig) || !cueUsesCharacterReference(nextCue) || wantsCapture
                ? undefined
                : latestCharacterDNALibrary;
              if (nextDnaForRefs) {
                await hydrateDnaReferenceImages(spindle, plan.key.chatId, userId, nextDnaForRefs, nextCue, signal);
              }
              const updated = applyImageEdits({...frozen,prompt:nextCompiled.prompt,negativePrompt:nextCompiled.negativePrompt,ensembleCast:nextCompiled.brief.ensembleCast}, {});
              const effectiveModel = options?.model !== undefined ? (options.model.trim() || undefined) : (updated.model || latestConfig.imageModel || effectiveSelected?.model);
              const nextNai = effectiveProvider === "novelai"
                ? compileNovelAiRequest({ ...latestConfig, imageModel: effectiveModel ?? "" }, relightScene, nextCue, characterAppearance, latestCharacterDNALibrary, latestStoryDNASet)
                : null;
              const nextRefPlan = effectiveProvider && (nextPortrait || nextDnaForRefs)
                ? await resolveReferencePlanBudgeted({ brief: nextCompiled.brief, cue: nextCue, portraits: nextPortraitsForCue, characterDNALibrary: nextDnaForRefs })
                : undefined;
              const nextProfileV2 = effectiveModel
                ? resolveImagePromptProfileV2(effectiveProvider ?? undefined, effectiveModel, latestConfig)
                : undefined;
              const nextSupportsGenericRefs = Boolean(nextProfileV2?.features.references) && !/text-to-image|txt2img/i.test(effectiveModel || '');
              const nextMultiRef = effectiveProvider
                ? multiReferenceParametersFor(effectiveProvider, nextRefPlan, latestConfig, nextPortrait, nextSupportsGenericRefs)
                : {};
              const request: ImageGenerationRequest = {
                ...updated,
                ...(effectiveConnectionId ? { connection_id: effectiveConnectionId } : {}),
                includeDataUrl: wantsCapture,
                ...(effectiveModel ? { model: effectiveModel } : {}),
                parameters: {
                  ...withoutImageReferences({ ...templateOutputParameters(nextCue.imageTemplate, effectiveProvider, latestConfig.imageParameters, effectiveSelected?.default_parameters ?? {}, effectiveModel), ...effectiveParameters }),
                  ...nextMultiRef,
                  ...(nextNai?.parameters ?? {})
                }
              };
              if (!effectiveModel) delete request.model;
              request.promptProfile = await loadImagePromptProfile(spindle, latestConfig, effectiveProvider, request.model);
              const rebuildFraming = selectSmartFramingRatio({
                globalAspectRatio: latestConfig.imageOutputAspectRatio,
                perPictureAspectRatio: options?.aspectRatio,
                templateAspectRatio: nextCue.imageTemplate?.outputAspectRatio,
                templateCategory: nextCue.imageTemplate?.category,
                templateId: nextCue.imageTemplate?.id,
                shotIntent: nextCue.shotHint?.intent,
                subjectCount: nextCue.ensembleSubjects?.length ?? (nextCue.characterId ? 1 : 0),
                parameters: request.parameters,
                capabilities: request.promptProfile?.output,
                modelId: request.model,
              });
              const rebuildTargetRatio = options?.aspectRatio && options.aspectRatio !== 'default'
                ? (rebuildFraming.requestedRatio ?? 'default')
                : latestConfig.imageOutputAspectRatio === 'smart'
                  ? (rebuildFraming.smartApplied ? (rebuildFraming.requestedRatio ?? 'default') : 'default')
                  : latestConfig.imageOutputAspectRatio;
              request.parameters = modelOutputParameters(effectiveProvider, request.model, globalOutputParameters(rebuildTargetRatio as import("../../shared/image-output.js").ImageOutputRatio, effectiveProvider, request.model, request.parameters ?? {}));
              const preparedRequest=prepareCapabilityOutput(request,rebuildFraming.requestedRatio,latestConfig.automaticImagePromptSettings&&isFluxKleinModel(request.model)&&!isFlux3KleinSquareModel(request.model)?'standard':latestConfig.imageResolutionPreference);
              const resolvedRebuildPlan = resolveImageOutputPlan({
                capabilities: request.promptProfile?.output,
                parameters: preparedRequest.parameters,
                requestedRatio: rebuildFraming.requestedRatio,
                resolutionPreference: latestConfig.automaticImagePromptSettings&&isFluxKleinModel(request.model)&&!isFlux3KleinSquareModel(request.model)?'standard':latestConfig.imageResolutionPreference,
                source: request.promptProfile?.outputSource === 'live' ? 'live' : request.promptProfile?.outputSource === 'catalogue' ? 'catalogue' : 'fallback',
                modelId: request.model,
              });
              preparedRequest.outputPlan = {
                ...resolvedRebuildPlan,
                framingMode: rebuildFraming.smartApplied ? "smart" : rebuildFraming.requestedRatio ? "manual" : "default",
                framingReason: rebuildFraming.reason,
                ...(rebuildFraming.uncertain ? { uncertain: true } : {}),
              };
              const nextMetadata=metadataFor(nextCue, relightScene, nextCompiled.brief)!;
              if (latestConfig.imagePromptEngineVersion === 2) {
                const profileV2=await loadImagePromptProfileV2(spindle,latestConfig,effectiveProvider,request.model,request.parameters);
                if(request.model)preparedRequest.model=request.model;else delete preparedRequest.model;
                const explicitTransition: 'same-picture' | 'reframe' | undefined =
                  options?.reframe && options?.lockContinuity
                    ? 'reframe'
                    : options?.relight && !options?.reframe
                      ? 'same-picture'
                      : undefined;
                const built=buildV2ImageRequest({
                  config:latestConfig,
                  cue:nextCue,
                  request:preparedRequest,
                  profile:profileV2,
                  brief:nextMetadata.brief,
                  metadata:nextMetadata,
                  styleId:options?.styleId??latestConfig.selectedSharedStyleId,
                  portraits: nextPortraitsForCue,
                  characterDNALibrary: nextDnaForRefs,
                  planParameters:request.parameters,
                  ...(frozen.shotSpec&&frozen.styleSnapshot?{previousShot:{cue,shotSpec:frozen.shotSpec,styleDNA:frozen.styleSnapshot}}:{...(frozen.shotSpec&&frozen.styleSnapshot?{}:{})}),
                  ...(explicitTransition ? { shotTransitionMode: explicitTransition } : {}),
                  previousShotRevision:frozen.shotSpec?.revision??0,
                  rebuild:options,
                  shadow:{prompt:nextCompiled.prompt,...(nextCompiled.negativePrompt!==undefined?{negativePrompt:nextCompiled.negativePrompt}:{})},
                  referenceSummary:nextPortrait?`${nextPortrait.source??'captured'} portrait: ${nextPortrait.name} (${nextPortrait.imageId})`:wantsCapture?'No reference yet; this picture will establish the portrait':'No extension reference'
                });
                Object.assign(preparedRequest,built.request);
                if (profileV2.features.references === true && referenceAnchoringEnabled(latestConfig) && cueUsesCharacterReference(nextCue) && !wantsCapture && (built.referencePlan?.references.length ?? 0) > 0) {
                  const rebuiltMulti = multiReferenceParametersFor(effectiveProvider ?? null, built.referencePlan, latestConfig, nextPortrait, true);
                  if (Object.keys(rebuiltMulti).length > 0) {
                    preparedRequest.parameters = { ...(preparedRequest.parameters ?? {}), ...rebuiltMulti };
                  }
                }
                if(built.metadata)Object.assign(nextMetadata,built.metadata);
              }
              const adapted=await adaptImagePrompt(spindle,preparedRequest,nextMetadata,config,userId,jobSignal);
              if (options?.strictProtection) {
                if (adapted.error) {
                  throw new Error(`${adapted.error} Your previous draft is retained.`);
                }
                assertPromptLengths(adapted.request.prompt, adapted.request.negativePrompt, adapted.request.promptProfileV2 ?? adapted.request.promptProfile);
                assertEffectivePromptBudget(adapted.request);
                assertEnsembleAppearance(adapted.request.ensembleCast, adapted.request.prompt, adapted.request.parameters?.characterTags);
              }
              const {promptAdaptationError:_previousAdaptationError,...cleanMetadata}=baseMetadata;
              return { request:adapted.request, metadata: { ...cleanMetadata, provider: effectiveProvider ?? baseMetadata.provider, ...(adapted.error?{promptAdaptationError:adapted.error}:{}), regeneratePrompt:regenerateFor(nextCue), enrichPrompt:enrichFor(nextCue), imagePromptMetadata: nextMetadata, referenceSummary: nextPortrait ? `${nextPortrait.source ?? "captured"} portrait: ${nextPortrait.name} (${nextPortrait.imageId})` : wantsCapture ? "No reference yet; this picture will establish the portrait" : "No extension reference" } };
            }
          }, jobSignal) : frozen;
          if (signal.aborted) throw abortError(signal);
          if (jobSignal.aborted) throw abortError(jobSignal);
          if (cacheOptions.beforeGenerate && selected?.id) {
            const latest = await spindle.imageGen.getConnection(selected.id, userId);
            if (!latest || latest.updated_at !== selected.updated_at) throw new Error("Image connection changed during review. Prepare the picture again.");
          }
          if (signal.aborted) throw abortError(signal);
          if (jobSignal.aborted) throw abortError(jobSignal);
          // A locally edited request cannot populate the compiler's original cache key.
          if (cacheOptions.disableCacheStore || JSON.stringify(approved) !== JSON.stringify(frozen)) { cacheKey = null; settle?.({ kind: "released" }); settle = null; }
          // Review callbacks cannot replace the frozen budget used to prepare this request.
          if (approved.model === frozen.model && (approved.connection_id || selected?.id) === (frozen.connection_id || selected?.id)) {
            if (frozen.promptProfile) approved.promptProfile = frozen.promptProfile; else delete approved.promptProfile;
            if (frozen.promptProfileV2) approved.promptProfileV2 = frozen.promptProfileV2; else delete approved.promptProfileV2;
          } else {
            const resolvedProvider = (approved.connection_id && approved.connection_id !== selected?.id && typeof spindle.imageGen?.getConnection === 'function' ? (await spindle.imageGen.getConnection(approved.connection_id, userId))?.provider?.trim().toLowerCase() : undefined) ?? selected?.provider ?? provider;
            approved.promptProfile = await loadImagePromptProfile(spindle, config, resolvedProvider, approved.model);
            approved.promptProfileV2 = resolveImagePromptProfileV2(resolvedProvider, approved.model, config, undefined, undefined, approved.parameters);
          }
          assertPromptLengths(approved.prompt, approved.negativePrompt, approved.promptProfileV2 ?? approved.promptProfile);
          assertEffectivePromptBudget(approved);
          const activeConnectionId = approved.connection_id || selected?.id;
          const activeSelected = (activeConnectionId && activeConnectionId !== selected?.id && typeof spindle.imageGen?.getConnection === 'function')
            ? await spindle.imageGen.getConnection(activeConnectionId, userId)
            : selected;
          const activeProvider = activeSelected?.provider?.trim().toLowerCase() ?? selected?.provider ?? provider;
          assertModelOutputParameters(activeProvider, approved.model, approved.parameters ?? {});
          if(approved.promptProfile?.output)assertCapabilityOutput(approved.promptProfile.output,approved.parameters??{});
          const {promptProfile:_promptProfile,promptProfileV2:_promptProfileV2,outputPlan:_outputPlan,shotSpec:_shotSpec,styleSnapshot:_styleSnapshot,ensembleCast,...providerRequest}=approved;
          if (approved.promptProfile?.negativeMode === 'positive-only' || approved.promptProfileV2?.negativePolicy === 'positive-only' || sanitizeImagePayloadParameters({}, activeProvider, approved.model) && approved.model && /ideogram|flux-3.*klein|recraft|banana/i.test(approved.model)) {
            delete providerRequest.negativePrompt;
          }
          const rawParams = providerOutputParameters(approved.parameters ?? {});
          const safeParams = sanitizeImagePayloadParameters(rawParams, activeProvider, approved.model);
          let effectiveEnsembleCast = ensembleCast;
          if (effectiveEnsembleCast?.some((m) => !m.appearance?.trim()) && cue.imageTemplate) {
            const freshDna = await loadCharacterDNALibrary(spindle, plan.key.chatId, userId).catch(() => characterDNALibrary);
            const freshStory = await loadStoryDNASet(spindle, plan.key.chatId, userId).catch(() => storyDNASet);
            const refreshed = compileTemplateCue(config, scene, cue, characterAppearance, freshDna, freshStory);
            if (refreshed.brief.ensembleCast?.length) {
              effectiveEnsembleCast = refreshed.brief.ensembleCast;
              if (providerRequest.prompt === approved.prompt) providerRequest.prompt = refreshed.prompt;
            }
          }
          assertEnsembleAppearance(effectiveEnsembleCast, providerRequest.prompt, safeParams.characterTags);
          const canStream=await supportsPreview(activeProvider??"",jobSignal);
          // The last asynchronous boundary: toggles during review/connection refresh
          // are checked again synchronously before the actual provider invocation.
          if(cacheOptions.waitForDispatch){do{await cacheOptions.waitForDispatch(scheduledJob,jobSignal);}while(cacheOptions.canDispatch&&!cacheOptions.canDispatch(scheduledJob));}
          else if(config.dataSaverMode)throw Object.assign(new Error('Automatic pictures are paused by data saver.'),{name:'AbortError'});
          if(signal.aborted)throw abortError(signal);if(jobSignal.aborted)throw abortError(jobSignal);
          const requestId=cacheOptions.requestIdForJob?.(scheduledJob.jobId)??await generateBackendUuid(),attemptId=await generateBackendUuid();
          if(jobSignal.aborted)throw abortError(jobSignal);
          const recordActivity=(kind:ImageActivityInput['kind'])=>cacheOptions.onActivity?.({key:scheduledJob.ownerTurnKey,jobId:scheduledJob.jobId,requestId,attemptId,kind});
          const generationStarted=Date.now();
          let providerSettled=false;const onProviderAbort=()=>{if(!providerSettled)recordActivity('cancel-unknown');};
          jobSignal.addEventListener('abort',onProviderAbort,{once:true});dispatchedJobs.add(scheduledJob.jobId);recordActivity('provider-start');
          const generateWithoutStream=()=>{
            if(jobSignal.aborted)throw abortError(jobSignal);
            // The non-streaming API has no signal. Keep only the activity receipt
            // after cancellation, never the image or a continuation of this job.
            const remote=spindle.imageGen.generate({ ...providerRequest, parameters: safeParams });
            void remote.then(
              late=>{if(jobSignal.aborted)recordActivity(late.imageId?'provider-success':'provider-failure');},
              ()=>{if(jobSignal.aborted)recordActivity('provider-failure');}
            ).catch(()=>{});
            return waitForAdapter(remote,jobSignal);
          };
          let result:Awaited<ReturnType<SpindleAPI['imageGen']['generate']>>;
          try{
            if (canStream) {
              let streamedResult: Awaited<ReturnType<SpindleAPI['imageGen']['generate']>> | undefined;
              let fallbackToSync = false;
              let receivedEvent = false;
              try {
                for await (const ev of cancellableEvents(spindle.imageGen.generateStream({ ...providerRequest, parameters: safeParams, signal: jobSignal }), jobSignal)) {
                  receivedEvent = true;
                  if (jobSignal.aborted) break;
                  const evRec = ev as { type?: unknown; result?: Awaited<ReturnType<SpindleAPI['imageGen']['generate']>>; imageId?: unknown; imageUrl?: unknown; imageDataUrl?: unknown };
                  if (evRec?.type === 'done' && evRec.result) {
                    streamedResult = evRec.result;
                  } else if (evRec?.type === 'done' && typeof evRec.imageId === 'string') {
                    streamedResult = evRec as Awaited<ReturnType<SpindleAPI['imageGen']['generate']>>;
                  }
                  if(streamedResult)break;
                }
              } catch (streamErr) {
                if (!jobSignal.aborted && !receivedEvent && !streamedResult && /not supported|websocketPreviewStreaming|unsupported/i.test(streamErr instanceof Error ? streamErr.message : String(streamErr))) {
                  fallbackToSync = true;
                } else {
                  throw streamErr;
                }
              }
              if (jobSignal.aborted) throw abortError(jobSignal);
              if (streamedResult) {
                result = streamedResult;
              } else if (fallbackToSync) {
                result = await generateWithoutStream();
              } else {
                throw new Error('The image stream ended without a completed image.');
              }
            } else {
              result = await generateWithoutStream();
            }
            if(jobSignal.aborted)throw abortError(jobSignal);
            providerSettled=true;recordActivity(result.imageId?'provider-success':'provider-failure');
          }
          catch(error){providerSettled=true;if(!jobSignal.aborted)recordActivity('provider-failure');throw error;}
          finally{jobSignal.removeEventListener('abort',onProviderAbort);}

          observedGenerationMs.push(Date.now() - generationStarted);

          if (signal.aborted) throw abortError(signal);
          if (jobSignal.aborted) throw abortError(jobSignal);
          if (!result.imageId) throw new Error("The image provider completed without a persisted image ID.");
          const savedImageId = await maybeOptimizeSavedImageWebp(spindle, result.imageId, config, { signal: jobSignal });

          if (wantsCapture) {
            const parsed = parseDataUrl(result.imageDataUrl);
            if (parsed) {
              const stored: StoredPortrait = {
                name: captureCharacterName,
                imageId: savedImageId,
                data: parsed.data,
                mimeType: parsed.mimeType,
                createdAt: new Date().toISOString(),
                prompt: approved.prompt,
                identityFingerprint: captureIdentityFingerprint
              };
              try {
                if (await savePortrait(spindle, plan.key.chatId, stored, userId, { replace: !compatiblePortrait(portraits[captureCharacterKey], captureIdentityFingerprint) })) {
                  portraits[captureCharacterKey] = stored;
                  if (config.debugLogging) spindle.log.info(`[VN] portrait captured for "${captureCharacterName}" -> ${stored.imageId} (${stored.mimeType}, ${stored.data.length} base64 chars)`);
                } else {
                  const refreshed = await loadPortraits(spindle, plan.key.chatId, userId);
                  const winner = refreshed[captureCharacterKey];
                  if (winner) portraits[captureCharacterKey] = winner;
                }
              } catch {
                // Non-fatal: anchoring simply resumes on a later turn.
              }
            }
          }
          // Always store the same-origin persisted-image route, the form the artwork
          // library, cast art and the reader all use. The host's `imageUrl` is not
          // verified from the browser and was not reliably loadable in the reader.
          const imageUrl = `/api/v1/images/${encodeURIComponent(savedImageId)}`;
          // Store only completed requests matching the compiler preparation. Edited
          // requests remain independent; they cannot poison automatic compatibility.
          const placeIdentity=!promptWasRewritten&&profileCacheIdentity(selected)===profile.cacheProfile&&JSON.stringify(approved)===JSON.stringify(frozen)?locationArtIdentityFor(config,scene,cue,characterAppearance,provider,profile.cacheProfile,characterDNALibrary,storyDNASet):null;
          if(placeIdentity){
            try{
              if(await saveLocationArt(spindle,plan.key.chatId,{...placeIdentity,imageId:savedImageId},userId,{token:placeToken,signal:jobSignal}))void resolveCandidatesNow();
            }catch(error){
              spindle.sendToFrontend({type:'vn_location_art_notice',chatId:plan.key.chatId,error:error instanceof Error?error.message:String(error)},userId);
            }
          }

          const castIdentity=!promptWasRewritten&&profileCacheIdentity(selected)===profile.cacheProfile&&JSON.stringify(approved)===JSON.stringify(frozen)?castArtIdentityFor(config,scene,cue,characterAppearance,provider,profile.cacheProfile,characterDNALibrary,storyDNASet):null;
          if(castIdentity){
            try{
              if(await saveCastArt(spindle,plan.key.chatId,{...castIdentity,imageId:savedImageId},userId,{token:castToken,signal:jobSignal}))void resolveCandidatesNow();
            }catch(error){
              spindle.sendToFrontend({type:'vn_cast_art_notice',chatId:plan.key.chatId,error:error instanceof Error?error.message:String(error)},userId);
            }
          }
          if (!promptWasRewritten && !jobSignal.aborted && canIndexBackdrop(scene, cue)
              && profileCacheIdentity(selected) === profile.cacheProfile && JSON.stringify(approved) === JSON.stringify(frozen)) {
            try {
              const backdropIdentity = sceneImageIdentityFor(config, scene, cue, characterAppearance, provider, { source: "none" }, profile.cacheProfile, characterDNALibrary, storyDNASet);
              await saveBackdropArt(spindle, plan.key.chatId, {
                backdropDigest: "bg2:" + backdropDigestOf(backdropIdentity),
                beatDigest: beatDigestOf(backdropIdentity),
                location: scene.environment.location,
                imageId: savedImageId,
              }, userId);
            } catch {
              // Non-fatal: backdrop indexing is opportunistic.
            }
          }
          if (cache && admission && cacheKey) {
            const stored = cache.store(scope, cacheKey, {
              imageId: savedImageId,
              imageUrl,
              episode,
              identityDigest: cacheDigest,
              provenance: provenanceFor(scheduledJob.jobId, scheduledJob.promptFingerprint)
            }, admission, signal);
            if (stored.stored) {
              cacheLog(`scene-cache p${cue.paragraphIndex} store key=${shortSceneKey(cacheKey)} image=${savedImageId}${stored.replaced ? " (replaced)" : ""} entries=${cache.size} bytes=${cache.bytes}`);
              generationSettled = true;
              settle?.({ kind: "entry", entry: stored.entry });
              // A budgeted image just landed: reuse-only candidates may hit now.
              void resolveCandidatesNow();
            } else {
              cacheLog(`scene-cache p${cue.paragraphIndex} reject reason=${stored.reason} image=${savedImageId} (late or superseded result not cached)`);
              generationSettled = true;
              settle?.({ kind: "released" });
            }
          }
          return { imageId: savedImageId, imageUrl };
        } catch (error) {
          if (settle && !generationSettled) {
            generationSettled = true;
            const aborted = signal.aborted || jobSignal.aborted || (error instanceof Error && error.name === "AbortError");
            settle(aborted ? { kind: "aborted" } : { kind: "failed", error });
          }
          throw error;
        } finally {
          if (settle && !generationSettled) {
            generationSettled = true;
            settle({ kind: "released" });
          }
          // Release ownership in finally, covering validation and persistence failures
          if (isCaptureOwner) {
            captureResolve?.(portraits[characterKey] ?? null);
            capturePromises.delete(characterKey);
          }
        }
        } finally {
          releaseSceneShot();
        }
      }, { independent: Boolean(cacheOptions.independentRequests) });
      return scheduled.promise.then(result=>{if(scheduled.reused&&result.imageId)activity(job,'cache-reuse');return result;});
    });
    await Promise.allSettled(promises);
    await resolvingCandidates;
    // Guarantee finished batches have no unexplained queued jobs
    for (let i = 0; i < jobs.length; i++) {
      if (jobs[i]!.status === "queued") {
        jobs[i] = AssetJobSchema.parse({
          ...jobs[i]!,
          status: "cancelled",
          imageId: null,
          imageUrl: null,
          generatedAt: null,
          readyAt: null,
          error: null,
          finishedAt: new Date().toISOString()
        });
      }
    }
    if (cache) {
      const stats = cache.stats();
      cacheLog(`scene-cache batch summary hits=${stats.hits} shared=${stats.sharedHits} avoided=${stats.generationsAvoided} stores=${stats.stores} misses=${Object.entries(stats.misses).filter(([, count]) => count > 0).map(([reason, count]) => `${reason}:${count}`).join(",") || "0"} rejects=${Object.entries(stats.rejections).filter(([, count]) => count > 0).map(([reason, count]) => `${reason}:${count}`).join(",") || "0"} waits=${stats.waits.count}/${stats.waits.totalMs}ms evictions=${stats.evictions} entries=${stats.entries} bytes=${stats.bytes}`);
    }
    return jobs;
  } finally {
    signal.removeEventListener("abort", abort);
    unsubscribe();
  }
}

/**
 * Decide the solo subject line. A persisted `subjectCategory` wins outright;
 * only `unknown` falls back to explicit gender words in the identity text.
 * Species and anatomy compounds ("cat ears", "fox tail", "wolf fur") are
 * stripped before the creature check, so animal ears never make a "1other".
 */
export function classifySubject(identity: string, subjectCategory: SubjectCategory = "unknown"): [label: string, situation: string] {
  const persisted = subjectPromptFor(subjectCategory);
  if (persisted) return persisted;

  const text = identity.toLowerCase();
  if (/\b1boy\b/.test(text)) return ["boy", "1boy, solo"];
  if (/\b1girl\b/.test(text)) return ["girl", "1girl, solo"];
  if (/\b1other\b/.test(text)) return ["other", "1other, solo"];

  // Strip relational prose and possessives (e.g. "sister's", "mother's")
  let cleaned = text.replace(/\b\w+'s\b/gi, "");
  // Strip known clothing phrases containing gender words like "maid uniform"
  cleaned = cleaned.replace(/\bmaid\s+uniform\b/gi, "uniform");
  cleaned = cleaned.replace(/\bfake\s+(?:mustache|beard)\b/gi, "");

  const isNonbinary = /\b(?:nonbinary|non-binary|agender|genderless)\b/i.test(cleaned);
  const isFemale = /\b(?:girl|woman|female|lady|gal|tomboy|(?:demon|wolf|cat|fox|monster|bunny|cow)\s*(?:girl|woman|female))\b/i.test(cleaned);
  const isMale = /\b(?:boy|man|male|guy|gentleman|father|son|brother|husband|(?:demon|wolf|cat|fox|monster|bunny|cow)\s*(?:boy|man|male)|anthro\s+\w+\s+male|male\s+warrior|male\s+android)\b/i.test(cleaned);

  // Animal words attached to body parts are anatomy, not a creature subject.
  const creatureText = stripAnatomyCompounds(cleaned)
    .replace(/\b(?:kitsune|catgirl|foxgirl|wolfgirl|kemonomimi|nekomimi|neko|anthro|furry|beastkin|monster\s+girl|monster\s+boy)\b/gi, " ");
  const isAnimal = /\b(?:dog|cat|retriever|hound|wolf|horse|quadruped|four\s+legs|animal|creature|beast|monster)\b/i.test(creatureText);

  if (isFemale && !isMale) {
    return ["girl", "1girl, solo"];
  } else if (isMale && !isFemale) {
    return ["boy", "1boy, solo"];
  } else if (isAnimal || isNonbinary || /\b(?:1other|creature|monster|animal|robot|android|cyborg|machine|golem|inanimate)\b/i.test(creatureText)) {
    return ["other", "1other, solo"];
  }

  // Default
  return ["girl", "1girl, solo"];
}
