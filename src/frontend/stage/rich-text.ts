import { TEXT_EFFECT_IDS, isTextEffectId, normalizePresetExpressiveTags, normalizeVexaExpressiveTags } from "../../shared/text-effects.js";

import {compileDisplayRules,type CustomRegexRule} from '../../shared/display-rules.js';
export type {CustomRegexRule} from '../../shared/display-rules.js';

/** Invalid rows are omitted; settings exposes the same parser's diagnostics. */
export function parseCustomRegexRules(input: string | undefined): CustomRegexRule[] {
  return compileDisplayRules(input).rules;
}

/**
 * Escape HTML special characters (&, <, >) for safe rendering.
 * Quotes (' and ") do not have syntactic meaning in HTML text nodes
 * and are preserved so dialogue quotes remain natural.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Parse standard Markdown syntax:
 * - Bold + Italic: ***text***, ___text___, **_text_**, __*text*__
 * - Bold: **text**, __text__
 * - Italic: *text*, _text_
 * - Strikethrough: ~~text~~
 * - Inline code: `text`
 */
function parseMarkdown(text: string): string {
  // 1. Triple formatting (bold + italic)
  const codeSpans: string[] = [];
  let md = text.replace(/`([^`]+)`/g, (_, content: string) => {
    const idx = codeSpans.push(`<code>${content}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  })
    .replace(/\*\*\*([^\s*](?:[\s\S]*?[^\s*])?)\*\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/(^|[^\w])___([^\s_](?:[\s\S]*?[^\s_])?)___(?=[^\w]|$)/g, "$1<strong><em>$2</em></strong>")
    .replace(/\*\*_(.+?)_\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/__\*(.+?)\*__/g, "<strong><em>$1</em></strong>");

  // 2. Bold (**text** or __text__)
  md = md
    .replace(/\*\*([^\s*](?:[\s\S]*?[^\s*])?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^\w])__([^\s_](?:[\s\S]*?[^\s_])?)__(?=[^\w]|$)/g, "$1<strong>$2</strong>");

  // 3. Italic (*text* or _text_)
  md = md
    .replace(/\*([^\s*](?:[\s\S]*?[^\s*])?)\*/g, "<em>$1</em>")
    .replace(/(^|[^\w])_([^\s_](?:[\s\S]*?[^\s_])?)_(?=[^\w]|$)/g, "$1<em>$2</em>");

  // 4. Strikethrough (~~text~~)
  md = md.replace(/~~([^\s~](?:[\s\S]*?[^\s~])?)~~/g, "<del>$1</del>");

  // 5. Inline code (`text`)
  md = md.replace(/\u0000CODE(\d+)\u0000/g, (_, idx: string) => codeSpans[Number(idx)] ?? "");

  return md;
}

const ALLOWED_TAGS = new Set([
  "font",
  "span",
  "em",
  "strong",
  "b",
  "i",
  "del",
  "s",
  "u",
  "mark",
  "ruby",
  "rt",
  "rp",
  "code",
  "small",
  "sub",
  "sup",
  "br",
]);

const ALLOWED_ATTRS: Record<string, Set<string>> = {
  font: new Set(["color", "style", "face", "size"]),
  span: new Set(["class", "style", "data-vn-text-fx"]),
  em: new Set(["class", "style"]),
  strong: new Set(["class", "style"]),
  b: new Set(["class", "style"]),
  i: new Set(["class", "style"]),
  code: new Set(["class", "style"]),
  mark: new Set(["class", "style"]),
};

// Story markup is untrusted. Keep a deliberately small CSS language rather
// than trying to recognize every spelling of CSS functions that can fetch.
// In particular, no escapes, comments, entities, custom properties, var(),
// font shorthands or arbitrary classes/font names cross this boundary.
const NAMED_COLORS = new Set(("aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent currentcolor").split(" "));
const GENERIC_FONTS = /^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded)$/i;
const TEXT_LENGTH = /^(?:0|-?(?:\d{1,3}(?:\.\d{1,3})?|\.\d{1,3})(?:px|em|rem|%))$/i;

