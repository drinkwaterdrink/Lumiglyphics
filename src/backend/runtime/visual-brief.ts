import { sharedStyleWarnings } from "../../shared/image-styles.js";
import { inferAttireStateFromNarrative, type CharacterAttireState } from "../../shared/content-fidelity.js";
import { applyAttireOverride } from "./attire.js";
import type { VisualNovelConfig } from "../../config.js";
import type { SceneState, VisualCue } from "../../shared/contracts.js";
import type { CharacterAppearanceMap } from "../../shared/identity.js";
import { characterAppearanceKey, isUsableIdentity, normalizeCharacterName } from "../../shared/identity.js";
import { compileActionProp } from "../../shared/action-prop.js";
import { resolveImageTemplate, type ImageTemplate } from "../../shared/image-templates.js";
import type { VisualBrief } from "../../shared/image-templates.js";
export type { VisualBrief } from "../../shared/image-templates.js";
import { POSE_EXPRESSION_CATALOGUE, poseById, sanitizePoseExpression } from "../../shared/character.js";
import { formatCharacterDNAForImagePrompt, optimizeAppearanceTextForImagePrompt, findCharacterDNA, type CharacterDNA, type CharacterDNALibrary } from "../../shared/character-dna.js";
import { isScenarioTitle } from "../../shared/card-role.js";
import { areNamesEquivalent, findMatchingCharacterId } from "../../shared/nicknames.js";
import { deriveShortAliases, findMatchingLocation, findMatchingItem, formatLocationDNAForImagePrompt, formatItemDNAForImagePrompt, matchesBoundaryCandidate, type StoryDNASet } from "../../shared/story-dna.js";
import { isEnclosedInterior } from "../../shared/scene-atmosphere.js";
import { visualExcerpt } from "../../shared/visual-excerpt.js";
import { recoverStagedCast } from "./ensemble-cast.js";

const text = (values: (string | null | undefined)[], max = 4000) => [...new Set(values.map(value => value?.trim()).filter(Boolean))].join("; ").slice(0, max);

const PROP_STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'by', 'with', 'from', 'near', 'under', 'over', 'into',
  'north', 'south', 'east', 'west', 'corner', 'side', 'wall', 'floor', 'room', 'area', 'three', 'two', 'one'
]);

/**
 * Strips literary non-visual negations (such as "no visible aura, only...") from positive visual descriptions
 * because diffusion models attend to the noun ("aura") and render the negated effect.
 */
