import {
  inferAttireStateFromNarrative,
  type CharacterAttireState,
  type SceneProximity,
  type SceneStagingState,
} from "../../shared/content-fidelity.js";

export type PresetStatusCharacter = {
  name: string;
  physical?: string;
  clothes?: string;
  mental?: string;
  location?: string;
  inventoryItems: string[];
};

export type PresetNewFaceDraft = {
  name: string;
  seenAs?: string;
  gender?: string;
  age?: string;
  appearance?: string;
  personality?: string;
};

export type PresetTelemetry = {
  onSceneCharacters: PresetStatusCharacter[];
  offSceneCharacters: string[];
  attireStates: Record<string, CharacterAttireState>;
  wardrobeDeltas: Array<{ character: string; activeOutfit: string }>;
  stagingHint?: SceneStagingState;
  npcBeliefs: Array<{ npc: string; topic: string; belief: string; status: "knows" | "suspects" | "unaware" }>;
  threadUpdates: Array<{ title: string; action: "open" | "resolve"; summary?: string }>;
  newFaces: PresetNewFaceDraft[];
};

const EMPTY_VALUE_RE = /^(?:∅|none|null|empty|n\/a|unknown|-)$/i;
const OFF_SCENE_RE = /\((?:off[-_\s]?scene|departed)\)/i;
const POSTURE_RE = /\b(?:seated|sitting|kneeling|lying|leaning|crouching|standing|lounging|perched|sprawled)\b[^|;.\n]{0,100}/i;
const ANCHOR_FURNITURE_RE = /\b(?:[a-z]+\s+){0,2}(?:window\s*sill|stone\s*sill|sill|couch|sofa|bed|desk|table|counter|bar|bench|balcony|railing|hearth|fireplace|doorway|threshold|mat|booth|seat)\b/i;

function stripSecretClauses(value: string): string {
  return value
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !/\(secret\)/i.test(sentence))
    .join(" ")
    .replace(/\s*\(secret\)/gi, "")
    .trim();
}

function cleanValue(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  if (!cleaned || EMPTY_VALUE_RE.test(cleaned)) return undefined;
  return cleaned;
}

function parseStatusBlocks(rawContent: string): {
  onSceneCharacters: PresetStatusCharacter[];
  offSceneCharacters: string[];
  attireStates: Record<string, CharacterAttireState>;
  wardrobeDeltas: Array<{ character: string; activeOutfit: string }>;
  postures: Record<string, string>;
} {
  const onSceneCharacters: PresetStatusCharacter[] = [];
  const offSceneCharacters: string[] = [];
  const attireStates: Record<string, CharacterAttireState> = {};
  const wardrobeDeltas: Array<{ character: string; activeOutfit: string }> = [];
  const postures: Record<string, string> = {};

  for (const match of rawContent.matchAll(/<status\b[^>]*>([\s\S]*?)<\/status\s*>/gi)) {
    const body = (match[1] ?? "").replace(/<\/?(?:summary|details)\b[^>]*>/gi, "\n");
    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.replace(/^\s*[-*•]\s*/, "").trim();
      if (!line || /^status$/i.test(line) || !line.includes("|")) continue;
      const parts = line.split("|").map((p) => p.trim()).filter(Boolean);
      const rawName = parts[0] ?? "";
      if (!rawName || /:/.test(rawName)) continue;
      const isOffScene = OFF_SCENE_RE.test(rawName);
      const name = rawName.replace(/\s*\((?:off[-_\s]?scene|departed)\)\s*/gi, "").trim();
      if (!name || name.length < 2 || name.length > 100) continue;

      if (isOffScene) {
        if (!offSceneCharacters.some((n) => n.toLowerCase() === name.toLowerCase())) {
          offSceneCharacters.push(name);
        }
        continue;
      }

      let physical: string | undefined;
      let clothes: string | undefined;
      let mental: string | undefined;
      let location: string | undefined;
      const inventoryItems: string[] = [];

      for (const seg of parts.slice(1)) {
        const kv = /^([A-Za-z][A-Za-z0-9 _-]{0,30})\s*:\s*([\s\S]+)$/.exec(seg);
        if (!kv) continue;
        const key = kv[1]!.trim().toLowerCase();
        const val = cleanValue(kv[2]);
        if (!val) continue;
        if (key === "physical") physical = val;
        else if (key === "clothes" || key === "outfit" || key === "attire") clothes = val;
        else if (key === "mental") mental = val;
        else if (key === "location") location = val;
        else if (key === "inventory") {
          for (const item of val.split(/[,;]+/)) {
            const cleanItem = cleanValue(item);
            if (cleanItem && cleanItem.length <= 120) inventoryItems.push(cleanItem);
          }
        }
      }

      onSceneCharacters.push({
        name,
        ...(physical ? { physical } : {}),
        ...(clothes ? { clothes } : {}),
        ...(mental ? { mental } : {}),
        ...(location ? { location } : {}),
        inventoryItems,
      });

      if (clothes) {
        const inferred = inferAttireStateFromNarrative(clothes, clothes) ?? {
          mode: "dressed" as const,
          summary: clothes.slice(0, 320),
        };
        attireStates[name] = inferred;
        wardrobeDeltas.push({ character: name, activeOutfit: clothes.slice(0, 320) });
      }
      if (physical) {
        const postureMatch = physical.match(POSTURE_RE);
        if (postureMatch?.[0]) {
          postures[name] = postureMatch[0].trim().slice(0, 240);
        }
      }
    }
  }

  return { onSceneCharacters, offSceneCharacters, attireStates, wardrobeDeltas, postures };
}

