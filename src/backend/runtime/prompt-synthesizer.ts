import type { SpindleAPI } from "lumiverse-spindle-types";
import { z } from "zod";
import type { VisualNovelConfig } from "../../config.js";
import { resolveAiTokenBudget } from "../../config.js";
import type { ImagePromptMetadata } from "../../shared/image-templates.js";
import type { ImagePromptProfileV2 } from "../../shared/image-prompt-profile-v2.js";
import type { ReferencePlan } from "../../shared/reference-plan.js";
import { MASTER_PROMPT_SYNTHESIZER_PROMPT } from "../../shared/master-system-prompts.js";
import { compactNegativePrompt } from "../../shared/prompt-length.js";
import { resolvePlannerConnection } from "./connections.js";
import type { ImageGenerationRequest } from "./image-review.js";
import { structuredJsonParametersFor } from "./planner.js";
import { jsonObject } from "./planner/json-repair.js";
import { createPromptAnchors, expandPromptAnchors } from "./prompt-anchors.js";
import { assertPromptProtection, promptProtection } from "./prompt-protection.js";
import { ensureFluxKleinTags } from "./prompt-rewrite.js";

export type ModelDialectCard = {
  dialect: string;
  model: string;
  maxCharacters: number;
  negativePolicy: "positive-only" | "native";
  syntaxRules: string[];
};

export type SynthesizerCueInput = {
  jobId: string;
  request: ImageGenerationRequest;
  metadata?: ImagePromptMetadata | undefined;
  referencePlan?: ReferencePlan | undefined;
  previousScenePrompt?: string | undefined;
};

export type SynthesizedPromptResult = {
  prompt: string;
  negativePrompt?: string | undefined;
  synthesized: boolean;
};

const SynthesizerResponseSchema = z.object({
  prompts: z.array(
    z.object({
      jobId: z.string().trim().min(1),
      prompt: z.string().trim().min(1).max(65000),
      negativePrompt: z.string().max(65000).optional().default(""),
    }),
  ).min(1).max(16),
});

function extractText(value: unknown): string {
  if (typeof value === "string") return value;
  const r = value as any;
  const body = r?.content ?? r?.text ?? r?.message?.content ?? r?.choices?.[0]?.message?.content ?? r?.choices?.[0]?.text ?? "";
  const raw = typeof body === "string"
    ? body
    : Array.isArray(body)
      ? body.filter((p: any) => p?.type === "text" && typeof p.text === "string").map((p: any) => p.text).join("\n")
      : "";
  return raw.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, "").trim();
}

function isPositiveOnly(profile?: ImagePromptProfileV2, modelId?: string): boolean {
  if (profile?.negativePolicy === "positive-only") return true;
  if (profile?.dialect === "ideogram-v4" || profile?.dialect === "flux3-klein" || profile?.dialect === "muse") return true;
  return Boolean(modelId && /ideogram|flux.*klein|muse/i.test(modelId));
}

/** Build a compact, live model dialect card from profileV2 so zero model quirks are hardcoded in the system prompt. */
export function buildModelDialectCard(profile: ImagePromptProfileV2, modelId?: string): ModelDialectCard {
  const positiveOnly = isPositiveOnly(profile, modelId);
  const rulesByDialect: Record<string, string[]> = {
    "flux3-klein": [
      "Open with medium and camera perspective.",
      "Include angle-bracket layout tags (<subject_name> or <character_name>) for each visible character.",
      "Do not use the word 'photorealistic'.",
      "Apply the 1/6th Background Rule: describe the background as shapes, silhouettes, and lighting gradients.",
      "Return negativePrompt as empty string \"\".",
    ],
    "ideogram-v4": [
      "Format prompt as valid Ideogram Direct JSON with high_level_description, style_description (aesthetics, lighting, photo, medium, color_palette), and compositional_deconstruction (background, elements with bboxes).",
      "Do not include angle-bracket tags like <character>.",
      "Return negativePrompt as empty string \"\".",
    ],
    muse: [
      "Write connected 5-part prose: medium & framing, subject & single action, physical anchoring, lighting consequences, and layout/typography lock.",
      "Preserve case-sensitive @Image1..@Image10 reference tags when provided.",
      "Avoid diffusion buzzwords ('photorealistic', '8K') and fashion safety triggers ('nude' -> 'warm beige', 'sheer' -> 'translucent gauzy').",
      "Return negativePrompt as empty string \"\".",
    ],
    "grok-imagine-2": [
      "Lead with principal subject and style medium; keep natural flowing prose.",
      "Return negativePrompt as empty string \"\".",
    ],
    "seedream-5": [
      "Use vivid natural-language visual prose with clear foreground/background depth.",
      "Return negativePrompt as empty string \"\".",
    ],
    "recraft-v4": [
      "Use clean graphic/photographic visual phrasing aligned with the active Recraft style.",
      "Return negativePrompt as empty string \"\".",
    ],
    novelai: [
      "Use clean Danbooru-style comma-separated tags with concise targeted negativePrompt.",
    ],
    anima: [
      "Use clean Danbooru-style comma-separated tags with concise targeted negativePrompt.",
    ],
  };

  return {
    dialect: profile.dialect,
    model: modelId || profile.exactModel || profile.dialect,
    maxCharacters: profile.hardMaxCharacters,
    negativePolicy: positiveOnly ? "positive-only" : "native",
    syntaxRules: rulesByDialect[profile.dialect] ?? [
      positiveOnly
        ? "Write cohesive natural-language visual prose; return negativePrompt as empty string \"\"."
        : "Write cohesive natural-language visual prose with a concise negativePrompt.",
    ],
  };
}

