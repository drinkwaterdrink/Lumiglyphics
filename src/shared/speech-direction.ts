import { z } from "zod";
import { prepareSpeechText } from "./text-effects.js";
import type { SpeechSettings } from "../speech-config.js";

export const SPEECH_EVENTS = [
  "short pause", "long pause",
  "breath", "heavy breath", "exhales", "pant", "phew", "pff",
  "laugh", "laughter", "chuckle", "chuckles", "giggle", "snicker", "cackle",
  "sigh", "sighs", "gasp", "groan", "tsk", "snort", "argh", "grr", "growl", "grunt", "hiss",
  "whispers", "whispering", "shout", "scream", "shriek", "cheer",
  "cough", "sneeze", "yawn", "throat-clearing",
  "cry", "sob", "whimper", "moan",
  "amazed", "curious", "excited", "mischievously", "panicked", "sarcastic",
  "serious", "tired", "trembling", "softly", "hesitantly", "bitterly",
  "warmly", "coldly", "urgent",
] as const;

export const BEFORE_BY_DEFAULT_EVENTS: ReadonlySet<string> = new Set([
  "whispers", "whispering", "shout", "scream", "shriek",
  "sarcastic", "trembling", "excited", "panicked", "amazed",
  "curious", "serious", "tired", "mischievously", "softly",
  "hesitantly", "bitterly", "warmly", "coldly", "urgent",
]);

/** Official point-in-time non-speech vocal events supported in Gemini 3.8+ `<angle>` syntax. */
export const GEMINI_ANGLE_VOCAL_EVENTS: ReadonlySet<string> = new Set([
  "short pause", "long pause",
  "breath", "heavy breath", "exhales", "pant", "phew", "pff",
  "laugh", "laughter", "chuckle", "chuckles", "giggle", "snicker", "cackle",
  "sigh", "sighs", "gasp", "groan", "tsk", "snort", "argh", "grr", "growl", "grunt", "hiss",
  "whispers", "whispering", "shout", "scream", "shriek", "cheer",
  "cough", "sneeze", "yawn", "throat-clearing",
  "cry", "sob", "whimper", "moan",
]);

export function effectiveCuePosition(cue: Pick<SpeechDirection, "event" | "position">): "before" | "after" {
  if (BEFORE_BY_DEFAULT_EVENTS.has(cue.event)) return "before";
  return cue.position ?? "after";
}

export const SpeechDirectionSchema = z.object({
  paragraphIndex: z.number().int().nonnegative(),
  anchor: z.string().trim().min(2).max(160),
  event: z.enum(SPEECH_EVENTS),
  position: z.enum(["before", "after"]).optional(),
}).strict();
export type SpeechDirection = z.infer<typeof SpeechDirectionSchema>;

export function sceneSpeechEnabled(speech: SpeechSettings): boolean {
  return speech.enabled && speech.deliveryMode === "gemini-audio-tags" && speech.sceneAwareDelivery && !speech.deliveryTag.trim();
}

const WORD_CHAR = /[\p{L}\p{N}\p{M}]/u;

function normalizeForAnchorMatch(input: string): { norm: string; map: number[] } {
  let norm = "";
  const map: number[] = [];
  let prevSpace = false;
  for (let i = 0; i < input.length; i++) {
    let ch = input[i]!;
    if (ch === "\u2018" || ch === "\u2019") ch = "'";
    else if (ch === "\u201C" || ch === "\u201D") ch = '"';
    else if (ch === "\u2014" || ch === "\u2013") ch = "-";
    else if (/\s/.test(ch)) {
      if (prevSpace || norm.length === 0) continue;
      prevSpace = true;
      norm += " ";
      map.push(i);
      continue;
    }
    prevSpace = false;
    norm += ch;
    map.push(i);
  }
  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    map.pop();
  }
  return { norm, map };
}

function validBoundary(text: string, start: number, end: number): boolean {
  const anchorFirst = text[start] ?? "";
  const anchorLast = text[end - 1] ?? "";
  if ((WORD_CHAR.test(text[start - 1] ?? "") && WORD_CHAR.test(anchorFirst))
    || (WORD_CHAR.test(anchorLast) && WORD_CHAR.test(text[end] ?? ""))) {
    return false;
  }
  return true;
}

