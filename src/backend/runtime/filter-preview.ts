import { prepareNarrative } from "../core/paragraphs.js";
import { compileDisplayRules, type CustomRegexRule } from "../../shared/display-rules.js";

export interface FilterPreviewConfig {
  ignoredTags: string;
  displayRegexRules: string;
  smartProseFilter?: boolean | undefined;
}

export interface FilterPreviewCounts {
  prose: number;
  panels: number;
  metadata: number;
  hidden: number;
}

export interface FilterPreviewBlock {
  sourceIndex: number;
  kind: "prose" | "metadata" | "panel" | "hidden";
  reason: string;
  excerpt: string;
}

export interface FilterPreviewResult {
  summary: string;
  currentCounts: FilterPreviewCounts;
  draftCounts: FilterPreviewCounts;
  blocks: FilterPreviewBlock[];
  ruleIssues: string[];
}

function parseIgnoredTags(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((tag) => tag.replace(/^[<\/]+|[>]+$/g, "").trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 64);
}

function applyRegexRulesToText(text: string, rules: readonly CustomRegexRule[]): string {
  let out = text;
  for (const rule of rules) {
    try {
      out = out.replace(rule.pattern, rule.replacement);
    } catch {
      // Invalid rules are already reported in ruleIssues.
    }
  }
  return out;
}

function countHiddenBlocks(rawContent: string, ignoredTags: readonly string[]): { count: number; samples: Array<{ reason: string; excerpt: string }> } {
  const samples: Array<{ reason: string; excerpt: string }> = [];
  let count = 0;
  const hiddenPattern = /<(think|reasoning|reflection|scratchpad|ooc|cot)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  for (const match of rawContent.matchAll(hiddenPattern)) {
    count += 1;
    if (samples.length < 12) {
      samples.push({
        reason: `Hidden <${match[1]!.toLowerCase()}> block`,
        excerpt: (match[2] ?? "").trim().replace(/\s+/g, " ").slice(0, 180),
      });
    }
  }
  for (const tag of ignoredTags) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const tagPattern = new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}>`, "gi");
    for (const match of rawContent.matchAll(tagPattern)) {
      count += 1;
      if (samples.length < 12) {
        samples.push({
          reason: `Ignored tag <${tag}>`,
          excerpt: (match[1] ?? "").trim().replace(/\s+/g, " ").slice(0, 180),
        });
      }
    }
  }
  return { count, samples };
}

function evaluateSingle(rawContent: string, cfg: FilterPreviewConfig) {
  const ignored = parseIgnoredTags(cfg.ignoredTags);
  const compiled = compileDisplayRules(cfg.displayRegexRules);
  const narrative = prepareNarrative(rawContent, {
    ignoredTags: ignored,
    smartProseFilter: cfg.smartProseFilter !== false,
  });
  const proseParagraphs = narrative.paragraphs
    .map((p) => ({
      sourceIndex: p.sourceIndex ?? p.index,
      text: applyRegexRulesToText(p.text, compiled.rules).trim(),
    }))
    .filter((p) => p.text.length > 0);
  const metadataCount = narrative.detectedSceneMetadata
    ? Object.values(narrative.detectedSceneMetadata).filter(Boolean).length > 0 ? 1 : 0
    : 0;
  const hidden = countHiddenBlocks(rawContent, ignored);
  const counts: FilterPreviewCounts = {
    prose: proseParagraphs.length,
    panels: narrative.panels.length,
    metadata: metadataCount,
    hidden: hidden.count,
  };
  return { counts, proseParagraphs, narrative, hidden, compiled };
}

/** Deterministic, read-only dry-run of text filtering rules on a story reply. */
export function previewTextFiltering(
  rawContent: string,
  current: FilterPreviewConfig,
  draft: FilterPreviewConfig,
): FilterPreviewResult {
  const cur = evaluateSingle(rawContent, current);
  const nxt = evaluateSingle(rawContent, draft);
  const blocks: FilterPreviewBlock[] = [];

  for (const p of nxt.proseParagraphs) {
    if (blocks.length >= 40) break;
    blocks.push({
      sourceIndex: p.sourceIndex,
      kind: "prose",
      reason: "Visible story paragraph",
      excerpt: p.text.replace(/\s+/g, " ").slice(0, 180),
    });
  }
  if (nxt.narrative.detectedSceneMetadata && blocks.length < 40) {
    const metaEntries = Object.entries(nxt.narrative.detectedSceneMetadata)
      .filter(([, v]) => Boolean(v))
      .map(([k, v]) => `${k}: ${String(v)}`);
    if (metaEntries.length > 0) {
      blocks.push({
        sourceIndex: 0,
        kind: "metadata",
        reason: "Extracted scene header metadata",
        excerpt: metaEntries.join(" · ").slice(0, 180),
      });
    }
  }
  for (let i = 0; i < nxt.narrative.panels.length && blocks.length < 40; i += 1) {
    const panel = nxt.narrative.panels[i]!;
    const plainHtml = panel.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    blocks.push({
      sourceIndex: panel.paragraphIndex,
      kind: "panel",
      reason: `Panel (${panel.title || panel.id})`,
      excerpt: (plainHtml || panel.title || "").slice(0, 180),
    });
  }
  for (let i = 0; i < nxt.hidden.samples.length && blocks.length < 40; i += 1) {
    const h = nxt.hidden.samples[i]!;
    blocks.push({
      sourceIndex: i,
      kind: "hidden",
      reason: h.reason,
      excerpt: h.excerpt || "(empty)",
    });
  }

  const ruleIssues = nxt.compiled.issues.map((issue) => `Line ${issue.line}: ${issue.message}`);
  const summary = `Draft: ${nxt.counts.prose} prose, ${nxt.counts.panels} panels, ${nxt.counts.metadata} metadata, ${nxt.counts.hidden} hidden (Current: ${cur.counts.prose} prose, ${cur.counts.panels} panels, ${cur.counts.metadata} metadata, ${cur.counts.hidden} hidden).`;
  return {
    summary,
    currentCounts: cur.counts,
    draftCounts: nxt.counts,
    blocks,
    ruleIssues,
  };
}
