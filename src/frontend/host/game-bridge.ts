/**
 * Game-engine bridge: another extension (a rules engine such as Warp) can put
 * its own choices on the stage while the overlay hides the chat.
 *
 *   vn-game-state-v1   provider → Cue   latest choices for a chat (replaces the previous set)
 *   vn-game-request-v1 Cue → provider   "send me your state for this chat"
 *   vn-game-pick-v1    Cue → provider   the player picked one of the provider's choices
 *
 * Events travel on `window` as CustomEvents, like the panel bridge. Payloads are
 * validated and capped; nothing here is sent over the network.
 */

import { gameMoveKey } from '../../shared/game-moves.js';
export const GAME_STATE_EVENT = "vn-game-state-v1";
export const GAME_REQUEST_EVENT = "vn-game-request-v1";
export const GAME_PICK_EVENT = "vn-game-pick-v1";

const MAX_CHOICES = 12;
const MAX_PROVIDERS = 16;

export interface GameChoice {
  revision?: number;
  provider: string;
  id: string;
  label: string;
  /** Section heading ("Talk", "Travel"). */
  group: string | null;
  /** Tooltip text. */
  detail: string | null;
  /** 0–1 chance of success, shown as a badge. */
  odds: number | null;
}

export interface GameState {
  provider: string;
  chatId: string;
  choices: GameChoice[];
  busy: boolean;
  busyLabel: string | null;
}

const text = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

/** Validate one `vn-game-state-v1` detail. Returns null for anything malformed. */
export function parseGameState(detail: unknown): GameState | null {
  if (!detail || typeof detail !== "object") return null;
  const d = detail as Record<string, unknown>;
  const provider = text(d.provider, 40);
  const chatId = text(d.chatId, 200);
  if (d.version !== 1 || !provider || !chatId || !Array.isArray(d.choices)) return null;
  const choices: GameChoice[] = [];
  const seen = new Set<string>();
  for (const raw of d.choices.slice(0, MAX_CHOICES)) {
    if (!raw || typeof raw !== "object") continue;
    const c = raw as Record<string, unknown>;
    const id = text(c.id, 200);
    const label = text(c.label, 160);
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    const odds = typeof c.odds === "number" && Number.isFinite(c.odds) ? Math.max(0, Math.min(1, c.odds)) : null;
    choices.push({ provider, id, label, group: text(c.group, 60), detail: text(c.detail, 400), odds });
  }
  return { provider, chatId, choices, busy: d.busy === true, busyLabel: text(d.busyLabel, 120) };
}

export interface GameBusyStatus {
  busy: boolean;
  timedOut: boolean;
  providers: string[];
  busyLabel: string | null;
}

/** Keeps the latest state per provider and tells the host when the active chat's choices change. */
export class GameBridge {
  private states = new Map<string, GameState>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private timedOutProviders = new Set<string>();
  private dead = false;
  private revision = 0;

  constructor(
    private readonly target: Pick<Window, "addEventListener" | "removeEventListener" | "dispatchEvent">,
    private readonly onChange: () => void,
    private readonly busyTimeoutMs = 15_000,
  ) {
    target.addEventListener(GAME_STATE_EVENT, this.receive);
  }

