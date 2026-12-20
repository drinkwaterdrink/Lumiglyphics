import { z } from 'zod';
import { isFluxKleinModel, isFlux3KleinSquareModel } from './image-model-output.js';
import {
  type ModelOutputCapabilities,
  chooseModelOutput
} from './model-output-capabilities.js';

export const ImageOutputPlanSchema = z.object({
  requestedRatio: z.string().max(32).optional(),
  actualRatio: z.string().max(32).optional(),
  size: z.string().max(64).optional(),
  orientation: z.enum(['square', 'portrait', 'landscape', 'unknown']),
  parameters: z.record(z.string(), z.unknown()),
  source: z.enum(['live', 'catalogue', 'connection', 'raw-override', 'default']),
  summary: z.string().max(1024),
  warnings: z.array(z.string().max(500)),
  framingMode: z.enum(['smart', 'manual', 'default']).optional(),
  framingReason: z.string().max(400).optional(),
  uncertain: z.boolean().optional(),
}).strict();
export type ImageOutputPlan = z.infer<typeof ImageOutputPlanSchema>;

export interface ResolveImageOutputPlanOptions {
  capabilities?: ModelOutputCapabilities | undefined;
  parameters?: Record<string, unknown> | undefined;
  requestedRatio?: string | undefined;
  requestedSize?: string | undefined;
  resolutionPreference?: 'standard' | 'high' | 'ultra' | undefined;
  source?: 'live' | 'catalogue' | 'fallback' | undefined;
  modelId?: string | undefined;
}

function parseRatioNumbers(value: unknown): { width: number; height: number; value: number } | undefined {
  if (typeof value !== 'string') return undefined;
  const match = /^(\d+(?:\.\d+)?)[\:x*](\d+(?:\.\d+)?)$/.exec(value.trim());
  if (!match) return undefined;
  const w = Number(match[1]);
  const h = Number(match[2]);
  if (w <= 0 || h <= 0 || !Number.isFinite(w) || !Number.isFinite(h)) return undefined;
  return { width: w, height: h, value: w / h };
}

export function computeOrientation(
  ratioOrSize: string | undefined
): 'square' | 'portrait' | 'landscape' | 'unknown' {
  if (!ratioOrSize) return 'unknown';
  const parsed = parseRatioNumbers(ratioOrSize);
  if (!parsed) {
    if (ratioOrSize === '1:1' || ratioOrSize === 'square') return 'square';
    if (ratioOrSize.includes('portrait')) return 'portrait';
    if (ratioOrSize.includes('landscape')) return 'landscape';
    return 'unknown';
  }
  const ratio = parsed.value;
  if (Math.abs(ratio - 1.0) < 0.05) return 'square';
  if (ratio > 1.05) return 'landscape';
  return 'portrait';
}

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

function formatRatio(w: number, h: number): string {
  if (Number.isInteger(w) && Number.isInteger(h)) {
    const d = gcd(w, h);
    return `${w / d}:${h / d}`;
  }
  return `${w}:${h}`;
}

function formatRatioFromDimensions(dimensions: string): string | undefined {
  const parsed = parseRatioNumbers(dimensions);
  if (!parsed) return undefined;
  return formatRatio(parsed.width, parsed.height);
}

/**
 * Resolves the actual output geometry before shot composition and prompt compilation.
 * Route constraints (e.g. square-only FLUX.3 Klein) are enforced here with warnings.
 * Raw user overrides remain authoritative and are never modified.
 */
