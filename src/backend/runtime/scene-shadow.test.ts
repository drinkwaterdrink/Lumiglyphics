import { expect, test } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { TurnPlanSchema } from "../../shared/contracts.js";
import { selectPresentationSnapshot } from "../../shared/presentation-selectors.js";
import { libraryArrival } from "../core/fixtures/blueprint-library.js";
import { projectTurnPresentation } from "./entity-projection.js";
import { compareSavedReaderScene } from "./scene-shadow.js";
import { readSavedSceneProjection } from "./scene-read-through.js";
import { turnPath } from "./storage.js";

const key = { chatId: "library", assistantMessageId: "arrival", swipeId: 0, sourceFingerprint: "library-arrival", revision: 0 };

function scene(startParagraph: number, location: string, priorSceneId: string | null = null) {
  return {
    sceneId: "scene-" + startParagraph, revision: 0, startParagraph, priorSceneId,
    environment: { location, description: "Rain outside" },
    continuity: { revision: 0, characters: {}, facts: {} },
    basePrompt: "Rain", compositionLock: "Hold",
    cameraLock: { framing: "wide", angle: "level", perspective: "third person", subjectAnchor: "center", horizon: "level", safeDialogueRegion: "bottom", aspectRatio: "16:9" },
  };
}

function fixture() {
  const plan = TurnPlanSchema.parse({
    schemaVersion: 1, key,
    paragraphs: libraryArrival.map((text, index) => ({ index, sourceIndex: index, text })),
    paragraphSpeakers: [null, null, "guard", null],
    scenes: [{ ...scene(0, "Library"), cast: ["Aleister"] }, scene(3, "Courtyard", "scene-0")],
    initialContinuity: { revision: 0, characters: {}, facts: {} },
    terminalContinuity: { revision: 0, characters: {}, facts: {} },
    planningStatus: "planned", createdAt: "2027-01-02T00:00:00.000Z",
  });
  const saved = { schemaVersion: 1, status: "ready", speaker: "Narrator", plan, jobs: [], presentation: undefined as unknown };
  const reads: Array<{ path: string; userId?: string }> = [];
  let afterRead = () => {};
  const spindle = {
    userStorage: {
      async getJson(path: string, options: { userId?: string }) {
        reads.push({ path, ...(options.userId ? { userId: options.userId } : {}) });
        afterRead();
        return structuredClone(saved);
      },
      async setJson() { throw new Error("A shadow check must not write"); },
    },
  } as unknown as SpindleAPI;
  return { spindle, saved, reads, onRead: (callback: () => void) => { afterRead = callback; } };
}

test("reads a legacy turn locally and compares both sides of the courtyard cut", async () => {
  const { spindle, saved, reads } = fixture();
  expect(await compareSavedReaderScene(spindle, "reader", key, 0, () => true)).toEqual({ status: "compared", location: "match", visibleCast: "match" });
  expect(await compareSavedReaderScene(spindle, "reader", key, 3, () => true)).toEqual({ status: "compared", location: "match", visibleCast: "match" });
  expect(await compareSavedReaderScene(spindle, "reader", key, 1, () => true)).toEqual({ status: "compared", location: "match", visibleCast: "match" });
  expect(saved.presentation).toBeUndefined();
  expect(reads).toEqual(Array.from({ length: 3 }, () => ({
    path: turnPath(key.chatId, key.assistantMessageId, key.swipeId), userId: "reader",
  })));
});

test("reports an in-scope saved projection discrepancy without returning the place names", async () => {
  const { spindle, saved } = fixture();
  const presentation = projectTurnPresentation(saved.plan)!;
  presentation.beats[3]!.locationId = presentation.beats[0]!.locationId;
  saved.presentation = presentation;
  expect(await compareSavedReaderScene(spindle, "reader", key, 3, () => true))
    .toEqual({ status: "compared", location: "different", visibleCast: "match" });
  expect(await compareSavedReaderScene(spindle, "reader", key, 0, () => true))
    .toEqual({ status: "compared", location: "match", visibleCast: "match" });
});

