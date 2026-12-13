/**
 * Shared per-key async serialization and dot-segment-safe storage path helpers.
 */

export function safeStorageSegment(value: string): string {
  const encoded = encodeURIComponent(value).replaceAll("%", "_");
  if (encoded === "." || encoded === "..") return `_dot_${encoded.length}`;
  return encoded;
}

export function scopedStorageKey(userId: string | undefined, path: string): string {
  return `${userId ?? "owner"}:${path}`;
}

export function scopedChatKey(userId: string | undefined, chatId: string): string {
  return JSON.stringify([userId ?? null, chatId]);
}

/**
 * Serializes async read-modify-write transactions per key without allowing a
 * rejected task to poison subsequent callers on the same key.
 */
export class StorageMutex {
  private readonly tails = new Map<string, Promise<void>>();

  async run<T>(key: string, work: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const current = previous.then(work, work);
    const tail = current.then(() => undefined, () => undefined);
    this.tails.set(key, tail);
    try {
      return await current;
    } finally {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }
}

/**
 * Returns a per-host `StorageMutex` accessor backed by a `WeakMap` so
 * independent Spindle host instances (including unit test mocks) stay isolated.
 */
export function createScopedStorageMutex(): (host: object) => StorageMutex {
  const scoped = new WeakMap<object, StorageMutex>();
  return (host: object): StorageMutex => {
    let mutex = scoped.get(host);
    if (!mutex) {
      mutex = new StorageMutex();
      scoped.set(host, mutex);
    }
    return mutex;
  };
}
