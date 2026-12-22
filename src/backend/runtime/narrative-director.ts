import type {
  InterceptorContextDTO,
  InterceptorHandler,
  InterceptorResultDTO,
  LlmMessageDTO,
  SpindleAPI,
} from "lumiverse-spindle-types";
import type { VisualNovelConfig } from "../../config.js";
import type { DirectorStickyNoteView } from "../../protocol.js";
import type { SceneState } from "../../shared/contracts.js";
import type { RpgState } from "../../shared/rpg-state.js";
import type { StoryDNASet } from "../../shared/story-dna.js";
import { resolvePlannerConnection } from "./connections.js";
import { activeBranchSwipeTags } from "./character-dna-workflow.js";
import { buildOutboundDramaticBrief, nonReasoningParametersFor } from "./planner.js";
import { loadChatState, loadConfig, loadReadingPosition, loadTurnRecord, type StoredTurnRecord } from "./storage.js";
import { filterStoryDnaForActiveBranch } from "./story-dna-projection.js";
import { loadStoryDNASet } from "./story-dna-store.js";

const DIRECTOR_HEADER = "[Lumiglyphics Narrative Director — Continuity & Pacing Note]";
const DIRECTOR_BREAKDOWN_NAME = "Lumiglyphics Narrative Director";
const DEFAULT_MAX_CHARS = 1200;
const MAX_CACHED_NOTES = 64;

const latestDirectorNotes = new Map<string, DirectorStickyNoteView>();

function directorNoteCacheKey(userId: string | undefined, chatId: string): string {
  return `${userId ?? "owner"}::${chatId}`;
}

export function getLatestDirectorNote(
  userId: string | undefined,
  chatId: string,
): DirectorStickyNoteView | null {
  if (!chatId) return null;
  return latestDirectorNotes.get(directorNoteCacheKey(userId, chatId)) ?? null;
}

export function clearDirectorNotes(): void {
  latestDirectorNotes.clear();
}

function rememberDirectorNote(userId: string | undefined, entry: DirectorStickyNoteView): void {
  const key = directorNoteCacheKey(userId, entry.chatId);
  if (latestDirectorNotes.has(key)) latestDirectorNotes.delete(key);
  latestDirectorNotes.set(key, entry);
  while (latestDirectorNotes.size > MAX_CACHED_NOTES) {
    const oldest = latestDirectorNotes.keys().next().value;
    if (oldest === undefined) break;
    latestDirectorNotes.delete(oldest);
  }
}

function extractLocation(
  record: StoredTurnRecord | null | undefined,
  latestScene?: SceneState | null | undefined,
): string {
  const scenes = record?.plan?.scenes;
  if (Array.isArray(scenes) && scenes.length > 0) {
    for (let i = scenes.length - 1; i >= 0; i -= 1) {
      const loc = scenes[i]?.environment?.location;
      if (typeof loc === "string" && loc.trim()) return loc.trim();
    }
  }
  const fallbackLoc = latestScene?.environment?.location;
  return typeof fallbackLoc === "string" && fallbackLoc.trim() ? fallbackLoc.trim() : "";
}

function extractPresentCast(
  record: StoredTurnRecord | null | undefined,
  latestScene?: SceneState | null | undefined,
): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  const pushName = (raw: unknown): void => {
    if (typeof raw !== "string") return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (key === "none" || key === "narrator" || seen.has(key)) return;
    seen.add(key);
    names.push(trimmed);
  };

  const scenes = record?.plan?.scenes;
  if (Array.isArray(scenes)) {
    for (const scene of scenes) {
      pushName(scene?.character);
      if (Array.isArray(scene?.cast)) {
        for (const member of scene.cast) pushName(member);
      }
    }
  }

  const cues = record?.plan?.visualCues;
  if (Array.isArray(cues)) {
    for (const cue of cues) {
      if (Array.isArray(cue?.ensembleSubjects)) {
        for (const subject of cue.ensembleSubjects) pushName(subject?.name);
      }
    }
  }

  if (names.length === 0 && latestScene) {
    pushName(latestScene.character);
    if (Array.isArray(latestScene.cast)) {
      for (const member of latestScene.cast) pushName(member);
    }
  }

  return names.slice(0, 6);
}

