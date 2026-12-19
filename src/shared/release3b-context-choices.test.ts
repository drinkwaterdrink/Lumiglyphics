import { describe, expect, test } from "bun:test";
import type { ReaderPresentation } from "./presentation-entities.js";
import { buildContextStoryChoices, toggleContextChoiceDraft } from "./scene-interactions.js";

const key = {
  chatId: "chat-1",
  assistantMessageId: "msg-1",
  swipeId: 0,
  sourceFingerprint: "fp-1",
  revision: 0,
};

function makePresentation(): ReaderPresentation {
  const entities = [
    { id: "mira", name: "Mira", kind: "npc" as const, aliases: [], firstParagraph: 0, facts: [] },
    { id: "ghost", name: "Ghost", kind: "npc" as const, aliases: [], firstParagraph: 0, facts: [] },
    { id: "ring", name: "Brass Ring", kind: "object" as const, aliases: [], firstParagraph: 0, facts: [] },
    { id: "study", name: "Captain's Study", kind: "place" as const, aliases: [], firstParagraph: 0, facts: [] },
    { id: "secret", name: "Secret Vault", kind: "place" as const, aliases: [], firstParagraph: 1, facts: [] },
  ];
  return {
    version: 1,
    snapshots: [0, 1].map((paragraphIndex) => ({
      at: { key, paragraphIndex },
      locationId: "study",
      presentEntityIds: ["mira"],
      speakerEntityId: "mira",
      drawableEntityId: "mira",
      stateByEntity: {
        mira: { presence: "present" as const },
        ghost: { presence: "absent" as const },
      },
      entities,
    })),
    documents: [
      {
        id: "letter-1",
        name: "Sealed Letter",
        kind: "letter",
        paragraphIndex: 0,
        sections: [{ paragraphIndex: 0, start: 0, end: 17, text: "Meet at midnight." }],
      },
      {
        id: "ledger-2",
        name: "Future Ledger",
        kind: "journal",
        paragraphIndex: 1,
        sections: [{ paragraphIndex: 1, start: 0, end: 11, text: "Later clue." }],
      },
    ],
  };
}

describe("Release 3B: buildContextStoryChoices", () => {
  test("prioritizes revealed documents and present NPCs without leaking future paragraphs or absent NPCs", () => {
    const presentation = makePresentation();
    const choices = buildContextStoryChoices(presentation, 0, { turnKey: key });

    expect(choices).toHaveLength(3);
    expect(choices.map((c) => c.kind)).toEqual(["document", "npc-document", "object"]);
    expect(choices[0]!.label).toBe("Examine Sealed Letter");
    expect(choices[1]!.label).toBe("Ask Mira about Sealed Letter");
    expect(choices[2]!.label).toBe("Inspect Brass Ring");

    // Future document and absent NPC never appear at paragraph 0
    const combined = choices.map((c) => `${c.label} ${c.draft}`).join(" ");
    expect(combined).not.toContain("Future Ledger");
    expect(combined).not.toContain("Ghost");
    expect(combined).not.toContain("Secret Vault");
  });

  test("suppresses stale suggestions when turnKey mismatches (swipe/revision change)", () => {
    const presentation = makePresentation();
    expect(buildContextStoryChoices(presentation, 0, { turnKey: { ...key, swipeId: 1 } })).toEqual([]);
    expect(buildContextStoryChoices(presentation, 0, { turnKey: { ...key, chatId: "other" } })).toEqual([]);
  });

  test("truncates long labels cleanly and supports empty/invalid inputs", () => {
    const presentation = makePresentation();
    presentation.documents![0]!.name = "An Extraordinarily Long Mysterious Crimson Parchment Letter";
    const choices = buildContextStoryChoices(presentation, 0);
    expect(choices[0]!.label.length).toBeLessThanOrEqual(38);
    expect(choices[0]!.label.endsWith("…")).toBe(true);
    expect(buildContextStoryChoices(undefined, 0)).toEqual([]);
    expect(buildContextStoryChoices(presentation, -1)).toEqual([]);
  });

  test("prioritizes current location ahead of distant places, suggests verified Use object, and toggles drafts without duplicates", () => {
    const presentation: ReaderPresentation = {
      version: 1,
      snapshots: [{
        at: { key, paragraphIndex: 0 },
        locationId: "p-current",
        presentEntityIds: [],
        speakerEntityId: null,
        drawableEntityId: null,
        stateByEntity: {
          "obj-key": { owner: "Mira" },
        },
        entities: [
          { id: "p-distant", name: "Distant Harbor", kind: "place", aliases: [], firstParagraph: 0, facts: [] },
          { id: "p-current", name: "Captain's Study", kind: "place", aliases: [], firstParagraph: 0, facts: [] },
          { id: "obj-key", name: "Brass Key", kind: "object", aliases: [], firstParagraph: 0, facts: [] },
        ],
      }],
      documents: [],
    };

    const choices = buildContextStoryChoices(presentation, 0, { turnKey: key });
    expect(choices.map((c) => c.id)).toEqual([
      "obj:obj-key",
      "use:obj-key",
      "place:p-current",
    ]);
    expect(choices[1]!.label).toBe("Use Brass Key");

    const inserted = toggleContextChoiceDraft("", choices[1]!.draft);
    expect(inserted).toEqual({ next: "I use Brass Key to ", active: true });
    const removed = toggleContextChoiceDraft(inserted!.next, choices[1]!.draft);
    expect(removed).toEqual({ next: "", active: false });
  });
});
