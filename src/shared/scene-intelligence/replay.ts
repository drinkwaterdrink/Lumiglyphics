import { sameTurn, type BeatRef, type SceneAudience, type SceneEvent, type SceneTurn } from "./schema.js";

type Cursor = Pick<BeatRef, "turn" | "ancestryId" | "paragraphIndex">;
export type SceneProjection = {
  audience: SceneAudience;
  wardrobe: Map<string, Map<string, string>>;
  itemHolders: Map<string, string>;
  presence: Map<string, "visible" | "nearby" | "absent" | "unknown">;
  placements: Map<string, Map<string, string>>;
  conditions: Map<string, Map<string, string>>;
};

function setValue(table: Map<string, Map<string, string>>, entity: string, key: string, value: string): void {
  const entry = table.get(entity) ?? new Map<string, string>();
  entry.set(key, value);
  table.set(entity, entry);
}

function apply(projection: SceneProjection, { change }: SceneEvent): void {
  switch (change.op) {
    case "wear":
      setValue(projection.wardrobe, change.actor, change.layer, change.garment);
      break;
    case "remove": {
      const layers = projection.wardrobe.get(change.actor);
      if (layers?.get(change.layer) === change.garment) layers.delete(change.layer);
      break;
    }
    case "transfer": {
      const holder = projection.itemHolders.get(change.item);
      if (holder === undefined || holder === change.from) projection.itemHolders.set(change.item, change.to);
      break;
    }
    case "presence":
      projection.presence.set(change.actor, change.status);
      break;
    case "place":
      setValue(projection.placements, change.entity, change.relation, change.anchor);
      break;
    case "condition":
      if (change.value === null) projection.conditions.get(change.entity)?.delete(change.key);
      else setValue(projection.conditions, change.entity, change.key, change.value);
      break;
  }
}

/** Replay validated records from the selected revision back to its root.
 * Missing parents, mixed chats, duplicate turns and stale cursors fail closed.
 */
export function projectScene(
  records: ReadonlyMap<string, SceneTurn>,
  cursor: Cursor,
  audience: SceneAudience,
): SceneProjection | null {
  const tip = records.get(cursor.ancestryId);
  if (!tip || !sameTurn(cursor.turn, tip.turn)
    || !Number.isSafeInteger(cursor.paragraphIndex)
    || cursor.paragraphIndex < 0 || cursor.paragraphIndex >= tip.paragraphCount) return null;

  const chain: SceneTurn[] = [];
  const selected = new Map<string, SceneTurn>();
  const messages = new Set<string>();
  let id: string | null = cursor.ancestryId;
  while (id !== null) {
    const record = records.get(id);
    if (!record || record.id !== id || record.turn.chatId !== tip.turn.chatId
      || selected.has(id) || messages.has(record.turn.assistantMessageId)) return null;
    selected.set(id, record);
    messages.add(record.turn.assistantMessageId);
    chain.push(record);
    id = record.parentId;
  }

  const isRevealed = (beat: BeatRef): boolean => {
    const record = selected.get(beat.ancestryId);
    return !!record && sameTurn(record.turn, beat.turn)
      && beat.paragraphIndex < record.paragraphCount
      && (record !== tip || beat.paragraphIndex <= cursor.paragraphIndex);
  };

  const projection: SceneProjection = {
    audience, wardrobe: new Map(), itemHolders: new Map(), presence: new Map(),
    placements: new Map(), conditions: new Map(),
  };
  for (const record of chain.reverse()) {
    for (const event of record.events) {
      const evidence = event.evidence;
      if (evidence.certainty === "confirmed" && evidence.time === "present"
        && evidence.audience.includes(audience)
        && isRevealed(evidence.at) && (!evidence.revealAt || isRevealed(evidence.revealAt))) {
        apply(projection, event);
      }
    }
  }
  return projection;
}
