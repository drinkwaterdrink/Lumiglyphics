import {
  inferAttireStateFromNarrative,
  type CharacterAttireState,
  type SceneProximity,
  type SceneStagingState,
} from "../../shared/content-fidelity.js";
import type { AtlasMap, AtlasOccupant, AtlasRoom, AtlasRoomExit } from "../../shared/story-dna.js";
import type { SpeechDirection } from "../../shared/speech-direction.js";
import type {
  PresetArcPacing,
  PresetAtmosphereHint,
  PresetInventorySnapshot,
} from "../../shared/contracts.js";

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

export type PresetRelationshipUpdate = {
  fromCharacter: string;
  targetCharacter: string;
  affinity: number;
  trust: number;
  dynamicLabel: string;
  status?: string;
  sluiceState?: "sealed" | "straining" | "cracking" | "open";
  axesSummary?: string;
  unspoken?: string;
  obstacle?: string;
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
  atlasMap?: AtlasMap;
  microExpressions?: Record<string, string>;
  vocalTones?: Record<string, SpeechDirection["event"]>;
  relationshipUpdates?: PresetRelationshipUpdate[];
  relationshipSpacingHint?: string;
  transientConditions?: Record<string, string[]>;
  clearedConditionCharacters?: string[];
  chekhovProps?: string[];
  arcPacing?: PresetArcPacing;
  atmosphereHint?: PresetAtmosphereHint;
  inventorySnapshot?: PresetInventorySnapshot;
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

function matchVexaSections(raw: string, tag: string): string[] {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:\\[\\[|<)${escaped}\\b[^\\]>]*(?:\\]\\]|>)([\\s\\S]*?)(?:\\[\\[|<)\\/${escaped}\\s*(?:\\]\\]|>)`, "gi");
  const out: string[] = [];
  for (const m of raw.matchAll(re)) {
    if (m[1]) out.push(m[1]);
  }
  return out;
}

function matchVexaField(block: string, tag: string): string | undefined {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:\\[\\[|<)${escaped}\\b[^\\]>]*(?:\\]\\]|>)([\\s\\S]*?)(?:\\[\\[|<)\\/${escaped}\\s*(?:\\]\\]|>)`, "i");
  const m = re.exec(block);
  return cleanValue(m?.[1]);
}

function parseVexaState(rawContent: string, proseText?: string): {
  onSceneCharacters: PresetStatusCharacter[];
  offSceneCharacters: string[];
  attireStates: Record<string, CharacterAttireState>;
  wardrobeDeltas: Array<{ character: string; activeOutfit: string }>;
  postures: Record<string, string>;
  stagingHint?: SceneStagingState;
  npcBeliefs: PresetTelemetry["npcBeliefs"];
  threadUpdates: PresetTelemetry["threadUpdates"];
  newFaces: PresetNewFaceDraft[];
} {
  const onSceneCharacters: PresetStatusCharacter[] = [];
  const offSceneCharacters: string[] = [];
  const attireStates: Record<string, CharacterAttireState> = {};
  const wardrobeDeltas: Array<{ character: string; activeOutfit: string }> = [];
  const postures: Record<string, string> = {};
  const npcBeliefs: PresetTelemetry["npcBeliefs"] = [];
  const threadUpdates: PresetTelemetry["threadUpdates"] = [];
  const newFaces: PresetNewFaceDraft[] = [];

  if (!/(?:\[\[|<)\s*(?:internal[-_]?states?|state:(?:world|onscreen|offscreen|offscreen_agendas|entity_state|entityMem|story_notes|chekhov|inv))\b/i.test(rawContent)) {
    return { onSceneCharacters, offSceneCharacters, attireStates, wardrobeDeltas, postures, npcBeliefs, threadUpdates, newFaces };
  }

  // Inventory items (user/party inventory hints)
  const invItems: string[] = [];
  for (const invSec of matchVexaSections(rawContent, "state:inv")) {
    const rawInv = matchVexaField(invSec, "inv");
    if (!rawInv) continue;
    for (const piece of rawInv.split(/[\n,|;]+/)) {
      const cleaned = cleanValue(piece);
      if (cleaned && cleaned.length <= 120 && !invItems.includes(cleaned)) invItems.push(cleaned);
    }
  }

  // On-screen characters
  for (const osSec of matchVexaSections(rawContent, "state:onscreen")) {
    for (const ent of matchVexaSections(osSec, "ent_on")) {
      const name = matchVexaField(ent, "name");
      if (!name || name.length < 2 || name.length > 100) continue;
      const clothes = matchVexaField(ent, "clothes") ?? matchVexaField(ent, "outfit") ?? matchVexaField(ent, "attire");
      const pose = matchVexaField(ent, "pose") ?? matchVexaField(ent, "physical");
      const parrott = matchVexaField(ent, "parrott");
      onSceneCharacters.push({
        name,
        ...(pose ? { physical: pose } : {}),
        ...(clothes ? { clothes } : {}),
        ...(parrott ? { mental: parrott } : {}),
        inventoryItems: [],
      });
      if (clothes) {
        const inferred = inferAttireStateFromNarrative(clothes, clothes) ?? {
          mode: "dressed" as const,
          summary: clothes.slice(0, 320),
        };
        attireStates[name] = inferred;
        wardrobeDeltas.push({ character: name, activeOutfit: clothes.slice(0, 320) });
      }
      if (pose) {
        postures[name] = pose.slice(0, 240);
      }
    }
  }

  // World staging + optional user_clothes
  let stagingHint: SceneStagingState | undefined;
  const worldSections = matchVexaSections(rawContent, "state:world");
  if (worldSections.length > 0) {
    const ws = worldSections[worldSections.length - 1]!;
    const loc = matchVexaField(ws, "loc");
    const room = matchVexaField(ws, "room");
    const userPos = matchVexaField(ws, "user_pos");
    const userClothes = matchVexaField(ws, "user_clothes");
    const lighting = matchVexaField(ws, "lighting");

    if (userClothes) {
      attireStates["__user__"] = inferAttireStateFromNarrative(userClothes, userClothes) ?? {
        mode: "dressed" as const,
        summary: userClothes.slice(0, 320),
      };
    }

    const anchorSource = [room, userPos, loc].filter(Boolean).join(" — ");
    const anchorMatch = anchorSource.match(ANCHOR_FURNITURE_RE);
    const anchorParts: string[] = [];
    if (anchorMatch?.[0]) anchorParts.push(anchorMatch[0].trim());
    if (lighting) anchorParts.push(`Lighting: ${lighting}`);
    const anchorFurniture = anchorParts.length > 0 ? anchorParts.join(" · ").slice(0, 160) : undefined;
    if (anchorFurniture || Object.keys(postures).length > 0) {
      stagingHint = {
        ...(anchorFurniture ? { anchorFurniture } : {}),
        ...(Object.keys(postures).length > 0 ? { postures } : {}),
      };
    }
  } else if (Object.keys(postures).length > 0) {
    stagingHint = { postures };
  }

  // Attach party inventory hint to first on-scene character only if needed (handled via structuredHints separately too).
  if (invItems.length > 0 && onSceneCharacters.length > 0 && onSceneCharacters[0]!.inventoryItems.length === 0) {
    onSceneCharacters[0]!.inventoryItems = invItems.slice(0, 12);
  }

  // Off-screen characters
  for (const offSec of [...matchVexaSections(rawContent, "state:offscreen_agendas"), ...matchVexaSections(rawContent, "state:offscreen")]) {
    for (const ent of matchVexaSections(offSec, "ent_off")) {
      const name = matchVexaField(ent, "name");
      if (name && !offSceneCharacters.some((n) => n.toLowerCase() === name.toLowerCase())) {
        offSceneCharacters.push(name);
      }
    }
  }

  // Immutable character appearance drafts (anti-spoiler: skip if prose never mentions name; NEVER read [[private]])
  const proseLower = proseText?.toLowerCase();
  for (const esSec of matchVexaSections(rawContent, "state:entity_state")) {
    for (const ent of matchVexaSections(esSec, "ent_col")) {
      const name = matchVexaField(ent, "name");
      if (!name) continue;
      if (proseLower && !proseLower.includes(name.toLowerCase())) continue;
      const look = matchVexaField(ent, "look");
      const persona = matchVexaField(ent, "persona");
      newFaces.push({
        name,
        ...(look ? { appearance: look.slice(0, 600) } : {}),
        ...(persona ? { personality: persona.slice(0, 300) } : {}),
      });
    }
  }

  // Epistemic memory (`[[state:entityMem]]`) -> npcBeliefs
  for (const memSec of matchVexaSections(rawContent, "state:entityMem")) {
    for (const ent of matchVexaSections(memSec, "ent_mem")) {
      const npc = matchVexaField(ent, "name");
      if (!npc) continue;
      for (const mem of matchVexaSections(ent, "mem")) {
        const cleaned = cleanValue(mem);
        if (!cleaned) continue;
        const parts = cleaned.split("|").map((p) => p.trim()).filter(Boolean);
        const fact = parts[0];
        if (!fact) continue;
        const confSeg = parts.find((p) => /^C\s*:/i.test(p));
        const conf = (confSeg?.split(":")[1] ?? "CERTAIN").trim().toUpperCase();
        const status: "knows" | "suspects" | "unaware" =
          conf === "FALSE" ? "unaware" : conf === "UNCERTAIN" ? "suspects" : "knows";
        npcBeliefs.push({
          npc: npc.slice(0, 120),
          topic: fact.slice(0, 140),
          belief: fact.slice(0, 400),
          status,
        });
      }
    }
  }

  // Threads, seeds & Chekhov's Gun
  for (const noteSec of matchVexaSections(rawContent, "state:story_notes")) {
    for (const field of ["threads", "seeds"]) {
      const body = matchVexaField(noteSec, field);
      if (!body) continue;
      for (const rawPiece of body.split(/[\n;]+/)) {
        const line = rawPiece.replace(/^\s*[-*•]\s*/, "").trim();
        if (!line || EMPTY_VALUE_RE.test(line)) continue;
        const isResolved = /\[resolved\]|\(resolved\)|closed$/i.test(line);
        const title = line.replace(/^\[[^\]]+\]\s*/, "").trim().slice(0, 160);
        if (title) threadUpdates.push({ title, action: isResolved ? "resolve" : "open" });
      }
    }
  }
  for (const chkSec of matchVexaSections(rawContent, "state:chekhov")) {
    for (const secName of ["chamber", "locked", "fired"] as const) {
      const action: "open" | "resolve" = secName === "fired" ? "resolve" : "open";
      for (const secBody of matchVexaSections(chkSec, secName)) {
        for (const bullet of matchVexaSections(secBody, "bullet")) {
          const desc = cleanValue(bullet.split("|")[0]);
          if (desc) threadUpdates.push({ title: desc.slice(0, 160), action });
        }
      }
    }
    for (const item of matchVexaSections(chkSec, "item")) {
      const rawItem = cleanValue(item);
      if (!rawItem) continue;
      const isFired = /fired|resolved|closed/i.test(matchVexaField(item, "fired") ?? "");
      const title = (matchVexaField(item, "name") ?? rawItem).slice(0, 160);
      if (title) threadUpdates.push({ title, action: isFired ? "resolve" : "open" });
    }
  }

  return {
    onSceneCharacters,
    offSceneCharacters,
    attireStates,
    wardrobeDeltas,
    postures,
    ...(stagingHint ? { stagingHint } : {}),
    npcBeliefs,
    threadUpdates,
    newFaces,
  };
}

function parseCoordPair(raw: string | undefined): [number, number] | undefined {
  if (!raw) return undefined;
  const m = raw.match(/\[\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*\]/);
  if (!m) return undefined;
  const x = Number(m[1]);
  const y = Number(m[2]);
  return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 500 && Math.abs(y) <= 500 ? [x, y] : undefined;
}

function splitOutsideBrackets(raw: string | undefined): string[] {
  if (!raw) return [];
  const out: string[] = [];
  let buf = "";
  let depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (ch === "[") depth += 1;
    else if (ch === "]" && depth > 0) depth -= 1;
    if (depth === 0 && (ch === "|" || ch === ";" || ch === ",")) {
      const piece = buf.trim();
      if (piece) out.push(piece);
      buf = "";
    } else {
      buf += ch;
    }
  }
  const tail = buf.trim();
  if (tail) out.push(tail);
  return out;
}

