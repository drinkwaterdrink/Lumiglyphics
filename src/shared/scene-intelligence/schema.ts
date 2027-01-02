import { z } from "zod";
import { TurnKeySchema } from "../turn-key.js";

const id = z.string().trim().min(1).max(256);
const index = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const audience = z.enum(["reader", "story", "visual", "audio", "codex"]);
export type SceneAudience = z.infer<typeof audience>;

export const BeatRefSchema = z.strictObject({
  turn: TurnKeySchema,
  ancestryId: id,
  sceneId: id,
  beatId: id,
  paragraphIndex: index,
});
export type BeatRef = z.infer<typeof BeatRefSchema>;

const EvidenceSchema = z.strictObject({
  id,
  at: BeatRefSchema,
  source: z.enum(["manual", "folio", "prose", "preset", "sidecar", "inherited"]),
  span: z.tuple([index, index]).refine(([start, end]) => start < end).optional(),
  certainty: z.enum(["confirmed", "likely", "uncertain"]),
  time: z.enum(["present", "flashback", "hypothetical", "reported"]),
  audience: z.array(audience).max(5).refine(values => new Set(values).size === values.length),
  revealAt: BeatRefSchema.optional(),
});

const SceneChangeSchema = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("wear"), actor: id, garment: id, layer: id }),
  z.strictObject({ op: z.literal("remove"), actor: id, garment: id, layer: id }),
  z.strictObject({ op: z.literal("transfer"), item: id, from: id, to: id }),
  z.strictObject({ op: z.literal("presence"), actor: id, status: z.enum(["visible", "nearby", "absent", "unknown"]) }),
  z.strictObject({ op: z.literal("place"), entity: id, relation: id, anchor: id }),
  z.strictObject({ op: z.literal("condition"), entity: id, key: id, value: z.string().max(512).nullable() }),
]);
export type SceneChange = z.infer<typeof SceneChangeSchema>;

export const SceneEventSchema = z.strictObject({ id, evidence: EvidenceSchema, change: SceneChangeSchema });
export type SceneEvent = z.infer<typeof SceneEventSchema>;

export function sameTurn(left: BeatRef["turn"], right: BeatRef["turn"]): boolean {
  return left.chatId === right.chatId
    && left.assistantMessageId === right.assistantMessageId
    && left.swipeId === right.swipeId
    && left.sourceFingerprint === right.sourceFingerprint
    && left.revision === right.revision;
}

/** Internal records are assembled from trusted scope and validated evidence. */
export const SceneTurnSchema = z.strictObject({
  version: z.literal(1),
  id,
  parentId: id.nullable(),
  turn: TurnKeySchema,
  paragraphCount: index.min(1),
  events: z.array(SceneEventSchema).max(32),
}).superRefine((record, context) => {
  const ids = new Set<string>();
  let lastParagraph = -1;
  for (const [position, event] of record.events.entries()) {
    const { at, revealAt } = event.evidence;
    if (at.ancestryId !== record.id || !sameTurn(at.turn, record.turn)
      || at.paragraphIndex < lastParagraph || at.paragraphIndex >= record.paragraphCount
      || ids.has(event.id)
      || (revealAt && revealAt.turn.chatId !== record.turn.chatId)) {
      context.addIssue({ code: "custom", path: ["events", position], message: "Unexpected evidence scope, order or ID" });
    }
    lastParagraph = at.paragraphIndex;
    ids.add(event.id);
  }
});
export type SceneTurn = z.infer<typeof SceneTurnSchema>;
