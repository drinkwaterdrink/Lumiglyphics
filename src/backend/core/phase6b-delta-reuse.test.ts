import { describe, expect, test } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { DEFAULT_CONFIG, type VisualNovelConfig } from "../../config.js";
import { TurnPlanSchema, type AssetJob, type SceneState, type TurnPlan, type VisualCue } from "../../shared/contracts.js";
import { resolveCacheCues, sceneImageIdentityFor } from "../runtime/images.js";
import {
  SceneImageCache,
  sceneEpisodeOf,
  sceneIdentityDigest,
  sceneImageCacheKey,
  sceneImageScope,
  type SceneImageIdentity,
  type SceneImageProvenance,
} from "./scene-image-cache.js";

function identity(
  overrides: Partial<{ [K in keyof SceneImageIdentity]: Partial<SceneImageIdentity[K]> }> = {},
): SceneImageIdentity {
  const base: SceneImageIdentity = {
    promptEngineVersion: 2,
    serializerRevision: "v2-test",
    shotSpecDigest: "shot-a",
    styleDnaDigest: "style-a",
    outputPlanDigest: "output-a",
    referencePlanDigest: "ref-a",
    continuityDigest: "cont-a",
    subject: { characterId: "mira", subjectCategory: "female" },
    appearance: { identity: "silver hair, green eyes, red coat", attire: "red coat" },
    environment: {
      location: "Library",
      timeWeather: "night",
      lighting: "lamplight",
      description: "Quiet oak library",
      persistentElements: ["oak shelves"],
    },
    pose: { id: "smile", suffix: "gentle smile" },
    action: "holding book",
    framing: { framing: "upper body", angle: "eye level", perspective: "straight-on" },
    request: {
      prompt: "masterpiece, 1girl, silver hair, holding book",
      negativePrompt: "low quality",
      provider: "comfyui",
      connectionId: "conn-1",
      model: "anima",
      parameters: { steps: 20 },
      promptSyntax: "comfyui",
      referenceAnchoring: false,
    },
  };
  const merged = { ...base } as Record<string, unknown>;
  for (const [key, value] of Object.entries(overrides)) {
    const current = (base as unknown as Record<string, unknown>)[key];
    merged[key] =
      current !== null && typeof current === "object" && !Array.isArray(current) && value !== null && typeof value === "object"
        ? { ...(current as Record<string, unknown>), ...(value as Record<string, unknown>) }
        : value;
  }
  return merged as SceneImageIdentity;
}

const provenance: SceneImageProvenance = {
  provider: "comfyui",
  connectionId: "conn-1",
  model: "anima",
  promptFingerprint: "fp",
  assistantMessageId: "m1",
  swipeId: 0,
  jobId: "job-1",
};