function parseVexaAtlas(rawContent: string): AtlasMap | undefined {
  const locSections = matchVexaSections(rawContent, "state:locations");
  if (locSections.length === 0) return undefined;
  const sec = locSections[locSections.length - 1]!;

  let activeMapId: string | undefined;
  let activeLevel: number | undefined;
  let mapName = "Building Layout";
  let mainExit: string | undefined;
  const levels: Array<{ z: number; name: string }> = [];

  for (const idxBlock of matchVexaSections(sec, "map_index")) {
    const rawMapId = matchVexaField(idxBlock, "active_map_id");
    if (rawMapId) activeMapId = rawMapId.slice(0, 160);
    const rawLvl = matchVexaField(idxBlock, "active_level");
    if (rawLvl && /^[+-]?\d+$/.test(rawLvl.trim())) activeLevel = Number.parseInt(rawLvl.trim(), 10);
    for (const mapBlock of matchVexaSections(idxBlock, "map")) {
      const mId = matchVexaField(mapBlock, "id");
      const mName = matchVexaField(mapBlock, "name");
      if (mId && (!activeMapId || mId === activeMapId)) {
        activeMapId = activeMapId ?? mId.slice(0, 160);
        if (mName) mapName = mName.slice(0, 160);
      } else if (mName && mapName === "Building Layout") {
        mapName = mName.slice(0, 160);
      }
      const mExit = matchVexaField(mapBlock, "main_exit");
      if (mExit && !mainExit) mainExit = mExit.slice(0, 160);
      for (const lvlBlock of matchVexaSections(mapBlock, "level")) {
        const zStr = matchVexaField(lvlBlock, "z");
        const lName = matchVexaField(lvlBlock, "name");
        if (zStr && /^[+-]?\d+$/.test(zStr.trim()) && lName) {
          const z = Number.parseInt(zStr.trim(), 10);
          if (!levels.some((l) => l.z === z)) levels.push({ z, name: lName.slice(0, 120) });
        }
      }
    }
  }

  const rooms: AtlasRoom[] = [];
  for (const roomTag of ["loc_rend", "loc_load"]) {
    for (const rBlock of matchVexaSections(sec, roomTag)) {
      if (rooms.length >= 48) break;
      const id = matchVexaField(rBlock, "id")?.slice(0, 160);
      const name = matchVexaField(rBlock, "name")?.slice(0, 160);
      if (!id || !name || rooms.some((r) => r.id === id)) continue;
      const rMapId = matchVexaField(rBlock, "map_id")?.slice(0, 160);
      const dim = matchVexaField(rBlock, "dim")?.slice(0, 80);

      let level = 0;
      let gridX: number | undefined;
      let gridY: number | undefined;
      const rawGrid = matchVexaField(rBlock, "grid");
      if (rawGrid) {
        const gm = rawGrid.match(/\[\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*(?:,\s*([+-]?\d+))?\s*\]/);
        if (gm) {
          gridX = Number(gm[1]);
          gridY = Number(gm[2]);
          if (gm[3] !== undefined) level = Math.max(-50, Math.min(200, Number.parseInt(gm[3], 10)));
        }
      }

      let bbox: [number, number, number, number] | undefined;
      const rawBbox = matchVexaField(rBlock, "bbox");
      if (rawBbox) {
        const nums = (rawBbox.match(/[+-]?\d+(?:\.\d+)?/g) ?? []).map(Number);
        if (nums.length >= 4 && nums.slice(0, 4).every((n) => Number.isFinite(n) && Math.abs(n) <= 500)) {
          bbox = [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
        }
      }
      if (!bbox && gridX !== undefined && gridY !== undefined && dim) {
        const dm = dim.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/i);
        if (dm) {
          const w = Number(dm[1]);
          const h = Number(dm[2]);
          if (w > 0 && h > 0) bbox = [gridX, gridY, gridX + w, gridY + h];
        }
      }

      const features = splitOutsideBrackets(matchVexaField(rBlock, "features"))
        .map((f) => cleanValue(f))
        .filter((f): f is string => Boolean(f))
        .slice(0, 24)
        .map((f) => f.slice(0, 240));

      const adj = splitOutsideBrackets(matchVexaField(rBlock, "adj"))
        .map((a) => a.trim())
        .filter((a) => a && !/:\s*∅$/i.test(a) && !EMPTY_VALUE_RE.test(a))
        .slice(0, 16)
        .map((a) => a.slice(0, 160));

      const occupants: AtlasOccupant[] = [];
      for (const seg of splitOutsideBrackets(matchVexaField(rBlock, "occupants"))) {
        const trimmed = seg.trim();
        if (!trimmed || EMPTY_VALUE_RE.test(trimmed)) continue;
        const coord = parseCoordPair(trimmed);
        const occName = cleanValue(trimmed.replace(/\[[^\]]*\]/g, ""));
        if (occName && occName.length <= 120 && occupants.length < 16) {
          occupants.push({ name: occName, ...(coord ? { x: coord[0], y: coord[1] } : {}) });
        }
      }

      const exits: AtlasRoomExit[] = [];
      for (const seg of splitOutsideBrackets(matchVexaField(rBlock, "exits"))) {
        const trimmed = seg.trim();
        if (!trimmed || EMPTY_VALUE_RE.test(trimmed)) continue;
        const em = /^([NSEW]|Up|Down)\s*:\s*([A-Za-z0-9_-]+)/i.exec(trimmed);
        if (!em || /^∅$/i.test(em[2]!)) continue;
        const coord = parseCoordPair(trimmed);
        if (exits.length < 16) {
          exits.push({
            direction: em[1]!.slice(0, 24),
            targetId: em[2]!.slice(0, 160),
            ...(coord ? { x: coord[0], y: coord[1] } : {}),
          });
        }
      }

      rooms.push({
        id,
        ...(rMapId ? { mapId: rMapId } : {}),
        name,
        ...(dim ? { dim } : {}),
        ...(bbox ? { bbox } : {}),
        level,
        features,
        adj,
        occupants,
        exits,
      });
    }
  }

  if (rooms.length === 0) return undefined;

  let userPos: [number, number] | undefined;
  let worldLoc: string | undefined;
  const worldSections = matchVexaSections(rawContent, "state:world");
  if (worldSections.length > 0) {
    const ws = worldSections[worldSections.length - 1]!;
    userPos = parseCoordPair(matchVexaField(ws, "user_pos"));
    worldLoc = matchVexaField(ws, "loc");
  }

  let activeRoomId: string | undefined;
  if (worldLoc) {
    const locLow = worldLoc.toLowerCase();
    const tailSeg = locLow.split(/\s*(?:[-–—]|→|->)\s*/).pop()?.trim() ?? locLow;
    const matched = rooms.find(
      (r) => r.name.toLowerCase() === tailSeg
        || r.name.toLowerCase() === locLow
        || r.id.toLowerCase() === tailSeg.replace(/\s+/g, "_")
        || locLow.includes(r.name.toLowerCase()),
    );
    if (matched) {
      activeRoomId = matched.id;
      if (activeLevel === undefined) activeLevel = matched.level;
    }
  }
  if (!activeRoomId && rooms.length > 0) {
    const onActiveLvl = activeLevel !== undefined ? rooms.find((r) => r.level === activeLevel) : undefined;
    activeRoomId = (onActiveLvl ?? rooms[0])!.id;
  }

  const effectiveMapId = (activeMapId && !EMPTY_VALUE_RE.test(activeMapId) ? activeMapId : rooms[0]!.mapId) || "atlas_main";
  if (levels.length === 0) {
    const distinctZ = [...new Set(rooms.map((r) => r.level))].sort((a, b) => a - b);
    for (const z of distinctZ) {
      levels.push({ z, name: z === 0 ? "Ground Floor" : z > 0 ? `Floor ${z}` : `Basement ${Math.abs(z)}` });
    }
  }

  return {
    id: effectiveMapId.slice(0, 160),
    name: (worldLoc?.split(/\s*(?:[-–—]|→|->)\s*/)[0]?.trim() || mapName).slice(0, 160),
    ...(activeLevel !== undefined ? { activeLevel } : {}),
    levels: levels.slice(0, 24),
    ...(mainExit ? { mainExit } : {}),
    ...(userPos ? { userPos } : {}),
    ...(activeRoomId ? { activeRoomId } : {}),
    rooms,
    updatedAt: Date.now(),
  };
}

