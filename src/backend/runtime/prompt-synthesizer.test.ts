import { expect, it } from "bun:test";
import { normalizeConfig } from "../../config.js";
import { resolveImagePromptProfileV2 } from "../../shared/image-prompt-profile-v2.js";
import * as masterPrompts from "../../shared/master-system-prompts.js";
import { buildModelDialectCard, synthesizeImagePrompts } from "./prompt-synthesizer.js";
import { rewriteImagePrompt } from "./prompt-rewrite.js";

it("normalizes imagePromptSynthesizerMode and all new Director prompt overrides safely", () => {
  const def = normalizeConfig({});
  expect(def.imagePromptSynthesizerMode).toBe("off");
  expect(def.promptSynthesizerOverride).toBe("");
  expect(def.characterDnaPolishOverride).toBe("");
  expect(def.locationDnaPromptOverride).toBe("");
  expect(def.itemDnaPromptOverride).toBe("");
  expect(def.documentComposerOverride).toBe("");

  const batched = normalizeConfig({
    imagePromptSynthesizerMode: "batched",
    promptSynthesizerOverride: "Favor tactile analog film texture.",
    documentComposerOverride: "Use formal Victorian stationery.",
  });
  expect(batched.imagePromptSynthesizerMode).toBe("batched");
  expect(batched.promptSynthesizerOverride).toBe("Favor tactile analog film texture.");
  expect(batched.documentComposerOverride).toBe("Use formal Victorian stationery.");

  const perPic = normalizeConfig({ imagePromptSynthesizerMode: "per-picture" });
  expect(perPic.imagePromptSynthesizerMode).toBe("per-picture");

  const invalid = normalizeConfig({ imagePromptSynthesizerMode: "nonsense" as any });
  expect(invalid.imagePromptSynthesizerMode).toBe("off");
});

it("prompt-master quality gate: all 11 Director prompts have clean boundaries, zero scripted CoT, and required contracts", () => {
  const allExports = [
    masterPrompts.MASTER_SCENE_PLANNER_PROMPT,
    masterPrompts.MASTER_FRAMING_DIRECTOR_PROMPT,
    masterPrompts.MASTER_NARRATIVE_DIRECTOR_PROMPT,
    masterPrompts.MASTER_PROMPT_SYNTHESIZER_PROMPT,
    masterPrompts.MASTER_PROMPT_ENGINEER_PROMPT,
    masterPrompts.MASTER_CHARACTER_DNA_PROMPT,
    masterPrompts.MASTER_CHARACTER_DNA_POLISH_PROMPT,
    masterPrompts.MASTER_LOCATION_DNA_PROMPT,
    masterPrompts.MASTER_ITEM_DNA_PROMPT,
    masterPrompts.MASTER_DOCUMENT_COMPOSER_PROMPT,
    masterPrompts.MASTER_LORE_REFERENCE_PROMPT,
  ];
  for (const prompt of allExports) {
    expect(prompt.length).toBeGreaterThan(200);
    expect(prompt).toContain("<role>");
    expect(prompt).toContain("<rules>");
    expect(prompt).toContain("<untrusted_data_policy>");
    expect(prompt.toLowerCase()).not.toContain("think step by step");
  }
  expect(masterPrompts.MASTER_CHARACTER_DNA_PROMPT).toContain('"source:0"');
  expect(masterPrompts.MASTER_FRAMING_DIRECTOR_PROMPT).toContain("<immutable_output_contract>");
  expect(masterPrompts.MASTER_PROMPT_SYNTHESIZER_PROMPT).toContain("target_model_dialect");
});