  private clearTimer(provider: string): void {
    const timer = this.timers.get(provider);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(provider);
    }
  }

  private clearAllTimers(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  private armTimer(provider: string): void {
    this.clearTimer(provider);
    this.timedOutProviders.delete(provider);
    const timer = setTimeout(() => {
      this.timers.delete(provider);
      if (this.dead) return;
      const state = this.states.get(provider);
      if (!state?.busy) return;
      this.timedOutProviders.add(provider);
      this.onChange();
    }, this.busyTimeoutMs);
    this.timers.set(provider, timer);
  }

  private receive = (event: Event): void => {
    if (this.dead) return;
    const state = parseGameState((event as CustomEvent).detail);
    if (!state) return;
    if (!this.states.has(state.provider) && this.states.size >= MAX_PROVIDERS) {
      const oldest = this.states.keys().next().value;
      if (oldest !== undefined) {
        this.states.delete(oldest);
        this.clearTimer(oldest);
        this.timedOutProviders.delete(oldest);
      }
    }
    this.states.set(state.provider, {...state, choices:state.choices.map(choice=>({...choice,revision:++this.revision}))});
    if (state.busy) {
      this.armTimer(state.provider);
    } else {
      this.clearTimer(state.provider);
      this.timedOutProviders.delete(state.provider);
    }
    this.onChange();
  };

  /** Every provider's choices for this chat, in arrival order. */
  choicesFor(chatId: string): GameChoice[] {
    if (!chatId) return [];
    return [...this.states.values()].filter((s) => s.chatId === chatId).flatMap((s) => s.choices.map(choice=>({...choice})));
  }

  /** Detailed busy/timeout status for the active chat's game providers. */
  busyStatusFor(chatId: string): GameBusyStatus {
    if (!chatId) return { busy: false, timedOut: false, providers: [], busyLabel: null };
    const providers: string[] = [];
    const labels: string[] = [];
    for (const [provider, state] of this.states) {
      if (state.chatId === chatId && state.busy) {
        providers.push(provider);
        if (state.busyLabel) labels.push(state.busyLabel);
      }
    }
    return {
      busy: providers.length > 0,
      timedOut: providers.some((p) => this.timedOutProviders.has(p)),
      providers,
      busyLabel: labels.length > 0 ? labels.join(", ") : providers.length > 0 ? providers.join(", ") : null,
    };
  }

  /** A provider is busy resolving the last pick (its buttons should wait). */
  busyFor(chatId: string): boolean {
    return this.busyStatusFor(chatId).busy;
  }

  /** Cancel a stuck busy state and request fresh moves from providers. */
  cancelBusy(chatId: string, provider?: string): void {
    if (this.dead || !chatId) return;
    for (const [key, state] of [...this.states.entries()]) {
      if (state.chatId === chatId && (!provider || key === provider)) {
        this.clearTimer(key);
        this.timedOutProviders.delete(key);
        this.states.set(key, { ...state, busy: false });
      }
    }
    this.target.dispatchEvent(new CustomEvent(GAME_REQUEST_EVENT, { detail: { version: 1, chatId } }));
    this.onChange();
  }

  /** Ask providers to (re)send their state, e.g. after a chat switch or reopening the stage. */
  request(chatId: string): void {
    if (this.dead || !chatId) return;
    for (const [provider, state] of this.states) {
      if (state.chatId === chatId) {
        this.states.delete(provider);
        this.clearTimer(provider);
        this.timedOutProviders.delete(provider);
      }
    }
    this.onChange();
    this.target.dispatchEvent(new CustomEvent(GAME_REQUEST_EVENT, { detail: { version: 1, chatId } }));
  }

  resolve(chatId: string, choice: import('../../shared/game-moves.js').GameMoveSnapshot): GameChoice | null {
    if(this.dead||!choice.provider)return null;
    const state=this.states.get(choice.provider);
    if(!state||state.chatId!==chatId||state.busy)return null;
    return state.choices.find(entry=>gameMoveKey(entry)===gameMoveKey(choice))??null;
  }

  pick(chatId: string, choice: GameChoice): boolean {
    if (!this.resolve(chatId,choice)) return false;
    // Picked choices are spent until the provider sends a fresh set.
    const state = this.states.get(choice.provider);
    if (state?.chatId === chatId) {
      this.states.set(choice.provider, { ...state, choices: [], busy: true });
      this.armTimer(choice.provider);
    }
    this.target.dispatchEvent(new CustomEvent(GAME_PICK_EVENT, { detail: { version: 1, provider: choice.provider, chatId, id: choice.id } }));
    this.onChange();
    return true;
  }

  clear(): void {
    this.clearAllTimers();
    this.timedOutProviders.clear();
    this.states.clear();
  }

  destroy(): void {
    this.dead = true;
    this.clearAllTimers();
    this.timedOutProviders.clear();
    this.states.clear();
    this.target.removeEventListener(GAME_STATE_EVENT, this.receive);
  }
}