function parseContinuityStaging(
  rawContent: string,
  statusPostures: Record<string, string>,
): SceneStagingState | undefined {
  let anchorFurniture: string | undefined;
  let proximity: SceneProximity | undefined;

  for (const match of rawContent.matchAll(/<(?:continuity)\b[^>]*>([\s\S]*?)<\/continuity\s*>/gi)) {
    const body = (match[1] ?? "").replace(/<\/?(?:summary|details)\b[^>]*>/gi, "\n");
    const stageLine = body.match(/(?:^|\n)\s*(?:[-*•]\s*)?Stage\s*:\s*([^\n]+)/i)?.[1]?.trim();
    if (!stageLine) continue;
    const anchorMatch = stageLine.match(ANCHOR_FURNITURE_RE);
    if (anchorMatch?.[0] && !anchorFurniture) {
      anchorFurniture = anchorMatch[0].trim().slice(0, 160);
    }
    if (/\b(?:against|touching|embracing|lap|pressed\s+against)\b/i.test(stageLine)) {
      proximity = "intimate_contact";
    } else if (/\b(?:beside|facing each other|next to|shoulder)\b/i.test(stageLine)) {
      proximity = "close";
    } else if (/\b(?:across the room|far end|opposite side)\b/i.test(stageLine)) {
      proximity = "distant";
    }
  }

  const hasPostures = Object.keys(statusPostures).length > 0;
  if (!anchorFurniture && !proximity && !hasPostures) return undefined;
  return {
    ...(anchorFurniture ? { anchorFurniture } : {}),
    ...(proximity ? { proximity } : {}),
    ...(hasPostures ? { postures: statusPostures } : {}),
  };
}

function splitNameWithParenNote(raw: string): Array<{ name: string; note?: string }> {
  const results: Array<{ name: string; note?: string }> = [];
  let buf = "";
  let depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (ch === "(") depth += 1;
    else if (ch === ")" && depth > 0) depth -= 1;
    if (ch === "," && depth === 0) {
      const piece = buf.trim();
      if (piece) {
        const m = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(piece);
        const name = (m ? m[1]! : piece).trim();
        const note = m?.[2]?.trim();
        if (name && !EMPTY_VALUE_RE.test(name)) results.push({ name, ...(note ? { note } : {}) });
      }
      buf = "";
    } else {
      buf += ch;
    }
  }
  const tail = buf.trim();
  if (tail) {
    const m = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(tail);
    const name = (m ? m[1]! : tail).trim();
    const note = m?.[2]?.trim();
    if (name && !EMPTY_VALUE_RE.test(name)) results.push({ name, ...(note ? { note } : {}) });
  }
  return results;
}

function parseTruthsBlocks(
  rawContent: string,
  onSceneNames: readonly string[],
): PresetTelemetry["npcBeliefs"] {
  const beliefs: PresetTelemetry["npcBeliefs"] = [];
  for (const match of rawContent.matchAll(/<(truths|hidden_truths)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
    const body = (match[2] ?? "").replace(/<\/?(?:summary|details)\b[^>]*>/gi, "\n");
    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.replace(/^\s*[-*•]\s*/, "").trim();
      if (!line || /^(?:hidden\s+truths|none)$/i.test(line)) continue;
      const parts = line.split("|").map((p) => p.trim()).filter(Boolean);
      if (parts.length < 3) continue;
      const topic = parts[0]!.replace(/^\[[^\]]+\]\s*/, "").trim().slice(0, 140);
      const truthSummary = parts[1]!.trim();
      if (!topic || !truthSummary) continue;

      const mentionedLower = new Set<string>();
      let hasKnower = false;
      for (const seg of parts.slice(2)) {
        const kv = /^(Knows|Suspects|Misled)\s*:\s*([\s\S]+)$/i.exec(seg);
        if (!kv) continue;
        const kind = kv[1]!.toLowerCase();
        const entries = splitNameWithParenNote(kv[2]!);
        for (const entry of entries) {
          mentionedLower.add(entry.name.toLowerCase());
          if (kind === "knows") {
            hasKnower = true;
            beliefs.push({
              npc: entry.name.slice(0, 120),
              topic,
              belief: truthSummary.slice(0, 400),
              status: "knows",
            });
          } else if (kind === "suspects") {
            beliefs.push({
              npc: entry.name.slice(0, 120),
              topic,
              belief: (entry.note || truthSummary).slice(0, 400),
              status: "suspects",
            });
          } else {
            beliefs.push({
              npc: entry.name.slice(0, 120),
              topic,
              belief: (entry.note || "Misled / unaware of truth").slice(0, 400),
              status: "unaware",
            });
          }
        }
      }
      if (hasKnower) {
        for (const name of onSceneNames) {
          if (!mentionedLower.has(name.toLowerCase())) {
            beliefs.push({
              npc: name.slice(0, 120),
              topic,
              belief: "Unaware",
              status: "unaware",
            });
          }
        }
      }
    }
  }
  return beliefs;
}