it("rewriteImagePrompt honors MASTER_PROMPT_ENGINEER_PROMPT and config.promptEngineerOverride", async () => {
  let capturedSystem = "";
  const spindle: any = {
    connections: { list: async () => [{ id: "p", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: {
      raw: async (req: any) => {
        capturedSystem = req.messages[0].content;
        return {
          content: JSON.stringify({
            prompt: "A candid medium shot in the rain-streaked corridor; [[LG_CAST_0_0]] leans forward with warm brass lamplight.",
            negativePrompt: "",
          }),
        };
      },
    },
  };
  const cfg = normalizeConfig({
    plannerConnectionId: "p",
    promptEngineerOverride: "Keep camera grain subtle and preserve wet reflections.",
  });
  const profile = resolveImagePromptProfileV2("nanogpt", "blackforestlabs/flux-3/klein/text-to-image", cfg);
  const res = await rewriteImagePrompt(
    spindle,
    {
      prompt: "Mira: silver hair, amber eyes stands in the hall.",
      model: "blackforestlabs/flux-3/klein/text-to-image",
      promptProfileV2: profile,
      parameters: {},
    },
    {
      brief: {
        scene: "Hall",
        subjects: "Mira: silver hair, amber eyes",
        action: "standing",
        composition: "medium",
        lighting: "brass lamp",
        subjectMode: "one",
        framing: "medium",
        referencePolicy: "none",
        sources: [],
        conflicts: [],
      },
      template: { id: "portrait", name: "Portrait", category: "portrait", subjectMode: "one", framing: "medium" },
    } as any,
    cfg,
    "u1",
    new AbortController().signal,
    "reroll",
  );
  expect(capturedSystem).toContain("Artwork Studio Prompt Editor");
  expect(capturedSystem).toContain("Keep camera grain subtle and preserve wet reflections.");
  expect(res.prompt).toContain("silver hair, amber eyes");
});

it("AI Prompt Synthesizer batched mode synthesizes 2 cues in 1 call with FLUX.3 Klein dialect & previousScenePrompt", async () => {
  let calls = 0;
  let capturedUser = "";
  const cfg = normalizeConfig({
    plannerConnectionId: "p",
    imagePromptSynthesizerMode: "batched",
    promptSynthesizerOverride: "Keep fabrics tactile and natural.",
  });
  const kleinProfile = resolveImagePromptProfileV2("nanogpt", "blackforestlabs/flux-3/klein/text-to-image", cfg);
  const dialectCard = buildModelDialectCard(kleinProfile, "blackforestlabs/flux-3/klein/text-to-image");
  expect(dialectCard.negativePolicy).toBe("positive-only");
  expect(dialectCard.maxCharacters).toBe(20000);

  const spindle: any = {
    connections: { list: async () => [{ id: "p", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: {
      raw: async (req: any) => {
        calls++;
        capturedUser = req.messages[1].content;
        return {
          content: JSON.stringify({
            prompts: [
              { jobId: "j1", prompt: "Medium 35mm candid film frame, [[LG_CAST_0_0]] pausing by the rain-wet stone sill under dim slate daylight.", negativePrompt: "should be stripped" },
              { jobId: "j2", prompt: "Close-up over-the-shoulder frame, [[LG_CAST_0_0]] glancing down at the stamped brass claim disc.", negativePrompt: "" },
            ],
          }),
        };
      },
    },
  };

  const makeItem = (jobId: string, prev?: string) => ({
    jobId,
    previousScenePrompt: prev,
    request: {
      prompt: "Valentina: deep espresso brown hair, amber eyes stands by the window.",
      model: "blackforestlabs/flux-3/klein/text-to-image",
      promptProfileV2: kleinProfile,
      parameters: {},
    },
    metadata: {
      brief: {
        scene: "Suite 4 window sill",
        subjects: "Valentina: deep espresso brown hair, amber eyes",
        action: "reading notice",
        composition: "medium",
        lighting: "overcast rain daylight",
        subjectMode: "one",
        framing: "medium",
        referencePolicy: "none",
        sources: [],
        conflicts: [],
      },
      template: { id: "portrait", name: "Portrait", category: "portrait", subjectMode: "one", framing: "medium" },
    } as any,
  });

  const out = await synthesizeImagePrompts(spindle, {
    mode: "batched",
    items: [makeItem("j1", "Prior rain-streaked gothic window framing."), makeItem("j2", "Prior rain-streaked gothic window framing.")],
    config: cfg,
    userId: "u1",
    signal: new AbortController().signal,
  });

  expect(calls).toBe(1);
  expect(capturedUser).toContain("previous_scene_prompt");
  expect(capturedUser).toContain("flux3-klein");
  expect(out.get("j1")?.synthesized).toBe(true);
  expect(out.get("j1")?.prompt).toContain("deep espresso brown hair, amber eyes");
  expect(out.get("j1")?.negativePrompt).toBeUndefined();
  expect(out.get("j2")?.synthesized).toBe(true);
});

it("AI Prompt Synthesizer per-picture mode fires parallel calls and safely falls back on DNA drop or timeout", async () => {
  let calls = 0;
  const cfg = normalizeConfig({ plannerConnectionId: "p", imagePromptSynthesizerMode: "per-picture" });
  const museProfile = resolveImagePromptProfileV2("nanogpt", "meta/muse-image-2/text-to-image", cfg);

  const spindle: any = {
    connections: { list: async () => [{ id: "p", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: {
      raw: async (req: any) => {
        calls++;
        const userText: string = req.messages[1].content;
        if (userText.includes('"jobId":"j-ok"')) {
          return {
            content: JSON.stringify({
              prompts: [
                {
                  jobId: "j-ok",
                  prompt: "16mm film still of @Image1 [[LG_CAST_0_0]] seated on the stone sill in overcast window light, no lettering.",
                  negativePrompt: "",
                },
              ],
            }),
          };
        }
        // Simulate timeout / provider failure on j-fail
        throw new Error("timeout");
      },
    },
  };

  const out = await synthesizeImagePrompts(spindle, {
    mode: "per-picture",
    items: [
      {
        jobId: "j-ok",
        request: {
          prompt: "Valentina: deep espresso brown hair, amber eyes seated on sill.",
          model: "meta/muse-image-2/text-to-image",
          promptProfileV2: museProfile,
          parameters: {},
        },
        metadata: {
          brief: {
            scene: "Suite 4",
            subjects: "Valentina: deep espresso brown hair, amber eyes",
            action: "seated",
            composition: "medium",
            lighting: "overcast",
            subjectMode: "one",
            framing: "medium",
            referencePolicy: "none",
            sources: [],
            conflicts: [],
          },
          template: { id: "portrait", name: "Portrait", category: "portrait", subjectMode: "one", framing: "medium" },
        } as any,
      },
      {
        jobId: "j-fail",
        request: {
          prompt: "Baseline V2 deterministic prompt for Aleister.",
          model: "meta/muse-image-2/text-to-image",
          promptProfileV2: museProfile,
          parameters: {},
        },
      },
    ],
    config: cfg,
    userId: "u1",
    signal: new AbortController().signal,
  });

  expect(calls).toBe(2);
  expect(out.get("j-ok")?.synthesized).toBe(true);
  expect(out.get("j-ok")?.prompt).toContain("@Image1");
  expect(out.get("j-ok")?.prompt).toContain("deep espresso brown hair, amber eyes");
  expect(out.get("j-fail")?.synthesized).toBe(false);
  expect(out.get("j-fail")?.prompt).toBe("Baseline V2 deterministic prompt for Aleister.");
});
