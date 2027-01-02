import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { FakeDocument, FakeEvent, FakeNode, installFakeDocument } from "./stage-test-dom.js";
import { VnStage } from "./vn-stage.js";
import type { PanelArtifact } from "../../shared/panels.js";

describe("Phase 1: StagePropOverlay, Beat Pills & Scrub Pips", () => {
  let restore: () => void;
  let originalCustomEvent: typeof globalThis.CustomEvent | undefined;
  let originalDomParser: unknown;

  beforeEach(() => {
    restore = installFakeDocument();
    if (!(document as unknown as { body?: unknown }).body) {
      (document as unknown as { body: FakeNode }).body = new FakeNode("body");
    }
    originalCustomEvent = globalThis.CustomEvent;
    (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = class FakeCustomEvent extends FakeEvent {
      detail: unknown;
      constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean; detail?: unknown }) {
        super(type);
        this.detail = init?.detail;
      }
    };
    originalDomParser = (globalThis as Record<string, unknown>).DOMParser;
    (globalThis as Record<string, unknown>).DOMParser = class {
      parseFromString(html: string) {
        return { head: { innerHTML: "" }, body: { innerHTML: html }, querySelectorAll: () => [] };
      }
    };
    (FakeDocument as unknown as { createTreeWalker: () => { nextNode: () => null } }).createTreeWalker = () => ({
      nextNode: () => null,
    });
  });

  afterEach(() => {
    if (originalCustomEvent) (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = originalCustomEvent;
    (globalThis as Record<string, unknown>).DOMParser = originalDomParser;
    delete (FakeDocument as unknown as { createTreeWalker?: unknown }).createTreeWalker;
    restore();
  });

  function createStage() {
    const mount = new FakeNode("div");
    document.body.append(mount as unknown as Node);
    const stage = new VnStage({
      mount: mount as unknown as HTMLElement,
      textSpeed: 0,
      onSubmit: () => {},
      onChoice: () => {},
    });
    return { mount, stage };
  }

  const propCard: PanelArtifact = {
    id: "panel-0-abc",
    title: "Returner Estate Notice",
    html: '<div class="vn-prop-root" data-prop-preset="parchment"><p>Present the V-03 disc at Vault #03.</p></div>',
    paragraphIndex: 1,
    kind: "visual_prop",
    preset: "parchment",
    plainTextExcerpt: "Present the V-03 disc at Vault #03.",
  };

  const statusCard: PanelArtifact = {
    id: "panel-1-status",
    title: "tracker",
    html: "<pre>11:29 AM</pre>",
    paragraphIndex: 0,
    kind: "status_card",
  };

  test("auto-opens visual_prop once on beat arrival, renders beat pill & scrub pip, quotes in reply, and respects pill/off modes", () => {
    const { stage } = createStage();
    try {
      stage.setStageVisualPropsMode("auto_open");
      stage.loadTurn({
        mode: "standard",
        paragraphs: [
          { id: "p0", text: "You crack the wax seal.", speaker: "Narrator" },
          { id: "p1", text: "The vellum notice unfolds.", speaker: "Valentina" },
        ],
        choices: [],
        initialParagraphIndex: 0,
      });
      stage.setTurnPanels([statusCard, propCard], "chat1:m1:0:fp1");

      const root = (stage as unknown as { themeRoot: FakeNode }).themeRoot;
      const panelMount = stage.panelMount as unknown as FakeNode;
      const overlayHost = panelMount.querySelector("[data-vn-stage-prop-overlay]") as FakeNode | null;
      expect(overlayHost).not.toBeNull();
      // Status cards on beat 0 never auto-open or render beat pills.
      expect(overlayHost!.hidden).toBe(true);
      expect(root.querySelector("[data-vn-prop-pill]")).toBeNull();

      // Advance to beat 1 -> auto-opens once.
      (stage as unknown as { advance(): void }).advance();
      expect(stage.getState().currentParagraphIndex).toBe(1);
      expect(overlayHost!.hidden).toBe(false);
      expect(panelMount.dataset.vnPropOpen).toBe("true");

      // Beat pill and scrub pip exist for beat 1.
      const pill = root.querySelector(`[data-vn-prop-pill="${propCard.id}"]`) as FakeNode | null;
      expect(pill).not.toBeNull();
      expect(pill!.textContent).toContain("Returner Estate Notice");
      const scrubDot1 = root.querySelector('[data-vn-scrub-dot][data-vn-scrub-index="1"]') as FakeNode | null;
      expect(scrubDot1?.dataset.hasProp).toBe("true");

      // Quote in Reply appends snippet, closes overlay, and updates draft.
      const shadowRoot = ((overlayHost as unknown as { shadow?: FakeNode; shadowRoot?: FakeNode }).shadowRoot
        ?? (overlayHost as unknown as { shadow?: FakeNode }).shadow
        ?? (stage as unknown as { propOverlay: { root: FakeNode } }).propOverlay.root);
      const quoteBtn = shadowRoot.querySelector("[data-prop-quote]") as FakeNode;
      quoteBtn.click();
      expect(overlayHost!.hidden).toBe(true);
      expect(stage.getState().draft).toContain('Regarding "Returner Estate Notice": "Present the V-03 disc at Vault #03."');

      // Navigating away and back to beat 1 does NOT auto-open a second time.
      stage.jumpToParagraph(0);
      stage.jumpToParagraph(1);
      expect(overlayHost!.hidden).toBe(true);

      // Clicking the persistent beat pill reopens it anytime.
      (root.querySelector(`[data-vn-prop-pill="${propCard.id}"]`) as FakeNode).click();
      expect(overlayHost!.hidden).toBe(false);

      // Escape closes the overlay.
      shadowRoot.dispatchEvent(new FakeEvent("keydown", { key: "Escape" }));
      expect(overlayHost!.hidden).toBe(true);

      // Mode "pill" shows pill without auto-open on a fresh turn.
      stage.setStageVisualPropsMode("pill");
      stage.loadTurn({
        mode: "standard",
        paragraphs: [{ id: "p0", text: "Fresh turn.", speaker: "Narrator" }],
        choices: [],
        initialParagraphIndex: 0,
      });
      stage.setTurnPanels([{ ...propCard, paragraphIndex: 0 }], "chat1:m2:0:fp2");
      expect(overlayHost!.hidden).toBe(true);
      expect(root.querySelector(`[data-vn-prop-pill="${propCard.id}"]`)).not.toBeNull();

      // Mode "off" hides pill and closes overlay.
      stage.setStageVisualPropsMode("off");
      expect(root.querySelector("[data-vn-beat-pills]")!.hidden).toBe(true);
    } finally {
      stage.destroy();
    }
  });
});
