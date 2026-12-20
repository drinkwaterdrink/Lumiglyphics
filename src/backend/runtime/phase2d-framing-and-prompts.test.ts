import assert from "node:assert/strict";
import test from "node:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { DEFAULT_CONFIG } from "../../config.js";
import { POSE_EXPRESSION_CATALOGUE } from "../../shared/character.js";
import { createEmptyCharacterDNA, formatCharacterDNAForImagePrompt } from "../../shared/character-dna.js";
import { ContinuityStateSchema, SceneStateSchema } from "../../shared/contracts.js";
import { resolveImagePromptProfileV2 } from "../../shared/image-prompt-profile-v2.js";
import { directTurnFramingAsync } from "./framing-director.js";
import { polishDirectorBriefWithAi } from "./narrative-director.js";
import { planTurn } from "./planner.js";
import { emptySingleCharacter } from "../core/visual-state.js";
import { resolveImageOutputPlan } from "./image-output-plan.js";
import { parseSubjectsFromBrief } from "./prompt-serializers/helpers.js";
import { saveBackdropArt, loadSceneArtIndex } from "./scene-art-index.js";
import { resolveShotSpec } from "./shot-director.js";
import { buildVisualBrief } from "./visual-brief.js";

test("Phase 2D IMG-10/CIN-03: directTurnFramingAsync respects toggle, validates enabledTemplates, and returns shotHints", async () => {
  let called = 0;
  let capturedUserPayload: Record<string, unknown> | null = null;
  const spindle = {
    connections: { list: async () => [{ id: "text", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: {
      raw: async (req: { messages: Array<{ content: string }> }) => {
        called += 1;
        capturedUserPayload = JSON.parse(req.messages[1]!.content.split("\n\n<untrusted_story_paragraphs>")[0]!);
        return {
          content: JSON.stringify({
            cues: [
              {
                paragraphIndex: 0,
                templateId: "ensemble",
                templateReason: "Two characters interacting face-to-face across the table",
                shotHint: {
                  intent: "two-shot",
                  focalSubject: "Mira",
                  preferredShotSize: "medium-close-up",
                  preferredAngle: "over-the-shoulder",
                  preferredCompositionMode: "layered-depth",
                  spatialRelationships: ["Mira in foreground left facing Kael across the table"],
                  sceneStagingNote: "Over-the-shoulder tension",
                },
              },
              {
                paragraphIndex: 1,
                templateId: "nonexistent-disabled-template",
                shotHint: {
                  preferredAngle: "low-angle",
                },
              },
            ],
          }),
        };
      },
    },
  } as unknown as SpindleAPI;

  const cues = [
    {
      cueId: "cue-1",
      paragraphIndex: 0,
      sceneId: "s1",
      sceneRevision: 1,
      kind: "flattened_scene" as const,
      visualDescription: "Mira faces Kael across the table.",
      promptDelta: "",
      assetJobId: "a1",
    } as any,
    {
      cueId: "cue-2",
      paragraphIndex: 1,
      sceneId: "s1",
      sceneRevision: 1,
      kind: "flattened_scene" as const,
      visualDescription: "Kael stands up sharply.",
      promptDelta: "",
      assetJobId: "a2",
    } as any,
  ];

  const offResult = await directTurnFramingAsync(spindle, {
    config: { ...DEFAULT_CONFIG, imageFramingDirector: false },
    paragraphs: [{ index: 0, text: "Mira faces Kael across the table." }, { index: 1, text: "Kael stands up sharply." }],
    cues,
  });
  assert.equal(offResult.size, 0);
  assert.equal(called, 0);

  const onResult = await directTurnFramingAsync(spindle, {
    config: { ...DEFAULT_CONFIG, imageFramingDirector: true, parserConnectionId: "text" },
    paragraphs: [{ index: 0, text: "Mira faces Kael across the table." }, { index: 1, text: "Kael stands up sharply." }],
    cues,
  });
  assert.equal(called, 1);
  assert.ok(Array.isArray((capturedUserPayload as any)?.enabledTemplates));
  assert.equal(onResult.get(0)?.templateId, "ensemble");
  assert.equal(onResult.get(0)?.templateReason, "Two characters interacting face-to-face across the table");
  assert.equal(onResult.get(0)?.shotHint?.preferredAngle, "over-the-shoulder");
  assert.equal(onResult.get(0)?.shotHint?.preferredShotSize, "medium-close-up");
  assert.equal(onResult.get(1)?.templateId, undefined);
  assert.equal(onResult.get(1)?.shotHint?.preferredAngle, "low-angle");
});

test("Phase 2D: planTurn runs AI Framing Director before cue materialization so chosen template applies", async () => {
  const plannerJson = {
    scenes: [{
      startParagraph: 0,
      boundary: { claimedNewScene: true, reason: "initial", location: "Study", timeOfDay: "evening", majorTimeJump: false, environmentReplacement: false, forced: false },
      environment: { location: "Study", timeOfDay: "evening", weather: null, lighting: "lamplight", description: "A candlelit study.", persistentElements: ["oak desk"] },
      cast: ["Mira", "Kael"],
      character: "Mira",
      basePrompt: "candlelit study, oak desk",
      compositionLock: "Mira at desk",
    }],
    cues: [
      { paragraphIndex: 0, character: "Mira", visibleCharacters: ["Mira", "Kael"], visualDescription: "Mira and Kael lean over the map.", expression: "serious" },
    ],
    choices: [],
    characters: [
      { name: "Mira", description: "silver hair, violet eyes" },
      { name: "Kael", description: "dark hair, amber eyes" },
    ],
  };
  let callIndex = 0;
  const spindle = {
    connections: { list: async () => [{ id: "text", provider: "openai", model: "gpt-5", is_default: true }] },
    chats: { get: async () => ({ id: "c1", character_id: "char1" }) },
    characters: { get: async () => ({ id: "char1", name: "Mira", description: "silver hair, violet eyes", tags: [] }) },
    personas: { getActive: async () => null },
    world_books: { getActivated: async () => [] },
    chat: { getMessages: async () => [] },
    generate: {
      raw: async () => {
        callIndex += 1;
        if (callIndex === 1) return { content: JSON.stringify(plannerJson) };
        return {
          content: JSON.stringify({
            cues: [{
              paragraphIndex: 0,
              templateId: "ensemble",
              templateReason: "Both Mira and Kael examine the map together",
              shotHint: { preferredShotSize: "medium-wide", preferredAngle: "three-quarter" },
            }],
          }),
        };
      },
    },
    log: { warn() {}, info() {} },
  } as unknown as SpindleAPI;

  const result = await planTurn(spindle, {
    chatId: "c1",
    message: {
      id: "m1", chat_id: "c1", index_in_chat: 1, is_user: false, name: "Mira",
      content: "Mira and Kael lean over the map.", send_date: 1, swipe_id: 0, swipes: [], swipe_dates: [],
      extra: {}, parent_message_id: null, branch_id: null, created_at: 1, role: "assistant",
    },
    content: "Mira and Kael lean over the map.",
    previousScene: null,
    previousContinuity: ContinuityStateSchema.parse({ revision: 1, characters: {}, facts: {} }),
    recentMessages: [],
    config: { ...DEFAULT_CONFIG, imageFramingDirector: true, parserConnectionId: "text" },
    singleCharacter: emptySingleCharacter(),
    characterAppearance: {},
  });

  assert.equal(callIndex, 2);
  assert.equal(result.plan.visualCues[0]?.imageTemplate?.id, "ensemble");
  assert.equal(result.plan.visualCues[0]?.imageTemplateReason, "Both Mira and Kael examine the map together");
  assert.equal(result.plan.visualCues[0]?.shotHint?.preferredAngle, "three-quarter");
  assert.ok((result.plan.visualCues[0]?.ensembleSubjects?.length ?? 0) >= 2);
});

test("Phase 3: specialist framing skips when disabled/native/dataSaver and isolates operation-specific prompt overrides", async () => {
  const capturedSystems: string[] = [];
  const spindle = {
    connections: {
      list: async () => [{ id: "text", provider: "openai", model: "gpt-4o-mini" }],
      get: async () => ({ id: "text", provider: "openai", model: "gpt-4o-mini" }),
    },
    generate: {
      raw: async (req: { messages?: Array<{ role: string; content: string }> }) => {
        const sys = req.messages?.find((m) => m.role === "system")?.content ?? "";
        capturedSystems.push(sys);
        return { content: JSON.stringify({ cues: [{ paragraphIndex: 0, templateId: "portrait" }] }) };
      },
    },
    log: { warn() {}, info() {} },
  } as unknown as SpindleAPI;

  const baseParams = {
    paragraphs: [{ index: 0, text: "Mira opens the door." }],
    cues: [{ paragraphIndex: 0, templateId: "portrait", visualDescription: "Mira at the door" }],
  };

  for (const override of [
    { generateImages: false },
    { useNativeCardImages: true },
    { dataSaverMode: true },
    { imageFramingDirector: false },
    { readerPreferences: { ...DEFAULT_CONFIG.readerPreferences, directorAi: false } },
  ]) {
    await directTurnFramingAsync(spindle, {
      ...baseParams,
      config: { ...DEFAULT_CONFIG, parserConnectionId: "text", imageFramingDirector: true, ...override },
    });
  }
  assert.equal(capturedSystems.length, 0);

  const cfg = {
    ...DEFAULT_CONFIG,
    parserConnectionId: "text",
    imageFramingDirector: true,
    customPlannerInstructions: "SENTINEL_PLANNER_ONLY",
    narrativeDirectorPromptOverride: "SENTINEL_NARRATIVE_ONLY",
    framingDirectorPromptOverride: "SENTINEL_FRAMING_ONLY",
  };
  await directTurnFramingAsync(spindle, { ...baseParams, config: cfg });
  assert.equal(capturedSystems.length, 1);
  assert.ok(capturedSystems[0]!.includes("SENTINEL_FRAMING_ONLY"));
  assert.ok(!capturedSystems[0]!.includes("SENTINEL_PLANNER_ONLY"));
  assert.ok(!capturedSystems[0]!.includes("SENTINEL_NARRATIVE_ONLY"));

  await polishDirectorBriefWithAi(spindle, {
    config: cfg,
    deterministicBrief: "Scene: Study",
    recentMessages: [],
  });
  assert.equal(capturedSystems.length, 2);
  assert.ok(capturedSystems[1]!.includes("SENTINEL_NARRATIVE_ONLY"));
  assert.ok(!capturedSystems[1]!.includes("SENTINEL_PLANNER_ONLY"));
  assert.ok(!capturedSystems[1]!.includes("SENTINEL_FRAMING_ONLY"));
});

test("Phase 2D IMG-10: cue.shotHint overrides styleDNA.cameraHints and findSubjectClue splits compound clauses", () => {
  const outputPlan = resolveImageOutputPlan({ modelId: "blackforestlabs/flux-3/klein/text-to-image", requestedRatio: "1:1" });
  const shot = resolveShotSpec({
    brief: {
      scene: "Study room",
      subjects: "Mira: silver hair; wearing coat\nKael: dark hair; wearing tunic",
      action: "Mira reads at the desk while Kael watches from the doorway.",
      composition: "medium shot",
      lighting: "lamplight",
      subjectMode: "ensemble",
      framing: "upper body",
      referencePolicy: "none",
      sources: [],
      conflicts: [],
    },
    outputPlan,
    styleDNA: { cameraHints: ["phone-wide", "eye-level", "deep focus"] },
    cue: {
      cueId: "c1",
      paragraphIndex: 0,
      sceneId: "s1",
      sceneRevision: 1,
      kind: "flattened_scene",
      promptDelta: "",
      assetJobId: "a1",
      ensembleSubjects: [
        { name: "Mira", appearance: "silver hair" },
        { name: "Kael", appearance: "dark hair" },
      ],
      shotHint: { preferredAngle: "low-angle", preferredShotSize: "close-up" },
    } as any,
  });

  assert.equal(shot.camera.angle, "low-angle");
  assert.equal(shot.camera.shotSize, "close-up");
  assert.equal(shot.camera.lens, "wide");
  assert.equal(shot.camera.depthOfField, "deep");
  const kaelPlacement = shot.composition.subjectPlacements.find((p) => p.subject === "Kael");
  assert.equal(kaelPlacement?.depth, "background");
});

test("Phase 2D IMG-06/IMG-11: route aliases resolve accurately and exhausted pose fixes shded typo", () => {
  assert.equal(resolveImagePromptProfileV2("openai", "gpt-image-1").dialect, "gpt-image-2.5");
  assert.equal(resolveImagePromptProfileV2("google", "nano-banana-pro").dialect, "nano-banana-2.1");
  assert.equal(resolveImagePromptProfileV2("google", "imagen-4").negativePolicy, "positive-only");
  assert.equal(resolveImagePromptProfileV2("google", "gemini-2.5-flash-image").features.references, true);
  assert.equal(resolveImagePromptProfileV2("midjourney", "midjourney-v7").negativePolicy, "positive-only");
  assert.equal(resolveImagePromptProfileV2("novelai", "nai-diffusion-4-full").features.references, true);

  const exhausted = POSE_EXPRESSION_CATALOGUE.find((p) => p.id === "exhausted");
  assert.ok(exhausted?.suffix.includes("shaded face"));
  assert.ok(!exhausted?.suffix.includes("shded face"));
});

test("Phase 2D IMG-08/IMG-09: transientConditions, extended garment detection, solo non-present guard, and indoor weather suppression", () => {
  const dna = createEmptyCharacterDNA("mira", "Mira");
  dna.hair.color = "silver";
  dna.transientConditions = ["rain-soaked hair", "mud-splattered hem"];
  const formatted = formatCharacterDNAForImagePrompt(dna);
  assert.ok(formatted.includes("rain-soaked hair"));
  assert.ok(formatted.includes("mud-splattered hem"));

  const armorSubjects = parseSubjectsFromBrief({
    scene: "Castle courtyard",
    subjects: "Arthur, scarred jaw, wearing battered steel plate armor and crimson cloak",
    action: "Arthur draws his sword.",
    composition: "medium",
    lighting: "overcast",
    subjectMode: "one",
    framing: "upper body",
    referencePolicy: "none",
    sources: [],
    conflicts: [],
  });
  assert.equal(armorSubjects[0]?.attire, undefined);

  const scene = SceneStateSchema.parse({
    sceneId: "bunker-1",
    revision: 1,
    startParagraph: 0,
    environment: {
      location: "Underground Bunker",
      timeOfDay: "night",
      weather: "heavy rain",
      lighting: "dim overhead bulb",
      description: "A concrete windowless shelter with steel lockers.",
      persistentElements: ["steel lockers"],
    },
    cast: ["Elena", "Marcus"],
    character: "Elena",
    continuity: ContinuityStateSchema.parse({ revision: 1, characters: {}, facts: {} }),
    basePrompt: "underground bunker, steel lockers",
    cameraLock: { framing: "medium", angle: "eye level", perspective: "straight-on", lens: null, subjectAnchor: "center", horizon: "middle", safeDialogueRegion: "lower quarter", aspectRatio: "16:9" },
    compositionLock: "Elena centered",
    identityPrompt: "brown hair, hazel eyes",
    activeAssetId: null,
    priorSceneId: null,
  });

  const brief = buildVisualBrief(
    DEFAULT_CONFIG,
    scene,
    {
      cueId: "cue-solo",
      paragraphIndex: 0,
      sceneId: "bunker-1",
      sceneRevision: 1,
      kind: "flattened_scene",
      character: "Elena",
      visualDescription: "Elena reads a crumpled letter from Marcus beside the lockers.",
      promptDelta: "",
      assetJobId: "a-solo",
    } as any,
    { Elena: "brown hair, hazel eyes", Marcus: "tall, blonde hair, green eyes" },
  );

  assert.ok(!brief.action.includes("blonde hair"));
  assert.ok(!brief.scene.toLowerCase().includes("heavy rain"));
});

test("Phase 2D IMG-13: saveBackdropArt protects approvedMode entries from eviction", async () => {
  const store = new Map<string, unknown>();
  const api = {
    userStorage: {
      getJson: async (p: string, opts: { fallback: unknown }) => store.get(p) ?? opts.fallback,
      setJson: async (p: string, val: unknown) => { store.set(p, val); },
    },
  } as unknown as SpindleAPI;

  store.set("chats/c1/scene-art-index.json", {
    version: 1,
    entries: [
      {
        backdropDigest: "approved-digest",
        locationKey: "library",
        location: "Library",
        imageId: "img-approved",
        approvedMode: "reference",
        createdAt: "2020-01-01T00:00:00.000Z",
        lastUsedAt: "2020-01-01T00:00:00.000Z",
      },
      ...Array.from({ length: 63 }, (_, i) => ({
        backdropDigest: `d-${i}`,
        locationKey: `loc-${i}`,
        location: `Loc ${i}`,
        imageId: `img-${i}`,
        createdAt: `2026-01-01T00:00:${String(i % 60).padStart(2, "0")}.000Z`,
        lastUsedAt: `2026-01-01T00:01:${String(i % 60).padStart(2, "0")}.000Z`,
      })),
    ],
  });

  await saveBackdropArt(api, "c1", { backdropDigest: "new-digest", location: "Library", imageId: "img-new" });
  const index = await loadSceneArtIndex(api, "c1");
  assert.ok(index.entries.some((e) => e.imageId === "img-approved" && e.approvedMode === "reference"));
});
