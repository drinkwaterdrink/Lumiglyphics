import { expect, it } from "bun:test";
import { normalizeConfig } from "../../config.js";
import { resolveImagePromptProfileV2 } from "../../shared/image-prompt-profile-v2.js";
import { buildV2ImageRequest } from "./v2-request-builder.js";
import { enrichImagePrompt, rewriteImagePrompt } from "./prompt-rewrite.js";
import { generateAmbientMarkup } from "../../frontend/stage/procedural-particles.js";
import { VN_BASE_CSS } from "../../frontend/theme/base-css.js";
import { buildVisualBrief } from "./visual-brief.js";

it("raises FLUX.3 Klein default ceiling to 20,000 characters and ensemble DNA budget to 10,000", () => {
  const profile = resolveImagePromptProfileV2("nanogpt", "blackforestlabs/flux-3/klein/text-to-image", normalizeConfig({}));
  expect(profile.hardMaxCharacters).toBe(20000);

  const longTrait = "tall, silver-haired, violet-eyed, sharp cheekbones, olive coat";
  const brief = buildVisualBrief(
    normalizeConfig({ imageModel: "blackforestlabs/flux-3/klein/text-to-image" }),
    {
      sceneId: "s1",
      revision: 1,
      startParagraph: 0,
      environment: { location: "Hall", timeOfDay: "day", weather: null, lighting: "soft", description: "Hall", persistentElements: [] },
      cast: ["A", "B"],
      continuity: { revision: 1, characters: {}, facts: {} },
      basePrompt: "Hall",
      cameraLock: { framing: "wide", angle: "eye level", perspective: "fixed", lens: "35mm", subjectAnchor: "center", horizon: "upper", safeDialogueRegion: "bottom", aspectRatio: "16:9" },
      compositionLock: "center",
      activeAssetId: null,
      priorSceneId: null,
    },
    {
      jobId: "j1",
      assetJobId: "j1",
      paragraphIndex: 0,
      subjectMode: "ensemble",
      visualDescription: "Two people talk.",
      action: "talking",
      ensembleSubjects: [
        { name: "Alice", appearance: `${longTrait}, `.repeat(25).slice(0, 1400), attire: "wool coat" },
        { name: "Bob", appearance: `${longTrait}, `.repeat(25).slice(0, 1400), attire: "linen shirt" },
      ],
      imageTemplate: {
        id: "ensemble",
        name: "Ensemble",
        category: "ensemble",
        subjectMode: "ensemble",
        framing: "wide",
        cameraPolicy: "dynamic",
        positive: "",
        negative: "",
        enabled: true,
        outputAspectRatio: "16:9",
      },
    } as any
  );
  expect(brief.ensembleCast?.[0]?.appearance.length).toBeGreaterThan(1000);
  expect(brief.ensembleCast?.[1]?.appearance.length).toBeGreaterThan(1000);
});

it("strips negativePrompt on positive-only models even for fixed-camera templates and injects new generation controls", () => {
  const cfg = normalizeConfig({
    imageSafetyChecker: false,
    imagePromptExpansion: false,
    imageSeed: 4242,
    imageLoras: [{ path: "https://example.com/lora.safetensors", scale: 0.75 }],
  });
  expect(cfg.imageSafetyChecker).toBe(false);
  expect(cfg.imagePromptExpansion).toBe(false);
  expect(cfg.imageSeed).toBe(4242);
  expect(cfg.imageLoras).toEqual([{ path: "https://example.com/lora.safetensors", scale: 0.75 }]);

  const profile = resolveImagePromptProfileV2("nanogpt", "blackforestlabs/flux-3/klein/text-to-image", cfg);
  const built = buildV2ImageRequest({
    config: cfg,
    styleId: undefined,
    cue: {
      jobId: "j1",
      assetJobId: "j1",
      paragraphIndex: 0,
      visualDescription: "Benio stands in the doorway.",
      imageTemplate: {
        id: "first-person-pov",
        name: "First-person POV",
        category: "portrait",
        subjectMode: "one",
        framing: "close-up",
        cameraPolicy: "fixed",
        positive: "",
        negative: "bad hands",
        enabled: true,
        outputAspectRatio: "16:9",
      },
    } as any,
    request: {
      prompt: "Benio in the doorway.",
      negativePrompt: "bad hands",
      model: "blackforestlabs/flux-3/klein/text-to-image",
      parameters: { negativePrompt: "bad hands", negative_prompt: "bad hands" },
    },
    profile,
    brief: {
      scene: "Doorway",
      subjects: "Benio: dark hair",
      action: "standing",
      composition: "close-up",
      lighting: "dim",
      subjectMode: "one",
      framing: "close-up",
      referencePolicy: "none",
      sources: [],
      conflicts: [],
    },
    shadow: { prompt: "Benio in the doorway.", negativePrompt: "bad hands" },
    referenceSummary: "None",
  });

  expect(built.request.negativePrompt).toBeUndefined();
  expect(built.request.parameters?.negativePrompt).toBeUndefined();
  expect(built.request.parameters?.negative_prompt).toBeUndefined();
  expect(built.request.parameters?.enable_safety_checker).toBe(false);
  expect(built.request.parameters?.enable_prompt_expansion).toBe(false);
  expect(built.request.parameters?.seed).toBe(4242);
  expect(built.request.parameters?.loras).toEqual([{ path: "https://example.com/lora.safetensors", scale: 0.75 }]);
});

