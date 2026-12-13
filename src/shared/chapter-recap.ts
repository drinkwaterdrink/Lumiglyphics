import type { TurnView } from "../protocol.js";
import type { TurnKey } from "./contracts.js";
import { locationForPosition } from "./scene-atmosphere.js";
import { sceneHistoryFor, turnHistoryKey } from "./scene-history.js";
import { visibleStoryDocuments } from "./story-documents.js";

export type RecapBeat = {
  readonly paragraphIndex: number;
  readonly label: string;
  readonly excerpt: string;
  readonly kind: "location" | "character" | "beat";
  readonly imageUrl?: string;
};

export type ChapterRecap = {
  readonly key: TurnKey;
  readonly through: number;
  readonly location: string | null;
  readonly cast: string[];
  readonly decisions: string[];
  readonly clues: string[];
  readonly beats: RecapBeat[];
  readonly thumbnailUrl?: string;
};

function cleanExcerpt(text: string | undefined, max = 140): string {
  const clean = (text ?? "")
    .slice(0, 8000)
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Builds a zero-LLM-cost, spoiler-safe "Previously On…" recap strictly bounded
 * to revealed paragraphs (`<= through`), current-branch history, confirmed
 * choice echoes, and existing generated artwork.
 */
export function buildChapterRecap(
  turn: TurnView,
  through: number,
  options?: { maxBeats?: number },
): ChapterRecap | null {
  const key = turnHistoryKey(turn);
  if (!key || !Number.isInteger(through)) return null;
  const end = Math.min(through, turn.paragraphs.length - 1, 9999);
  if (end < 0) return null;

  const history = sceneHistoryFor(turn, end);
  const maxBeats = Math.max(1, Math.min(8, options?.maxBeats ?? 4));

  const usableArt = (turn.assets ?? [])
    .filter(
      (a) =>
        a.paragraphIndex >= 0 &&
        a.paragraphIndex <= end &&
        (a.status === "generated" || a.status === "browser_ready") &&
        Boolean(a.imageUrl) &&
        !a.previousImage,
    )
    .slice()
    .sort((a, b) => a.paragraphIndex - b.paragraphIndex);

  const artForParagraph = (idx: number): string | undefined => {
    const exact = usableArt.filter((a) => a.paragraphIndex === idx).at(-1);
    if (exact?.imageUrl) return exact.imageUrl;
    return usableArt.filter((a) => a.paragraphIndex <= idx).at(-1)?.imageUrl;
  };

  let location: string | null = null;
  if (history) {
    for (let i = history.events.length - 1; i >= 0; i -= 1) {
      const ev = history.events[i]!;
      if (ev.kind === "location" && ev.location?.trim()) {
        location = ev.location.trim().slice(0, 160);
        break;
      }
    }
  }
  if (!location) {
    location = locationForPosition(turn, end)?.trim().slice(0, 160) || null;
  }

  const castSet = new Set<string>();
  for (const ev of history?.events ?? []) {
    if (ev.kind === "presence" && ev.presence === "present" && ev.subject?.trim()) {
      castSet.add(ev.subject.trim());
    }
  }
  for (const sp of (turn.paragraphSpeakers ?? []).slice(0, end + 1)) {
    const clean = sp?.trim();
    if (clean && !/^(?:narrator|system|gm|game master)$/i.test(clean)) {
      castSet.add(clean);
    }
  }
  const cast = [...castSet].slice(0, 6);

  const clueSet = new Set<string>();
  const rawDocs = turn.presentation?.documents ?? [];
  for (const doc of visibleStoryDocuments(rawDocs, end)) {
    const name = doc.name.replace(/\s+/g, " ").trim().slice(0, 80);
    if (name) clueSet.add(name);
    if (clueSet.size >= 4) break;
  }
  const clues = [...clueSet];

  const decisionSet = new Set<string>();
  for (const echo of turn.choiceEchoes ?? []) {
    if (echo.paragraphIndex > end) continue;
    const label = echo.choiceLabel.replace(/\s+/g, " ").trim().slice(0, 120);
    if (label) decisionSet.add(label);
    if (decisionSet.size >= 3) break;
  }
  const decisions = [...decisionSet];

  const byParagraph = new Map<number, { label: string; kind: "location" | "character" | "beat" }>();
  for (const ev of history?.events ?? []) {
    if (ev.paragraphIndex < 0 || ev.paragraphIndex > end) continue;
    if (ev.kind !== "location" && !(ev.kind === "presence" && ev.presence === "present")) continue;
    if (!byParagraph.has(ev.paragraphIndex)) {
      byParagraph.set(ev.paragraphIndex, {
        label: ev.label,
        kind: ev.kind === "location" ? "location" : "character",
      });
    }
  }

  if (byParagraph.size < 2 && end > 0) {
    if (!byParagraph.has(0)) byParagraph.set(0, { label: "Opening beat", kind: "beat" });
    if (!byParagraph.has(end)) byParagraph.set(end, { label: "Latest revealed passage", kind: "beat" });
  } else if (end === 0 && byParagraph.size === 0 && cleanExcerpt(turn.paragraphs[0])) {
    byParagraph.set(0, { label: "Opening beat", kind: "beat" });
  }

  const sortedIndices = [...byParagraph.keys()].sort((a, b) => a - b).slice(-maxBeats);
  const beats: RecapBeat[] = sortedIndices.map((paragraphIndex) => {
    const entry = byParagraph.get(paragraphIndex)!;
    const imageUrl = artForParagraph(paragraphIndex);
    return {
      paragraphIndex,
      label: entry.label,
      excerpt: cleanExcerpt(turn.paragraphs[paragraphIndex]),
      kind: entry.kind,
      ...(imageUrl ? { imageUrl } : {}),
    };
  });

  const thumbnailUrl = usableArt.at(-1)?.imageUrl;
  return {
    key,
    through: end,
    location,
    cast,
    decisions,
    clues,
    beats,
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
  };
}
