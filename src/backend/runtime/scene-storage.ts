import { z } from "zod";
import { SceneTurnSchema, sameTurn, type SceneAudience, type SceneTurn } from "../../shared/scene-intelligence/schema.js";
import { projectScene } from "../../shared/scene-intelligence/replay.js";
import { StorageMutex } from "./storage-mutex.js";

const ManifestSchema = z.strictObject({
  version: z.literal(1),
  headId: z.string().trim().min(1).max(256),
  revision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});
type Manifest = z.infer<typeof ManifestSchema>;
type Scope = Readonly<{ userId: string | null; chatId: string }>;

type SceneStorage = {
  readManifest(scope: Scope): Promise<unknown>;
  readRecord(scope: Scope, id: string): Promise<unknown>;
  writeRecord(scope: Scope, record: SceneTurn): Promise<void>;
  /** A rejected write must leave the prior manifest intact. */
  replaceManifest(scope: Scope, manifest: Manifest): Promise<void>;
};

const writers = new StorageMutex();

/** Publish an immutable turn record, then move the selected-branch pointer.
 * Callers provide a trusted scope and an intake check. This module has no live
 * host adapter yet. That adapter must verify atomic manifest replacement.
 */
export async function publishSceneTurn(
  storage: SceneStorage,
  scope: Scope,
  input: SceneTurn,
  expectedRevision: number,
  isCurrent: () => boolean,
): Promise<boolean> {
  const record = SceneTurnSchema.parse(input);
  if (record.turn.chatId !== scope.chatId || record.id === record.parentId) {
    throw new Error("Scene record does not match its storage scope");
  }
  return writers.runFor(storage, scope.userId ?? undefined, scope.chatId, async () => {
    const raw = await storage.readManifest(scope);
    const manifest = raw === null ? null : ManifestSchema.parse(raw);
    if (!isCurrent() || (manifest?.revision ?? 0) !== expectedRevision) return false;

    if (record.parentId !== null) {
      const parent = SceneTurnSchema.parse(await storage.readRecord(scope, record.parentId));
      if (parent.id !== record.parentId || parent.turn.chatId !== scope.chatId) {
        throw new Error("Scene record parent does not match its storage scope");
      }
    }
    const existing = await storage.readRecord(scope, record.id);
    if (existing !== null && JSON.stringify(SceneTurnSchema.parse(existing)) !== JSON.stringify(record)) {
      throw new Error("Scene record ID already belongs to different evidence");
    }
    if (!isCurrent()) return false;
    if (existing === null) await storage.writeRecord(scope, record);
    if (!isCurrent()) return false;
    if (manifest?.headId !== record.id) {
      await storage.replaceManifest(scope, ManifestSchema.parse({
        version: 1, headId: record.id, revision: expectedRevision + 1,
      }));
    }
    return true;
  });
}

export type SceneReader = Pick<SceneStorage, "readManifest" | "readRecord">;
type SceneCursor = Parameters<typeof projectScene>[1] & { expectedParagraphCount?: number };

/** Read the published chain without exposing a partially loaded or replaced
 * branch. Callers retain the legacy view when there is no complete projection.
 */
export async function readPublishedScene(
  storage: SceneReader,
  scope: Scope,
  cursor: SceneCursor,
  audience: SceneAudience,
  isCurrent: () => boolean,
): Promise<ReturnType<typeof projectScene>> {
  if (!isCurrent() || cursor.turn.chatId !== scope.chatId) return null;
  try {
    const start = ManifestSchema.safeParse(await storage.readManifest(scope));
    if (!isCurrent() || !start.success || start.data.headId !== cursor.ancestryId) return null;

    const records = new Map<string, SceneTurn>();
    let id: string | null = start.data.headId;
    while (id !== null) {
      // Until checkpoint reads are available, long chains fall back to legacy.
      if (records.size >= 256 || records.has(id)) return null;
      const result = SceneTurnSchema.safeParse(await storage.readRecord(scope, id));
      if (!isCurrent() || !result.success) return null;
      const record: SceneTurn = result.data;
      if (record.id !== id || record.turn.chatId !== scope.chatId) return null;
      if (records.size === 0 && (!sameTurn(record.turn, cursor.turn)
        || (cursor.expectedParagraphCount !== undefined && record.paragraphCount !== cursor.expectedParagraphCount))) return null;
      records.set(id, record);
      id = record.parentId;
    }

    const finish = ManifestSchema.safeParse(await storage.readManifest(scope));
    if (!isCurrent() || !finish.success
      || finish.data.headId !== start.data.headId || finish.data.revision !== start.data.revision) return null;

    return projectScene(records, cursor, audience);
  } catch {
    return null;
  }
}