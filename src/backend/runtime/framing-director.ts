import type { SpindleAPI } from "lumiverse-spindle-types";
import { z } from "zod";
import type { VisualNovelConfig } from "../../config.js";
import { resolveAiTokenBudget } from "../../config.js";
import { PlannerShotHintSchema, type PlannerShotHint, type SceneState } from "../../shared/contracts.js";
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

const TEMPLATE_NAME_ALIASES: Record<string, string> = {
  "character portrait": "portrait",
  "environment": "environment",
  "story action": "action",
  "detail / object": "detail",
  "full scene / ensemble": "ensemble",
  "two-shot dialogue": "two-shot",
  "cinematic wide establishing": "cinematic-wide",
  "dramatic close-up": "dramatic-closeup",
  "key visual / climax": "key-visual",
  "candid moment": "candid-moment",
  "over-the-shoulder dialogue": "over-the-shoulder",
  "first-person pov": "first-person-pov",
  "back-view / silhouette reveal": "back-view-silhouette",
  "dutch-angle tension": "dutch-tension",
  "intimate closeness": "intimate-closeup",
  "low-angle power": "low-angle-power",
  "high-angle vulnerability": "high-angle-vulnerable",
  "hands & gesture insert": "hands-gesture",
  "doorway / window frame": "framed-threshold",
  "mirror / reflection beat": "mirror-reflection",
};

