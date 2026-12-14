import { z } from "zod";

export const ConfirmedChoiceRecordSchema = z.object({
  choiceId: z.string().min(1).max(200),
  choiceLabel: z.string().min(1).max(240),
  choiceSubmission: z.string().max(400),
  sourceMessageId: z.string().min(1).max(256),
  sourceSwipeId: z.number().int().nonnegative(),
  sourceFingerprint: z.string().min(1).max(256),
  playerMessageId: z.string().min(1).max(256),
}).strict();
export type ConfirmedChoiceRecord = z.infer<typeof ConfirmedChoiceRecordSchema>;

export const ChoiceEchoSchema = z.object({
  paragraphIndex: z.number().int().nonnegative(),
  choiceId: z.string().min(1).max(200),
  choiceLabel: z.string().min(1).max(240),
  playerMessageId: z.string().min(1).max(256),
  sourceMessageId: z.string().min(1).max(256),
  matchedTerms: z.array(z.string().min(1).max(80)).max(8),
}).strict();
export type ChoiceEcho = z.infer<typeof ChoiceEchoSchema>;

const ECHO_STOPWORDS = new Set([
  "about", "after", "again", "against", "almost", "alone", "along", "already", "always",
  "another", "around", "asked", "away", "back", "because", "before", "behind", "being",
  "below", "beside", "between", "both", "could", "doing", "down", "during", "each",
  "either", "else", "even", "ever", "every", "first", "from", "further", "going",
  "have", "having", "here", "hers", "herself", "himself", "into", "just", "keep",
  "kept", "know", "later", "least", "left", "like", "little", "look", "made", "make",
  "many", "maybe", "might", "more", "most", "much", "must", "myself", "near", "never",
  "next", "none", "nothing", "once", "only", "other", "others", "ours", "ourselves",
  "over", "own", "perhaps", "quite", "rather", "really", "right", "said", "same",
  "saying", "says", "should", "since", "some", "someone", "something", "still", "such",
  "take", "taken", "taking", "tell", "than", "that", "their", "theirs", "them",
  "themselves", "then", "there", "these", "they", "thing", "things", "think", "this",
  "those", "though", "through", "thus", "told", "toward", "towards", "under", "until",
  "upon", "very", "want", "wanted", "well", "went", "were", "what", "whatever", "when",
  "where", "whether", "which", "while", "with", "within", "without", "would", "your",
  "yours", "yourself", "yourselves",
  "open", "opened", "door", "doors", "room", "rooms", "hand", "hands",
  "eyes", "face", "head", "turn", "turned", "walk", "walked", "step",
  "stepped", "voice", "look", "looked", "speak", "spoke", "talk", "talked",
  "ask", "asked", "move", "moved", "stay", "wait", "check", "find", "help",
]);

export function stemToken(word: string): string {
  const lower = word.toLowerCase();
  if (lower.length < 5) return lower;
  for (const suffix of ["ment", "tion", "ing", "ies", "es", "ed", "ly", "s"]) {
    if (lower.endsWith(suffix) && lower.length - suffix.length >= 4) {
      return suffix === "ies" ? `${lower.slice(0, -3)}y` : lower.slice(0, -suffix.length);
    }
  }
  return lower;
}

function extractContentTokens(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [];
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const w of words) {
    if (ECHO_STOPWORDS.has(w)) continue;
    const stem = stemToken(w);
    if (ECHO_STOPWORDS.has(stem) || seen.has(stem)) continue;
    seen.add(stem);
    unique.push(stem);
  }
  return unique;
}

export interface ChoiceSourceMessage {
  id: string;
  is_user?: boolean;
  role?: string;
  content?: string;
  metadata?: unknown;
}

/**
 * Extracts confirmed CYOA choices from user messages preceding `currentAssistantMessageId`
 * on the active chat branch, deduplicating retried sends.
 */
