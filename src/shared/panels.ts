import { z } from "zod";

export const MAX_PANEL_HTML = 100_000;
export const MAX_PANELS = 12;
export const MAX_PANEL_TOTAL = 300_000;

export const PROP_PRESET_IDS = ["parchment", "terminal", "phone", "dossier", "relic", "clipping"] as const;
export type PropPresetId = (typeof PROP_PRESET_IDS)[number];
const PROP_PRESET_LABELS: Record<PropPresetId, string> = {
  parchment: "Parchment Notice",
  terminal: "Terminal Readout",
  phone: "Phone Screen",
  dossier: "Dossier File",
  relic: "Relic Inspection",
  clipping: "Press Clipping",
};

export const STAGE_VISUAL_PROPS_MODES = ["auto_open", "pill", "off"] as const;
export type StageVisualPropsMode = (typeof STAGE_VISUAL_PROPS_MODES)[number];

export const PanelArtifactSchema = z.object({
  id: z.string().max(160),
  title: z.string().max(120),
  html: z.string().max(MAX_PANEL_HTML),
  paragraphIndex: z.number().int().nonnegative(),
  followKey: z.string().max(160).optional(),
  kind: z.enum(["visual_prop", "status_card"]).optional(),
  preset: z.enum(PROP_PRESET_IDS).optional(),
  plainTextExcerpt: z.string().max(4000).optional(),
}).strict();
export type PanelArtifact = z.infer<typeof PanelArtifactSchema>;

export function panelHash(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}

export function escapePanelText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function parseRootTagAttrs(openTag: string): { title?: string; preset?: PropPresetId } {
  const attrs: Record<string, string> = {};
  for (const m of openTag.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    attrs[m[1]!.toLowerCase()] = (m[2] ?? m[3] ?? m[4] ?? "").trim();
  }
  const rawTitle = attrs.title || attrs["data-title"] || attrs["aria-label"] || "";
  const title = rawTitle ? decodeHtmlEntities(rawTitle).replace(/\s+/g, " ").trim().slice(0, 80) : undefined;
  const rawPreset = (attrs.preset || attrs["data-preset"] || attrs["data-prop-preset"] || "").toLowerCase();
  const preset = (PROP_PRESET_IDS as readonly string[]).includes(rawPreset) ? (rawPreset as PropPresetId) : undefined;
  return { ...(title ? { title } : {}), ...(preset ? { preset } : {}) };
}

export function extractPanelPlainText(html: string): string {
  const withoutBlocks = html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "\n")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg\s*>/gi, "\n");
  const withBreaks = withoutBlocks
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h[1-6]|section|article|header|blockquote|dd|dt)\s*>/gi, "\n");
  return decodeHtmlEntities(withBreaks.replace(/<[^>]+>/g, ""))
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 3800);
}

function cleanCandidateTitle(raw: string): string | undefined {
  const clean = decodeHtmlEntities(raw.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length < 2 || clean.length > 68) return undefined;
  return clean;
}

function extractVisualPropTitle(
  html: string,
  rootTag: string,
  explicitTitle: string | undefined,
  preset: PropPresetId | undefined,
): string {
  if (explicitTitle) return explicitTitle;
  if (rootTag === "svg") {
    const svgTitle = html.match(/<title\b[^>]*>([^<]{1,80})<\/title\s*>/i)?.[1];
    const cleanSvg = svgTitle ? cleanCandidateTitle(svgTitle) : undefined;
    return cleanSvg ?? "SVG illustration";
  }
  const markup = html.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "");
  const headingMatch = markup.match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]\s*>/i)?.[1];
  const cleanHeading = headingMatch ? cleanCandidateTitle(headingMatch) : undefined;
  if (cleanHeading) return cleanHeading;

  const headerEl = markup.match(/<[a-z][\w-]*\b[^>]*class\s*=\s*(?:"[^"]*(?:head|title|banner)[^"]*"|'[^']*(?:head|title|banner)[^']*')[^>]*>([\s\S]*?)<\/[a-z][\w-]*\s*>/i)?.[1];
  if (headerEl) {
    const innerSpan = headerEl.match(/<(?:span|strong|b)\b[^>]*>([\s\S]*?)<\/(?:span|strong|b)\s*>/i)?.[1];
    const cleanHeader = cleanCandidateTitle(innerSpan ?? headerEl);
    if (cleanHeader) return cleanHeader;
  }

  if (preset) return PROP_PRESET_LABELS[preset];
  return "Inline card";
}

export type PanelSpan = {
  start: number;
  end: number;
  html: string;
  title: string;
  followKey?: string;
  kind?: "visual_prop" | "status_card";
  preset?: PropPresetId;
  plainTextExcerpt?: string;
};
const ROOTS = new Set(["div", "section", "article", "aside", "table", "svg", "details", "figure", "visuals"]);
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

