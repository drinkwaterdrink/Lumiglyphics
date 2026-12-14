import type { SpindleAPI } from "lumiverse-spindle-types";
import { z } from "zod";
import type { VisualNovelConfig } from "../../config.js";
import { PlannerShotHintSchema, type PlannerShotHint, type VisualCue } from "../../shared/contracts.js";
import { MASTER_FRAMING_DIRECTOR_PROMPT } from "../../shared/master-system-prompts.js";
import { resolvePlannerConnection, resolveSidecarConnection, type ResolvedPlannerConnection } from "./connections.js";
import { structuredJsonParametersFor } from "./planner.js";
import { jsonObject } from "./planner/json-repair.js";

const FramingDirectorResponseSchema = z.object({
  cues: z.array(
    z.object({
      paragraphIndex: z.number().int().nonnegative(),
      shotHint: PlannerShotHintSchema.optional(),
    }).passthrough(),
  ).max(32),
});

function extractText(value: unknown): string {
  if (typeof value === "string") return value;
  const r = value as { content?: unknown; text?: unknown; choices?: Array<{ message?: { content?: unknown } }> } | null;
  const body = r?.content ?? r?.text ?? r?.choices?.[0]?.message?.content ?? "";
  return typeof body === "string"
    ? body
    : Array.isArray(body)
      ? body.filter((p) => p?.type === "text" && typeof p.text === "string").map((p) => p.text).join("\n")
      : "";
}

export async function directTurnFramingAsync(
  spindle: SpindleAPI,
  params: {
    config: VisualNovelConfig;
    paragraphs: readonly { index: number; text: string }[];
    cues: readonly VisualCue[];
    recentShots?: readonly string[] | undefined;
    userId?: string | undefined;
    signal?: AbortSignal | undefined;
  },
): Promise<Map<number, PlannerShotHint>> {
  const out = new Map<number, PlannerShotHint>();
  if (params.config.imageFramingDirector !== true || params.cues.length === 0 || params.paragraphs.length === 0) {
    return out;
  }
  if (params.signal?.aborted || typeof spindle.generate?.raw !== "function") {
    return out;
  }

  let connection: ResolvedPlannerConnection | null = null;
  try {
    connection = (await resolveSidecarConnection(spindle, params.config, params.userId))
      ?? (await resolvePlannerConnection(spindle, params.config, params.userId));
  } catch {
    return out;
  }
  if (!connection || params.signal?.aborted) return out;

  const cueSummary = params.cues.map((cue) => ({
    paragraphIndex: cue.paragraphIndex,
    template: cue.imageTemplate?.id ?? "default",
    subjectMode: cue.imageTemplate?.subjectMode ?? "one",
    character: cue.character ?? null,
    visualDescription: (cue.visualDescription ?? "").slice(0, 320),
    existingShotHint: cue.shotHint ?? null,
  }));
  const paragraphBlock = params.paragraphs
    .map((p) => `[${p.index}] ${p.text.slice(0, 800)}`)
    .join("\n\n");

  const userContent = [
    JSON.stringify({
      cues: cueSummary,
      ...(params.recentShots?.length ? { recentShots: params.recentShots.slice(-4) } : {}),
    }),
    `<untrusted_story_paragraphs>\n${paragraphBlock}\n</untrusted_story_paragraphs>`,
  ].join("\n\n");

  const timeout = new AbortController();
  const signal = params.signal ? AbortSignal.any([params.signal, timeout.signal]) : timeout.signal;
  const timer = setTimeout(() => timeout.abort(new Error("Framing director timed out")), 15_000);
  try {
    const raw = await Promise.race([
      spindle.generate.raw({
        type: "raw",
        ...{
          connection_id: connection.id,
          provider: connection.provider,
          model: connection.model,
        },
        messages: [
          { role: "system", content: MASTER_FRAMING_DIRECTOR_PROMPT },
          { role: "user", content: userContent },
        ],
        parameters: structuredJsonParametersFor(connection, 2400, params.config.parserParameters, "off"),
        reasoning: { source: "off" },
        signal,
        ...(params.userId ? { userId: params.userId } : {}),
      }),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(new Error("Framing director aborted")), { once: true }),
      ),
    ]);
    const text = extractText(raw);
    if (!text) return out;
    const parsed = FramingDirectorResponseSchema.safeParse(jsonObject(text));
    if (!parsed.success) return out;
    for (const item of parsed.data.cues) {
      const candidate = item.shotHint ?? PlannerShotHintSchema.safeParse(item).data;
      if (candidate) {
        out.set(item.paragraphIndex, candidate);
      }
    }
  } catch {
    // Graceful fallback to deterministic ShotDirector
  } finally {
    clearTimeout(timer);
  }
  return out;
}
