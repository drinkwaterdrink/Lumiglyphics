import { z } from 'zod';
import { areNamesEquivalent } from './nicknames.js';

export const CharacterHairDNASchema = z.object({
  color: z.string().trim().max(100).optional(),
  length: z.string().trim().max(100).optional(),
  style: z.string().trim().max(100).optional()
}).strict();
export type CharacterHairDNA = z.infer<typeof CharacterHairDNASchema>;

export const CharacterEyesDNASchema = z.object({
  color: z.string().trim().max(100).optional(),
  shape: z.string().trim().max(100).optional()
}).strict();
export type CharacterEyesDNA = z.infer<typeof CharacterEyesDNASchema>;

export const CharacterBuildDNASchema = z.object({
  height: z.string().trim().max(100).optional(),
  bodyType: z.string().trim().max(100).optional(),
  bust: z.string().trim().max(100).optional(),
  hipsGlutes: z.string().trim().max(100).optional(),
  skinTone: z.string().trim().max(100).optional(),
  gender: z.string().trim().max(100).optional(),
  species: z.string().trim().max(100).optional(),
  age: z.string().trim().max(100).optional()
}).strict();
export type CharacterBuildDNA = z.infer<typeof CharacterBuildDNASchema>;

export const CharacterRelationshipBeatSchema = z.object({
  text: z.string().max(500),
  messageId: z.string().max(120).optional(),
  timestamp: z.number().int().nonnegative().optional(),
}).strict();

export const CharacterRelationshipSchema = z.object({
  targetName: z.string().min(1).max(120),
  affinity: z.number().int().min(-100).max(100).default(0),
  trust: z.number().int().min(-100).max(100).default(0),
  dynamicLabel: z.string().max(160).default(""),
  status: z.string().max(300).default(""),
  sluiceState: z.enum(["sealed", "straining", "cracking", "open"]).optional(),
  axesSummary: z.string().max(240).optional(),
  unspoken: z.string().max(300).optional(),
  obstacle: z.string().max(300).optional(),
  recentBeats: z.array(CharacterRelationshipBeatSchema).max(12).default([]),
  lastUpdated: z.number().int().nonnegative().default(() => Date.now()),
}).strict();
export type CharacterRelationship = z.infer<typeof CharacterRelationshipSchema>;

export const CropAspectSchema = z.enum(['1:1', '3:4', '2:3', 'free']);
export type CropAspect = z.infer<typeof CropAspectSchema>;
export const NormalizedCropRectSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().min(0.01).max(1),
  height: z.number().min(0.01).max(1),
}).strict();
export type NormalizedCropRect = z.infer<typeof NormalizedCropRectSchema>;
export const ReferenceCropMetaSchema = z.object({
  sourceImageId: z.string().trim().max(256).optional(),
  sourceUrl: z.string().trim().max(2048).optional(),
  rect: NormalizedCropRectSchema,
  aspect: CropAspectSchema.optional(),
}).strict();
export type ReferenceCropMeta = z.infer<typeof ReferenceCropMetaSchema>;

export const CharacterDNASchema = z.object({
  id: z.string().trim().min(1).max(256),
  name: z.string().trim().min(1).max(160),
  aliases: z.array(z.string().trim().max(160)).max(16).default([]),
  hair: CharacterHairDNASchema.default({}),
  eyes: CharacterEyesDNASchema.default({}),
  build: CharacterBuildDNASchema.default({}),
  faceFeatures: z.string().trim().max(200).optional(),
  demeanor: z.string().trim().max(200).optional(),
  signatureOutfit: z.string().trim().max(1000).default(''),
  activeOutfit: z.string().trim().max(1000).optional(),
  wardrobeStates: z.record(z.string().trim().max(60), z.string().trim().max(1000)).optional(),
  activeWardrobeKey: z.string().trim().max(60).optional(),
  transientConditions: z.array(z.string().trim().max(160)).max(12).optional(),
  mindLedger: z.object({
    knownFacts: z.array(z.string().trim().max(300)).max(24).optional(),
    falseBeliefs: z.array(z.string().trim().max(300)).max(24).optional(),
    secrets: z.array(z.string().trim().max(300)).max(24).optional(),
    updatedAt: z.number().int().nonnegative().optional(),
  }).strict().optional(),
  distinguishingFeatures: z.array(z.string().trim().max(200)).max(24).default([]),
  colorPalette: z.array(z.string().trim().max(60)).max(12).default([]),
  compiledPrompt: z.string().trim().max(1500).optional(),
  lockCompiledPrompt: z.boolean().optional(),
  locked: z.boolean().default(false),
  isUserPersona: z.boolean().optional(),
  sourceSummary: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(1000).optional(),
  avatarUrl: z.string().trim().max(5000000).optional(),
  referenceImageUrl: z.string().trim().max(5000000).optional(),
  secondaryReferenceImageUrl: z.string().trim().max(5000000).optional(),
  referenceImageId: z.string().trim().max(256).optional(),
  secondaryReferenceImageId: z.string().trim().max(256).optional(),
  referenceCropMeta: ReferenceCropMetaSchema.optional(),
  secondaryReferenceCropMeta: ReferenceCropMetaSchema.optional(),
  lockActiveWardrobe: z.boolean().optional(),
  wardrobeThumbnails: z.record(z.string().trim().max(60), z.string().trim().max(2048)).optional(),
  relationships: z.array(CharacterRelationshipSchema).max(40).default([]),
  autoDiscovered: z.boolean().optional(),
  seenInSwipes: z.array(z.string().max(160)).max(60).optional(),
  lastUpdated: z.number().int().nonnegative().default(() => Date.now()),
  fieldSources:z.record(z.string(),z.object({classification:z.enum(['evidence','inferred','generated','manual']),sources:z.array(z.string().max(1000)).max(8)}).strict()).optional()
}).strict();
export type CharacterDNA = z.infer<typeof CharacterDNASchema>;

