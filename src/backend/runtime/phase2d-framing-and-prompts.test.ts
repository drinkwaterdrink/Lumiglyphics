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

test("Framing Director audit: sends whole-scene context, flags repeat two-shot avoidance, and breaks consecutive two-shot loops", async () => {
  let capturedPayload: Record<string, any> | null = null;
  const spindle = {
    connections: { list: async () => [{ id: "text", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: {
      raw: async (req: { messages: Array<{ content: string }> }) => {
        capturedPayload = JSON.parse(req.messages[1]!.content.split("\n\n<untrusted_story_paragraphs>")[0]!);
        return {
          content: JSON.stringify({
            cues: [
              { paragraphIndex: 0, templateId: "two-shot", templateReason: "Two people talking" },
              { paragraphIndex: 1, templateId: "two-shot", templateReason: "Still talking" },
              { paragraphIndex: 2, templateId: "two-shot", templateReason: "Still talking" },
            ],
          }),
        };
      },
    },
  } as unknown as SpindleAPI;

  const scene = SceneStateSchema.parse({
    sceneId: "scene-study",
    revision: 1,
    startParagraph: 0,
    environment: { location: "Study", timeOfDay: "evening", weather: "rain", lighting: "warm fireplace glow", description: "Wood-paneled study with a leather sofa.", persistentElements: ["leather sofa"] },
    cast: ["Mira", "Kael"],
    continuity: ContinuityStateSchema.parse({ revision: 1 }),
    cameraLock: { framing: "medium", angle: "eye-level", perspective: "35mm", subjectAnchor: "center", horizon: "mid", safeDialogueRegion: "bottom", aspectRatio: "16:9" },
    character: "Mira",
    stagingState: { anchorFurniture: "leather sofa", proximity: "close", postures: { Mira: "seated on the leather sofa", Kael: "seated beside Mira" } },
    basePrompt: "study, fireplace",
    compositionLock: "warm interior",
  });
  const previousScene = SceneStateSchema.parse({
    ...scene,
    sceneId: "scene-hall",
    environment: { ...scene.environment, location: "Hallway" },
  });

  const result = await directTurnFramingAsync(spindle, {
    config: { ...DEFAULT_CONFIG, imageFramingDirector: true, parserConnectionId: "text" },
    scenes: [scene],
    previousScene,
    recentShots: ["two-shot (medium, eye-level)"],
    paragraphs: [
      { index: 0, text: "Mira and Kael sit side by side on the sofa discussing the letter." },
      { index: 1, text: "Mira gasps, tears welling in her wide-eyed gaze as she whispers the truth." },
      { index: 2, text: "Kael leans in closer and looks straight at you with a quiet smile." },
    ],
    cues: [
      { paragraphIndex: 0, character: "Mira", visibleCharacters: ["Mira", "Kael"], visualDescription: "Both seated on the sofa." },
      { paragraphIndex: 1, character: "Mira", visibleCharacters: ["Mira", "Kael"], visualDescription: "Mira tears up." },
      { paragraphIndex: 2, character: "Kael", visibleCharacters: ["Mira", "Kael"], visualDescription: "Kael leans in." },
    ],
  });

  const payload = capturedPayload as Record<string, any> | null;
  assert.ok(payload?.sceneContext, "Expected sceneContext to be passed to Framing Director");
  assert.equal(payload!.sceneContext.previousLocation, "Hallway");
  assert.equal(payload!.sceneContext.scenes[0].location, "Study");
  assert.equal(payload!.sceneContext.scenes[0].isNewScene, true);
  assert.equal(payload!.sceneContext.scenes[0].staging.postures.Mira, "seated on the leather sofa");
  assert.equal(payload!.avoidImmediateRepeatTemplateId, "two-shot");

  // Prior turn already used two-shot and the LLM spammed two-shot on all 3 cues:
  // Cue 0 diversifies to over-the-shoulder, cue 1 to dramatic-closeup, cue 2 to first-person-pov.
  assert.equal(result.get(0)?.templateId, "over-the-shoulder");
  assert.equal(result.get(1)?.templateId, "dramatic-closeup");
  assert.equal(result.get(2)?.templateId, "first-person-pov");
});

test("Framing Director audit: planner deterministic fallback does not force two-shot on emotional or back-to-back 2-character beats", async () => {
  const plannerJson = {
    scenes: [{
      startParagraph: 0,
      boundary: { claimedNewScene: true, reason: "initial", location: "Parlor", timeOfDay: "night", majorTimeJump: false, environmentReplacement: false, forced: false },
      environment: { location: "Parlor", timeOfDay: "night", weather: null, lighting: "candlelight", description: "A quiet parlor.", persistentElements: ["sofa"] },
      cast: ["Mira", "Kael"],
      character: "Mira",
      basePrompt: "quiet candlelit parlor",
      compositionLock: "parlor",
    }],
    cues: [
      { paragraphIndex: 0, character: "Mira", visibleCharacters: ["Mira", "Kael"], visualDescription: "Mira and Kael sit opposite each other at the tea table." },
      { paragraphIndex: 1, character: "Mira", visibleCharacters: ["Mira", "Kael"], visualDescription: "Mira gasps in shock, tears spilling down her cheeks." },
      { paragraphIndex: 2, character: "Mira", visibleCharacters: ["Mira", "Kael"], visualDescription: "Mira and Kael continue talking softly over tea." },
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
        throw new Error("Simulated framing director timeout");
      },
    },
    log: { warn() {}, info() {} },
  } as unknown as SpindleAPI;

  const content = [
    "Mira and Kael sit opposite each other at the tea table.",
    "Mira gasps in shock, tears spilling down her cheeks as she hears the news.",
    "Mira and Kael continue talking softly across the parlor.",
  ].join("\n\n");

  const result = await planTurn(spindle, {
    chatId: "c1",
    message: {
      id: "m1", chat_id: "c1", index_in_chat: 1, is_user: false, name: "Mira",
      content, send_date: 1, swipe_id: 0, swipes: [], swipe_dates: [],
      extra: {}, parent_message_id: null, branch_id: null, created_at: 1, role: "assistant",
    },
    content,
    previousScene: null,
    previousContinuity: null,
    recentShots: ["two-shot (medium, eye-level)"],
    recentMessages: [],
    config: { ...DEFAULT_CONFIG, dynamicImageTemplates: true, imageFramingDirector: true, maxImagesPerTurn: 3, parserConnectionId: "text" },
    singleCharacter: emptySingleCharacter(),
    characterAppearance: {},
    characterRegistry: {},
  });

  const ids = result.plan.visualCues.map(c => c.imageTemplate?.id);
  assert.equal(ids.length, 3);
  assert.equal(ids[0], "over-the-shoulder", "Should rotate away from recent two-shot to over-the-shoulder");
  assert.equal(ids[1], "dramatic-closeup", "Peak emotion must not be hijacked by visibleCount === 2");
  assert.notEqual(ids[2], ids[1], "Should keep dynamic variety across beats");
});