export function resolveImageOutputPlan(options: ResolveImageOutputPlanOptions): ImageOutputPlan {
  const {
    capabilities,
    parameters = {},
    requestedRatio: rawRequestedRatio,
    requestedSize,
    resolutionPreference,
    source = 'fallback',
    modelId = 'unknown'
  } = options;

  const warnings: string[] = [];

  // 1. Raw user overrides are authoritative
  if (parameters.rawRequestOverride !== undefined) {
    const rawOverride = parameters.rawRequestOverride;
    let overrideObj: Record<string, unknown> = {};
    if (typeof rawOverride === 'string') {
      try {
        overrideObj = JSON.parse(rawOverride) as Record<string, unknown>;
      } catch {
        // Leave empty if unparseable
      }
    } else if (rawOverride && typeof rawOverride === 'object') {
      overrideObj = rawOverride as Record<string, unknown>;
    }

    const rawAspect =
      (typeof overrideObj.aspect_ratio === 'string' ? overrideObj.aspect_ratio : undefined) ??
      (typeof overrideObj.aspectRatio === 'string' ? overrideObj.aspectRatio : undefined) ??
      (typeof parameters.aspectRatio === 'string' ? parameters.aspectRatio : undefined);

    const rawSize =
      (typeof overrideObj.size === 'string' ? overrideObj.size : undefined) ??
      (typeof parameters.size === 'string' ? parameters.size : undefined);

    const effectiveRatio = rawAspect ?? (rawSize ? formatRatioFromDimensions(rawSize) : undefined);
    const orientation = computeOrientation(effectiveRatio ?? rawSize);

    return ImageOutputPlanSchema.parse({
      requestedRatio: rawRequestedRatio !== 'default' ? rawRequestedRatio : undefined,
      actualRatio: effectiveRatio,
      size: rawSize,
      orientation,
      parameters: { ...parameters },
      source: 'raw-override',
      summary: 'Custom or model-specific raw output fields retained. Published values are checked before generation.',
      warnings: []
    });
  }

  const requestedRatio =
    rawRequestedRatio && rawRequestedRatio !== 'default' ? rawRequestedRatio : undefined;

  // 2. If capabilities are available, run chooseModelOutput
  const isLegacyKlein = isFluxKleinModel(modelId) && !isFlux3KleinSquareModel(modelId);
  const effectiveResolutionPref = isLegacyKlein ? 'standard' : resolutionPreference;
  if (capabilities) {
    const prepared = chooseModelOutput(capabilities, parameters, requestedRatio, effectiveResolutionPref);
    const preparedParams = prepared.parameters;
    const size = typeof preparedParams.size === 'string' ? preparedParams.size : undefined;

    let actualRatio: string | undefined;
    if (typeof preparedParams.aspectRatio === 'string') {
      actualRatio = preparedParams.aspectRatio;
    } else if (size) {
      actualRatio = formatRatioFromDimensions(size);
    }

    // Check for route-constrained mismatch (e.g. FLUX.3 Klein only supporting square)
    if (requestedRatio && actualRatio) {
      const reqParsed = parseRatioNumbers(requestedRatio);
      const actParsed = parseRatioNumbers(actualRatio);
      if (reqParsed && actParsed && Math.abs(reqParsed.value - actParsed.value) > 0.05) {
        warnings.push(
          `Selected model/route (${modelId}) does not offer requested aspect ratio ${requestedRatio}; mapped to closest supported shape ${actualRatio}.`
        );
      }
    }

    const isKlein = modelId && (/flux[-_.]?3.*klein/i.test(modelId) || modelId.includes('klein'));
    if (isKlein && size && (size === '2048x2048' || size === '4096x4096')) {
      warnings.push(`FLUX.3 Klein at ${size} frequently exceeds provider worker memory or execution limits. 1024×1024 or 1536×1536 recommended.`);
    }

    const orientation = computeOrientation(actualRatio ?? size);
    const planSource = source === 'live' ? 'live' : source === 'catalogue' ? 'catalogue' : 'connection';

    return ImageOutputPlanSchema.parse({
      requestedRatio,
      actualRatio,
      size,
      orientation,
      parameters: preparedParams,
      source: planSource,
      summary: prepared.summary,
      warnings
    });
  }

  // 3. Fallback when no capabilities are published
  const rawFallbackSize = typeof parameters.size === 'string' ? parameters.size : '1024x1024';
  const fallbackSize = isFlux3KleinSquareModel(modelId)
    ? (resolutionPreference === 'ultra' ? '4096x4096' : resolutionPreference === 'high' ? '2048x2048' : '1024x1024')
    : (isLegacyKlein && /(?:1536|2048|4096)/.test(rawFallbackSize)) ? '1024x1024' : rawFallbackSize;
  const fallbackRatio = requestedRatio ?? formatRatioFromDimensions(fallbackSize) ?? '1:1';
  const orientation = computeOrientation(fallbackRatio);

  return ImageOutputPlanSchema.parse({
    requestedRatio,
    actualRatio: fallbackRatio,
    size: fallbackSize,
    orientation,
    parameters: { ...parameters, size: fallbackSize },
    source: 'default',
    summary: `Default geometry (${fallbackRatio}, ${fallbackSize}); endpoint output capabilities unverified.`,
    warnings: requestedRatio ? [`Unverified output capabilities; requested ratio ${requestedRatio} set as default target.`] : []
  });
}

export interface SmartFramingInput {
  globalAspectRatio?: string | undefined;
  perPictureAspectRatio?: string | undefined;
  templateAspectRatio?: string | undefined;
  templateCategory?: string | undefined;
  templateId?: string | undefined;
  shotIntent?: string | undefined;
  subjectCount?: number | undefined;
  parameters?: Record<string, unknown> | undefined;
  capabilities?: ModelOutputCapabilities | undefined;
  modelId?: string | undefined;
}

export interface SmartFramingResult {
  requestedRatio?: string | undefined;
  smartApplied: boolean;
  reason: string;
  uncertain: boolean;
}

