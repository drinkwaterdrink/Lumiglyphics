/**
 * Inline dialogue text effects: the closed catalogue.
 *
 * Authors (or the chat model, or a display regex rule) wrap words in a tag,
 * e.g. `<shake>No!</shake>` or `<rainbow>magic</rainbow>`. Tags are
 * case-insensitive and may nest (`<rainbow><wave>la la</wave></rainbow>`).
 * The dialogue formatter (src/frontend/stage/rich-text.ts) turns each
 * matched pair into `<span data-vn-text-fx="<id>">`, and
 * src/frontend/stage/text-effects.ts decorates per-letter effects in the DOM.
 * Styling lives in src/frontend/theme/text-effects-css.ts.
 *
 * This module is host-neutral (no DOM, no browser APIs) so the settings
 * panel, the stage, the backend, tests, and docs can all read the same list.
 *
 * Owner: the text-effects implementation. The settings panel must render its
 * reference card generically from TEXT_EFFECT_CATALOGUE, never from a copy.
 */
export const TEXT_EFFECT_IDS = [
  "shake",
  "tremble",
  "wave",
  "bounce",
  "rainbow",
  "glow",
  "pulse",
  "glitch",
  "whisper",
  "shout",
  "fade",
  "float",
  "burn",
  "frost",
  "sway",
  "slam",
  "dread",
] as const;

export type TextEffectId = (typeof TEXT_EFFECT_IDS)[number];

export type TextEffectInfo = {
  id: TextEffectId;
  /** Short human label, e.g. "Shake". */
  label: string;
  /** One sentence: what it looks like and when to use it. */
  description: string;
  /** Raw markup example an author can copy, e.g. `<shake>Get down!</shake>`. */
  example: string;
  /** True when the effect animates each letter separately. */
  perLetter: boolean;
  /** True when the effect moves (frozen in "static" mode and under reduced motion). */
  motion: boolean;
};

export const TEXT_EFFECT_CATALOGUE: readonly TextEffectInfo[] = [
  { id: "shake", label: "Shake", description: "Letters jolt hard and fast. Shouts, impacts, fear.", example: "<shake>Get down!</shake>", perLetter: true, motion: true },
  { id: "tremble", label: "Tremble", description: "A small nervous quiver. Cold, nerves, holding back tears.", example: "<tremble>I-I'm fine.</tremble>", perLetter: true, motion: true },
  { id: "wave", label: "Wave", description: "Letters ripple up and down in turn. Sing-song, teasing, dreamy.", example: "<wave>La la la~</wave>", perLetter: true, motion: true },
  { id: "bounce", label: "Bounce", description: "Letters hop one after another. Excited, cheerful.", example: "<bounce>We won!</bounce>", perLetter: true, motion: true },
  { id: "rainbow", label: "Rainbow", description: "Colours flow through the letters. Magic, wonder, silliness.", example: "<rainbow>Magic!</rainbow>", perLetter: true, motion: true },
  { id: "glow", label: "Glow", description: "A soft, breathing light around the words. Spells, revelations.", example: "<glow>The seal breaks.</glow>", perLetter: false, motion: true },
  { id: "pulse", label: "Pulse", description: "Words swell like a heartbeat. Emphasis, longing.", example: "<pulse>Ba-dump.</pulse>", perLetter: false, motion: true },
  { id: "glitch", label: "Glitch", description: "Colour split with sudden digital tearing. Machines, corruption.", example: "<glitch>SYSTEM ERROR</glitch>", perLetter: true, motion: true },
  { id: "whisper", label: "Whisper", description: "Small, faint, slightly italic. Secrets, asides.", example: "<whisper>don't tell anyone</whisper>", perLetter: false, motion: false },
  { id: "shout", label: "Shout", description: "Large and bold; each letter punches in. Yelling.", example: "<shout>STOP!</shout>", perLetter: true, motion: true },
  { id: "fade", label: "Fade", description: "Letters drift in slowly, then flicker like a ghost. Memories, the uncanny.", example: "<fade>Remember me...</fade>", perLetter: true, motion: true },
  { id: "float", label: "Float", description: "Letters drift weightlessly up and down. Zero-gravity, spirits, serenity.", example: "<float>Drifting away...</float>", perLetter: true, motion: true },
  { id: "burn", label: "Burn", description: "Smoldering ember glow with heat-shimmer flicker. Fire, fury, curses.", example: "<burn>Burn it all.</burn>", perLetter: true, motion: true },
  { id: "frost", label: "Frost", description: "Crystalline icy tint with a brittle shimmer. Winter, cold resolve.", example: "<frost>Frozen solid.</frost>", perLetter: true, motion: true },
  { id: "sway", label: "Sway", description: "Letters tilt gently side to side like a pendulum. Hypnosis, lullabies.", example: "<sway>Sleep now...</sway>", perLetter: true, motion: true },
  { id: "slam", label: "Slam", description: "Heavy letters drop in with forceful weight. Impacts, revelations.", example: "<slam>GUILTY.</slam>", perLetter: true, motion: true },
  { id: "dread", label: "Dread", description: "Slow ominous breathing shadow and unsettling tension. Horror, foreboding.", example: "<dread>Don't look behind you.</dread>", perLetter: false, motion: true },
];

