import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { turnView } from "../../backend/runtime/controller.js";
import type { FrontendRequest, TurnView } from "../../protocol.js";
import { TurnPlanSchema } from "../../shared/contracts.js";
import type { ImageRequestRecord } from "../../shared/image-review.js";
import { FakeNode, installFakeDocument } from "../stage/stage-test-dom.js";
import { ReaderPictureReview } from "./reader-picture-review.js";
import { ImageStudio } from "./studio.js";

describe("Release 1B transparency, Generate fresh, fallback plannerMode & empty-ensemble recovery", () => {
  let restore: () => void;
  let originalOption: unknown;

  beforeEach(() => {
    restore = installFakeDocument();
    originalOption = (globalThis as unknown as { Option?: unknown }).Option;
    (globalThis as unknown as { Option?: unknown }).Option = function FakeOption(text: string, value: string) {
      const opt = document.createElement("option");
      opt.textContent = text;
      (opt as unknown as { value: string }).value = value;
      return opt;
    };
  });

  afterEach(() => {
    (globalThis as unknown as { Option?: unknown }).Option = originalOption;
    restore();
  });

  test("turnView forwards plannerMode for fallback and model turns", () => {
    const plan = TurnPlanSchema.parse({
      schemaVersion: 1,
      key: { chatId: "chat-1", assistantMessageId: "msg-1", swipeId: 0, sourceFingerprint: "fingerprint-msg-1", revision: 1 },
      paragraphs: [{ index: 0, sourceIndex: 0, text: "A quiet hall." }],
      scenes: [
        {
          sceneId: "scene-1",
          revision: 1,
          startParagraph: 0,
          environment: {
            location: "the current setting",
            timeOfDay: null,
            weather: null,
            lighting: null,
            description: "A coherent visual-novel environment inferred from the response.",
            persistentElements: [],
          },
          cast: [],
          continuity: { revision: 0, characters: {}, facts: {} },
          basePrompt: "hall",
          identityPrompt: "ambient",
          cameraLock: {
            framing: "medium",
            angle: "eye level",
            perspective: "fixed",
            lens: "50mm",
            subjectAnchor: "center",
            horizon: "upper third",
            safeDialogueRegion: "lower third",
            aspectRatio: "16:9",
          },
          compositionLock: "hall",
          activeAssetId: null,
          priorSceneId: null,
        },
      ],
      visualCues: [],
      choices: [],
      initialContinuity: { revision: 0, characters: {}, facts: {} },
      continuityDeltas: [],
      terminalContinuity: { revision: 0, characters: {}, facts: {} },
      planningStatus: "partial",
      createdAt: new Date().toISOString(),
    });

    const fallbackView = turnView({ plan, jobs: [], plannerMode: "fallback" } as any);
    expect(fallbackView.plannerMode).toBe("fallback");

    const modelView = turnView({ plan, jobs: [], plannerMode: "model" } as any);
    expect(modelView.plannerMode).toBe("model");
  });

  test("ReaderPictureReview hides empty-ensemble recovery normally, and exposes Choose visible cast + Retry planning when ensemble cast is empty", () => {
    const mount = new FakeNode("div");
    let chosen = 0;
    let retried = 0;
    const review = new ReaderPictureReview(mount as unknown as HTMLElement, {
      pick: () => {},
      edit: () => {},
      approve: () => {},
      approveNext: () => {},
      skip: () => {},
      chooseCast: () => {
        chosen += 1;
      },
      retryPlan: () => {
        retried += 1;
      },
      studio: () => {},
      visibility: () => {},
    });

    const shadow = (review as unknown as { dialog: FakeNode }).dialog;
    const chooseBtn = shadow.querySelector("[data-choose-cast]") as FakeNode;
    const retryBtn = shadow.querySelector("[data-retry-plan]") as FakeNode;

    const normalRecord = {
      requestId: "req-1",
      jobId: "job-1",
      paragraphIndex: 0,
      provider: "comfyui",
      model: "flux",
      prompt: "1girl, library",
      negativePrompt: "",
      parameters: {},
      state: "review",
    } as unknown as ImageRequestRecord;

    review.render([normalRecord], normalRecord, undefined, false, false, "");
    expect(chooseBtn.hidden).toBe(true);
    expect(retryBtn.hidden).toBe(true);

    const emptyEnsembleRecord = {
      ...normalRecord,
      imagePromptMetadata: {
        brief: {
          subjectMode: "ensemble",
          ensembleCast: [],
        },
      },
    } as unknown as ImageRequestRecord;

    review.render(
      [emptyEnsembleRecord],
      emptyEnsembleRecord,
      undefined,
      false,
      false,
      "No visible cast was resolved for this ensemble. Replan or choose another picture template.",
    );
    expect(chooseBtn.hidden).toBe(false);
    expect(retryBtn.hidden).toBe(false);

    chooseBtn.click();
    retryBtn.click();
    expect(chosen).toBe(1);
    expect(retried).toBe(1);
  });

  test("ImageStudio shows source badges, Generate fresh for cached art, and reused/approval breakdown with zero paid calls", () => {
    const mount = new FakeNode("div");
    const sent: FrontendRequest[] = [];
    const studio = new ImageStudio(mount as unknown as HTMLElement, (req) => sent.push(req), () => {});

    const turn: TurnView = {
      chatId: "chat-1",
      messageId: "msg-1",
      swipeId: 0,
      sourceFingerprint: "fp-1",
      revision: 1,
      status: "ready",
      speaker: "Mira",
      paragraphs: ["Passage one.", "Passage two."],
      choices: [],
      assets: [
        {
          jobId: "job-bg",
          cueId: "cue-bg",
          paragraphIndex: 0,
          status: "generated",
          source: "cache",
          imageUrl: "/api/v1/images/bg-1",
          stageAsset: { role: "background", sceneId: "s1" },
        },
        {
          jobId: "job-review",
          cueId: "cue-review",
          paragraphIndex: 1,
          status: "queued",
        },
      ],
      imageRequests: [
        {
          requestId: "req-review",
          jobId: "job-review",
          paragraphIndex: 1,
          provider: "comfyui",
          model: "flux-3/klein",
          prompt: "1girl, Mira",
          negativePrompt: "",
          parameters: {},
          state: "review",
        } as unknown as ImageRequestRecord,
      ],
    };

    studio.setTurn(turn);
    studio.openPicture("job-bg");
    const shadow = (studio as unknown as { root: FakeNode }).root;
    expect(shadow.querySelector("[data-meta]")?.textContent).toContain("Saved background");
    expect(shadow.querySelector("[data-prepare]")?.textContent).toBe("Generate fresh");
    expect(shadow.querySelector("[data-budget-breakdown]")?.textContent).toContain("1 reused");
    expect(shadow.querySelector("[data-budget-breakdown]")?.textContent).toContain("1 waiting approval");

    studio.openPicture("job-review");
    expect(shadow.querySelector("[data-meta]")?.textContent).toContain("Awaiting approval");
    expect(sent).toEqual([]);
  });
});
