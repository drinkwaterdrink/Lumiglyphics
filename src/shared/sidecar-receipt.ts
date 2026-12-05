import { z } from "zod";

export const SIDECAR_RECEIPT_CHANNELS = [
  "storyReferences",
  "storyDocuments",
  "suppressedDocumentNouns",
  "npcBeliefs",
  "threadUpdates",
  "wardrobeDeltas",
  "speechDirections",
  "textEffectAnnotations",
] as const;

export type SidecarReceiptChannelName = (typeof SIDECAR_RECEIPT_CHANNELS)[number];

export const SidecarReceiptChannelStatusSchema = z.enum([
  "pending",
  "checked_empty",
  "applied",
  "partial",
  "invalid",
  "unavailable",
  "disabled",
]);
export type SidecarReceiptChannelStatus = z.infer<typeof SidecarReceiptChannelStatusSchema>;

export const SidecarReceiptChannelSchema = z.object({
  channel: z.enum(SIDECAR_RECEIPT_CHANNELS),
  status: SidecarReceiptChannelStatusSchema,
  acceptedCount: z.number().int().nonnegative(),
  retryable: z.boolean(),
}).strict();
export type SidecarReceiptChannel = z.infer<typeof SidecarReceiptChannelSchema>;

export const SidecarReceiptSchema = z.object({
  chatId: z.string().min(1).max(256),
  messageId: z.string().min(1).max(256),
  swipeId: z.number().int().nonnegative(),
  sourceFingerprint: z.string().min(1).max(256),
  revision: z.number().int().nonnegative(),
  channels: z.array(SidecarReceiptChannelSchema).max(SIDECAR_RECEIPT_CHANNELS.length),
  notice: z.string().max(400),
}).strict();
export type SidecarReceipt = z.infer<typeof SidecarReceiptSchema>;

export type RawSidecarChannelStatus = "disabled" | "unavailable" | "invalid" | "partial" | "valid";

export function deriveSidecarReceipt(input: {
  chatId: string;
  messageId: string;
  swipeId: number;
  sourceFingerprint: string;
  revision: number;
  channels: Partial<Record<SidecarReceiptChannelName, RawSidecarChannelStatus>>;
  acceptedCounts: Partial<Record<SidecarReceiptChannelName, number>>;
  notice: string;
}): SidecarReceipt {
  const entries: SidecarReceiptChannel[] = SIDECAR_RECEIPT_CHANNELS.map((channel) => {
    const raw = input.channels[channel] ?? "disabled";
    const acceptedCount = Math.max(0, input.acceptedCounts[channel] ?? 0);
    let status: SidecarReceiptChannelStatus;
    if (raw === "valid") {
      status = acceptedCount > 0 ? "applied" : "checked_empty";
    } else if (raw === "partial") {
      status = "partial";
    } else if (raw === "invalid") {
      status = "invalid";
    } else if (raw === "unavailable") {
      status = "unavailable";
    } else {
      status = "disabled";
    }
    const retryable = channel === "speechDirections" && (status === "invalid" || status === "unavailable" || status === "partial");
    return { channel, status, acceptedCount, retryable };
  });

  return SidecarReceiptSchema.parse({
    chatId: input.chatId,
    messageId: input.messageId,
    swipeId: input.swipeId,
    sourceFingerprint: input.sourceFingerprint,
    revision: input.revision,
    channels: entries,
    notice: input.notice,
  });
}