/** Deterministic Smart Framing selector honoring explicit overrides, fixed templates, and model capabilities. */
export function selectSmartFramingRatio(input: SmartFramingInput): SmartFramingResult {
  const params = input.parameters ?? {};
  if (params.rawRequestOverride !== undefined) {
    let rawObj: Record<string, unknown> = {};
    if (typeof params.rawRequestOverride === 'string') {
      try { rawObj = JSON.parse(params.rawRequestOverride) as Record<string, unknown>; } catch {}
    } else if (params.rawRequestOverride && typeof params.rawRequestOverride === 'object' && !Array.isArray(params.rawRequestOverride)) {
      rawObj = params.rawRequestOverride as Record<string, unknown>;
    }
    const explicit = (typeof rawObj.aspect_ratio === 'string' ? rawObj.aspect_ratio : undefined)
      ?? (typeof rawObj.aspectRatio === 'string' ? rawObj.aspectRatio : undefined)
      ?? (typeof rawObj.size === 'string' ? formatRatioFromDimensions(rawObj.size) : undefined);
    return { requestedRatio: explicit, smartApplied: false, reason: 'Explicit raw output parameters take precedence.', uncertain: false };
  }
  if (input.perPictureAspectRatio && input.perPictureAspectRatio !== 'default' && input.perPictureAspectRatio !== 'smart') {
    return { requestedRatio: input.perPictureAspectRatio, smartApplied: false, reason: `Manual picture framing (${input.perPictureAspectRatio}).`, uncertain: false };
  }
  if (input.perPictureAspectRatio !== 'smart' && input.templateAspectRatio && input.templateAspectRatio !== 'default') {
    return { requestedRatio: input.templateAspectRatio, smartApplied: false, reason: `Fixed template shape (${input.templateAspectRatio}).`, uncertain: false };
  }
  if (input.perPictureAspectRatio !== 'smart' && input.globalAspectRatio && input.globalAspectRatio !== 'default' && input.globalAspectRatio !== 'smart') {
    return { requestedRatio: input.globalAspectRatio, smartApplied: false, reason: `Global shape setting (${input.globalAspectRatio}).`, uncertain: false };
  }
  const smartWanted = input.perPictureAspectRatio === 'smart' || input.globalAspectRatio === 'smart';
  if (!smartWanted) {
    return { requestedRatio: undefined, smartApplied: false, reason: 'Template or connection default.', uncertain: false };
  }
  if (isFlux3KleinSquareModel(input.modelId)) {
    return { requestedRatio: '1:1', smartApplied: true, reason: 'Smart Framing: square-only model capability (1:1).', uncertain: false };
  }
  const caps = input.capabilities;
  const squareOnly = caps
    ? (caps.ratios ? caps.ratios.every((r) => r === '1:1' || r === 'auto') : caps.sizes.every((s) => computeOrientation(s) === 'square'))
    : false;
  if (squareOnly) {
    return { requestedRatio: '1:1', smartApplied: true, reason: 'Smart Framing: endpoint publishes square output only (1:1).', uncertain: false };
  }
  const subjectCount = input.subjectCount ?? 0;
  const cat = input.templateCategory ?? '';
  const tid = input.templateId ?? '';
  const intent = input.shotIntent ?? '';
  let target = '1:1';
  let reason = 'Smart Framing: balanced 1:1 framing.';
  if (cat === 'environment' || cat === 'wide' || cat === 'establishing' || subjectCount >= 2 || /establishing|wide|panorama|ensemble|group|two-shot/i.test(`${tid} ${intent}`)) {
    target = '16:9';
    reason = 'Smart Framing: wide 16:9 for environment or multi-subject blocking.';
  } else if (cat === 'object' || cat === 'document' || /prop|object|document|detail/i.test(`${tid} ${intent}`)) {
    target = '1:1';
    reason = 'Smart Framing: square 1:1 for prop or document detail.';
  } else if (cat === 'portrait' || subjectCount === 1 || /portrait|character|solo/i.test(`${tid} ${intent}`)) {
    target = '9:16';
    reason = 'Smart Framing: vertical 9:16 for single-character portrait.';
  }
  if (!caps && !input.modelId) {
    return { requestedRatio: '1:1', smartApplied: true, reason: 'Smart Framing: unknown model capability route; kept safe 1:1 default.', uncertain: true };
  }
  if (!caps) {
    return { requestedRatio: target, smartApplied: true, reason: `${reason} (unverified model capabilities)`, uncertain: true };
  }
  const resolved = resolveImageOutputPlan({ capabilities: caps, requestedRatio: target, modelId: input.modelId });
  return {
    requestedRatio: resolved.actualRatio ?? target,
    smartApplied: true,
    reason: resolved.actualRatio && resolved.actualRatio !== target
      ? `${reason} Adapted to supported ${resolved.actualRatio}.`
      : reason,
    uncertain: false,
  };
}