export function sanitizeVisualNarrativeDescription(raw?: string | null): string {
  if (!raw || !raw.trim()) return "";
  return visualExcerpt(raw)
    .replace(/\b(?:with\s+)?no\s+(?:visible|magical|magic|supernatural|glowing)\s+(?:aura|glow|halo|mana|light)\s*,?\s*(?:only\s+)?/gi, "")
    .replace(/\bwithout\s+any\s+(?:visible\s+)?(?:aura|glow|halo|scars|blood|wounds|weapons)\s*,?\s*/gi, "")
    .replace(/\b(?:no\s+(?:visible|apparent|discernible)\s+(?:scars|wounds|blood|tears|trace|sign)|(?:absent|devoid)\s+of\s+[^,.]+)\s*,?\s*/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Enriches base lighting with filmic chromatic LUT color-grading cues inferred from narrative mood
 * when the existing lighting string does not already carry explicit color-temperature/LUT direction.
 */
export interface ColorScriptKeyframe {
  enclosure: "interior" | "exterior";
  lighting: string;
  keyLightDirection?: string;
  windDirection?: string;
}

export interface SceneAtmosphereVector {
  enclosure: "interior" | "exterior";
  keyLightDirection?: string;
  windDirection?: string;
}

export function deriveSceneAtmosphereVector(input: {
  enclosure: "interior" | "exterior";
  hasWindow: boolean;
  lighting?: string | null;
  weather?: string | null;
  contextText?: string | null;
}): SceneAtmosphereVector {
  const combined = `${input.lighting ?? ""} ${input.weather ?? ""} ${input.contextText ?? ""}`.toLowerCase();
  let keyLightDirection: string | undefined;
  if (input.hasWindow && /\bwindow|skylight\b/.test(combined)) {
    keyLightDirection = "side-lit from window";
  } else if (/\b(?:hearth|fireplace|firelight|forge)\b/.test(combined)) {
    keyLightDirection = "warm low-angle firelight";
  } else if (/\b(?:moonlight|moonlit|sunset|golden hour|dusk)\b/.test(combined) && (!input.enclosure || input.enclosure === "exterior" || input.hasWindow)) {
    keyLightDirection = "directional low-angle rim";
  } else if (/\b(?:chandelier|ceiling|overhead|spotlight|lantern)\b/.test(combined)) {
    keyLightDirection = "soft overhead key";
  }
  let windDirection: string | undefined;
  const allowWind = input.enclosure === "exterior" || /\b(?:open window|draft|breeze through|vent)\b/.test(combined);
  if (allowWind) {
    if (/\b(?:gale|storm|howling wind|strong wind|gust)\b/.test(combined)) windDirection = "directional gusting wind";
    else if (/\b(?:breeze|windblown|fluttering)\b/.test(combined)) windDirection = "gentle breeze";
  }
  return {
    enclosure: input.enclosure,
    ...(keyLightDirection ? { keyLightDirection } : {}),
    ...(windDirection ? { windDirection } : {}),
  };
}

/**
 * Deterministic Seat 1 ColorScript keyframe: resolves enclosure-safe key/fill/rim lighting
 * + optional Chromatic LUT grading without adding negated light words or outdoor spill indoors.
 */
export function deriveColorScriptKeyframe(input: {
  baseLighting?: string | null;
  location?: string | null;
  timeOfDay?: string | null;
  weather?: string | null;
  description?: string | null;
  narrativeContext?: string | null;
  chromaticLutEnabled?: boolean;
}): ColorScriptKeyframe {
  const loc = (input.location ?? "").trim();
  const desc = (input.description ?? "").trim();
  const ctxText = `${desc} ${input.narrativeContext ?? ""}`;
  const interior = loc ? isEnclosedInterior(loc, desc) : false;
  const enclosure: "interior" | "exterior" = interior ? "interior" : "exterior";
  const hasWindow = /\b(?:window|windows|skylight|glass\s+roof|balcony\s+door)\b/i.test(ctxText);

  let base = sanitizeVisualNarrativeDescription(input.baseLighting);
  if (!base) {
    const tod = (input.timeOfDay ?? "").toLowerCase();
    const weather = (input.weather ?? "").toLowerCase();
    if (interior && !hasWindow) {
      base = /\b(?:night|midnight|dark|late)\b/.test(tod)
        ? "warm ambient interior key light, soft shadow fill"
        : "diffused interior ambient key light, soft fill";
    } else if (/\b(?:night|midnight)\b/.test(tod)) {
      base = "cool moonlit rim light, deep indigo shadows";
    } else if (/\b(?:dusk|sunset|twilight)\b/.test(tod)) {
      base = "warm low-angle amber key light, cool lavender shadow fill";
    } else if (/\b(?:rain|storm|overcast|fog)\b/.test(weather)) {
      base = "soft overcast diffused daylight, gentle contrast";
    }
  }
  const atmosphere = deriveSceneAtmosphereVector({
    enclosure,
    hasWindow,
    lighting: base,
    weather: input.weather ?? null,
    contextText: ctxText,
  });
  if (input.chromaticLutEnabled === false) {
    return {
      enclosure,
      lighting: sanitizeVisualNarrativeDescription(base),
      ...(atmosphere.keyLightDirection ? { keyLightDirection: atmosphere.keyLightDirection } : {}),
      ...(atmosphere.windDirection ? { windDirection: atmosphere.windDirection } : {}),
    };
  }
  const enriched = enrichLightingWithChromaticLut(base, `${ctxText} ${input.timeOfDay ?? ""}`, { interior, hasWindow });
  return {
    enclosure,
    lighting: sanitizeVisualNarrativeDescription(enriched),
    ...(atmosphere.keyLightDirection ? { keyLightDirection: atmosphere.keyLightDirection } : {}),
    ...(atmosphere.windDirection ? { windDirection: atmosphere.windDirection } : {}),
  };
}

export function enrichLightingWithChromaticLut(
  baseLighting?: string | null,
  narrativeContext?: string | null,
  enclosureOpts?: { interior?: boolean; hasWindow?: boolean }
): string {
  const base = (baseLighting ?? "").trim();
  const ctx = (narrativeContext ?? "").toLowerCase();
  if (!ctx) return base;
  if (/\b(?:kelvin|lut|teal-and-amber|tungsten|halation|color\s*grade|chromatic)\b/i.test(base)) {
    return base;
  }
  const blockOutdoorFlare = Boolean(enclosureOpts?.interior && !enclosureOpts?.hasWindow);
  let lutCue = "";
  if (/\b(?:blood|ambush|alarm|siren|betray|blade|threat|panic|tense|danger|murder)\b/.test(ctx)) {
    lutCue = "teal-and-amber dramatic rim lighting, deep shadows";
  } else if (/\b(?:hearth|fireplace|tavern|candle|embrace|kiss|tender|warmth|cozy|intimate)\b/.test(ctx)) {
    lutCue = "warm tungsten halation, soft golden rim highlights";
  } else if (/\b(?:grief|funeral|tears|despair|frost|blizzard|lonely|bleak|sorrow|overcast)\b/.test(ctx)) {
    lutCue = blockOutdoorFlare
      ? "muted slate interior fill, soft shadowed contours"
      : "cool cyan-slate overcast color grade, muted midtones";
  } else if (/\b(?:arcane|ritual|portal|mana|neon|cyber|hologram|synth|bioluminesc)\b/.test(ctx)) {
    lutCue = "violet-and-cyan specular split lighting, luminous bounce";
  } else if (!blockOutdoorFlare && /\b(?:sunrise|sunset|golden hour|dusk|twilight)\b/.test(ctx)) {
    lutCue = "golden-hour directional rim flare, warm atmospheric haze";
  }
  if (!lutCue) return base;
  if (!base) return lutCue;
  if (base.toLowerCase().includes(lutCue.split(",")[0] ?? "")) return base;
  return text([base, lutCue], 1000);
}

function propKeywords(phrase: string): string[] {
  return phrase
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .map(w => w.trim())
    .filter(w => w.length >= 4 && !PROP_STOP_WORDS.has(w));
}

/**
 * Deduplicates persistent room elements against an already-detailed environment description and active scene action,
 * and omits unmentioned background room inventory when the scene description + active action are already rich.
 */
export function selectRelevantPersistentElements(
  envDescription: string | null | undefined,
  activeAction: string | null | undefined,
  persistentElements: readonly string[]
): string[] {
  if (!persistentElements || persistentElements.length === 0) return [];
  const desc = (envDescription ?? "").trim();
  const act = (activeAction ?? "").trim();

  // For short/minimal environment descriptions (< 80 chars), preserve all persistent elements
  if (desc.length < 80) {
    return [...persistentElements];
  }

  const descKeywords = new Set(propKeywords(desc));
  const actKeywords = new Set(propKeywords(act));
  const isDetailedActionBeat = act.length >= 80;

  const selected: string[] = [];
  for (const elem of persistentElements) {
    const trimmed = elem?.trim();
    if (!trimmed) continue;
    const keys = propKeywords(trimmed);
    if (keys.length === 0) continue;

    // 1. If the prop's primary nouns are already described in environment.description, skip duplicate prop entry
    const overlapWithDesc = keys.filter(k => descKeywords.has(k)).length;
    if (overlapWithDesc >= 1 && (overlapWithDesc / keys.length >= 0.34 || overlapWithDesc >= 2)) {
      continue;
    }

    // 2. When a detailed action paragraph is active, only include persistent room inventory if referenced in the action
    if (isDetailedActionBeat) {
      const mentionedInAction = keys.some(k => actKeywords.has(k));
      if (!mentionedInAction) {
        continue;
      }
    }

    keys.forEach(k => descKeywords.add(k));
    selected.push(trimmed);
  }

  return selected;
}

export function resolveTemplateIdentity(
  scene: SceneState,
  cue: VisualCue,
  appearances?: CharacterAppearanceMap,
  characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA>,
  storyDNASet?: StoryDNASet,
  includeTransientConditions = true
) {
  const rawName = normalizeCharacterName(cue.character || scene.character || scene.cast[0] || "");
  const deletedChars = (characterDNALibrary && 'deleted' in characterDNALibrary ? characterDNALibrary.deleted : undefined) as Record<string, CharacterDNA> | undefined;
  const isExcluded = isScenarioTitle(rawName) || Boolean(deletedChars && (findCharacterDNA(deletedChars, rawName) || findMatchingCharacterId(deletedChars, rawName)));
  const name = isExcluded ? "" : rawName;
  const sameCharacter = characterAppearanceKey(name) === characterAppearanceKey(scene.character || scene.cast[0] || "");

  let lockedDNA: CharacterDNA | undefined;
  if (characterDNALibrary) {
    const chars = ('characters' in characterDNALibrary ? characterDNALibrary.characters : characterDNALibrary) as Record<string, CharacterDNA>;
    const matchId = findMatchingCharacterId(chars, name);
    if (matchId && chars[matchId]) {
      lockedDNA = chars[matchId];
    } else {
      const key = name.trim().toLowerCase();
      lockedDNA = chars[key] ?? Object.values(chars).find((r: CharacterDNA) => r.name.trim().toLowerCase()===key||r.aliases.some((a: string) => a.trim().toLowerCase() === key));
    }
  }

  const dnaAppearance = lockedDNA ? formatCharacterDNAForImagePrompt(lockedDNA, { includeOutfit: false, includeTransientConditions }) : undefined;
  // Curated Folio DNA (locked, or saved/edited by the user) is authoritative. Only auto-discovered
  // DNA yields to a chat-saved appearance, otherwise a partial saved line silently replaced the full DNA.
  const curatedDna = Boolean(lockedDNA && (lockedDNA.locked || !lockedDNA.autoDiscovered));
  const saved = (curatedDna && dnaAppearance)
    || Object.entries(appearances ?? {}).find(([key]) => areNamesEquivalent(key, name))?.[1]?.trim()
    || dnaAppearance;
  const resolved = cue.resolvedIdentity?.trim() || (sameCharacter ? scene.identityPrompt?.trim() : "") || "";
  const rawIdentity = optimizeAppearanceTextForImagePrompt(cue.visualSources?.includes("manual subject correction") ? resolved : saved || resolved);
  const genderHint = cue.subjectCategory === "female" || scene.subjectCategory === "female"
    ? "female"
    : cue.subjectCategory === "male" || scene.subjectCategory === "male"
      ? "male"
      : "";
  const hasGenderWord = /\b(?:female|male|woman|man|girl|boy|nonbinary|non-binary)\b/i.test(rawIdentity);
  const identity = rawIdentity && genderHint && !hasGenderWord && /^(?:female|male)$/i.test(genderHint)
    ? `${rawIdentity}, ${genderHint.toLowerCase()}`
    : rawIdentity;
  return {
    name,
    sameCharacter,
    saved,
    resolved,
    identity,
    lockedDNA
  };
}

/**
 * Fit an appearance clause list into a character budget without losing the
 * features that identify a person. The old tail cut silently removed whatever came
 * last (eyes, marks, sometimes hair). Clauses are grouped under the feature they
 * describe, the opening identity group is always kept, and the lowest-value groups
 * are dropped first while the original order is preserved.
 */
export function boundAppearanceByPriority(value: string, limit: number): string {
  const text = value.trim();
  if (text.length <= limit) return text;
  const fragments = text.split(/\s*[,;]\s*/).map(part => part.trim()).filter(Boolean);
  const classes: Array<[RegExp, number]> = [
    [/\b(?:hair|bald|ponytail|braids?|curls|waves|bangs|bun)\b/i, 5],
    [/\b(?:eyes?|eyed|gaze)\b/i, 5],
    [/\b(?:skin|complexion|fur|scales|feathers|horns?|ears?|tail|wings?)\b/i, 4],
    [/\b(?:face|jaw|cheek|cheekbones|nose|lips?|mouth|brow|chin)\b/i, 3],
    [/\b(?:figure|build|frame|physique|stature|slender|athletic|curvy|muscular|tall|petite|short)\b/i, 3],
    [/\b(?:mark|scar|freckles?|mole|tattoo|pendant|glasses|piercing)\b/i, 2],
  ];
  const groups: Array<{ parts: string[]; score: number; lead: boolean }> = [];
  fragments.forEach((fragment, index) => {
    const hit = classes.find(([re]) => re.test(fragment));
    if (index === 0 || (!hit && groups.length)) {
      if (index === 0) groups.push({ parts: [fragment], score: 9, lead: true });
      else groups[groups.length - 1]!.parts.push(fragment);
      return;
    }
    groups.push({ parts: [fragment], score: hit ? hit[1] : 1, lead: false });
  });
  const join = (kept: typeof groups): string => kept.flatMap(group => group.parts).join(', ');
  let kept = [...groups];
  while (join(kept).length > limit) {
    let worst = -1;
    kept.forEach((group, index) => {
      if (group.lead) return;
      if (worst < 0 || group.score < kept[worst]!.score || (group.score === kept[worst]!.score && index > worst)) worst = index;
    });
    if (worst < 0) break;
    kept.splice(worst, 1);
  }
  const result = join(kept);
  if (result.length <= limit) return result;
  const clipped = result.slice(0, limit);
  const boundary = Math.max(clipped.lastIndexOf(','), clipped.lastIndexOf(';'));
  return (boundary > 0 ? clipped.slice(0, boundary) : clipped.replace(/\s+\S*$/, '')).trim();
}

export function buildVisualBrief(
  config: VisualNovelConfig,
  scene: SceneState,
  cue: VisualCue,
  appearances?: CharacterAppearanceMap,
  characterDNALibrary?: CharacterDNALibrary | Record<string, CharacterDNA>,
  storyDNASet?: StoryDNASet
): VisualBrief {
  const template = cue.imageTemplate ?? resolveImageTemplate(config).template;
  const noPeople = template.subjectMode === "none";
  const ensemble = template.subjectMode === "ensemble";
  const includeTransient = config.transientConditionsEnabled !== false;
  const { name, sameCharacter, saved, resolved, identity, lockedDNA } = resolveTemplateIdentity(scene, cue, appearances, characterDNALibrary, storyDNASet, includeTransient);
  const dnaAttire = lockedDNA ? ((lockedDNA.activeWardrobeKey && lockedDNA.wardrobeStates?.[lockedDNA.activeWardrobeKey]) || lockedDNA.activeOutfit || lockedDNA.signatureOutfit || null) : null;
  const matchedSceneAttireState: CharacterAttireState | undefined = (() => {
    if (!scene.attireStates) return undefined;
    const key = characterAppearanceKey(name);
    for (const [entryName, state] of Object.entries(scene.attireStates)) {
      if (characterAppearanceKey(entryName) === key || areNamesEquivalent(entryName, name)) return state;
    }
    return undefined;
  })();
  const inferredAttireState = inferAttireStateFromNarrative(
    `${cue.visualDescription ?? ""} ${compileActionProp(cue.action)}`,
    cue.resolvedAttire ?? cue.attire ?? (sameCharacter ? scene.attire : null)
  );
  const activeAttireState = matchedSceneAttireState && matchedSceneAttireState.mode !== "dressed"
    ? matchedSceneAttireState
    : inferredAttireState;
  const attire = (lockedDNA?.lockActiveWardrobe && dnaAttire)
    ? dnaAttire
    : (activeAttireState && activeAttireState.mode !== "dressed")
      ? (cue.resolvedAttire?.trim() || cue.attire?.trim() || activeAttireState.summary)
      : (cue.resolvedAttire !== undefined ? cue.resolvedAttire : cue.attire ?? (sameCharacter ? scene.attire : null) ?? dnaAttire);
  const manual = cue.visualSources?.includes("manual subject correction");
  const conflicts = !noPeople && !ensemble && saved && resolved && saved !== resolved
    ? [manual ? "Manual appearance replaces saved appearance for this picture." : lockedDNA?.locked ? "Locked Character DNA takes precedence over story text drift." : "Saved appearance differs from scene evidence; the saved appearance is used."]
    : [];
  if (!noPeople && !ensemble && lockedDNA?.lockActiveWardrobe && dnaAttire && cue.resolvedAttire && cue.resolvedAttire !== dnaAttire) {
    conflicts.push('Wardrobe lock overrides the outfit described in this passage.');
  }
  const appearance = attire != null ? applyAttireOverride(identity, attire) : identity;
  const subject = cue.subjectCategory ?? scene.subjectCategory;
  const subjectLabel = subject === "female" ? "One visible woman" : subject === "male" ? "One visible man" : "One visible character";
  let cleanedVisualDescription = sanitizeVisualNarrativeDescription(cue.visualDescription);
  const chars = characterDNALibrary
    ? (('characters' in characterDNALibrary ? characterDNALibrary.characters : characterDNALibrary) as Record<string, CharacterDNA>)
    : undefined;

  const deletedLibrary = (characterDNALibrary && 'deleted' in characterDNALibrary ? characterDNALibrary.deleted : undefined) as Record<string, CharacterDNA> | undefined;
  const isMemberExcluded = (n: string) => isScenarioTitle(n) || Boolean(deletedLibrary && (findCharacterDNA(deletedLibrary, n) || findMatchingCharacterId(deletedLibrary, n)));

  const OFF_SCREEN_MENTION_BEFORE_RE = /\b(?:from|about|of|for|remembering|recalling|mentioning|thinking of|dreaming of|missing|letter from|note from|message from|owned by|belonged to|talking about|speaking of|heard from|name of|portrait of|photo of|picture of)\s+$/i;
  // Ground secondary named cast members in solo descriptions so bare real-world/celebrity names
  // (e.g. "Aleister Crowley") never reach image models without their story visual DNA.
  if (!noPeople && !ensemble && cleanedVisualDescription && cue.ensembleSubjects?.length !== 0) {
    const appearanceEntries = Object.entries(appearances ?? {});
    const candidateMap = new Map<string, { displayName: string; aliases: string[]; rawAppearance: string }>();

    for (const dna of Object.values(chars ?? {})) {
      if (!dna?.name || isMemberExcluded(dna.name) || areNamesEquivalent(dna.name, name)) continue;
      const formatted = formatCharacterDNAForImagePrompt(dna, { includeOutfit: false, includeTransientConditions: includeTransient });
      const personaAliases = dna.isUserPersona ? ['{{user}}', 'User', 'Player'] : [];
      if (formatted) candidateMap.set(characterAppearanceKey(dna.name), { displayName: dna.name, aliases: [...(dna.aliases ?? []), ...personaAliases], rawAppearance: formatted });
    }
    for (const [appName, appText] of appearanceEntries) {
      if (!appName || !appText?.trim() || isMemberExcluded(appName) || areNamesEquivalent(appName, name)) continue;
      const k = characterAppearanceKey(appName);
      if (!candidateMap.has(k)) candidateMap.set(k, { displayName: appName, aliases: [], rawAppearance: appText.trim() });
    }
    for (const castName of scene.cast) {
      if (!castName || isMemberExcluded(castName) || areNamesEquivalent(castName, name)) continue;
      const k = characterAppearanceKey(castName);
      if (!candidateMap.has(k)) {
        const cont = Object.entries(scene.continuity?.characters ?? {}).find(([cn]) => areNamesEquivalent(cn, castName))?.[1];
        const contApp = cont?.appearance ? Object.entries(cont.appearance).filter(([key])=>key!=="visibleMark"&&key!=="hairCondition").map(([,value])=>value).filter(Boolean).join(", ") : "";
        if (contApp) candidateMap.set(k, { displayName: castName, aliases: [], rawAppearance: contApp });
      }
    }

    const firstTokenCounts = new Map<string, number>();
    const primaryFirst = name.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
    for (const entry of candidateMap.values()) {
      const parts = entry.displayName.trim().split(/\s+/);
      if (parts.length >= 2 && parts[0]!.length >= 3) {
        const first = parts[0]!.toLowerCase();
        firstTokenCounts.set(first, (firstTokenCounts.get(first) ?? 0) + 1);
      }
    }

    for (const { displayName, aliases, rawAppearance } of candidateMap.values()) {
      const firstPart = displayName.trim().split(/\s+/);
      const uniqueFirst = firstPart.length >= 2 && firstPart[0]!.length >= 3 && firstPart[0]!.toLowerCase() !== primaryFirst && firstTokenCounts.get(firstPart[0]!.toLowerCase()) === 1
        ? [firstPart[0]!]
        : [];
      const surfaceTerms = [...new Set([displayName, ...aliases, ...uniqueFirst].map(t => t.trim()).filter(Boolean))]
        .sort((a, b) => b.length - a.length);
      let matchedRe: RegExp | null = null;
      let match: RegExpExecArray | null = null;
      for (const term of surfaceTerms) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (!escaped) continue;
        const re = new RegExp(`\\b${escaped}\\b(?!\\s*\\()`, "i");
        const m = re.exec(cleanedVisualDescription);
        if (m) {
          matchedRe = re;
          match = m;
          break;
        }
      }
      if (!match || !matchedRe) continue;
      {
        const before = cleanedVisualDescription.slice(Math.max(0, match.index - 40), match.index);
        if (OFF_SCREEN_MENTION_BEFORE_RE.test(before)) {
          continue;
        }
      }
      const concise = boundAppearanceByPriority(optimizeAppearanceTextForImagePrompt(rawAppearance), 350);
      if (concise && isUsableIdentity(displayName, concise.split(/[,;\n]/))) {
        cleanedVisualDescription = cleanedVisualDescription.replace(matchedRe, (matched) => `${matched} (${concise})`);
      }
    }
  }

  const rawPose = noPeople || ensemble ? "" : poseById(POSE_EXPRESSION_CATALOGUE, cue.poseExpressionId).suffix;
  const hasStagingPosture = Boolean(
    scene.stagingState &&
    (scene.stagingState.anchorFurniture || (scene.stagingState.postures && Object.keys(scene.stagingState.postures).length > 0))
  );
  const basePose = sanitizePoseExpression(rawPose, {
    keepWeightBrackets: false,
    stripAnimeTropes: true,
    hasActiveSceneAction: cleanedVisualDescription.length > 40 || hasStagingPosture
  });
  const stagingSummaryText = `${scene.stagingState?.anchorFurniture ?? ""} ${Object.values(scene.stagingState?.postures ?? {}).join(" ")}`;
  const matchedMicroExpression = (() => {
    if (config.subtextDirectionEnabled === false || noPeople || ensemble || !scene.microExpressions) return "";
    const key = characterAppearanceKey(name);
    for (const [mName, expr] of Object.entries(scene.microExpressions)) {
      if (characterAppearanceKey(mName) === key || areNamesEquivalent(mName, name)) return expr.trim();
    }
    return "";
  })();
  const pose = (() => {
    let p = hasStagingPosture && /\b(?:seat|seated|sit|sitting|reclin|lying|kneel|couch|sofa|chair|bed|bench|booth|stool)\b/i.test(stagingSummaryText)
      ? basePose.replace(/\bstanding,?\s*/gi, "").trim()
      : basePose;
    // When a restrained poker-face/composed subtext micro-expression is active, strip contradictory broad grins/panicked stock expressions.
    if (matchedMicroExpression && /\b(?:poker-face|frostbound|impassive|composed|controlled|vigilant)\b/i.test(matchedMicroExpression)) {
      p = p.replace(/\b(?:smiling(?:\s+warmly|\s+brightly)?|grinning|laughing|panicked|crying|weeping),?\s*/gi, "").trim();
    }
    return p;
  })();
  const environment = scene.environment;
  const relevantPersistentElements = selectRelevantPersistentElements(
    environment.description,
    cleanedVisualDescription,
    environment.persistentElements
  );
  type Member = NonNullable<VisualBrief["ensembleCast"]>[number];
  type CueEnsembleMember = NonNullable<VisualCue["ensembleSubjects"]>[number];
  type ResolvedEnsembleMember = Member & {
    slotId: string;
    rosterId?: string;
    appearanceSource: NonNullable<VisualBrief["ensemblePreparation"]>[number]["appearanceSource"];
    attireSource: NonNullable<VisualBrief["ensemblePreparation"]>[number]["attireSource"];
    sourceScope: NonNullable<VisualBrief["ensemblePreparation"]>[number]["sourceScope"];
  };
  const plannedMembers: CueEnsembleMember[] = ensemble ? cue.ensembleSubjects ?? scene.cast.map(name => ({name,appearance:""})) : [];
  const candidates: CueEnsembleMember[] = [...plannedMembers];
  if (ensemble && cue.ensembleSubjects?.length !== 0 && !cue.visualSources?.includes("manual visible cast") && cue.shotHint?.spatialRelationships?.length) {
    const folio = Object.values(chars ?? {}).filter(member => !isMemberExcluded(member.name));
    const otherRoster = [...new Set([...scene.cast, ...Object.keys(appearances ?? {})])]
      .filter(name => !isMemberExcluded(name) && !(chars && findMatchingCharacterId(chars, name)))
      .map(name => ({ name }));
    const visibleNames = plannedMembers.map(member => member.name);
    const staged = recoverStagedCast(visibleNames, cue.shotHint.spatialRelationships, [...folio, ...otherRoster]);
    candidates.push(...staged.slice(visibleNames.length).map(name => ({name,appearance:""})));
  }
  // Safety net for ensemble/two-shot cues: promote any physically depicted Character DNA member
  // mentioned in visualDescription who was omitted from visibleCharacters so bare names never leak.
  if (ensemble && cue.ensembleSubjects?.length !== 0 && !cue.visualSources?.includes("manual visible cast") && cleanedVisualDescription && chars) {
    const existingKeys = new Set(candidates.map(c => characterAppearanceKey(c.name)));
    const firstTokenCounts = new Map<string, number>();
    for (const dna of Object.values(chars)) {
      if (!dna?.name || isMemberExcluded(dna.name)) continue;
      const parts = dna.name.trim().split(/\s+/);
      if (parts.length >= 2 && parts[0]!.length >= 3) {
        const first = parts[0]!.toLowerCase();
        firstTokenCounts.set(first, (firstTokenCounts.get(first) ?? 0) + 1);
      }
    }
    for (const dna of Object.values(chars)) {
      if (!dna?.name || isMemberExcluded(dna.name)) continue;
      const dnaKey = characterAppearanceKey(dna.name);
      if (existingKeys.has(dnaKey) || candidates.some(c => c.rosterId === dna.id || areNamesEquivalent(c.name, dna.name))) continue;
      const formatted = formatCharacterDNAForImagePrompt(dna, { includeOutfit: false, includeTransientConditions: includeTransient });
      if (!formatted || !isUsableIdentity(dna.name, formatted.split(/[,;\n]/))) continue;
      const parts = dna.name.trim().split(/\s+/);
      const uniqueFirst = parts.length >= 2 && parts[0]!.length >= 3 && firstTokenCounts.get(parts[0]!.toLowerCase()) === 1 ? [parts[0]!] : [];
      const personaAliases = dna.isUserPersona ? ['{{user}}', 'User', 'Player'] : [];
      const terms = [...new Set([dna.name, ...(dna.aliases ?? []), ...uniqueFirst, ...personaAliases].map(t => t.trim()).filter(Boolean))]
        .sort((a, b) => b.length - a.length);
      let matched = false;
      for (const term of terms) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (!escaped) continue;
        const m = new RegExp(`\\b${escaped}\\b`, "i").exec(cleanedVisualDescription);
        if (m) {
          const before = cleanedVisualDescription.slice(Math.max(0, m.index - 40), m.index);
          if (!OFF_SCREEN_MENTION_BEFORE_RE.test(before)) {
            matched = true;
            break;
          }
        }
      }
      if (matched) {
        existingKeys.add(dnaKey);
        candidates.push({
          name: dna.name,
          appearance: "",
          rosterId: dna.id,
          ...(dna.isUserPersona ? { persona: true } : {}),
        });
      }
    }
  }
  const seen = new Set<string>();
  const members: ResolvedEnsembleMember[] = candidates.filter(member => !isMemberExcluded(member.name)).flatMap((member, candidateIndex): ResolvedEnsembleMember[] => {
    let dnaAppearance: string | undefined;
    let memberDna: CharacterDNA | undefined;
    if (chars) {
      const explicitDna = member.rosterId && chars[member.rosterId] && !isMemberExcluded(chars[member.rosterId]!.name)
        ? chars[member.rosterId]
        : undefined;
      if (explicitDna) {
        memberDna = explicitDna;
        dnaAppearance = formatCharacterDNAForImagePrompt(memberDna, { includeOutfit: false, includeTransientConditions: includeTransient });
      } else {
        const matchId = findMatchingCharacterId(chars, member.name);
        if (matchId && chars[matchId]) {
          memberDna = chars[matchId];
          dnaAppearance = formatCharacterDNAForImagePrompt(memberDna, { includeOutfit: false, includeTransientConditions: includeTransient });
        }
      }
    }
    const canonicalName = member.appearanceSource === 'manual slot correction' ? member.name : (memberDna?.name ?? member.name);
    const key = characterAppearanceKey(canonicalName);
    const dedupeKey = member.slotId ? `slot:${member.slotId}` : memberDna?.id ? `roster:${memberDna.id}` : `name:${key}`;
    if (seen.has(dedupeKey) || (!member.slotId && seen.has(key))) return [];
    seen.add(dedupeKey);
    seen.add(key);
    const matchesMember = (name:string) => {
      if (characterAppearanceKey(name) === key) return true;
      return memberDna && chars ? findMatchingCharacterId(chars, name) === memberDna.id : areNamesEquivalent(name, canonicalName);
    };
    const entries = Object.entries(appearances ?? {});
    const saved = entries.find(([name]) => characterAppearanceKey(name) === key)?.[1] ?? entries.find(([name]) => matchesMember(name))?.[1];
    
    // Continuity fallback if Character DNA or saved appearance is not yet recorded
    const cont = Object.entries(scene.continuity?.characters ?? {}).find(([name]) => matchesMember(name))?.[1];
    const contAppearance = cont?.appearance ? Object.entries(cont.appearance).filter(([key])=>key!=="visibleMark"&&key!=="hairCondition").map(([,value])=>value).filter(Boolean).join(', ') : undefined;
    const contWardrobe = cont?.wardrobe ? Object.values(cont.wardrobe).filter(Boolean).join(', ') : undefined;

    const isCuratedDna = memberDna && (memberDna.locked || !memberDna.autoDiscovered);
    const currentIdentity = cue.character && matchesMember(cue.character) ? cue.resolvedIdentity : undefined;
    const sceneIdentity = scene.character && matchesMember(scene.character) ? scene.identityPrompt : undefined;
    const memberManual = member.appearanceSource === 'manual slot correction';
    const memberManualAttire = member.attireSource === 'manual slot correction';

    const memberDnaWardrobe = (memberDna?.activeWardrobeKey && memberDna.wardrobeStates?.[memberDna.activeWardrobeKey]) || memberDna?.activeOutfit || memberDna?.signatureOutfit;
    if (!memberManualAttire && memberDna?.lockActiveWardrobe && memberDnaWardrobe && member.attire && member.attire !== memberDnaWardrobe) {
      conflicts.push(member.name + ': wardrobe lock overrides the story outfit. Use slot repair to change this picture only.');
    }
    const memberAttire = memberManualAttire
      ? (member.attire?.trim() || undefined)
      : (memberDna?.lockActiveWardrobe && memberDnaWardrobe)
        ? memberDnaWardrobe
        : member.attire !== undefined
          ? member.attire
          : (memberDnaWardrobe || contWardrobe || undefined);
    const attireSource: ResolvedEnsembleMember["attireSource"] = memberManualAttire
      ? 'manual slot correction'
      : (memberDna?.lockActiveWardrobe && memberDnaWardrobe)
        ? 'locked DNA'
        : member.attire !== undefined
          ? 'picture cue'
          : memberDnaWardrobe
            ? 'active DNA outfit'
            : contWardrobe
              ? 'continuity'
              : 'not supplied';

    const candidateSources: Array<{ source: ResolvedEnsembleMember["appearanceSource"]; scope: ResolvedEnsembleMember["sourceScope"]; raw: string | undefined }> = memberManual
      ? [{ source: 'manual slot correction', scope: (member.sourceScope as ResolvedEnsembleMember["sourceScope"]) || 'this picture', raw: member.appearance }]
      : manual
        ? [{ source: 'manual slot correction', scope: 'this picture', raw: member.appearance }]
        : [
            ...(isCuratedDna
              ? [
                  { source: (memberDna?.locked ? 'locked DNA' : 'curated DNA') as ResolvedEnsembleMember["appearanceSource"], scope: 'character folio' as const, raw: dnaAppearance },
                  { source: 'saved appearance' as const, scope: 'this chat' as const, raw: saved },
                ]
              : [
                  { source: 'saved appearance' as const, scope: 'this chat' as const, raw: saved },
                  { source: 'curated DNA' as const, scope: 'character folio' as const, raw: dnaAppearance },
                ]),
            { source: 'picture cue' as const, scope: 'this picture' as const, raw: member.appearance },
            { source: 'scene context' as const, scope: 'story scene' as const, raw: currentIdentity },
            { source: 'continuity' as const, scope: 'story scene' as const, raw: contAppearance },
            { source: 'scene context' as const, scope: 'story scene' as const, raw: sceneIdentity ?? undefined },
          ];
    let resolvedAppearance = "";
    let appearanceSource: ResolvedEnsembleMember["appearanceSource"] = 'unavailable';
    let sourceScope: ResolvedEnsembleMember["sourceScope"] = memberManual ? ((member.sourceScope as ResolvedEnsembleMember["sourceScope"]) || 'this picture') : 'this picture';
    for (const candidate of candidateSources) {
      const cleaned = optimizeAppearanceTextForImagePrompt(memberAttire !== undefined ? applyAttireOverride(candidate.raw ?? "", "") : candidate.raw ?? "");
      if (isUsableIdentity(canonicalName, cleaned.split(/[,;\n]/))) {
        resolvedAppearance = cleaned;
        appearanceSource = candidate.source;
        sourceScope = candidate.scope;
        break;
      }
    }
    const memberMicroExpr = (() => {
      if (config.subtextDirectionEnabled === false || !scene.microExpressions) return "";
      for (const [mName, expr] of Object.entries(scene.microExpressions)) {
        if (matchesMember(mName)) return expr.trim();
      }
      return "";
    })();
    const appearanceWithSubtext = memberMicroExpr && resolvedAppearance && !resolvedAppearance.toLowerCase().includes(memberMicroExpr.toLowerCase())
      ? `${resolvedAppearance}, ${memberMicroExpr}`
      : resolvedAppearance;
    const slotId = member.slotId || (memberDna?.id ? `roster:${memberDna.id}` : `slot-${candidateIndex}`);
    const rosterId = member.rosterId ?? memberDna?.id;
    return [{
      name: member.name,
      appearance: appearanceWithSubtext,
      ...(memberAttire ? { attire: memberAttire } : {}),
      ...(member.persona !== undefined ? { persona: member.persona } : {}),
      slotId,
      ...(rosterId ? { rosterId } : {}),
      appearanceSource,
      attireSource,
      sourceScope,
    }];
  });
  if (members.length > 16) throw new Error("This shot has more than 16 visible cast members. Choose a smaller group before generating it.");
  // Reserve room for every name before sharing the remaining appearance budget.
  // A long first description must never erase the persona or the last cast member.
  const nameBudget = members.reduce((total, member) => total + member.name.length + 4, 0);
  if (ensemble && nameBudget > 4000) throw new Error("The ensemble names exceed the prompt preview limit. Shorten cast display names before preparing this picture.");
  const isHighCap = Boolean(config.imageModel && /ideogram|recraft|grok|flux|nano-banana|seedream|midjourney|gpt-image/i.test(config.imageModel)) || Boolean(config.imagePromptBudgetOverride);
  const baseBudget = isHighCap ? (config.imagePromptBudgetOverride ? config.imagePromptBudget : 10000) : 1800;
  const descriptionBudget = Math.max(0, Math.floor((Math.max(Math.min(baseBudget, 12000), nameBudget) - nameBudget) / Math.max(1, members.length)));
  const boundClause = (value:string, limit:number, byPriority = false): string => {
    if (value.length <= limit) return value;
    if (byPriority) return boundAppearanceByPriority(value, limit);
    const clipped = value.slice(0, limit);
    const boundary = Math.max(clipped.lastIndexOf(","), clipped.lastIndexOf(";"));
    return (boundary > 0 ? clipped.slice(0,boundary) : clipped.replace(/\s+\S*$/, "")).trim();
  };
  const outfitLead = "; wearing ";
  const boundedPairs = members.map((member, slotIndex) => {
    const identityAllowance = Math.min(descriptionBudget, Math.max(80, Math.ceil(descriptionBudget / 2)));
    const wardrobeAllowance = Math.max(0, descriptionBudget - Math.min(member.appearance.length, identityAllowance) - outfitLead.length);
    const boundedAttire = boundClause(member.attire ?? "", wardrobeAllowance);
    const boundedAppearance = boundClause(member.appearance, descriptionBudget - (boundedAttire ? outfitLead.length + boundedAttire.length : 0), true);
    const castMember: Member = {
      name: member.name,
      appearance: boundedAppearance,
      ...(boundedAttire ? { attire: boundedAttire } : {}),
      ...(member.persona ? { persona: member.persona } : {}),
    };
    const finalWording = `${castMember.name}: ${castMember.appearance || "appearance not established"}${castMember.attire ? outfitLead + castMember.attire : ""}`;
    const prep: NonNullable<VisualBrief["ensemblePreparation"]>[number] = {
      slotId: member.slotId.slice(0, 160),
      slotIndex,
      ...(member.rosterId ? { rosterId: member.rosterId.slice(0, 160) } : {}),
      name: castMember.name.slice(0, 256),
      ...(castMember.persona ? { persona: castMember.persona } : {}),
      appearanceSource: member.appearanceSource,
      attireSource: member.attireSource,
      sourceScope: member.sourceScope,
      appearance: boundedAppearance.slice(0, 1200),
      attire: boundedAttire ? boundedAttire.slice(0, 800) : null,
      finalWording: finalWording.slice(0, 1600),
      shortened: boundedAppearance.length < member.appearance.length || boundedAttire.length < (member.attire?.length ?? 0),
    };
    return { castMember, prep, finalWording };
  });
  const boundedCast: Member[] = boundedPairs.map(pair => pair.castMember);
  const ensemblePreparation = boundedPairs.map(pair => pair.prep);
  const group = boundedPairs.map(pair => pair.finalWording).join("\n");
  const rawLocDNA = storyDNASet?.locations ? findMatchingLocation(storyDNASet.locations, environment.location) : undefined;
  const locDNA = rawLocDNA && (!rawLocDNA.autoDiscovered || rawLocDNA.locked || (config.atlasMiniMapEnabled !== false && Boolean(rawLocDNA.architecture?.trim())))
    ? rawLocDNA
    : undefined;
  const locClause = locDNA ? formatLocationDNAForImagePrompt(locDNA, { includeLighting: !environment.lighting, includePersistentElements: true }) : undefined;
  const atlasGeometryClause = (() => {
    if (config.atlasMiniMapEnabled === false || locDNA?.architecture || !storyDNASet?.atlasMaps) return undefined;
    const locLow = (environment.location ?? "").trim().toLowerCase();
    if (!locLow) return undefined;
    const tail = locLow.split(/\s*(?:[-–—]|→|->)\s*/).pop()?.trim() ?? locLow;
    for (const map of Object.values(storyDNASet.atlasMaps)) {
      const room = map.rooms.find((r) => r.name.toLowerCase() === tail || r.name.toLowerCase() === locLow || (map.activeRoomId && r.id === map.activeRoomId && locLow.includes(r.name.toLowerCase())));
      if (room?.dim) {
        const doors = room.exits.slice(0, 3).map((e) => `${e.direction} doorway`).join(", ");
        return `consistent room proportions (${room.dim}${doors ? `, ${doors}` : ""})`;
      }
    }
    return undefined;
  })();
  const chekhovBackgroundClause = (() => {
    if (config.chekhovPropsEnabled === false || !scene.chekhovProps?.length) return undefined;
    const existingSceneLow = `${environment.description ?? ""} ${cleanedVisualDescription} ${relevantPersistentElements.join(" ")}`.toLowerCase();
    const unseen = scene.chekhovProps
      .map((p) => p.trim())
      .filter((p) => p && !existingSceneLow.includes(p.toLowerCase()))
      .slice(0, 2);
    return unseen.length > 0 ? `subtle background detail: ${unseen.join(", ")}` : undefined;
  })();
  const relationshipSpacingClause = config.liveRelationshipMatrixEnabled !== false && ensemble && members.length >= 2 && scene.relationshipSpacingHint
    ? scene.relationshipSpacingHint
    : "";

  const activeItemClauses: string[] = [];
  if (storyDNASet?.items) {
    const actionText = typeof cue.action === "string" ? cue.action : (cue.action?.object ?? "");
    const combinedContext = `${cleanedVisualDescription} ${actionText} ${cue.visualFocus ?? ""} ${environment.description ?? ""}`.toLowerCase();
    for (const item of Object.values(storyDNASet.items)) {
      const hasVisualDetail = Boolean(item.materials?.trim() || item.distinctiveFeatures?.length || item.colors?.length || (item.description?.trim() && item.description.trim().toLowerCase() !== item.name.trim().toLowerCase()));
      if (item.autoDiscovered && !item.locked && !hasVisualDetail) continue;
      const itemTerms = [item.name, ...deriveShortAliases(item.name, item.aliases)].map(t => t.toLowerCase()).filter(t => t.length >= 4);
      const matches = itemTerms.some(term => matchesBoundaryCandidate(combinedContext, term));
      if (matches) {
        activeItemClauses.push(formatItemDNAForImagePrompt(item));
      }
    }
  }

  return {
    ...(ensemble ? { ensembleCast: boundedCast, ensemblePreparation } : {}),
    ...(!noPeople?{subjectPreparation:{
      name:ensemble?'Named ensemble':name.slice(0,256),identity:ensemble?'':(attire!=null?applyAttireOverride(identity,''):identity).slice(0,4000),
      identitySource:ensemble?'ensemble snapshot' as const:!identity?'unavailable' as const:manual?'manual correction' as const:lockedDNA?.locked?'locked DNA' as const:saved?'saved appearance' as const:'resolved context' as const,
      attire:ensemble?null:attire?.slice(0,2000)??null,
      attireSource:ensemble?'not supplied' as const:lockedDNA?.lockActiveWardrobe&&dnaAttire?'locked DNA' as const:cue.resolvedAttire!==undefined||cue.attire!=null?'picture cue' as const:sameCharacter&&scene.attire!==undefined&&scene.attire!==null?'scene' as const:dnaAttire?'locked DNA' as const:'not supplied' as const,
      direction:pose.slice(0,1000),shortened:!ensemble&&(identity.length>4000||(attire?.length??0)>2000||pose.length>1000),
      subjectsInPositive:template.positive.includes('{{subjects}}'),subjectsInNegative:template.negative.includes('{{subjects}}'),
    }}:{}),
    scene: (() => {
      const indoorClosed = isEnclosedInterior(environment.location, environment.description)
        && !/\b(?:window|windowsill|skylight|glass|pane|balcony|open roof|collapsed roof|archway|doorway)\b/i.test(`${environment.description ?? ""} ${cleanedVisualDescription}`);
      return text([environment.location, locClause, atlasGeometryClause, environment.description, ...relevantPersistentElements, chekhovBackgroundClause, environment.timeOfDay, indoorClosed ? null : environment.weather]);
    })(),
    subjects: noPeople ? "" : ensemble ? group : text([subjectLabel, appearance, template.category === "portrait" ? pose : ""]),
    action: (() => {
      if (noPeople) {
        return template.category === "detail" || template.category === "custom"
          ? text([(cue.visualFocus ?? "").slice(0, 1200), ...activeItemClauses], 2400)
          : text([...activeItemClauses], 2400);
      }
      const stagingPosture = (() => {
        if (ensemble || !scene.stagingState) return "";
        const postures = scene.stagingState.postures ?? {};
        const key = characterAppearanceKey(name);
        let matched = "";
        for (const [pName, pText] of Object.entries(postures)) {
          if (characterAppearanceKey(pName) === key || areNamesEquivalent(pName, name)) {
            matched = pText.trim();
            break;
          }
        }
        const furniture = scene.stagingState.anchorFurniture?.trim() ?? "";
        const baseActionText = `${cleanedVisualDescription} ${pose}`.toLowerCase();
        const parts: string[] = [];
        if (matched && !baseActionText.includes(matched.toLowerCase())) parts.push(matched);
        if (furniture && !baseActionText.includes(furniture.toLowerCase()) && !matched.toLowerCase().includes(furniture.toLowerCase())) {
          parts.push(`at ${furniture}`);
        }
        return parts.join(", ");
      })();
      return text([cleanedVisualDescription, matchedMicroExpression, stagingPosture, ...activeItemClauses, compileActionProp(cue.action), template.category === "portrait" ? "" : pose]);
    })(),
    composition: `${cue.shotHint?.preferredShotSize ?? template.framing}; ${cue.shotHint?.preferredAngle ? `${cue.shotHint.preferredAngle} perspective` : template.cameraPolicy === "fixed" ? "eye-level view" : "dynamic narrative perspective"}; ${noPeople ? "no people" : ensemble ? (cue.shotHint?.spatialRelationships?.length ? `${members.length} visible characters staged naturally in the scene (${cue.shotHint.spatialRelationships.slice(0, 4).join("; ")})${cue.shotHint.sceneStagingNote ? `; ${cue.shotHint.sceneStagingNote}` : ""}${relationshipSpacingClause ? `; ${relationshipSpacingClause}` : ""}` : `${members.length} visible characters staged naturally across room depths in active posture, including every listed subject${relationshipSpacingClause ? `; ${relationshipSpacingClause}` : ""}; distinct faces and silhouettes`) : "one visible character"}; keep the lower quarter clear for dialogue`,
    lighting: deriveColorScriptKeyframe({
      baseLighting: text([environment.lighting, locDNA?.lighting], 1000),
      location: environment.location,
      timeOfDay: environment.timeOfDay,
      weather: environment.weather,
      description: environment.description,
      narrativeContext: cleanedVisualDescription,
      chromaticLutEnabled: config.chromaticLutEnabled !== false
    }).lighting,
    subjectMode: template.subjectMode,
    framing: template.framing,
    referencePolicy: noPeople || ensemble ? "none" : template.referencePolicy,
    sources: [...(cue.visualSources ?? []), "scene context", ...(locDNA ? ["location DNA"] : []), ...(activeItemClauses.length > 0 ? ["item DNA"] : []), ...(lockedDNA?.locked ? ["character DNA matrix"] : []), ...(ensemble ? ["named cast and persona appearance snapshot"] : !noPeople && saved && !manual ? ["saved appearance"] : [])].slice(0, 24),
    conflicts: [...conflicts, ...(ensemble && members.some((member,index) => member.appearance !== boundedCast[index]?.appearance || member.attire !== boundedCast[index]?.attire) ? ["Ensemble appearance descriptions or outfits are condensed to share the prompt budget."] : []), ...sharedStyleWarnings(template, config.promptPrefix, config.promptSuffix, config.negativePrompt)].slice(0, 16)
  };
}
