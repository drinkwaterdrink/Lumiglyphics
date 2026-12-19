export type CommuteAudioBarOptions = {
  onPrevious: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onExit: () => void;
};

export type CommuteAudioBarState = {
  playing: boolean;
  current: number;
  total: number;
  canPrevious: boolean;
  canNext: boolean;
};

/**
 * Compact, thumb-friendly hands-free audio drama bar with optional
 * MediaSession headphone controls.
 */
export class CommuteAudioBar {
  readonly element: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly prevBtn: HTMLButtonElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly exitBtn: HTMLButtonElement;
  private enabled = false;

  constructor(private readonly options: CommuteAudioBarOptions) {
    this.element = document.createElement("div");
    this.element.className = "vn-commute-bar";
    this.element.dataset.vnCommuteBar = "";
    this.element.setAttribute("role", "region");
    this.element.setAttribute("aria-label", "Hands-Free Commute Mode");
    this.element.hidden = true;

    this.statusEl = document.createElement("span");
    this.statusEl.className = "vn-commute-status";
    this.statusEl.dataset.commuteStatus = "";
    this.statusEl.textContent = "Commute · 1/1";

    const controls = document.createElement("div");
    controls.className = "vn-commute-controls";

    this.prevBtn = document.createElement("button");
    this.prevBtn.type = "button";
    this.prevBtn.className = "vn-commute-btn";
    this.prevBtn.dataset.commutePrev = "";
    this.prevBtn.setAttribute("aria-label", "Previous passage");
    this.prevBtn.textContent = "Prev";
    this.prevBtn.addEventListener("click", () => this.options.onPrevious());

    this.playBtn = document.createElement("button");
    this.playBtn.type = "button";
    this.playBtn.className = "vn-commute-btn vn-commute-play";
    this.playBtn.dataset.commutePlay = "";
    this.playBtn.setAttribute("aria-pressed", "false");
    this.playBtn.textContent = "Listen";
    this.playBtn.addEventListener("click", () => this.options.onTogglePlay());

    this.nextBtn = document.createElement("button");
    this.nextBtn.type = "button";
    this.nextBtn.className = "vn-commute-btn";
    this.nextBtn.dataset.commuteNext = "";
    this.nextBtn.setAttribute("aria-label", "Next passage");
    this.nextBtn.textContent = "Next";
    this.nextBtn.addEventListener("click", () => this.options.onNext());

    this.exitBtn = document.createElement("button");
    this.exitBtn.type = "button";
    this.exitBtn.className = "vn-commute-btn";
    this.exitBtn.dataset.commuteExit = "";
    this.exitBtn.setAttribute("aria-label", "Exit Commute Mode");
    this.exitBtn.textContent = "Exit";
    this.exitBtn.addEventListener("click", () => this.options.onExit());

    controls.append(this.prevBtn, this.playBtn, this.nextBtn, this.exitBtn);
    this.element.append(this.statusEl, controls);
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.element.hidden = !enabled;
    this.bindMediaSession(enabled);
  }

  update(state: CommuteAudioBarState): void {
    const current = Math.max(1, state.current);
    const total = Math.max(current, state.total);
    this.statusEl.textContent = `${state.playing ? "Listening" : "Commute"} · ${current}/${total}`;
    this.prevBtn.disabled = !state.canPrevious;
    this.nextBtn.disabled = !state.canNext;
    this.playBtn.textContent = state.playing ? "Pause" : "Listen";
    this.playBtn.setAttribute("aria-pressed", state.playing ? "true" : "false");
  }

  private bindMediaSession(bind: boolean): void {
    const ms = (globalThis.navigator as { mediaSession?: { setActionHandler?: (action: string, handler: (() => void) | null) => void } } | undefined)?.mediaSession;
    if (!ms || typeof ms.setActionHandler !== "function") return;
    const actions: Array<[string, (() => void) | null]> = [
      ["play", bind ? () => this.options.onTogglePlay() : null],
      ["pause", bind ? () => this.options.onTogglePlay() : null],
      ["previoustrack", bind ? () => this.options.onPrevious() : null],
      ["nexttrack", bind ? () => this.options.onNext() : null],
    ];
    for (const [action, handler] of actions) {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        /* unsupported MediaSession action */
      }
    }
  }

  destroy(): void {
    this.bindMediaSession(false);
    this.element.remove();
  }
}
