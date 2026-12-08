import { describe, expect, it } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { audioStorageFor } from "./audio-catalog.js";
import { projectTurnPresentation } from "./entity-projection.js";
import { buildOutboundDramaticBrief, structuredJsonParametersFor } from "./planner.js";
import { saveCorrectedAppearance, safeSegment } from "./storage.js";
import { filterStoryDnaForActiveBranch } from "./story-dna-projection.js";
import type { TurnPlan } from "../../shared/contracts.js";
import { swipeTurnTag } from "../../shared/character-dna.js";
import type { StoryDNASet } from "../../shared/story-dna.js";
import { normalizeStoryDocuments } from "../../shared/story-documents.js";

describe("Phase 1 regression suite", () => {
  it("structuredJsonParametersFor never sets thinkingBudget: 0 on Gemini 2.5 Pro and respects non-off reasoning", () => {
    const proOff = structuredJsonParametersFor(
      { id: "c1", provider: "google", model: "gemini-2.5-pro" },
      16000,
      undefined,
      "off",
    );
    expect(proOff.responseMimeType).toBe("application/json");
    expect(proOff.thinkingConfig).toBeUndefined();

    const flashOff = structuredJsonParametersFor(
      { id: "c2", provider: "google", model: "gemini-2.5-flash" },
      16000,
      undefined,
      "off",
    );
    expect(flashOff.thinkingConfig).toEqual({ thinkingBudget: 0 });

    const flashMedium = structuredJsonParametersFor(
      { id: "c2", provider: "google", model: "gemini-2.5-flash" },
      16000,
      undefined,
      "medium",
    );
    expect(flashMedium.thinkingConfig).toBeUndefined();
  });

  it("filterStoryDnaForActiveBranch keeps status:'knows' NPC beliefs visible to buildOutboundDramaticBrief", () => {
    const key = { chatId: "c1", assistantMessageId: "m1", swipeId: 0, sourceFingerprint: "fp12345678", revision: 0 };
    const set: StoryDNASet = {
      locations: {},
      items: {},
      revision: 1,
      loreEvents: [
        {
          key,
          paragraphIndex: 0,
          npcBeliefs: [{ npc: "Mira", topic: "lantern", belief: "The eastern lantern is lit", status: "knows" }],
          threadUpdates: [],
          wardrobeDeltas: [],
        },
      ],
    };
    const filtered = filterStoryDnaForActiveBranch(set, new Set([swipeTurnTag("m1", 0)]));
    expect(filtered.npcBeliefs?.Mira?.[0]?.knowsSecret).toBe(false);
    expect(filtered.npcBeliefs?.Mira?.[0]?.knowledgeStatus).toBe("knows");

    const brief = buildOutboundDramaticBrief({ storyDNASet: filtered, activeCast: ["Mira"] });
    expect(brief).toContain("Mira (lantern: The eastern lantern is lit)");
  });

  it("projectTurnPresentation does not leak later-paragraph document sections at introduction paragraph", () => {
    const key = { chatId: "c1", assistantMessageId: "m1", swipeId: 0, sourceFingerprint: "fp12345678", revision: 0 };
    const plan = {
      key,
      createdAt: "2026-12-07T00:00:00Z",
      paragraphs: [
        { index: 0, sourceIndex: 0, text: 'Mira hands you a sealed letter reading "A folded parchment."' },
        { index: 1, sourceIndex: 1, text: "She waits quietly." },
        { index: 2, sourceIndex: 2, text: 'You break the seal and read: "SECRET_REVEAL_TOKEN."' },
      ],
      paragraphSpeakers: ["Mira", "Mira", "Mira"],
      scenes: [
        {
          startParagraph: 0,
          cast: ["Mira"],
          environment: { location: "Observatory", description: "Stone observatory." },
        },
      ],
      visualCues: [],
      continuityDeltas: [],
      initialContinuity: { revision: 0, characters: { Mira: { present: true, appearance: { eyes: "blue" }, wardrobe: {}, pose: null, expression: null, props: [] } }, facts: {} },
      storyDocuments: normalizeStoryDocuments(
        [
          {
            name: "sealed letter",
            kind: "letter",
            paragraphIndex: 0,
            visualDetails: "wax-sealed parchment",
            sections: [
              { paragraphIndex: 0, text: "A folded parchment.", evidence: 'Mira hands you a sealed letter reading "A folded parchment."' },
              { paragraphIndex: 2, text: "SECRET_REVEAL_TOKEN.", evidence: 'You break the seal and read: "SECRET_REVEAL_TOKEN."' },
            ],
          },
        ],
        [
          { text: 'Mira hands you a sealed letter reading "A folded parchment."' },
          { text: "She waits quietly." },
          { text: 'You break the seal and read: "SECRET_REVEAL_TOKEN."' },
        ],
      ),
    } as unknown as TurnPlan;

    const presentation = projectTurnPresentation(plan);
    const doc = presentation?.entities.find((e) => e.name === "sealed letter");
    expect(doc).toBeDefined();
    const p0Facts = doc!.facts.filter((f) => f.revealedAt?.paragraphIndex === 0).map((f) => f.value).join(" ");
    expect(p0Facts).not.toContain("SECRET_REVEAL_TOKEN");
    expect(p0Facts).toContain("A folded parchment.");
  });

  it("safeSegment neutralizes dot segments and saveCorrectedAppearance skips reversible CastArt setups", async () => {
    expect(safeSegment(".")).not.toBe(".");
    expect(safeSegment("..")).not.toBe("..");

    const store = new Map<string, unknown>([
      ["chats/c1/characters.json", { Alice: "silver hair" }],
      ["chats/c1/cast-art.json", { version: 1, setups: { Bob: { character: "Bob", appearance: "reversible setup" } } }],
    ]);
    const spindle = {
      userStorage: {
        getJson: async (path: string, opts?: { fallback?: unknown }) => (store.has(path) ? structuredClone(store.get(path)) : opts?.fallback),
        setJson: async (path: string, value: unknown) => {
          store.set(path, structuredClone(value));
        },
      },
    } as unknown as SpindleAPI;

    await saveCorrectedAppearance(spindle, "c1", "Alice", "silver hair, blue eyes", "u1");
    const savedRoster = store.get("chats/c1/characters.json") as Record<string, string>;
    expect(savedRoster.Alice).toBe("silver hair, blue eyes");
    expect(savedRoster.Bob).toBeUndefined();
  });

  it("audioStorageFor passes userId as a string to userStorage.list and readBinary", async () => {
    const calls: Array<{ method: string; arg2: unknown }> = [];
    const spindle = {
      userStorage: {
        list: async (_prefix: string, userId?: string) => {
          calls.push({ method: "list", arg2: userId });
          return [];
        },
        readBinary: async (_path: string, userId?: string) => {
          calls.push({ method: "readBinary", arg2: userId });
          return new Uint8Array();
        },
      },
      storage: { list: async () => [], readBinary: async () => new Uint8Array() },
    } as unknown as SpindleAPI;

    const audioStore = audioStorageFor(spindle, "user-42");
    await audioStore.list("audio");
    await audioStore.readBinary("audio/theme.mp3");
    expect(calls).toEqual([
      { method: "list", arg2: "user-42" },
      { method: "readBinary", arg2: "user-42" },
    ]);
  });
});