function parseSubtextAndVoice(
  rawContent: string,
  statusChars: readonly PresetStatusCharacter[],
  proseText?: string,
): {
  microExpressions: Record<string, string>;
  vocalTones: Record<string, SpeechDirection["event"]>;
} {
  const microExpressions: Record<string, string> = {};
  const vocalTones: Record<string, SpeechDirection["event"]> = {};

  // 1. Vexa `[[state:onscreen]]`: Inner Weather (IW) vs TFDY + Parrott emotion tree
  for (const osSec of matchVexaSections(rawContent, "state:onscreen")) {
    for (const ent of matchVexaSections(osSec, "ent_on")) {
      const name = matchVexaField(ent, "name");
      if (!name) continue;
      const parrott = (matchVexaField(ent, "parrott") ?? "").toLowerCase();
      const tfdy = matchVexaField(ent, "tfdy") ?? "";

      const pickAxis = (letter: string): number => {
        const m = new RegExp(`\\b${letter}\\s*([0-4])`, "i").exec(tfdy);
        return m ? Number(m[1]) : 0;
      };
      const T = pickAxis("T");
      const F = pickAxis("F");
      const D = pickAxis("D");
      const Y = pickAxis("Y");
      const iwMatch = /\bIW\s*([0-4])/i.exec(tfdy);
      const iw = iwMatch ? Number(iwMatch[1]) : (/\b(?:guarded|wary|tense|rigid|frost|cold)\b/.test(parrott) ? 1 : 2);

      const hasLove = T >= 3 || Y >= 3 || /\b(?:love|lust|desire|affection|longing|fond|tender)\b/.test(parrott);
      const hasAnger = F >= 3 || /\b(?:anger|rage|fury|disgust|revulsion|resent|irritat|contempt)\b/.test(parrott);
      const hasFear = D >= 3 || /\b(?:fear|dread|nervous|anxi|panic|uneas|alarm|wary)\b/.test(parrott);
      const hasSad = /\b(?:sad|grief|sorrow|guilt|shame|hurt|melanchol|lonely)\b/.test(parrott);
      const hasJoy = /\b(?:joy|amuse|cheer|relief|delight|pride)\b/.test(parrott);

      if (iw <= 1) {
        if (hasLove) {
          microExpressions[name] = iw === 0
            ? "composed frostbound poker-face expression, still features with subtle guarded warmth in the eyes"
            : "cool composed expression, measured gaze holding back subtle warmth";
          vocalTones[name] = iw === 0 ? "coldly" : "softly";
        } else if (hasAnger) {
          microExpressions[name] = "cool controlled expression, sharp unblinking gaze with subtle tension along the jaw";
          vocalTones[name] = F >= 3 ? "bitterly" : "coldly";
        } else if (hasFear) {
          microExpressions[name] = "impassive guarded mask, level gaze with slight tightness around the eyes and rigid posture";
          vocalTones[name] = "serious";
        } else if (hasSad) {
          microExpressions[name] = "quietly composed expression, restrained stillness at the corners of the mouth";
          vocalTones[name] = "softly";
        } else if (iw === 0) {
          microExpressions[name] = "frostbound impassive expression, cool steady gaze";
          vocalTones[name] = "coldly";
        }
      } else if (iw === 2) {
        if (hasAnger) {
          microExpressions[name] = "taut narrowed gaze, pressed lips and restrained jaw tension";
          vocalTones[name] = "serious";
        } else if (hasFear) {
          microExpressions[name] = "wary alert gaze, subtly furrowed brow";
          vocalTones[name] = "hesitantly";
        } else if (hasLove) {
          microExpressions[name] = "attentive softened gaze, subtle hint of warmth at the mouth";
          vocalTones[name] = "warmly";
        } else if (hasSad) {
          microExpressions[name] = "subdued pensive gaze, quiet demeanor";
          vocalTones[name] = "softly";
        }
      } else {
        if (hasLove) {
          microExpressions[name] = "openly warm expressive gaze, softened features and gentle flush";
          vocalTones[name] = "warmly";
        } else if (hasAnger) {
          microExpressions[name] = "fierce intense glare, taut jaw and coiled posture";
          vocalTones[name] = "urgent";
        } else if (hasJoy) {
          microExpressions[name] = "genuine bright smile, lively expressive eyes";
          vocalTones[name] = "excited";
        } else if (hasFear) {
          microExpressions[name] = "wide tense eyes, visibly shaken alert expression";
          vocalTones[name] = "trembling";
        }
      }
    }
  }

  // 2. Deus Ex `<psych>` & `<status>` Mental/Physical subtext
  for (const match of rawContent.matchAll(/<(?:psych|psychological_states)\b[^>]*>([\s\S]*?)<\/(?:psych|psychological_states)\s*>/gi)) {
    const body = (match[1] ?? "").replace(/<\/?(?:summary|details)\b[^>]*>/gi, "\n");
    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.replace(/^\s*[-*•]\s*/, "").trim();
      if (!line.includes("|")) continue;
      const parts = line.split("|").map((p) => p.trim()).filter(Boolean);
      const name = cleanValue(parts[0]);
      if (!name || microExpressions[name]) continue;
      const joined = parts.slice(1).join(" ").toLowerCase();
      if (/\b(?:drops charm|razor-precise|taut vigilance|poker|conceal|mask|dry|cold alarm|stiffens|guarded)\b/.test(joined)) {
        microExpressions[name] = "taut vigilant composure, sharp focused gaze and restrained jaw tension";
        vocalTones[name] = "serious";
      } else if (/\b(?:dread|alarm|panic|fear|rattled|shaken)\b/.test(joined)) {
        microExpressions[name] = "controlled alert expression, guarded eyes concealing inner tension";
        vocalTones[name] = "urgent";
      } else if (/\b(?:warmth|tender|affection|fond|relief)\b/.test(joined)) {
        microExpressions[name] = "warm attentive gaze, subtly softened expression";
        vocalTones[name] = "warmly";
      } else if (/\b(?:humiliat|shame|hurt|grief)\b/.test(joined)) {
        microExpressions[name] = "guarded composed expression, tight mouth and averted eyes";
        vocalTones[name] = "hesitantly";
      }
    }
  }

  for (const c of statusChars) {
    if (microExpressions[c.name]) continue;
    const combined = `${c.mental ?? ""} ${c.physical ?? ""}`.toLowerCase();
    if (!combined.trim()) continue;
    if (/\b(?:rigid|alert|guarded|mask|conceal)\b/.test(combined) && /\b(?:alarm|dread|protect|fear|tense)\b/.test(combined)) {
      microExpressions[c.name] = "controlled rigid composure, sharp alert gaze with subtle jaw tension";
      vocalTones[c.name] = "serious";
    }
  }

  // 3. Preset-agnostic prose masked-emotion fallback
  if (proseText) {
    for (const c of statusChars) {
      if (microExpressions[c.name]) continue;
      const first = c.name.split(/\s+/)[0] ?? c.name;
      const esc = first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`\\b${esc}\\b[^.!?\\n]{0,90}\\b(?:kept (?:her|his|their) (?:face|expression) (?:blank|neutral|calm)|forced a (?:calm |polite )?smile|masked (?:her|his|their) (?:panic|anger|fear)|poker face)\\b`, "i");
      if (re.test(proseText)) {
        microExpressions[c.name] = "deliberately neutral poker-face expression, subtle tightness around the eyes and jaw";
        vocalTones[c.name] = "coldly";
      }
    }
  }

  return { microExpressions, vocalTones };
}

