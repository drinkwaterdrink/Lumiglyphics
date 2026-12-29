/**
 * Foreground / tab-wake recovery controller for mobile browsers & PWAs.
 * Suspension or app switching can drop Spindle WebSocket updates while images
 * or plans are in flight. On return to foreground, reuses one requestId across
 * bounded backoff retries to issue strictly read-only state syncs until acknowledged.
 */
export interface ResumeRecoveryEventSource {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface ResumeRecoveryDocument extends ResumeRecoveryEventSource {
  readonly visibilityState: DocumentVisibilityState;
}

export interface ResumeRecoveryOptions {
  shouldRecover: () => boolean;
  sendSync: (requestId: string) => void;
  createRequestId: () => string;
  doc?: ResumeRecoveryDocument;
  win?: ResumeRecoveryEventSource;
  debounceMs?: number;
  cooldownMs?: number;
  backoffMs?: readonly number[];
}

export class ResumeRecoveryController {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pendingRequestId = "";
  private attempts = 0;
  private lastRecoveryAt = 0;
  private destroyed = false;

  private readonly doc: ResumeRecoveryDocument | undefined;
  private readonly win: ResumeRecoveryEventSource | undefined;
  private readonly debounceMs: number;
  private readonly cooldownMs: number;
  private readonly backoffMs: readonly number[];

  private readonly onVisibility = (): void => {
    if (this.doc?.visibilityState === "hidden") {
      this.suspend();
    } else {
      this.scheduleResume();
    }
  };

  private readonly onRestored = (): void => {
    this.lastRecoveryAt = 0;
    this.scheduleResume();
  };

  private readonly onFocus = (): void => {
    this.scheduleResume();
  };

  private readonly onSuspend = (): void => {
    this.suspend();
  };

  constructor(private readonly options: ResumeRecoveryOptions) {
    this.doc = options.doc ?? (typeof document !== "undefined" ? document : undefined);
    this.win = options.win ?? (typeof window !== "undefined" ? window : undefined);
    this.debounceMs = options.debounceMs ?? 150;
    this.cooldownMs = options.cooldownMs ?? 2000;
    this.backoffMs = options.backoffMs ?? [1000, 2500, 5000, 10000];

    this.doc?.addEventListener("visibilitychange", this.onVisibility);
    this.win?.addEventListener("pageshow", this.onRestored);
    this.win?.addEventListener("online", this.onRestored);
    this.win?.addEventListener("focus", this.onFocus);
    this.win?.addEventListener("pagehide", this.onSuspend);
  }

  private scheduleResume(): void {
    if (this.destroyed || this.doc?.visibilityState === "hidden") return;
    if (this.pendingRequestId) return;
    if (this.lastRecoveryAt > 0 && Date.now() - this.lastRecoveryAt < this.cooldownMs) return;
    if (!this.options.shouldRecover()) return;

    this.pendingRequestId = this.options.createRequestId();
    this.attempts = 0;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.destroyed || this.doc?.visibilityState === "hidden" || !this.options.shouldRecover()) {
        this.stop();
        return;
      }
      this.dispatch();
    }, this.debounceMs);
  }

  private dispatch(): void {
    if (this.destroyed || this.doc?.visibilityState === "hidden" || !this.pendingRequestId) {
      this.stop();
      return;
    }
    if (!this.options.shouldRecover()) {
      this.stop();
      return;
    }
    const requestId = this.pendingRequestId;
    const delay = this.backoffMs[this.attempts];
    this.attempts += 1;

    // Schedule next retry before dispatching so synchronous acknowledge() cancels cleanly.
    if (delay !== undefined && this.attempts < this.backoffMs.length) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.dispatch();
      }, delay);
    } else if (delay !== undefined) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.stop();
      }, delay);
    }

    this.options.sendSync(requestId);
  }

  acknowledge(requestId?: string): void {
    if (this.destroyed || !this.pendingRequestId) return;
    if (requestId !== undefined && requestId !== this.pendingRequestId) return;
    this.lastRecoveryAt = Date.now();
    this.stop();
  }

  private suspend(): void {
    this.stop();
    this.lastRecoveryAt = 0;
  }

  private stop(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.pendingRequestId = "";
    this.attempts = 0;
  }

  destroy(): void {
    this.destroyed = true;
    this.stop();
    this.doc?.removeEventListener("visibilitychange", this.onVisibility);
    this.win?.removeEventListener("pageshow", this.onRestored);
    this.win?.removeEventListener("online", this.onRestored);
    this.win?.removeEventListener("focus", this.onFocus);
    this.win?.removeEventListener("pagehide", this.onSuspend);
  }
}
