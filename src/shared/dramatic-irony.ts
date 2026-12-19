import type { StoryDNASet } from "./story-dna.js";

export type DramaticIronyState = "knows" | "suspects" | "unaware" | "unconfirmed";

export type DramaticIronyEntry = {
  npc: string;
  belief: string;
  state: DramaticIronyState;
  knowsSecret: boolean;
};

export type DramaticIronyTopicGroup = {
  topic: string;
  entries: DramaticIronyEntry[];
  hasSecret: boolean;
  hasAsymmetry: boolean;
  ironyKind: "asymmetry" | "secret" | "consensus";
  summary: string;
  unawareOrSuspectingNpc?: string;
};

const IRONIC_ORDER: Record<DramaticIronyTopicGroup["ironyKind"], number> = {
  asymmetry: 0,
  secret: 1,
  consensus: 2,
};

function resolveState(
  knowledgeStatus: "knows" | "suspects" | "unaware" | undefined,
  knowsSecret: boolean,
): DramaticIronyState {
  if (knowledgeStatus === "knows" || knowledgeStatus === "suspects" || knowledgeStatus === "unaware") {
    return knowledgeStatus;
  }
  return knowsSecret ? "knows" : "unconfirmed";
}

function formatGapSummary(
  knowers: DramaticIronyEntry[],
  inTheDark: DramaticIronyEntry[],
  hasSecret: boolean,
  total: number,
): string {
  if (knowers.length > 0 && inTheDark.length > 0) {
    const firstKnower = knowers[0]!;
    const firstDark = inTheDark[0]!;
    const darkVerb = firstDark.state === "suspects" ? "suspects" : "is unaware";
    return `${firstKnower.npc} knows · ${firstDark.npc} ${darkVerb}`;
  }
  if (hasSecret) {
    const holder = knowers[0]?.npc ?? "Unknown";
    return `Hidden secret held by ${holder}`;
  }
  return `${total} character${total === 1 ? "" : "s"} tracking`;
}

/**
 * Groups per-character beliefs by topic to surface epistemic asymmetry
 * (who knows vs. who suspects or is unaware) without extra LLM calls.
 */
export function buildDramaticIronyGroups(
  npcBeliefs: StoryDNASet["npcBeliefs"] | null | undefined,
): DramaticIronyTopicGroup[] {
  if (!npcBeliefs || typeof npcBeliefs !== "object") return [];

  const byTopic = new Map<
    string,
    { label: string; byNpc: Map<string, DramaticIronyEntry> }
  >();

  for (const [rawNpc, entries] of Object.entries(npcBeliefs)) {
    const npc = rawNpc.trim();
    if (!npc || !Array.isArray(entries)) continue;
    const npcKey = npc.toLowerCase();

    for (const item of entries) {
      const topicLabel = item.topic.trim();
      if (!topicLabel) continue;
      const topicKey = topicLabel.toLowerCase();

      let bucket = byTopic.get(topicKey);
      if (!bucket) {
        bucket = { label: topicLabel, byNpc: new Map() };
        byTopic.set(topicKey, bucket);
      }

      const knowsSecret = Boolean(item.knowsSecret);
      const state = resolveState(item.knowledgeStatus, knowsSecret);
      bucket.byNpc.set(npcKey, {
        npc,
        belief: item.belief.trim(),
        state,
        knowsSecret,
      });
    }
  }

  const groups: DramaticIronyTopicGroup[] = [];
  for (const bucket of byTopic.values()) {
    const entries = [...bucket.byNpc.values()];
    if (entries.length === 0) continue;

    const hasSecret = entries.some((entry) => entry.knowsSecret);
    const knowers = entries.filter((entry) => entry.state === "knows" || entry.knowsSecret);
    const inTheDark = entries.filter(
      (entry) => entry.state === "unaware" || entry.state === "suspects",
    );
    const hasAsymmetry = knowers.length > 0 && inTheDark.length > 0;
    const ironyKind: DramaticIronyTopicGroup["ironyKind"] = hasAsymmetry
      ? "asymmetry"
      : hasSecret
        ? "secret"
        : "consensus";
    const summary = formatGapSummary(knowers, inTheDark, hasSecret, entries.length);
    const darkNpc = inTheDark[0]?.npc;

    groups.push({
      topic: bucket.label,
      entries,
      hasSecret,
      hasAsymmetry,
      ironyKind,
      summary,
      ...(darkNpc ? { unawareOrSuspectingNpc: darkNpc } : {}),
    });
  }

  return groups.sort((a, b) => IRONIC_ORDER[a.ironyKind] - IRONIC_ORDER[b.ironyKind]);
}
