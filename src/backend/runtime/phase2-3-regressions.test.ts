import { describe, expect, it } from "bun:test";
import { normalizeConfig } from "../../config.js";
import { scheduleSplitHorizonLore } from "./controller.js";
import { compileModelPrompt } from "./model-prompt-compiler.js";
import { serializeAnima } from "./prompt-serializers/anima.js";
import { assertEffectivePromptBudget, rewriteImagePrompt } from "./prompt-rewrite.js";
import { resolveImagePromptProfileV2 } from "../../shared/image-prompt-profile-v2.js";
import { resolveImageOutputPlan } from "./image-output-plan.js";
import { resolveShotSpec } from "./shot-director.js";
import { resolveStyleDNA } from "../../shared/style-dna.js";
import { BUILTIN_IMAGE_TEMPLATES, templateSnapshot, type VisualBrief } from "../../shared/image-templates.js";
import type { SceneState, VisualCue } from "../../shared/contracts.js";
import type { SpindleAPI } from "lumiverse-spindle-types";

const baseScene = {
  sceneId: "scene-reg",
  priorSceneId: "initial",
  environment: {
    location: "Rainy Station",
    description: "Wet stone platform under lantern light.",
    timeOfDay: "night",
    weather: "rain",
    lighting: "warm amber lanterns",
    persistentElements: ["lantern", "wet rails"],
  },
  mood: "tense",
  tempo: "moderate",
  importance: "normal",
  cast: ["Mira"],
  activeCharacters: ["Mira"],
  activeInteractions: [],
  turnCount: 1,
} as unknown as SceneState;

const baseCue = {
  paragraphIndex: 0,
  character: "Mira",
  subjectCategory: "female",
  shotHint: { intent: "dialogue" },
  imageTemplate: templateSnapshot(BUILTIN_IMAGE_TEMPLATES[0]!),
  imageTemplateReason: "Narrative focus",
} as unknown as VisualCue;

const baseBrief: VisualBrief = {
  subjects: "Mira: silver hair, amber coat",
  action: "Mira waits beside the lantern.",
  scene: "Rainy station platform at night.",
  lighting: "warm amber lantern glow",
  composition: "medium shot",
  framing: "upper body",
  subjectMode: "one",
  referencePolicy: "character",
  sources: [],
  conflicts: [],
};

