import type { SpeechDeliveryMode, SpeechSettings } from "../../speech-config.js";
import { applySpeechDirections, GEMINI_ANGLE_VOCAL_EVENTS, sceneSpeechEnabled, SPEECH_EVENTS, SpeechDirectionSchema, type SpeechDirection, type SpeechTagPlacement } from "../../shared/speech-direction.js";

/**
 * Outbound speech-text decoration.
 *
 * Bumped whenever formatting changes so cache keys never serve audio produced
 * by an older formatter for the same prose.
 */
export const DELIVERY_ADAPTER_VERSION = 6;

/**
 * The "commonly used" inline audio tags from the official Gemini
 * speech-generation guide (https://ai.google.dev/gemini-api/docs/speech-generation,
 * #audio-tags). The docs state there is NO exhaustive supported-tag list; these
 * are suggestions for the picker, and free text is allowed. They are
 * probabilistic performance guidance for Gemini-family TTS models only — other
 * providers may read the bracket text aloud.
 */
export const GEMINI_AUDIO_TAG_SUGGESTIONS: readonly string[] = [
  "amazed", "crying", "curious", "excited", "sighs", "gasp", "giggles", "laughs",
  "mischievously", "panicked", "sarcastic", "serious", "shouting", "tired",
  "trembling", "whispers",
];

/**
 * Build the exact text sent to the synthesis endpoint. The visible paragraph
 * prose is NEVER modified; this only decorates the outbound copy.
 *
 * - mode "none": byte-identical prose.
 * - mode "gemini-audio-tags" with a nonempty tag: `[tag] ` + prose, matching the
 *   documented inline-modifier syntax (no closing tag exists in the docs).
 * - mode "gemini-audio-tags" with an empty tag: prose unchanged (no invented tag).
 */
/**
 * Whether the selected profile's route supports the documented Gemini audio
 * tags. Only a Gemini-family model id qualifies; any other provider/model gets
 * the tag ONLY through the clearly-labeled `deliveryAllProviders` compatibility
 * opt-in (default off), because it may read the bracket text aloud.
 */
export function deliveryTagAllowedForModel(
  mode: SpeechDeliveryMode,
  profileModel: string,
  applyToAllProviders: boolean,
): boolean {
  if (mode !== "gemini-audio-tags") return false;
  if (applyToAllProviders) return true;
  return /gemini/i.test(profileModel);
}

export function formatOutboundText(text: string, mode: SpeechDeliveryMode, tag: string): string {
  if (mode !== "gemini-audio-tags") return text;
  // The tag is free text typed by the user. Reduce it to one safe token so
  // bracket/angle markup cannot smuggle extra tags or prompt content into the
  // outbound request: strip outer brackets, drop anything outside letters,
  // digits, space, hyphen and underscore, collapse whitespace, cap length.
  const stripped = tag.trim().replace(/^\[+|\]+$/g, "").trim();
  const safe = stripped.replace(/[^A-Za-z0-9 _-]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!safe) return text;
  return `[${safe}] ${text}`;
}

const POSE_TO_GEMINI_TAG: ReadonlyArray<[RegExp, string]> = [
  [/whisper|hush|secret/i, "whispers"],
  [/shout|yell|furious|angry|rage/i, "shouting"],
  [/sad|cry|weep|sob|sorrow/i, "crying"],
  [/laugh|giggle|chuckle|joy|happy|delight/i, "laughs"],
  [/gasp|shock|surpris|startl/i, "gasp"],
  [/nervous|trembl|fear|scared|anxious|panic/i, "trembling"],
  [/sarcas|smug|teas|smirk/i, "sarcastic"],
  [/sigh|tired|weary|exhaust/i, "sighs"],
  [/excit|enthus/i, "excited"],
];

/**
 * Infers a Gemini inline audio expression tag from explicit `<whisper>` / `<shout>` / `<sigh>`
 * prose cues or the current speaker's `poseExpressionId`, returning `""` when neutral.
 */
