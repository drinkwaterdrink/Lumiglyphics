import assert from "node:assert/strict";
import test from "node:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { DEFAULT_CONFIG } from "../../config.js";
import { POSE_EXPRESSION_CATALOGUE } from "../../shared/character.js";
import { createEmptyCharacterDNA, formatCharacterDNAForImagePrompt } from "../../shared/character-dna.js";
import { ContinuityStateSchema, SceneStateSchema } from "../../shared/contracts.js";
import { resolveImagePromptProfileV2 } from "../../shared/image-prompt-profile-v2.js";
import { directTurnFramingAsync } from "./framing-director.js";
import { resolveImageOutputPlan } from "./image-output-plan.js";
import { parseSubjectsFromBrief } from "./prompt-serializers/helpers.js";
import { saveBackdropArt, loadSceneArtIndex } from "./scene-art-index.js";
import { resolveShotSpec } from "./shot-director.js";
import { buildVisualBrief } from "./visual-brief.js";

test("Phase 2D IMG-10/CIN-03: directTurnFramingAsync respects toggle and returns validated shotHints", async () => {
  let called = 0;
  const spindle = {
    connections: { list: async () => [{ id: "text", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: {
      raw: async () => {
        called += 1;
        return {
          content: JSON.stringify({
            cues: [
              {
                paragraphIndex: 0,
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
            ],
          }),
        };
      },
    },
  } as unknown as SpindleAPI;

  const cue = {
    cueId: "cue-1",
    paragraphIndex: 0,
    sceneId: "s1",
    sceneRevision: 1,
    kind: "flattened_scene" as const,
    visualDescription: "Mira faces Kael across the table.",
    promptDelta: "",
    assetJobId: "a1",
  } as any;

  const offResult = await directTurnFramingAsync(spindle, {
    config: { ...DEFAULT_CONFIG, imageFramingDirector: false },
    paragraphs: [{ index: 0, text: "Mira faces Kael across the table." }],
    cues: [cue],
  });
  assert.equal(offResult.size, 0);
  assert.equal(called, 0);

  const onResult = await directTurnFramingAsync(spindle, {
    config: { ...DEFAULT_CONFIG, imageFramingDirector: true, parserConnectionId: "text" },
    paragraphs: [{ index: 0, text: "Mira faces Kael across the table." }],
    cues: [cue],
  });
  assert.equal(called, 1);
  assert.equal(onResult.get(0)?.preferredAngle, "over-the-shoulder");
  assert.equal(onResult.get(0)?.preferredShotSize, "medium-close-up");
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
