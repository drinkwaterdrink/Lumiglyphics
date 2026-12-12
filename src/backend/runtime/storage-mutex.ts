/** Keep the established on-disk encoding so existing saves can still be found. */
export function safeStorageSegment(value: string): string {
  if (value === "." || value === "..") return `_dot_${value.length}`;
  return encodeURIComponent(value).replaceAll("%", "_");
}

/** Serialize read/modify/write operations for the same storage key. */
export class StorageMutex {
  private readonly tails = new Map<string, Promise<void>>();
  private readonly instances = new WeakMap<object, StorageMutex>();

  runFor<T>(instance: object, userId: string | undefined, path: string, work: () => Promise<T>): Promise<T> {
    let mutex = this.instances.get(instance);
    if (!mutex) {
      mutex = new StorageMutex();
      this.instances.set(instance, mutex);
    }
    return mutex.run(JSON.stringify([userId || null, path]), work);
  }

  async run<T>(key: string, work: () => Promise<T>): Promise<T> {
    const current = (this.tails.get(key) ?? Promise.resolve()).then(work);
    const tail = current.then(() => undefined, () => undefined);
    this.tails.set(key, tail);
    try {
      return await current;
    } finally {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }
}