export function inferAutoDeliveryTag(text: string, poseExpressionId?: string | null): string {
  const lower = text.toLowerCase();
  if (/<whisper\b/i.test(lower)) return "whispers";
  if (/<shout\b|<yell\b/i.test(lower)) return "shouting";
  if (/<sigh\b/i.test(lower)) return "sighs";
  const pose = (poseExpressionId ?? "").trim();
  if (!pose) return "";
  for (const [pattern, tag] of POSE_TO_GEMINI_TAG) {
    if (pattern.test(pose)) return tag;
  }
  return "";
}

/** Whether angle-bracket Gemini 3.5+/3.8+ delivery tags should be emitted for this model. */
export function usesAngleDeliveryTags(settings: SpeechSettings, model: string): boolean {
  const syntax = settings.deliveryTagSyntax ?? "auto";
  if (syntax === "angle") return true;
  if (syntax === "brackets") return false;
  return /(?:^|[/:])gemini-(?:3\.[5-9]|[4-9]\.\d+)[\w.-]*tts/i.test(model.trim());
}

export function formatSpeechDelivery(
  spoken: string,
  original: string,
  settings: SpeechSettings,
  model: string,
  direction?: SpeechDirection | readonly SpeechDirection[],
  pose?: string | null,
  onPlaced?: (placement: SpeechTagPlacement) => void,
): { text: string; tag: string | null } {
  const plain = { text: spoken, tag: null };
  if (!deliveryTagAllowedForModel(settings.deliveryMode, model, settings.deliveryAllProviders)) return plain;
  const prefix = (hint: string) => {
    const text = formatOutboundText(spoken, settings.deliveryMode, hint);
    return text === spoken ? plain : { text, tag: text.slice(0, text.indexOf("]") + 1) };
  };
  const modern = usesAngleDeliveryTags(settings, model);
  const legacyToModern: Record<string, string> = {
    laughs: "laugh",
    shouting: "shout",
    crying: "cry",
    giggles: "giggle",
    trembling: "whimper",
    excited: "cheer",
    tired: "yawn",
    panicked: "gasp",
    sarcastic: "snicker",
    mischievously: "chuckle",
    amazed: "gasp",
    serious: "sigh",
  };
  const manual = settings.deliveryTag.trim();
  if (manual) {
    if (!modern) return prefix(manual);
    const rawEvent = manual.toLowerCase().replace(/^[\[<]+|[\]>]+$/g, "").trim();
    const event = legacyToModern[rawEvent] ?? rawEvent;
    return GEMINI_ANGLE_VOCAL_EVENTS.has(event) ? { text: `<${event}> ${spoken}`, tag: `<${event}>` } : plain;
  }
  if (sceneSpeechEnabled(settings)) {
    const rawCues = Array.isArray(direction) ? direction : (direction ? [direction] : []);
    const validCues: SpeechDirection[] = [];
    for (const rawCue of rawCues) {
      const validated = SpeechDirectionSchema.safeParse(rawCue);
      if (validated.success) validCues.push(validated.data);
    }
    if (validCues.length > 0) {
      const legacyEvent: Record<string, string> = { laugh: "laughs", chuckle: "laughs", sigh: "sighs", cry: "crying", shout: "shouting", giggle: "giggles" };
      const { text, tags } = applySpeechDirections(spoken, validCues, (cue) => {
        if (modern) {
          const event = legacyToModern[cue.event] ?? cue.event;
          return GEMINI_ANGLE_VOCAL_EVENTS.has(event) ? `<${event}>` : null;
        }
        const event = legacyEvent[cue.event] ?? cue.event;
        return `[${event}]`;
      }, onPlaced);
      return text === spoken || !tags.length ? plain : { text, tag: tags.join(" ") };
    }
  }
  if (!modern) return prefix(inferAutoDeliveryTag(original, pose));
  const autoHint = inferAutoDeliveryTag(original, pose).toLowerCase();
  if (!autoHint) return plain;
  const mapped = legacyToModern[autoHint] ?? autoHint;
  return GEMINI_ANGLE_VOCAL_EVENTS.has(mapped)
    ? { text: `<${mapped}> ${spoken}`, tag: `<${mapped}>` }
    : plain;
}
