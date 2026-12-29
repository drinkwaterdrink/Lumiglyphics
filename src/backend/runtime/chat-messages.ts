import type { SpindleAPI } from 'lumiverse-spindle-types';

export type SpindleChatMessage = Awaited<ReturnType<SpindleAPI['chat']['getMessages']>>[number];

export interface ReadChatMessagesOptions {
  light?: boolean;
  includeExtra?: boolean;
  ownMetadataOnly?: boolean;
  pageSize?: number;
  maxMessages?: number;
}

type LeanChatGetMessages = (
  chatId: string,
  options?: {
    offset?: number;
    limit?: number;
    light?: boolean;
    includeExtra?: boolean;
    ownMetadataOnly?: boolean;
  },
) => Promise<SpindleChatMessage[]>;

const DEFAULT_PAGE_SIZE = 200;
const MAX_PAGE_SIZE = 200;
const DEFAULT_MAX_MESSAGES = 2000;

/**
 * Checks whether the active Lumiverse host advertises `chat-lean-messages-v1` (>= 1).
 */
export function supportsLeanChatMessages(spindle: SpindleAPI): boolean {
  const caps = (spindle as unknown as { host?: { capabilities?: Record<string, unknown> } }).host?.capabilities;
  return Number(caps?.['chat-lean-messages-v1'] ?? 0) >= 1;
}

/**
 * Reads chat messages with bounded pagination when the host supports
 * `chat-lean-messages-v1`, falling back cleanly to `spindle.chat.getMessages(chatId)`
 * on older hosts or if a lean-options read fails.
 */
export async function readChatMessages(
  spindle: SpindleAPI,
  chatId: string,
  options?: ReadChatMessagesOptions,
): Promise<SpindleChatMessage[]> {
  if (typeof spindle.chat?.getMessages !== 'function') return [];
  if (!supportsLeanChatMessages(spindle)) {
    return spindle.chat.getMessages(chatId);
  }

  const pageSize = Math.max(
    1,
    Math.min(MAX_PAGE_SIZE, Math.trunc(options?.pageSize ?? DEFAULT_PAGE_SIZE)),
  );
  const maxMessages = Math.max(
    pageSize,
    Math.trunc(options?.maxMessages ?? DEFAULT_MAX_MESSAGES),
  );
  const leanGet = spindle.chat.getMessages as unknown as LeanChatGetMessages;

  try {
    const collected: SpindleChatMessage[] = [];
    for (let offset = 0; offset < maxMessages; offset += pageSize) {
      const remaining = maxMessages - offset;
      const limit = Math.min(pageSize, remaining);
      const page = await leanGet(chatId, {
        offset,
        limit,
        ...(typeof options?.light === 'boolean' ? { light: options.light } : {}),
        ...(typeof options?.includeExtra === 'boolean' ? { includeExtra: options.includeExtra } : {}),
        ...(typeof options?.ownMetadataOnly === 'boolean' ? { ownMetadataOnly: options.ownMetadataOnly } : {}),
      });
      if (!Array.isArray(page) || page.length === 0) break;
      collected.push(...page);
      if (page.length < limit) break;
    }
    return collected;
  } catch {
    return spindle.chat.getMessages(chatId);
  }
}