function ideogramTextForProtection(prompt: string): string {
  const trimmed = prompt.trim();
  if (!trimmed.startsWith("{")) return prompt;
  try {
    const obj = JSON.parse(trimmed) as {
      high_level_description?: unknown;
      compositional_deconstruction?: { background?: unknown; elements?: Array<{ desc?: unknown }> };
    };
    const parts: string[] = [];
    if (typeof obj.high_level_description === "string") parts.push(obj.high_level_description);
    if (typeof obj.compositional_deconstruction?.background === "string") parts.push(obj.compositional_deconstruction.background);
    if (Array.isArray(obj.compositional_deconstruction?.elements)) {
      for (const el of obj.compositional_deconstruction.elements) {
        if (typeof el?.desc === "string") parts.push(el.desc);
      }
    }
    return parts.length > 0 ? parts.join("\n") : prompt;
  } catch {
    return prompt;
  }
}

async function runSynthesizerCall(
  spindle: SpindleAPI,
  connection: NonNullable<Awaited<ReturnType<typeof resolvePlannerConnection>>>,
  items: SynthesizerCueInput[],
  config: VisualNovelConfig,
  userId: string | undefined,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<Map<string, SynthesizedPromptResult>> {
  const out = new Map<string, SynthesizedPromptResult>();
  for (const item of items) {
    out.set(item.jobId, {
      prompt: item.request.prompt,
      negativePrompt: item.request.negativePrompt,
      synthesized: false,
    });
  }
  if (items.length === 0 || signal.aborted) return out;

  const customOverride = config.promptSynthesizerOverride?.trim();
  const systemPrompt = customOverride
    ? `${MASTER_PROMPT_SYNTHESIZER_PROMPT}\n\n<custom_synthesizer_guidance>\n${customOverride}\n</custom_synthesizer_guidance>`
    : MASTER_PROMPT_SYNTHESIZER_PROMPT;

  const prepared = items.map((item) => {
    const profile = item.request.promptProfileV2;
    const isIdeo = profile?.dialect === "ideogram-v4";
    const protection = promptProtection(item.request.prompt, item.metadata, false);
    const anchors = isIdeo
      ? { entries: [], expandedCharacters: 0, maskedPrompt: item.request.prompt }
      : createPromptAnchors(item.request.prompt, protection, undefined, {
          ...(profile?.dialect ? { dialect: profile.dialect } : {}),
          style: item.request.styleSnapshot,
          maxPinnedCharacters: Math.floor((profile?.hardMaxCharacters ?? 4000) * 0.25),
        });
    const dialectCard = profile ? buildModelDialectCard(profile, item.request.model) : undefined;
    const wiredRefs = (item.referencePlan?.references ?? [])
      .filter((r) => typeof r.wireIndex === "number" && r.wireIndex >= 1)
      .map((r) => ({ index: r.wireIndex, role: r.role, subject: r.subject ?? r.label ?? null }));
    return {
      item,
      protection,
      anchors,
      payload: {
        jobId: item.jobId,
        target_model_dialect: dialectCard,
        active_style: item.request.styleSnapshot
          ? {
              medium: item.request.styleSnapshot.medium,
              prefix: item.request.styleSnapshot.prefix,
              suffix: item.request.styleSnapshot.suffix,
              palette: item.request.styleSnapshot.palette,
            }
          : null,
        content_fidelity: config.contentFidelityMode ?? "standard",
        framing_and_shots: item.request.shotSpec
          ? {
              template: item.metadata?.template?.name,
              shotSize: item.request.shotSpec.camera.shotSize,
              angle: item.request.shotSpec.camera.angle,
              lens: item.request.shotSpec.camera.lens,
              depthOfField: item.request.shotSpec.camera.depthOfField,
              composition: item.request.shotSpec.composition.mode,
              safeArea: item.request.shotSpec.safeArea,
              subjectPlacements: item.request.shotSpec.composition.subjectPlacements,
            }
          : null,
        cast_dna: item.metadata?.brief?.subjects ?? "",
        scene_brief: {
          scene: item.metadata?.brief?.scene ?? "",
          action: item.metadata?.brief?.action ?? "",
          lighting: item.metadata?.brief?.lighting ?? "",
          composition: item.metadata?.brief?.composition ?? "",
        },
        wired_references: wiredRefs,
        immutable_anchors: [...anchors.entries, ...(anchors.pinnedEntries ?? [])],
        baseline_compiled_prompt: anchors.maskedPrompt,
        baseline_negative_prompt: item.request.negativePrompt ?? "",
        ...(item.previousScenePrompt?.trim()
          ? { previous_scene_prompt: item.previousScenePrompt.trim().slice(0, 600) }
          : {}),
      },
    };
  });

  const maxTokens = resolveAiTokenBudget(config, Math.min(6000, items.length * 1400));
  const localAbort = new AbortController();
  const onAbort = () => localAbort.abort(signal.reason);
  signal.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => localAbort.abort(new Error("AI Prompt Synthesizer timed out")), timeoutMs);

  try {
    const rawResponse = await Promise.race([
      spindle.generate.raw({
        type: "raw",
        ...{ connection_id: connection.id, provider: connection.provider, model: connection.model },
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: `<scene_synthesis_payload>\n${JSON.stringify({ cues: prepared.map((p) => p.payload) })}\n</scene_synthesis_payload>`,
          },
        ],
        parameters: structuredJsonParametersFor(connection, maxTokens, config.parserParameters, "off"),
        reasoning: { source: "off" },
        signal: localAbort.signal,
        ...(userId ? { userId } : {}),
      }),
      new Promise<never>((_, reject) =>
        localAbort.signal.addEventListener("abort", () => reject(new Error("AI Prompt Synthesizer timed out")), { once: true }),
      ),
    ]);

    const text = extractText(rawResponse);
    if (!text) return out;
    const parsed = SynthesizerResponseSchema.safeParse(jsonObject(text));
    if (!parsed.success) return out;

    const byId = new Map(parsed.data.prompts.map((p) => [p.jobId, p]));
    for (const entry of prepared) {
      const candidate = byId.get(entry.item.jobId);
      if (!candidate) continue;
      const profile = entry.item.request.promptProfileV2;
      const posOnly = isPositiveOnly(profile, entry.item.request.model);
      const isIdeo = profile?.dialect === "ideogram-v4";
      const isKlein = profile?.dialect === "flux3-klein";
      const maxChars = profile?.hardMaxCharacters ?? entry.item.request.promptProfile?.maxCharacters ?? 10000;
      try {
        let neg = posOnly ? "" : compactNegativePrompt(candidate.negativePrompt ?? "");
        const expanded = expandPromptAnchors(candidate.prompt, entry.anchors, neg);
        let pos = expanded.prompt;
        if (isKlein) {
          pos = ensureFluxKleinTags(pos, entry.item.metadata?.brief);
          neg = "";
        } else if (isIdeo) {
          // Ideogram Direct JSON must stay valid JSON
          if (!pos.trim().startsWith("{")) continue;
          JSON.parse(pos.trim());
          neg = "";
        }
        if (pos.length + neg.length > maxChars) continue;
        assertPromptProtection(isIdeo ? ideogramTextForProtection(pos) : pos, entry.protection);
        out.set(entry.item.jobId, {
          prompt: pos,
          ...(posOnly ? {} : { negativePrompt: neg }),
          synthesized: true,
        });
      } catch {
        // Guard caught a DNA drop, malformed anchor, or bad JSON — keep deterministic V2 baseline safely.
      }
    }
  } catch {
    // Timeout or provider error — keep deterministic V2 baselines cleanly.
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
  }
  return out;
}

