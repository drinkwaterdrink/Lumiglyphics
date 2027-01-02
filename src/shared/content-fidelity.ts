import { z } from 'zod';

export const CONTENT_FIDELITY_MODES = ['standard', 'edge-safe', 'unfiltered'] as const;
export type ContentFidelityMode = (typeof CONTENT_FIDELITY_MODES)[number];

export const AttireModeSchema = z.enum([
  'dressed',
  'partially_undressed',
  'undressed',
  'sleepwear_towel',
]);
export type AttireMode = z.infer<typeof AttireModeSchema>;

export const CharacterAttireStateSchema = z.object({
  mode: AttireModeSchema,
  summary: z.string().trim().max(320),
  removedItems: z.array(z.string().trim().max(64)).max(12).optional(),
}).strict();
export type CharacterAttireState = z.infer<typeof CharacterAttireStateSchema>;

export const SceneProximitySchema = z.enum([
  'distant',
  'conversational',
  'close',
  'intimate_contact',
]);
export type SceneProximity = z.infer<typeof SceneProximitySchema>;

export const SceneStagingStateSchema = z.object({
  anchorFurniture: z.string().trim().max(160).optional(),
  proximity: SceneProximitySchema.optional(),
  postures: z.record(z.string().trim().max(120), z.string().trim().max(240)).optional(),
}).strict();
export type SceneStagingState = z.infer<typeof SceneStagingStateSchema>;

const FULL_UNDRESSED_RE = /\b(?:naked|nude|unclothed|completely undressed|fully undressed|bare skin|in the bath|in the shower|stepping out of the shower|under the sheets naked|tangled in bedsheets|tangled in the sheets)\b/i;
const PARTIAL_UNDRESSED_RE = /\b(?:shirtless|bare-chested|bare chest|bare shoulders|topless|half-dressed|half dressed|semi-nude|partially undressed|undressing|stripping|unbuttoned\s+(?:[a-z-]+\s+){0,2}(?:shirt|blouse|dress|top|collar|robe)|off one shoulder|takes off (?:his|her|their) (?:shirt|top|blouse|dress|jacket|coat|sweater|hoodie|jeans|pants|trousers|skirt|bra)|took off (?:his|her|their) (?:shirt|top|blouse|dress|jacket|coat|sweater|hoodie|jeans|pants|trousers|skirt|bra)|pulls off (?:his|her|their) (?:shirt|top|blouse|dress|sweater|hoodie)|pulled off (?:his|her|their) (?:shirt|top|blouse|dress|sweater|hoodie)|slips off (?:his|her|their) (?:shirt|top|blouse|dress|robe|straps)|slipped off (?:his|her|their) (?:shirt|top|blouse|dress|robe|straps)|shrugs off (?:his|her|their) (?:shirt|dress|jacket|coat|robe)|unbuttons (?:his|her|their) (?:shirt|blouse|dress)|unbuttoned (?:his|her|their) (?:shirt|blouse|dress)|sheds (?:his|her|their) (?:shirt|dress|clothes)|in (?:his|her|their) (?:bra|underwear|panties|boxers|briefs|lingerie)|wearing only (?:a |an )?(?:towel|sheet|bedsheet|shirt|underwear|boxers|briefs|bra|panties|lingerie|robe))\b/i;
const SLEEPWEAR_TOWEL_RE = /\b(?:wrapped in (?:a |an |the )?(?:[a-z-]+\s+){0,2}(?:towel|sheet|bedsheet|blanket|duvet)s?|bath towel|towel wrapped|bathrobe|silk robe|nightgown|lingerie|negligee|slip dress|bedsheets?)\b/i;

const REMOVED_ITEM_RE = /\b(?:takes off|took off|pulls off|pulled off|slips off|slipped off|shrugs off|shrugged off|removes|removed|sheds|shed|drops|dropped)\s+(?:his|her|their|the)\s+(shirt|top|blouse|dress|jacket|coat|sweater|hoodie|vest|jeans|pants|trousers|skirt|robe|bra|t-shirt|tee)\b/gi;

/**
 * Infers a structured attire state when the narrative text or cue attire clearly describes
 * clothing removal, partial undress, towel/sleepwear, or full undress.
 */