function isTextColor(value: string): boolean {
  if (NAMED_COLORS.has(value.toLowerCase()) || /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)) return true;
  const functional = /^(rgb|rgba|hsl|hsla)\(([^()]+)\)$/i.exec(value);
  if (!functional) return false;
  const body = functional[2]!.trim();
  let parts: string[];
  if (body.includes(",")) {
    if (body.includes("/")) return false;
    parts = body.split(",").map((part) => part.trim());
  } else {
    const groups = body.split("/");
    if (groups.length > 2) return false;
    parts = groups[0]!.trim().split(/\s+/);
    if (parts.length !== 3) return false;
    if (groups[1] !== undefined) parts.push(groups[1].trim());
  }
  if (parts.length !== 3 && parts.length !== 4) return false;
  const channel = (part: string, max: number, percentOnly = false) => {
    if (!/^(?:\d{1,3}(?:\.\d{1,3})?|\.\d{1,3})%?$/.test(part)) return false;
    const percent = part.endsWith("%");
    return (!percentOnly || percent) && Number.parseFloat(part) <= (percent ? 100 : max);
  };
  const hsl = functional[1]!.toLowerCase().startsWith("hsl");
  return parts.slice(0, 3).every((part, index) => channel(part, hsl ? 360 : 255, hsl && index > 0))
    && (parts[3] === undefined || channel(parts[3], 1));
}

const TEXT_STYLE_VALUES: Record<string, (value: string) => boolean> = {
  color: isTextColor,
  "background-color": isTextColor,
  "text-decoration-color": isTextColor,
  "font-family": (value) => GENERIC_FONTS.test(value),
  "font-weight": (value) => /^(?:normal|bold|bolder|lighter|[1-9]00)$/.test(value),
  "font-style": (value) => /^(?:normal|italic|oblique)$/.test(value),
  "font-size": (value) => TEXT_LENGTH.test(value) || /^(?:xx-small|x-small|small|medium|large|x-large|xx-large|smaller|larger)$/.test(value),
  "font-variant": (value) => /^(?:normal|small-caps)$/.test(value),
  "letter-spacing": (value) => value === "normal" || TEXT_LENGTH.test(value),
  "word-spacing": (value) => value === "normal" || TEXT_LENGTH.test(value),
  "line-height": (value) => value === "normal" || TEXT_LENGTH.test(value) || /^(?:\d{1,2}(?:\.\d{1,3})?|\.\d{1,3})$/.test(value),
  "text-decoration": (value) => /^(?:none|(?:underline|overline|line-through)(?: (?:underline|overline|line-through))*)$/.test(value),
  "text-decoration-line": (value) => /^(?:none|(?:underline|overline|line-through)(?: (?:underline|overline|line-through))*)$/.test(value),
  "text-decoration-style": (value) => /^(?:solid|double|dotted|dashed|wavy)$/.test(value),
  "text-transform": (value) => /^(?:none|capitalize|uppercase|lowercase)$/.test(value),
  "vertical-align": (value) => /^(?:baseline|sub|super|text-top|text-bottom|middle|top|bottom)$/.test(value) || TEXT_LENGTH.test(value),
  "text-shadow": (value) => value === "none" || value.split(",").every((shadow) => {
    const parts = shadow.trim().split(/\s+/);
    if (isTextColor(parts[0] ?? "")) parts.shift();
    else if (isTextColor(parts.at(-1) ?? "")) parts.pop();
    return parts.length >= 2 && parts.length <= 3 && parts.every((part) => TEXT_LENGTH.test(part));
  }),
};

function parseHexOrRgb(color: string): [number, number, number] | null {
  const trimmed = color.trim();
  const hex3 = /^#([\da-f])([\da-f])([\da-f])$/i.exec(trimmed);
  if (hex3) {
    return [
      Number.parseInt(hex3[1]! + hex3[1]!, 16),
      Number.parseInt(hex3[2]! + hex3[2]!, 16),
      Number.parseInt(hex3[3]! + hex3[3]!, 16),
    ];
  }
  const hex6 = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(trimmed);
  if (hex6) {
    return [
      Number.parseInt(hex6[1]!, 16),
      Number.parseInt(hex6[2]!, 16),
      Number.parseInt(hex6[3]!, 16),
    ];
  }
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(trimmed);
  if (rgb) {
    return [
      Math.min(255, Number.parseInt(rgb[1]!, 10)),
      Math.min(255, Number.parseInt(rgb[2]!, 10)),
      Math.min(255, Number.parseInt(rgb[3]!, 10)),
    ];
  }
  return null;
}