export const CharacterDNALibrarySchema = z.object({
  version: z.union([z.literal(1),z.literal(2)]),
  revision: z.number().int().nonnegative().optional(),
  deleted: z.record(z.string(),CharacterDNASchema).optional(),
  warnings:z.array(z.string().max(500)).max(8).optional(),
  characters: z.record(z.string(), CharacterDNASchema).default({})
}).strict();
export type CharacterDNALibrary = z.infer<typeof CharacterDNALibrarySchema>;

/** Identity matching is exact after Unicode/case/whitespace normalization, with unambiguous nickname fallback. */
export const dnaNameKey=(value:string)=>value.normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g,' ');
export function findCharacterDNA(records:Record<string,CharacterDNA>,identity:string):CharacterDNA|undefined{
  const key=dnaNameKey(identity);
  const all=Object.values(records);
  const direct=all.find(c=>dnaNameKey(c.id)===key)||all.find(c=>dnaNameKey(c.name)===key);
  if(direct)return direct;
  const aliases=all.filter(c=>c.aliases.some(a=>dnaNameKey(a)===key));
  if(aliases.length===1)return aliases[0];
  const nickMatches=all.filter(c=>areNamesEquivalent(c.name,identity)||c.aliases.some(a=>areNamesEquivalent(a,identity)));
  return nickMatches.length===1?nickMatches[0]:undefined;
}

export function findUserPersonaDNA(records:Record<string,CharacterDNA>):CharacterDNA|undefined{
  return Object.values(records).find(c=>c.isUserPersona===true);
}

export function createEmptyCharacterDNA(name: string, id?: string): CharacterDNA {
  const normalizedId = (id || name).trim().toLowerCase().replace(/\s+/g, '-');
  return CharacterDNASchema.parse({
    id: normalizedId || 'unnamed-character',
    name: name.trim() || 'Unnamed Character',
    aliases: [],
    hair: {},
    eyes: {},
    build: {},
    signatureOutfit: '',
    distinguishingFeatures: [],
    colorPalette: [],
    locked: false,
    lastUpdated: Date.now()
  });
}

const SKIN_WORD_RE = /\b(skin|complexion)\b/i;
const DANGLING_PREPOSITION_RE = /^(?:for|on|to|in|of|at|by|from)\b/i;
const NON_VISUAL_DEMEANOR_RE = /\b(?:wit|humou?r|sarcas\w*|pragmati\w*|precision|intellect\w*|cynic\w*|deadpan|monotone|voice|speech|accent|vocab\w*|philosoph\w*|ideolog\w*|morality|ambition|loyalty|temperament|mindset|logic\w*|calculat\w*)\b/i;
const VISUAL_POSTURE_CUE_RE = /\b(?:eyes|gaze|stare|posture|stance|shoulders|smile|smirk|frown|brow|expression|coiled|tense|slouched|upright|watchful|guarded|poised|relaxed|rigid|alert|scowl|glare)\b/i;
const STOP_WORDS = new Set([
  'with', 'under', 'over', 'her', 'his', 'their', 'the', 'a', 'an', 'and', 'of', 'in', 'on', 'for', 'to', 'frame', 'body', 'build', 'very', 'slightly'
]);

export const GENERIC_ATTIRE_RE = /^(?:wearing\s+)?(?:everyday|casual|normal|ordinary|standard|typical|street)?\s*(?:casual\s*)?(?:attire|clothes|clothing|outfit|wear|dress|garb)\.?$/i;

export function isGenericAttire(attire?: string | null): boolean {
  if (!attire) return false;
  const trimmed = attire.trim();
  if (!trimmed) return false;
  return GENERIC_ATTIRE_RE.test(trimmed);
}

function formatAgeClause(rawAge?: string, options?: { optimizeForImagePrompt?: boolean; tagMode?: boolean }): string {
  const age = rawAge?.trim() ?? '';
  if (!age) return '';
  if (options?.optimizeForImagePrompt) {
    return translateNumericAgeToVisualDescriptor(age, options.tagMode);
  }
  if (/^\d{1,3}$/.test(age)) return `${age}-year-old`;
  return age;
}

/**
 * Translates numeric ages (e.g., "18", "24", "38-year-old", "65 years old")
 * into camera-visible life-stage & facial maturity cues so diffusion/flow models
 * don't misinterpret bare numerals. Preserves already visual descriptors like "late 20s".
 */