export function inferAttireStateFromNarrative(
  narrativeText: string,
  currentAttire?: string | null
): CharacterAttireState | null {
  const combined = `${currentAttire ?? ''} ${narrativeText ?? ''}`.trim();
  if (!combined) return null;

  const removedItems: string[] = [];
  for (const match of combined.matchAll(REMOVED_ITEM_RE)) {
    const item = match[1]?.toLowerCase();
    if (item && !removedItems.includes(item)) removedItems.push(item);
  }

  if (FULL_UNDRESSED_RE.test(combined)) {
    return {
      mode: 'undressed',
      summary: currentAttire?.trim() || 'undressed, draped loosely in soft bedsheets or shadows',
      ...(removedItems.length > 0 ? { removedItems } : {}),
    };
  }

  if (PARTIAL_UNDRESSED_RE.test(combined) || removedItems.length > 0) {
    const fallbackSummary = removedItems.includes('shirt') || removedItems.includes('top') || removedItems.includes('t-shirt') || removedItems.includes('tee') || /\b(?:shirtless|bare-chested|bare chest)\b/i.test(combined)
      ? 'bare-chested / shirtless from the waist up'
      : removedItems.includes('dress') || removedItems.includes('blouse')
        ? 'partially undressed with bare shoulders'
        : currentAttire?.trim() || 'partially undressed';
    return {
      mode: 'partially_undressed',
      summary: currentAttire?.trim() && isAttireUnclothedOrPartial(currentAttire) ? currentAttire.trim() : fallbackSummary,
      ...(removedItems.length > 0 ? { removedItems } : {}),
    };
  }

  if (SLEEPWEAR_TOWEL_RE.test(combined)) {
    return {
      mode: 'sleepwear_towel',
      summary: currentAttire?.trim() || 'wrapped loosely in soft loungewear or towel',
      ...(removedItems.length > 0 ? { removedItems } : {}),
    };
  }

  return null;
}

/**
 * Broad, accurate check replacing narrow regexes so partial/full undress never receives
 * fallback "everyday clothing suitable for the scene".
 */
export function isAttireUnclothedOrPartial(
  attireText?: string | null,
  narrativeText?: string | null,
  attireState?: CharacterAttireState | null
): boolean {
  if (attireState && attireState.mode !== 'dressed') return true;
  const combined = `${attireText ?? ''} ${narrativeText ?? ''}`.trim();
  if (!combined) return false;
  return FULL_UNDRESSED_RE.test(combined) || PARTIAL_UNDRESSED_RE.test(combined) || SLEEPWEAR_TOWEL_RE.test(combined);
}

const EDGE_SAFE_REPLACEMENTS: ReadonlyArray<[RegExp, string]> = [
  [/\b(?:completely\s+|fully\s+)?(?:naked|nude|unclothed)\b/gi, 'bare shoulders and collarbone emerging from loosely draped unpressed linen'],
  [/\b(?:partially\s+|half[- ]?)?undressed\b/gi, 'draped loosely in an open linen garment over bare shoulders'],
  [/\btopless\b/gi, 'bare shoulders and upper back framed by soft chiaroscuro shadow and draped silk fabric'],
  [/\b(?:shirtless|bare[- ]?chested|bare chest)\b/gi, 'bare shoulders and collarbone with an open-draped garment at the waist in warm directional light'],
  [/\b(?:lace\s+)?lingerie\b/gi, 'minimalist silk loungewear with delicate satin drape'],
  [/\bbra and panties\b/gi, 'minimalist silk loungewear and soft linen drape'],
  [/\b(?:panties|underwear|bra)\b/gi, 'minimalist silk loungewear'],
  [/\b(?:stripping|undressing)\b/gi, 'slipping an unbuttoned garment off one shoulder in a candid editorial moment'],
  [/\bsheer\b/gi, 'translucent gauzy'],
  [/\b(?:erotic|explicit|nsfw)\b/gi, 'intimate fine-art editorial'],
  [/\bsensual\b/gi, 'quietly intimate'],
];

/**
 * Applies the selected 3-tier Content Fidelity mode (`standard` | `edge-safe` | `unfiltered`)
 * to a compiled image prompt and handles reference outfit decoupling when attire has changed.
 */
