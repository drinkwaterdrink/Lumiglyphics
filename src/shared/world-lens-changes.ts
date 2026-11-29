import { z } from "zod";

export const WorldLensChangeKindSchema = z.enum([
  "location",
  "outfit",
  "relationship",
  "item",
  "thread",
]);
export type WorldLensChangeKind = z.infer<typeof WorldLensChangeKindSchema>;

export const WorldLensChangeEventSchema = z.object({
  id: z.string().min(1).max(200),
  kind: WorldLensChangeKindSchema,
  label: z.string().min(1).max(160),
  detail: z.string().max(240),
  paragraphIndex: z.number().int().nonnegative(),
  sourceFingerprint: z.string().min(1).max(256),
  revision: z.number().int().nonnegative(),
}).strict();
export type WorldLensChangeEvent = z.infer<typeof WorldLensChangeEventSchema>;

export interface WorldLensCheckpoint {
  chatId: string;
  branchKey: string;
  lastVisitedParagraphIndex: number;
  seenKeys: string[];
}

export function worldLensEventKey(event: Pick<WorldLensChangeEvent, "kind" | "label" | "paragraphIndex">): string {
  return `${event.kind}:${event.label.trim().toLowerCase()}:${event.paragraphIndex}`;
}

/**
 * Computes reached World Lens changes since the last visit on this chat+branch.
 * Switching to another swipe (`branchKey`) recomputes visibility without carrying seen state over,
 * and newer revisions of the same event replace older revisions cleanly.
 */
export function computeWorldLensChanges(
  events: readonly WorldLensChangeEvent[],
  checkpoint: WorldLensCheckpoint | undefined,
  currentParagraphIndex: number,
  branchKey: string,
  limit = 6,
): WorldLensChangeEvent[] {
  const reached = events.filter((event) => event.paragraphIndex <= currentParagraphIndex);
  const deduped = new Map<string, WorldLensChangeEvent>();
  for (const event of reached) {
    const key = worldLensEventKey(event);
    const existing = deduped.get(key);
    if (!existing || event.revision >= existing.revision) {
      deduped.set(key, event);
    }
  }
  const latest = [...deduped.values()].sort((a, b) => b.paragraphIndex - a.paragraphIndex);
  if (!checkpoint || checkpoint.branchKey !== branchKey) {
    return latest.slice(0, limit);
  }
  const seen = new Set(checkpoint.seenKeys);
  return latest.filter((event) => !seen.has(worldLensEventKey(event))).slice(0, limit);
}

export function advanceWorldLensCheckpoint(
  chatId: string,
  branchKey: string,
  currentParagraphIndex: number,
  events: readonly WorldLensChangeEvent[],
): WorldLensCheckpoint {
  const seenKeys = Array.from(
    new Set(
      events
        .filter((event) => event.paragraphIndex <= currentParagraphIndex)
        .map((event) => worldLensEventKey(event)),
    ),
  ).slice(-64);
  return {
    chatId,
    branchKey,
    lastVisitedParagraphIndex: currentParagraphIndex,
    seenKeys,
  };
}