/**
 * A short, ready-to-paste instruction that teaches a chat model (character
 * card, lorebook entry, or preset) to use the tags above sparingly. The
 * settings panel shows it with a Copy button. Owner: text-effects.
 */
export const TEXT_EFFECT_AUTHOR_GUIDE: string = [
  "Text effects: in dialogue you may wrap a few words in one of these tags to style them in the visual novel:",
  TEXT_EFFECT_CATALOGUE.map((effect) => `<${effect.id}>`).join(" "),
  "Examples: \"<shake>Get down!</shake>\", \"<whisper>don't tell anyone</whisper>\", \"<rainbow><wave>la la la</wave></rainbow>\".",
  "Use them rarely (at most one or two per reply), only for strong moments, wrap only the words that need it, and always close every tag.",
].join("\n");

const TEXT_EFFECT_ID_SET: ReadonlySet<string> = new Set(TEXT_EFFECT_IDS);

export function isTextEffectId(value: unknown): value is TextEffectId {
  return typeof value === "string" && TEXT_EFFECT_ID_SET.has(value);
}

/** The data attribute the formatter writes on effect spans. */
export const TEXT_EFFECT_ATTRIBUTE = "data-vn-text-fx";

/**
 * Matches one raw effect tag, opening or closing, case-insensitive:
 * `<shake>`, `</SHAKE>`, `< wave >`. Group 1 is "/" for a closing tag,
 * group 2 the effect id. Attributes are not part of the syntax.
 */
export const TEXT_EFFECT_TAG_PATTERN: RegExp = new RegExp(
  `<\\s*(\\/?)\\s*(${TEXT_EFFECT_IDS.join("|")})\\s*>`,
  "gi",
);

/**
 * Remove effect tags from text that is read aloud (TTS) or sent as prompt
 * text (planner, presentation decisions). Only the catalogue tags are
 * removed; the words inside stay. Other markup is left unchanged.
 */
export function stripTextEffectTags(text: string): string {
  if (!text || text.indexOf("<") === -1) return text;
  return text.replace(new RegExp(TEXT_EFFECT_TAG_PATTERN.source, "gi"), "");
}

const ENTITY_MAP: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": "\"",
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

/**
 * Clean display/HTML/Markdown formatting into plain speakable text for TTS.
 * Never mutates stage display text; only applied to outbound TTS & cache keys.
 */
