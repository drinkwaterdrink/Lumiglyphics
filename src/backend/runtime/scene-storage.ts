import { z } from "zod";
import { SceneTurnSchema, type SceneTurn } from "../../shared/scene-intelligence/schema.js";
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