const VEXA_MATRIX_AXES: ReadonlyArray<{ emoji: string; name: string; positive: boolean; trustWeight: number }> = [
  { emoji: "🌶️", name: "Eros", positive: true, trustWeight: 0.3 },
  { emoji: "🎲", name: "Ludus", positive: true, trustWeight: 0.2 },
  { emoji: "🤝", name: "Philia", positive: true, trustWeight: 1.0 },
  { emoji: "🛠️", name: "Pragma", positive: true, trustWeight: 1.0 },
  { emoji: "🏠", name: "Storge", positive: true, trustWeight: 0.9 },
  { emoji: "🕊️", name: "Agape", positive: true, trustWeight: 1.0 },
  { emoji: "😠", name: "Misos", positive: false, trustWeight: -1.0 },
  { emoji: "🥊", name: "Eris", positive: false, trustWeight: -0.5 },
  { emoji: "❄️", name: "Echthros", positive: false, trustWeight: -1.0 },
  { emoji: "🪨", name: "Stasis", positive: false, trustWeight: -0.2 },
  { emoji: "🌫️", name: "Adiaphora", positive: false, trustWeight: -0.3 },
  { emoji: "🐍", name: "Phthonos", positive: false, trustWeight: -0.9 },
];

function parseRelationshipTelemetry(
  rawContent: string,
  onSceneNames: readonly string[],
): {
  relationshipUpdates: PresetRelationshipUpdate[];
  relationshipSpacingHint?: string;
} {
  const updates: PresetRelationshipUpdate[] = [];

  // 1. Vexa `[[state:dam]]` sluice & cracking/straining filter map
  const damByPair = new Map<string, { sluiceState: NonNullable<PresetRelationshipUpdate["sluiceState"]>; intent?: string; clash: boolean }>();
  const normPairKey = (a: string, b: string) => [a.trim().toLowerCase(), b.trim().toLowerCase()].sort().join("↔");

  for (const damSec of matchVexaSections(rawContent, "state:dam")) {
    for (const ent of matchVexaSections(damSec, "ent_dam")) {
      const rawPair = matchVexaField(ent, "pair");
      if (!rawPair) continue;
      const names = rawPair.split(/\s*(?:→|->|↔|<->)\s*/).map((s) => s.trim()).filter(Boolean);
      if (names.length < 2) continue;
      const sluice = (matchVexaField(ent, "sluice") ?? "").toLowerCase();
      const filters = (matchVexaField(ent, "filters") ?? "").toLowerCase();
      const misc = (matchVexaField(ent, "misc") ?? "").toLowerCase();
      const intent = cleanValue((matchVexaField(ent, "intent") ?? "").replace(/^intent\s*:\s*/i, ""));
      const clash = /\bclash\s*:\s*y\b/.test(misc);
      const sluiceState: NonNullable<PresetRelationshipUpdate["sluiceState"]> =
        filters.includes("crack") ? "cracking"
          : (filters.includes("strain") || clash) ? "straining"
            : /\b[el]\s*:\s*(?:open|o)\b/.test(sluice) ? "open"
              : "sealed";
      damByPair.set(normPairKey(names[0]!, names[1]!), { sluiceState, ...(intent ? { intent } : {}), clash });
    }
  }

  // 2. Vexa `[[state:pair]]` (Aether Matrix)
  for (const pairSec of matchVexaSections(rawContent, "state:pair")) {
    for (const pairBlock of matchVexaSections(pairSec, "pair")) {
      const rawNames = matchVexaField(pairBlock, "names");
      if (!rawNames) continue;
      const names = rawNames.split(/\s*(?:↔|<->|→|->)\s*/).map((s) => s.trim()).filter(Boolean);
      if (names.length < 2) continue;
      const [charA, charB] = [names[0]!.slice(0, 120), names[1]!.slice(0, 120)];
      const mode = (matchVexaField(pairBlock, "mode") ?? "").replace(/^mode\s*:\s*/i, "").trim();
      const pairDam = matchVexaField(pairBlock, "dam") ?? "";
      const matrixStr = matchVexaField(pairBlock, "matrix") ?? "";
      const expectStr = cleanValue(matchVexaField(pairBlock, "expect"));
      const boundStr = cleanValue(matchVexaField(pairBlock, "bound"));
      const wallStr = cleanValue((matchVexaField(pairBlock, "wall") ?? "").replace(/^wall\s*:\s*/i, ""));

      let posScore = 0;
      let negScore = 0;
      let trustRaw = 0;
      const activeAxes: Array<{ label: string; score: number }> = [];
      for (const ax of VEXA_MATRIX_AXES) {
        const escEmoji = ax.emoji.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const m = new RegExp(`${escEmoji}\\s*\\[\\s*(\\d+)\\s*,\\s*(\\d+)\\s*\\]`).exec(matrixStr);
        if (!m) continue;
        const xp = Number(m[1]);
        const lvl = Math.max(1, Number(m[2]));
        const score = (lvl - 1) * 20 + xp;
        if (score > 0) {
          if (ax.positive) posScore += score;
          else negScore += score;
          trustRaw += score * ax.trustWeight;
          activeAxes.push({ label: `${ax.name} Lv${lvl}${xp > 0 ? ` (${xp}xp)` : ""}`, score });
        }
      }
      activeAxes.sort((a, b) => b.score - a.score);
      const axesSummary = activeAxes.slice(0, 4).map((a) => a.label).join(" · ").slice(0, 240) || undefined;

      let affinity = Math.max(-100, Math.min(100, Math.round((posScore - negScore) * 0.85)));
      const modeLow = mode.toLowerCase();
      if (affinity === 0) {
        if (modeLow === "lovers" || modeLow === "committed") affinity = 65;
        else if (modeLow === "warm" || modeLow === "physical" || modeLow === "slow-burn") affinity = 25;
        else if (modeLow === "hostile" || modeLow === "severed") affinity = -55;
        else if (modeLow === "strained") affinity = -20;
      }
      const trust = Math.max(-100, Math.min(100, Math.round(trustRaw * 0.85)));

      const damEntry = damByPair.get(normPairKey(charA, charB));
      const sluiceState: PresetRelationshipUpdate["sluiceState"] = damEntry?.sluiceState
        ?? (/\b[el]\s*:\s*o\b/i.test(pairDam) ? "open" : pairDam ? "sealed" : undefined);
      const unspoken = (expectStr || damEntry?.intent)?.slice(0, 300);
      const obstacle = ([boundStr, wallStr].filter(Boolean).join(" · ") || undefined)?.slice(0, 300);
      const dynamicLabel = (mode ? mode.charAt(0).toUpperCase() + mode.slice(1) : "Tracked Bond").slice(0, 160);
      const status = [axesSummary, sluiceState ? `Emotional dam: ${sluiceState}` : ""].filter(Boolean).join(" — ").slice(0, 300);

      updates.push(
        {
          fromCharacter: charA,
          targetCharacter: charB,
          affinity,
          trust,
          dynamicLabel,
          ...(status ? { status } : {}),
          ...(sluiceState ? { sluiceState } : {}),
          ...(axesSummary ? { axesSummary } : {}),
          ...(unspoken ? { unspoken } : {}),
          ...(obstacle ? { obstacle } : {}),
        },
        {
          fromCharacter: charB,
          targetCharacter: charA,
          affinity,
          trust,
          dynamicLabel,
          ...(status ? { status } : {}),
          ...(sluiceState ? { sluiceState } : {}),
          ...(axesSummary ? { axesSummary } : {}),
          ...(unspoken ? { unspoken } : {}),
          ...(obstacle ? { obstacle } : {}),
        },
      );
    }
  }

  // 3. Deus Ex `<relationships>`
  for (const match of rawContent.matchAll(/<relationships\b[^>]*>([\s\S]*?)<\/relationships\s*>/gi)) {
    const body = (match[1] ?? "").replace(/<\/?(?:summary|details)\b[^>]*>/gi, "\n");
    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.replace(/^\s*[-*•]\s*/, "").trim();
      if (!line || /^relationships$/i.test(line) || !line.includes("|")) continue;
      const parts = line.split("|").map((p) => p.trim()).filter(Boolean);
      const npc = cleanValue(parts[0]);
      if (!npc || npc.length > 120) continue;
      let affinity = 0;
      let stage = "Known";
      let unspoken: string | undefined;
      let obstacle: string | undefined;
      for (const seg of parts.slice(1)) {
        const kv = /^([A-Za-z ]+)\s*:\s*([\s\S]+)$/.exec(seg);
        if (!kv) continue;
        const k = kv[1]!.trim().toLowerCase();
        const v = cleanValue(kv[2]);
        if (!v) continue;
        if (k === "closeness" || k === "affinity") {
          const n = Number.parseInt(v.replace(/[^\d+-]/g, ""), 10);
          if (Number.isFinite(n)) affinity = Math.max(-100, Math.min(100, n));
        } else if (k === "stage" || k === "dynamic") {
          stage = v.slice(0, 160);
        } else if (k === "unspoken") {
          unspoken = v.slice(0, 300);
        } else if (k === "obstacle") {
          obstacle = v.slice(0, 300);
        }
      }
      const stageLow = stage.toLowerCase();
      const sluiceState: PresetRelationshipUpdate["sluiceState"] =
        /\b(?:tension|strained|conflict|fractur)\b/.test(stageLow) ? "straining"
          : /\b(?:guarded|cold|distant|stranger)\b/.test(stageLow) ? "sealed"
            : /\b(?:intimate|lovers|devoted|close|trusted)\b/.test(stageLow) ? "open"
              : undefined;
      const trust = Math.max(-100, Math.min(100, obstacle ? Math.round(affinity * 0.65) : affinity));
      updates.push({
        fromCharacter: npc,
        targetCharacter: "__user__",
        affinity,
        trust,
        dynamicLabel: stage,
        ...(unspoken || obstacle ? { status: [unspoken ? `Unspoken: ${unspoken}` : "", obstacle ? `Obstacle: ${obstacle}` : ""].filter(Boolean).join(" · ").slice(0, 300) } : {}),
        ...(sluiceState ? { sluiceState } : {}),
        ...(unspoken ? { unspoken } : {}),
        ...(obstacle ? { obstacle } : {}),
      });
    }
  }

  // 4. Derive two-shot body-language spacing hint for co-present characters
  let relationshipSpacingHint: string | undefined;
  const onSceneLower = new Set(onSceneNames.map((n) => n.toLowerCase()));
  const activeRel = updates.find((u) =>
    onSceneLower.has(u.fromCharacter.toLowerCase())
    && (u.targetCharacter === "__user__" || u.targetCharacter.toLowerCase() === "user" || onSceneLower.has(u.targetCharacter.toLowerCase())),
  ) ?? updates[0];
  if (activeRel) {
    const dynLow = activeRel.dynamicLabel.toLowerCase();
    if (activeRel.affinity <= -25 || /\b(?:hostile|severed|enemy|bitter)\b/.test(dynLow)) {
      relationshipSpacingHint = "guarded physical distance between subjects, angled defensive body language and tense personal space";
    } else if (activeRel.sluiceState === "cracking" || activeRel.sluiceState === "straining" || /\b(?:tension|slow-burn|strained)\b/.test(dynLow)) {
      relationshipSpacingHint = "charged close proximity with restrained body language and subtle hesitant tension";
    } else if (activeRel.affinity >= 50 || /\b(?:lovers|physical|committed|intimate)\b/.test(dynLow)) {
      relationshipSpacingHint = "natural intimate closeness, relaxed open body language angled comfortably toward one another";
    } else if (activeRel.affinity >= 20 || /\b(?:warm|ally|friend|interested)\b/.test(dynLow)) {
      relationshipSpacingHint = "comfortable companionable proximity, open engaged posture";
    }
  }

  return {
    relationshipUpdates: updates.slice(0, 32),
    ...(relationshipSpacingHint ? { relationshipSpacingHint } : {}),
  };
}