export function translateNumericAgeToVisualDescriptor(rawAge?: string, tagMode = false): string {
  const raw = rawAge?.trim() ?? '';
  if (!raw) return '';

  // Match standalone numbers or "18", "18-year-old", "18 years old", "age 18", "18yo"
  const match = raw.match(/^(?:age\s+)?(\d{1,3})(?:\s*(?:-\s*year\s*-\s*old|years?\s+old|yo|y\/o|yrs?))?$/i);
  if (!match?.[1]) {
    // Replace embedded numeric age tokens inside longer phrases like "18-year-old college student"
    return raw.replace(/\b(\d{1,3})\s*(?:-\s*year\s*-\s*old|years?\s+old|y\/o)\b/gi, (_, d: string) =>
      ageNumberToDescriptor(Number(d), tagMode)
    ).trim();
  }
  return ageNumberToDescriptor(Number(match[1]), tagMode);
}

function ageNumberToDescriptor(n: number, tagMode: boolean): string {
  if (!Number.isFinite(n) || n < 0) return '';
  if (n <= 4) return tagMode ? 'toddler' : 'young toddler';
  if (n <= 9) return tagMode ? 'child' : 'young child';
  if (n <= 12) return tagMode ? 'preteen' : 'preteen child';
  if (n <= 15) return tagMode ? 'young teen' : 'young teenager with youthful facial proportions';
  if (n <= 17) return tagMode ? 'late teen' : 'late-teenager with youthful features';
  if (n <= 19) return tagMode ? 'young adult, youthful features' : 'young adult in late teens with fresh youthful features';
  if (n <= 23) return tagMode ? 'young adult, early 20s' : 'young adult in early twenties';
  if (n <= 26) return tagMode ? 'young adult, mid 20s' : 'young adult in mid-twenties';
  if (n <= 29) return tagMode ? 'young adult, late 20s' : 'young adult in late twenties';
  if (n <= 33) return tagMode ? 'early 30s adult' : 'adult in early thirties';
  if (n <= 36) return tagMode ? 'mid 30s adult' : 'adult in mid-thirties';
  if (n <= 39) return tagMode ? 'late 30s adult' : 'adult in late thirties';
  if (n <= 44) return tagMode ? 'early 40s mature adult' : 'mature adult in early forties';
  if (n <= 49) return tagMode ? 'late 40s mature adult' : 'mature adult in late forties';
  if (n <= 59) return tagMode ? 'middle-aged' : 'middle-aged adult with seasoned character lines';
  if (n <= 74) return tagMode ? 'older adult' : 'older adult with silver-streaked maturity and weathered features';
  if (n < 120) return tagMode ? 'elderly' : 'elderly figure with deep character lines and silver-white hair';
  return tagMode ? 'ageless figure' : 'ageless timeless adult appearance';
}

/**
 * Translates numeric heights ("5'11\"", "5 ft 11 in", "180 cm", "1.82 m") into
 * proportional stature descriptors that image generators actually understand spatially.
 */
