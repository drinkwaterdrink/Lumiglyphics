/** Owns a backend registration and releases its listeners and runtime work together. */
export class BackendSession {
  private readonly controller = new AbortController();
  private readonly unsubscribers: Array<() => void> = [];

  constructor(
    private readonly stopWork: () => void,
    private readonly reportCleanupError: (error: unknown) => void,
  ) {}

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  track(unsubscribe: () => void): void {
    // Some older host shims register listeners without returning a cleanup function.
    if (typeof unsubscribe === "function") this.unsubscribers.push(unsubscribe);
  }

  dispose(): void {
    if (this.signal.aborted) return;
    this.controller.abort();
    for (const unsubscribe of this.unsubscribers.splice(0).reverse()) {
      try {
        unsubscribe();
      } catch (error) {
        this.reportCleanupError(error);
      }
    }
    this.stopWork();
  }
}