const PHYSICAL_CONDITION_RULES: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(?:rain[- ]soaked|drenched|soaked\s+(?:through|hair|skin)|wet\s+(?:black\s+|brown\s+|blonde\s+|dark\s+)?hair)\b/i, label: "rain-soaked hair and damp glistening skin" },
  { pattern: /\b(?:snow[- ]dusted|frost[- ]rimmed)\b/i, label: "snow-dusted hair and shoulders" },
  { pattern: /\b(?:taped\s+knuckles|knuckles\s+wrapped|bandaged\s+knuckles|wrapped\s+knuckles)\b/i, label: "wrapped bandaged knuckles" },
  { pattern: /\b(?:bandaged\s+(?:wrist|arm|hand|shoulder|forehead|brow|neck))\b/i, label: "visible white bandage dressing" },
  { pattern: /\b(?:split\s+lip|bleeding\s+lip|bloodied\s+lip)\b/i, label: "fresh split lip" },
  { pattern: /\b(?:bruised\s+(?:cheek|jaw|eye|knuckles))\b/i, label: "subtle facial bruising" },
  { pattern: /\b(?:stage\s*3\s*\(?wasted|stumbling\s+drunk|heavily\s+intoxicated)\b/i, label: "deeply flushed face, heavy-lidded unfocused eyes and disheveled posture" },
  { pattern: /\b(?:stage\s*2\s*\(?drunk|slurred\s+speech|bloodshot\s+eyes|tipsy\s+flush|drunken\s+flush|flushed\s+from\s+(?:wine|alcohol|whiskey|drink))\b/i, label: "warm alcohol-flushed cheeks and heavy-lidded glassy eyes" },
  { pattern: /\b(?:stage\s*1\s*\(?buzzed|mildly\s+buzzed|tipsy)\b/i, label: "subtle warm facial flush, relaxed lowered-guard posture" },
  { pattern: /\b(?:flushed\s+cheeks|crimson\s+blush|deep\s+blush)\b/i, label: "visibly flushed cheeks" },
  { pattern: /\b(?:drenched\s+in\s+sweat|sweat[- ]sheened|breathless\s+and\s+sweating)\b/i, label: "subtle exertion sweat sheen on skin" },
  { pattern: /\b(?:exhausted|sleep[- ]deprived|dark\s+circles\s+under)\b/i, label: "faint tired shadows beneath the eyes" },
];

const CONDITION_RECOVERY_RE = /\b(?:dried\s+off|toweled\s+(?:her|his|their|your)\s+hair|changed\s+into\s+dry|removed\s+the\s+bandage|unwrapped\s+(?:her|his|their|your)\s+knuckles|fully\s+healed|sobered\s+up|slept\s+soundly\s+until\s+morning)\b/i;

function extractConditionsFromText(text: string | undefined): string[] {
  if (!text) return [];
  const found: string[] = [];
  for (const rule of PHYSICAL_CONDITION_RULES) {
    if (rule.pattern.test(text) && !found.includes(rule.label)) {
      found.push(rule.label);
      if (found.length >= 4) break;
    }
  }
  return found;
}

function parsePhysicalConditions(
  rawContent: string,
  statusChars: readonly PresetStatusCharacter[],
  vexaChars: readonly PresetStatusCharacter[],
  proseText?: string,
): {
  transientConditions: Record<string, string[]>;
  clearedConditionCharacters: string[];
} {
  const transientConditions: Record<string, string[]> = {};
  const cleared = new Set<string>();
  const addConds = (who: string, conds: readonly string[]) => {
    if (!conds.length) return;
    const list = (transientConditions[who] ??= []);
    for (const c of conds) {
      if (!list.includes(c) && list.length < 4) list.push(c);
    }
  };

  // 1. Deus Ex `<status>` & Vexa `[[state:onscreen]]`
  for (const c of [...statusChars, ...vexaChars]) {
    const conds = extractConditionsFromText(`${c.physical ?? ""} ${c.clothes ?? ""}`);
    addConds(c.name, conds);
  }

  // 2. Vexa `[[state:inv]]` `[[status]]` & `[[state:world]]` `[[user_clothes]]` -> `__user__`
  for (const invSec of matchVexaSections(rawContent, "state:inv")) {
    addConds("__user__", extractConditionsFromText(matchVexaField(invSec, "status")));
  }
  for (const ws of matchVexaSections(rawContent, "state:world")) {
    addConds("__user__", extractConditionsFromText(matchVexaField(ws, "user_clothes")));
  }

  // 3. Prose attribution for named characters & 2nd-person user
  if (proseText) {
    const sentences = proseText.split(/(?<=[.!?])\s+/);
    const knownNames = [...new Set([...statusChars, ...vexaChars].map((c) => c.name))];
    for (const sent of sentences) {
      const conds = extractConditionsFromText(sent);
      const recovered = CONDITION_RECOVERY_RE.test(sent);
      if (!conds.length && !recovered) continue;
      let matchedChar = false;
      for (const name of knownNames) {
        const first = name.split(/\s+/)[0] ?? name;
        if (first.length >= 3 && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(sent)) {
          matchedChar = true;
          if (recovered) cleared.add(name);
          else addConds(name, conds);
        }
      }
      if (!matchedChar && /\b(?:you|your)\b/i.test(sent)) {
        if (recovered) cleared.add("__user__");
        else addConds("__user__", conds);
      }
    }
  }

  return {
    transientConditions,
    clearedConditionCharacters: [...cleared],
  };
}

const CHEKHOV_VISUAL_OBJECT_RE = /\b(?:key|lantern|lamp|candle|envelope|disc|token|coin|letter|note|vial|bottle|glass|cup|blade|dagger|knife|sword|pistol|gun|rifle|ring|locket|pendant|necklace|watch|clock|mirror|book|ledger|journal|dossier|map|seal|wax|stain|crack|cracked|window|door|latch|lock|deadbolt|drawer|box|chest|parcel|package|coat|glove|scarf|cigarette|lighter|ash|photograph|card|amulet|feather|ribbon)\b/i;
const CHEKHOV_ABSTRACT_DISQUALIFIER_RE = /\b(?:19\d\d|20\d\d|archive|manifest|patrol|tomorrow|midnight|06:00|23:59|forged|suspect|secretly|unlogged|courier|dealer|sublevel|underneath|mortality|retest|monitors|intake|syndicate|conspiracy|rumor|gossip)\b/i;

function parseChekhovProps(rawContent: string): string[] {
  const candidates: string[] = [];

  // 1. Vexa `[[state:chekhov]]` -> `[[chamber]]` -> `[[bullet]]`
  for (const chkSec of matchVexaSections(rawContent, "state:chekhov")) {
    for (const chamber of matchVexaSections(chkSec, "chamber")) {
      for (const bullet of matchVexaSections(chamber, "bullet")) {
        const desc = cleanValue(bullet.split("|")[0]);
        if (desc) candidates.push(desc);
      }
    }
  }
  // 2. Vexa `[[state:story_notes]]` -> `[[seeds]]`
  for (const noteSec of matchVexaSections(rawContent, "state:story_notes")) {
    const seeds = matchVexaField(noteSec, "seeds");
    if (seeds) {
      for (const seg of seeds.split(/[\n;|]+/)) {
        const cleaned = cleanValue(seg);
        if (cleaned) candidates.push(cleaned);
      }
    }
  }
  // 3. Deus Ex `<threads>` `[Seed]` & `<foreshadow>` `Clues:`
  for (const match of rawContent.matchAll(/<(?:threads|story_threads)\b[^>]*>([\s\S]*?)<\/(?:threads|story_threads)\s*>/gi)) {
    for (const rawLine of (match[1] ?? "").split(/\r?\n/)) {
      const m = /^\s*[-*•]?\s*\[Seed\]\s+(.+)$/i.exec(rawLine.trim());
      if (m?.[1]) {
        const cleaned = cleanValue(m[1]);
        if (cleaned) candidates.push(cleaned);
      }
    }
  }
  for (const match of rawContent.matchAll(/<(?:foreshadow|foreshadowing)\b[^>]*>([\s\S]*?)<\/(?:foreshadow|foreshadowing)\s*>/gi)) {
    for (const rawLine of (match[1] ?? "").split(/\r?\n/)) {
      const clueMatch = /\bClues\s*:\s*([^|\n]+)/i.exec(rawLine);
      const cleaned = cleanValue(clueMatch?.[1]);
      if (cleaned) candidates.push(cleaned);
    }
  }

  const props: string[] = [];
  for (const cand of candidates) {
    if (cand.length < 4 || cand.length > 140) continue;
    if (!CHEKHOV_VISUAL_OBJECT_RE.test(cand)) continue;
    if (CHEKHOV_ABSTRACT_DISQUALIFIER_RE.test(cand)) continue;
    const norm = cand.replace(/[.]+$/, "").trim();
    if (!props.some((p) => p.toLowerCase() === norm.toLowerCase())) {
      props.push(norm);
      if (props.length >= 2) break;
    }
  }
  return props;
}

function parseArcAndPacing(rawContent: string): PresetArcPacing | undefined {
  let arc: string | undefined;
  let act: string | undefined;
  let genre: string | undefined;
  let pacing: PresetArcPacing["pacing"];

  const arcSecs = matchVexaSections(rawContent, "state:arc");
  if (arcSecs.length > 0) {
    const info = matchVexaField(arcSecs[arcSecs.length - 1]!, "info");
    if (info) {
      const parts = info.split("|").map((p) => cleanValue(p));
      if (parts[0] && !/^\[.*\]$/.test(parts[0])) arc = parts[0].slice(0, 120);
      if (parts[1] && !/^\[.*\]$/.test(parts[1])) act = parts[1].slice(0, 40);
      if (parts[2] && !/^\[.*\]$/.test(parts[2])) genre = parts[2].slice(0, 60);
    }
  }

  const worldSecs = matchVexaSections(rawContent, "state:world");
  if (worldSecs.length > 0) {
    const rawPacing = matchVexaField(worldSecs[worldSecs.length - 1]!, "pacing")?.toUpperCase();
    if (rawPacing === "SLOW" || rawPacing === "FLOW" || rawPacing === "PUSH") pacing = rawPacing;
  }

  if (!arc) {
    for (const match of rawContent.matchAll(/<plotlines\b[^>]*>([\s\S]*?)<\/plotlines\s*>/gi)) {
      const body = (match[1] ?? "").replace(/<\/?(?:summary|details)\b[^>]*>/gi, "\n");
      const m = /(?:^|\n)\s*(?:[-*•]\s*)?Main\s+Plot\s*:\s*([^\n]+)/i.exec(body);
      const val = cleanValue(m?.[1]);
      if (val) {
        arc = val.slice(0, 120);
        break;
      }
    }
  }

  if (!arc && !act && !genre && !pacing) return undefined;
  return {
    ...(arc ? { arc } : {}),
    ...(act ? { act } : {}),
    ...(genre ? { genre } : {}),
    ...(pacing ? { pacing } : {}),
  };
}

function mapWeatherToAmbientEffect(weather: string | undefined): string | undefined {
  if (!weather) return undefined;
  const w = weather.toLowerCase();
  if (/\b(?:rain|storm|thunder|drizzle|downpour|sleet)\b/.test(w)) return "rain";
  if (/\b(?:snow|blizzard|flurries)\b/.test(w)) return "snow";
  if (/\b(?:fog|mist|haze)\b/.test(w)) return "fog";
  if (/\b(?:ember|wildfire|blaze|inferno)\b/.test(w)) return "embers";
  if (/\b(?:ash|smoke|cinder)\b/.test(w)) return "ash";
  if (/\b(?:petal|blossom|sakura)\b/.test(w)) return "petals";
  if (/\b(?:firefl)/i.test(w)) return "fireflies";
  return undefined;
}

function mapLightingToRimTint(lighting: string | undefined): string | undefined {
  if (!lighting) return undefined;
  const l = lighting.toLowerCase();
  if (/\b(?:neon|cyan|electric|terminal|hologram)\b/.test(l)) return "#52d5ff";
  if (/\b(?:crimson|red|blood|alarm|emergency)\b/.test(l)) return "#f07178";
  if (/\b(?:emerald|jade|forest|green\s+glow)\b/.test(l)) return "#6ee7b7";
  if (/\b(?:violet|amethyst|purple|magenta)\b/.test(l)) return "#c084fc";
  if (/\b(?:warm|amber|candle|golden|hearth|lantern|sunset|firelight|tungsten)\b/.test(l)) return "#f5b971";
  if (/\b(?:cool|moon|overcast|blue|twilight|silver|rain|fluorescent)\b/.test(l)) return "#8bb8e8";
  return undefined;
}

function mapAudioZoneToAcousticMode(audioZone: string | undefined): PresetAtmosphereHint["acousticMode"] {
  if (!audioZone) return undefined;
  const a = audioZone.toLowerCase();
  if (/\b(?:closed\s+door|thick\s+wall|deadbolt|through\s+(?:the\s+)?(?:wall|glass|door)|soundproof|sealed|muffled)\b/.test(a)) return "muffled";
  if (/\b(?:echo|vaulted|cavern|cathedral|marble\s+hall|empty\s+corridor|stairwell|subterranean)\b/.test(a)) return "echo";
  if (/\b(?:whisper|close\s+quarters|hushed|quiet\s+room|small\s+room|booth|tent)\b/.test(a)) return "intimate";
  if (/\b(?:outdoor|open\s+air|courtyard|street|wind|rooftop|field)\b/.test(a)) return "open";
  return undefined;
}

function parseAtmosphereAndAcoustics(rawContent: string): PresetAtmosphereHint | undefined {
  let weather: string | undefined;
  let lighting: string | undefined;
  let audioZone: string | undefined;

  const worldSecs = matchVexaSections(rawContent, "state:world");
  if (worldSecs.length > 0) {
    const ws = worldSecs[worldSecs.length - 1]!;
    weather = matchVexaField(ws, "weather")?.slice(0, 120);
    lighting = matchVexaField(ws, "lighting")?.slice(0, 200);
    audioZone = matchVexaField(ws, "audio")?.slice(0, 200);
  }

  if (!weather) {
    for (const match of rawContent.matchAll(/<tracker\b[^>]*>([\s\S]*?)<\/tracker\s*>/gi)) {
      const parts = (match[1] ?? "").split("|").map((p) => cleanValue(p));
      const candidate = parts.find((p) => p && /\b(?:rain|storm|snow|fog|mist|overcast|clear|sunny|wind|drizzle|cloud)\b/i.test(p));
      if (candidate) {
        weather = candidate.replace(/^[^\w]+/, "").trim().slice(0, 120);
        break;
      }
    }
  }

  const ambientEffect = mapWeatherToAmbientEffect(weather);
  const rimTint = mapLightingToRimTint(lighting);
  const acousticMode = mapAudioZoneToAcousticMode(audioZone);

  if (!weather && !lighting && !audioZone && !ambientEffect && !rimTint && !acousticMode) return undefined;
  return {
    ...(weather ? { weather } : {}),
    ...(lighting ? { lighting } : {}),
    ...(ambientEffect ? { ambientEffect } : {}),
    ...(rimTint ? { rimTint } : {}),
    ...(audioZone ? { audioZone } : {}),
    ...(acousticMode ? { acousticMode } : {}),
  };
}

function parseInventorySnapshot(
  rawContent: string,
  statusChars: readonly PresetStatusCharacter[],
): PresetInventorySnapshot | undefined {
  const items: string[] = [];
  const titles: string[] = [];
  const status: string[] = [];
  let wealth: string | undefined;

  const invSecs = matchVexaSections(rawContent, "state:inv");
  if (invSecs.length > 0) {
    const sec = invSecs[invSecs.length - 1]!;
    const rawInv = matchVexaField(sec, "inv");
    if (rawInv && !/^\[.*\]$/.test(rawInv)) {
      for (const piece of rawInv.split(/[\n,|;]+/)) {
        const cleaned = cleanValue(piece);
        if (cleaned && cleaned.length <= 120 && !items.includes(cleaned) && items.length < 32) items.push(cleaned);
      }
    }
    const rawTitles = matchVexaField(sec, "titles");
    if (rawTitles && !/^\[.*\]$/.test(rawTitles)) {
      for (const piece of rawTitles.split(/[\n,|;]+/)) {
        const cleaned = cleanValue(piece);
        if (cleaned && cleaned.length <= 100 && !titles.includes(cleaned) && titles.length < 16) titles.push(cleaned);
      }
    }
    const rawStatus = matchVexaField(sec, "status");
    if (rawStatus && !/^\[.*\]$/.test(rawStatus)) {
      for (const piece of rawStatus.split(/[\n,|;]+/)) {
        const cleaned = cleanValue(piece);
        if (cleaned && cleaned.length <= 140 && !status.includes(cleaned) && status.length < 16) status.push(cleaned);
      }
    }
    const rawWealth = matchVexaField(sec, "wealth");
    if (rawWealth && !/^\[.*\]$/.test(rawWealth)) wealth = rawWealth.slice(0, 60);
  } else if (statusChars[0]?.inventoryItems?.length) {
    for (const item of statusChars[0].inventoryItems) {
      if (item && !items.includes(item) && items.length < 32) items.push(item.slice(0, 120));
    }
  }

  if (items.length === 0 && titles.length === 0 && status.length === 0 && !wealth) return undefined;
  return {
    items,
    titles,
    status,
    ...(wealth ? { wealth } : {}),
  };
}

function parseThreadBearSceneCard(rawContent: string): {
  onSceneCharacters: PresetStatusCharacter[];
  attireStates: Record<string, CharacterAttireState>;
  wardrobeDeltas: Array<{ character: string; activeOutfit: string }>;
  postures: Record<string, string>;
  anchorFurniture?: string;
} {
  const onSceneCharacters: PresetStatusCharacter[] = [];
  const attireStates: Record<string, CharacterAttireState> = {};
  const wardrobeDeltas: Array<{ character: string; activeOutfit: string }> = [];
  const postures: Record<string, string> = {};
  let anchorFurniture: string | undefined;

  if (!/<scenecard\b/i.test(rawContent)) {
    return { onSceneCharacters, attireStates, wardrobeDeltas, postures };
  }

  const pickTag = (block: string, tag: string): string | undefined => {
    const m = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}\\s*>`, "i"));
    return cleanValue(m?.[1]);
  };

  for (const cardMatch of rawContent.matchAll(/<scenecard\b[^>]*>([\s\S]*?)<\/scenecard\s*>/gi)) {
    const cardBody = cardMatch[1] ?? "";

    const scUser = /<sc-user\b[^>]*>([\s\S]*?)<\/sc-user\s*>/i.exec(cardBody)?.[1];
    if (scUser) {
      const attire = pickTag(scUser, "attire");
      const place = pickTag(scUser, "place");
      const doing = pickTag(scUser, "doing");
      if (attire) {
        attireStates["__user__"] = inferAttireStateFromNarrative(attire, attire) ?? {
          mode: "dressed",
          summary: attire.slice(0, 320),
        };
      }
      const userPosture = [doing, place].filter(Boolean).join(" — ").trim();
      if (userPosture) postures["__user__"] = userPosture.slice(0, 240);
      if (place && !anchorFurniture) {
        const anchorMatch = place.match(ANCHOR_FURNITURE_RE);
        if (anchorMatch?.[0]) anchorFurniture = anchorMatch[0].trim().slice(0, 160);
      }
    }

    const scCast = /<sc-cast\b[^>]*>([\s\S]*?)<\/sc-cast\s*>/i.exec(cardBody)?.[1];
    if (scCast) {
      for (const charMatch of scCast.matchAll(/<sc-char\b[^>]*>([\s\S]*?)<\/sc-char\s*>/gi)) {
        const charBody = charMatch[1] ?? "";
        const name = pickTag(charBody, "name");
        if (!name || name.length < 2 || name.length > 100) continue;
        const mood = pickTag(charBody, "mood");
        const attire = pickTag(charBody, "attire");
        const place = pickTag(charBody, "place");
        const doing = pickTag(charBody, "doing");
        const physical = [doing, place].filter(Boolean).join(" — ").trim() || undefined;

        onSceneCharacters.push({
          name,
          ...(physical ? { physical } : {}),
          ...(attire ? { clothes: attire } : {}),
          ...(mood ? { mental: mood } : {}),
          ...(place ? { location: place } : {}),
          inventoryItems: [],
        });

        if (attire) {
          attireStates[name] = inferAttireStateFromNarrative(attire, attire) ?? {
            mode: "dressed",
            summary: attire.slice(0, 320),
          };
          wardrobeDeltas.push({ character: name, activeOutfit: attire.slice(0, 320) });
        }
        if (physical) {
          postures[name] = physical.slice(0, 240);
        }
        if (place && !anchorFurniture) {
          const anchorMatch = place.match(ANCHOR_FURNITURE_RE);
          if (anchorMatch?.[0]) anchorFurniture = anchorMatch[0].trim().slice(0, 160);
        }
      }
    }
  }

  return {
    onSceneCharacters,
    attireStates,
    wardrobeDeltas,
    postures,
    ...(anchorFurniture ? { anchorFurniture } : {}),
  };
}

/**
 * Deterministically extracts structured continuity, attire, epistemic truths,
 * story threads, newcomer drafts, Atlas floorplans, subtext micro-expressions,
 * live relationship matrices, physical conditions, and Chekhov props with zero LLM calls.
 */
export function extractPresetTelemetry(rawContent: string, proseText?: string): PresetTelemetry | undefined {
  if (!rawContent) return undefined;
  const status = parseStatusBlocks(rawContent);
  const stagingHint = parseContinuityStaging(rawContent, status.postures);
  const npcBeliefs = parseTruthsBlocks(rawContent, status.onSceneCharacters.map((c) => c.name));
  const threadUpdates = parseThreadBlocks(rawContent);
  const newFaces = parseNewFacesBlocks(rawContent, proseText);
  const vexa = parseVexaState(rawContent, proseText);
  const threadBear = parseThreadBearSceneCard(rawContent);

  const onSceneCharacters = [...status.onSceneCharacters];
  for (const c of [...vexa.onSceneCharacters, ...threadBear.onSceneCharacters]) {
    if (!onSceneCharacters.some((x) => x.name.toLowerCase() === c.name.toLowerCase())) {
      onSceneCharacters.push(c);
    }
  }
  const offSceneCharacters = [...status.offSceneCharacters];
  for (const n of vexa.offSceneCharacters) {
    if (!offSceneCharacters.some((x) => x.toLowerCase() === n.toLowerCase())) {
      offSceneCharacters.push(n);
    }
  }
  const attireStates: Record<string, CharacterAttireState> = {
    ...threadBear.attireStates,
    ...vexa.attireStates,
    ...status.attireStates,
  };
  const wardrobeDeltas = [...status.wardrobeDeltas];
  for (const d of [...vexa.wardrobeDeltas, ...threadBear.wardrobeDeltas]) {
    if (!wardrobeDeltas.some((x) => x.character.toLowerCase() === d.character.toLowerCase())) {
      wardrobeDeltas.push(d);
    }
  }
  const mergedPostures = {
    ...threadBear.postures,
    ...vexa.postures,
    ...status.postures,
  };
  const threadBearAnchor = threadBear.anchorFurniture;
  const mergedStagingHint: SceneStagingState | undefined =
    (stagingHint || vexa.stagingHint || threadBearAnchor || Object.keys(mergedPostures).length > 0)
      ? {
          ...(threadBearAnchor ? { anchorFurniture: threadBearAnchor } : {}),
          ...(vexa.stagingHint ?? {}),
          ...(stagingHint ?? {}),
          ...(Object.keys(mergedPostures).length > 0 ? { postures: mergedPostures } : {}),
        }
      : undefined;
  const mergedBeliefs = [...npcBeliefs, ...vexa.npcBeliefs];
  const mergedThreads = [...threadUpdates, ...vexa.threadUpdates];
  const mergedNewFaces = [...newFaces];
  for (const f of vexa.newFaces) {
    if (!mergedNewFaces.some((x) => x.name.toLowerCase() === f.name.toLowerCase())) {
      mergedNewFaces.push(f);
    }
  }

  const atlasMap = parseVexaAtlas(rawContent);
  const subtext = parseSubtextAndVoice(rawContent, onSceneCharacters, proseText);
  const rels = parseRelationshipTelemetry(rawContent, onSceneCharacters.map((c) => c.name));
  const conds = parsePhysicalConditions(rawContent, status.onSceneCharacters, vexa.onSceneCharacters, proseText);
  const chekhovProps = parseChekhovProps(rawContent);
  const arcPacing = parseArcAndPacing(rawContent);
  const atmosphereHint = parseAtmosphereAndAcoustics(rawContent);
  const inventorySnapshot = parseInventorySnapshot(rawContent, status.onSceneCharacters);

  const hasMicroExpressions = Object.keys(subtext.microExpressions).length > 0;
  const hasVocalTones = Object.keys(subtext.vocalTones).length > 0;
  const hasRelationships = rels.relationshipUpdates.length > 0;
  const hasConditions = Object.keys(conds.transientConditions).length > 0 || conds.clearedConditionCharacters.length > 0;

  if (
    onSceneCharacters.length === 0
    && offSceneCharacters.length === 0
    && Object.keys(attireStates).length === 0
    && !mergedStagingHint
    && mergedBeliefs.length === 0
    && mergedThreads.length === 0
    && mergedNewFaces.length === 0
    && !atlasMap
    && !hasMicroExpressions
    && !hasVocalTones
    && !hasRelationships
    && !rels.relationshipSpacingHint
    && !hasConditions
    && chekhovProps.length === 0
    && !arcPacing
    && !atmosphereHint
    && !inventorySnapshot
  ) {
    return undefined;
  }

  return {
    onSceneCharacters,
    offSceneCharacters,
    attireStates,
    wardrobeDeltas,
    ...(mergedStagingHint ? { stagingHint: mergedStagingHint } : {}),
    npcBeliefs: mergedBeliefs,
    threadUpdates: mergedThreads,
    newFaces: mergedNewFaces,
    ...(atlasMap ? { atlasMap } : {}),
    ...(hasMicroExpressions ? { microExpressions: subtext.microExpressions } : {}),
    ...(hasVocalTones ? { vocalTones: subtext.vocalTones } : {}),
    ...(hasRelationships ? { relationshipUpdates: rels.relationshipUpdates } : {}),
    ...(rels.relationshipSpacingHint ? { relationshipSpacingHint: rels.relationshipSpacingHint } : {}),
    ...(Object.keys(conds.transientConditions).length > 0 ? { transientConditions: conds.transientConditions } : {}),
    ...(conds.clearedConditionCharacters.length > 0 ? { clearedConditionCharacters: conds.clearedConditionCharacters } : {}),
    ...(chekhovProps.length > 0 ? { chekhovProps } : {}),
    ...(arcPacing ? { arcPacing } : {}),
    ...(atmosphereHint ? { atmosphereHint } : {}),
    ...(inventorySnapshot ? { inventorySnapshot } : {}),
  };
}