export function extractConfirmedChoices(
  messages: readonly ChoiceSourceMessage[],
  currentAssistantMessageId: string,
): ConfirmedChoiceRecord[] {
  const targetIndex = messages.findIndex((m) => m.id === currentAssistantMessageId);
  const slice = targetIndex >= 0 ? messages.slice(0, targetIndex) : messages;
  const seenScopes = new Set<string>();
  const out: ConfirmedChoiceRecord[] = [];

  for (const msg of slice) {
    const isUser = msg.is_user === true || msg.role === "user";
    if (!isUser || !msg.id) continue;
    const meta = (msg.metadata as { visualNovelPreview?: Record<string, unknown> } | undefined)?.visualNovelPreview;
    if (!meta || typeof meta !== "object") continue;
    const choiceId = typeof meta.choiceId === "string" ? meta.choiceId.trim() : "";
    const choiceLabel = typeof meta.choiceLabel === "string" ? meta.choiceLabel.trim() : "";
    const sourceMessageId = typeof meta.choiceSourceMessageId === "string" ? meta.choiceSourceMessageId.trim() : "";
    const sourceFingerprint = typeof meta.choiceSourceFingerprint === "string" ? meta.choiceSourceFingerprint.trim() : "";
    const sourceSwipeId = typeof meta.choiceSourceSwipeId === "number" && Number.isInteger(meta.choiceSourceSwipeId) && meta.choiceSourceSwipeId >= 0
      ? meta.choiceSourceSwipeId
      : 0;
    if (!choiceId || !choiceLabel || !sourceMessageId || !sourceFingerprint) continue;
    const scopeKey = typeof meta.choiceScope === "string" ? meta.choiceScope : `${sourceMessageId}:${sourceSwipeId}:${sourceFingerprint}:${choiceId}`;
    if (seenScopes.has(scopeKey)) continue;
    seenScopes.add(scopeKey);
    out.push({
      choiceId,
      choiceLabel: choiceLabel.slice(0, 240),
      choiceSubmission: (typeof msg.content === "string" ? msg.content : choiceLabel).slice(0, 400),
      sourceMessageId,
      sourceSwipeId,
      sourceFingerprint,
      playerMessageId: msg.id,
    });
  }
  return out;
}

function mentionsEntity(lowerText: string, entity: { name: string; aliases?: readonly string[] }): boolean {
  const forms = [entity.name, ...(entity.aliases ?? [])]
    .map((f) => f.trim().toLowerCase())
    .filter((f) => f.length >= 2);
  for (const form of forms) {
    const escaped = form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, "i").test(lowerText)) return true;
  }
  return false;
}

/**
 * Deterministically links confirmed choices to later reached paragraphs when explicit
 * content-token, stem, entity, or phrase overlap is present, abstaining when uncertain.
 */
export function detectChoiceEchoes(
  paragraphs: readonly { index: number; text: string }[],
  confirmedChoices: readonly ConfirmedChoiceRecord[],
  knownEntities?: readonly { name: string; aliases?: readonly string[] }[],
): ChoiceEcho[] {
  if (!paragraphs.length || !confirmedChoices.length) return [];
  const echoes: ChoiceEcho[] = [];
  const recentChoices = [...confirmedChoices].reverse();
  const echoedChoiceIds = new Set<string>();

  for (const p of paragraphs) {
    const lower = p.text.toLowerCase();
    const pTokens = new Set(extractContentTokens(p.text));
    for (const choice of recentChoices) {
      if (echoedChoiceIds.has(choice.choiceId)) continue;
      const choiceText = `${choice.choiceLabel} ${choice.choiceSubmission}`;
      const choiceLower = choiceText.toLowerCase();
      const choiceTokens = extractContentTokens(choiceText);
      const matched = choiceTokens.filter((tok) => pTokens.has(tok));
      const matchedEntities = (knownEntities ?? [])
        .filter((e) => mentionsEntity(choiceLower, e) && mentionsEntity(lower, e))
        .map((e) => e.name);
      const cleanLabel = choice.choiceLabel.trim().toLowerCase();
      const phraseMatch = cleanLabel.length >= 10 && lower.includes(cleanLabel);
      if (phraseMatch || matched.length >= 2 || (matchedEntities.length >= 1 && matched.length >= 1)) {
        echoedChoiceIds.add(choice.choiceId);
        const combinedTerms = Array.from(new Set([...matchedEntities, ...matched])).slice(0, 8);
        echoes.push({
          paragraphIndex: p.index,
          choiceId: choice.choiceId,
          choiceLabel: choice.choiceLabel,
          playerMessageId: choice.playerMessageId,
          sourceMessageId: choice.sourceMessageId,
          matchedTerms: combinedTerms,
        });
        break;
      }
    }
  }
  return echoes;
}
