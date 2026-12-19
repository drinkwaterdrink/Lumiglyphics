import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { DEFAULT_CONFIG } from "../../config.js";
import type { TurnView } from "../../protocol.js";
import { selectCastComposition } from "../../shared/cast-composition.js";
import type { TurnPlan, VisualCue } from "../../shared/contracts.js";
import { templateSnapshot } from "../../shared/image-templates.js";
import { CastStage } from "../../frontend/stage/cast-stage.js";
import { FakeEvent, installFakeDocument } from "../../frontend/stage/stage-test-dom.js";
import { castAllocationCandidates } from "./cast-allocation.js";

const portraitTemplate = () => templateSnapshot(DEFAULT_CONFIG.imageTemplates.find((t) => t.id === "portrait")!);

function partialCastPlan(): TurnPlan {
  const cues: VisualCue[] = [
    {
      cueId: "c0",
      assetJobId: "j0",
      paragraphIndex: 0,
      sceneId: "s",
      sceneRevision: 0,
      kind: "flattened_scene",
      action: null,
      expression: null,
      promptDelta: "",
      character: "Mira",
      resolvedIdentity: "silver hair, green eyes",
      resolvedAttire: "red coat",
      poseExpressionId: "smile",
      imageTemplate: portraitTemplate(),
    },
    {
      cueId: "c1",
      assetJobId: "j1",
      paragraphIndex: 1,
      sceneId: "s",
      sceneRevision: 0,
      kind: "flattened_scene",
      action: null,
      expression: null,
      promptDelta: "",
      character: "Rin",
      resolvedIdentity: "black hair, amber eyes",
      resolvedAttire: "navy jacket",
      poseExpressionId: "calm",
      imageTemplate: portraitTemplate(),
    },
    {
      cueId: "c2",
      assetJobId: "j2",
      paragraphIndex: 2,
      sceneId: "s",
      sceneRevision: 0,
      kind: "flattened_scene",
      action: null,
      expression: null,
      promptDelta: "",
      character: "Sol",
      resolvedIdentity: "",
      resolvedAttire: null,
      poseExpressionId: "neutral",
      imageTemplate: portraitTemplate(),
    },
  ];
  return {
    schemaVersion: 1,
    key: {
      chatId: "chat",
      assistantMessageId: "reply",
      swipeId: 0,
      sourceFingerprint: "fingerprint",
      revision: 0,
    },
    paragraphs: [0, 1, 2].map((index) => ({ index, sourceIndex: index, text: "A quiet library." })),
    paragraphSpeakers: ["Mira", "Rin", "Sol"],
    scenes: [{
      sceneId: "s",
      revision: 0,
      startParagraph: 0,
      cast: ["Mira", "Rin", "Sol"],
      environment: {
        location: "Library",
        description: "Oak shelves",
        timeOfDay: "night",
        weather: null,
        lighting: "lamplight",
        persistentElements: [],
      },
      continuity: { revision: 0, characters: {}, facts: {} },
      basePrompt: "Library",
      compositionLock: "center",
      cameraLock: {
        framing: "medium",
        angle: "eye level",
        perspective: "straight-on",
        lens: null,
        subjectAnchor: "center",
        horizon: "upper third",
        safeDialogueRegion: "lower quarter",
        aspectRatio: "9:16",
      },
      activeAssetId: null,
      priorSceneId: null,
    }],
    visualCues: cues,
    initialContinuity: { revision: 0, characters: {}, facts: {} },
    continuityDeltas: [],
    terminalContinuity: { revision: 0, characters: {}, facts: {} },
    planningStatus: "planned",
    choices: [],
    audioCues: [],
    createdAt: "2026-10-20T00:00:00Z",
  };
}

