import type { SceneProjection } from "./replay.js";

const MAX_WARDROBE_LAYERS = 8;
const MAX_SHOT_SUBJECTS = 8;

/** Callers supply the current shot's approved, framed actor IDs in order.
 * Local output uses ordinal slots. No source records, entity IDs, names,
 * conditions, inventory, or excluded subject counts enter the payload.
 */
export function selectVisualWardrobe(
  projection: SceneProjection,
  approvedActors: readonly string[],
): { subjects: { slot: number; wardrobe: { layer: string; garment: string }[] }[] } | null {
  if (projection.audience !== "visual") return null;

  const subjects: { slot: number; wardrobe: { layer: string; garment: string }[] }[] = [];
  const included = new Set<string>();
  for (const actor of approvedActors) {
    if (included.has(actor) || projection.presence.get(actor) !== "visible") continue;
    if (subjects.length >= MAX_SHOT_SUBJECTS) break;
    included.add(actor);
    const wardrobe: { layer: string; garment: string }[] = [];
    for (const [layer, garment] of projection.wardrobe.get(actor) ?? []) {
      if (wardrobe.length >= MAX_WARDROBE_LAYERS) break;
      wardrobe.push({ layer, garment });
    }
    subjects.push({ slot: subjects.length + 1, wardrobe });
  }
  return { subjects };
}
