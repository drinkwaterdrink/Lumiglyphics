import { expect, test } from "bun:test";
import { publishSceneTurn } from "./scene-storage.js";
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