describe("Release 3A: Smarter partial character rendering", () => {
  test("castAllocationCandidates keeps verified-present drawable cast when another present member lacks DNA", () => {
    const plan = partialCastPlan();
    const allocated = castAllocationCandidates(plan, { ...DEFAULT_CONFIG, castMode: true });
    expect(allocated).not.toBeNull();
    expect(allocated!.candidates.map((c) => c.imageTemplate?.category)).toEqual(["environment", "portrait", "portrait"]);
    expect(allocated!.candidates.map((c) => c.character)).toEqual([null, "Mira", "Rin"]);
    expect(allocated!.reuseOnly.some((c) => c.character === "Sol")).toBe(true);

    // Keep verified portraits, excluding absent people even from cache reuse.
    const absentPlan = partialCastPlan();
    absentPlan.continuityDeltas = [{
      paragraphIndex: 2,
      delta: { characterUpdates: { Sol: { present: false } }, forgetCharacters: [], factUpdates: {} },
    }];
    const filtered = castAllocationCandidates(absentPlan, { ...DEFAULT_CONFIG, castMode: true })!;
    expect(filtered.candidates.map(c => c.character)).toEqual([null, "Mira", "Rin"]);
    expect(filtered.reuseOnly.some(c => c.character === "Sol")).toBe(false);

    // 0 drawable cast members still returns null
    const noDnaPlan = partialCastPlan();
    for (const cue of noDnaPlan.visualCues) cue.resolvedIdentity = "";
    expect(castAllocationCandidates(noDnaPlan, { ...DEFAULT_CONFIG, castMode: true })).toBeNull();
  });

  test("selectCastComposition surfaces verified-present unresolved speaker/cast without inventing absent characters", () => {
    const key = { chatId: "c", assistantMessageId: "m", swipeId: 0, sourceFingerprint: "fp", revision: 0 };
    const entities = [
      { id: "m", name: "Mira", kind: "npc" as const, aliases: [], firstParagraph: 0, facts: [] },
      { id: "r", name: "Rin", kind: "npc" as const, aliases: [], firstParagraph: 0, facts: [] },
      { id: "s", name: "Sol", kind: "npc" as const, aliases: [], firstParagraph: 0, facts: [] },
      { id: "g", name: "Ghost", kind: "npc" as const, aliases: [], firstParagraph: 0, facts: [] },
    ];
    const baseTurn: TurnView = {
      chatId: "c",
      messageId: "m",
      swipeId: 0,
      sourceFingerprint: "fp",
      revision: 0,
      speaker: "Mira",
      paragraphSpeakers: ["Mira", "Sol"],
      paragraphs: ["Mira speaks.", "Sol speaks."],
      choices: [],
      status: "ready",
      assets: [
        { jobId: "bg", cueId: "bg", paragraphIndex: 0, status: "generated", imageUrl: "/bg.png", stageAsset: { role: "background", sceneId: "s" } },
        { jobId: "mira", cueId: "mira", paragraphIndex: 0, status: "generated", imageUrl: "/mira.png", stageAsset: { role: "portrait", sceneId: "s", character: "Mira" } },
        { jobId: "rin", cueId: "rin", paragraphIndex: 0, status: "generated", imageUrl: "/rin.png", stageAsset: { role: "portrait", sceneId: "s", character: "Rin" } },
      ],
      presentation: {
        version: 1,
        snapshots: [0, 1].map((paragraphIndex) => ({
          at: { key, paragraphIndex },
          locationId: null,
          presentEntityIds: ["m", "r", "s"],
          speakerEntityId: null,
          drawableEntityId: null,
          stateByEntity: {
            m: { presence: "present" as const },
            r: { presence: "present" as const },
            s: { presence: "present" as const },
            g: { presence: "absent" as const },
          },
          entities,
        })),
      },
    };

    // Paragraph 0 (Mira speaks): verified portraits stay on stage, Sol appears in otherCast as unresolved
    const p0 = selectCastComposition(baseTurn, 0)!;
    expect(p0.portraits.map((p) => p.name)).toEqual(["Mira", "Rin"]);
    expect(p0.otherCast.map((p) => [p.name, p.placeholderKind])).toEqual([["Sol", "unresolved"]]);

    // Paragraph 1 (Sol speaks): Sol moves onto stage with unresolved placeholder beside Mira; Ghost (absent) is never added
    const p1 = selectCastComposition(baseTurn, 1)!;
    expect(p1.portraits.map((p) => [p.name, p.active, p.placeholderKind ?? null])).toEqual([
      ["Sol", true, "unresolved"],
      ["Mira", false, null],
    ]);
    expect(p1.otherCast.map((p) => p.name)).toEqual(["Rin"]);
  });

  describe("CastStage unresolved placeholder rendering", () => {
    let restoreDom: (() => void) | null = null;

    beforeEach(() => {
      restoreDom = installFakeDocument();
      const origCreate = document.createElement.bind(document);
      (document as any).createElement = (tag: string) => {
        const el = origCreate(tag) as any;
        if (el.style && typeof el.style.removeProperty !== "function") {
          el.style.removeProperty = (prop: string) => {
            delete el.style[prop];
            return "";
          };
        }
        if (typeof el.getClientRects !== "function") {
          el.getClientRects = () => [];
        }
        return el;
      };
    });

    afterEach(() => {
      restoreDom?.();
      restoreDom = null;
    });

    test("renders interactive monogram placeholder beside verified portrait and opens Folio on tap", () => {
      const root = document.createElement("div");
      const opened: string[] = [];
      const cast = new CastStage(root);
      cast.setOpenCharacterHandler((name) => opened.push(name));
      cast.setEnabled(true);

      const key = { chatId: "c", assistantMessageId: "m", swipeId: 0, sourceFingerprint: "fp", revision: 0 };
      const entities = [
        { id: "m", name: "Mira", kind: "npc" as const, aliases: [], firstParagraph: 0, facts: [] },
        { id: "s", name: "Sol", kind: "npc" as const, aliases: [], firstParagraph: 0, facts: [] },
      ];
      const turn: TurnView = {
        chatId: "c",
        messageId: "m",
        swipeId: 0,
        sourceFingerprint: "fp",
        revision: 0,
        speaker: "Sol",
        paragraphSpeakers: ["Sol"],
        paragraphs: ["Sol steps forward."],
        choices: [],
        status: "ready",
        assets: [
          { jobId: "bg", cueId: "bg", paragraphIndex: 0, status: "generated", imageUrl: "/bg.png", stageAsset: { role: "background", sceneId: "s" } },
          { jobId: "mira", cueId: "mira", paragraphIndex: 0, status: "generated", imageUrl: "/mira.png", stageAsset: { role: "portrait", sceneId: "s", character: "Mira" } },
        ],
        presentation: {
          version: 1,
          snapshots: [{
            at: { key, paragraphIndex: 0 },
            locationId: null,
            presentEntityIds: ["m", "s"],
            speakerEntityId: "s",
            drawableEntityId: null,
            stateByEntity: { m: { presence: "present" }, s: { presence: "present" } },
            entities,
          }],
        },
      };

      cast.set(turn, 0);

      const placeholder = root.querySelector<HTMLElement>('[data-vn-cast-placeholder="unresolved"]');
      expect(placeholder).toBeTruthy();
      expect(placeholder?.textContent).toContain("No portrait yet");
      expect(placeholder?.querySelector('[data-vn-cast-monogram]')?.textContent).toBe("S");

      placeholder!.dispatchEvent(new FakeEvent("click", { bubbles: true, cancelable: true }) as unknown as Event);
      expect(opened).toEqual(["Sol"]);
      cast.destroy();
    });

    test("selectCastComposition and CastStage distinguish generating, review, and failed placeholders and tray readiness", () => {
      const turn: TurnView = {
        chatId: "c",
        messageId: "m",
        swipeId: 0,
        sourceFingerprint: "fp",
        revision: 0,
        speaker: "Rin",
        paragraphSpeakers: ["Rin"],
        paragraphs: ["Rin, Sol, and Kai appear."],
        choices: [],
        status: "ready",
        assets: [
          { jobId: "bg", cueId: "bg", paragraphIndex: 0, status: "generated", imageUrl: "/bg.png", stageAsset: { role: "background", sceneId: "s" } },
          { jobId: "rin", cueId: "rin", paragraphIndex: 0, status: "failed", stageAsset: { role: "portrait", sceneId: "s", character: "Rin" } },
          { jobId: "sol", cueId: "sol", paragraphIndex: 0, status: "queued", stageAsset: { role: "portrait", sceneId: "s", character: "Sol" } },
          { jobId: "kai", cueId: "kai", paragraphIndex: 0, status: "generating", stageAsset: { role: "portrait", sceneId: "s", character: "Kai" } },
        ],
        imageRequests: [{ jobId: "sol", state: "review" }] as any,
      };

      const comp = selectCastComposition(turn, 0)!;
      expect(comp.portraits.map(p => [p.name, p.placeholderKind])).toEqual([
        ["Rin", "failed"],
        ["Sol", "review"],
      ]);
      expect(comp.otherCast.map(p => [p.name, p.placeholderKind])).toEqual([
        ["Kai", "generating"],
      ]);

      const root = document.createElement("div") as unknown as HTMLElement;
      const cast = new CastStage(root, () => document.createElement("img") as unknown as HTMLImageElement);
      const opened: string[] = [];
      cast.setOpenCharacterHandler((name) => opened.push(name));
      cast.setEnabled(true);
      cast.set(turn, 0);

      const failedEl = root.querySelector<HTMLElement>('[data-vn-cast-placeholder="failed"]');
      const reviewEl = root.querySelector<HTMLElement>('[data-vn-cast-placeholder="review"]');
      expect(failedEl?.textContent).toContain("Portrait failed");
      expect(reviewEl?.textContent).toContain("Awaiting review");

      failedEl!.dispatchEvent(new FakeEvent("click", { bubbles: true, cancelable: true }) as unknown as Event);
      reviewEl!.dispatchEvent(new FakeEvent("click", { bubbles: true, cancelable: true }) as unknown as Event);
      expect(opened).toEqual(["Rin", "Sol"]);

      // Select Kai to verify generating placeholder and tray readiness for failed Rin
      const trayBtn = root.querySelector<HTMLButtonElement>('[data-vn-cast-tray] button');
      expect(trayBtn?.querySelector('[data-vn-cast-readiness="pending"]')).toBeTruthy();
      trayBtn!.dispatchEvent(new FakeEvent("click", { bubbles: true, cancelable: true }) as unknown as Event);
      const genEl = root.querySelector<HTMLElement>('[data-vn-cast-placeholder="generating"]');
      expect(genEl?.textContent).toContain("Generating portrait");
      expect(root.querySelector('[data-vn-cast-tray] [data-vn-cast-readiness="review"]')).toBeTruthy();
      cast.destroy();
    });

    test("castAllocationCandidates matches present characters case-insensitively and by alias", () => {
      const plan = partialCastPlan();
      plan.scenes[0]!.cast = ["mira", "Lady Rin", "Sol"];
      plan.visualCues[0]!.character = "mira";
      plan.visualCues[1]!.character = "Lady Rin";
      const allocated = castAllocationCandidates(plan, { ...DEFAULT_CONFIG, castMode: true });
      expect(allocated).not.toBeNull();
      expect(allocated!.candidates.map(c => c.character)).toEqual([null, "mira", "Lady Rin"]);
    });
  });
});