test("preserves unsupported saved presentations and refuses stale scopes, including after a read", async () => {
  const { spindle, saved, reads, onRead } = fixture();
  saved.presentation = { version: 99, saved: "keep" };
  const compare = (candidate = key, paragraph = 0, current = () => true) =>
    compareSavedReaderScene(spindle, "reader", candidate, paragraph, current);
  expect(await compare()).toEqual({ status: "unavailable", reason: "presentation" });
  expect(saved.presentation).toEqual({ version: 99, saved: "keep" });
  expect(await compare({ ...key, swipeId: 1 })).toEqual({ status: "unavailable", reason: "scope" });
  expect(await compare(key, 4)).toEqual({ status: "unavailable", reason: "cursor" });
  expect(await compare(key, -1)).toEqual({ status: "unavailable", reason: "cursor" });
  expect(reads).toHaveLength(3);
  let current = true;
  onRead(() => { current = false; });
  expect(await compare(key, 0, () => current)).toEqual({ status: "unavailable", reason: "scope" });
});

test("refuses a cursor beyond the evidence budget while preserving earlier comparisons", async () => {
  const { spindle, saved } = fixture();
  saved.plan.paragraphs = Array.from({ length: 33 }, (_, index) => ({ index, sourceIndex: index, text: "Rain." }));
  saved.plan.scenes = Array.from({ length: 33 }, (_, index) =>
    ({ ...saved.plan.scenes[0]!, cast: [], startParagraph: index, sceneId: "scene-" + index, priorSceneId: index ? "scene-" + (index - 1) : null }));
  expect(await compareSavedReaderScene(spindle, "reader", key, 31, () => true))
    .toEqual({ status: "compared", location: "match", visibleCast: "match" });
  expect(await compareSavedReaderScene(spindle, "reader", key, 32, () => true))
    .toEqual({ status: "unavailable", reason: "event-limit" });
});

test("detects a saved cast mismatch when an offstage speaker is incorrectly marked visible", async () => {
  const { spindle, saved } = fixture();
  const presentation = projectTurnPresentation(saved.plan)!;
  const guard = presentation.entities.find(entity => entity.name === "guard")!;
  expect(guard).toBeDefined();
  presentation.changes.push({ entityId: guard.id, paragraphIndex: 2, changes: { presence: "present" } });
  presentation.changes.sort((a, b) => a.paragraphIndex - b.paragraphIndex);
  saved.presentation = presentation;
  expect(await compareSavedReaderScene(spindle, "reader", key, 2, () => true))
    .toEqual({ status: "compared", location: "match", visibleCast: "different" });
});

test("compares supported saved version 1 snapshots without migrating them", async () => {
  const { spindle, saved } = fixture();
  const compact = projectTurnPresentation(saved.plan)!;
  const snapshots = saved.plan.paragraphs.map((_, index) => selectPresentationSnapshot(compact, index)!);
  saved.presentation = { version: 1, snapshots };
  expect(await compareSavedReaderScene(spindle, "reader", key, 3, () => true))
    .toEqual({ status: "compared", location: "match", visibleCast: "match" });
  expect(saved.presentation).toEqual({ version: 1, snapshots });
});

test("published evidence reads through the ready saved turn and refuses revised or unready data", async () => {
  const { spindle, saved } = fixture();
  let reads = 0;
  let paragraphCount = libraryArrival.length as number;
  const storage = {
    async readManifest() {
      reads++;
      return { version: 1, revision: 1, headId: "arrival" };
    },
    async readRecord() {
      return { version: 1, parentId: null, id: "arrival", turn: key, paragraphCount, events: [] };
    },
  };
  const read = () => readSavedSceneProjection(spindle, storage, "reader", key, "arrival", 1, "reader", () => true);
  expect((await read())?.conditions.size).toBe(0);
  expect(reads).toBe(2);
  paragraphCount += 1;
  expect(await read()).toBeNull();
  expect(reads).toBe(3);
  saved.plan.key = { ...saved.plan.key, revision: 1 };
  expect(await read()).toBeNull();
  saved.plan.key = key;
  saved.status = "planning";
  expect(await read()).toBeNull();
  expect(reads).toBe(3);
});
