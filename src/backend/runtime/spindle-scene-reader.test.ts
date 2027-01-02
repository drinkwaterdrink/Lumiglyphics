import { expect, test } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import type { SceneTurn } from "../../shared/scene-intelligence/schema.js";
import { TurnPlanSchema } from "../../shared/contracts.js";
import { readPublishedScene } from "./scene-storage.js";
import { readSavedSceneProjection, readSavedVisualWardrobe } from "./scene-read-through.js";
import { createSpindleSceneReader, sceneArchiveDirectory, sceneArchiveRecordPath } from "./spindle-scene-reader.js";
import { turnPath } from "./storage.js";

test("archive paths separate case, percent-like text and dot segments", async () => {
  const keys = ["a/b", "a_2Fb", "a%2Fb", "A/b", ".", "..", "\ud800", "\ufffd"];
  const directories = await Promise.all(keys.map(sceneArchiveDirectory));
  expect(new Set(directories).size).toBe(keys.length);
  for (const directory of directories) {
    expect(directory).toMatch(/^scene-intelligence\/v1\/chats\/[a-f0-9]{64}$/);
    expect(await sceneArchiveRecordPath(directory, "../other/manifest.json"))
      .toMatch(/^scene-intelligence\/v1\/chats\/[a-f0-9]{64}\/records\/[a-f0-9]{64}\.json$/);
  }
});

function storageFixture() {
  const data = new Map<string, unknown>();
  const reads: { path: string; user: string | null }[] = [];
  const spindle = {
    userStorage: {
      async getJson(path: string, options: { userId?: string; fallback: unknown }) {
        const user = options.userId ?? null;
        reads.push({ path, user });
        return structuredClone(data.get(JSON.stringify([user, path])) ?? options.fallback);
      },
      async setJson() { throw new Error("archive reads cannot write"); },
    },
  } as unknown as SpindleAPI;
  const saveFixture = (user: string | null, path: string, value: unknown) => {
    data.set(JSON.stringify([user, path]), value);
  };
  return { spindle, reads, saveFixture };
}

test("scoped archive reads isolate users and chats through the saved reader path", async () => {
  const { spindle, reads, saveFixture } = storageFixture();
  const turn = { chatId: "west/library", assistantMessageId: "m1", swipeId: 0, sourceFingerprint: "library-source", revision: 0 };
  const plan = TurnPlanSchema.parse({
    schemaVersion: 1, key: turn,
    paragraphs: [{ index: 0, sourceIndex: 0, text: "The reader enters a library." }],
    scenes: [{
      sceneId: "arrival", revision: 0, startParagraph: 0,
      environment: { location: "Library", description: "Rain outside" },
      continuity: { revision: 0, characters: {}, facts: {} },
      basePrompt: "Rain", compositionLock: "Hold",
      cameraLock: { framing: "wide", angle: "level", perspective: "third person", subjectAnchor: "center", horizon: "level", safeDialogueRegion: "bottom", aspectRatio: "16:9" },
    }],
    initialContinuity: { revision: 0, characters: {}, facts: {} },
    terminalContinuity: { revision: 0, characters: {}, facts: {} },
    planningStatus: "planned", createdAt: "2027-01-02T00:00:00.000Z",
  });
  const publicRecord = { status: "ready", speaker: "Narrator", plan, jobs: [] };
  const legacyPath = turnPath(turn.chatId, turn.assistantMessageId, turn.swipeId);
  const archive = await sceneArchiveDirectory(turn.chatId);
  const archiveRecord = await sceneArchiveRecordPath(archive, "arrival");
  const record: SceneTurn = {
    version: 1, id: "arrival", parentId: null, paragraphCount: 1, turn,
    events: [{
      id: "location",
      change: { op: "condition", entity: "room", key: "location", value: "Library" },
      evidence: {
        id: "position",
        at: { turn, ancestryId: "arrival", sceneId: "arrival", beatId: "start", paragraphIndex: 0 },
        source: "prose", certainty: "confirmed", time: "present", audience: ["reader"],
      },
    }],
  };
  const visualEvidence = {
    at: { turn, ancestryId: "arrival", sceneId: "arrival", beatId: "start", paragraphIndex: 0 },
    source: "prose" as const, certainty: "confirmed" as const, time: "present" as const, audience: ["visual" as const],
  };
  record.events.push(
    { id: "actor", evidence: { ...visualEvidence, id: "actor-source" }, change: { op: "presence", actor: "Aleister", status: "visible" } },
    { id: "shirt", evidence: { ...visualEvidence, id: "shirt-source" }, change: { op: "wear", actor: "Aleister", layer: "shirt", garment: "white shirt" } },
  );
  saveFixture("reader-a", legacyPath, publicRecord);
  saveFixture("reader-a", archive + "/manifest.json", { version: 1, headId: "arrival", revision: 1 });
  saveFixture("reader-a", archiveRecord, record);
  saveFixture("reader-b", legacyPath, publicRecord);

  const read = (user: string | undefined, key = turn) =>
    readSavedSceneProjection(spindle, user, key, "arrival", 0, "reader", () => true);
  expect((await read("reader-a"))?.conditions.get("room")?.get("location")).toBe("Library");
  expect(await read("reader-b")).toBeNull();
  expect(await read(undefined)).toBeNull();
  expect(await read("reader-a", { ...turn, chatId: "west_2Flibrary" })).toBeNull();
  const before = reads.length;
  expect(await read("   ")).toBeNull();
  expect(reads).toHaveLength(before);
  expect(reads.filter(({ path }) => path === archiveRecord)).toEqual([{ path: archiveRecord, user: "reader-a" }]);
  expect(reads.filter(({ user }) => user === "reader-b")).toHaveLength(2);
  expect(await readSavedVisualWardrobe(spindle, "reader-a", turn, "arrival", 0, ["Aleister"], () => true))
    .toEqual({ subjects: [{ slot: 1, wardrobe: [{ layer: "shirt", garment: "white shirt" }] }] });
  expect(await readSavedVisualWardrobe(spindle, "reader-b", turn, "arrival", 0, ["Aleister"], () => true)).toBeNull();
});

