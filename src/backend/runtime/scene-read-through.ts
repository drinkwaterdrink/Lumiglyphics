import type { SpindleAPI } from "lumiverse-spindle-types";
import { sameTurn, type SceneAudience } from "../../shared/scene-intelligence/schema.js";
import { selectVisualWardrobe } from "../../shared/scene-intelligence/visual-wardrobe.js";
import type { TurnKey } from "../../shared/turn-key.js";
import { readPublishedScene, type SceneReader } from "./scene-storage.js";
import { createSpindleSceneReader } from "./spindle-scene-reader.js";
import { loadTurnRecord, turnPath } from "./storage.js";

/** Gate experimental evidence against the same saved turn the reader loaded.
 * There is no automatic invocation or output wiring. The caller owns the view
 * or intake guard and must keep the legacy presentation on a miss.
 */
export async function readSavedSceneProjection(
  spindle: SpindleAPI,
  userId: string | undefined,
  turn: TurnKey,
  ancestryId: string,
  paragraphIndex: number,
  audience: SceneAudience,
  isCurrent: () => boolean,
  storage: SceneReader = createSpindleSceneReader(spindle),
): ReturnType<typeof readPublishedScene> {
  if (!isCurrent() || (userId !== undefined && !userId.trim()) || !Number.isSafeInteger(paragraphIndex) || paragraphIndex < 0) return null;

  let saved: Awaited<ReturnType<typeof loadTurnRecord>>;
  try {
    saved = await loadTurnRecord(spindle, turnPath(turn.chatId, turn.assistantMessageId, turn.swipeId), userId, isCurrent);
  } catch {
    return null;
  }
  if (!isCurrent() || saved?.status !== "ready" || !sameTurn(saved.plan.key, turn)
    || paragraphIndex >= saved.plan.paragraphs.length) return null;

  return readPublishedScene(storage, { userId: userId ?? null, chatId: turn.chatId },
    { turn, ancestryId, paragraphIndex, expectedParagraphCount: saved.plan.paragraphs.length }, audience, isCurrent);
}

/** Explicit offline/shadow entry point. The shot planner owns the actor
 * allowlist. This reads the saved visual projection and returns wardrobe only.
 */
export async function readSavedVisualWardrobe(
  spindle: SpindleAPI,
  userId: string | undefined,
  turn: TurnKey,
  ancestryId: string,
  paragraphIndex: number,
  approvedActors: readonly string[],
  isCurrent: () => boolean,
): Promise<ReturnType<typeof selectVisualWardrobe>> {
  const projection = await readSavedSceneProjection(
    spindle, userId, turn, ancestryId, paragraphIndex, "visual", isCurrent,
  );
  return projection && isCurrent() ? selectVisualWardrobe(projection, approvedActors) : null;
}
