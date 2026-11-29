import { z } from "zod";

export const ReferenceOccurrenceAnchorSchema = z.object({
  sourceFingerprint: z.string().min(1).max(256),
  paragraphIndex: z.number().int().nonnegative(),
  occurrenceIndex: z.number().int().nonnegative(),
  surfaceText: z.string().min(1).max(200),
}).strict();
export type ReferenceOccurrenceAnchor = z.infer<typeof ReferenceOccurrenceAnchorSchema>;

export const ReferenceOccurrenceCorrectionSchema = z.object({
  anchor: ReferenceOccurrenceAnchorSchema,
  kind: z.enum(["hide", "wrong_entity"]),
  source: z.literal("user"),
  updatedAt: z.string().min(1),
}).strict();
export type ReferenceOccurrenceCorrection = z.infer<typeof ReferenceOccurrenceCorrectionSchema>;

export function occurrenceCorrectionKey(anchor: ReferenceOccurrenceAnchor): string {
  return [
    anchor.sourceFingerprint,
    String(anchor.paragraphIndex),
    String(anchor.occurrenceIndex),
    anchor.surfaceText.trim().toLowerCase(),
  ].join("\u0000");
}

export function isOccurrenceSuppressed(
  anchor: ReferenceOccurrenceAnchor,
  corrections: ReadonlyMap<string, ReferenceOccurrenceCorrection>,
): boolean {
  const entry = corrections.get(occurrenceCorrectionKey(anchor));
  return entry?.kind === "hide" || entry?.kind === "wrong_entity";
}
