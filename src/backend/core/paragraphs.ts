import type { Choice, FateOutcome, MeanwhileCutaway, Paragraph, SageInsight, ThoughtPeek } from "../../shared/contracts.js";
import { isTextEffectId, normalizePresetExpressiveTags, normalizeVexaExpressiveTags, prepareSpeechText, resolveVexaColorHex, VEXA_PALETTE_HEX } from "../../shared/text-effects.js";
import { normalizeSpeechDirections, type SpeechDirection } from "../../shared/speech-direction.js";
import { escapePanelText, extractMidProseGfxSpans, extractPanelSpans, extractVexaPropSpans, maskPanelSpans, panelHash, MAX_PANELS, MAX_PANEL_HTML, MAX_PANEL_TOTAL, type PanelArtifact, type PanelSpan } from "../../shared/panels.js";
import { extractPresetTelemetry, type PresetTelemetry } from "./preset-telemetry.js";

export type PrepareNarrativeOptions = {
  ignoredTags?: readonly string[];
  smartProseFilter?: boolean;
  smartDialogueExtraction?: boolean;
  smartBeatSegmentation?: boolean;
};

export type DetectedSceneMetadata = {
  location?: string;
  title?: string;
  timeOfDay?: string;
  time?: string;
  date?: string;
  temperature?: string;
  season?: string;
  atmosphere?: string;
  lighting?: string;
  weather?: string;
};

export type DetectedSpeakerInfo = {
  paragraphIndex: number;
  speaker: string;
};

export const BUILTIN_HEURISTIC_TAGS: readonly string[] = [
  "chapter",
  "chapter_header",
  "chapter-header",
  "chapter_info",
  "chapter-info",
  "chapter_heading",
  "chapter-heading",
  "scene_heading",
  "scene-heading",
  "scene_header",
  "scene-header",
  "scene_info",
  "scene-info",
  "scene",
  "setting",
  "location_header",
  "location-header",
  "location",
  "environment",
  "atmosphere",
  "true_thoughts",
  "true-thoughts",
  "true_thought",
  "true-thought",
  "think",
  "thought",
  "reasoning",
  "reflection",
  "metadata",
  "narrative_notes",
  "narrative-notes",
  "system",
  "system_prompt",
  "system-prompt",
  "context",
  "ooc",
  "author_note",
  "author-note",
  "cognition_trace",
  "cognition-trace",
  "cognition",
  "neural_dock",
  "neural-dock",
  "parasite_feed",
  "parasite-feed",
  "subject_status",
  "subject-status",
  "deep_archive",
  "deep-archive",
  "memory_spine",
  "memory-spine",
  "peripheral_processes",
  "peripheral-processes",
  "subvocal_leakage",
  "subvocal-leakage",
  "affective_state",
  "affective-state",
  "relationship_mesh",
  "relationship-mesh",
  "latent_threads",
  "latent-threads",
  "network_organisms",
  "network-organisms",
  "world_body",
  "world-body",
  "field_ledger",
  "field-ledger",
  "details",
  "summary",
  "tracker",
  "sim_tracker",
  "sim-tracker",
  "simulation",
  "sim",
  "status_block",
  "status-block",
  "hud",
  "internal_states",
  "internal-states",
  "internal_state",
  "internal-state",
  "scene_plan",
  "scene-plan",
  "relationships",
  "threads",
  "story_threads",
  "story-threads",
  "plotlines",
  "meanwhile",
  "truths",
  "hidden_truths",
  "hidden-truths",
  "foreshadow",
  "foreshadowing",
  "psych",
  "psychological_states",
  "psychological-states",
  "undercurrents",
  "continuity",
  "face",
  "extra",
  "companions",
  "diary",
  "diaries",
  "outline",
  "story_arcs",
  "story-arcs",
  "momentum",
  "momentum_engine",
  "momentum-engine",
  "conflict",
  "scratchpad",
  "exchange",
  "recap",
  "story_so_far",
  "story-so-far",
  "dem_warning",
  "format_check",
  "scenecard",
  "adventurecard",
  "dndcard",
  "loadoutcard",
  "stellaooc",
];

