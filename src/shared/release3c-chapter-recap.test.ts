import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { TurnView } from "../protocol.js";
import { buildChapterRecap } from "./chapter-recap.js";
import { sceneHistoryFor } from "./scene-history.js";
import { resumeCardModel } from "../frontend/stage/resume-card.js";
import { SceneScrubber } from "../frontend/stage/scene-scrubber.js";
import { FakeEvent, installFakeDocument } from "../frontend/stage/stage-test-dom.js";

function makeTurn(): TurnView {
  return {
    chatId: "chat-1",
    messageId: "msg-1",
    swipeId: 0,
    sourceFingerprint: "fingerprint-1",
    revision: 0,
    speaker: "Mira",
    paragraphSpeakers: ["Mira", "Rin", "Sol"],
    paragraphs: [
      "Mira opens the brass lantern in the Study.",
      "Rin steps in carrying a sealed letter.",
      "Future paragraph that must stay hidden.",
    ],
    sceneLocations: [
      { paragraphIndex: 0, location: "Captain's Study" },
      { paragraphIndex: 2, location: "Secret Vault" },
    ],
    choices: [],
    choiceEchoes: [
      {
        paragraphIndex: 0,
        choiceId: "c1",
        choiceLabel: "Inspect the brass lantern",
        playerMessageId: "u1",
        sourceMessageId: "msg-0",
        matchedTerms: ["lantern"],
      },
      {
        paragraphIndex: 2,
        choiceId: "c2",
        choiceLabel: "Future choice that must stay hidden",
        playerMessageId: "u2",
        sourceMessageId: "msg-0",
        matchedTerms: ["vault"],
      },
    ],
    assets: [
      { jobId: "j0", cueId: "c0", paragraphIndex: 0, status: "generated", imageUrl: "/art/study.png" },
      { jobId: "j1", cueId: "c1", paragraphIndex: 1, status: "generated", imageUrl: "/art/old.png", previousImage: true },
      { jobId: "j2", cueId: "c2", paragraphIndex: 2, status: "generated", imageUrl: "/art/future-vault.png" },
    ],
    status: "ready",
  };
}

describe("Release 3C: Illustrated Previously On chapter recap", () => {
  test("buildChapterRecap stays bounded to revealed paragraphs, excludes future/previousImage art, and includes decisions", () => {
    const turn = makeTurn();
    const recap = buildChapterRecap(turn, 1)!;
    expect(recap).not.toBeNull();
    expect(recap.location).toBe("Captain's Study");
    expect(recap.cast).toEqual(["Mira", "Rin"]);
    expect(recap.decisions).toEqual(["Inspect the brass lantern"]);
    expect(recap.thumbnailUrl).toBe("/art/study.png");
    expect(recap.beats.length).toBeGreaterThanOrEqual(2);
    expect(recap.beats.every((b) => b.paragraphIndex <= 1)).toBe(true);
    expect(JSON.stringify(recap)).not.toContain("Secret Vault");
    expect(JSON.stringify(recap)).not.toContain("future-vault.png");
    expect(JSON.stringify(recap)).not.toContain("/art/old.png");
    expect(JSON.stringify(recap)).not.toContain("Future choice");
  });

  test("buildChapterRecap works cleanly with zero artwork", () => {
    const turn = { ...makeTurn(), assets: [] };
    const recap = buildChapterRecap(turn, 1)!;
    expect(recap.thumbnailUrl).toBeUndefined();
    expect(recap.beats.length).toBeGreaterThan(0);
    expect(recap.beats.every((b) => b.imageUrl === undefined)).toBe(true);
  });

  test("resumeCardModel attaches latest revealed artwork <= previous without leaking future art", () => {
    const turn = makeTurn();
    const saved = {
      version: 1 as const,
      key: {
        chatId: "chat-1",
        assistantMessageId: "msg-1",
        swipeId: 0,
        sourceFingerprint: "fingerprint-1",
        revision: 0,
      },
      paragraphIndex: 2,
    };
    const model = resumeCardModel(saved, turn)!;
    expect(model.thumbnailUrl).toBe("/art/study.png");
  });

  describe("SceneScrubber Previously On rendering", () => {
    let restoreDom: (() => void) | null = null;

    beforeEach(() => {
      restoreDom = installFakeDocument();
    });

    afterEach(() => {
      restoreDom?.();
      restoreDom = null;
    });

    test("renders Previously On beats and jumps to beat paragraph on click", () => {
      const jumped: number[] = [];
      const turn = makeTurn();
      const scrubber = new SceneScrubber((_key, index) => {
        jumped.push(index);
        return true;
      });
      const history = sceneHistoryFor(turn, 1);
      const recap = buildChapterRecap(turn, 1);
      scrubber.setModel(history, 1, undefined, recap);

      const section = scrubber.element.querySelector<HTMLElement>("[data-previously-on]");
      expect(section).toBeTruthy();
      expect(section?.hidden).toBe(false);
      expect(section?.textContent).toContain("Captain's Study");
      expect(section?.textContent).toContain("Inspect the brass lantern");

      const firstBeat = scrubber.element.querySelector<HTMLButtonElement>('[data-recap-beat="0"]');
      expect(firstBeat).toBeTruthy();
      firstBeat!.dispatchEvent(new FakeEvent("click", { bubbles: true }) as unknown as Event);
      expect(jumped).toEqual([0]);
      scrubber.destroy();
    });

    test("filters Narrator/System from cast, attaches revealed clues <= through, and enriches ResumeCard", () => {
      const turn = makeTurn();
      turn.paragraphSpeakers = ["Narrator", "Mira", "System"];
      turn.presentation = {
        version: 1,
        snapshots: [],
        documents: [
          {
            id: "doc-0",
            name: "Sealed Letter",
            kind: "letter",
            paragraphIndex: 1,
            sections: [{ paragraphIndex: 1, start: 0, end: 12, text: "Meet at dusk." }],
          },
          {
            id: "doc-future",
            name: "Future Blueprint",
            kind: "letter",
            paragraphIndex: 2,
            sections: [{ paragraphIndex: 2, start: 0, end: 10, text: "Spoiler." }],
          },
        ],
      };

      const recap = buildChapterRecap(turn, 1)!;
      expect(recap.cast).toEqual(["Mira"]);
      expect(recap.clues).toEqual(["Sealed Letter"]);

      const scrubber = new SceneScrubber(() => true);
      scrubber.setModel(sceneHistoryFor(turn, 1), 1, undefined, recap);
      const cluesEl = scrubber.element.querySelector<HTMLElement>("[data-recap-clues]");
      expect(cluesEl?.textContent).toContain("Sealed Letter");
      expect(cluesEl?.textContent).not.toContain("Future Blueprint");
      scrubber.destroy();

      const saved = {
        version: 1 as const,
        key: {
          chatId: "chat-1",
          assistantMessageId: "msg-1",
          swipeId: 0,
          sourceFingerprint: "fingerprint-1",
          revision: 0,
        },
        paragraphIndex: 2,
      };
      const resume = resumeCardModel(saved, turn)!;
      expect(resume.cast).toEqual(["Mira"]);
      expect(resume.decisions).toEqual(["Inspect the brass lantern"]);
      expect(resume.clues).toEqual(["Sealed Letter"]);
    });
  });
});