/** Extracts normalized template IDs (oldest -> newest) from recentShots strings. */
export function extractRecentTemplateIds(recentShots?: readonly string[]): string[] {
  if (!recentShots?.length) return [];
  const ids: string[] = [];
  for (const raw of recentShots) {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed || trimmed === "unspecified") continue;
    const head = trimmed.split(/\s*[\[(]/, 1)[0]?.trim() ?? "";
    const alias = TEMPLATE_NAME_ALIASES[head];
    if (alias) {
      ids.push(alias);
    } else if (/^[a-z0-9][a-z0-9_-]{0,95}$/.test(head)) {
      ids.push(head);
    }
  }
  return ids;
}

function pickTwoShotAlternative(
  paragraphText: string,
  enabledIds: ReadonlySet<string>,
  recentlyUsed: readonly string[],
): { templateId: string; reason: string } | null {
  const lower = paragraphText.toLowerCase();
  const lastId = recentlyUsed.at(-1);
  const lastTwo = new Set(recentlyUsed.slice(-2));
  const choose = (candidates: Array<[string, string]>): { templateId: string; reason: string } | null => {
    for (const [id, reason] of candidates) {
      if (enabledIds.has(id) && !lastTwo.has(id)) return { templateId: id, reason };
    }
    for (const [id, reason] of candidates) {
      if (enabledIds.has(id) && id !== lastId) return { templateId: id, reason };
    }
    return null;
  };
  if (/\b(mirror|reflection|reflected|glass pane|vanity)\b/i.test(lower)) {
    return choose([
      ["mirror-reflection", "Cut to reflective composition instead of repeating two-shot"],
      ["dramatic-closeup", "Cut to close reaction framing instead of repeating two-shot"],
    ]);
  }
  if (/\b(hands?|fingers?|wrist|palm|clasps?|interlac(?:es?|ing)|passes?\s+(?:the|a)|slips?\s+(?:the|a)\s+\w+\s+into)\b/i.test(lower)) {
    return choose([
      ["hands-gesture", "Cut to hands and gesture insert instead of repeating two-shot"],
      ["intimate-closeup", "Cut to intimate close-up instead of repeating two-shot"],
      ["over-the-shoulder", "Cut to over-the-shoulder framing instead of repeating two-shot"],
    ]);
  }
  if (/\b(forehead|cheek|bedside|whisper(?:s|ed|ing)?\s+close|breath against|embrace[sd]?|holds?\s+close)\b/i.test(lower)) {
    return choose([
      ["intimate-closeup", "Cut to tight intimate closeness instead of repeating two-shot"],
      ["first-person-pov", "Cut to intimate POV reaction instead of repeating two-shot"],
      ["dramatic-closeup", "Cut to emotional close-up instead of repeating two-shot"],
    ]);
  }
  if (/\b(sobbing|weeps?|terrified|horrified|gasps?|wide-eyed|tears?|stunned|trembl(?:es?|ing)|blush(?:es|ed|ing)?|breathless|whisper(?:s|ed|ing)?)\b/i.test(lower)) {
    return choose([
      ["dramatic-closeup", "Cut to emotional close-up instead of repeating two-shot"],
      ["first-person-pov", "Cut to intimate POV reaction instead of repeating two-shot"],
      ["over-the-shoulder", "Cut to over-the-shoulder framing instead of repeating two-shot"],
      ["portrait", "Cut to character reaction portrait instead of repeating two-shot"],
    ]);
  }
  if (/\b(dread|threat(?:ens?|ening)?|betrayal|ambush|corners?|glare[sd]?|unease|suspicion|blade|gun|knife|confront(?:s|ed|ing)?)\b/i.test(lower)) {
    return choose([
      ["dutch-tension", "Cut to tilted tension framing instead of repeating two-shot"],
      ["over-the-shoulder", "Cut to tense over-the-shoulder framing instead of repeating two-shot"],
      ["dramatic-closeup", "Cut to dramatic reaction close-up instead of repeating two-shot"],
    ]);
  }
  if (/\b(leans?\s+(?:in|closer)|looks?\s+(?:straight|directly)\s+at\s+you|meets?\s+your\s+(?:eyes|gaze)|hands?\s+you|reaches?\s+(?:out|for)\s+your|touches?\s+your)\b/i.test(lower)) {
    return choose([
      ["first-person-pov", "Cut to direct first-person POV instead of repeating two-shot"],
      ["dramatic-closeup", "Cut to close reaction framing instead of repeating two-shot"],
      ["over-the-shoulder", "Cut to over-the-shoulder framing instead of repeating two-shot"],
    ]);
  }
  if (/\b(turns?\s+away|walks?\s+away|looks?\s+out\s+the\s+window|overlooking|threshold|doorway|silhouette)\b/i.test(lower)) {
    return choose([
      ["framed-threshold", "Cut to doorway/window frame-within-frame instead of repeating two-shot"],
      ["back-view-silhouette", "Cut to atmospheric rear view instead of repeating two-shot"],
      ["cinematic-wide", "Cut to wider environmental view instead of repeating two-shot"],
      ["candid-moment", "Cut to candid unposed moment instead of repeating two-shot"],
    ]);
  }
  return choose([
    ["over-the-shoulder", "Cut to over-the-shoulder dialogue framing for shot-reverse-shot variety"],
    ["candid-moment", "Cut to candid mid-moment beat instead of repeating two-shot"],
    ["first-person-pov", "Cut to immersive first-person POV instead of repeating two-shot"],
    ["dramatic-closeup", "Cut to expressive close-up instead of repeating two-shot"],
    ["portrait", "Cut to single-subject focus instead of repeating two-shot"],
  ]);
}

function sceneForCue(scenes: readonly SceneState[] | undefined, paragraphIndex: number): SceneState | undefined {
  if (!scenes?.length) return undefined;
  let active = scenes[0];
  for (const scene of scenes) {
    if (scene.startParagraph <= paragraphIndex) active = scene;
  }
  return active;
}

function summarizeSceneContext(scenes: readonly SceneState[] | undefined, previousScene?: SceneState | null) {
  if (!scenes?.length && !previousScene) return undefined;
  const prevLoc = previousScene?.environment?.location?.trim();
  const prevId = previousScene?.sceneId;
  const summarized = (scenes ?? []).map((scene) => {
    const loc = scene.environment.location;
    const isNewScene = Boolean(
      (prevId && scene.sceneId !== prevId)
      || (prevLoc && loc && prevLoc.toLowerCase() !== loc.toLowerCase())
      || (!previousScene && scene.startParagraph === 0),
    );
    const staging = scene.stagingState
      ? {
          ...(scene.stagingState.anchorFurniture ? { anchorFurniture: scene.stagingState.anchorFurniture } : {}),
          ...(scene.stagingState.proximity ? { proximity: scene.stagingState.proximity } : {}),
          ...(scene.stagingState.postures && Object.keys(scene.stagingState.postures).length
            ? { postures: scene.stagingState.postures }
            : {}),
        }
      : undefined;
    const attireStates = scene.attireStates && Object.keys(scene.attireStates).length > 0
      ? Object.fromEntries(
          Object.entries(scene.attireStates).map(([name, state]) => [
            name,
            [state.mode, state.summary].filter(Boolean).join(": ").slice(0, 140),
          ]),
        )
      : undefined;
    return {
      startParagraph: scene.startParagraph,
      isNewScene,
      location: loc,
      timeOfDay: scene.environment.timeOfDay,
      ...(scene.environment.weather ? { weather: scene.environment.weather } : {}),
      lighting: scene.environment.lighting,
      settingSummary: scene.environment.description.slice(0, 220),
      cast: scene.cast.slice(0, 8),
      ...(staging && Object.keys(staging).length > 0 ? { staging } : {}),
      ...(attireStates ? { attireStates } : {}),
    };
  });
  return {
    ...(prevLoc ? { previousLocation: prevLoc } : {}),
    scenes: summarized,
  };
}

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
    scenes?: readonly SceneState[] | undefined;
    previousScene?: SceneState | null | undefined;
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
      useWhen: t.useWhen.slice(0, 180),
    }));
  const enabledTemplateIds = new Set(enabledTemplates.map((t) => t.id));
  const recentTemplateIds = extractRecentTemplateIds(params.recentShots);
  const lastRecentTemplate = recentTemplateIds.at(-1);
  const avoidImmediateRepeatTemplateId =
    lastRecentTemplate === "two-shot"
      ? "two-shot"
      : (recentTemplateIds.length >= 2 && recentTemplateIds.at(-1) === recentTemplateIds.at(-2)
          ? recentTemplateIds.at(-1)
          : undefined);

  const sceneContext = summarizeSceneContext(params.scenes, params.previousScene);
  const prevLoc = params.previousScene?.environment?.location?.trim().toLowerCase();
  const prevId = params.previousScene?.sceneId;

  const cueSummary = params.cues.map((cue) => {
    const activeScene = sceneForCue(params.scenes, cue.paragraphIndex);
    const sceneLocation = activeScene?.environment?.location;
    const isNewScene = activeScene
      ? Boolean(
          (prevId && activeScene.sceneId !== prevId && cue.paragraphIndex === activeScene.startParagraph)
          || (prevLoc && sceneLocation && prevLoc !== sceneLocation.toLowerCase() && cue.paragraphIndex === activeScene.startParagraph)
          || (!params.previousScene && activeScene.startParagraph === 0 && cue.paragraphIndex === 0),
        )
      : undefined;
    return {
      paragraphIndex: cue.paragraphIndex,
      currentTemplateId: cue.templateId ?? cue.imageTemplate?.id ?? "default",
      ...(sceneLocation ? { sceneLocation } : {}),
      ...(isNewScene !== undefined ? { isNewScene } : {}),
      character: cue.character ?? null,
      ...(cue.visibleCharacters?.length ? { visibleCharacters: cue.visibleCharacters } : {}),
      visualDescription: (cue.visualDescription ?? "").slice(0, 320),
      ...(cue.visualFocus ? { visualFocus: cue.visualFocus.slice(0, 160) } : {}),
      existingShotHint: cue.shotHint ?? null,
    };
  });
  const paragraphBlock = params.paragraphs
    .map((p) => `[${p.index}] ${p.text.slice(0, 800)}`)
    .join("\n\n");

  const userContent = [
    JSON.stringify({
      enabledTemplates,
      ...(sceneContext ? { sceneContext } : {}),
      cues: cueSummary,
      ...(params.recentShots?.length ? { recentShots: params.recentShots.slice(-4) } : {}),
      ...(avoidImmediateRepeatTemplateId ? { avoidImmediateRepeatTemplateId } : {}),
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
        parameters: structuredJsonParametersFor(connection, resolveAiTokenBudget(params.config), params.config.parserParameters, "off"),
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

    const paragraphByIndex = new Map(params.paragraphs.map((p) => [p.index, p.text]));
    const sortedItems = [...parsed.data.cues].sort((a, b) => a.paragraphIndex - b.paragraphIndex);
    const rollingTemplates = [...recentTemplateIds];
    const requestedTemplates = sortedItems
      .map((item) => (item.templateId && enabledTemplateIds.has(item.templateId) ? item.templateId : undefined))
      .filter((tid): tid is string => Boolean(tid));
    const llmSpammedTwoShot = requestedTemplates.length >= 2 && requestedTemplates.every((tid) => tid === "two-shot");
    let turnTwoShotCount = 0;

    for (const item of sortedItems) {
      let templateId = item.templateId && enabledTemplateIds.has(item.templateId) ? item.templateId : undefined;
      let templateReason = templateId && item.templateReason?.trim() ? item.templateReason.trim().slice(0, 240) : undefined;
      const shotHint = item.shotHint ?? PlannerShotHintSchema.safeParse(item).data;

      // Guard against back-to-back two-shot repetition (across turns or within a turn)
      // and against multi-cue turns where the model defaulted every cue to two-shot.
      if (
        templateId === "two-shot" &&
        (rollingTemplates.at(-1) === "two-shot" || turnTwoShotCount >= 1 || llmSpammedTwoShot)
      ) {
        const alt = pickTwoShotAlternative(
          paragraphByIndex.get(item.paragraphIndex) ?? "",
          enabledTemplateIds,
          rollingTemplates,
        );
        if (alt) {
          templateId = alt.templateId;
          templateReason = alt.reason;
        }
      }

      if (templateId) {
        rollingTemplates.push(templateId);
        if (templateId === "two-shot") turnTwoShotCount += 1;
      }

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