function cleanAttributeOrText(val: string | undefined): string | undefined {
  if (!val) return undefined;
  const cleaned = val.replace(/^["'“”]|["'“”]$/g, "").replace(/<[^>]+>/g, "").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 160) : undefined;
}

export function extractDetectedSceneMetadata(content: string): DetectedSceneMetadata | undefined {
  if (!/[\u2801-\u28FF]/.test(content)) content = content.replace(/\u2800/g, " ");
  let location: string | undefined;
  let title: string | undefined;
  let timeOfDay: string | undefined;
  let time: string | undefined;
  let date: string | undefined;
  let temperature: string | undefined;
  let season: string | undefined;
  let atmosphere: string | undefined;
  let lighting: string | undefined;
  let weather: string | undefined;

  const CLOCK_VAL_RE = /\b(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:\s*[AP]\.?M\.?)?\b/i;

  // 1. XML attribute-style tags: <scene_header location="..." time="..." ...>
  const tagAttrRegex = /<(?:[a-zA-Z0-9_-]+_)?(?:scene[-_]?header|scene[-_]?info|scene|setting|location[-_]?header|environment|atmosphere|chapter[-_]?header|chapter)\b([^>]*)\/?>/gi;
  for (const match of content.matchAll(tagAttrRegex)) {
    const attrs = match[1] || "";
    for (const attrMatch of attrs.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      const key = attrMatch[1]!.toLowerCase().replace(/[-_]/g, "");
      const val = cleanAttributeOrText(attrMatch[2] ?? attrMatch[3] ?? attrMatch[4]);
      if (!val) continue;
      if (["location", "place", "setting", "area"].includes(key) && !location) location = val;
      else if (["title", "chaptertitle"].includes(key) && !title) title = val;
      else if (["time", "clock", "currenttime"].includes(key)) {
        if (CLOCK_VAL_RE.test(val) && !time) time = val.match(CLOCK_VAL_RE)![0];
        if (!timeOfDay) timeOfDay = val;
      } else if (["timeofday", "tod"].includes(key) && !timeOfDay) timeOfDay = val;
      else if (["date", "day", "calendar"].includes(key) && !date) date = val;
      else if (["temperature", "temp"].includes(key) && !temperature) temperature = val;
      else if (["season"].includes(key) && !season) season = val;
      else if (["atmosphere", "mood", "ambience", "ambient"].includes(key) && !atmosphere) atmosphere = val;
      else if (["lighting", "light"].includes(key) && !lighting) lighting = val;
      else if (["weather"].includes(key) && !weather) weather = val;
    }
  }

  // 2. Structured body inside scene tags or bracket lines:
  // e.g. <scene_header>Location: Old Town | Time: Midnight</scene_header> or [Scene: Location: Old Town | Time: Midnight]
  const structuredBlocks: string[] = [];
  for (const match of content.matchAll(/<((?:[a-zA-Z0-9_-]+_)?(?:scene[-_]?header|scene[-_]?info|scene|setting|location[-_]?header|environment|atmosphere|chapter[-_]?header|chapter))\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
    if (match[2] && !/^[ \t]*<prose\b/im.test(match[2])) structuredBlocks.push(match[2]);
  }
  for (const match of content.matchAll(/\[(?:Scene|Location|Setting|Environment|Atmosphere|Chapter|Time|Date|Weather|Temp(?:erature)?)\b[:\s]([^\]]+)\]/gi)) {
    if (match[1]) {
      const fullTag = match[0].slice(1, -1);
      structuredBlocks.push(/^(?:Time|Date|Weather|Temp(?:erature)?)\s*:/i.test(fullTag) ? fullTag : match[1]);
    }
  }

  for (const block of structuredBlocks) {
    const locMatch = block.match(/(?:location|place|setting|area)\s*[:=]\s*([^|\n;]+)/i);
    if (locMatch && !location) location = cleanAttributeOrText(locMatch[1]);

    const titleMatch = block.match(/(?:title|chapter[-_]?title)\s*[:=]\s*([^|\n;]+)/i);
    if (titleMatch && !title) title = cleanAttributeOrText(titleMatch[1]);

    const timeMatch = block.match(/(?:time(?:_of_day)?|tod|clock)\s*[:=]\s*([^|\n,;]+)/i);
    if (timeMatch) {
      const cleanedTime = cleanAttributeOrText(timeMatch[1]);
      if (cleanedTime) {
        const cMatch = cleanedTime.match(CLOCK_VAL_RE);
        if (cMatch && !time) time = cMatch[0];
        if (!timeOfDay) timeOfDay = cleanedTime;
      }
    }

    const dateMatch = block.match(/(?:date|day|calendar)\s*[:=]\s*([^|\n,;•]+)/i);
    if (dateMatch && !date) date = cleanAttributeOrText(dateMatch[1]);

    const tempMatch = block.match(/(?:temperature|temp)\s*[:=]\s*([^|\n,;•]+)/i);
    if (tempMatch && !temperature) temperature = cleanAttributeOrText(tempMatch[1]);

    const seasonMatch = block.match(/(?:season)\s*[:=]\s*([^|\n,;•]+)/i);
    if (seasonMatch && !season) season = cleanAttributeOrText(seasonMatch[1]);

    const atmoMatch = block.match(/(?:atmosphere|mood|ambience|ambient)\s*[:=]\s*([^|\n,;]+)/i);
    if (atmoMatch && !atmosphere) atmosphere = cleanAttributeOrText(atmoMatch[1]);

    const lightMatch = block.match(/(?:lighting|light)\s*[:=]\s*([^|\n,;]+)/i);
    if (lightMatch && !lighting) lighting = cleanAttributeOrText(lightMatch[1]);

    const weatherMatch = block.match(/(?:weather|forecast)\s*[:=]\s*([^|\n,;]+)/i);
    if (weatherMatch && !weather) weather = cleanAttributeOrText(weatherMatch[1]);

    if (!location && !locMatch && !/^(?:time|date|temp(?:erature)?|weather|lighting|atmosphere)\s*[:=]/i.test(block.trim())) {
      const parts = block.split(/[|,]/).map((p) => p.trim()).filter(Boolean);
      if (parts[0] && !/^(?:time|lighting|weather|atmosphere|date|temp)/i.test(parts[0])) {
        location = cleanAttributeOrText(parts[0]);
      }
      if (parts[1] && !timeOfDay && !/^(?:lighting|weather|atmosphere|date|temp)/i.test(parts[1])) {
        timeOfDay = cleanAttributeOrText(parts[1]);
      }
    }
  }

  // 3. Single-line pseudo-tags like <scene header: Grand Library> or <location: Old Town>
  const pseudoTagMatch = content.match(/<(?:scene[-_\s]+header|scene[-_]?info|location|setting|chapter[-_]?header|chapter)\s*:\s*([^>]+)>/i);
  if (pseudoTagMatch && !location) {
    const parts = pseudoTagMatch[1]!.split(/[|,]/).map((p) => p.trim()).filter(Boolean);
    if (parts[0]) location = cleanAttributeOrText(parts[0]);
    if (parts[1] && !timeOfDay) timeOfDay = cleanAttributeOrText(parts[1]);
  }

  // 4. ThreadBear <scenecard><sc-scene>...</sc-scene></scenecard> metadata
  for (const match of content.matchAll(/<scenecard\b[^>]*>([\s\S]*?)<\/scenecard\s*>/gi)) {
    const scScene = /<sc-scene\b[^>]*>([\s\S]*?)<\/sc-scene\s*>/i.exec(match[1] ?? "")?.[1];
    if (!scScene) continue;
    const scLoc = cleanAttributeOrText(/<location\b[^>]*>([\s\S]*?)<\/location\s*>/i.exec(scScene)?.[1]);
    if (scLoc && !location) location = scLoc;
    const scTime = cleanAttributeOrText(/<time\b[^>]*>([\s\S]*?)<\/time\s*>/i.exec(scScene)?.[1]);
    if (scTime) {
      const cMatch = scTime.match(CLOCK_VAL_RE);
      if (cMatch && !time) time = cMatch[0];
      if (!timeOfDay) timeOfDay = scTime;
    }
    const scMood = cleanAttributeOrText(/<mood\b[^>]*>([\s\S]*?)<\/mood\s*>/i.exec(scScene)?.[1]);
    if (scMood && !atmosphere) atmosphere = scMood;
  }

  // 5. Pipe-delimited HUD headers (`[🕰️ 5:15 PM | ...]` or `<tracker> 🕰️ 11:29 AM | ... </tracker>`)
  const CALENDAR_DATE_SEGMENT_RE = /^(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+)?(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?(?:,\s*(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))?(?:,\s*\d{4})?$/i;
  const parsePipeHudSegments = (rawHud: string, allowArrowOrUnmarkedLocation: boolean) => {
    const segments = rawHud.split("|").map((s) => s.trim()).filter(Boolean);
    if (segments.length < 2) return;
    for (const seg of segments) {
      const hasClockEmoji = /^[🕰🕒⏰🕐-🕧]/u.test(seg);
      const hasCalEmoji = /^[🗓📅📆]/u.test(seg);
      const hasPinEmoji = /^[📍🧭]/u.test(seg);
      const hasWeatherEmoji = /^[🌧⛈🌤☀☁❄🌫🌨💨]/u.test(seg);
      const val = seg.replace(/^(?:🕰️?|🕒|⏰|🗓️?|📅|📆|📍|🧭|🌧️?|⛈️?|🌤️?|☀️?|☁️?|❄️?|🌫️?|🌨️?|💨)\s*/u, "").trim();
      if (!val) continue;
      if (hasClockEmoji || (!time && CLOCK_VAL_RE.test(val) && val.length <= 24)) {
        const cMatch = val.match(CLOCK_VAL_RE);
        if (cMatch && !time) time = cMatch[0];
        if (!timeOfDay) timeOfDay = cleanAttributeOrText(val);
      } else if (hasCalEmoji || (!date && CALENDAR_DATE_SEGMENT_RE.test(val))) {
        if (!date) date = cleanAttributeOrText(val);
      } else if (hasPinEmoji || (allowArrowOrUnmarkedLocation && !hasWeatherEmoji && !/[-+]?\d+(?:\.\d+)?\s*°\s*[CF]\b/i.test(val))) {
        if (!location) location = cleanAttributeOrText(val);
      } else if (hasWeatherEmoji || /[-+]?\d+(?:\.\d+)?\s*°\s*[CF]\b/i.test(val)) {
        const tMatch = val.match(/([-+]?\d+(?:\.\d+)?\s*°\s*[CF])\b/i);
        if (tMatch && !temperature) temperature = tMatch[1]!.replace(/\s+/g, "");
        const wClean = val.replace(/,?\s*[-+]?\d+(?:\.\d+)?\s*°\s*[CF]\b/gi, "").replace(/[,\s]+$/, "").trim();
        if (wClean && !weather) weather = cleanAttributeOrText(wClean);
      }
    }
  };
  for (const match of content.matchAll(/<tracker\b[^>]*>([^<\n]*\|[^<\n]*)<\/tracker\s*>/gi)) {
    parsePipeHudSegments(match[1]!, true);
  }
  for (const match of content.matchAll(/\[([^\]\n]*\|[^\]\n]*)\]/g)) {
    parsePipeHudSegments(match[1]!, false);
  }

  // 5. Spatial / Location indicators in status or continuity blocks (e.g. <b>Spatial</b>: Registry Hall counter — ...)
  if (!location) {
    const spatialMatch = content.match(/(?:<b>\s*)?(?:spatial|location|setting)\s*(?:<\/b>)?\s*[:=]\s*([^|\n<;]+)/i);
    if (spatialMatch && spatialMatch[1]) {
      const rawLoc = spatialMatch[1].trim();
      const cleanLoc = rawLoc.split(/[—–\-,;]/)[0]?.trim();
      if (cleanLoc && cleanLoc.length > 2 && cleanLoc.length < 80) {
        location = cleanAttributeOrText(cleanLoc);
      }
    }
  }

  // 6. Fallback from XML `<state:world>` or Vexa `[[state:world]]` sub-tags inside GFX / state blocks
  const worldStateMatch = content.match(/(?:\[\[|<)state:world\b[^\]>]*(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/state:world\s*(?:\]\]|>)/i);
  if (worldStateMatch?.[1]) {
    const ws = worldStateMatch[1];
    const pickTag = (tagName: string) => ws.match(new RegExp(`(?:\\[\\[|<)${tagName}\\b[^\\]>]*(?:\\]\\]|>)([\\s\\S]*?)(?:\\[\\[|<)\\/${tagName}\\s*(?:\\]\\]|>)`, "i"))?.[1]?.replace(/<[^>]+>/g, "").trim();
    const wsLoc = pickTag("loc");
    const wsTime = pickTag("time");
    const wsDate = pickTag("date");
    const wsWeather = pickTag("weather");
    const wsLighting = pickTag("lighting");
    if (wsLoc && !location) location = cleanAttributeOrText(wsLoc);
    if (wsTime && !time) {
      const cMatch = wsTime.match(CLOCK_VAL_RE);
      if (cMatch) time = cMatch[0];
      if (!timeOfDay) timeOfDay = cleanAttributeOrText(wsTime);
    }
    if (wsDate && !date) date = cleanAttributeOrText(wsDate);
    if (wsLighting && !lighting) lighting = cleanAttributeOrText(wsLighting);
    if (wsWeather) {
      const tMatch = wsWeather.match(/([-+]?\d+(?:\.\d+)?\s*°\s*[CF])\b/i);
      if (tMatch && !temperature) temperature = tMatch[1]!.replace(/\s+/g, "");
      const wClean = wsWeather.replace(/,?\s*[-+]?\d+(?:\.\d+)?\s*°\s*[CF]\b/gi, "").replace(/[,\s]+$/, "").trim();
      if (wClean && !weather) weather = cleanAttributeOrText(wClean);
    }
  }

  if (!location && !title && !timeOfDay && !time && !date && !temperature && !season && !atmosphere && !lighting && !weather) return undefined;
  return {
    ...(location ? { location } : {}),
    ...(title ? { title } : {}),
    ...(timeOfDay ? { timeOfDay } : {}),
    ...(time ? { time } : {}),
    ...(date ? { date } : {}),
    ...(temperature ? { temperature } : {}),
    ...(season ? { season } : {}),
    ...(atmosphere ? { atmosphere } : {}),
    ...(lighting ? { lighting } : {}),
    ...(weather ? { weather } : {}),
  };
}

/** Extract time, date, temperature, or weather cues from non-dialogue narrative prose. */
export function extractProseAtmosphereDelta(text: string): {
  time?: string;
  timeOfDay?: string;
  date?: string;
  temperature?: string;
  weather?: string;
} {
  // Strip quoted speech so dialogue about past/hypothetical weather or times never mutates live world state.
  const proseOnly = text
    .replace(/“[^”]*”/g, " ")
    .replace(/"[^"]*"/g, " ")
    .trim();
  if (!proseOnly) return {};

  const timeMatch = proseOnly.match(/\b((?:[01]?\d|2[0-3]):[0-5]\d(?:\s*[AP]\.?M\.?)?|(?:[1-9]|1[0-2])\s*(?:a\.m\.|p\.m\.|AM|PM)|midnight|noon|dawn|dusk|twilight)\b/i);
  let time: string | undefined;
  let timeOfDay: string | undefined;
  if (timeMatch?.[1]) {
    const raw = timeMatch[1].trim();
    if (/^\d/.test(raw)) time = raw;
    else timeOfDay = raw.toLowerCase();
  }

  const tempMatch = proseOnly.match(/([-+]?\d+(?:\.\d+)?)\s*(?:°\s*([CF])|degrees?\s*(Celsius|Fahrenheit|C|F))\b/i);
  const temperature = tempMatch
    ? `${tempMatch[1]}°${(tempMatch[2] || tempMatch[3] || "").charAt(0).toUpperCase()}`
    : undefined;

  const dateMatch = proseOnly.match(/\b((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?(?:,\s*\d{4})?|(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)(?:\s+(?:morning|afternoon|evening|night))?)\b/i);
  const date = dateMatch?.[1]?.trim();

  const weatherMatch = proseOnly.match(/\b(heavy\s+rain|steady\s+(?:cold\s+)?rain|light\s+rain|pouring\s+rain|thunderstorm|lightning\s+storm|drizzle|rain\s+hammered|raining|blizzard|snowstorm|heavy\s+snow|snowfall|snowing|dense\s+fog|heavy\s+mist|fog\s+rolled|clear\s+night|clear\s+sky|overcast(?:\s+skies)?|freezing\s+sleet|hailstorm)\b/i);
  let weather: string | undefined;
  if (weatherMatch?.[1]) {
    const w = weatherMatch[1].toLowerCase().trim();
    if (w === "rain hammered" || w === "raining") weather = "Rain";
    else if (w === "snowing") weather = "Snow";
    else if (w === "fog rolled") weather = "Fog";
    else weather = w.charAt(0).toUpperCase() + w.slice(1);
  }

  return {
    ...(time ? { time } : {}),
    ...(timeOfDay ? { timeOfDay } : {}),
    ...(date ? { date } : {}),
    ...(temperature ? { temperature } : {}),
    ...(weather ? { weather } : {}),
  };
}

export type StructuredTurnHints = {
  location?: string;
  presentNpcs: string[];
  inventoryItems: string[];
  knownDocuments: string[];
};

export function extractStructuredTurnHints(
  rawContent: string,
  detectedMeta?: DetectedSceneMetadata,
): StructuredTurnHints | undefined {
  if (!rawContent) return undefined;
  // Strip private/secret internal monologue and offscreen agenda blocks first
  // so no hidden character thoughts or secret motives can ever enter hints.
  const publicOnly = rawContent
    .replace(/<(true[-_]?thoughts?|state:thoughts?|state:vent|state:offscreen[-_]?agendas?|state:hidden|thoughts?|secrets?|agenda|why)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/\[\[(state:thoughts?|state:vent|state:offscreen[-_]?agendas?|state:offscreen|state:notebook|vexa_peek)\b[^\]]*\]\][\s\S]*?\[\[\/\1\s*\]\]/gi, " ");

  const location = detectedMeta?.location?.trim() || undefined;
  const npcSet = new Map<string, string>();
  const addNpc = (raw: string | undefined) => {
    const clean = raw?.replace(/<[^>]+>/g, "").trim();
    if (!clean || clean.length < 2 || clean.length > 100 || /^(?:∅|none|null|n\/a|unknown)$/i.test(clean)) return;
    const k = clean.toLowerCase();
    if (!npcSet.has(k)) npcSet.set(k, clean);
  };

  // Onscreen entities (`<state:onscreen>`, `[[state:onscreen]]`, `<ent_on>`, `<scene_cast>`)
  for (const m of publicOnly.matchAll(/(?:\[\[|<)(state:onscreen|ent_on|scene_cast)\b[^\]>]*(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/\1\s*(?:\]\]|>)/gi)) {
    const body = m[2] ?? "";
    for (const nm of body.matchAll(/(?:\[\[|<)name\b[^\]>]*(?:\]\]|>)([^<\[]+)(?:\[\[|<)\/name(?:\]\]|>)/gi)) {
      addNpc(nm[1]);
    }
    for (const line of body.split(/\r?\n/)) {
      const colonName = /^(?:[-*•]\s*)?(?:Name|Character|NPC)\s*[:=]\s*([^|\n,]+)/i.exec(line.trim());
      if (colonName) addNpc(colonName[1]);
    }
  }
  const focusLine = publicOnly.match(/(?:^|\n)\s*Focus\s*[:=]\s*([^\n<]+)/i);
  if (focusLine?.[1]) {
    for (const part of focusLine[1].split(/[|,]/)) addNpc(part);
  }

  const itemSet = new Map<string, string>();
  const docHintSet = new Map<string, string>();
  const addItem = (raw: string | undefined) => {
    const clean = raw?.replace(/<[^>]+>/g, "").replace(/\(\d+\)$/, "").trim();
    if (!clean || clean.length < 2 || clean.length > 120 || /^(?:∅|none|null|empty|n\/a)$/i.test(clean)) return;
    const k = clean.toLowerCase();
    if (!itemSet.has(k)) itemSet.set(k, clean);
    if (/\b(?:notice|fl[yi]er|letter|note|ledger|journal|diary|map|receipt|ticket|form|dossier|scroll|book|phone|pass|permit|warrant|slip)\b/i.test(clean) && !docHintSet.has(k)) {
      docHintSet.set(k, clean);
    }
  };

  for (const invMatch of publicOnly.matchAll(/(?:\[\[|<)inventory\b[^\]>]*(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/inventory\s*(?:\]\]|>)/gi)) {
    const body = invMatch[1] ?? "";
    for (const piece of body.split(/[\n,|]+/)) addItem(piece);
  }
  for (const vexaInv of publicOnly.matchAll(/\[\[state:inv\b[^\]]*\]\]([\s\S]*?)\[\[\/state:inv\s*\]\]/gi)) {
    const body = vexaInv[1] ?? "";
    for (const field of body.matchAll(/\[\[inv\b[^\]]*\]\]([\s\S]*?)\[\[\/inv\s*\]\]/gi)) {
      for (const piece of (field[1] ?? "").split(/[\n,|;]+/)) addItem(piece);
    }
  }
  for (const bracketInv of publicOnly.matchAll(/\[Inventory\s*:\s*([^\]]+)\]/gi)) {
    for (const piece of bracketInv[1]!.split(/[|,/]+/)) addItem(piece);
  }
  for (const featMatch of publicOnly.matchAll(/<features\b[^>]*>([^<]+)<\/features\s*>/gi)) {
    for (const piece of featMatch[1]!.split(/[,;|]+/)) addItem(piece);
  }

  const presentNpcs = [...npcSet.values()].slice(0, 24);
  const inventoryItems = [...itemSet.values()].slice(0, 24);
  const knownDocuments = [...docHintSet.values()].slice(0, 12);
  if (!location && presentNpcs.length === 0 && inventoryItems.length === 0 && knownDocuments.length === 0) {
    return undefined;
  }
  return {
    ...(location ? { location } : {}),
    presentNpcs,
    inventoryItems,
    knownDocuments,
  };
}