export function translateNumericHeightToVisualDescriptor(rawHeight?: string, tagMode = false): string {
  const raw = rawHeight?.trim() ?? '';
  if (!raw) return '';

  const cm = parseHeightToCm(raw);
  if (cm === null) return raw;

  const band = cmToStatureDescriptor(cm, tagMode);
  // Preserve any trailing non-numeric physique descriptors (e.g. "5'11\" broad-shouldered" -> "tall stature broad-shouldered")
  const stripped = raw
    .replace(/\b\d\s*(?:'|’|ft|feet)\s*\d{1,2}\s*(?:"|”|in|inches)?\b/gi, '')
    .replace(/\b\d\s*(?:'|’|ft|feet)\b/gi, '')
    .replace(/\b\d{2,3}\s*cm\b/gi, '')
    .replace(/\b[12]\.\d{1,2}\s*m\b/gi, '')
    .replace(/[(),]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped || /^(?:height|tall|short|average)$/i.test(stripped)) return band;
  return `${band} ${stripped}`.trim();
}

function parseHeightToCm(raw: string): number | null {
  const ftIn = raw.match(/\b(\d)\s*(?:'|’|ft|feet)\s*(\d{1,2})\s*(?:"|”|in|inches)?\b/i);
  if (ftIn?.[1] && ftIn[2]) {
    const feet = Number(ftIn[1]);
    const inches = Number(ftIn[2]);
    if (feet >= 3 && feet <= 8 && inches >= 0 && inches < 12) {
      return Math.round((feet * 12 + inches) * 2.54);
    }
  }
  const ftOnly = raw.match(/\b(\d)\s*(?:'|’|ft|feet)\b/i);
  if (ftOnly?.[1]) {
    const feet = Number(ftOnly[1]);
    if (feet >= 3 && feet <= 8) return Math.round(feet * 30.48);
  }
  const cmMatch = raw.match(/\b(1\d\d|2\d\d|[89]\d)\s*cm\b/i);
  if (cmMatch?.[1]) {
    return Number(cmMatch[1]);
  }
  const mMatch = raw.match(/\b([12]\.\d{1,2})\s*m\b/i);
  if (mMatch?.[1]) {
    return Math.round(Number(mMatch[1]) * 100);
  }
  return null;
}

function cmToStatureDescriptor(cm: number, tagMode: boolean): string {
  if (cm < 152) return tagMode ? 'very short, petite' : 'very short petite stature';
  if (cm <= 160) return tagMode ? 'petite' : 'petite short stature';
  if (cm <= 167) return tagMode ? 'short stature' : 'compact below-average height';
  if (cm <= 174) return tagMode ? 'average height' : 'average proportional height';
  if (cm <= 180) return tagMode ? 'tall' : 'tall well-proportioned stature';
  if (cm <= 189) return tagMode ? 'very tall' : 'noticeably tall long-limbed stature';
  return tagMode ? 'towering stature' : 'towering imposing stature';
}

/**
 * Optimizes free-form character appearance strings (e.g. saved Cast / SimTracker descriptions)
 * for diffusion & flow models by converting literal age numbers and ruler heights/weights
 * into natural visual descriptors.
 */
export function optimizeAppearanceTextForImagePrompt(rawText: string, tagMode = false): string {
  const text = rawText.trim();
  if (!text) return '';
  return text
    .replace(/\b(\d{1,3})\s*(?:-\s*year\s*-\s*old|years?\s+old|y\/o)\b/gi, (_, d: string) =>
      ageNumberToDescriptor(Number(d), tagMode)
    )
    .replace(/\b(\d)\s*(?:'|’|ft|feet)\s*(\d{1,2})\s*(?:"|”|in|inches)?\b/gi, (m) => {
      const cm = parseHeightToCm(m);
      return cm !== null ? cmToStatureDescriptor(cm, tagMode) : m;
    })
    .replace(/\b(1\d\d|2\d\d|[89]\d)\s*cm\b/gi, (m) => {
      const cm = parseHeightToCm(m);
      return cm !== null ? cmToStatureDescriptor(cm, tagMode) : m;
    })
    .replace(/\b([12]\.\d{1,2})\s*m\b/gi, (m) => {
      const cm = parseHeightToCm(m);
      return cm !== null ? cmToStatureDescriptor(cm, tagMode) : m;
    })
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function formatGenderSpecies(gender?: string, species?: string): string {
  const g = gender?.trim() ?? '';
  const rawS = species?.trim() ?? '';
  const s = /^human(?:\s+species)?$/i.test(rawS) ? '' : rawS;
  return [g, s].filter(Boolean).join(' ');
}

function formatBustClause(rawBust?: string, asWithClause = false): string {
  const bust = rawBust?.trim() ?? '';
  if (!bust) return '';
  if (DANGLING_PREPOSITION_RE.test(bust)) return '';
  const clean = bust.replace(/^with\s+/i, '').trim();
  if (!clean) return '';
  return asWithClause ? `with ${clean}` : clean;
}

function formatSkinClause(rawSkin?: string, asWithClause = false): string {
  const skin = rawSkin?.trim() ?? '';
  if (!skin) return '';
  const clean = skin.replace(/^with\s+/i, '').trim();
  if (!clean) return '';
  const suffixed = SKIN_WORD_RE.test(clean) ? clean : `${clean} skin`;
  return asWithClause ? `with ${suffixed}` : suffixed;
}

function isRichPhrase(value?: string): boolean {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return false;
  return trimmed.includes(',') || trimmed.includes(';') || trimmed.split(/\s+/).length > 2;
}

function formatHairClause(hair: CharacterHairDNA): string {
  const lengthRaw = hair.length?.trim() ?? '';
  const styleRaw = hair.style?.trim() ?? '';
  const colorRaw = hair.color?.trim() ?? '';
  if (!lengthRaw && !styleRaw && !colorRaw) return '';

  const lengthCore = lengthRaw.replace(/\s+length$/i, '').trim();
  const styleLower = styleRaw.toLowerCase();
  const effectiveLength = lengthCore && (!styleLower || !styleLower.includes(lengthCore.toLowerCase()))
    ? lengthRaw
    : '';

  const hasHairWord = /\bhair\b/i.test(styleRaw) || /\bhair\b/i.test(colorRaw) || /\bhair\b/i.test(effectiveLength);
  if (isRichPhrase(effectiveLength) || isRichPhrase(styleRaw)) {
    const baseNoun = colorRaw
      ? (/\bhair\b/i.test(colorRaw) ? colorRaw : `${colorRaw} hair`)
      : 'hair';
    return [baseNoun, effectiveLength, styleRaw].filter(Boolean).join(', ').replace(/\s+/g, ' ').trim();
  }
  const baseParts = [effectiveLength, styleRaw, colorRaw ? (hasHairWord ? colorRaw : `${colorRaw} hair`) : (hasHairWord ? '' : 'hair')].filter(Boolean);
  return baseParts.join(' ').replace(/\s+/g, ' ').trim();
}

function formatEyesClause(eyes: CharacterEyesDNA): string {
  const colorRaw = eyes.color?.trim() ?? '';
  const shapeRaw = eyes.shape?.trim() ?? '';
  if (!colorRaw && !shapeRaw) return '';
  if (isRichPhrase(shapeRaw)) {
    const baseNoun = colorRaw
      ? (/\beyes?\b/i.test(colorRaw) ? colorRaw : `${colorRaw} eyes`)
      : 'eyes';
    return [baseNoun, shapeRaw].filter(Boolean).join(', ').replace(/\s+/g, ' ').trim();
  }
  return [shapeRaw, colorRaw ? (/\beyes?\b/i.test(colorRaw) ? colorRaw : `${colorRaw} eyes`) : 'eyes']
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function filterVisualDemeanor(rawDemeanor?: string): string {
  const demeanor = rawDemeanor?.trim() ?? '';
  if (!demeanor) return '';
  const subClauses = demeanor
    .split(/[;,]/)
    .map(s => s.trim())
    .filter(Boolean)
    .filter(clause => {
      if (!NON_VISUAL_DEMEANOR_RE.test(clause)) return true;
      return VISUAL_POSTURE_CUE_RE.test(clause);
    });
  return subClauses.join(', ');
}

function contentTokens(phrase: string): string[] {
  return phrase
    .toLowerCase()
    .replace(/[^a-z0-9-\s]/g, ' ')
    .split(/\s+/)
    .map(w => w.trim())
    .filter(w => w.length > 1 && !STOP_WORDS.has(w));
}

function deduplicateDescriptiveClauses(rawClauses: string[], isFirstIdentityClause = false, protectedClauses: ReadonlySet<string> = new Set()): string[] {
  const result: string[] = [];
  const seenPhrases = new Set<string>();
  // Tokens pooled across kept clauses so one fact stated in several fields appears once.
  // Clauses the dedicated hair/eye fields produced are protected: their colour words can
  // coincide with skin, face or mark wording, and must never be erased by that overlap.
  const keptTokenSets: Array<Set<string>> = [];
  const pooled = new Set<string>();

  rawClauses.forEach((raw, idx) => {
    // Keep the opening identity clause intact while recording all its tokens
    if (idx === 0 && isFirstIdentityClause) {
      const trimmed = raw.trim();
      if (trimmed) {
        seenPhrases.add(trimmed.toLowerCase().replace(/\s+/g, ' '));
        contentTokens(trimmed).forEach(t => pooled.add(t));
        keptTokenSets.push(new Set(contentTokens(trimmed)));
        result.push(trimmed);
      }
      return;
    }

    const subParts = raw.split(/\s*;\s*|\s*,\s*/).map(s => s.trim()).filter(Boolean);
    for (const part of subParts) {
      const norm = part.toLowerCase().replace(/\s+/g, ' ');
      if (seenPhrases.has(norm)) continue;

      const tokens = contentTokens(part);
      if (tokens.length === 0) continue;

      if (!/^wearing\b/i.test(part) && !protectedClauses.has(raw) && pooled.size > 0) {
        const overlap = tokens.filter(t => pooled.has(t)).length;
        if (overlap === tokens.length || (tokens.length >= 3 && overlap / tokens.length >= 0.75)) continue;
      }

      seenPhrases.add(norm);
      keptTokenSets.push(new Set(tokens));
      tokens.forEach(t => pooled.add(t));
      result.push(part);
    }
  });

  return result;
}

/**
 * Formats a CharacterDNA record into comma-separated tags suitable for image prompt generation.
 */
export function formatCharacterDNAForImagePrompt(
  dna: CharacterDNA,
  options?: { includeOutfit?: boolean | undefined; includeTransientConditions?: boolean | undefined }
): string {
  return formatCharacterDNAToPromptClause(dna, { ...options, optimizeForImagePrompt: true });
}

export function formatCharacterDNATagsForImagePrompt(
  dna: CharacterDNA,
  options?: { includeOutfit?: boolean | undefined; includeTransientConditions?: boolean | undefined }
): string[] {
  return formatCharacterDNAToTags(dna, { ...options, optimizeForImagePrompt: true });
}

export function formatCharacterDNAToTags(
  dna: CharacterDNA,
  options?: { includeOutfit?: boolean | undefined; includeTransientConditions?: boolean | undefined; optimizeForImagePrompt?: boolean | undefined }
): string[] {
  const optimize = options?.optimizeForImagePrompt === true;
  const tags: string[] = [];
  const isMale = dna.build.gender?.toLowerCase() === 'man' || dna.build.gender?.toLowerCase() === 'male';

  const age = formatAgeClause(dna.build.age, { optimizeForImagePrompt: optimize, tagMode: true });
  if (age) tags.push(age);
  const genderSpecies = formatGenderSpecies(dna.build.gender, dna.build.species);
  if (genderSpecies) tags.push(genderSpecies);

  const skin = formatSkinClause(dna.build.skinTone, false);
  if (skin) tags.push(skin);

  const rawHeight = dna.build.height?.trim();
  const height = optimize && rawHeight ? translateNumericHeightToVisualDescriptor(rawHeight, true) : rawHeight;
  if (height || dna.build.bodyType) {
    tags.push([height, dna.build.bodyType].filter(Boolean).join(' '));
  }

  if (dna.build.bust && (!isMale || /chest|shoulder|pec/i.test(dna.build.bust))) {
    const bust = formatBustClause(dna.build.bust, false);
    if (bust) tags.push(bust);
  }
  if (dna.build.hipsGlutes && !isMale) {
    tags.push(dna.build.hipsGlutes);
  }

  if (dna.faceFeatures) tags.push(dna.faceFeatures);

  const hairText = formatHairClause(dna.hair);
  if (hairText) tags.push(hairText);

  const eyeParts = [dna.eyes.shape, dna.eyes.color ? `${dna.eyes.color} eyes` : 'eyes'].filter(Boolean);
  if (dna.eyes.color || dna.eyes.shape) {
    tags.push(eyeParts.join(' '));
  }

  if (dna.distinguishingFeatures && dna.distinguishingFeatures.length > 0) {
    tags.push(...dna.distinguishingFeatures);
  }

  const dedupedTags = Array.from(new Set(tags.filter(Boolean)));

  const currentOutfit = options?.includeOutfit !== false ? (dna.activeOutfit || dna.signatureOutfit) : undefined;
  if (currentOutfit && !isGenericAttire(currentOutfit)) {
    dedupedTags.push(currentOutfit.startsWith('wearing ') ? currentOutfit : `wearing ${currentOutfit}`);
  }

  const visualDemeanor = filterVisualDemeanor(dna.demeanor);
  if (visualDemeanor) dedupedTags.push(visualDemeanor);

  if (options?.includeTransientConditions !== false && Array.isArray(dna.transientConditions) && dna.transientConditions.length > 0) {
    for (const cond of dna.transientConditions.slice(0, 3)) {
      const cleaned = cond.trim();
      if (cleaned) dedupedTags.push(cleaned);
    }
  }

  return dedupedTags.filter(Boolean);
}

/**
 * Formats a CharacterDNA record into a cohesive descriptive clause for natural-language prompt models (like FLUX, Grok, Recraft).
 */
export function formatCharacterDNAToPromptClause(
  dna: CharacterDNA,
  options?: { includeOutfit?: boolean | undefined; includeTransientConditions?: boolean | undefined; optimizeForImagePrompt?: boolean | undefined }
): string {
  if (dna.lockCompiledPrompt && dna.compiledPrompt?.trim()) {
    const lockedParts = [dna.compiledPrompt.trim()];
    const currentOutfit = options?.includeOutfit !== false ? (dna.activeOutfit || dna.signatureOutfit) : undefined;
    if (currentOutfit && !isGenericAttire(currentOutfit)) {
      const outfitLower = currentOutfit.trim().toLowerCase();
      if (!lockedParts[0]!.toLowerCase().includes(outfitLower)) {
        lockedParts.push(currentOutfit.startsWith('wearing ') ? currentOutfit : `wearing ${currentOutfit}`);
      }
    }
    if (options?.includeTransientConditions !== false && Array.isArray(dna.transientConditions) && dna.transientConditions.length > 0) {
      for (const cond of dna.transientConditions.slice(0, 3)) {
        const cleaned = cond.trim();
        if (cleaned) lockedParts.push(cleaned);
      }
    }
    return lockedParts.filter(Boolean).join(', ');
  }

  const optimize = options?.optimizeForImagePrompt === true;
  const rawClauses: string[] = [];
  const deferredBuildClauses: string[] = [];
  const isMale = dna.build.gender?.toLowerCase() === 'man' || dna.build.gender?.toLowerCase() === 'male';

  const identityBits: string[] = [];
  const age = formatAgeClause(dna.build.age, { optimizeForImagePrompt: optimize, tagMode: false });
  if (age) identityBits.push(age);

  let inferredHeight = dna.build.height?.trim() ?? '';
  if (!inferredHeight && dna.distinguishingFeatures?.length) {
    for (const feat of dna.distinguishingFeatures) {
      const m = feat.match(/^\b(tall|petite|short|statuesque|towering)\b/i);
      if (m?.[1]) {
        inferredHeight = m[1].toLowerCase();
        break;
      }
    }
  }
  if (optimize && inferredHeight) {
    inferredHeight = translateNumericHeightToVisualDescriptor(inferredHeight, false);
  }

  const bodyTypeRaw = dna.build.bodyType?.trim() ?? '';
  if (inferredHeight) {
    if (isRichPhrase(inferredHeight)) deferredBuildClauses.push(inferredHeight);
    else identityBits.push(inferredHeight);
  }
  if (bodyTypeRaw) {
    if (isRichPhrase(bodyTypeRaw)) deferredBuildClauses.push(bodyTypeRaw);
    else identityBits.push(bodyTypeRaw);
  }
  const genderSpecies = formatGenderSpecies(dna.build.gender, dna.build.species);
  if (genderSpecies) identityBits.push(genderSpecies);

  if (dna.build.bust && (!isMale || /chest|shoulder|pec/i.test(dna.build.bust))) {
    const bust = formatBustClause(dna.build.bust, true);
    if (bust) identityBits.push(bust);
  }
  if (dna.build.hipsGlutes && !isMale) {
    identityBits.push(dna.build.hipsGlutes);
  }
  const skin = formatSkinClause(dna.build.skinTone, true);
  if (skin) identityBits.push(skin);

  const hasIdentityLead = identityBits.length > 0;
  if (hasIdentityLead) {
    rawClauses.push(identityBits.join(' ').replace(/\s+/g, ' ').trim());
  }
  if (deferredBuildClauses.length > 0) {
    rawClauses.push(...deferredBuildClauses);
  }

  if (dna.faceFeatures) rawClauses.push(dna.faceFeatures);
  const hairText = formatHairClause(dna.hair);
  if (hairText) rawClauses.push(hairText);

  const eyesText = formatEyesClause(dna.eyes);
  if (eyesText) rawClauses.push(eyesText);

  if (dna.distinguishingFeatures && dna.distinguishingFeatures.length > 0) {
    rawClauses.push(...dna.distinguishingFeatures);
  }

  const deduped = deduplicateDescriptiveClauses(rawClauses, hasIdentityLead, new Set([hairText, eyesText].filter(Boolean)));

  const currentOutfit = options?.includeOutfit !== false ? (dna.activeOutfit || dna.signatureOutfit) : undefined;
  if (currentOutfit && !isGenericAttire(currentOutfit)) {
    deduped.push(currentOutfit.startsWith('wearing ') ? currentOutfit : `wearing ${currentOutfit}`);
  }

  const visualDemeanor = filterVisualDemeanor(dna.demeanor);
  if (visualDemeanor) {
    deduped.push(visualDemeanor);
  }

  if (options?.includeTransientConditions !== false && Array.isArray(dna.transientConditions) && dna.transientConditions.length > 0) {
    for (const cond of dna.transientConditions.slice(0, 3)) {
      const cleaned = cond.trim();
      if (cleaned) deduped.push(cleaned);
    }
  }

  return deduped.filter(Boolean).join(', ');
}

/**
 * Heuristically extracts physical traits from descriptive text (e.g. card descriptions, SimTracker, or codex).
 */
export function extractDNAPartsFromText(text: string): Partial<CharacterDNA> {
  if (!text || typeof text !== 'string') return {};
  const lower = text.toLowerCase();
  const partial: Partial<CharacterDNA> = {
    hair: {},
    eyes: {},
    build: {},
    distinguishingFeatures: [],
    colorPalette: []
  };

  // Hair extraction
  const hairColorMatch = lower.match(/\b(silver|blonde|blond|brunette|brown|black|raven|red|auburn|ginger|golden|platinum|white|gray|grey|pink|blue|green|purple)\s+hair\b/i);
  if (hairColorMatch?.[1]) partial.hair!.color = hairColorMatch[1];

  const hairLengthMatch = lower.match(/\b(short|long|shoulder-length|waist-length|cropped|pixie|medium-length)(?:\s+[a-z-]+){0,3}\s+(?:hair|curls|locks|tresses)\b/i);
  if (hairLengthMatch?.[1]) partial.hair!.length = hairLengthMatch[1];

  const hairStyleMatch = lower.match(/\b(ponytail|twintails|braids?|pigtails?|messy|wavy|curly|straight|bob|bun|undercut|spiky)(?:\s+[a-z-]+){0,3}\s+(?:hair|curls|locks|tresses)\b/i);
  if (hairStyleMatch?.[1]) partial.hair!.style = hairStyleMatch[1];

  // Eyes extraction
  const eyeColorMatch = lower.match(/\b(hazel|amber|dark brown|brown|sky blue|blue|emerald|green|gray|grey|violet|purple|golden|crimson|red)\s+eyes\b/i);
  if (eyeColorMatch?.[1]) partial.eyes!.color = eyeColorMatch[1];

  const eyeShapeMatch = lower.match(/\b(almond-shaped|sharp|large expressive|round|narrow|upturned|downturned)(?:\s+[a-z-]+){0,2}\s+eyes\b/i);
  if (eyeShapeMatch?.[1]) partial.eyes!.shape = eyeShapeMatch[1];

  // Build / Gender / Species
  const genderMatch = lower.match(/\b(woman|girl|female|man|boy|male|non-binary|androgynous)\b/i);
  if (genderMatch?.[1]) partial.build!.gender = genderMatch[1];

  const speciesMatch = lower.match(/\b(human|elf|elven|dwarf|dwarven|kitsune|demon|angel|catgirl|foxgirl|beastkin|vampire|android)\b/i);
  if (speciesMatch?.[1]) partial.build!.species = speciesMatch[1];

  const heightMatch = lower.match(/\b(petite|tall|short|compact|towering|statuesque)\b/i);
  if (heightMatch?.[1]) partial.build!.height = heightMatch[1];

  const bodyTypeMatch = lower.match(/\b(slender|athletic|muscular|curvy|stocky|lean|delicate)\b/i);
  if (bodyTypeMatch?.[1]) partial.build!.bodyType = bodyTypeMatch[1];

  const skinMatch = lower.match(/\b(fair|pale|porcelain|tan|tanned|sun-kissed|olive|bronze|dark|brown|ebony)\s+skin\b/i);
  if (skinMatch?.[1]) partial.build!.skinTone = skinMatch[1];

  // Age extraction
  const ageMatch = text.match(/\b(?:in (?:her|his|their)\s+)?(late \d0s|early \d0s|mid \d0s|twenties|thirties|forties|fifties|\d{1,2}[- ]years?[- ]old)\b/i);
  if (ageMatch?.[1]) partial.build!.age = ageMatch[1];

  // Bust / Chest extraction
  const bustMatch = text.match(/\b(full bust|modest chest|ample cleavage|broad chest|defined pecs|petite bust|flat chest|heavy bust)\b/i);
  if (bustMatch?.[1]) partial.build!.bust = bustMatch[1];

  // Hips / Glutes / Waist extraction
  const hipsMatch = text.match(/\b(curvy hips|wide hips|shapely glutes|narrow waist|hourglass figure|slender hips|toned waist)\b/i);
  if (hipsMatch?.[1]) partial.build!.hipsGlutes = hipsMatch[1];

  // Face features
  const faceMatch = text.match(/\b(high cheekbones|sharp jawline|heart-shaped face|round face|dimples|soft full lips|delicate jaw)\b/i);
  if (faceMatch?.[1]) partial.faceFeatures = faceMatch[1];

  // Demeanor / Expression
  const demeanorMatch = text.match(/\b(guarded posture|shy gaze|wry smirk|stoic expression|confident stance|warm smile|piercing stare)\b/i);
  if (demeanorMatch?.[1]) partial.demeanor = demeanorMatch[1];

  // Distinguishing marks
  const features: string[] = [];
  if (/\bfreckles\b/i.test(lower)) features.push('freckles');
  if (/\bglasses|spectacles\b/i.test(lower)) features.push('glasses');
  if (/\bscar\b/i.test(lower)) {
    const scarMatch = lower.match(/\b([a-z\-]+ scar|scar across [a-z]+)\b/i);
    if (scarMatch?.[1]) {
      features.push(scarMatch[1]);
    } else {
      features.push('scar');
    }
  }
  if (/\btattoo\b/i.test(lower)) features.push('tattoo');
  if (/\bhorns?\b/i.test(lower)) features.push('horns');
  if (/\btail\b/i.test(lower)) features.push('tail');
  if (/\bpointed ears|elf ears\b/i.test(lower)) features.push('pointed elf ears');
  if (features.length > 0) partial.distinguishingFeatures = features;

  // Outfit heuristic
  const wearingMatch = text.match(/(?:wearing|wears|dressed in|clad in)\s+([^.;,\n]+(?:,\s*[^.;,\n]+){0,2})/i);
  if (wearingMatch?.[1]) {
    partial.signatureOutfit = wearingMatch[1].trim();
  }

  return partial;
}

/**
 * Merges an incoming DNA patch into a baseline DNA record.
 * If base is locked and overrideLocked is false, locked traits are preserved.
 */
export function mergeCharacterDNA(base: CharacterDNA, patch: Partial<CharacterDNA>, overrideLocked = false): CharacterDNA {
  if (base.locked && !overrideLocked) {
    return base;
  }

  return CharacterDNASchema.parse({
    ...base,
    ...patch,
    hair: {
      ...base.hair,
      ...(patch.hair ?? {})
    },
    eyes: {
      ...base.eyes,
      ...(patch.eyes ?? {})
    },
    build: {
      ...base.build,
      ...(patch.build ?? {})
    },
    aliases: Array.from(new Set([...base.aliases, ...(patch.aliases ?? [])])).slice(0, 16),
    distinguishingFeatures: Array.from(new Set([...base.distinguishingFeatures, ...(patch.distinguishingFeatures ?? [])])).slice(0, 24),
    colorPalette: Array.from(new Set([...base.colorPalette, ...(patch.colorPalette ?? [])])).slice(0, 12),
    signatureOutfit: patch.signatureOutfit !== undefined ? patch.signatureOutfit : base.signatureOutfit,
    activeOutfit: patch.activeOutfit !== undefined ? patch.activeOutfit : base.activeOutfit,
    compiledPrompt: patch.compiledPrompt !== undefined ? patch.compiledPrompt : base.compiledPrompt,
    lockCompiledPrompt: patch.lockCompiledPrompt !== undefined ? patch.lockCompiledPrompt : base.lockCompiledPrompt,
    locked: patch.locked !== undefined ? patch.locked : base.locked,
    autoDiscovered: patch.autoDiscovered !== undefined ? patch.autoDiscovered : base.autoDiscovered,
    seenInSwipes: patch.seenInSwipes ? Array.from(new Set([...(base.seenInSwipes ?? []), ...patch.seenInSwipes])).slice(-60) : base.seenInSwipes,
    lastUpdated: Date.now()
  });
}

export function swipeTurnTag(messageId: string, swipeId?: number | null): string {
  const num = typeof swipeId === 'number' && Number.isFinite(swipeId) ? swipeId : 0;
  return `${String(messageId).trim()}::${num}`;
}

export function isCharacterActiveOnBranch(
  char: CharacterDNA,
  activeBranchSwipeTags?: ReadonlySet<string> | null
): boolean {
  if (!char.autoDiscovered || char.locked) return true;
  if (!char.seenInSwipes || char.seenInSwipes.length === 0) return true;
  if (!activeBranchSwipeTags || activeBranchSwipeTags.size === 0) return true;
  return char.seenInSwipes.some((tag) => activeBranchSwipeTags.has(tag));
}

/** Prune auto-discovered, unlocked characters whose swipe tags belong exclusively to replaced swipes. */
export function scrubCharacterDNASwipes(
  library: CharacterDNALibrary,
  activeMessageSwipes: Record<string, string>
): CharacterDNALibrary {
  const nextCharacters: Record<string, CharacterDNA> = {};
  for (const [id, char] of Object.entries(library.characters)) {
    if (!char.autoDiscovered || char.locked || !char.seenInSwipes || char.seenInSwipes.length === 0) {
      nextCharacters[id] = char;
      continue;
    }
    const knownMessageIds = char.seenInSwipes
      .map((tag) => tag.split('::')[0] ?? '')
      .filter((msgId) => Object.prototype.hasOwnProperty.call(activeMessageSwipes, msgId));
    if (knownMessageIds.length === 0) {
      nextCharacters[id] = char;
      continue;
    }
    const isActive = char.seenInSwipes.some((tag) => {
      const msgId = tag.split('::')[0] ?? '';
      const activeTag = activeMessageSwipes[msgId];
      return !activeTag || tag === activeTag;
    });
    if (isActive) {
      nextCharacters[id] = char;
    }
  }
  return CharacterDNALibrarySchema.parse({
    ...library,
    characters: nextCharacters,
    revision: (library.revision ?? 0) + 1
  });
}