/**
 * Builds a concise, spoiler-safe continuity and pacing brief from tracked
 * scene, cast, World Clocks, Storylets, RPG state, and public NPC beliefs.
 */
export function buildEstablishedDocumentsContext(
  storyDNASet: StoryDNASet | null | undefined,
  maxChars = 1400,
): string {
  const docs = Object.values(storyDNASet?.documents ?? {}).filter(
    (d) => typeof d.composedContent === "string" && d.composedContent.trim().length > 0,
  );
  if (!docs.length) return "";
  const lines = ["[Established In-Story Documents — Keep Canon]:"];
  let used = lines[0]!.length;
  for (const doc of docs.slice(0, 6)) {
    const body = doc.composedContent!.replace(/\s+/g, " ").trim().slice(0, 320);
    const line = `- ${doc.name} (${doc.kind}): "${body}"`;
    if (used + line.length + 1 > maxChars) break;
    lines.push(line);
    used += line.length + 1;
  }
  return lines.length > 1 ? lines.join("\n") : "";
}

export function buildPreTurnDirectorBrief(params: {
  record?: StoredTurnRecord | null | undefined;
  latestScene?: SceneState | null | undefined;
  rpgState?: RpgState | null | undefined;
  storyDNASet?: StoryDNASet | null | undefined;
  maxChars?: number | undefined;
}): string {
  const maxChars = Math.max(240, params.maxChars ?? DEFAULT_MAX_CHARS);
  const lines: string[] = [];

  const location = extractLocation(params.record, params.latestScene);
  if (location) lines.push(`Current Scene: ${location}`);

  const activeCast = extractPresentCast(params.record, params.latestScene);
  if (activeCast.length > 0) lines.push(`Present Cast: ${activeCast.join(", ")}`);

  const headerLen = lines.join("\n").length;
  const dramaticBrief = buildOutboundDramaticBrief({
    rpgState: params.rpgState ?? params.record?.plan?.rpgState,
    storyDNASet: params.storyDNASet,
    activeCast,
    maxChars: Math.max(200, maxChars - headerLen - 2),
  });
  if (dramaticBrief) lines.push(dramaticBrief);

  if (lines.length === 0) return "";
  const joined = lines.join("\n");
  if (joined.length <= maxChars) return joined;
  return `${joined.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
}

/**
 * Injects the director system note right before the final user message so the
 * prompt prefix cache stays intact and Lumiverse Prompt Breakdown can attribute it.
 */
export function injectDirectorMessage(
  messages: readonly LlmMessageDTO[],
  note: string,
): InterceptorResultDTO {
  const trimmed = note.trim();
  const nextMessages = [...messages];
  if (!trimmed) return { messages: nextMessages };

  let insertIdx = -1;
  for (let i = nextMessages.length - 1; i >= 0; i -= 1) {
    if (nextMessages[i]?.role === "user") {
      insertIdx = i;
      break;
    }
  }
  if (insertIdx < 0) {
    insertIdx = nextMessages.length > 0 ? nextMessages.length - 1 : 0;
  }

  const directorMessage: LlmMessageDTO = {
    role: "system",
    content: `${DIRECTOR_HEADER}\n${trimmed}`,
  };
  nextMessages.splice(insertIdx, 0, directorMessage);

  return {
    messages: nextMessages,
    breakdown: [{ messageIndex: insertIdx, name: DIRECTOR_BREAKDOWN_NAME }],
  };
}

function messageText(msg: LlmMessageDTO): string {
  if (typeof msg.content === "string") return msg.content;
  if (!Array.isArray(msg.content)) return "";
  return msg.content
    .map((part) => (part.type === "text" ? part.text : ""))
    .filter(Boolean)
    .join(" ");
}

function formatRecentTurnsForDirector(messages: readonly LlmMessageDTO[]): string {
  const turns = messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(-3)
    .map((m) => {
      const label = m.role === "user" ? "Player" : "Story";
      const text = messageText(m).replace(/\s+/g, " ").trim();
      if (!text) return "";
      const clipped = text.length > 360 ? `${text.slice(0, 359).trimEnd()}…` : text;
      return `${label}: ${clipped}`;
    })
    .filter(Boolean);
  return turns.join("\n");
}

function extractAiText(response: unknown): string {
  if (typeof response === "string") return response.trim();
  if (!response || typeof response !== "object") return "";
  const content = (response as { content?: unknown }).content;
  return typeof content === "string" ? content.trim() : "";
}

/**
 * Optionally refines the deterministic continuity brief into 2-4 concise,
 * plain-text director sentences using the configured planner connection.
 * Falls back to `deterministicBrief` on timeout, error, or empty response.
 */
export async function polishDirectorBriefWithAi(
  spindle: SpindleAPI,
  params: {
    config: VisualNovelConfig;
    userId?: string | undefined;
    deterministicBrief: string;
    recentMessages: readonly LlmMessageDTO[];
    signal?: AbortSignal | undefined;
    deadlineAt?: number | undefined;
    maxChars?: number | undefined;
  },
): Promise<{ note: string; usedAi: boolean }> {
  const { deterministicBrief } = params;
  if (!deterministicBrief.trim() || params.signal?.aborted) {
    return { note: deterministicBrief, usedAi: false };
  }

  const remainingMs = typeof params.deadlineAt === "number"
    ? params.deadlineAt - Date.now()
    : 6000;
  if (remainingMs < 2200) {
    return { note: deterministicBrief, usedAi: false };
  }

  const timeoutMs = Math.min(4500, Math.max(800, remainingMs - 1200));
  const controller = new AbortController();
  const onParentAbort = (): void => {
    controller.abort(params.signal?.reason);
  };
  if (params.signal) {
    params.signal.addEventListener("abort", onParentAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(new Error("Narrative Director AI timeout")), timeoutMs);

  try {
    const connection = await resolvePlannerConnection(spindle, params.config, params.userId);
    const recentTurns = formatRecentTurnsForDirector(params.recentMessages);
    const promptBody = [
      "CONTINUITY STATE",
      deterministicBrief,
      ...(recentTurns ? ["RECENT EXCHANGES", recentTurns] : []),
    ].join("\n\n");

    const response = await spindle.generate.raw({
      type: "raw",
      messages: [
        {
          role: "system",
          content: (() => {
            const base =
              "You are a concise Pre-Turn Narrative Director for an interactive story. " +
              "Write 2 to 4 plain-text sentences of scene continuity and pacing guidance for the story narrator based ONLY on CONTINUITY STATE and RECENT EXCHANGES. " +
              "Keep spatial/cast continuity accurate, highlight urgent deadlines or open threads without spoiling hidden secrets, and never rewrite the player's action or include meta labels.";
            const custom = params.config.narrativeDirectorPromptOverride?.trim();
            return custom ? `${base}\n\nCUSTOM NARRATIVE DIRECTION GUIDANCE:\n${custom}` : base;
          })(),
        },
        {
          role: "user",
          content: promptBody,
        },
      ],
      ...(connection
        ? { provider: connection.provider, model: connection.model, connection_id: connection.id }
        : {}),
      parameters: nonReasoningParametersFor(connection, 5000),
      reasoning: { source: "off" as const },
      signal: controller.signal,
      ...(params.userId ? { userId: params.userId } : {}),
    });

    const maxChars = Math.max(240, params.maxChars ?? DEFAULT_MAX_CHARS);
    const polished = extractAiText(response);
    if (!polished) return { note: deterministicBrief, usedAi: false };
    return {
      note: polished.length <= maxChars
        ? polished
        : `${polished.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`,
      usedAi: true,
    };
  } catch {
    return { note: deterministicBrief, usedAi: false };
  } finally {
    clearTimeout(timer);
    if (params.signal) {
      params.signal.removeEventListener("abort", onParentAbort);
    }
  }
}

/**
 * Creates the Spindle pre-generation interceptor for the opt-in Narrative Director.
 */
export function createNarrativeDirectorInterceptor(spindle: SpindleAPI): InterceptorHandler {
  return async (messages: LlmMessageDTO[], context: InterceptorContextDTO) => {
    if (
      context.signal?.aborted ||
      context.generationType === "quiet" ||
      !context.chatId ||
      (typeof spindle.permissions?.has === "function" && !spindle.permissions.has("interceptor"))
    ) {
      return messages;
    }

    const config = await loadConfig(spindle, context.userId).catch(() => null);
    if (!config?.enabled) {
      return messages;
    }

    const [chatState, rawStoryDNASet, chatMessages, readingPosition] = await Promise.all([
      loadChatState(spindle, context.chatId, context.userId).catch(() => null),
      loadStoryDNASet(spindle, context.chatId, context.userId).catch(() => null),
      typeof spindle.chat?.getMessages === "function"
        ? spindle.chat.getMessages(context.chatId).catch(() => [])
        : Promise.resolve([]),
      loadReadingPosition(spindle, context.chatId, context.userId).catch(() => null),
    ]);

    const record = chatState?.activeTurnPath
      ? await loadTurnRecord(spindle, chatState.activeTurnPath, context.userId).catch(() => null)
      : null;

    const hasChatMessages = Array.isArray(chatMessages) && chatMessages.length > 0;
    const effectiveReader = readingPosition ?? (
      record?.status === "ready"
        ? {
            version: 1 as const,
            key: record.plan.key,
            paragraphIndex: Math.max(0, record.plan.paragraphs.length - 1),
          }
        : undefined
    );
    const storyDNASet = rawStoryDNASet && hasChatMessages
      ? filterStoryDnaForActiveBranch(
          rawStoryDNASet,
          activeBranchSwipeTags(chatMessages as Parameters<typeof activeBranchSwipeTags>[0]),
          effectiveReader,
        )
      : rawStoryDNASet;

    const establishedDocs = buildEstablishedDocumentsContext(storyDNASet);
    if (!config.narrativeDirectorEnabled) {
      return establishedDocs ? injectDirectorMessage(messages, establishedDocs) : messages;
    }

    const deterministicBrief = [
      buildPreTurnDirectorBrief({
        record,
        latestScene: chatState?.latestScene,
        storyDNASet,
      }),
      establishedDocs,
    ].filter(Boolean).join("\n");
    if (!deterministicBrief) {
      return messages;
    }

    const outcome = config.narrativeDirectorMode === "ai-assisted" && !context.isDryRun
      ? await polishDirectorBriefWithAi(spindle, {
          config,
          userId: context.userId,
          deterministicBrief,
          recentMessages: messages,
          signal: context.signal,
          deadlineAt: context.interceptorDeadlineAt,
        })
      : { note: deterministicBrief, usedAi: false };

    if (!context.isDryRun) {
      const entry: DirectorStickyNoteView = {
        chatId: context.chatId,
        note: outcome.note,
        mode: config.narrativeDirectorMode,
        usedAi: outcome.usedAi,
        generationType: context.generationType,
        updatedAt: new Date().toISOString(),
      };
      rememberDirectorNote(context.userId, entry);
      if (typeof spindle.sendToFrontend === "function") {
        spindle.sendToFrontend({ type: "vn_director_note", ...entry }, context.userId);
      }
    }

    return injectDirectorMessage(messages, outcome.note);
  };
}
