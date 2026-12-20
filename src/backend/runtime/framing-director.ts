import type { SpindleAPI } from "lumiverse-spindle-types";
import { z } from "zod";
import type { VisualNovelConfig } from "../../config.js";
import { PlannerShotHintSchema, type PlannerShotHint } from "../../shared/contracts.js";
import { MASTER_FRAMING_DIRECTOR_PROMPT } from "../../shared/master-system-prompts.js";
import { resolvePlannerConnection, resolveSidecarConnection, type ResolvedPlannerConnection } from "./connections.js";
import { structuredJsonParametersFor } from "./planner.js";
import { jsonObject } from "./planner/json-repair.js";

export type FramingCueCandidate = {
  paragraphIndex: number;
  templateId?: string | null | undefined;
  character?: string | null | undefined;
  visibleCharacters?: readonly string[] | undefined;
  visualDescription?: string | null | undefined;
  visualFocus?: string | null | undefined;
  shotHint?: PlannerShotHint | undefined;
  imageTemplate?: { id?: string; subjectMode?: string } | undefined;
};

export type FramingDirection = {
  templateId?: string;
  templateReason?: string;
  shotHint?: PlannerShotHint;
};

const FramingDirectorResponseSchema = z.object({
  cues: z.array(
    z.object({
      paragraphIndex: z.number().int().nonnegative(),
      templateId: z.string().trim().min(1).max(128).optional(),
      templateReason: z.string().trim().max(240).optional(),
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
    cues: readonly FramingCueCandidate[];
    recentShots?: readonly string[] | undefined;
    userId?: string | undefined;
    signal?: AbortSignal | undefined;
  },
): Promise<Map<number, FramingDirection>> {
  const out = new Map<number, FramingDirection>();
  if (
    params.config.generateImages === false ||
    params.config.useNativeCardImages === true ||
    params.config.dataSaverMode === true ||
    params.config.readerPreferences?.directorAi === false ||
    params.config.imageFramingDirector !== true ||
    params.cues.length === 0 ||
    params.paragraphs.length === 0
  ) {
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

  const enabledTemplates = params.config.imageTemplates
    .filter((t) => t.enabled)
    .map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
      subjectMode: t.subjectMode,
      framing: t.framing,
      useWhen: t.useWhen.slice(0, 160),
    }));
  const enabledTemplateIds = new Set(enabledTemplates.map((t) => t.id));

  const cueSummary = params.cues.map((cue) => ({
    paragraphIndex: cue.paragraphIndex,
    currentTemplateId: cue.templateId ?? cue.imageTemplate?.id ?? "default",
    character: cue.character ?? null,
    ...(cue.visibleCharacters?.length ? { visibleCharacters: cue.visibleCharacters } : {}),
    visualDescription: (cue.visualDescription ?? "").slice(0, 320),
    ...(cue.visualFocus ? { visualFocus: cue.visualFocus.slice(0, 160) } : {}),
    existingShotHint: cue.shotHint ?? null,
  }));
  const paragraphBlock = params.paragraphs
    .map((p) => `[${p.index}] ${p.text.slice(0, 800)}`)
    .join("\n\n");

  const userContent = [
    JSON.stringify({
      enabledTemplates,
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
          {
            role: "system",
            content: params.config.framingDirectorPromptOverride?.trim()
              ? `${MASTER_FRAMING_DIRECTOR_PROMPT}\n\nCUSTOM FRAMING DIRECTION GUIDANCE:\n${params.config.framingDirectorPromptOverride.trim()}`
              : MASTER_FRAMING_DIRECTOR_PROMPT,
          },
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
      const templateId = item.templateId && enabledTemplateIds.has(item.templateId) ? item.templateId : undefined;
      const templateReason = templateId && item.templateReason?.trim() ? item.templateReason.trim().slice(0, 240) : undefined;
      const shotHint = item.shotHint ?? PlannerShotHintSchema.safeParse(item).data;
      if (templateId || shotHint) {
        out.set(item.paragraphIndex, {
          ...(templateId ? { templateId } : {}),
          ...(templateReason ? { templateReason } : {}),
          ...(shotHint ? { shotHint } : {}),
        });
      }
    }
  } catch {
    // Graceful fallback to deterministic ShotDirector & Planner template selection
  } finally {
    clearTimeout(timer);
  }
  return out;
}