export type DirectorCueHint = {
  paragraphIndex: number;
  shot?: string;
  mood?: string;
  sfx?: string;
};

export type PreparedNarrative = {
  paragraphs: Paragraph[];
  choices: Choice[];
  panels: PanelArtifact[];
  detectedSceneMetadata?: DetectedSceneMetadata;
  detectedSpeakers?: DetectedSpeakerInfo[];
  structuredHints?: StructuredTurnHints;
  presetTelemetry?: PresetTelemetry;
  thoughtPeeks?: ThoughtPeek[];
  sageInsights?: SageInsight[];
  fateOutcomes?: FateOutcome[];
  meanwhileCutaways?: MeanwhileCutaway[];
  presetSpeechDirections?: SpeechDirection[];
  directorCues?: DirectorCueHint[];
};

type RawChoice = { id?: string | undefined; label: string; submission: string };

const PRESET_DELIBERATION_TAGS = "(?:[a-z0-9]+[-_])+deliberation(?=[\\s/>])";
const ORACLE_PATHS = /^[ \t]*<oracle_paths[ \t]*>([\s\S]*?)<\/oracle_paths[ \t]*>[ \t]*(?=\n|$)/gim;

function presetControlBlocks(content: string) {
  const privateRanges = findBalancedXmlTagRanges(content, PRESET_DELIBERATION_TAGS, { respectProseBoundary: true });
  const publicSource = maskPanelSpans(content, privateRanges);
  const oracle = [...publicSource.matchAll(ORACLE_PATHS)];
  const ranges = [...privateRanges, ...oracle.map(match => ({ start: match.index, end: match.index + match[0].length }))];
  return { ranges, oracle, publicSource: maskPanelSpans(publicSource, ranges.slice(privateRanges.length)) };
}

function presetDateline(content: string): { start: number; end: number; date: string; time: string } | undefined {
  const line = /^[ \t\n]*(@[a-z][\w-]{0,63}\|[^\n]+)/i.exec(content);
  if (!line?.[1]) return undefined;
  const fields = line[1].split("|").map(field => field.trim());
  const [, date, time, cycle] = fields;
  const calendarDate = /^(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+)?(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}$/i;
  const clock = /^(?:(?:0?[1-9]|1[0-2]):[0-5]\d\s+[AP]M|(?:[01]?\d|2[0-3]):[0-5]\d)$/i;
  if (fields.length !== 4 || !date || !calendarDate.test(date) || !time || !clock.test(time) ||
    !cycle || !/^cycle\s+\d{1,6}$/i.test(cycle)) return undefined;
  const start = line[0].indexOf(line[1]);
  return { start, end: start + line[1].length, date, time };
}

function oracleChoices(body: string): RawChoice[] {
  const choices: RawChoice[] = [];
  for (const line of body.split("\n")) {
    const [marker, label, submission, consequence, extra] = line.split("|").map(field => field.trim());
    if (!marker || !/^@[a-z][\w-]{0,63}$/i.test(marker) || !label || label.length > 160 ||
      !submission || submission.length > 1500 || consequence === undefined || extra !== undefined) continue;
    choices.push({ label, submission });
    if (choices.length === 8) break;
  }
  return choices;
}

function splitBlocks(content: string): Array<{ sourceIndex: number; text: string }> {
  const blocks: Array<{ sourceIndex: number; text: string }> = [];
  let current: string[] = [];
  let sourceIndex = 0;
  for (const line of content.replace(/\r\n?/g, "\n").split("\n")) {
    if (line.trim()) current.push(line);
    else if (current.length > 0) {
      blocks.push({ sourceIndex, text: current.join("\n") });
      sourceIndex += 1;
      current = [];
    }
  }
  if (current.length > 0) blocks.push({ sourceIndex, text: current.join("\n") });
  return blocks;
}

function parseAttributes(source: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const match of source.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attributes[match[1]!.toLocaleLowerCase()] = match[2] ?? match[3] ?? "";
  }
  return attributes;
}

function cleanChoiceLine(value: string): string {
  return value.replace(/^\s*(?:[-*+]\s+|\d+[.)]\s*)/, "").trim();
}