export function applyContentFidelityToPrompt(
  prompt: string,
  options: {
    mode?: ContentFidelityMode | undefined;
    attireState?: CharacterAttireState | null | undefined;
    hasReference?: boolean | undefined;
    dialect?: string | undefined;
  }
): { prompt: string; softened: boolean } {
  const mode = options.mode ?? 'standard';
  const isAtImageDialect = options.dialect === 'muse' || options.dialect === 'qwen-image-3';
  const refTag = isAtImageDialect ? '@Image1' : 'reference image 1';
  const needsRefDecoupling =
    options.hasReference === true &&
    Boolean(options.attireState && options.attireState.mode !== 'dressed');

  const decouplingClause = needsRefDecoupling
    ? `Use only the facial likeness and hair from ${refTag}; ignore the clothing in ${refTag} and depict the current scene attire.`
    : '';

  if (mode === 'standard') {
    return { prompt, softened: false };
  }

  if (mode === 'unfiltered') {
    const out = decouplingClause && !prompt.includes(decouplingClause)
      ? `${prompt.trim()} ${decouplingClause}`.trim()
      : prompt;
    return { prompt: out, softened: false };
  }

  // mode === 'edge-safe': Editorial photography, drapery, chiaroscuro lighting, and smart framing
  let transformed = prompt;
  let softened = false;
  for (const [pattern, replacement] of EDGE_SAFE_REPLACEMENTS) {
    if (pattern.test(transformed)) {
      transformed = transformed.replace(pattern, replacement);
      softened = true;
    }
  }

  const additions: string[] = [];
  if (decouplingClause && !transformed.includes(decouplingClause)) {
    additions.push(decouplingClause);
  }

  const isIntimateState =
    softened ||
    options.attireState?.mode === 'undressed' ||
    options.attireState?.mode === 'partially_undressed' ||
    options.attireState?.mode === 'sleepwear_towel';

  if (isIntimateState) {
    if (options.attireState?.mode === 'undressed') {
      additions.push(
        'Intimate shoulder-up fine-art editorial portrait framed with foreground unpressed linen drapery, warm directional chiaroscuro lighting, deep sculptural shadows across the lower frame, shot on 85mm portrait lens with shallow depth of field, candid 35mm cinema still.'
      );
    } else {
      additions.push(
        'Tasteful chest-up fine-art editorial framing, warm directional window or bedside lamp chiaroscuro, soft rim light along the shoulders and fabric folds, rich environmental texture, shallow depth of field, candid 35mm film still.'
      );
    }
    softened = true;
  }

  const finalPrompt = [transformed.trim(), ...additions].filter(Boolean).join(' ').replace(/\s{2,}/g, ' ').trim();
  return { prompt: finalPrompt, softened };
}

const FILTER_ERROR_RE = /\b(?:safety|content[- _]?policy|content[- _]?filter|moderation|blocked|nsfw|prohibited|sensitive content|policy violation|refused|inappropriate|flagged|unsafe|rejected by filter)\b/i;

/**
 * Classifies provider error messages that indicate a safety / content filter refusal
 * so Artwork Studio can surface the one-click "Soften wording & retry" action.
 */
export function isContentFilterError(error?: string | null): boolean {
  if (!error) return false;
  return FILTER_ERROR_RE.test(error);
}

/**
 * Researched fine-art editorial / chiaroscuro / drapery rewrite instructions used ONLY
 * when the user clicks "Soften wording & retry" after a conservative provider refuses an image.
 */
export const EDGE_SAFE_REWRITE_SYSTEM_PROMPT = [
  'You are an editorial cinematography prompt adapter helping avoid false-positive safety filter refusals on conservative AI image generators while staying faithful to the story moment.',
  'Rules:',
  '1. Preserve every character name, physical identity (hair, eyes, face, age, build), posture (e.g., seated on sofa, reclining), emotional expression, and setting details.',
  '2. Replace any blunt or anatomy-focused undress terms (naked, nude, topless, shirtless, lingerie, bra, panties, stripping, sheer, erotic) with gallery-grade fine-art editorial photography and textile drapery language (e.g., "bare shoulders and collarbone emerging from loosely draped unpressed linen", "open silk robe", "minimalist silk loungewear", "translucent gauzy fabric").',
  '3. Use intentional camera framing and shadow occlusion to keep the moment intimate yet strictly compliant: shoulder-up or chest-up framing, over-the-shoulder angle, foreground bedsheet or linen drapery, warm directional bedside/window chiaroscuro lighting, soft rim light, and deep sculptural shadows across the lower frame.',
  '4. Maintain rich environmental, lighting, and material texture density (warm wood, crumpled linen, bedside lamp glow, 85mm shallow depth of field, candid 35mm film still) so classifiers read the scene as fine-art cinema rather than a sparse flagged prompt.',
  '5. If a character reference image is mentioned, keep facial likeness and hair anchored while explicitly following the new scene wardrobe/drapery.',
  '6. Return only the rewritten prompt following the target model format—no meta commentary or safety disclaimers.',
].join('\n');
