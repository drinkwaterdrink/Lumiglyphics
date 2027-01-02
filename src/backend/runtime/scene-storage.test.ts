import { expect, test } from "bun:test";
import { publishSceneTurn, readPublishedScene } from "./scene-storage.js";
import type { SceneTurn } from "../../shared/scene-intelligence/schema.js";

const scope = { userId: "reader", chatId: "library" };
function turn(id: string, parentId: string | null = null): SceneTurn {
  return {
    id, version: 1, parentId, paragraphCount: 1, events: [],
    turn: { chatId: scope.chatId, assistantMessageId: id, swipeId: 0, sourceFingerprint: "library-" + id, revision: 0 },
  };
}
function fixture() {
  const records = new Map<string, SceneTurn>();
  const state = { manifest: null as unknown, failManifest: false, failRecord: false, afterWrite: () => {} };
  const store = {
    async readManifest() { return state.manifest; },
    async readRecord(_scope: typeof scope, id: string) { return records.get(id) ?? null; },
    async writeRecord(_scope: typeof scope, record: SceneTurn) {
      if (state.failRecord) throw new Error("quota");
      records.set(record.id, record);
      state.afterWrite();
    },
    async replaceManifest(_scope: typeof scope, manifest: unknown) {
      if (state.failManifest) throw new Error("quota");
      state.manifest = manifest;
    },
  };
  return { store, records, state };
}

test("quota failure preserves the last manifest and retry reuses the immutable record", async () => {
  const { store, records, state } = fixture();
  await publishSceneTurn(store, scope, turn("original"), 0, () => true);
  state.failRecord = true;
  await expect(publishSceneTurn(store, scope, turn("child", "original"), 1, () => true)).rejects.toThrow("quota");
  expect(records.has("child")).toBe(false);
  expect(state.manifest).toEqual({ version: 1, headId: "original", revision: 1 });
  state.failRecord = false;
  state.failManifest = true;
  await expect(publishSceneTurn(store, scope, turn("child", "original"), 1, () => true)).rejects.toThrow("quota");
  const staged = records.get("child");
  expect(staged).toBeDefined();
  expect(state.manifest).toEqual({ version: 1, headId: "original", revision: 1 });
  state.failManifest = false;
  expect(await publishSceneTurn(store, scope, turn("child", "original"), 1, () => true)).toBe(true);
  expect(records.get("child")).toBe(staged);
  expect(state.manifest).toEqual({ version: 1, headId: "child", revision: 2 });
});

test("stale intake after writing and concurrent branches cannot overwrite a newer pointer", async () => {
  const { store, records, state } = fixture();
  await publishSceneTurn(store, scope, turn("original"), 0, () => true);
  let current = true;
  state.afterWrite = () => { current = false; };
  expect(await publishSceneTurn(store, scope, turn("late", "original"), 1, () => current)).toBe(false);
  expect(state.manifest).toEqual({ version: 1, headId: "original", revision: 1 });
  const results = await Promise.all([
    publishSceneTurn(store, scope, turn("left", "original"), 1, () => true),
    publishSceneTurn(store, scope, turn("right", "original"), 1, () => true),
  ]);
  expect(results).toEqual([true, false]);
  expect(records.has("original")).toBe(true);
  expect(records.has("right")).toBe(false);
  expect(state.manifest).toEqual({ version: 1, headId: "left", revision: 2 });
});

test("reads only the published revision and excludes prior sibling records", async () => {
  const { store, records } = fixture();
  const root = turn("root");
  function fork(id: string, swipeId: number, place: string): SceneTurn {
    const value = turn(id, root.id);
    value.turn = { ...value.turn, assistantMessageId: "swipe", swipeId };
    value.events.push({
      id: "move",
      change: { op: "condition", entity: "scene", key: "location", value: place },
      evidence: {
        id: "place",
        at: { turn: value.turn, ancestryId: id, paragraphIndex: 0, sceneId: "scene", beatId: "beat" },
        source: "prose", certainty: "confirmed", time: "present", audience: ["reader"],
      },
    });
    return value;
  }
  const left = fork("left", 0, "Library");
  const right = fork("right", 1, "Courtyard");
  await publishSceneTurn(store, scope, root, 0, () => true);
  await publishSceneTurn(store, scope, left, 1, () => true);
  await publishSceneTurn(store, scope, right, 2, () => true);

  const cursor = { turn: right.turn, ancestryId: right.id, paragraphIndex: 0 };
  const visible = await readPublishedScene(store, scope, cursor, "reader", () => true);
  expect(visible?.conditions.get("scene")?.get("location")).toBe("Courtyard");
  const visual = await readPublishedScene(store, scope, cursor, "visual", () => true);
  expect(visual?.conditions.size).toBe(0);
  expect(await readPublishedScene(store, scope, { ...cursor, turn: left.turn, ancestryId: left.id }, "reader", () => true)).toBeNull();
  expect(records.has(left.id)).toBe(true);
});

test("discard an in-flight snapshot after pointer replacement, quota error, or ancestry corruption", async () => {
  const { store, state, records } = fixture();
  const head = turn("head", "root");
  await publishSceneTurn(store, scope, turn("root"), 0, () => true);
  await publishSceneTurn(store, scope, head, 1, () => true);
  const cursor = { turn: head.turn, ancestryId: head.id, paragraphIndex: 0 };
  const changedDuringRead = {
    ...store,
    async readRecord(recordScope: typeof scope, id: string) {
      const result = await store.readRecord(recordScope, id);
      state.manifest = { version: 1, revision: 3, headId: "head" };
      return result;
    },
  };
  expect(await readPublishedScene(changedDuringRead, scope, cursor, "reader", () => true)).toBeNull();
  const quotaFailure = { ...store, async readRecord() { throw new Error("quota"); } };
  expect(await readPublishedScene(quotaFailure, scope, cursor, "reader", () => true)).toBeNull();
  records.delete("root");
  expect(await readPublishedScene(store, scope, cursor, "reader", () => true)).toBeNull();
});