export function prepareSpeechText(text: string): string {
  if (!text) return "";
  let out = stripTextEffectTags(text);
  // Drop furigana ruby annotations and replace line breaks with spaces before stripping tags.
  out = out.replace(/<r[tp]\b[^>]*>[\s\S]*?<\/r[tp]>/gi, "");
  out = out.replace(/<br\s*\/?>/gi, " ");
  out = out.replace(/<[^>]+>/g, "");
  out = out.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/gi, (m) => ENTITY_MAP[m.toLowerCase()] ?? m);
  // Strip Markdown formatting delimiters cleanly without touching stage text.
  out = out.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  out = out.replace(/^\s{0,3}#{1,6}\s+/gm, "");
  out = out.replace(/^\s*>\s*/gm, "");
  out = out.replace(/\*\*/g, "").replace(/__/g, "").replace(/~~/g, "").replace(/`/g, "");
  out = out.replace(/\*/g, "");
  out = out.replace(/(^|[^\w])_([^_\n]+)_([^\w]|$)/g, "$1$2$3");
  return out.replace(/[ \t\r\n]+/g, " ").trim();
}

export interface TextEffectAnnotation {
  paragraphIndex: number;
  quote: string;
  effect: TextEffectId;
}

function normalizeQuotesForMatch(text: string): string {
  return text.replace(/[\u2018\u2019\u2032]/g, "'").replace(/[\u201C\u201D\u2033]/g, '"');
}

function findQuoteSpan(text: string, quote: string): { start: number; end: number } | null {
  if (!text || !quote) return null;
  const normText = normalizeQuotesForMatch(text);
  const normQuote = normalizeQuotesForMatch(quote);
  const startsWord = /^\w/.test(normQuote);
  const endsWord = /\w$/.test(normQuote);
  let from = 0;
  while (from <= normText.length - normQuote.length) {
    const pos = normText.indexOf(normQuote, from);
    if (pos === -1) return null;
    const end = pos + normQuote.length;
    const leftOk = !startsWord || pos === 0 || !/\w/.test(normText[pos - 1]!);
    const rightOk = !endsWord || end === normText.length || !/\w/.test(normText[end]!);
    if (leftOk && rightOk) return { start: pos, end };
    from = pos + 1;
  }
  return null;
}

/**
 * Validate and normalize sidecar-generated inline text effect annotations against
 * the actual turn paragraphs. Guarantees every quote is a verbatim (or smart-quote
 * equivalent) substring on clean word boundaries so the sidecar can never rewrite
 * or hallucinate dialogue text.
 */
export function normalizeTextEffectAnnotations(
  raw: unknown,
  paragraphs: readonly { index: number; text: string }[],
): TextEffectAnnotation[] {
  if (!Array.isArray(raw) || !paragraphs.length) return [];
  const byIndex = new Map<number, string>();
  for (const p of paragraphs) byIndex.set(p.index, p.text);
  const perParagraphCount = new Map<number, number>();
  const out: TextEffectAnnotation[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (out.length >= 16) break;
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const paragraphIndex = typeof rec.paragraphIndex === "number" && Number.isInteger(rec.paragraphIndex)
      ? rec.paragraphIndex
      : -1;
    const paragraphText = byIndex.get(paragraphIndex);
    if (!paragraphText) continue;
    const effect = typeof rec.effect === "string" ? rec.effect.trim().toLowerCase() : "";
    if (!isTextEffectId(effect)) continue;
    const rawQuote = typeof rec.quote === "string" ? rec.quote.trim() : "";
    if (!rawQuote || rawQuote.length > 64 || rawQuote.includes("<") || rawQuote.includes(">")) continue;
    const span = findQuoteSpan(paragraphText, rawQuote);
    if (!span) continue;
    const verbatim = paragraphText.slice(span.start, span.end);
    if ((perParagraphCount.get(paragraphIndex) ?? 0) >= 2) continue;
    const dedupeKey = `${paragraphIndex}::${verbatim.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    perParagraphCount.set(paragraphIndex, (perParagraphCount.get(paragraphIndex) ?? 0) + 1);
    out.push({ paragraphIndex, quote: verbatim, effect });
  }
  return out;
}

/**
 * Wrap verbatim quotes in `<effect>quote</effect>` tags on a paragraph.
 * Skips paragraphs that already contain manual text-effect tags so author or
 * preset tags always take priority and never double-wrap.
 */
export function applyTextEffectAnnotations(
  text: string,
  annotations: readonly TextEffectAnnotation[],
): string {
  if (!text || !annotations.length) return text;
  if (new RegExp(TEXT_EFFECT_TAG_PATTERN.source, "i").test(text)) return text;
  let result = text;
  for (const ann of annotations) {
    if (!ann.quote || ann.quote.includes("<") || ann.quote.includes(">")) continue;
    const span = findQuoteSpan(result, ann.quote);
    if (!span) continue;
    // Avoid nesting inside a tag we just inserted earlier in this loop (ignoring void tags like <br>/<hr>/<img>).
    const before = result.slice(0, span.start);
    const openTags = (before.match(/<(?!br\b|hr\b|img\b|wbr\b)[a-z]+\b[^>]*>/gi) ?? []).length;
    const closeTags = (before.match(/<\/[a-z]+>/gi) ?? []).length;
    if (openTags > closeTags) continue;
    const exact = result.slice(span.start, span.end);
    result = `${before}<${ann.effect}>${exact}</${ann.effect}>${result.slice(span.end)}`;
  }
  return result;
}

const PRESET_EXPRESSIVE_TAG_MAP: Record<string, TextEffectId | null> = {
  whispering: "whisper",
  quiet: "whisper",
  trembling: "tremble",
  angry: "burn",
  excited: "bounce",
  dizzy: "sway",
  crying: "fade",
  anxious: "pulse",
  hurt: "shake",
  intoxicated: "wave",
  deadpan: null,
  shout: "shout",
};

const PRESET_EXPRESSIVE_TAG_RE = new RegExp(
  `<\\s*(\\/?)\\s*(${Object.keys(PRESET_EXPRESSIVE_TAG_MAP).join("|")})(?:\\s+[^>]*)?\\s*>`,
  "gi",
);

/**
 * Normalizes preset-authored expressive dialogue tags (e.g. Deux Ex Machina 5's
 * <whispering>, <trembling>, <angry>, <deadpan>) onto Lumiglyphics's native
 * text-effect catalogue tags (<whisper>, <tremble>, <burn>, etc.) while
 * unwrapping <deadpan> to plain text.
 */
export function normalizePresetExpressiveTags(text: string): string {
  if (!text || text.indexOf("<") === -1) return text;
  return text.replace(PRESET_EXPRESSIVE_TAG_RE, (_match, slash: string, rawTag: string) => {
    const mapped = PRESET_EXPRESSIVE_TAG_MAP[rawTag.toLowerCase()];
    if (mapped === undefined || mapped === null) return "";
    return slash ? `</${mapped}>` : `<${mapped}>`;
  });
}

/**
 * Exact 16-color palette used by `[Lumi] Vexa` presets for permanent NPC dialogue colors.
 */
export const VEXA_PALETTE_HEX: Readonly<Record<string, string>> = {
  cornflower: "#56B4E9",
  marigold: "#E69F00",
  jade: "#009E73",
  orchid: "#CC79A7",
  rust: "#D55E00",
  citrine: "#F0E442",
  lilac: "#B39DDB",
  seafoam: "#80CBC4",
  peach: "#FFAB91",
  coral: "#FF6B6B",
  matcha: "#B8E986",
  electric: "#00E5FF",
  periwinkle: "#8FA8FF",
  fuchsia: "#FF8FE0",
  mint: "#A0E7A0",
  blush: "#FFD1FF",
};

const VEXA_COLOR_NAMES = Object.keys(VEXA_PALETTE_HEX).join("|");

const VEXA_TONE_EFFECT_MAP: Readonly<Record<string, TextEffectId | null>> = {
  whisper: "whisper",
  tremble: "tremble",
  bite: "shake",
  steady: null,
  heavy: "slam",
  stretch: "wave",
  echo: "fade",
  fracture: "glitch",
};

const VEXA_STANDALONE_KINETIC_RE = /\[{1,2}\s*(heavy|stretch|echo|fracture)\s*\]{1,2}([\s\S]*?)\[{1,2}\s*\/\1\s*\]{1,2}/gi;
const VEXA_COLORED_DIALOGUE_RE = new RegExp(
  `\\[{1,2}\\s*(${VEXA_COLOR_NAMES})(?:\\s*:\\s*([a-zA-Z_-]+))?\\s*\\]{1,2}([\\s\\S]*?)\\[{1,2}\\s*\\/\\1(?:\\s*:\\s*[a-zA-Z_-]+)?\\s*\\]{1,2}`,
  "gi",
);
const VEXA_LEGACY_FONT_RE = /\[{1,2}\s*font\s+color\s*=\s*(?:"(#[0-9a-fA-F]{3,8})"|'(#[0-9a-fA-F]{3,8})'|(#[0-9a-fA-F]{3,8}))\s*\]{1,2}([\s\S]*?)\[{1,2}\s*\/font\s*\]{1,2}/gi;
const VEXA_ORPHAN_TAG_RE = new RegExp(
  `\\[{1,2}\\s*\\/?\\s*(?:(?:${VEXA_COLOR_NAMES})(?:\\s*:\\s*[a-zA-Z_-]+)?|heavy|stretch|echo|fracture|font(?:\\s+color\\s*=\\s*(?:"[^"]*"|'[^']*'|#[0-9a-fA-F]{3,8}))?)\\s*\\]{2}|\\[{2}\\s*\\/?\\s*(?:(?:${VEXA_COLOR_NAMES})(?:\\s*:\\s*[a-zA-Z_-]+)?|heavy|stretch|echo|fracture|font(?:\\s+color\\s*=\\s*(?:"[^"]*"|'[^']*'|#[0-9a-fA-F]{3,8}))?)\\s*\\]{1,2}`,
  "gi",
);

/**
 * Resolves a Vexa palette name (e.g. `"periwinkle"`), `"periwinkle #8FA8FF"`, or raw hex
 * string into a safe CSS hex color. Returns undefined if invalid or empty.
 */
export function resolveVexaColorHex(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const hexMatch = trimmed.match(/#[0-9a-fA-F]{3,8}\b/);
  if (hexMatch) return hexMatch[0];
  const word = trimmed.toLowerCase().split(/[\s,|:/-]+/)[0];
  if (word && VEXA_PALETTE_HEX[word]) return VEXA_PALETTE_HEX[word];
  return undefined;
}

/**
 * Converts Vexa's double-square-bracket colored dialogue, tone suffixes, legacy
 * `[[font color="#HEX"]]`, and standalone kinetic tags into Lumiglyphics's native
 * `<span style="color:#HEX">` and text-effect markup.
 */
export function normalizeVexaExpressiveTags(text: string): string {
  if (!text || text.indexOf("[") === -1) return text;
  let out = text.replace(VEXA_COLORED_DIALOGUE_RE, (_match, rawColor: string, rawTone: string | undefined, body: string) => {
    const hex = VEXA_PALETTE_HEX[rawColor.toLowerCase()];
    if (!hex) return body;
    const colored = `<span style="color:${hex}">${body}</span>`;
    if (!rawTone) return colored;
    const toneLower = rawTone.toLowerCase();
    const mapped = Object.prototype.hasOwnProperty.call(VEXA_TONE_EFFECT_MAP, toneLower)
      ? VEXA_TONE_EFFECT_MAP[toneLower]
      : (isTextEffectId(toneLower) ? toneLower : undefined);
    if (!mapped) return colored;
    return `<${mapped}>${colored}</${mapped}>`;
  });
  out = out.replace(VEXA_LEGACY_FONT_RE, (_match, h1: string | undefined, h2: string | undefined, h3: string | undefined, body: string) => {
    const hex = h1 ?? h2 ?? h3;
    return hex ? `<span style="color:${hex}">${body}</span>` : body;
  });
  out = out.replace(VEXA_STANDALONE_KINETIC_RE, (_match, rawKinetic: string, body: string) => {
    const mapped = VEXA_TONE_EFFECT_MAP[rawKinetic.toLowerCase()];
    return mapped ? `<${mapped}>${body}</${mapped}>` : body;
  });
  if (out.indexOf("[") !== -1) {
    out = out.replace(VEXA_ORPHAN_TAG_RE, "");
  }
  return out;
}
