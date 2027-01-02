import type { SpindleAPI } from "lumiverse-spindle-types";
import type { TurnPlan } from "../../shared/contracts.js";
import { selectPresentationSnapshot } from "../../shared/presentation-selectors.js";
import { projectScene } from "../../shared/scene-intelligence/replay.js";
import { SceneTurnSchema, sameTurn, type SceneChange, type SceneEvent } from "../../shared/scene-intelligence/schema.js";
import type { TurnKey } from "../../shared/turn-key.js";
import { readerPresentationFor } from "./entity-projection.js";
import { loadTurnRecord, turnPath } from "./storage.js";

type SceneCheck =
  | { status: "compared"; location: "match" | "different"; visibleCast: "match" | "different" }
  | { status: "unavailable"; reason: "record" | "cursor" | "presentation" | "event-limit" | "scope" };

const normalizeName = (name: string): string => name.trim().toLowerCase();
const ancestryId = "legacy-reader-probe";

/** Translate accepted scene starts and explicit presence deltas only.
 * Speaking from offstage alone never marks a character visible.
 */
function sceneEvents(plan: TurnPlan, paragraphIndex: number): SceneEvent[] | null {
  const changes = new Map<number, { scenes: TurnPlan["scenes"]; deltas: TurnPlan["continuityDeltas"] }>();
  function at(index: number) {
    const entry = changes.get(index) ?? { scenes: [], deltas: [] };
    changes.set(index, entry);
    return entry;
  }
  for (const scene of plan.scenes) {
    if (scene.startParagraph <= paragraphIndex) at(scene.startParagraph).scenes.push(scene);
  }
  for (const delta of plan.continuityDeltas) {
    if (delta.paragraphIndex <= paragraphIndex) at(delta.paragraphIndex).deltas.push(delta);
  }

  const events: SceneEvent[] = [];
  let visible = new Set<string>();
  let sceneId = plan.scenes[0]!.sceneId;
  function append(paragraph: number, change: SceneChange) {
    if (events.length > 32) return;
    const id = "legacy-" + events.length;
    events.push({
      id, change,
      evidence: {
        id,
        at: { turn: plan.key, ancestryId, sceneId, beatId: "paragraph-" + paragraph, paragraphIndex: paragraph },
        audience: ["reader"], source: "inherited", certainty: "confirmed", time: "present",
      },
    });
  }

  for (const [paragraph, entry] of [...changes].sort(([a], [b]) => a - b)) {
    for (const scene of entry.scenes) {
      sceneId = scene.sceneId;
      append(paragraph, { op: "condition", entity: "reader-scene", key: "location", value: scene.environment.location.trim() || null });
      const next = new Set(scene.cast.map(normalizeName).filter(Boolean));
      for (const actor of visible) {
        if (!next.has(actor)) append(paragraph, { op: "presence", actor, status: "absent" });
      }
      for (const actor of next) {
        if (!visible.has(actor)) append(paragraph, { op: "presence", actor, status: "visible" });
      }
      visible = next;
    }
    for (const { delta } of entry.deltas) {
      for (const [name, patch] of Object.entries(delta.characterUpdates)) {
        const actor = normalizeName(name);
        if (!actor || patch.present === undefined || patch.present === visible.has(actor)) continue;
        if (patch.present) visible.add(actor);
        else visible.delete(actor);
        append(paragraph, { op: "presence", actor, status: patch.present ? "visible" : "absent" });
      }
    }
    if (events.length > 32) return null;
  }
  return events;
}

/** Explicit local probe. Reads the existing turn store and returns diagnostic
 * status only. No writes, provider calls, logs, or cast and place names leave the probe.
 */
export async function compareSavedReaderScene(
  spindle: SpindleAPI,
  userId: string | undefined,
  key: TurnKey,
  paragraphIndex: number,
  isCurrent: () => boolean,
): Promise<SceneCheck> {
  if (!isCurrent()) return { status: "unavailable", reason: "scope" };
  if (!Number.isSafeInteger(paragraphIndex) || paragraphIndex < 0) {
    return { status: "unavailable", reason: "cursor" };
  }

  let record: Awaited<ReturnType<typeof loadTurnRecord>>;
  try {
    record = await loadTurnRecord(spindle, turnPath(key.chatId, key.assistantMessageId, key.swipeId), userId, isCurrent);
  } catch {
    return { status: "unavailable", reason: isCurrent() ? "record" : "scope" };
  }
  if (!isCurrent()) return { status: "unavailable", reason: "scope" };
  if (!record || record.status !== "ready") return { status: "unavailable", reason: "record" };
  if (!sameTurn(key, record.plan.key)) return { status: "unavailable", reason: "scope" };
  if (paragraphIndex >= record.plan.paragraphs.length) return { status: "unavailable", reason: "cursor" };

  const legacy = readerPresentationFor(record.plan, record.presentation);
  const snapshot = legacy && selectPresentationSnapshot(legacy, paragraphIndex);
  if (!snapshot) return { status: "unavailable", reason: "presentation" };

  const events = sceneEvents(record.plan, paragraphIndex);
  if (!events) return { status: "unavailable", reason: "event-limit" };

  // Legacy entity IDs are local to the turn and have no cross-turn authority.
  const parsed = SceneTurnSchema.safeParse({
    version: 1, id: ancestryId, parentId: null, turn: key, paragraphCount: record.plan.paragraphs.length, events,
  });
  if (!parsed.success) return { status: "unavailable", reason: "presentation" };

  const projection = projectScene(
    new Map([[ancestryId, parsed.data]]),
    { turn: key, ancestryId, paragraphIndex },
    "reader",
  );
  if (!projection) return { status: "unavailable", reason: "scope" };

  const legacyLocation = snapshot.entities.find(entity => entity.id === snapshot.locationId)?.name;
  const location = projection.conditions.get("reader-scene")?.get("location");
  const presentIds = new Set(snapshot.presentEntityIds);
  const legacyCast = new Set(snapshot.entities.filter(entity => presentIds.has(entity.id)).map(entity => normalizeName(entity.name)));
  const visibleCast = [...projection.presence].filter(([, status]) => status === "visible").map(([name]) => name);
  return {
    status: "compared",
    location: location === legacyLocation ? "match" : "different",
    visibleCast: legacyCast.size === visibleCast.length && visibleCast.every(name => legacyCast.has(name)) ? "match" : "different",
  };
}
