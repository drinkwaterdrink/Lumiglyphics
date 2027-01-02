import type { SpindleAPI } from "lumiverse-spindle-types";
import type { SceneReader } from "./scene-storage.js";

async function pathToken(identity: string): Promise<string> {
  // Encode the JSON string so even isolated UTF-16 surrogates retain identity.
  const payload = new TextEncoder().encode(JSON.stringify(identity));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", payload));
  return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function sceneArchiveDirectory(chatId: string): Promise<string> {
  return "scene-intelligence/v1/chats/" + await pathToken(chatId);
}

export async function sceneArchiveRecordPath(directory: string, recordId: string): Promise<string> {
  return directory + "/records/" + await pathToken(recordId) + ".json";
}

/** Read the experimental archive with the same owner/user scope as legacy turns.
 * Publication requires a separately verified atomic host replacement.
 */
export function createSpindleSceneReader(spindle: Pick<SpindleAPI, "userStorage">): SceneReader {
  const directoryCache = new Map<string, Promise<string>>();
  function directory(chatId: string): Promise<string> {
    const cached = directoryCache.get(chatId);
    if (cached) return cached;
    if (directoryCache.size >= 8) directoryCache.clear();
    const next = sceneArchiveDirectory(chatId);
    directoryCache.set(chatId, next);
    return next;
  }

  async function read(path: string, userId: string | null): Promise<unknown> {
    return spindle.userStorage.getJson<unknown>(path, {
      fallback: null,
      ...(userId === null ? {} : { userId }),
    });
  }

  return {
    async readManifest({ chatId, userId }) {
      return read(await directory(chatId) + "/manifest.json", userId);
    },
    async readRecord({ chatId, userId }, id) {
      return read(await sceneArchiveRecordPath(await directory(chatId), id), userId);
    },
  };
}