function extractChoices(content: string): { text: string; choices: RawChoice[] } {
  const choices: RawChoice[] = [];
  const text = content.replace(/<Choice\b([^>]*)>([\s\S]*?)<\/Choice>/gi, (_match, attributeSource: string, body: string) => {
    const attributes = parseAttributes(attributeSource);
    const nonemptyLines = body.split(/\r?\n/).map(cleanChoiceLine).filter(Boolean);
    const isList = nonemptyLines.length > 1 || /^\s*(?:[-*+]\s+|\d+[.)]\s*)/m.test(body);
    if (isList) {
      for (const line of nonemptyLines) choices.push({ label: line, submission: line });
    } else {
      const label = cleanChoiceLine(body);
      if (label) {
        const rawSubmission = (attributes.value ?? attributes.message ?? attributes.prompt ?? "").trim();
        const isNumeric = /^\s*(?:\d+|choice[_-]?\d+|option\s*\d+)\s*$/i.test(rawSubmission);
        const submission = (rawSubmission && !isNumeric) ? rawSubmission : label;
        choices.push({
          id: attributes.id?.trim() || undefined,
          label,
          submission
        });
      }
    }
    return "\n\n";
  });
  return { text, choices };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripIgnoredTags(content: string, tags: readonly string[]): string {
  let output = content;
  for (const rawTag of tags) {
    const tag = rawTag.trim().replace(/^[<\[]|[>\]]$/g, "").replace(/^\//, "");
    if (!tag) continue;
    const name = escapeRegExp(tag);
    output = output
      .replace(new RegExp(`<${name}\\b[^>]*>[\\s\\S]*?<\\/${name}>`, "gi"), "")
      .replace(new RegExp(`<\\/?${name}\\b[^>]*>`, "gi"), "")
      .replace(new RegExp(`\\[\\[${name}\\b[^\\]]*\\]\\][\\s\\S]*?\\[\\[\\/${name}\\]\\]`, "gi"), "")
      .replace(new RegExp(`\\[\\[\\/?${name}\\b[^\\]]*\\]\\]`, "gi"), "")
      .replace(new RegExp(`\\[${name}\\b[^\\]]*\\][\\s\\S]*?\\[\\/${name}\\]`, "gi"), "")
      .replace(new RegExp(`\\[\\/?${name}\\b[^\\]]*\\]`, "gi"), "");
  }
  return output;
}

// Inline card image tags supported across RisuAI, LumiRealm, and custom card formats:
// - Direct assignments: `<img="name">`, `<pimg="name">`, `<img=name>`, `<pimg=name>`
// - Attributes: `<img cmd="name">`, `<img src="name">`, `<pimg cmd="name">`, `<pimg src="name">`
//   Supports double/single/curly quotes or unquoted, with extra attributes and whitespace.
// - CBS/Risu macro tokens: `{{img::name}}`
const INLINE_IMG_REGEX =
  /<p?img\s*=\s*["'“”][^"'“”]+["'“”]\s*\/?>|<p?img\s*=\s*[^\s"'“”>][^\s>]*?[\s>]|<p?img\b[^>]*?\b(?:cmd|src)\s*=\s*["'“”][^"'“”]+["'“”][^>]*?\/?>|<p?img\b[^>]*?\b(?:cmd|src)\s*=\s*[^\s"'“”>]+[^>]*?\/?>|\{\{img::[^\}]+\}\}/gi;

/** Extract the referenced asset/expression name from any supported inline image tag. */
export function extractTagAssetName(tag: string): string {
  const direct =
    tag.match(/^<p?img\s*=\s*["'“”]([^"'“”]+)["'“”]\s*\/?>/i) ||
    tag.match(/^<p?img\s*=\s*([^\s"'“”>][^\s>]*?)[\s>]/i);
  if (direct?.[1]) return direct[1].trim();

  const macro = tag.match(/^\{\{img::([^\}]+)\}\}/i);
  if (macro?.[1]) return macro[1].trim();

  // For attribute-based tags, prefer `cmd` (the card expression/costume command) over `src`
  const cmd =
    tag.match(/\bcmd\s*=\s*["'“”]([^"'“”]+)["'“”]/i) ||
    tag.match(/\bcmd\s*=\s*([^\s"'“”>]+)/i);
  if (cmd?.[1]) return cmd[1].trim();

  const src =
    tag.match(/\bsrc\s*=\s*["'“”]([^"'“”]+)["'“”]/i) ||
    tag.match(/\bsrc\s*=\s*([^\s"'“”>]+)/i);
  if (src?.[1]) return src[1].trim();

  return "";
}

/**
 * Extract inline card asset references like `<img cmd="asset_name">`, `<img="asset_name">`,
 * `<pimg="asset_name">` (RisuAI/LumiRealm), `<img src="asset_name">`, or `{{img::asset_name}}`.
 */
export function extractInlineCardImages(text: string): { text: string; assetNames: string[] } {
  const assetNames: string[] = [];
  const cleaned = text.replace(INLINE_IMG_REGEX, (match) => {
    const name = extractTagAssetName(match);
    if (name) assetNames.push(name);
    return "";
  });
  return { text: cleaned, assetNames };
}

/**
 * Extract inline card asset references along with their target paragraphIndex in the plan.
 */
export function extractInlineCardImagesWithParagraphs(
  content: string,
  paragraphs: readonly Paragraph[],
): Array<{ name: string; paragraphIndex: number }> {
  content = content.replace(/\r\n?/g, "\n");
  if (!/[\u2801-\u28FF]/.test(content)) content = content.replace(/\u2800/g, " ");
  const publicSource = presetControlBlocks(content).publicSource;
  const blocks = splitBlocks(content);
  const sourceToPara = new Map<number, number>();
  for (const paragraph of paragraphs) {
    sourceToPara.set(paragraph.sourceIndex, paragraph.index);
  }

  const results: Array<{ name: string; paragraphIndex: number }> = [];
  let lastKnownParaIndex = 0;
  let sawParagraph = false;
  let sourceOffset = 0;

  for (const block of blocks) {
    const start = content.indexOf(block.text, sourceOffset);
    sourceOffset = start + block.text.length;
    const mapped = sourceToPara.get(block.sourceIndex);
    if (mapped !== undefined) {
      lastKnownParaIndex = mapped;
      sawParagraph = true;
    }

    const matches = [...publicSource.slice(start, sourceOffset).matchAll(INLINE_IMG_REGEX)];
    if (matches.length === 0) continue;

    // An inline image marker depicts the preceding paragraph (the dialogue or
    // narration line it annotates). If the block produced no visible paragraph
    // (e.g. a standalone `<img=...>` line), fall back to the last paragraph we
    // have seen, which is still the line the expression belongs to.
    const paragraphIndex = sawParagraph ? lastKnownParaIndex : 0;

    for (const match of matches) {
      const name = extractTagAssetName(match[0]);
      if (name) {
        results.push({ name, paragraphIndex });
      }
    }
  }

  return results;
}

/** Tags the reader renders on purpose: basic formatting, image references and
 *  the closed text-effect catalogue (<shake>, <wave>, ...). Anything else that
 *  looks like a preset tag is removed from prose, keeping the text inside. */
const PROSE_FORMATTING_TAGS = new Set(["b", "i", "em", "strong", "u", "s", "br", "small", "sub", "sup", "mark", "font", "img", "pimg"]);
const SAFE_COLOR_VALUE_RE = /^(?:#[\da-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\(\s*[\d.,%\s/]+\s*\))$/i;

export function stripUnknownInlineTags(text: string): string {
  return text.replace(/<\/?([A-Za-z][\w-]*)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))*)\s*\/?>/g, (match, name: string, rawAttrs: string | undefined) => {
    const lower = name.toLowerCase();
    if (PROSE_FORMATTING_TAGS.has(lower) || isTextEffectId(lower)) return match;
    if (lower === "span") {
      if (match.startsWith("</")) return "</span>";
      const styleMatch = rawAttrs ? /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(rawAttrs) : null;
      const styleVal = (styleMatch?.[1] ?? styleMatch?.[2] ?? "").trim();
      const colorDecl = /^color\s*:\s*([^;]+?)\s*;?$/i.exec(styleVal);
      if (colorDecl && SAFE_COLOR_VALUE_RE.test(colorDecl[1]!.trim())) {
        return `<span style="color:${colorDecl[1]!.trim()}">`;
      }
      return "";
    }
    return "";
  });
}

function cleanNarrativeBlock(block: string, smartProseFilter = true): string {
  // Strip caption pipes like | <"😏:caption"> or | <'caption'>
  let text = block.replace(/\|\s*<[^>]+>/g, "");

  // Strip inline card expression tags so they don't count as narrative lines
  const { text: withoutInlineImages } = extractInlineCardImages(text);
  // Normalize Vexa bracket colors/tones (`[[periwinkle:bite]]`, `[[heavy]]`) and
  // Deus Ex expressive dialogue tags (`<whispering>`, `<trembling>`, etc.).
  const normalizedExpressive = normalizePresetExpressiveTags(normalizeVexaExpressiveTags(withoutInlineImages));
  // Preset tags wrapped around a sentence (for example a note-bearing action tag) carry no
  // story text of their own, so the smart filter drops the tag and keeps the words.
  const withoutInlineTags = smartProseFilter ? stripUnknownInlineTags(normalizedExpressive) : normalizedExpressive;
  return withoutInlineTags
    .replace(/CARDDATA:.*$/gim, "")
    .replace(/<Update Log\b[\s\S]*?<\/Update Log>/gi, "")
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      if (/^\s*\|\s*$/.test(trimmed)) return false;
      if (/^\[(?:Scene|Location|Setting|Time|Atmosphere|Environment|Lighting|Weather|System|Status|OOC|Date|FLOOR|RESERVEDFLOOR|(?:Author'?s?|GM|OOC|System)\s+Note)\b/i.test(trimmed)) return false;
      if (/^<\s*(?:scene[-_]?header|scene[-_\s]+header|scene[-_]?info|location[-_]?header|setting|environment|atmosphere|suggestion|scene\s+seed=|check|think|thought|reasoning|reflection|metadata|ooc|narrative[-_]?notes|author[-_]?note)\b/i.test(trimmed)) return false;
      if (/^<[A-Za-z_-]+(?:\s+[A-Za-z_-]+)*\s*:[^>]+>$/i.test(trimmed)) return false;
      if (smartProseFilter) {
        if (/^[─—–*_=\-]{3,}$/.test(trimmed)) return false;
        if (/^(?:🎲\s*|🎯\s*)?(?:Roll|Check|Dice|Difficulty|DC|Result)\s*[:=]/i.test(trimmed)) return false;
        if (/^\[(?:Affinity|Stats?|Status|Inventory|Roll|Dice|Check|Turn|Take|Dynamic|Clock|Track|HP|MP|EXP|Level)\b[^\]]*\]$/i.test(trimmed)) return false;
        if (/^\[(?:[^\]\n]*\|){2,}[^\]\n]*\]$/.test(trimmed)) return false;
        if (/^\[[\s\uFE0F]*(?:🕰|🕒|⏰|🗓|📅|📆|📍|🌧|⛈|🌤|☀|☁|❄|🌫|🌨)/u.test(trimmed)) return false;
        if (/^\[[^\]]+:\s*[^\]]+\]$/.test(trimmed) && !/^\[(?:NOTICE|NOTE|MEMO|TO|FROM|SUBJECT|RE|ATTN|WARNING|PASSCODE|ACCESS|ERROR|TERMINAL)\b/i.test(trimmed)) return false;
        if (/^<\/?(?:details|summary|div|span|p|section|header|footer|aside)\b[^>]*>$/i.test(trimmed)) return false;
        if (/^<\/?(?:(?:[a-zA-Z0-9_-]+_)?(?:trace|dock|archive|status|stats|inventory|spine|feed|ledger|tracker|variables|hud|matrix|protocol|state|quest|log|chapter)|internal[-_]?states?|state:[a-zA-Z0-9_-]+)\b[^>]*>$/i.test(trimmed) && !/^<\/?(?:ship[-_]?log|captain[-_]?log|lab[-_]?notes?|field[-_]?notes?|journal[-_]?notes?)\b/i.test(trimmed)) return false;
      }
      return true;
    })
    .map((line) => line.replace(/ {2,}/g, " "))
    .join("\n")
    .trim();
}

function stableChoiceId(label: string, index: number): string {
  let hash = 0x811c9dc5;
  const source = `${index}\0${label}`;
  for (let offset = 0; offset < source.length; offset += 1) {
    hash ^= source.charCodeAt(offset);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `choice-${hash.toString(16).padStart(8, "0")}`;
}

const DIEGETIC_DOCUMENT_TAGS = new Set([
  "letter", "note", "notice", "email", "memo", "flyer", "poster", "receipt",
  "newspaper", "journal", "diary", "terminal", "phone", "sms", "text_message",
  "dossier", "scroll", "parchment", "plaque", "sign", "transcript", "document",
  "book", "page", "ship_log", "ship-log", "captain_log", "captain-log",
  "lab_notes", "lab-notes", "field_notes", "field-notes", "journal_notes", "journal-notes",
]);

/** Tags whose blocks are never treated as structured sidecars: panels and
 *  status cards (handled elsewhere), choices, images, speech and diegetic documents. */
const SIDECAR_EXEMPT_TAGS = new Set([
  "choice", "img", "pimg", "panel", "card", "details", "summary", "think", "thought",
  "status", "stats", "inventory", "hero", "world_voice", "tracker", "dialogue", "speech",
  "say", "line", "voice", "quote", "talk", "message",
  ...DIEGETIC_DOCUMENT_TAGS,
]);

/** Outer story/visual wrapper tags whose inner prose must never be dropped as a sidecar block. */
const NARRATIVE_WRAPPER_TAGS = new Set(["prose", "narrative", "story", "visuals"]);

const STRUCTURED_LINE_PATTERNS: readonly RegExp[] = [
  /^\s*[-*+]?\s*\[[ xX~-]\]\s/,                       // checklist item: - [x] Check: PASS
  /^\s*[-*+]?\s*\[(?:World|Lore|Canon|Fact|Secret|Major|Small|Unresolved|Resolved|Seed|Character|Event|Hold|Subtle|Overt|Decisive|Turn)\]\s+\S/i, // preset ledger/codex entry
  /^\s*\[[^\]\n]{1,120}\](\s*\([^)\n]*\))?\s*$/,        // bracketed heading: [I. Staging & Continuity]
  /^\s*[A-Za-z][A-Za-z0-9 &/'().-]{0,40}:\s*\S/,         // short "Key: value" line
  /^\s*"[^"\n]{1,60}"\s*:/,                             // JSON-style key
  /^\s*[{}\[\],]+\s*$/,                                // JSON structure
];

const TAG_ONLY_LINE = /^\s*<\/?[A-Za-z][\w:-]*(?:\s[^<>]*)?\/?>\s*$/;

function isStructuredLine(line: string): boolean {
  return STRUCTURED_LINE_PATTERNS.some((pattern) => pattern.test(line));
}

/** True when a block body is mostly metadata: at least two real lines, and at
 *  least 60% of them structured. Lines that are only tags are ignored, so a
 *  sidecar that nests other tags is judged on its content. */
export function isStructuredSidecarBody(body: string): boolean {
  const withoutStyle = body.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "\n");
  const lines = withoutStyle.split("\n").map((line) => line.trim()).filter((line) => line && !/^<\/?[A-Za-z][\w:-]*(?:\s[^<>]*)?\/?>$/.test(line));
  if (lines.length < 2) return false;
  const structured = lines.filter(isStructuredLine).length;
  return structured / lines.length >= 0.6;
}

/** Finds non-prose sidecar blocks (wardrobe, scene_cast, sola_hud, ...) that
 *  the tag list does not name, plus lines that are only a tag. Returns ranges
 *  in the original content. Prose wrapped in a tag is never returned. */
export function findStructuredSidecarRanges(content: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  for (const match of content.matchAll(/<([A-Za-z][\w:-]*)(\s[^<>]*)?>([\s\S]*?)<\/\1\s*>/g)) {
    const name = match[1]!.toLowerCase();
    if (SIDECAR_EXEMPT_TAGS.has(name) || NARRATIVE_WRAPPER_TAGS.has(name) || BUILTIN_HEURISTIC_TAGS.includes(name)) continue;
    if (!isStructuredSidecarBody(match[3] ?? "")) continue;
    ranges.push({ start: match.index, end: match.index + match[0].length });
  }
  let offset = 0;
  for (const line of content.split("\n")) {
    const match = TAG_ONLY_LINE.exec(line);
    const tag = /^\s*<\/?([A-Za-z][\w:-]*)/.exec(line)?.[1]?.toLowerCase();
    if (match && tag && !SIDECAR_EXEMPT_TAGS.has(tag) && tag !== "choice" && tag !== "img") {
      ranges.push({ start: offset, end: offset + line.length });
    }
    offset += line.length + 1;
  }
  return ranges;
}

const BEAT_MAX_CHARS = 220;
const BEAT_TRIGGER_CHARS = 240;
const ABBREVIATION_RE = /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Col|Lt|Gen|Sgt|Capt|Rev|vs|etc|e\.g|i\.e|p\.m|a\.m)$/i;
const ATTRIBUTION_START_RE = /^(?:he|she|they|it|we|you|i|said|asked|replied|whispered|murmured|muttered|answered|called|added|continued|noted|explained|snapped|sighed|laughed|smiled|frowned|nodded|shook)\b/i;

function isQuoteBeatLine(line: string): boolean {
  return /["“”«»]/.test(line) || /^[A-Z][\w' .-]{0,24}:\s+\S/.test(line);
}

function splitBalancedSentences(paragraph: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  let quoteOpen = false;
  let tagDepth = 0;

  for (let i = 0; i < paragraph.length; i += 1) {
    const ch = paragraph[i]!;
    if (ch === "<") {
      const tagEnd = paragraph.indexOf(">", i + 1);
      if (tagEnd > i) {
        const tagInner = paragraph.slice(i + 1, tagEnd);
        if (!tagInner.endsWith("/") && !/^\s*br\b/i.test(tagInner)) {
          if (/^\s*\//.test(tagInner)) tagDepth = Math.max(0, tagDepth - 1);
          else if (/^\s*[a-zA-Z]/.test(tagInner)) tagDepth += 1;
        }
        i = tagEnd;
        continue;
      }
    }
    if (ch === "“") { quoteOpen = true; continue; }
    if (ch === "”") { quoteOpen = false; continue; }
    if (ch === '"') { quoteOpen = !quoteOpen; continue; }
    if (tagDepth > 0 || quoteOpen) continue;
    if (ch !== "." && ch !== "!" && ch !== "?" && ch !== "…") continue;

    let end = i + 1;
    while (end < paragraph.length && /[.!?…"”’')\]]/.test(paragraph[end]!)) {
      if (paragraph[end] === '"') quoteOpen = false;
      end += 1;
    }

    if (ABBREVIATION_RE.test(paragraph.slice(start, i))) continue;
    if (ch === "." && /(?:^|\s)[A-Z]$/.test(paragraph.slice(start, i))) continue;

    let wsEnd = end;
    while (wsEnd < paragraph.length && /\s/.test(paragraph[wsEnd]!)) wsEnd += 1;
    if (wsEnd === end || wsEnd >= paragraph.length) continue;

    const beforeEnd = paragraph.slice(start, end);
    const rest = paragraph.slice(wsEnd);
    if (/[!?…"”]$/.test(beforeEnd.trimEnd())) {
      const nextToken = rest.match(/^(?:[A-Z][a-z]+\s+(?:said|asked|replied|whispered|murmured|muttered|answered|called|added|sighed|laughed|smiled|frowned|nodded)\b|[a-z]+)/);
      if (nextToken && (/^[a-z]/.test(nextToken[0]) || ATTRIBUTION_START_RE.test(nextToken[0]))) continue;
    }

    const piece = paragraph.slice(start, end).trim();
    if (piece) sentences.push(piece);
    start = wsEnd;
    i = wsEnd - 1;
  }

  const tail = paragraph.slice(start).trim();
  if (tail) sentences.push(tail);
  return sentences.length > 0 ? sentences : [paragraph.trim()];
}

function chunkSingleParagraph(paragraph: string): string[] {
  const quotePairs = paragraph.match(/(?:^|[\s(>])["“][^"”\n]{2,}["”]/g)?.length ?? 0;
  const hasActionToQuoteShift = quotePairs >= 1 && /[.!?]\s+(?:<[a-z]+(?:\s+[^>]*)?>)*["“][^"”\n]{2,}["”]/i.test(paragraph);
  if (paragraph.length <= BEAT_TRIGGER_CHARS && quotePairs < 2 && !hasActionToQuoteShift) return [paragraph];
  const sentences = splitBalancedSentences(paragraph);
  if (sentences.length <= 1) return [paragraph];

  const beats: string[] = [];
  let current = sentences[0]!;
  let currentSentenceCount = 1;

  for (let i = 1; i < sentences.length; i += 1) {
    const next = sentences[i]!;
    const currentHasQuote = /["“”]/.test(current);
    const nextHasQuote = /["“”]/.test(next);
    const combinedLength = current.length + 1 + next.length;
    const shouldSplitForSpeakerShift =
      (!currentHasQuote && /^(?:<[a-z]+(?:\s+[^>]*)?>)*["“]/i.test(next) && current.length >= 24 && next.length >= 8) ||
      (currentHasQuote !== nextHasQuote && (current.length >= 65 || next.length >= 65)) ||
      (currentHasQuote && nextHasQuote && current.length >= 50);

    if (combinedLength > BEAT_MAX_CHARS || shouldSplitForSpeakerShift || (currentSentenceCount >= 2 && current.length >= 130)) {
      beats.push(current);
      current = next;
      currentSentenceCount = 1;
    } else {
      current = `${current} ${next}`;
      currentSentenceCount += 1;
    }
  }
  beats.push(current);

  if (beats.length > 1) {
    const last = beats[beats.length - 1]!;
    const prev = beats[beats.length - 2]!;
    if (last.length < 38 && !/["“”]/.test(last) && prev.length + 1 + last.length <= 275) {
      beats.splice(beats.length - 2, 2, `${prev} ${last}`);
    }
  }
  return beats;
}

function segmentBeatTexts(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const lines = trimmed.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length <= 1) return chunkSingleParagraph(trimmed);

  const hasBeatStructure = lines.some(isQuoteBeatLine) || trimmed.length >= BEAT_TRIGGER_CHARS;
  if (!hasBeatStructure) return [trimmed];

  const beats: string[] = [];
  let buffer = "";
  for (const line of lines) {
    for (const sub of chunkSingleParagraph(line)) {
      const subIsDialogue = isQuoteBeatLine(sub);
      if (!buffer) {
        if (subIsDialogue) beats.push(sub);
        else buffer = sub;
        continue;
      }
      if (subIsDialogue || isQuoteBeatLine(buffer) || buffer.length + 1 + sub.length > 180) {
        beats.push(buffer);
        if (subIsDialogue) {
          beats.push(sub);
          buffer = "";
        } else {
          buffer = sub;
        }
      } else {
        buffer = `${buffer}\n${sub}`;
      }
    }
  }
  if (buffer) beats.push(buffer);
  return beats.length > 0 ? beats : [trimmed];
}

const DYNAMIC_METADATA_TAG_SOURCE =
  "(?:[a-zA-Z0-9_-]+_)?(?:trace|dock|archive|status|stats|inventory|spine|feed|ledger|tracker|variables|metadata|params|memory|context|audit|matrix|protocol|analysis|scratchpad|hud|state|system|ooc|notes|log|reflection|reasoning|pre_response|inner_monologue|true_thoughts?|true-thoughts?|world_info|quest|chapter)|internal[-_]?states?|state:[a-zA-Z0-9_-]+";

type MatchedXmlTagRange = { start: number; end: number; tagName?: string; isBoundaryClose?: boolean };

/**
 * Matches XML-style blocks where opening and closing tag names match (balanced
 * innermost-first per lowercase tag name), plus self-closing `<tag ... />`.
 * A line-leading `<prose>` boundary closes any still-open pre-prose metadata
 * block right before `<prose>` so unclosed COT/meta tags never swallow story prose.
 */
function findBalancedXmlTagRanges(
  content: string,
  tagNamePatternSource: string,
  options: { respectProseBoundary?: boolean } = {},
): MatchedXmlTagRange[] {
  const respectProse = options.respectProseBoundary === true;
  const prosePart = respectProse ? "|^[ \\t]*<(\\/?)(prose)\\b([^>]*)>" : "";
  const tokenRegex = new RegExp(`<(\\/?)(${tagNamePatternSource})\\b([^>]*)>${prosePart}`, "gim");
  const stacks = new Map<string, number[]>();
  const ranges: MatchedXmlTagRange[] = [];

  for (const match of content.matchAll(tokenRegex)) {
    const rawIndex = match.index ?? 0;
    const end = rawIndex + match[0].length;
    const isProse = respectProse && match[5] !== undefined;
    const ltOffset = isProse ? match[0].indexOf("<") : 0;
    const start = rawIndex + ltOffset;
    const isClosing = (isProse ? match[4] : match[1]) === "/";
    const rawTag = isProse ? match[5]! : match[2]!;
    const attrs = (isProse ? match[6] : match[3]) ?? "";
    const key = rawTag.toLowerCase();
    const selfClosing = !isClosing && /\/\s*$/.test(attrs.trimEnd());

    if (isProse) {
      if (!isClosing && !selfClosing) {
        for (const openerStarts of stacks.values()) {
          for (const openerStart of openerStarts) {
            ranges.push({ start: openerStart, end: start, isBoundaryClose: true });
          }
        }
      }
      stacks.clear();
      continue;
    }

    if (selfClosing) {
      ranges.push({ start, end, tagName: key });
      continue;
    }

    if (!isClosing) {
      let list = stacks.get(key);
      if (!list) {
        list = [];
        stacks.set(key, list);
      }
      list.push(start);
    } else {
      const list = stacks.get(key);
      if (list && list.length > 0) {
        ranges.push({ start: list.pop()!, end, tagName: key });
      }
    }
  }

  return ranges;
}

export function prepareNarrative(content: string, options: PrepareNarrativeOptions = {}): PreparedNarrative {
  content = content.replace(/\r\n?/g, "\n");
  if (!/[\u2801-\u28FF]/.test(content)) content = content.replace(/\u2800/g, " ");
  content = content.replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, " ");
  const smartProseFilter = options.smartProseFilter !== false;
  const smartDialogueExtraction = options.smartDialogueExtraction !== false;
  const smartBeatSegmentation = options.smartBeatSegmentation !== false;

  // Resolve <fate odds="50" roll="34"><pass>...</pass><fail>...</fail></fate> deterministically before paragraphing.
  const rawFateOutcomes: Array<{
    start: number;
    odds: number;
    roll: number;
    passed: boolean;
    label?: string;
    die?: string;
    dc?: number;
    modifier?: number;
    total?: number;
    tier?: FateOutcome["tier"];
    source?: FateOutcome["source"];
    note?: string;
  }> = [];
  if (/<fate\b/i.test(content)) {
    let shift = 0;
    content = content.replace(/<fate\b([^>]*)>([\s\S]*?)<\/fate\s*>/gi, (full, attrSrc: string, body: string, offset: number) => {
      const attrs = parseAttributes(attrSrc);
      const parsedOdds = Number.parseInt(attrs.odds ?? "50", 10);
      const odds = Number.isFinite(parsedOdds) ? Math.max(0, Math.min(100, parsedOdds)) : 50;
      let roll: number;
      if (attrs.roll !== undefined && Number.isFinite(Number.parseInt(attrs.roll, 10))) {
        roll = Math.max(0, Math.min(100, Number.parseInt(attrs.roll, 10)));
      } else {
        let hash = 0x811c9dc5;
        for (let i = 0; i < full.length; i += 1) {
          hash ^= full.charCodeAt(i);
          hash = Math.imul(hash, 0x01000193) >>> 0;
        }
        roll = hash % 100;
      }
      const passed = roll < odds;
      const passMatch = /<pass\b[^>]*>([\s\S]*?)<\/pass\s*>/i.exec(body);
      const failMatch = /<fail\b[^>]*>([\s\S]*?)<\/fail\s*>/i.exec(body);
      const chosen = (passed ? passMatch?.[1] : failMatch?.[1]) ?? body;
      const out = chosen.trim();
      if (rawFateOutcomes.length < 16) {
        rawFateOutcomes.push({ start: Math.max(0, offset + shift), odds, roll, passed });
      }
      shift += out.length - full.length;
      return out;
    });
  }

  // Extract inline Vexa lore definitions (`[[vexa_lore term="..."]]Definition[[/vexa_lore]]`),
  // replacing each marker with just its visible term so prose stays natural and clickable.
  const sageInsights: SageInsight[] = [];
  const seenSagePhrases = new Set<string>();
  const addSageInsight = (tag: "World" | "Character", rawPhrase: string, rawTitle: string, rawInsight: string) => {
    const phrase = rawPhrase.replace(/<[^>]+>/g, "").trim().slice(0, 160);
    const title = rawTitle.replace(/<[^>]+>/g, "").trim().slice(0, 160);
    const insight = rawInsight.replace(/<[^>]+>/g, "").trim().slice(0, 1000);
    if (!phrase || !title || !insight || seenSagePhrases.has(phrase.toLowerCase()) || sageInsights.length >= 24) return;
    seenSagePhrases.add(phrase.toLowerCase());
    sageInsights.push({ tag, phrase, title, insight });
  };
  if (/vexa_lore\b/i.test(content)) {
    content = content.replace(
      /(?:\[\[|<)vexa_lore\b([^\]>]*)(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/vexa_lore\s*(?:\]\]|>)/gi,
      (_full, attrSrc: string, body: string) => {
        const attrs = parseAttributes(attrSrc);
        const term = (attrs.term || attrs.title || attrs.word || "").trim();
        const definition = body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        if (term && definition) addSageInsight("World", term, term, definition);
        return term || "";
      },
    );
  }
  if (/<gloss\b/i.test(content)) {
    content = content.replace(
      /<gloss\b[^>]*>([\s\S]*?)<\/gloss\s*>/gi,
      (_full, body: string) => {
        const pipeIdx = body.indexOf("|");
        if (pipeIdx === -1) return body.replace(/<[^>]+>/g, "").trim();
        const term = body.slice(0, pipeIdx).replace(/<[^>]+>/g, "").trim();
        const definition = body.slice(pipeIdx + 1).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        if (term && definition) {
          addSageInsight("World", term, term, definition);
          return term;
        }
        return term || body.replace(/<[^>]+>/g, "").trim();
      },
    );
  }

  let controls = presetControlBlocks(content);
  const dateline = smartProseFilter ? presetDateline(controls.publicSource) : undefined;
  const detected = extractDetectedSceneMetadata(controls.publicSource);
  const detectedSceneMetadata = dateline ? { date: dateline.date, time: dateline.time, ...detected } : detected;
  const structuredHints = extractStructuredTurnHints(controls.publicSource, detectedSceneMetadata);

  // Extract @True Thoughts (<true_thoughts>) and Vexa mid-prose Mind-Peeks (`[[vexa_peek]]`)
  // for optional Mind-Peek pill, while keeping them strictly hidden from prose, hints, and planner.
  const rawThoughtPeeks: Array<{ start: number; character: string; color?: string; text: string }> = [];
  const vexaHiddenRanges: Array<{ start: number; end: number }> = [];
  for (const match of controls.publicSource.matchAll(/<true[-_]?thoughts?\b([^>]*)>([\s\S]*?)<\/true[-_]?thoughts?\s*>/gi)) {
    const attrs = parseAttributes(match[1] ?? "");
    const character = (attrs.character || attrs.speaker || attrs.name || "Character").trim().slice(0, 120);
    const rawColor = (attrs.color ?? "").trim();
    const color = rawColor && SAFE_COLOR_VALUE_RE.test(rawColor) ? rawColor.slice(0, 32) : resolveVexaColorHex(rawColor);
    const text = (match[2] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 2000);
    if (text && rawThoughtPeeks.length < 32) {
      rawThoughtPeeks.push({ start: match.index ?? 0, character, ...(color ? { color } : {}), text });
    }
  }
  for (const match of controls.publicSource.matchAll(/(?:\[\[|<)vexa_peek\b([^\]>]*)(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/vexa_peek\s*(?:\]\]|>)/gi)) {
    const mStart = match.index ?? 0;
    vexaHiddenRanges.push({ start: mStart, end: mStart + match[0].length });
    const attrs = parseAttributes(match[1] ?? "");
    const character = (attrs.character || attrs.speaker || attrs.name || "Character").trim().slice(0, 120);
    const rawColor = (attrs.color ?? "").trim();
    const color = resolveVexaColorHex(rawColor) ?? (rawColor && SAFE_COLOR_VALUE_RE.test(rawColor) ? rawColor.slice(0, 32) : undefined);
    const text = (match[2] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 2000);
    if (text && rawThoughtPeeks.length < 32) {
      rawThoughtPeeks.push({ start: mStart, character, ...(color ? { color } : {}), text });
    }
  }

  // Extract Vexa surfaced rolls (`[[vexa_roll ...]]note[[/vexa_roll]]` or self-closing `[[vexa_roll ...]]`)
  const VALID_ROLL_TIERS = new Set<NonNullable<FateOutcome["tier"]>>([
    "crit_success", "success", "near_miss", "failure", "crit_failure",
  ]);
  for (const match of controls.publicSource.matchAll(/(?:\[\[|<)vexa_roll\b([^\]>]*?)(?:\s*\/?(?:\]\]|>)(?:([\s\S]*?)(?:\[\[|<)\/vexa_roll\s*(?:\]\]|>))?)/gi)) {
    const mStart = match.index ?? 0;
    vexaHiddenRanges.push({ start: mStart, end: mStart + match[0].length });
    if (rawFateOutcomes.length >= 16) continue;
    const attrs = parseAttributes(match[1] ?? "");
    const parsedRoll = Number.parseInt(attrs.roll ?? "", 10);
    const roll = Number.isFinite(parsedRoll) ? Math.max(0, Math.min(100, parsedRoll)) : 0;
    const parsedMod = attrs.mod !== undefined ? Number.parseInt(attrs.mod, 10) : (attrs.modifier !== undefined ? Number.parseInt(attrs.modifier, 10) : NaN);
    const modifier = Number.isFinite(parsedMod) ? Math.max(-100, Math.min(100, parsedMod)) : undefined;
    const parsedDc = attrs.dc !== undefined ? Number.parseInt(attrs.dc, 10) : NaN;
    const dc = Number.isFinite(parsedDc) ? Math.max(-100, Math.min(200, parsedDc)) : undefined;
    const parsedTotal = attrs.total !== undefined ? Number.parseInt(attrs.total, 10) : NaN;
    const total = Number.isFinite(parsedTotal) ? Math.max(-200, Math.min(400, parsedTotal)) : (roll + (modifier ?? 0));
    const die = (attrs.die || "d20").trim().slice(0, 16);
    const rawTier = (attrs.tier ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_") as NonNullable<FateOutcome["tier"]>;
    const tier = VALID_ROLL_TIERS.has(rawTier) ? rawTier : undefined;
    const rawPassed = (attrs.passed ?? "").trim().toLowerCase();
    const passed = rawPassed === "true" || rawPassed === "pass" || rawPassed === "yes"
      ? true
      : rawPassed === "false" || rawPassed === "fail" || rawPassed === "no"
        ? false
        : tier
          ? tier === "crit_success" || tier === "success"
          : dc !== undefined
            ? total >= dc
            : roll >= 10;
    const parsedOdds = attrs.odds !== undefined ? Number.parseInt(attrs.odds, 10) : NaN;
    const odds = Number.isFinite(parsedOdds)
      ? Math.max(0, Math.min(100, parsedOdds))
      : dc !== undefined && /d20/i.test(die)
        ? Math.max(5, Math.min(95, (21 - dc + (modifier ?? 0)) * 5))
        : 50;
    const label = (attrs.label || attrs.check || (attrs.type === "world" ? "World Sim" : "Skill Check")).trim().slice(0, 120);
    const note = (match[2] ?? attrs.note ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240);
    rawFateOutcomes.push({
      start: mStart,
      odds,
      roll,
      passed,
      label,
      die,
      ...(dc !== undefined ? { dc } : {}),
      ...(modifier !== undefined ? { modifier } : {}),
      total,
      ...(tier ? { tier } : {}),
      source: "vexa_roll",
      ...(note ? { note } : {}),
    });
  }

  // Extract optional <director_cue ... /> and Vexa [[director_cue ...]] beat hints before masking.
  const rawDirectorCues: Array<{ start: number; shot?: string; mood?: string; sfx?: string }> = [];
  for (const match of controls.publicSource.matchAll(/<director[-_]?cue\b([^>]*)(?:\/>|>[\s\S]*?<\/director[-_]?cue\s*>)/gi)) {
    const attrs = parseAttributes(match[1] ?? "");
    const shot = attrs.shot?.trim().slice(0, 80);
    const mood = attrs.mood?.trim().slice(0, 80);
    const sfx = attrs.sfx?.trim().slice(0, 80);
    if ((shot || mood || sfx) && rawDirectorCues.length < 16) {
      rawDirectorCues.push({ start: match.index ?? 0, ...(shot ? { shot } : {}), ...(mood ? { mood } : {}), ...(sfx ? { sfx } : {}) });
    }
  }
  for (const match of controls.publicSource.matchAll(/\[\[director[-_]?cue\b([^\]]*?)\s*\/?\]\](?:[\s\S]*?\[\[\/director[-_]?cue\s*\]\])?/gi)) {
    const mStart = match.index ?? 0;
    vexaHiddenRanges.push({ start: mStart, end: mStart + match[0].length });
    const attrs = parseAttributes(match[1] ?? "");
    const shot = attrs.shot?.trim().slice(0, 80);
    const mood = attrs.mood?.trim().slice(0, 80);
    const sfx = attrs.sfx?.trim().slice(0, 80);
    if ((shot || mood || sfx) && rawDirectorCues.length < 16) {
      rawDirectorCues.push({ start: mStart, ...(shot ? { shot } : {}), ...(mood ? { mood } : {}), ...(sfx ? { sfx } : {}) });
    }
  }

  // Extract Vexa Reader Choices (`[[vexa_choices]]...[[/vexa_choices]]`) before masking.
  const vexaChoices: RawChoice[] = [];
  for (const match of controls.publicSource.matchAll(/(?:\[\[|<)vexa_choices\b[^\]>]*(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/vexa_choices\s*(?:\]\]|>)/gi)) {
    const mStart = match.index ?? 0;
    vexaHiddenRanges.push({ start: mStart, end: mStart + match[0].length });
    const body = match[1] ?? "";
    const choiceMatches = [...body.matchAll(/(?:\[\[|<)vexa_choice\b([^\]>]*)(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/vexa_choice\s*(?:\]\]|>)/gi)];
    if (choiceMatches.length > 0) {
      for (const cm of choiceMatches) {
        if (vexaChoices.length >= 8) break;
        const attrs = parseAttributes(cm[1] ?? "");
        const action = (cm[2] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        if (!action) continue;
        const tag = (attrs.tag || attrs.kind || "").trim().slice(0, 32);
        const label = (tag ? `[${tag}] — ${action}` : action).slice(0, 160);
        vexaChoices.push({ label, submission: action.slice(0, 1500) });
      }
    } else {
      for (const rawLine of body.split(/\r?\n/)) {
        if (vexaChoices.length >= 8) break;
        const cleaned = cleanChoiceLine(rawLine.replace(/<[^>]+>/g, ""));
        if (cleaned) vexaChoices.push({ label: cleaned.slice(0, 160), submission: cleaned.slice(0, 1500) });
      }
    }
  }

  // Extract public <meanwhile> and optional [[vexa_meanwhile]] cutaway postcards (strictly never reading secret offscreen_agendas).
  const meanwhileCutaways: MeanwhileCutaway[] = [];
  const pushMeanwhile = (kindRaw: string | undefined, subjectRaw: string | undefined, textRaw: string | undefined, locationRaw?: string) => {
    if (meanwhileCutaways.length >= 12) return;
    const subject = (subjectRaw ?? "").replace(/<[^>]+>/g, "").trim().slice(0, 120);
    const text = (textRaw ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 600);
    if (!subject || !text || /^(?:none|∅|n\/a)$/i.test(subject) || /^(?:none|∅|n\/a)$/i.test(text)) return;
    const kind: MeanwhileCutaway["kind"] = /^event$/i.test((kindRaw ?? "").trim()) ? "Event" : "Character";
    const location = locationRaw?.replace(/<[^>]+>/g, "").trim().slice(0, 120);
    if (meanwhileCutaways.some((c) => c.subject.toLowerCase() === subject.toLowerCase() && c.text === text)) return;
    meanwhileCutaways.push({ kind, subject, ...(location ? { location } : {}), text });
  };
  for (const match of controls.publicSource.matchAll(/<meanwhile\b[^>]*>([\s\S]*?)<\/meanwhile\s*>/gi)) {
    const body = (match[1] ?? "").replace(/<\/?(?:summary|details)\b[^>]*>/gi, "\n");
    for (const rawLine of body.split(/\r?\n/)) {
      const m = /^(?:[-*+•]\s*)?\[(Character|Event)\]\s*([^:\n]+?)\s*:\s*(.+)$/i.exec(rawLine.trim());
      if (m) pushMeanwhile(m[1], m[2], m[3]);
    }
  }
  for (const match of controls.publicSource.matchAll(/(?:\[\[|<)vexa_meanwhile\b[^\]>]*(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/vexa_meanwhile\s*(?:\]\]|>)/gi)) {
    const mStart = match.index ?? 0;
    vexaHiddenRanges.push({ start: mStart, end: mStart + match[0].length });
    const body = match[1] ?? "";
    const cutMatches = [...body.matchAll(/(?:\[\[|<)vexa_cutaway\b([^\]>]*)(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/vexa_cutaway\s*(?:\]\]|>)/gi)];
    if (cutMatches.length > 0) {
      for (const cm of cutMatches) {
        const attrs = parseAttributes(cm[1] ?? "");
        pushMeanwhile(attrs.kind, attrs.subject || attrs.character || attrs.title, cm[2], attrs.location || attrs.loc);
      }
    } else {
      for (const rawLine of body.split(/\r?\n/)) {
        const m = /^(?:[-*+•]\s*)?\[(Character|Event)\]\s*([^:\n]+?)\s*:\s*(.+)$/i.exec(rawLine.trim());
        if (m) pushMeanwhile(m[1], m[2], m[3]);
      }
    }
  }

  // Capture inline tone-tagged dialogue quotes from raw source before tag normalization so we can emit zero-LLM TTS speechDirections.
  const rawInlineToneCues: Array<{ quote: string; event: SpeechDirection["event"] }> = [];
  const INLINE_TONE_TO_SPEECH: Record<string, SpeechDirection["event"]> = {
    whisper: "whispers",
    whispering: "whispers",
    quiet: "whispers",
    tremble: "trembling",
    trembling: "trembling",
    anxious: "trembling",
    bite: "bitterly",
    angry: "bitterly",
    shout: "shout",
    crying: "whimper",
    hurt: "whimper",
    excited: "excited",
    heavy: "serious",
    stretch: "softly",
  };
  const vexaColorsPat = Object.keys(VEXA_PALETTE_HEX).join("|");
  const vexaToneRe = new RegExp(`\\[\\[(?:${vexaColorsPat}):([a-zA-Z_-]+)\\]\\]([\\s\\S]*?)\\[\\[\\/(?:${vexaColorsPat})(?::\\1)?\\]\\]`, "gi");
  for (const tm of controls.publicSource.matchAll(vexaToneRe)) {
    const ev = INLINE_TONE_TO_SPEECH[(tm[1] ?? "").toLowerCase()];
    const cleanQuote = prepareSpeechText(tm[2] ?? "").replace(/^["']+|["']+$/g, "").trim();
    if (ev && cleanQuote.length >= 3 && rawInlineToneCues.length < 24) {
      rawInlineToneCues.push({ quote: cleanQuote.slice(0, 140), event: ev });
    }
  }
  for (const tm of controls.publicSource.matchAll(/<(whispering|quiet|trembling|angry|excited|crying|anxious|hurt|shout)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
    const ev = INLINE_TONE_TO_SPEECH[(tm[1] ?? "").toLowerCase()];
    const cleanQuote = prepareSpeechText(tm[2] ?? "").replace(/^["']+|["']+$/g, "").trim();
    if (ev && cleanQuote.length >= 3 && rawInlineToneCues.length < 24) {
      rawInlineToneCues.push({ quote: cleanQuote.slice(0, 140), event: ev });
    }
  }

  // Extract @Sage inline lore insights (- [World|Character] Phrase | Title | Insight) before <sage> blocks are hidden.
  for (const match of controls.publicSource.matchAll(/^[ \t]*<sage(?:\s[^<>]*)?>([\s\S]*?)<\/sage[ \t]*>[ \t]*(?=\n|$)/gim)) {
    const body = (match[1] ?? "").replace(/<\/?(?:summary|details)\b[^>]*>/gi, "\n");
    for (const rawLine of body.split(/\r?\n/)) {
      const m = /^(?:[-*+]\s*)?\[(World|Character)\]\s*([^|\n]+?)\s*\|\s*([^|\n]+?)\s*\|\s*(.+)$/i.exec(rawLine.trim());
      if (!m) continue;
      const tag = m[1]!.toLowerCase() === "character" ? "Character" : "World";
      addSageInsight(tag, m[2]!, m[3]!, m[4]!);
      if (sageInsights.length >= 24) break;
    }
    if (sageInsights.length >= 24) break;
  }

  // 1. Extract custom preset dialogue/thought tags before masking/tag-stripping
  const extractedSpeakers = new Map<string, string>();
  if (smartDialogueExtraction) {
    const unwrapTag = (_match: string, prefix: string | undefined, tagKind: string, attrSource: string, body: string) => {
      const speakerMatch = attrSource.match(/(?:speaker|name|character)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const speaker = (speakerMatch ? speakerMatch[1] ?? speakerMatch[2] ?? speakerMatch[3] ?? "" : "").trim();
      const kindLower = tagKind.toLowerCase();
      if (kindLower.includes("true_thought") || kindLower.includes("true-thought")) {
        // <true_thoughts> are private character internal monologues from presets, hidden from user dialogue
        return _match;
      }
      const isCustomTag = Boolean(prefix) || (kindLower !== "thought" && kindLower !== "think") || Boolean(speaker);
      if (!isCustomTag) {
        // Plain untagged <thought> without speaker attribute is LLM internal chain-of-thought; leave for heuristic stripping
        return _match;
      }
      const cleanBody = body.trim();
      if (cleanBody) {
        for (const line of cleanBody.split(/\r?\n\s*\r?\n/)) {
          const trimmedLine = line.trim();
          if (trimmedLine && speaker) extractedSpeakers.set(trimmedLine, speaker);
        }
        return `\n\n${cleanBody}\n\n`;
      }
      return "\n\n";
    };

    // Protect the original slots so filtering does not renumber later source blocks.
    const unwrapDialogue = (source: string) => source.replace(
      /<(([a-zA-Z0-9_-]+_)?(dialogue|dialog|speech|thought|think|line|say|speak|voice|quote|talk|message))\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi,
      (match, _fullTag: string, prefix: string | undefined, tagKind: string, attrSource: string, body: string) => {
        if (/^[ \t]*<prose\b/im.test(body)) return match;
        return unwrapTag(match, prefix, tagKind, attrSource, body);
      }
    ).replace(
      /<([a-zA-Z0-9_-]+)\b([^>]*\b(?:speaker|character)\s*=[^>]*)>([\s\S]*?)<\/\1\s*>/gi,
      (match, tagName: string, attrSource: string, body: string) => {
        if (/^[ \t]*<prose\b/im.test(body)) return match;
        return unwrapTag(match, undefined, tagName, attrSource, body);
      }
    );
    let previousEnd = 0;
    const parts: string[] = [];
    for (const range of [...controls.ranges].sort((a, b) => a.start - b.start)) {
      if (range.end <= previousEnd) continue;
      if (range.start > previousEnd) parts.push(unwrapDialogue(content.slice(previousEnd, range.start)));
      parts.push(content.slice(Math.max(previousEnd, range.start), range.end));
      previousEnd = range.end;
    }
    parts.push(unwrapDialogue(content.slice(previousEnd)));
    const unwrapped = parts.join("");
    if (unwrapped !== content) controls = presetControlBlocks(unwrapped);
    content = unwrapped;
  }

  const basePanelSpans: PanelSpan[] = extractPanelSpans(controls.publicSource);
  const vexaPropSpans: PanelSpan[] = extractVexaPropSpans(controls.publicSource);
  const midProseGfxSpans: PanelSpan[] = extractMidProseGfxSpans(controls.publicSource);
  const spans: PanelSpan[] = [...midProseGfxSpans, ...vexaPropSpans];
  for (const candidate of basePanelSpans) {
    if (!spans.some((existing) => existing.start < candidate.end && candidate.start < existing.end)) {
      spans.push(candidate);
    }
  }
  const currentDateline = dateline ? presetDateline(controls.publicSource) : undefined;
  const hidden: Array<{ start: number; end: number }> = [...controls.ranges, ...vexaHiddenRanges];
  if (currentDateline) hidden.push(currentDateline);

  // 2. Structural & pattern-based metadata masking if smartProseFilter is active
  if (smartProseFilter) {
    // Strip trailing GFX state sections (`<!-- GFX_START --> ... <!-- GFX_END -->` containing internal_states)
    // while keeping mid-prose GFX Engine visual cards intact inside `spans`.
    for (const match of content.matchAll(/(?:<!--\s*GFX[-_\s]*START\s*-->|\[GFX[-_\s]*START\]|<GFX[-_\s]*START\b[^>]*>)[\s\S]*?(?:<!--\s*GFX[-_\s]*END\s*-->|\[GFX[-_\s]*END\]|<\/GFX[-_\s]*START>|<\/GFX[-_\s]*END>|$)/gi)) {
      const mStart = match.index;
      const mEnd = mStart + match[0].length;
      const capturedAsCard = midProseGfxSpans.some((s) => s.start === mStart && s.end === mEnd);
      if (!capturedAsCard) hidden.push({ start: mStart, end: mEnd });
    }
    // Always hide standalone Vexa `[[internal_states]] ... [[/internal_states]]` blocks even without GFX comments.
    for (const match of content.matchAll(/\[\[internal[-_]?states?\b[^\]]*\]\][\s\S]*?(?:\[\[\/internal[-_]?states?\s*\]\]|$)/gi)) {
      hidden.push({ start: match.index, end: match.index + match[0].length });
    }
    for (const match of content.matchAll(/<!--[\s\S]*?-->/g)) {
      hidden.push({ start: match.index, end: match.index + match[0].length });
    }
    for (const match of content.matchAll(/<details\b[^>]*>[\s\S]*?<\/details>/gi)) {
      hidden.push({ start: match.index, end: match.index + match[0].length });
    }
    for (const match of content.matchAll(/```(?:json|yaml|yml|state|meta|tracker|status)[\s\S]*?```/gi)) {
      hidden.push({ start: match.index, end: match.index + match[0].length });
    }
    for (const range of findBalancedXmlTagRanges(content, DYNAMIC_METADATA_TAG_SOURCE, { respectProseBoundary: true })) {
      if (range.tagName && DIEGETIC_DOCUMENT_TAGS.has(range.tagName)) continue;
      hidden.push({ start: range.start, end: range.end });
    }
    // Hide standalone <sage>...</sage> lore blocks without touching inline <sage:whisper> text-effect tags.
    for (const match of content.matchAll(/^[ \t]*<sage(?:\s[^<>]*)?>([\s\S]*?)<\/sage[ \t]*>[ \t]*(?=\n|$)/gim)) {
      hidden.push({ start: match.index!, end: match.index! + match[0].length });
    }
    for (const match of content.matchAll(/<cyoa\b[^>]*>[\s\S]*?<\/cyoa\s*>/gi)) {
      hidden.push({ start: match.index!, end: match.index! + match[0].length });
    }
    for (const match of content.matchAll(/<director[-_]?cue\b[^>]*(?:\/>|>[\s\S]*?<\/director[-_]?cue\s*>)/gi)) {
      hidden.push({ start: match.index!, end: match.index! + match[0].length });
    }
  }

  if (smartProseFilter) {
    for (const range of findStructuredSidecarRanges(maskPanelSpans(controls.publicSource, spans))) hidden.push(range);
  }

  const effectiveIgnoredTags = Array.from(new Set([
    ...BUILTIN_HEURISTIC_TAGS,
    ...(options.ignoredTags ?? [])
  ]));

  for (const raw of effectiveIgnoredTags) {
    const tag = raw.trim().replace(/^[<\[]|[>\]]$/g, "").replace(/^\//, "");
    if (!tag) continue;
    const name = escapeRegExp(tag);
    const balancedXml = findBalancedXmlTagRanges(controls.publicSource, name, {
      respectProseBoundary: tag.toLowerCase() !== "prose",
    });
    const tagRanges: MatchedXmlTagRange[] = [...balancedXml];
    const standaloneAndBracket = new RegExp(
      `<\\/?${name}\\b[^>]*>|\\[\\[${name}\\b[^\\]]*\\]\\][\\s\\S]*?\\[\\[\\/${name}\\]\\]|\\[\\[\\/?${name}\\b[^\\]]*\\]\\]|\\[${name}\\b[^\\]]*\\][\\s\\S]*?\\[\\/${name}\\]|\\[\\/?${name}\\b[^\\]]*\\]`,
      "gi"
    );
    for (const match of controls.publicSource.matchAll(standaloneAndBracket)) {
      const mStart = match.index ?? 0;
      const mEnd = mStart + match[0].length;
      if (balancedXml.some((r) => mStart >= r.start && mEnd <= r.end)) continue;
      tagRanges.push({ start: mStart, end: mEnd });
    }
    for (const range of tagRanges) {
      hidden.push({ start: range.start, end: range.end });
      const nestedCards = spans.filter((span) => span.start < range.end && range.start < span.end);
      for (const card of nestedCards) spans.splice(spans.indexOf(card), 1);
      // Reasoning/private metadata is not a status-card source.
      const isNestedInsideBalanced = balancedXml.some(
        (other) => other !== range && !other.isBoundaryClose && other.start <= range.start && other.end >= range.end
      );
      const rawSlice = controls.publicSource.slice(range.start, range.end);
      if (!range.isBoundaryClose && !isNestedInsideBalanced && /^(?:status|stats|inventory|hero|world_voice|tracker)$/i.test(tag)
        && rawSlice.length < MAX_PANEL_HTML / 6 && spans.length < MAX_PANELS) {
        spans.push({
          start: range.start,
          end: range.end,
          html: nestedCards.length ? nestedCards.map((card) => card.html).join("\n") : `<pre>${escapePanelText(rawSlice)}</pre>`,
          title: tag,
          followKey: `tag:${tag.toLowerCase()}`,
          kind: "status_card",
        });
      }
    }
  }
  // Multiple entities using the same marker cannot safely share a following pin.
  for (const span of spans) if (span.followKey && spans.filter((other) => other.followKey === span.followKey).length > 1) {
    const key = span.followKey;
    for (const other of spans) if (other.followKey === key) delete other.followKey;
  }
  let total = 0;
  const retained = spans.filter((span) => { if (span.html.length > MAX_PANEL_HTML || total + span.html.length > MAX_PANEL_TOTAL) return false; total += span.html.length; return true; });
  spans.splice(0, spans.length, ...retained);
  const masked = maskPanelSpans(content, [...spans, ...hidden]);
  const paragraphs: Paragraph[] = [];
  const rawChoices: RawChoice[] = [];
  const paragraphEnds: number[] = [];
  let offset = 0;
  for (const block of splitBlocks(content)) {
    const start = content.indexOf(block.text, offset);
    offset = start + block.text.length;
    const extracted = extractChoices(masked.slice(start, offset));
    rawChoices.push(...extracted.choices);
    const text = cleanNarrativeBlock(stripIgnoredTags(extracted.text, effectiveIgnoredTags), smartProseFilter);
    if (text) {
      const beats = smartBeatSegmentation ? segmentBeatTexts(text) : [text];
      const blockSpan = Math.max(1, offset - start);
      for (let i = 0; i < beats.length; i += 1) {
        const beat = beats[i]!;
        const beatEnd = i === beats.length - 1 ? offset : start + Math.max(1, Math.round(((i + 1) / beats.length) * blockSpan));
        paragraphs.push({ index: paragraphs.length, sourceIndex: block.sourceIndex, text: beat });
        paragraphEnds.push(beatEnd);
      }
    }
  }
  if (!paragraphs.length && spans.length) paragraphs.push({ index: 0, sourceIndex: 0, text: "A new panel is available in Panels." });

  const stripEdgeQuotes = (s: string) => s.trim().replace(/^["“”'‘’`«»]+|["“”'‘’`«»]+$/g, "").trim();
  const detectedSpeakers: DetectedSpeakerInfo[] = [];
  if (extractedSpeakers.size > 0) {
    for (const paragraph of paragraphs) {
      const normalizedPara = stripEdgeQuotes(paragraph.text);
      let matchedSpeaker = extractedSpeakers.get(paragraph.text) ?? (normalizedPara ? extractedSpeakers.get(normalizedPara) : undefined);
      if (!matchedSpeaker) {
        for (const [dialogueText, speaker] of extractedSpeakers.entries()) {
          const normalizedDialogue = stripEdgeQuotes(dialogueText);
          if (
            paragraph.text === dialogueText ||
            (normalizedPara.length > 0 && normalizedPara === normalizedDialogue) ||
            (dialogueText.length >= 12 && paragraph.text.includes(dialogueText)) ||
            (paragraph.text.length >= 3 && dialogueText.includes(paragraph.text))
          ) {
            matchedSpeaker = speaker;
            break;
          }
        }
      }
      if (matchedSpeaker) {
        detectedSpeakers.push({
          paragraphIndex: paragraph.index,
          speaker: matchedSpeaker,
        });
      }
    }
  }

  const panels = spans.sort((a, b) => a.start - b.start).slice(0, MAX_PANELS).map((span, index): PanelArtifact => ({
    id: `panel-${index}-${panelHash(span.html)}`,
    title: span.title,
    html: span.html,
    paragraphIndex: Math.min(Math.max(0, paragraphs.length - 1), paragraphEnds.filter((end) => end <= span.start).length),
    ...(span.followKey ? { followKey: span.followKey } : {}),
    ...(span.kind ? { kind: span.kind } : {}),
    ...(span.preset ? { preset: span.preset } : {}),
    ...(span.plainTextExcerpt ? { plainTextExcerpt: span.plainTextExcerpt } : {}),
  }));
  const unlocksAfterParagraph = Math.max(0, paragraphs.length - 1);
  const usedIds = new Set<string>();
  const cyoaChoices: RawChoice[] = [];
  if (rawChoices.length === 0) {
    for (const match of controls.publicSource.matchAll(/<cyoa\b[^>]*>([\s\S]*?)<\/cyoa\s*>/gi)) {
      const body = (match[1] ?? "").replace(/<\/?(?:summary|details)\b[^>]*>/gi, "\n");
      for (const rawLine of body.split(/\r?\n/)) {
        const numbered = /^\s*\d+[.)]\s*(.+)$/.exec(rawLine.trim());
        if (!numbered) continue;
        const text = numbered[1]!.replace(/<[^>]+>/g, "").trim();
        if (!text) continue;
        const colonIdx = text.indexOf(":");
        const label = (colonIdx > 0 && colonIdx <= 80
          ? `${text.slice(0, colonIdx).trim()} — ${text.slice(colonIdx + 1).trim()}`
          : text).slice(0, 160);
        cyoaChoices.push({ label, submission: text.slice(0, 1500) });
        if (cyoaChoices.length >= 8) break;
      }
      if (cyoaChoices.length >= 8) break;
    }
  }
  const threadBearChoices: RawChoice[] = [];
  if (rawChoices.length === 0 && vexaChoices.length === 0 && /<(?:adventurecard|dndcard)\b/i.test(controls.publicSource)) {
    const pickXml = (block: string, tag: string) =>
      block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}\\s*>`, "i"))?.[1]
        ?.replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    for (const cardMatch of controls.publicSource.matchAll(/<(adventurecard|dndcard)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
      const cardBody = cardMatch[2] ?? "";
      for (const optMatch of cardBody.matchAll(/<opt\b[^>]*>([\s\S]*?)<\/opt\s*>/gi)) {
        if (threadBearChoices.length >= 8) break;
        const opt = optMatch[1] ?? "";
        const action = pickXml(opt, "action");
        if (!action) continue;
        const align = pickXml(opt, "align");
        const stakes = pickXml(opt, "stakes");
        const skill = pickXml(opt, "skill");
        const difficulty = pickXml(opt, "difficulty");
        const prefix = skill && difficulty
          ? `[${skill} DC ${difficulty}] `
          : align
            ? `[${align.charAt(0).toUpperCase()}${align.slice(1).toLowerCase()}] `
            : "";
        const label = `${prefix}${action}`.slice(0, 160);
        const submission = (stakes ? `${action} — ${stakes}` : action).slice(0, 1500);
        threadBearChoices.push({ label, submission });
      }
      if (threadBearChoices.length >= 8) break;
    }
  }
  const selectedChoices = rawChoices.length
    ? rawChoices
    : vexaChoices.length
      ? vexaChoices
      : threadBearChoices.length
        ? threadBearChoices
        : cyoaChoices.length
          ? cyoaChoices
          : controls.oracle.flatMap(match => oracleChoices(match[1] ?? "")).slice(0, 8);
  const choices = selectedChoices.map((choice, index): Choice => {
    const baseId = choice.id || stableChoiceId(choice.label, index);
    let id = baseId;
    let suffix = 2;
    while (usedIds.has(id)) id = `${baseId}-${suffix++}`;
    usedIds.add(id);
    return { id, label: choice.label, submission: choice.submission, source: "authored", unlocksAfterParagraph };
  });
  const presetTelemetry = smartProseFilter
    ? extractPresetTelemetry(controls.publicSource, paragraphs.map((p) => p.text).join("\n"))
    : undefined;
  const mergedStructuredHints: StructuredTurnHints | undefined = (() => {
    if (!presetTelemetry) return structuredHints;
    const offSet = new Set(presetTelemetry.offSceneCharacters.map((n) => n.toLowerCase()));
    const npcs = [...(structuredHints?.presentNpcs ?? []).filter((n) => !offSet.has(n.toLowerCase()))];
    for (const c of presetTelemetry.onSceneCharacters) {
      if (!npcs.some((n) => n.toLowerCase() === c.name.toLowerCase())) npcs.push(c.name);
    }
    const items = [...(structuredHints?.inventoryItems ?? [])];
    for (const c of presetTelemetry.onSceneCharacters) {
      for (const item of c.inventoryItems) {
        if (!items.some((x) => x.toLowerCase() === item.toLowerCase())) items.push(item);
      }
    }
    const docs = structuredHints?.knownDocuments ?? [];
    const loc = structuredHints?.location;
    if (!loc && npcs.length === 0 && items.length === 0 && docs.length === 0) return undefined;
    return {
      ...(loc ? { location: loc } : {}),
      presentNpcs: npcs.slice(0, 24),
      inventoryItems: items.slice(0, 24),
      knownDocuments: docs,
    };
  })();

  const mapOffsetToParagraph = (pos: number): number =>
    Math.min(Math.max(0, paragraphs.length - 1), paragraphEnds.filter((end) => end <= pos).length);

  // Bridge Vexa end-of-turn `[[state:thoughts]]` into `thoughtPeeks` without duplicating mid-prose peeks.
  const vexaEntityColors = new Map<string, string>();
  for (const esMatch of controls.publicSource.matchAll(/(?:\[\[|<)state:entity_state\b[^\]>]*(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/state:entity_state\s*(?:\]\]|>)/gi)) {
    for (const entMatch of (esMatch[1] ?? "").matchAll(/(?:\[\[|<)ent_col\b[^\]>]*(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/ent_col\s*(?:\]\]|>)/gi)) {
      const entBody = entMatch[1] ?? "";
      const eName = entBody.match(/(?:\[\[|<)name\b[^\]>]*(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/name\s*(?:\]\]|>)/i)?.[1]?.trim();
      const eCol = entBody.match(/(?:\[\[|<)fontColor\b[^\]>]*(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/fontColor\s*(?:\]\]|>)/i)?.[1]?.trim();
      const hex = resolveVexaColorHex(eCol);
      if (eName && hex) vexaEntityColors.set(eName.toLowerCase(), hex);
    }
  }
  const peekedNamesLower = new Set(rawThoughtPeeks.map((p) => p.character.toLowerCase()));
  const thoughtPeeks: ThoughtPeek[] = rawThoughtPeeks.map((item) => ({
    paragraphIndex: mapOffsetToParagraph(item.start),
    character: item.character,
    ...(item.color ? { color: item.color } : {}),
    text: item.text,
  }));
  const pickVexaField = (block: string, field: string) =>
    block.match(new RegExp(`(?:\\[\\[|<)${field}\\b[^\\]>]*(?:\\]\\]|>)([\\s\\S]*?)(?:\\[\\[|<)\\/${field}\\s*(?:\\]\\]|>)`, "i"))?.[1]
      ?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  for (const thMatch of controls.publicSource.matchAll(/(?:\[\[|<)state:thoughts\b[^\]>]*(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/state:thoughts\s*(?:\]\]|>)/gi)) {
    for (const entMatch of (thMatch[1] ?? "").matchAll(/(?:\[\[|<)ent_think\b[^\]>]*(?:\]\]|>)([\s\S]*?)(?:\[\[|<)\/ent_think\s*(?:\]\]|>)/gi)) {
      if (thoughtPeeks.length >= 32) break;
      const body = entMatch[1] ?? "";
      const character = pickVexaField(body, "name")?.slice(0, 120);
      if (!character || peekedNamesLower.has(character.toLowerCase())) continue;
      const tQ2 = pickVexaField(body, "tQ2");
      const tQ3 = pickVexaField(body, "tQ3");
      const tQ5 = pickVexaField(body, "tQ5");
      const parts: string[] = [];
      if (tQ5 && !/^\[.*\]$/.test(tQ5)) parts.push(tQ5);
      if ((!tQ5 || tQ5.length < 36) && tQ2 && !/^\[.*\]$/.test(tQ2)) parts.push(`Feeling: ${tQ2}`);
      if ((!tQ5 || tQ5.length < 24) && tQ3 && !/^\[.*\]$/.test(tQ3)) parts.push(`Mind: ${tQ3}`);
      const text = parts.join(" — ").trim().slice(0, 2000);
      if (!text) continue;
      // Anchor to the last paragraph mentioning this character, else the final beat.
      const charLower = character.toLowerCase();
      const firstToken = charLower.split(/\s+/)[0] ?? charLower;
      let anchorIdx = Math.max(0, paragraphs.length - 1);
      for (let i = paragraphs.length - 1; i >= 0; i--) {
        const pLow = paragraphs[i]!.text.toLowerCase();
        if (pLow.includes(charLower) || (firstToken.length >= 3 && pLow.includes(firstToken))) {
          anchorIdx = i;
          break;
        }
      }
      const color = vexaEntityColors.get(charLower);
      peekedNamesLower.add(charLower);
      thoughtPeeks.push({
        paragraphIndex: anchorIdx,
        character,
        ...(color ? { color } : {}),
        text,
      });
    }
  }
  // Surface ThreadBear <sc-stella> and <stellaooc> commentary as a 🐻 Stella pill on the final beat.
  if (thoughtPeeks.length < 32 && /<(?:sc-stella|stellaooc)\b/i.test(controls.publicSource)) {
    const stellaNotes: string[] = [];
    const pushStella = (raw: string | undefined) => {
      if (!raw) return;
      const cleaned = raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (!cleaned || /^(?:none|∅|n\/a|-)$/i.test(cleaned)) return;
      if (!stellaNotes.some((n) => n.toLowerCase() === cleaned.toLowerCase())) {
        stellaNotes.push(cleaned);
      }
    };
    for (const scMatch of controls.publicSource.matchAll(/<sc-stella\b[^>]*>([\s\S]*?)<\/sc-stella\s*>/gi)) {
      pushStella(scMatch[1]);
    }
    for (const oocMatch of controls.publicSource.matchAll(/<stellaooc\b[^>]*>([\s\S]*?)<\/stellaooc\s*>/gi)) {
      pushStella(oocMatch[1]);
    }
    const stellaText = stellaNotes.join("\n\n").trim().slice(0, 2000);
    if (stellaText) {
      thoughtPeeks.push({
        paragraphIndex: Math.max(0, paragraphs.length - 1),
        character: "Stella",
        color: "#FF69B4",
        icon: "🐻",
        text: stellaText,
      });
    }
  }
  const fateOutcomes: FateOutcome[] = rawFateOutcomes.map((item) => ({
    paragraphIndex: mapOffsetToParagraph(item.start),
    odds: item.odds,
    roll: item.roll,
    passed: item.passed,
    ...(item.label ? { label: item.label } : {}),
    ...(item.die ? { die: item.die } : {}),
    ...(item.dc !== undefined ? { dc: item.dc } : {}),
    ...(item.modifier !== undefined ? { modifier: item.modifier } : {}),
    ...(item.total !== undefined ? { total: item.total } : {}),
    ...(item.tier ? { tier: item.tier } : {}),
    ...(item.source ? { source: item.source } : {}),
    ...(item.note ? { note: item.note } : {}),
  }));
  const directorCues: DirectorCueHint[] = rawDirectorCues.map((item) => ({
    paragraphIndex: mapOffsetToParagraph(item.start),
    ...(item.shot ? { shot: item.shot } : {}),
    ...(item.mood ? { mood: item.mood } : {}),
    ...(item.sfx ? { sfx: item.sfx } : {}),
  }));

  // Synthesize deterministic zero-LLM TTS speechDirections from inline tone tags + subtext vocal masks.
  const rawSpeechDirectionCandidates: Array<{ paragraphIndex: number; anchor: string; event: SpeechDirection["event"]; position: "before" }> = [];
  for (const p of paragraphs) {
    const spoken = prepareSpeechText(p.text);
    if (!spoken) continue;
    let matchedInline = false;
    for (const cue of rawInlineToneCues) {
      if (spoken.includes(cue.quote)) {
        rawSpeechDirectionCandidates.push({
          paragraphIndex: p.index,
          anchor: cue.quote,
          event: cue.event,
          position: "before",
        });
        matchedInline = true;
        break;
      }
    }
    if (!matchedInline && presetTelemetry?.vocalTones) {
      const qMatch = /"([^"\n]{4,140})"/.exec(spoken);
      if (qMatch?.[1]) {
        const speakerEntry = detectedSpeakers.find((s) => s.paragraphIndex === p.index)?.speaker;
        let resolvedEvent: SpeechDirection["event"] | undefined;
        if (speakerEntry) {
          const matchKey = Object.keys(presetTelemetry.vocalTones).find((k) => k.toLowerCase() === speakerEntry.toLowerCase());
          if (matchKey) resolvedEvent = presetTelemetry.vocalTones[matchKey];
        } else {
          // Match character mentioned in the same or immediately preceding beat, or locked Vexa dialogue hex color
          const colorMatch = /style="color:(#[0-9a-fA-F]{3,8})"/i.exec(p.text);
          if (colorMatch?.[1]) {
            const hexLow = colorMatch[1].toLowerCase();
            for (const [charLow, cHex] of vexaEntityColors.entries()) {
              if (cHex.toLowerCase() === hexLow) {
                const matchKey = Object.keys(presetTelemetry.vocalTones).find((k) => k.toLowerCase() === charLow);
                if (matchKey) resolvedEvent = presetTelemetry.vocalTones[matchKey];
                break;
              }
            }
          }
          if (!resolvedEvent) {
            const contextLow = `${paragraphs[p.index - 1]?.text ?? ""} ${p.text}`.toLowerCase();
            for (const [charName, ev] of Object.entries(presetTelemetry.vocalTones)) {
              const first = charName.toLowerCase().split(/\s+/)[0] ?? charName.toLowerCase();
              if (first.length >= 3 && contextLow.includes(first)) {
                resolvedEvent = ev;
                break;
              }
            }
          }
        }
        if (resolvedEvent) {
          rawSpeechDirectionCandidates.push({
            paragraphIndex: p.index,
            anchor: qMatch[1].trim(),
            event: resolvedEvent,
            position: "before",
          });
        }
      }
    }
  }
  const presetSpeechDirections = rawSpeechDirectionCandidates.length > 0
    ? normalizeSpeechDirections(rawSpeechDirectionCandidates, paragraphs)
    : [];

  return {
    paragraphs,
    choices,
    panels,
    ...(detectedSceneMetadata ? { detectedSceneMetadata } : {}),
    ...(detectedSpeakers.length > 0 ? { detectedSpeakers } : {}),
    ...(mergedStructuredHints ? { structuredHints: mergedStructuredHints } : {}),
    ...(presetTelemetry ? { presetTelemetry } : {}),
    ...(thoughtPeeks.length > 0 ? { thoughtPeeks } : {}),
    ...(sageInsights.length > 0 ? { sageInsights } : {}),
    ...(fateOutcomes.length > 0 ? { fateOutcomes } : {}),
    ...(meanwhileCutaways.length > 0 ? { meanwhileCutaways } : {}),
    ...(presetSpeechDirections.length > 0 ? { presetSpeechDirections } : {}),
    ...(directorCues.length > 0 ? { directorCues } : {}),
  };
}
