import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { StoryDocument } from "../../shared/story-documents.js";
import { createDocumentReader } from "./document-reader.js";
import { FakeEvent, installFakeDocument } from "./stage-test-dom.js";

describe("Release 3D: Interactive story objects & 44px mobile step-nav", () => {
  let restoreDom: (() => void) | null = null;

  beforeEach(() => {
    restoreDom = installFakeDocument();
  });

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
  });

  test("createDocumentReader renders Quote and React in Reply buttons when onQuoteInReply is supplied", () => {
    const doc: StoryDocument = {
      id: "doc-letter",
      name: "Wax-Sealed Letter",
      kind: "letter",
      paragraphIndex: 0,
      sections: [{ paragraphIndex: 0, start: 0, end: 25, text: "Meet me at the old pier." }],
    };

    const drafts: string[] = [];
    const reader = createDocumentReader(doc, () => {}, () => {}, {
      onQuoteInReply: (text) => drafts.push(text),
    });

    const quoteBtn = reader.querySelector<HTMLButtonElement>("[data-document-quote]");
    const actBtn = reader.querySelector<HTMLButtonElement>("[data-document-act]");
    expect(quoteBtn).toBeTruthy();
    expect(actBtn).toBeTruthy();
    expect(actBtn?.textContent).toContain("React in Reply");

    actBtn!.dispatchEvent(new FakeEvent("click", { bubbles: true }) as unknown as Event);
    expect(drafts).toEqual(["I examine Wax-Sealed Letter closely and react to what it reveals."]);

    const readOnly = createDocumentReader(doc, () => {}, () => {});
    expect(readOnly.querySelector("[data-document-act]")).toBeNull();
  });

  test("coarse pointer step-nav uses 44px hit targets and VnStage routes document chips to openDocumentById", () => {
    const lensCss = readFileSync("src/frontend/theme/aperture/lens-folio.ts", "utf8");
    expect(lensCss).toContain("@media (pointer: coarse)");
    expect(lensCss).toContain("--vn-step-hit-size: 44px;");
    expect(lensCss).toContain("--vn-step-hit-height: 44px;");

    const stageSrc = readFileSync("src/frontend/stage/vn-stage.ts", "utf8");
    expect(stageSrc).toContain('if (choice.kind === "document" && this.dossiers.openDocumentById(choice.entityId, btn))');
  });

  test("createDocumentReader renders Show to <character> actions for present cast, announces status, and closes on Escape", () => {
    const doc: StoryDocument = {
      id: "doc-letter",
      name: "Wax-Sealed Letter",
      kind: "letter",
      paragraphIndex: 0,
      sections: [{ paragraphIndex: 0, start: 0, end: 25, text: "Meet me at the old pier." }],
    };

    const drafts: string[] = [];
    let closed = 0;
    const reader = createDocumentReader(doc, () => {}, () => { closed++; }, {
      onQuoteInReply: (text) => drafts.push(text),
      presentCast: [
        { id: "n", name: "Narrator" },
        { id: "m", name: "Mira" },
        { id: "r", name: "Rin" },
        { id: "s", name: "Sol" },
      ],
    });

    const showButtons = [...reader.querySelectorAll<HTMLButtonElement>("[data-document-show-to]")];
    expect(showButtons.map((b) => b.dataset.documentShowTo)).toEqual(["m", "r"]);
    expect(showButtons[0]!.textContent).toContain("Show to Mira");

    showButtons[0]!.dispatchEvent(new FakeEvent("click", { bubbles: true }) as unknown as Event);
    expect(drafts).toEqual(["I show Wax-Sealed Letter to Mira and ask what they make of it."]);
    expect(reader.querySelector('[role="status"]')?.textContent).toBe("Added to your reply.");

    reader.dispatchEvent(new FakeEvent("keydown", { key: "Escape", bubbles: true }) as unknown as Event);
    expect(closed).toBe(1);
  });
});