/** Complete, balanced block roots only. Offsets refer to the untouched source. */
export function extractPanelSpans(source: string): PanelSpan[] {
  if (source.length > 1_000_000) return [];
  const spans: PanelSpan[] = [];
  let total = 0;
  const token = /<!--[\s\S]*?-->|<\/?([a-z][\w:-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  const excluded: Array<{ start: number; end: number }> = [];
  const fences = [...source.matchAll(/^\s*```([^\n]*)/gm)];
  for (let i = 0; i < fences.length; i += 2) {
    const open = fences[i]!;
    if (!/^(?:html|svg)\s*$/i.test(open[1]?.trim() ?? "")) excluded.push({ start: open.index, end: fences[i + 1] ? fences[i + 1]!.index + fences[i + 1]![0].length : source.length });
  }
  for (const match of source.matchAll(/(?<!`)`(?!`)[^`\n]*`(?!`)/g)) excluded.push({ start: match.index, end: match.index + match[0].length });
  const unclosedComment = source.lastIndexOf("<!--");
  if (unclosedComment > source.lastIndexOf("-->")) excluded.push({ start: unclosedComment, end: source.length });
  excluded.sort((a, b) => a.start - b.start);
  let exclusion = 0;
  const stack: string[] = [];
  let start = -1;
  let rootOpenTag = "";
  let styleStart = -1;
  let styleEnd = -1;
  let raw: string | null = null;
  for (const match of source.matchAll(token)) {
    if (spans.length >= MAX_PANELS) break;
    while (excluded[exclusion] && excluded[exclusion]!.end <= match.index) exclusion++;
    if (excluded[exclusion] && excluded[exclusion]!.start <= match.index) continue;
    const name = match[1]?.toLowerCase();
    if (!name) continue;
    const closing = match[0].startsWith("</");
    if (raw && !(closing && name === raw)) continue;
    if (raw) raw = null;
    const at = match.index;
    if (!closing && (name === "script" || name === "style" || name === "textarea")) raw = name;
    if (stack.length === 0) {
      if (name === "style") {
        if (!closing) styleStart = at;
        else styleEnd = at + match[0].length;
        continue;
      }
      if (closing || !ROOTS.has(name)) continue;
      start = styleEnd >= 0 && !source.slice(styleEnd, at).trim() ? styleStart : at;
      rootOpenTag = match[0];
    }
    if (closing) {
      if (stack.at(-1) !== name) { stack.length = 0; start = -1; rootOpenTag = ""; continue; }
      stack.pop();
    } else if (!VOID.has(name) && !/\/\s*>$/.test(match[0])) stack.push(name);
    if (stack.length === 0 && start >= 0) {
      let end = at + match[0].length;
      let begin = start;
      const before = source.slice(0, begin).match(/```(?:html|svg)\s*\n\s*$/i);
      const after = source.slice(end).match(/^\s*\n```/);
      const rawHtml = source.slice(begin, end);
      if (before && after) { begin -= before[0].length; end += after[0].length; }
      const { title: explicitTitle, preset } = parseRootTagAttrs(rootOpenTag);
      let html = rawHtml;
      if (name === "visuals") {
        const inner = rawHtml
          .replace(/^\s*<visuals\b[^>]*>/i, "")
          .replace(/<\/visuals\s*>\s*$/i, "")
          .trim();
        html = `<div class="vn-prop-root"${preset ? ` data-prop-preset="${preset}"` : ""}>${inner}</div>`;
      } else if (preset && !/\bdata-prop-preset\s*=/i.test(rootOpenTag)) {
        html = rawHtml.replace(/^(<[a-z][\w:-]*\b)/i, `$1 data-prop-preset="${preset}"`);
      }
      if (html.length <= MAX_PANEL_HTML && spans.length < MAX_PANELS && total + html.length <= MAX_PANEL_TOTAL && !/<Choice\b/i.test(html)) {
        const title = extractVisualPropTitle(html, name, explicitTitle, preset);
        const plainTextExcerpt = extractPanelPlainText(html);
        const kind: PanelSpan["kind"] = name === "details" ? "status_card" : "visual_prop";
        spans.push({
          start: begin,
          end,
          html,
          title,
          kind,
          ...(preset ? { preset } : {}),
          ...(plainTextExcerpt ? { plainTextExcerpt } : {}),
        });
        total += html.length;
      }
      start = styleStart = styleEnd = -1;
      rootOpenTag = "";
    }
  }
  return spans;
}

/** Preserve lengths and newlines, so filtering cannot shift source paragraph IDs. */
export function maskPanelSpans(source: string, spans: readonly Pick<PanelSpan, "start" | "end">[]): string {
  let result = source;
  for (const span of [...spans].sort((a, b) => b.start - a.start)) {
    result = result.slice(0, span.start) + result.slice(span.start, span.end).replace(/[^\r\n]/g, " ") + result.slice(span.end);
  }
  return result;
}

const VEXA_PROP_DEFAULT_TITLES: Record<string, string> = {
  vexa_sms: "Text Messages",
  vexa_discord: "Channel Chat",
  vexa_parchment: "Parchment Note",
  vexa_terminal: "Terminal Readout",
  vexa_notification: "Notification",
};

const VEXA_PROP_PRESETS: Record<string, PropPresetId> = {
  vexa_sms: "phone",
  vexa_discord: "phone",
  vexa_parchment: "parchment",
  vexa_terminal: "terminal",
  vexa_notification: "phone",
};

const VEXA_PROP_STYLE = `<style>
.vexa-prop-card{font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:8px auto;border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,0.14);background:rgba(15,19,28,0.92);color:#eef2f7;font-size:13.5px;line-height:1.45}
.vexa-prop-head{padding:10px 14px;font-weight:700;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;border-bottom:1px solid rgba(255,255,255,0.1);display:flex;align-items:center;gap:8px;background:rgba(255,255,255,0.04)}
.vexa-prop-body{padding:12px 14px;white-space:pre-wrap;word-break:break-word}
.vexa-prop-sms .vexa-prop-body,.vexa-prop-discord .vexa-prop-body{display:flex;flex-direction:column;gap:8px;white-space:normal}
.vexa-prop-msg{padding:8px 11px;border-radius:10px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.08)}
.vexa-prop-discord .vexa-prop-msg{border-radius:6px;background:rgba(88,101,242,0.08);border-left:2px solid rgba(114,137,218,0.65)}
.vexa-prop-msg-meta{display:flex;justify-content:space-between;gap:8px;font-size:11px;opacity:0.75;margin-bottom:3px;font-weight:600}
.vexa-prop-msg-text{white-space:pre-wrap;word-break:break-word}
.vexa-prop-parchment{font-family:Georgia,"Times New Roman",serif;background:linear-gradient(155deg,#efe6d2 0%,#e0d1b2 100%);color:#231c14;border-color:#7c6543;box-shadow:inset 0 0 24px rgba(107,89,60,0.22)}
.vexa-prop-parchment .vexa-prop-head{border-bottom-color:rgba(79,63,42,0.28);background:rgba(79,63,42,0.08);color:#4f3f2a}
.vexa-prop-terminal{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;background:#07100c;color:#9ef5be;border-color:rgba(74,222,128,0.4)}
.vexa-prop-terminal .vexa-prop-head{background:rgba(74,222,128,0.09);border-bottom-color:rgba(74,222,128,0.25);color:#7cf0a7}
.vexa-prop-notification{background:rgba(22,28,42,0.95);border-left:3px solid #60a5fa}
.vexa-prop-notification .vexa-prop-head{font-size:11px;color:#93c5fd}
</style>`;

function parsePropAttrs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of raw.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]>]+))/g)) {
    out[m[1]!.toLowerCase()] = decodeHtmlEntities(m[2] ?? m[3] ?? m[4] ?? "").trim();
  }
  return out;
}

function renderVexaPropHtml(kind: string, title: string, rawBody: string): string {
  const safeTitle = escapePanelText(title);
  const variant = kind.replace(/^vexa_/, "");
  const icon = kind === "vexa_sms" ? "💬"
    : kind === "vexa_discord" ? "#"
      : kind === "vexa_parchment" ? "📜"
        : kind === "vexa_terminal" ? ">_"
          : "🔔";

  if (kind === "vexa_sms" || kind === "vexa_discord") {
    const msgs: string[] = [];
    const msgRe = /(?:\[\[|<)vexa_msg\b([^\]>]*)(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/vexa_msg\s*(?:\]\]|>)/gi;
    for (const m of rawBody.matchAll(msgRe)) {
      const attrs = parsePropAttrs(m[1] ?? "");
      const from = escapePanelText((attrs.from || attrs.sender || attrs.author || "Unknown").slice(0, 60));
      const time = attrs.time ? escapePanelText(attrs.time.slice(0, 32)) : "";
      const body = escapePanelText((m[2] ?? "").trim());
      msgs.push(
        `<div class="vexa-prop-msg"><div class="vexa-prop-msg-meta"><span>${from}</span>${time ? `<span>${time}</span>` : ""}</div><div class="vexa-prop-msg-text">${body}</div></div>`,
      );
    }
    const content = msgs.length > 0 ? msgs.join("") : `<div class="vexa-prop-msg-text">${escapePanelText(rawBody.trim())}</div>`;
    return `<div class="vn-prop-root" data-prop-preset="phone">${VEXA_PROP_STYLE}<div class="vexa-prop-card vexa-prop-${variant}"><div class="vexa-prop-head"><span>${icon}</span><span>${safeTitle}</span></div><div class="vexa-prop-body">${content}</div></div></div>`;
  }

  const safeBody = escapePanelText(rawBody.trim());
  const preset = VEXA_PROP_PRESETS[kind] ?? "parchment";
  return `<div class="vn-prop-root" data-prop-preset="${preset}">${VEXA_PROP_STYLE}<div class="vexa-prop-card vexa-prop-${variant}"><div class="vexa-prop-head"><span>${icon}</span><span>${safeTitle}</span></div><div class="vexa-prop-body">${safeBody}</div></div></div>`;
}

/**
 * Extracts Vexa Readable Props (`[[vexa_sms]]`, `[[vexa_discord]]`, `[[vexa_parchment]]`,
 * `[[vexa_terminal]]`, `[[vexa_notification]]`, or angle-bracket equivalents) as visual prop spans.
 */
export function extractVexaPropSpans(source: string): PanelSpan[] {
  if (!source || (!source.includes("vexa_") && !/VEXA_/i.test(source))) return [];
  if (source.length > 1_000_000) return [];
  const spans: PanelSpan[] = [];
  let total = 0;
  const re = /(?:\[\[|<)(vexa_(?:sms|discord|parchment|terminal|notification))\b([^\]>]*)(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/\1\s*(?:\]\]|>)/gi;
  for (const m of source.matchAll(re)) {
    if (spans.length >= MAX_PANELS) break;
    const kind = m[1]!.toLowerCase();
    const attrs = parsePropAttrs(m[2] ?? "");
    const rawBody = m[3] ?? "";
    const title = (attrs.title || attrs.label || VEXA_PROP_DEFAULT_TITLES[kind] || "Readable Prop").slice(0, 80);
    const html = renderVexaPropHtml(kind, title, rawBody);
    if (html.length > MAX_PANEL_HTML || total + html.length > MAX_PANEL_TOTAL) continue;
    const plainTextExcerpt = extractPanelPlainText(html);
    const preset = VEXA_PROP_PRESETS[kind] ?? "parchment";
    spans.push({
      start: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length,
      html,
      title,
      kind: "visual_prop",
      preset,
      ...(plainTextExcerpt ? { plainTextExcerpt } : {}),
    });
    total += html.length;
  }
  return spans;
}

const GFX_ENVELOPE_RE = /(?:<!--\s*GFX[-_\s]*START\s*-->|\[GFX[-_\s]*START\]|<GFX[-_\s]*START\b[^>]*>)([\s\S]*?)(?:<!--\s*GFX[-_\s]*END\s*-->|\[GFX[-_\s]*END\]|<\/GFX[-_\s]*START>|<\/GFX[-_\s]*END>|$)/gi;

/**
 * Extracts Vexa mid-prose GFX Engine visual cards (`<!-- GFX_START --> ... <!-- GFX_END -->`)
 * while ignoring trailing envelopes that contain `[[internal_states]]` / `<internal_states>`.
 */
export function extractMidProseGfxSpans(source: string): PanelSpan[] {
  if (!source || !/GFX[-_\s]*START/i.test(source)) return [];
  if (source.length > 1_000_000) return [];
  const spans: PanelSpan[] = [];
  let total = 0;
  for (const m of source.matchAll(GFX_ENVELOPE_RE)) {
    if (spans.length >= MAX_PANELS) break;
    const inner = (m[1] ?? "").trim();
    if (!inner) continue;
    if (/(?:\[\[|<)\s*internal[-_]?states?\b/i.test(inner)) continue;
    if (!/<(?:style|div|section|article|aside|table|svg|figure|details)\b/i.test(inner)) continue;
    const html = /<(?:div|section|article|aside|table|svg|figure|details)\b/i.test(inner) && !/^<style\b/i.test(inner)
      ? inner
      : `<div class="vn-prop-root">${inner}</div>`;
    if (html.length > MAX_PANEL_HTML || total + html.length > MAX_PANEL_TOTAL || /<Choice\b/i.test(html)) continue;
    const extractedTitle = extractVisualPropTitle(html, "div", undefined, undefined);
    const title = extractedTitle === "Inline card" ? "Scene Visual" : extractedTitle;
    const plainTextExcerpt = extractPanelPlainText(html);
    spans.push({
      start: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length,
      html,
      title,
      kind: "visual_prop",
      ...(plainTextExcerpt ? { plainTextExcerpt } : {}),
    });
    total += html.length;
  }
  return spans;
}