export function clampDialogueColorForContrast(color: string, surface: "dark" | "light"): string {
  const rgb = parseHexOrRgb(color);
  if (!rgb) return color;
  const r = rgb[0] / 255;
  const g = rgb[1] / 255;
  const b = rgb[2] / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  const clampedL = surface === "dark"
    ? Math.max(0.60, Math.min(0.88, l))
    : Math.max(0.22, Math.min(0.46, l));
  if (Math.abs(clampedL - l) < 0.005) return color;

  const c = (1 - Math.abs(2 * clampedL - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = clampedL - c / 2;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) [rp, gp, bp] = [c, x, 0];
  else if (h < 120) [rp, gp, bp] = [x, c, 0];
  else if (h < 180) [rp, gp, bp] = [0, c, x];
  else if (h < 240) [rp, gp, bp] = [0, x, c];
  else if (h < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  const toHex = (n: number) => Math.round(Math.max(0, Math.min(255, (n + m) * 255))).toString(16).padStart(2, "0");
  return `#${toHex(rp)}${toHex(gp)}${toHex(bp)}`;
}

function sanitizeTextStyle(style: string, surfaceTone?: "dark" | "light"): string {
  return style.split(";").flatMap((declaration) => {
    const match = /^\s*([a-z-]+)\s*:\s*([^:]+?)\s*$/i.exec(declaration);
    if (!match) return [];
    const property = match[1]!.toLowerCase();
    const value = match[2]!.trim();
    // Reject syntax outside this tiny grammar before property validation.
    if (/[^a-z\d#.%+\-(),\/\s]/i.test(value) || /\/\*|\*\//.test(value)) return [];
    const validate = Object.hasOwn(TEXT_STYLE_VALUES, property) ? TEXT_STYLE_VALUES[property] : undefined;
    if (!validate?.(value)) return [];
    const finalVal = property === "color" && surfaceTone ? clampDialogueColorForContrast(value, surfaceTone) : value;
    return [`${property}:${finalVal}`];
  }).join(";");
}

/**
 * Safely restore allowed HTML tags and sanitize their attributes.
 * Prevents XSS (scripts, event handlers, javascript: URIs, untrusted tags).
 */
function sanitizeAndRestoreAllowedHtml(escapedText: string, surfaceTone?: "dark" | "light"): string {
  // Matches escaped tags: &lt;tag-name ...&gt; or &lt;/tag-name&gt;
  return escapedText.replace(/&lt;(\/?[a-zA-Z][a-zA-Z0-9]*)(.*?)&gt;/gs, (fullMatch, rawTag: string, rawAttrs: string) => {
    const isClosing = rawTag.startsWith("/");
    const tagName = (isClosing ? rawTag.slice(1) : rawTag).toLowerCase();

    if (!ALLOWED_TAGS.has(tagName)) {
      return fullMatch;
    }

    if (isClosing) {
      return `</${tagName}>`;
    }

    if (tagName === "br") {
      return "<br>";
    }

    const allowedAttrSet = ALLOWED_ATTRS[tagName];
    if (!allowedAttrSet) {
      return `<${tagName}>`;
    }

    // Extract attributes: name="val", name='val', name=val
    const attrRegex = /([a-zA-Z_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/g;
    const safeAttrs: string[] = [];
    let match: RegExpExecArray | null;

    while ((match = attrRegex.exec(rawAttrs)) !== null) {
      const attrName = match[1]!.toLowerCase();
      if (!allowedAttrSet.has(attrName)) continue;

      let val = match[2] ?? match[3] ?? match[4] ?? "";

      if (attrName === "style") {
        val = sanitizeTextStyle(val, surfaceTone);
        if (!val) continue;
      } else if (attrName === "data-vn-text-fx") {
        // Only catalogue ids; anything else drops the attribute.
        val = val.trim().toLowerCase();
        if (!isTextEffectId(val)) continue;
      } else if (attrName === "class") {
        val = val.split(/\s+/).filter((token) => token === "vn-transmission").join(" ");
        if (!val) continue;
      } else if (attrName === "face") {
        if (!GENERIC_FONTS.test(val)) continue;
      } else if (attrName === "color") {
        if (!isTextColor(val)) continue;
        if (surfaceTone) val = clampDialogueColorForContrast(val, surfaceTone);
      } else if (attrName === "size") {
        if (!/^[+-]?[1-7]$/.test(val)) continue;
      }

      safeAttrs.push(`${attrName}="${val}"`);
    }

    const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(" ")}` : "";
    return `<${tagName}${attrStr}>`;
  });
}

// Escaped effect tags (`&lt;shake&gt;`, `&lt;/Shake&gt;`) or an inline code
// span, which is skipped so `<shake>` inside backticks stays literal.
const ESCAPED_TEXT_EFFECT_TOKEN = new RegExp(
  `<code\\b[^>]*>[\\s\\S]*?<\\/code>|&lt;\\s*(\\/?)\\s*(${TEXT_EFFECT_IDS.join("|")})\\s*&gt;`,
  "gi",
);

/**
 * Turn escaped catalogue tags into effect spans. Tags are paired with a
 * stack, so output is always balanced: a closing tag closes the nearest open
 * tag with the same id (inner unclosed tags are dropped), stray closing tags
 * and tags left open at the end are dropped. An unclosed tag therefore never
 * swallows the rest of the paragraph or breaks later markup.
 */
function restoreTextEffectTags(escapedText: string): string {
  if (escapedText.indexOf("&lt;") === -1) return escapedText;
  type Token = { start: number; end: number; closing: boolean; id: string };
  const tokens: Token[] = [];
  for (const match of escapedText.matchAll(ESCAPED_TEXT_EFFECT_TOKEN)) {
    if (match[2] === undefined) continue; // code span
    tokens.push({
      start: match.index,
      end: match.index + match[0].length,
      closing: match[1] === "/",
      id: match[2].toLowerCase(),
    });
  }
  if (tokens.length === 0) return escapedText;
  const replacement = new Map<Token, string>();
  const open: Token[] = [];
  for (const token of tokens) {
    replacement.set(token, "");
    if (!token.closing) {
      open.push(token);
      continue;
    }
    let depth = open.length - 1;
    while (depth >= 0 && open[depth]!.id !== token.id) depth -= 1;
    if (depth < 0) continue; // stray closing tag
    // Tags opened after the matching one were never closed: drop them.
    open.length = depth + 1;
    const opener = open.pop()!;
    replacement.set(opener, `<span data-vn-text-fx="${opener.id}">`);
    replacement.set(token, "</span>");
  }
  let output = "";
  let cursor = 0;
  for (const token of tokens) {
    output += escapedText.slice(cursor, token.start) + replacement.get(token);
    cursor = token.end;
  }
  return output + escapedText.slice(cursor);
}

/**
 * Format raw paragraph text for rich display:
 * 1. Strip inline image tags (<img="name">, {{img::name}})
 * 2. Apply user custom display regex rules
 * 3. Escape HTML special characters
 * 4. Parse markdown syntax (**bold**, *italic*, _italic_, ~~strike~~, `code`)
 * 5. Sanitize and allow safe HTML tags (<font>, <span>, <em>, etc.)
 * 6. Turn paired text effect tags (<shake>, <rainbow>, ... see
 *    src/shared/text-effects.ts) into `<span data-vn-text-fx="id">`.
 *    Display regex rules run first, so a rule may emit these tags too.
 */
export type DialogueFormatOptions = {
  prepared?:boolean;
  stripMarkdown?: boolean;
  forceQuotes?: boolean;
  hasSpeaker?: boolean;
  stripUnknownTags?: boolean;
  surfaceTone?: "dark" | "light";
};

const DANGEROUS_HTML_TAGS = new Set([
  "script", "style", "iframe", "object", "embed", "svg", "math", "link", "meta", "base", "form", "input", "button", "textarea", "select",
]);

export function stripUnknownPresetTags(text: string): string {
  text = text.replace(/<((?:[a-zA-Z0-9_-]+_)?true_thoughts?)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  return text.replace(/<\/?([A-Za-z][\w-]*)(?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))*\s*\/?>/g, (match, name: string) => {
    const lower = name.toLowerCase();
    if (ALLOWED_TAGS.has(lower) || isTextEffectId(lower) || lower === "img" || lower === "pimg" || DANGEROUS_HTML_TAGS.has(lower)) {
      return match;
    }
    return "";
  });
}

function stripMarkdown(text: string): string {
  // Strip metadata tags like **Time**: ..., **Location**: ...
  const codeSpans: string[] = [];
  let md = text.replace(/`([^`]+)`/g, (_, content: string) => {
    const idx = codeSpans.push(`<code>${content}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  })
    .replace(/(?:\*\*|__)?(?:Time|Location|Costume|Scene|Date|Setting)(?:\*\*)?\s*:[^\n]*(?:\r?\n|$)/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  // 1. Triple formatting (bold + italic)
  md = md
    .replace(/\*\*\*([^\s*](?:[\s\S]*?[^\s*])?)\*\*\*/g, "$1")
    .replace(/(^|[^\w])___([^\s_](?:[\s\S]*?[^\s_])?)___(?=[^\w]|$)/g, "$1$2")
    .replace(/\*\*_(.+?)_\*\*/g, "$1")
    .replace(/__\*(.+?)\*__/g, "$1");

  // 2. Bold (**text** or __text__)
  md = md
    .replace(/\*\*([^\s*](?:[\s\S]*?[^\s*])?)\*\*/g, "$1")
    .replace(/(^|[^\w])__([^\s_](?:[\s\S]*?[^\s_])?)__(?=[^\w]|$)/g, "$1$2");

  // 3. Italic (*text* or _text_)
  md = md
    .replace(/\*([^\s*](?:[\s\S]*?[^\s*])?)\*/g, "$1")
    .replace(/(^|[^\w])_([^\s_](?:[\s\S]*?[^\s_])?)_(?=[^\w]|$)/g, "$1$2");

  // 4. Strikethrough (~~text~~)
  md = md.replace(/~~([^\s~](?:[\s\S]*?[^\s~])?)~~/g, "$1");

  // 5. Inline code (`text`)
  md = md.replace(/\u0000CODE(\d+)\u0000/g, (_, idx: string) => (codeSpans[Number(idx)] ?? "").replace(/^<code>|<\/code>$/g, ""));

  return md;
}

function applyDialogueQuotes(text: string, hasSpeaker: boolean): string {
  const trimmed = text.trim();
  if (!trimmed || !hasSpeaker) return text;
  if (/[“"”「」]/.test(trimmed)) return text;
  return `"${trimmed}"`;
}

/** Prepare the exact pre-regex source; asynchronous workers and legacy formatting share the same ordering. */
export function prepareDialogueSource(rawText:string,stripUnknownTags=false):string{
  // 1. Strip inline card images / asset markers
  let normalized = rawText;
  if (!/[\u2801-\u28FF]/.test(normalized)) normalized = normalized.replace(/\u2800/g, " ");
  normalized = normalized.replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, " ").replace(/([^\n]) {2,}/g, "$1 ");
  let text = normalizePresetExpressiveTags(normalizeVexaExpressiveTags(normalized))
    .replace(/`[^`]+`|<([a-zA-Z][a-zA-Z0-9_-]*):([a-zA-Z][a-zA-Z0-9_-]*)\s*>([\s\S]*?)<\/\s*\1(?::\2)?\s*>/gi, (m, sp: string | undefined, eff: string | undefined, inner: string | undefined, offset: number, src: string) => {
      if (!sp || !eff || inner === undefined) return m;
      const id = eff.toLowerCase();
      const wrapped = isTextEffectId(id) ? `<${id}>${inner}</${id}>` : inner;
      const trimmed = inner.trim();
      if (trimmed.length >= 2 && src.slice(0, offset).trimEnd().endsWith(trimmed)) {
        return `\0DEDUP\0${trimmed}\0WITH\0${wrapped}\0END\0`;
      }
      return wrapped;
    })
    .replace(/([\s\S]*?)\0DEDUP\0([\s\S]*?)\0WITH\0([\s\S]*?)\0END\0/g, (_m, before: string, dup: string, rep: string) => {
      const idx = before.lastIndexOf(dup);
      return idx === -1 ? before + rep : before.slice(0, idx) + rep;
    })
    .replace(/<img\s*=\s*["'][^"']+["']\s*\/?>/gi, "")
    .replace(/<img\b[^>]*?\bsrc\s*=\s*["'][^"']+["'][^>]*?\/?>/gi, "")
    .replace(/\{\{img::[^\}]+\}\}/gi, "");

  if (stripUnknownTags) {
    text = stripUnknownPresetTags(text);
  }

  return text;
}

export function formatDialogueText(
  rawText: string,
  regexRules: CustomRegexRule[] = [],
  options: DialogueFormatOptions = {},
): string {
  if (!rawText) return "";

  let text=options.prepared?rawText:prepareDialogueSource(rawText,options.stripUnknownTags);

  // 2. Apply custom regex rules. These run synchronously on the main thread;
  // skip them past the safety bound rather than risking a long scan on a
  // pathological paste (the compile-time ReDoS screen handles normal input).
  const CUSTOM_RULE_TEXT_LIMIT = 100_000;
  if (text.length <= CUSTOM_RULE_TEXT_LIMIT) {
    for (const { pattern, replacement } of regexRules) {
      try {
        text = text.replace(pattern, replacement);
      } catch {
        // Ignore rule execution failures
      }
    }
  }

  // 3. Escape HTML special characters
  let formatted = escapeHtml(text);

  // 4. Parse or strip markdown syntax
  if (options.stripMarkdown) {
    formatted = stripMarkdown(formatted);
  } else {
    formatted = parseMarkdown(formatted);
  }

  // 5. Apply quotes if necessary for spoken dialogue
  if (options.forceQuotes) {
    formatted = applyDialogueQuotes(formatted, Boolean(options.hasSpeaker));
  }

  // 6. Restore sanitized safe tags
  formatted = sanitizeAndRestoreAllowedHtml(formatted, options.surfaceTone);

  // 7. Paired text effect tags become effect spans (unpaired ones are dropped)
  formatted = restoreTextEffectTags(formatted);

  return formatted;
}