it("enrichImagePrompt fast-fails on timeout without a second 60s retry and caps max_tokens", async () => {
  let calls = 0;
  let capturedMaxTokens = 0;
  const spindle: any = {
    connections: { list: async () => [{ id: "p", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: {
      raw: async (req: any) => {
        calls++;
        capturedMaxTokens = req.parameters?.max_tokens ?? 0;
        throw new Error("Prompt regeneration timed out. The previous preview is still available.");
      },
    },
  };
  await expect(
    enrichImagePrompt(
      spindle,
      { prompt: "A quiet hall.", model: "blackforestlabs/flux-3/klein/text-to-image", parameters: {} },
      undefined,
      normalizeConfig({ plannerConnectionId: "p" }),
      "u1",
      new AbortController().signal,
      "[Scene & Light] add warm candlelight"
    )
  ).rejects.toThrow("timed out");
  expect(calls).toBe(1);
  expect(capturedMaxTokens).toBe(12000);
});

it("aiTokenBudget defaults to 12000, clamps to 1024-65536 and propagates into enrichImagePrompt", async () => {
  expect(normalizeConfig({}).aiTokenBudget).toBe(12000);
  expect(normalizeConfig({ aiTokenBudget: 10 }).aiTokenBudget).toBe(1024);
  expect(normalizeConfig({ aiTokenBudget: 999999 }).aiTokenBudget).toBe(65536);
  let seen = 0;
  const spindle: any = {
    connections: { list: async () => [{ id: "p", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: { raw: async (req: any) => { seen = req.parameters?.max_tokens ?? 0; throw new Error("Prompt regeneration timed out."); } },
  };
  await expect(enrichImagePrompt(spindle, { prompt: "A hall.", model: "blackforestlabs/flux-3/klein/text-to-image", parameters: {} }, undefined,
    normalizeConfig({ plannerConnectionId: "p", aiTokenBudget: 20000 }), "u1", new AbortController().signal)).rejects.toThrow("timed out");
  expect(seen).toBe(20000);
});

it("removes SVG feGaussianBlur from rain tiles and disables dialogue backdrop-filter during rain", () => {
  const rainMarkup = generateAmbientMarkup("heavy_rain");
  expect(rainMarkup).not.toContain("feGaussianBlur");
  expect(VN_BASE_CSS).toContain(".vn-ambient-rain [data-vn-dialogue]");
  expect(VN_BASE_CSS).toContain("backdrop-filter: none;");
});

it("all master system prompts enforce untrusted-data boundaries and required contracts", async () => {
  const prompts = await import("../../shared/master-system-prompts.js");
  for (const key of [
    "MASTER_SCENE_PLANNER_PROMPT",
    "MASTER_LORE_REFERENCE_PROMPT",
    "MASTER_CHARACTER_DNA_PROMPT",
    "MASTER_PROMPT_ENGINEER_PROMPT",
    "MASTER_FRAMING_DIRECTOR_PROMPT",
  ] as const) {
    const p = prompts[key];
    expect(p).toContain("<untrusted_data_policy>");
    expect(p).toContain("<rules>");
  }
  for (const key of [
    "MASTER_SIDECAR_CURATOR_PROMPT",
    "MASTER_SIDECAR_LORE_PROMPT",
    "MASTER_SIDECAR_MIND_PROMPT",
    "MASTER_SIDECAR_PERFORMANCE_PROMPT",
  ] as const) {
    expect(prompts[key].toLowerCase()).toContain("untrusted data");
  }
  expect(prompts.MASTER_CHARACTER_DNA_PROMPT).toContain('"source:0"');
});

it("enrichImagePrompt retries with expanded max_tokens after <think>-only output", async () => {
  const maxTokensSeen: number[] = [];
  const spindle: any = {
    connections: { list: async () => [{ id: "p", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: {
      raw: async (req: any) => {
        maxTokensSeen.push(req.parameters?.max_tokens ?? 0);
        if (maxTokensSeen.length === 1) {
          return { content: "<think>considering composition...</think>" };
        }
        return { content: JSON.stringify({ prompt: "A medium shot photograph in a quiet candlelit hall.", negativePrompt: "blur" }) };
      },
    },
  };
  const result = await enrichImagePrompt(
    spindle,
    { prompt: "A quiet hall.", negativePrompt: "old blur", model: "blackforestlabs/flux-3/klein/text-to-image", parameters: {} },
    undefined,
    normalizeConfig({ plannerConnectionId: "p" }),
    "u1",
    new AbortController().signal,
    "[Scene & Light] candlelight"
  );
  expect(maxTokensSeen.length).toBe(2);
  expect(maxTokensSeen[1]!).toBeGreaterThan(maxTokensSeen[0]!);
  expect(result.negativePrompt).toBe("");
  expect(result.prompt).toContain("candlelit hall");
});

it("rewriteImagePrompt fit strips negativePrompt on positive-only models even when draft had one", async () => {
  const spindle: any = {
    connections: { list: async () => [{ id: "p", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: {
      raw: async () => ({
        content: JSON.stringify({ prompt: "A candid medium shot photograph of a rainy courtyard.", negativePrompt: "watermark, blurry" }),
      }),
    },
  };
  const result = await rewriteImagePrompt(
    spindle,
    { prompt: "A rainy courtyard.", negativePrompt: "legacy blur, bad hands", model: "meta/muse-image-2/text-to-image", parameters: {} },
    undefined,
    normalizeConfig({ plannerConnectionId: "p" }),
    "u1",
    new AbortController().signal,
    "fit"
  );
  expect(result.negativePrompt).toBe("");
  expect(result.prompt).toContain("rainy courtyard");
});