/**
 * Optional AI Image Prompt Synthesizer supporting both:
 * - "batched": 1 single LLM call synthesizing all cues for the turn together (best cross-shot continuity & lowest latency).
 * - "per-picture": simultaneous parallel calls (one dedicated call per cue for maximum detail).
 * Always falls back cleanly per cue to the deterministic V2 compiled prompt if validation fails or times out.
 */
export async function synthesizeImagePrompts(
  spindle: SpindleAPI,
  input: {
    mode: "batched" | "per-picture";
    items: SynthesizerCueInput[];
    config: VisualNovelConfig;
    userId?: string | undefined;
    signal: AbortSignal;
  },
): Promise<Map<string, SynthesizedPromptResult>> {
  const fallback = new Map<string, SynthesizedPromptResult>();
  for (const item of input.items) {
    fallback.set(item.jobId, {
      prompt: item.request.prompt,
      negativePrompt: item.request.negativePrompt,
      synthesized: false,
    });
  }
  if (input.items.length === 0 || input.signal.aborted || typeof spindle.generate?.raw !== "function") {
    return fallback;
  }
  const connection = await resolvePlannerConnection(spindle, input.config, input.userId).catch(() => null);
  if (!connection || input.signal.aborted) return fallback;

  if (input.mode === "batched" || input.items.length === 1) {
    return runSynthesizerCall(spindle, connection, input.items, input.config, input.userId, input.signal, 25000);
  }

  // Parallel per-picture synthesis: fire one focused call per picture simultaneously.
  const perCueMaps = await Promise.all(
    input.items.map((item) =>
      runSynthesizerCall(spindle, connection, [item], input.config, input.userId, input.signal, 20000),
    ),
  );
  const merged = new Map<string, SynthesizedPromptResult>();
  for (const m of perCueMaps) {
    for (const [k, v] of m.entries()) merged.set(k, v);
  }
  return merged;
}