test("missing and unsupported manifests never read an archive record", async () => {
  const { spindle, reads, saveFixture } = storageFixture();
  const chatId = "other";
  const archive = await sceneArchiveDirectory(chatId);
  // Exercise the host adapter's missing-file contract directly.
  const reader = createSpindleSceneReader(spindle);
  expect(await reader.readManifest({ chatId, userId: null })).toBeNull();
  saveFixture(null, archive + "/manifest.json", { version: 9, headId: "future" });
  const cursor = { turn: { chatId, assistantMessageId: "m1", swipeId: 0, sourceFingerprint: "future-key", revision: 0 }, ancestryId: "future", paragraphIndex: 0 };
  expect(await readPublishedScene(reader, { chatId, userId: null }, cursor, "reader", () => true)).toBeNull();
  expect(reads).toEqual(Array.from({ length: 2 }, () => ({ path: archive + "/manifest.json", user: null })));
});

test("scoped storage reveal leaves the synthetic canary out of early and visual reads", async () => {
  const { spindle, saveFixture } = storageFixture();
  const chatId = "reveal-test";
  const archive = await sceneArchiveDirectory(chatId);
  const turn = { chatId, assistantMessageId: "m1", swipeId: 0, sourceFingerprint: "reveal-key", revision: 0 };
  const at = { turn, ancestryId: "letter", sceneId: "library", beatId: "arrival", paragraphIndex: 0 };
  const record: SceneTurn = {
    version: 1, id: "letter", parentId: null, turn, paragraphCount: 2,
    events: [{
      id: "letter-contents",
      change: { op: "condition", entity: "letter", key: "contents", value: "SYNTHETIC_CANARY_ROOK_812" },
      evidence: {
        id: "letter-source", at, source: "prose", certainty: "confirmed", time: "present",
        audience: ["reader"], revealAt: { ...at, paragraphIndex: 1, beatId: "read-letter" },
      },
    }],
  };
  saveFixture("reader", archive + "/manifest.json", { version: 1, headId: "letter", revision: 1 });
  saveFixture("reader", await sceneArchiveRecordPath(archive, "letter"), record);

  const reader = createSpindleSceneReader(spindle);
  const scope = { chatId, userId: "reader" };
  const early = await readPublishedScene(reader, scope, at, "reader", () => true);
  const visual = await readPublishedScene(reader, scope, { ...at, paragraphIndex: 1 }, "visual", () => true);
  const revealed = await readPublishedScene(reader, scope, { ...at, paragraphIndex: 1 }, "reader", () => true);
  expect(early?.conditions.size).toBe(0);
  expect(visual?.conditions.size).toBe(0);
  expect(revealed?.conditions.get("letter")?.get("contents")).toBe("SYNTHETIC_CANARY_ROOK_812");
});