describe("Phase 6B configurable delta reuse", () => {
  test("exact policy preserves legacy key/digest and misses on pose/action/framing/prompt", () => {
    const base = identity();
    expect(sceneImageCacheKey(base, "exact")).toBe(sceneImageCacheKey(base));
    expect(sceneIdentityDigest(base, "exact")).toBe(sceneIdentityDigest(base));

    const poseChanged = identity({ pose: { id: "wave", suffix: "waving" } });
    expect(sceneImageCacheKey(poseChanged, "exact")).not.toBe(sceneImageCacheKey(base, "exact"));
  });

  test("smart-delta reuses across pose/action/framing/shotSpec/prompt jitter but misses on character, attire, lighting, relight/reframe, or model", () => {
    const base = identity();
    const baseKey = sceneImageCacheKey(base, "smart-delta");

    const jittered = identity({
      pose: { id: "laugh", suffix: "laughing warmly" },
      action: "turning a page",
      framing: { framing: "close-up", angle: "low angle", perspective: "dynamic" },
      shotSpecDigest: "shot-b",
      request: { prompt: "masterpiece, 1girl, laughing, turning page", negativePrompt: "blurry" },
    });
    expect(sceneImageCacheKey(jittered, "smart-delta")).toBe(baseKey);
    expect(sceneIdentityDigest(jittered, "smart-delta")).toBe(sceneIdentityDigest(base, "smart-delta"));

    expect(sceneImageCacheKey(identity({ subject: { characterId: "alex" } }), "smart-delta")).not.toBe(baseKey);
    expect(sceneImageCacheKey(identity({ appearance: { attire: "winter cloak" } }), "smart-delta")).not.toBe(baseKey);
    expect(sceneImageCacheKey(identity({ environment: { lighting: "torchlight" } }), "smart-delta")).not.toBe(baseKey);
    expect(sceneImageCacheKey({ ...base, relightRevision: 1 }, "smart-delta")).not.toBe(baseKey);
    expect(sceneImageCacheKey({ ...base, reframeRevision: 1 }, "smart-delta")).not.toBe(baseKey);
    expect(sceneImageCacheKey(identity({ request: { model: "flux" } }), "smart-delta")).not.toBe(baseKey);
    expect(sceneImageCacheKey({ ...base, styleDnaDigest: "style-b" }, "smart-delta")).not.toBe(baseKey);
  });

  test("scene-only protects people and references even on legacy cues", () => {
    const key = sceneImageCacheKey(identity(), "scene-only");
    for (const changed of [
      identity({ subject: { characterId: "alex" } }),
      identity({ appearance: { attire: "blue suit" } }),
      identity({ referencePlanDigest: "different-reference" }),
    ]) {
      expect(sceneImageCacheKey(changed, "scene-only")).not.toBe(key);
    }
    const portrait = { id: "portrait", category: "portrait", subjectMode: "one" } as const;
    expect(sceneImageCacheKey(identity({ imageTemplate: portrait }), "scene-only"))
      .not.toBe(sceneImageCacheKey(identity({ subject: { characterId: "alex" }, imageTemplate: portrait }), "scene-only"));
  });

  test("scene-only reuses empty backgrounds across prompt/framing jitter while protecting character & ensemble identities", () => {
    const emptyBg = identity({
      subject: { characterId: "none", subjectCategory: "none" },
      appearance: { identity: "", attire: "" },
      imageTemplate: { id: "tpl-bg", category: "environment", subjectMode: "none", name: "Backdrop" } as any,
    });
    const bgKey = sceneImageCacheKey(emptyBg, "scene-only");

    const bgJittered = identity({
      subject: { characterId: "none", subjectCategory: "none" },
      appearance: { identity: "", attire: "" },
      imageTemplate: { id: "tpl-bg", category: "environment", subjectMode: "none", name: "Backdrop" } as any,
      pose: { id: "none", suffix: "" },
      action: "wind blowing curtains",
      request: { prompt: "quiet library at night, wind blowing curtains" },
    });
    expect(sceneImageCacheKey(bgJittered, "scene-only")).toBe(bgKey);

    expect(
      sceneImageCacheKey(
        identity({
          subject: { characterId: "none", subjectCategory: "none" },
          imageTemplate: { id: "tpl-bg", category: "environment", subjectMode: "none", name: "Backdrop" } as any,
          environment: { location: "Courtyard" },
        }),
        "scene-only",
      ),
    ).not.toBe(bgKey);
    expect(
      sceneImageCacheKey(
        identity({
          subject: { characterId: "none", subjectCategory: "none" },
          imageTemplate: { id: "tpl-bg", category: "environment", subjectMode: "none", name: "Backdrop" } as any,
          environment: { timeWeather: "rainy" },
        }),
        "scene-only",
      ),
    ).not.toBe(bgKey);
    expect(
      sceneImageCacheKey(
        identity({
          subject: { characterId: "none", subjectCategory: "none" },
          imageTemplate: { id: "tpl-bg", category: "environment", subjectMode: "none", name: "Backdrop" } as any,
          request: { model: "flux" },
        }),
        "scene-only",
      ),
    ).not.toBe(bgKey);

    // Character safety: Mira and Alex taking turns in the same room must NEVER share a portrait/character image.
    const miraKey = sceneImageCacheKey(
      identity({
        imageTemplate: { id: "tpl-portrait", category: "portrait", subjectMode: "one", name: "Portrait" } as any,
        subject: { characterId: "mira-1", subjectCategory: "female" },
        appearance: { identity: "silver hair, green eyes", attire: "red coat" },
        request: { reference: { source: "captured", imageId: "ref-mira-1" } },
      }),
      "scene-only",
    );
    const alexKey = sceneImageCacheKey(
      identity({
        imageTemplate: { id: "tpl-portrait", category: "portrait", subjectMode: "one", name: "Portrait" } as any,
        subject: { characterId: "alex-1", subjectCategory: "male" },
        appearance: { identity: "short black hair, brown eyes", attire: "grey hoodie" },
        request: { reference: { source: "captured", imageId: "ref-alex-1" } },
      }),
      "scene-only",
    );
    expect(alexKey).not.toBe(miraKey);

    // Identical appearance/name with a different durable characterId or changed outfit/reference must miss.
    expect(
      sceneImageCacheKey(
        identity({
          imageTemplate: { id: "tpl-portrait", category: "portrait", subjectMode: "one", name: "Portrait" } as any,
          subject: { characterId: "mira-2", subjectCategory: "female" },
          appearance: { identity: "silver hair, green eyes", attire: "red coat" },
          request: { reference: { source: "captured", imageId: "ref-mira-1" } },
        }),
        "scene-only",
      ),
    ).not.toBe(miraKey);
    expect(
      sceneImageCacheKey(
        identity({
          imageTemplate: { id: "tpl-portrait", category: "portrait", subjectMode: "one", name: "Portrait" } as any,
          subject: { characterId: "mira-1", subjectCategory: "female" },
          appearance: { identity: "silver hair, green eyes", attire: "winter cloak" },
          request: { reference: { source: "captured", imageId: "ref-mira-1" } },
        }),
        "scene-only",
      ),
    ).not.toBe(miraKey);
    expect(
      sceneImageCacheKey(
        identity({
          imageTemplate: { id: "tpl-portrait", category: "portrait", subjectMode: "one", name: "Portrait" } as any,
          subject: { characterId: "mira-1", subjectCategory: "female" },
          appearance: { identity: "silver hair, green eyes", attire: "red coat" },
          request: { reference: { source: "captured", imageId: "ref-mira-2" } },
        }),
        "scene-only",
      ),
    ).not.toBe(miraKey);

    // Ensembles always remain exact under both smart-delta and scene-only.
    const ensemblePoseA = identity({
      imageTemplate: { id: "tpl-ens", category: "action", subjectMode: "ensemble", name: "Ensemble" } as any,
      pose: { id: "smile", suffix: "smiling" },
    });
    const ensemblePoseB = identity({
      imageTemplate: { id: "tpl-ens", category: "action", subjectMode: "ensemble", name: "Ensemble" } as any,
      pose: { id: "wave", suffix: "waving" },
    });
    expect(sceneIdentityDigest(ensemblePoseA, "smart-delta")).toBe(sceneIdentityDigest(ensemblePoseA, "exact"));
    expect(sceneImageCacheKey(ensemblePoseB, "smart-delta")).not.toBe(sceneImageCacheKey(ensemblePoseA, "smart-delta"));
    expect(sceneImageCacheKey(ensemblePoseB, "scene-only")).not.toBe(sceneImageCacheKey(ensemblePoseA, "scene-only"));
  });

  test("invalidateScope releases unsettled in-flight waiters for that scope only", async () => {
    const cache = new SceneImageCache();
    const scopeA = sceneImageScope("u1", "chat-a");
    const scopeB = sceneImageScope("u1", "chat-b");
    const key = sceneImageCacheKey(identity(), "smart-delta");

    const ownerA = cache.claim(scopeA, key);
    expect(ownerA.role).toBe("owner");
    const waiterA = cache.claim(scopeA, key);
    expect(waiterA.role).toBe("waiter");

    const ownerB = cache.claim(scopeB, key);
    expect(ownerB.role).toBe("owner");

    cache.invalidateScope(scopeA, "chat_switch");
    expect(cache.inFlightFor(scopeA, key)).toBe(false);
    expect(cache.inFlightFor(scopeB, key)).toBe(true);

    if (waiterA.role === "waiter") {
      expect(await waiterA.promise).toEqual({ kind: "released" });
    }
    if (ownerB.role === "owner") {
      ownerB.settle({
        kind: "entry",
        entry: {
          key,
          scope: scopeB,
          episode: "initial:0",
          imageId: "img-b",
          imageUrl: "/api/v1/images/img-b",
          identityDigest: sceneIdentityDigest(identity(), "smart-delta"),
          provenance,
          bytes: 64,
          createdAt: 1,
          lastUsedAt: 1,
          hits: 0,
        },
      });
    }
  });

  test("runtime resolveCacheCues reuses cached image under smart-delta when only pose/action changes", async () => {
    const cache = new SceneImageCache();
    const scope = sceneImageScope(undefined, "chat-1");
    const config: VisualNovelConfig = {
      ...DEFAULT_CONFIG,
      imageReusePolicy: "smart-delta",
      imagePromptEngineVersion: 1,
    };

    const scene: SceneState = {
      sceneId: "scene-1",
      revision: 1,
      startParagraph: 0,
      environment: {
        location: "Library",
        timeOfDay: "night",
        weather: null,
        lighting: "lamplight",
        description: "Quiet oak library",
        persistentElements: ["oak shelves"],
      },
      cast: ["Mira"],
      continuity: { revision: 0, characters: {}, facts: {} },
      basePrompt: "quiet library at night with Mira",
      identityPrompt: "silver hair, green eyes, red coat",
      cameraLock: {
        framing: "medium wide",
        angle: "eye level",
        perspective: "fixed",
        lens: "50mm",
        subjectAnchor: "center",
        horizon: "upper third",
        safeDialogueRegion: "lower third",
        aspectRatio: "16:9",
      },
      compositionLock: "Mira centered",
      activeAssetId: null,
      priorSceneId: null,
      character: "Mira",
      characterId: "mira",
      subjectCategory: "female",
      attire: "red coat",
    };

    const cueA: VisualCue = {
      cueId: "cue-a",
      sceneId: "scene-1",
      sceneRevision: 1,
      kind: "flattened_scene",
      paragraphIndex: 0,
      assetJobId: "job-a",
      character: "Mira",
      characterId: "mira",
      subjectCategory: "female",
      resolvedIdentity: "silver hair, green eyes, red coat",
      resolvedAttire: "red coat",
      poseExpressionId: "smile",
      action: "holding book",
      expression: null,
      attire: "red coat",
      promptDelta: "",
    };

    const cueB: VisualCue = {
      ...cueA,
      cueId: "cue-b",
      paragraphIndex: 1,
      assetJobId: "job-b",
      poseExpressionId: "surprise",
      action: "looking away",
      promptDelta: "surprised glance",
    };

    const idA = sceneImageIdentityFor(config, scene, cueA, undefined, "comfyui");
    const keyA = sceneImageCacheKey(idA, "smart-delta");
    const digestA = sceneIdentityDigest(idA, "smart-delta");
    const episode = sceneEpisodeOf(scene, cache.generation(scope));
    cache.store(
      scope,
      keyA,
      { imageId: "img-cached-1", episode, provenance, identityDigest: digestA },
      cache.admission(scope),
    );

    const plan: TurnPlan = TurnPlanSchema.parse({
      schemaVersion: 1,
      key: { chatId: "chat-1", assistantMessageId: "m2", swipeId: 0, sourceFingerprint: "fingerprint-m2", revision: 1 },
      createdAt: new Date().toISOString(),
      paragraphs: [
        { index: 0, sourceIndex: 0, text: "Paragraph one." },
        { index: 1, sourceIndex: 1, text: "Paragraph two." },
      ],
      scenes: [scene],
      visualCues: [],
      cacheCues: [cueB],
      choices: [],
      initialContinuity: { revision: 0, characters: {}, facts: {} },
      continuityDeltas: [],
      terminalContinuity: { revision: 0, characters: {}, facts: {} },
      planningStatus: "planned",
    });

    const spindle = {
      images: {
        async get() {
          return { id: "img-cached-1" };
        },
      },
    } as unknown as SpindleAPI;

    const resolved = await resolveCacheCues(spindle, plan, config, undefined, [], cache, undefined, {
      provider: "comfyui",
      verifyImage: async () => true,
    });
    expect(resolved).toHaveLength(1);
    expect(resolved[0]?.status).toBe("generated");
    expect(resolved[0]?.imageId).toBe("img-cached-1");

    const disabledResolved = await resolveCacheCues(
      spindle,
      plan,
      { ...config, imageReusePolicy: "off" },
      undefined,
      [],
      cache,
      undefined,
      {
        provider: "comfyui",
        verifyImage: async () => true,
      },
    );
    expect(disabledResolved).toEqual([]);
  });
});
