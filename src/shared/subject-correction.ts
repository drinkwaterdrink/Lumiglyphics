import { z } from "zod";

export const SubjectCorrectionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("character"), name: z.string().trim().min(1).max(160),
    appearance: z.string().trim().max(2000).optional(), saveAppearance: z.boolean()
  }).strict(),
  z.object({
    kind: z.literal("ensemble_member"),
    slotIndex: z.number().int().min(0).max(15),
    slotId: z.string().trim().min(1).max(160).optional(),
    rosterId: z.string().trim().min(1).max(160).optional(),
    name: z.string().trim().min(1).max(160),
    appearance: z.string().trim().max(2000).optional(),
    attire: z.string().trim().max(1000).optional(),
    saveAppearance: z.boolean()
  }).strict(),
  z.object({
    kind: z.literal("cast_change"), operation: z.enum(["add", "remove"]),
    name: z.string().trim().min(1).max(160), rosterId: z.string().trim().min(1).max(160).optional(),
    revision: z.number().int().nonnegative(), baseRequestId: z.string().min(1).max(100)
  }).strict(),
  z.object({ kind: z.literal("environment"), templateId: z.string().trim().min(1).max(100) }).strict()
]);
export type SubjectCorrection = z.infer<typeof SubjectCorrectionSchema>;
