import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { FakeDocument, FakeEvent, FakeNode, installFakeDocument } from "./stage-test-dom.js";
import { VnStage } from "./vn-stage.js";

describe("Phase 3: Native VN Stage Preset Mechanics (Thought Peek, Fate Badge, Sage Popover)", () => {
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

  test("renders Mind-Peek pill & Fate badge on matching beat, toggles private thought popover, and hides peeks in hidden mode", () => {
    const { stage } = createStage();
    try {
      stage.setCharacterThoughtsMode("peek");
      stage.loadTurn({
        mode: "standard",
        paragraphs: [
          { id: "p0", text: "You cross the Lake Mobius archive threshold.", speaker: "Valentina Vasconcelos" },
          { id: "p1", text: "She taps the glass quietly.", speaker: "Valentina Vasconcelos" },
        ],
        choices: [],
        initialParagraphIndex: 0,
      });
      stage.setTurnPanels([], "chat1:m1:0:fp1");
      stage.setPresetMechanics({
        thoughtPeeks: [
          { paragraphIndex: 0, character: "Valentina Vasconcelos", color: "#CC79A7", text: "Nineteen sixty-nine again." },
        ],
        fateOutcomes: [
          { paragraphIndex: 0, odds: 75, roll: 20, passed: true },
        ],
      });

      const root = (stage as unknown as { themeRoot: FakeNode }).themeRoot;
      const thoughtPill = root.querySelector("[data-vn-thought-pill]") as FakeNode | null;
      const fatePill = root.querySelector("[data-vn-fate-pill]") as FakeNode | null;
      expect(thoughtPill).not.toBeNull();
      expect(thoughtPill!.textContent).toContain("Valentina Vasconcelos");
      expect(fatePill).not.toBeNull();
      expect(fatePill!.textContent).toContain("75% — Passed");

      // Click pill to open private thought popover
      thoughtPill!.dispatchEvent(new FakeEvent("click"));
      const pop = root.querySelector("[data-vn-thought-popover]") as FakeNode | null;
      expect(pop).not.toBeNull();
      expect(pop!.textContent).toContain("Nineteen sixty-nine again.");

      // Switching characterThoughtsMode to "hidden" removes pill and popover
      stage.setCharacterThoughtsMode("hidden");
      expect(root.querySelector("[data-vn-thought-pill]")).toBeNull();
      expect(root.querySelector("[data-vn-thought-popover]")).toBeNull();
      // Fate badge remains visible
      expect(root.querySelector("[data-vn-fate-pill]")).not.toBeNull();
    } finally {
      stage.destroy();
    }
  });

  test("renders interactive animated dice roll stage for Vexa rolls and dismisses cleanly on tap", () => {
    const { stage } = createStage();
    try {
      stage.loadTurn({
        mode: "standard",
        paragraphs: [
          { id: "p0", text: "She watches you reach for the latch.", speaker: "Mara" },
        ],
        choices: [],
        initialParagraphIndex: 0,
      });
      stage.setTurnPanels([], "chat1:m2:0:fp2");
      stage.setPresetMechanics({
        fateOutcomes: [
          {
            paragraphIndex: 0,
            odds: 40,
            roll: 17,
            modifier: 2,
            total: 19,
            dc: 15,
            die: "d20",
            label: "Persuasion",
            tier: "success",
            passed: true,
            source: "vexa_roll",
            note: "Her guard softens slightly.",
          },
        ],
      });

      const root = (stage as unknown as { themeRoot: FakeNode }).themeRoot;
      const fatePill = root.querySelector("[data-vn-fate-pill]") as FakeNode | null;
      expect(fatePill).not.toBeNull();
      expect(fatePill!.textContent).toContain("Persuasion");
      expect(fatePill!.textContent).toContain("d20 (19 vs DC 15)");

      // Tapping the pill opens the animated dice stage card
      fatePill!.dispatchEvent(new FakeEvent("click"));
      const diceStage = root.querySelector("[data-vn-dice-stage]") as FakeNode | null;
      expect(diceStage).not.toBeNull();
      expect(diceStage!.getAttribute("data-vn-dice-tier")).toBe("success");
      expect(diceStage!.textContent).toContain("SUCCESS");
      expect(diceStage!.textContent).toContain("d20: 17 + 2 = 19 vs DC 15");
      expect(diceStage!.textContent).toContain("Her guard softens slightly.");

      // Clicking the dice stage dismisses it
      diceStage!.dispatchEvent(new FakeEvent("click"));
      expect(root.querySelector("[data-vn-dice-stage]")).toBeNull();
    } finally {
      stage.destroy();
    }
  });

  test("renders Beat Prop Chip for turn documents without inline docEntityIds word highlighting", () => {
    const { stage } = createStage();
    try {
      stage.setStoryDna({
        locations: {},
        items: {},
        documents: {
          "doc-letter-1": {
            id: "doc-letter-1",
            name: "Returner Estate Letter",
            kind: "letter",
            composedContent: "Present the brass disc at Vault #03.",
            composedByAi: true,
            seenInSwipes: ["m1::0"],
            updatedAt: 1,
          },
        },
        thoughtCabinet: [],
        loreEvents: [],
        revision: 1,
      } as any);
      stage.loadTurn({
        mode: "standard",
        paragraphs: [
          { id: "p0", text: "She passes the folded parchment letter across the desk.", speaker: "Valentina Vasconcelos" },
        ],
        choices: [],
        initialParagraphIndex: 0,
        presentation: {
          version: 2,
          key: { chatId: "chat1", assistantMessageId: "m1", swipeId: 0, sourceFingerprint: "fp123456", revision: 0 },
          paragraphCount: 1,
          availableThrough: 0,
          entities: [
            {
              id: "doc-letter-1",
              name: "Returner Estate Letter",
              kind: "object",
              aliases: ["letter", "folded parchment"],
              firstParagraph: 0,
              facts: [],
            },
          ],
          baseline: {},
          changes: [],
          beats: [{ paragraphIndex: 0, locationId: null, drawableEntityId: null, speakerEntityId: null }],
          documents: [
            {
              id: "doc-letter-1",
              name: "Returner Estate Letter",
              kind: "letter",
              aliases: ["letter", "folded parchment"],
              paragraphIndex: 0,
              observations: [{ paragraphIndex: 0, evidence: "folded parchment letter" }],
              sections: [],
            },
          ],
        },
      } as any);

      const root = (stage as unknown as { themeRoot: FakeNode }).themeRoot;
      const docPill = root.querySelector("[data-vn-doc-pill]") as FakeNode | null;
      expect(docPill).not.toBeNull();
      expect(docPill!.textContent).toContain("Returner Estate Letter");
      expect(docPill!.title).toContain("Read");

      // Prose should not wrap "letter" or "folded parchment" in inline entity boxes
      const textWrap = (stage as unknown as { dialogueText: FakeNode }).dialogueText;
      expect(textWrap).not.toBeNull();
      expect(textWrap.innerHTML).not.toContain('data-vn-entity="doc-letter-1"');
      expect(root.querySelector('[data-vn-entity="doc-letter-1"]')).toBeNull();
    } finally {
      stage.destroy();
    }
  });

  test("clicking blueprint trigger in location header opens floorplan drawer and survives patchLore", () => {
    const { stage } = createStage();
    try {
      stage.setAtlasMiniMapEnabled(true);
      stage.setStoryDna({
        locations: {},
        items: {},
        atlasMaps: {
          safehouse: {
            id: "safehouse",
            name: "Harbor Safe House",
            activeLevel: 0,
            levels: [{ z: 0, name: "Ground Floor" }],
            activeRoomId: "study",
            rooms: [
              {
                id: "study",
                name: "Study",
                dim: "15x10x4m",
                bbox: [0, 0, 15, 10],
                level: 0,
                features: ["oak desk"],
                adj: ["E:hall"],
                occupants: [],
                exits: [{ direction: "E", targetId: "hall" }],
              },
              {
                id: "hall",
                name: "Hallway",
                dim: "10x5x4m",
                bbox: [15, 0, 25, 5],
                level: 0,
                features: [],
                adj: ["W:study"],
                occupants: [],
                exits: [{ direction: "W", targetId: "study" }],
              },
            ],
            updatedAt: 1,
          },
        },
        revision: 1,
      } as any);
      stage.loadTurn({
        mode: "standard",
        paragraphs: [
          { id: "p0", text: "Rain taps against the study glass.", speaker: "Mara" },
        ],
        choices: [],
        initialParagraphIndex: 0,
        presentation: {
          version: 2,
          key: { chatId: "chat1", assistantMessageId: "m3", swipeId: 0, sourceFingerprint: "fp123456", revision: 0 },
          paragraphCount: 1,
          availableThrough: 0,
          entities: [
            { id: "loc-study", name: "Harbor Safe House → Study", kind: "place", aliases: ["Study"], firstParagraph: 0, facts: [] },
          ],
          baseline: {},
          changes: [],
          beats: [{ paragraphIndex: 0, locationId: "loc-study", drawableEntityId: null, speakerEntityId: null }],
        },
      } as any);

      // Re-run patchTurnLore to simulate late Split-Horizon lore arrival
      stage.patchTurnLore({
        presentation: {
          version: 2,
          key: { chatId: "chat1", assistantMessageId: "m3", swipeId: 0, sourceFingerprint: "fp123456", revision: 0 },
          paragraphCount: 1,
          availableThrough: 0,
          entities: [
            { id: "loc-study", name: "Harbor Safe House → Study", kind: "place", aliases: ["Study"], firstParagraph: 0, facts: [] },
          ],
          baseline: {},
          changes: [],
          beats: [{ paragraphIndex: 0, locationId: "loc-study", drawableEntityId: null, speakerEntityId: null }],
        },
      } as any);

      const root = (stage as unknown as { themeRoot: FakeNode }).themeRoot;
      const sceneSpan = root.querySelector("[data-vn-caption-scene]") as FakeNode | null;
      expect(sceneSpan).not.toBeNull();
      expect(sceneSpan!.getAttribute("data-vn-blueprint-trigger")).toBe("true");
      expect(sceneSpan!.title).toContain("floorplan");

      sceneSpan!.dispatchEvent(new FakeEvent("click"));
      const drawer = root.querySelector("[data-vn-blueprint-drawer]") as FakeNode | null;
      expect(drawer).not.toBeNull();
      expect(drawer!.textContent).toContain("Harbor Safe House");
    } finally {
      stage.destroy();
    }
  });

  test("renders inventory pill and overlay, applies preset rim tint and ambient weather, and respects synergy toggles", () => {
    const { stage } = createStage();
    try {
      stage.loadTurn({
        mode: "standard",
        paragraphs: [{ id: "p0", text: "You check your coat pockets.", speaker: "Narrator" }],
        choices: [],
        initialParagraphIndex: 0,
      });
      stage.setTurnPanels([], "chat1:m4:0:fp4");
      stage.setPresetMechanics({
        atmosphereHint: {
          weather: "Heavy rain",
          ambientEffect: "rain",
          lighting: "Warm amber lantern",
          rimTint: "#f5b971",
        },
        inventorySnapshot: {
          items: ["Brass key", "Vault disc"],
          titles: ["Returner Heir"],
          status: ["Cold hands"],
          wealth: "Struggling",
        },
      });

      const root = (stage as unknown as { themeRoot: FakeNode }).themeRoot;
      const vnRoot = (stage as unknown as { root: FakeNode }).root;
      expect(vnRoot.style.getPropertyValue("--vn-scene-rim-tint")).toBe("#f5b971");
      expect(stage.getCurrentAmbient()).toBe("rain");

      const invPill = root.querySelector("[data-vn-inventory-pill]") as FakeNode | null;
      expect(invPill).not.toBeNull();
      expect(invPill!.textContent).toContain("Struggling (2)");

      invPill!.dispatchEvent(new FakeEvent("click"));
      const overlay = root.querySelector("[data-vn-inventory-overlay]") as FakeNode | null;
      expect(overlay).not.toBeNull();
      expect(overlay!.textContent).toContain("Vault disc");
      expect(overlay!.textContent).toContain("Cold hands");
      expect(overlay!.textContent).toContain("Returner Heir");

      stage.setStageInventoryPillEnabled(false);
      expect(root.querySelector("[data-vn-inventory-pill]")).toBeNull();
      expect(root.querySelector("[data-vn-inventory-overlay]")).toBeNull();

      stage.setWorldWeatherLightingSynergyEnabled(false);
      expect(stage.getCurrentAmbient()).toBeNull();
      expect(vnRoot.style.getPropertyValue("--vn-scene-rim-tint")).toBe("");
    } finally {
      stage.destroy();
    }
  });

  test("renders custom icon on ThoughtPeek pill (e.g. 🐻 Stella commentary)", () => {
    const { stage } = createStage();
    try {
      stage.setCharacterThoughtsMode("peek");
      stage.loadTurn({
        mode: "standard",
        paragraphs: [{ id: "p0", text: "She grins over the ledger.", speaker: "Maren" }],
        choices: [],
        initialParagraphIndex: 0,
      });
      stage.setTurnPanels([], "chat1:m5:0:fp5");
      stage.setPresetMechanics({
        thoughtPeeks: [
          { paragraphIndex: 0, character: "Stella", color: "#FF69B4", icon: "🐻", text: "Hot mess express." },
        ],
      });

      const root = (stage as unknown as { themeRoot: FakeNode }).themeRoot;
      const pill = root.querySelector("[data-vn-thought-pill]") as FakeNode | null;
      expect(pill).not.toBeNull();
      expect(pill!.textContent).toBe("🐻 Stella");
    } finally {
      stage.destroy();
    }
  });
});
