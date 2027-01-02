import { describe, expect, test } from "bun:test";
import { arrivalSwipe, expectedLibraryState, libraryArrival } from "../../backend/core/fixtures/blueprint-library.js";
import { projectScene } from "./replay.js";
import { SceneTurnSchema, type SceneAudience, type SceneChange } from "./schema.js";

const makeTurn = (id: string, message: string, swipeId = 0) => ({
  id, version: 1 as const, parentId: null, paragraphCount: libraryArrival.length,
  turn: { chatId: "library", assistantMessageId: message, swipeId, sourceFingerprint: "library-" + id, revision: 0 },
});
const arrival = makeTurn("arrival", "m1");
const alternate = makeTurn("alternate", "m1", 1);
const returned = { ...makeTurn("return", "m2"), parentId: arrival.id };
const beat = (record: Pick<typeof arrival, "id" | "turn">, paragraphIndex: number) => ({
  turn: record.turn, ancestryId: record.id, sceneId: "library", beatId: "beat-" + paragraphIndex, paragraphIndex,
});
function event(
  record: Pick<typeof arrival, "id" | "turn">, id: string, paragraph: number, change: SceneChange,
  options: { audience?: SceneAudience[]; reveal?: ReturnType<typeof beat>; time?: "present" | "flashback" } = {},
) {
  return {
    id, change,
    evidence: {
      id, at: beat(record, paragraph), source: "prose" as const, certainty: "confirmed" as const,
      time: options.time ?? "present", audience: options.audience ?? ["reader", "visual"],
      ...(options.reveal ? { revealAt: options.reveal } : {}),
    },
  };
}

function libraryRecords() {
  const uniform = (record: Pick<typeof arrival, "id" | "turn">) => [
    event(record, "shirt", 0, { op: "wear", actor: "Aleister", layer: "shirt", garment: "damp school shirt" }),
    event(record, "blazer", 0, { op: "wear", actor: "Aleister", layer: "jacket", garment: "blazer" }),
    event(record, "pane", 0, { op: "condition", entity: "window", key: "damage", value: "broken" }),
    event(record, "remove", 1, { op: "remove", actor: "Aleister", layer: "jacket", garment: "blazer" }),
  ];
  const main = SceneTurnSchema.parse({
    ...arrival,
    events: [
      ...uniform(arrival),
      event(arrival, "hand-off", 1, { op: "transfer", item: "letter", from: "Aleister", to: "Mira" }),
      event(arrival, "guard", 2, { op: "presence", actor: "guard", status: "nearby" }, { audience: ["reader"] }),
    ],
  });
  const swipe = SceneTurnSchema.parse({
    ...alternate,
    events: [
      ...uniform(alternate),
      event(alternate, "retained", 1, { op: "place", entity: "letter", relation: "in", anchor: "Aleister's bag" }),
    ],
  });
  const sequel = SceneTurnSchema.parse({
    ...returned,
    events: [
      event(returned, "flashback", 0, { op: "condition", entity: "window", key: "damage", value: "intact" }, { time: "flashback" }),
      event(returned, "letter", 0, { op: "condition", entity: "letter", key: "contents", value: "Meet me at dawn" },
        { audience: ["reader"], reveal: beat(returned, 2) }),
    ],
  });
  return new Map([main, swipe, sequel].map(record => [record.id, record]));
}

describe("offline scene state", () => {
  test("replays the library return without importing sibling or flashback state", () => {
    expect(libraryArrival[1]).toContain("hands the sealed letter");
    expect(arrivalSwipe[1]).toContain("keeps the sealed letter");
    const records = libraryRecords();
    const arrivalView = projectScene(records, beat(arrival, 0), "reader")!;
    expect(arrivalView.wardrobe.get("Aleister")?.get("jacket")).toBe("blazer");
    expect(arrivalView.itemHolders.has("letter")).toBe(false);
    const returnedView = projectScene(records, beatForReturn(0), "reader")!;
    expect(returnedView.wardrobe.get("Aleister")?.get("shirt")).toBe(expectedLibraryState.transfer.worn);
    expect(returnedView.wardrobe.get("Aleister")?.has("jacket")).toBe(false);
    expect(returnedView.itemHolders.get("letter")).toBe(expectedLibraryState.transfer.letterHolder);
    expect(returnedView.conditions.get("window")?.get("damage")).toBe(expectedLibraryState.transfer.pane);
    const sibling = projectScene(records, beat(alternate, 3), "reader")!;
    expect(sibling.itemHolders.has("letter")).toBe(false);
    expect(sibling.placements.get("letter")?.get("in")).toBe("Aleister's bag");
    expect(projectScene(records, beatForReturn(0), "reader")).toEqual(returnedView);
  });

  test("filters evidence by audience and reveal beat, including after rewind", () => {
    const records = libraryRecords();
    expect(projectScene(records, beatForReturn(1), "reader")?.conditions.get("letter")).toBeUndefined();
    expect(projectScene(records, beatForReturn(2), "reader")?.conditions.get("letter")?.get("contents")).toBe("Meet me at dawn");
    expect(projectScene(records, beatForReturn(2), "visual")?.conditions.get("letter")).toBeUndefined();
    expect(projectScene(records, beatForReturn(2), "visual")?.presence.has("guard")).toBe(false);
    expect(projectScene(records, beatForReturn(0), "reader")?.conditions.get("letter")).toBeUndefined();
  });

  test("rejects stale cursors, missing ancestors, cycles and conflicting scopes", () => {
    const records = libraryRecords();
    const current = beatForReturn(0);
    expect(projectScene(records, { ...current, turn: { ...current.turn, revision: 1 } }, "reader")).toBeNull();
    expect(projectScene(records, { ...current, paragraphIndex: 4 }, "reader")).toBeNull();
    const origin = records.get(arrival.id)!;
    records.delete(arrival.id);
    expect(projectScene(records, current, "reader")).toBeNull();
    records.set(arrival.id, { ...origin, parentId: returned.id });
    expect(projectScene(records, current, "reader")).toBeNull();
    const wrongScope = { ...origin, events: [event(alternate, "other", 0, { op: "presence", actor: "guard", status: "nearby" })] };
    expect(SceneTurnSchema.safeParse(wrongScope).success).toBe(false);
    expect(SceneTurnSchema.safeParse({ ...origin, version: 2 }).success).toBe(false);
    expect(SceneTurnSchema.safeParse({ ...origin, events: [origin.events[0], origin.events[0]] }).success).toBe(false);
  });
});

function beatForReturn(paragraphIndex: number) {
  return beat(returned, paragraphIndex);
}