export function anchorBounds(text: string, anchor: string): { start: number; end: number } | null {
  const exactStart = text.indexOf(anchor);
  if (exactStart >= 0 && text.indexOf(anchor, exactStart + 1) < 0) {
    const exactEnd = exactStart + anchor.length;
    if (validBoundary(text, exactStart, exactEnd)) {
      return { start: exactStart, end: exactEnd };
    }
  }
  const { norm: normText, map } = normalizeForAnchorMatch(text);
  const { norm: normAnchor } = normalizeForAnchorMatch(anchor);
  if (normAnchor.length < 2) return null;
  const normStart = normText.indexOf(normAnchor);
  if (normStart < 0 || normText.indexOf(normAnchor, normStart + 1) >= 0) return null;
  const normEnd = normStart + normAnchor.length - 1;
  const start = map[normStart];
  const endChar = map[normEnd];
  if (start === undefined || endChar === undefined) return null;
  const end = endChar + 1;
  return validBoundary(text, start, end) ? { start, end } : null;
}

function anchorEnd(text: string, anchor: string): number {
  return anchorBounds(text, anchor)?.end ?? -1;
}

export function normalizeSpeechDirections(raw: unknown, paragraphs: readonly { index: number; text: string }[]): SpeechDirection[] {
  if (!Array.isArray(raw)) return [];
  const spoken = new Map(paragraphs.map(p => [p.index, prepareSpeechText(p.text)]));
  const perParagraphBounds = new Map<number, Array<{ start: number; end: number }>>();
  const result: SpeechDirection[] = [];
  for (const value of raw.slice(0, 64)) {
    const parsed = SpeechDirectionSchema.safeParse(value);
    if (!parsed.success) continue;
    const cue = parsed.data;
    const text = spoken.get(cue.paragraphIndex);
    if (!text) continue;
    const bounds = anchorBounds(text, cue.anchor);
    if (!bounds) continue;
    const existing = perParagraphBounds.get(cue.paragraphIndex) ?? [];
    if (existing.length >= 2) continue;
    if (existing.some(b => !(bounds.end <= b.start || bounds.start >= b.end))) continue;
    existing.push(bounds);
    perParagraphBounds.set(cue.paragraphIndex, existing);
    result.push(cue);
    if (result.length === 48) break;
  }
  return result;
}

export function insertSpeechEvent(text: string, cue: SpeechDirection, tag: string): string {
  const bounds = anchorBounds(text, cue.anchor);
  if (!bounds) return text;
  const side = effectiveCuePosition(cue);
  const parts = side === "before"
    ? [text.slice(0, bounds.start).trimEnd(), tag, text.slice(bounds.start).trimStart()]
    : [text.slice(0, bounds.end).trimEnd(), tag, text.slice(bounds.end).trimStart()];
  return parts.filter(Boolean).join(" ");
}

export type SpeechTagPlacement = { tag: string; before?: string; after?: string };

export function applySpeechDirections(
  text: string,
  cues: readonly SpeechDirection[],
  formatTag: (cue: SpeechDirection) => string | null,
  onPlaced?: (placement: SpeechTagPlacement) => void,
): { text: string; tags: string[] } {
  const resolved: Array<{ pos: number; tag: string; anchor: string; side: "before" | "after" }> = [];
  for (const cue of cues.slice(0, 2)) {
    const bounds = anchorBounds(text, cue.anchor);
    if (!bounds) continue;
    const tag = formatTag(cue);
    if (!tag) continue;
    const side = effectiveCuePosition(cue);
    const pos = side === "before" ? bounds.start : bounds.end;
    if (resolved.some(r => Math.abs(r.pos - pos) < 2)) continue;
    resolved.push({ pos, tag, side, anchor: cue.anchor });
  }
  if (!resolved.length) return { text, tags: [] };
  resolved.sort((a, b) => b.pos - a.pos);
  let out = text;
  const tags: string[] = [];
  for (const item of resolved) {
    const left = out.slice(0, item.pos).trimEnd();
    const right = out.slice(item.pos).trimStart();
    out = [left, item.tag, right].filter(Boolean).join(" ");
    tags.unshift(item.tag);
  }
  // Expose only accepted cues, in reading order, after model and overlap filtering.
  if (onPlaced) {
    for (const { tag, side, anchor } of resolved.reverse()) {
      onPlaced(side === "before" ? { tag, before: anchor } : { tag, after: anchor });
    }
  }
  return { text: out, tags };
}

export { anchorEnd };