function parseThreadBlocks(rawContent: string): PresetTelemetry["threadUpdates"] {
  const updates: PresetTelemetry["threadUpdates"] = [];
  for (const match of rawContent.matchAll(/<(threads|story_threads)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
    const body = (match[2] ?? "").replace(/<\/?(?:summary|details)\b[^>]*>/gi, "\n");
    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.replace(/^\s*[-*•]\s*/, "").trim();
      const tagMatch = /^\[(Unresolved|Current|Seed|Possible|Resolved)\]\s+([\s\S]+)$/i.exec(line);
      if (!tagMatch) continue;
      const tag = tagMatch[1]!.toLowerCase();
      if (tag === "possible") continue;
      const summary = tagMatch[2]!.trim();
      if (!summary) continue;
      updates.push({
        title: summary.slice(0, 160),
        action: tag === "resolved" ? "resolve" : "open",
        ...(summary.length > 160 ? { summary: summary.slice(0, 1500) } : {}),
      });
    }
  }
  return updates;
}

function parseNewFacesBlocks(rawContent: string, proseText?: string): PresetNewFaceDraft[] {
  const drafts: PresetNewFaceDraft[] = [];
  const proseLower = proseText?.toLowerCase();

  for (const match of rawContent.matchAll(/<face\b[^>]*>([\s\S]*?)<\/face\s*>/gi)) {
    const body = match[1] ?? "";
    const fields: Record<string, string> = {};
    for (const rawLine of body.split(/\r?\n/)) {
      const kv = /^([A-Za-z][A-Za-z0-9 _-]{0,30})\s*:\s*([\s\S]+)$/.exec(rawLine.trim());
      if (kv) fields[kv[1]!.toLowerCase()] = stripSecretClauses(kv[2]!);
    }
    const name = cleanValue(fields.name);
    if (!name) continue;
    // Anti-spoiler: never expose unrevealed true name when prose only uses Seen as description.
    if (proseLower && !proseLower.includes(name.toLowerCase())) continue;
    const seenAs = cleanValue(fields["seen as"]);
    const gender = cleanValue(fields.gender);
    const age = cleanValue(fields.age);
    const appearance = cleanValue(fields.appearance);
    const personality = cleanValue(fields.personality);
    drafts.push({
      name,
      ...(seenAs ? { seenAs } : {}),
      ...(gender ? { gender } : {}),
      ...(age ? { age } : {}),
      ...(appearance ? { appearance } : {}),
      ...(personality ? { personality } : {}),
    });
  }

  for (const match of rawContent.matchAll(/<extra\b[^>]*>([\s\S]*?)<\/extra\s*>/gi)) {
    const parts = stripSecretClauses(match[1] ?? "").split("·").map((p) => p.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const name = cleanValue(parts[0]);
    if (!name) continue;
    if (proseLower && !proseLower.includes(name.toLowerCase())) continue;
    const ga = parts[1]?.split(",").map((s) => s.trim()) ?? [];
    const gender = cleanValue(ga[0]);
    const age = cleanValue(ga[1]);
    const appearance = cleanValue(parts[3]);
    const personality = cleanValue(parts[4]);
    drafts.push({
      name,
      ...(gender ? { gender } : {}),
      ...(age ? { age } : {}),
      ...(appearance ? { appearance } : {}),
      ...(personality ? { personality } : {}),
    });
  }

  return drafts;
}

/**
 * Deterministically extracts structured continuity, attire, epistemic truths,
 * story threads, and newcomer drafts from rich preset sidecar tags with zero LLM calls.
 */
export function extractPresetTelemetry(rawContent: string, proseText?: string): PresetTelemetry | undefined {
  if (!rawContent) return undefined;
  const status = parseStatusBlocks(rawContent);
  const stagingHint = parseContinuityStaging(rawContent, status.postures);
  const npcBeliefs = parseTruthsBlocks(rawContent, status.onSceneCharacters.map((c) => c.name));
  const threadUpdates = parseThreadBlocks(rawContent);
  const newFaces = parseNewFacesBlocks(rawContent, proseText);

  if (
    status.onSceneCharacters.length === 0
    && status.offSceneCharacters.length === 0
    && Object.keys(status.attireStates).length === 0
    && !stagingHint
    && npcBeliefs.length === 0
    && threadUpdates.length === 0
    && newFaces.length === 0
  ) {
    return undefined;
  }

  return {
    onSceneCharacters: status.onSceneCharacters,
    offSceneCharacters: status.offSceneCharacters,
    attireStates: status.attireStates,
    wardrobeDeltas: status.wardrobeDeltas,
    ...(stagingHint ? { stagingHint } : {}),
    npcBeliefs,
    threadUpdates,
    newFaces,
  };
}