describe("Phase 2 & 3 Backend Regressions", () => {
  it("normalizeConfig returns deep clones so nested caller mutations do not pollute cache", () => {
    const first = normalizeConfig({ themePreset: "lumiverse", speech: { enabled: false } });
    first.speech.enabled = true;
    first.tooltips.enabled = true;
    const second = normalizeConfig({ themePreset: "lumiverse", speech: { enabled: false } });
    expect(second.speech.enabled).toBe(false);
    expect(second.tooltips.enabled).toBe(false);
  });

  it("Anima V2 serializer and model-prompt-compiler omit negative prompts when positive-only", () => {
    const profile = {
      ...resolveImagePromptProfileV2("nanogpt", "anima"),
      negativePolicy: "positive-only" as const,
    };

    const outputPlan = resolveImageOutputPlan({
      requestedRatio: "16:9",
      modelId: "anima",
    });
    const shotSpec = resolveShotSpec({ brief: baseBrief, cue: baseCue, outputPlan });
    const styleDNA = resolveStyleDNA(normalizeConfig({ negativePrompt: "watermark, blurry" }));

    const serialized = serializeAnima({
      profile,
      brief: baseBrief,
      shotSpec,
      styleDNA,
      outputPlan,
      complexity: "standard",
      cue: baseCue,
    });
    expect(serialized.negativePrompt).toBe("");

    const compiled = compileModelPrompt({
      profile,
      brief: baseBrief,
      shotSpec,
      styleDNA,
      outputPlan,
      cue: baseCue,
      template: { ...BUILTIN_IMAGE_TEMPLATES[0]!, negative: "extra limbs" },
    });
    expect(compiled.negativePrompt).toBe("");
  });

  it("Ideogram V4 JSON skips plain-text template-directive and original-reference injections", () => {
    const profile = resolveImagePromptProfileV2("wavespeed", "ideogram/ideogram-v4");
    expect(profile.dialect).toBe("ideogram-v4");
    const styleDNA = resolveStyleDNA(normalizeConfig({}));
    const outputPlan = resolveImageOutputPlan({
      requestedRatio: "16:9",
      modelId: "ideogram/ideogram-v4",
    });
    const shotSpec = resolveShotSpec({ brief: baseBrief, cue: baseCue, outputPlan });

    const compiled = compileModelPrompt({
      profile,
      brief: baseBrief,
      shotSpec,
      styleDNA,
      outputPlan,
      cue: baseCue,
      template: { ...BUILTIN_IMAGE_TEMPLATES[0]!, positive: "Cinematic portrait framing" },
      originalReference: true,
      originalCreationName: "Lumiglyphics",
    });

    expect(() => JSON.parse(compiled.prompt)).not.toThrow();
    expect(compiled.prompt).not.toContain("Original creation:");
  });

  it("ensureFluxKleinTags escapes regex metacharacters in character names", async () => {
    const spindle = {
      connections: { list: async () => [{ id: "writer", provider: "openrouter", model: "writer", is_default: true }] },
      generate: {
        raw: async () => ({
          content: JSON.stringify({
            prompt: "Kael (V2)+[Alt] stands in the courtyard under silver moonlight.",
            negativePrompt: "",
          }),
        }),
      },
    } as unknown as SpindleAPI;

    const req = {
      prompt: "Kael (V2)+[Alt] stands in the courtyard.",
      negativePrompt: "",
      model: "blackforestlabs/flux-3/klein/text-to-image",
      connection_id: "image",
      parameters: {},
    };

    const result = await rewriteImagePrompt(
      spindle,
      req,
      {
        brief: {
          ...baseBrief,
          subjects: "Kael (V2)+[Alt]: dark cloak",
        },
        template: { name: "Scene", category: "action" },
      } as any,
      normalizeConfig({}),
      "u",
      new AbortController().signal,
      "fit",
    );
    expect(result.prompt).toContain("Kael (V2)+[Alt]");
  });

  it("assertEffectivePromptBudget respects V2 hardMaxCharacters both above and below 3000", () => {
    const qwenProfile = resolveImagePromptProfileV2("wavespeed", "qwen/qwen-image-3");
    expect(qwenProfile.hardMaxCharacters).toBeLessThan(3000);

    expect(() =>
      assertEffectivePromptBudget({
        prompt: "a".repeat(qwenProfile.hardMaxCharacters + 50),
        negativePrompt: "",
        promptProfileV2: qwenProfile,
      }),
    ).toThrow();

    const longProseProfile = resolveImagePromptProfileV2("google", "gemini-2.5-flash-image");
    if (longProseProfile.hardMaxCharacters > 3000) {
      expect(() =>
        assertEffectivePromptBudget({
          prompt: "a".repeat(3200),
          negativePrompt: "",
          promptProfileV2: longProseProfile,
        }),
      ).not.toThrow();
    }
  });

  it("default normalizeConfig({}) does not trigger background Sidecar when lore and speech are off", async () => {
    let rawCalls = 0;
    const spindle = {
      connections: { list: async () => [{ id: "llm-1", provider: "openrouter", model: "test", is_default: true }] },
      generate: {
        raw: async () => {
          rawCalls += 1;
          throw new Error("Sidecar LLM should not be called by default");
        },
      },
      userStorage: { getJson: async (_: string, opts: { fallback: unknown }) => opts.fallback },
    } as unknown as SpindleAPI;

    const defaultCfg = normalizeConfig({});
    expect(defaultCfg.collectEntityReferences).toBe(false);
    expect(defaultCfg.tooltips.enabled).toBe(false);
    expect(defaultCfg.speech.enabled).toBe(false);

    scheduleSplitHorizonLore(spindle, {
      chatId: "chat-sidecar-gate",
      path: "chats/chat-sidecar-gate/turns/msg-1.json",
      turnKey: {
        chatId: "chat-sidecar-gate",
        assistantMessageId: "msg-1",
        swipeId: 0,
        sourceFingerprint: "fp-1",
        revision: 0,
      },
      intakeEpoch: 1,
      prevLocationName: null,
      messages: [],
      paragraphs: [{ index: 0, text: "Hello world." }],
      config: defaultCfg,
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(rawCalls).toBe(0);
  });
});
