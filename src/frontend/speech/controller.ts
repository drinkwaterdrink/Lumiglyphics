import {speechPlaybackProgress,type SpeechPlaybackProgress} from './read-along.js';
import type { SpeechSettings } from "../../speech-config.js";
import { DEFAULT_SPEECH_SETTINGS } from "../../speech-config.js";
import { DELIVERY_ADAPTER_VERSION, deliveryTagAllowedForModel, formatSpeechDelivery, usesAngleDeliveryTags } from "./delivery.js";
import { effectiveCuePosition, sceneSpeechEnabled, type SpeechDirection } from "../../shared/speech-direction.js";
import { resolveVoiceForParagraph } from "./voice-resolution.js";
import { prepareSpeechText } from "../../shared/text-effects.js";
import { SpeechTransportError, type TtsProfileSnapshot, type TtsTransport } from "./transport.js";

/**
 * Frontend speech player for the CURRENT assistant paragraph.
 *
 * Design rules (see .cache/tts/HYPOTHESES.md):
 * - default-off: while disabled, inactive, hidden, or disposed, NO request is
 *   ever issued, no matter how many state updates arrive;
 * - one voice per whole paragraph (paragraph speaker metadata is name-level
 *   only; mixed narration/dialogue inside one paragraph is a documented limit);
 * - at most one in-flight synthesis request; no automatic retries; no prefetch;
 * - every boundary (cursor change, chat change, deactivate, hidden page,
 *   settings change, disposal) bumps the epoch, aborts the in-flight request,
 *   and drops any late completion — a stale response never plays and is never
 *   cached;
 * - an unconfigured voice yields a truthful "unconfigured" status, never a
 *   silent first-profile fallback;
 * - a session-only LRU blob cache; every object URL is revoked exactly once.
 */

export type SpeechCursor = {
  /** Source branch and delivery revision; omitted legacy callers are revision/swipe zero. */
  swipeId?:number;
  revision?:number;
  chatId: string;
  messageId: string;
  sourceFingerprint: string;
  paragraphIndex: number;
  text: string;
  /** Raw paragraph attribution: "" narrator, name, or null/undefined = unknown. */
  paragraphSpeaker: string | null | undefined;
  turnSpeaker: string;
  aliases?: readonly string[];
  poseExpressionId?: string | null;
  speechDirection?: SpeechDirection | undefined;
  speechDirections?: readonly SpeechDirection[] | undefined;
};

export type SpeechStatus =
  | { kind: "off" }
  | { kind: "idle"; speaker?: string }
  | { kind: "loading"; speaker?: string }
  | { kind: "playing"; speaker?: string }
  | { kind: "paused"; speaker?: string }
  | { kind: "blocked"; message: string }
  | { kind: "unconfigured"; message: string }
  | { kind: "error"; message: string };

/** Narrow audio-element surface so tests can inject a fake. */
export type SpeechAudioElement = {
  src: string;
  volume: number;
  playbackRate?: number;
  defaultPlaybackRate?: number;
  currentTime: number;
  duration?:number;
  paused?:boolean;
  ended?:boolean;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
};

export type SpeechControllerOptions = {
  transport: TtsTransport;
  onStatus?: (status: SpeechStatus) => void;
  onDelivery?: (delivery: SpeechDeliveryReadout) => void;
  onProgress?: (progress:SpeechPlaybackProgress|null) => void;
  createAudio?: () => SpeechAudioElement;
  createObjectUrl?: (blob: Blob) => string;
  revokeObjectUrl?: (url: string) => void;
  maxCacheItems?: number;
  maxCacheBytes?: number;
};

export type SpeechDeliveryReadout = {
  sceneAware: boolean;
  selected: SpeechDirection | undefined;
  last: { tag: string | null; source: "request" | "cache" } | null;
  marker?: SpeechTagMarker;
  audition?: {
    plainScript: string;
    directedScript: string;
    plainCached: boolean;
    directedCached: boolean;
    tagSupported: boolean;
    lastScript?: string;
    lastMode?: "plain" | "directed";
  };
};
export type SpeechTagMarker = { paragraphId: string; tag: string; before?: string; after?: string };

const DEFAULT_MAX_CACHE_ITEMS = 16;
const DEFAULT_MAX_CACHE_BYTES = 32 * 1024 * 1024;
const PROFILE_MEMO_TTL_MS = 30_000;

/** Prefer sentences and words, but honor the transport limit even for a single long token. */
export function splitSpeechChunks(text: string, maxChars = 1900): string[] {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length <= maxChars) return trimmed ? [trimmed] : [];
  const sentences = trimmed.split(/(?<=[.!?])\s+/u);
  const chunks: string[] = [];
  let current = "";
  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (current && current.length + 1 + sentence.length > maxChars) {
      chunks.push(current);
      current = "";
    }
    let remaining = sentence;
    while (remaining.length > maxChars) {
      const space = remaining.slice(0, maxChars + 1).search(/\s+\S*$/u);
      let end = space > 0 ? space : maxChars;
      const open = Math.max(remaining.lastIndexOf("<", end - 1), remaining.lastIndexOf("[", end - 1));
      if (open > 0) {
        const tag = /^(?:<[a-z -]{1,40}>|\[[a-z -]{1,40}\])/i.exec(remaining.slice(open));
        if (tag && open + tag[0].length > end) end = open;
      }
      const last = remaining.charCodeAt(end - 1);
      if (end > 1 && last >= 0xd800 && last <= 0xdbff) end--;
      chunks.push(remaining.slice(0, end));
      remaining = remaining.slice(end).trimStart();
    }
    if (remaining) current = current ? `${current} ${remaining}` : remaining;
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [trimmed];
}

function sameCursorIdentity(left: SpeechCursor, right: SpeechCursor): boolean {
  return left.chatId === right.chatId
    && left.messageId === right.messageId
    && (left.swipeId??0)===(right.swipeId??0)
    && left.sourceFingerprint === right.sourceFingerprint
    && left.paragraphIndex === right.paragraphIndex
    && left.text === right.text
    && (left.paragraphSpeaker ?? null) === (right.paragraphSpeaker ?? null)
    && left.turnSpeaker === right.turnSpeaker;
}

export class SpeechController {
  private readonly transport: TtsTransport;
  private readonly onProgress:(progress:SpeechPlaybackProgress|null)=>void;
  private audioListeners:Array<{type:string;listener:()=>void}>=[];
  private loadedUrl:string|null=null;
  private readonly onStatus: (status: SpeechStatus) => void;
  private readonly onDelivery: NonNullable<SpeechControllerOptions["onDelivery"]>;
  private lastDelivery: SpeechDeliveryReadout["last"] = null;
  private lastAuditionMeta: { script?: string; mode?: "plain" | "directed" } | null = null;
  private lastTagMarker: SpeechTagMarker | undefined;
  private lastSpokenTurn: { chatId: string; messageId: string; swipeId: number; paragraphIndex: number; speaker: string } | null = null;
  private readonly createAudio: () => SpeechAudioElement;
  private readonly createObjectUrl: (blob: Blob) => string;
  private readonly revokeObjectUrl: (url: string) => void;
  private readonly maxCacheItems: number;
  private readonly maxCacheBytes: number;

  private settings: SpeechSettings = DEFAULT_SPEECH_SETTINGS;
  private cursor: SpeechCursor | null = null;
  private active = false;
  private visible = true;
  private disposed = false;
  /** Any boundary bump invalidates in-flight work and late completions. */
  private epoch = 0;
  private inflight: AbortController | null = null;
  private prefetchAbort: AbortController | null = null;
  private readonly profileMemo = new Map<string, { snapshot: TtsProfileSnapshot; fetchedAt: number }>();
  private playbackRate = 1;
  /** Session LRU: cache key -> revocable object URL. Never stores failures. */
  private readonly cache = new Map<string, { url: string; extraUrls?: string[]; bytes: number }>();
  private cacheBytes = 0;
  private audio: SpeechAudioElement | null = null;
  /** Cache key currently loaded into the audio element (for pause/resume). */
  private loadedKey: string | null = null;
  private playState: "stopped" | "playing" | "paused" = "stopped";
  /** True while an audio.play() promise is unsettled; pause() during this window is remembered. */
  private starting = false;
  /** Shared audio may have a newer play owner while an older promise is unresolved. */
  private playAttempt=0;
  private pauseRequested = false;
  /** Autoplay may only start after one successful user-gesture play. */
  private gestureUnlocked = false;
  private status: SpeechStatus = { kind: "off" };

  constructor(options: SpeechControllerOptions) {
    this.transport = options.transport;
    this.onStatus = options.onStatus ?? (() => undefined);
    this.onDelivery = options.onDelivery ?? (() => undefined);
    this.onProgress=options.onProgress??(()=>undefined);
    this.createAudio = options.createAudio ?? (() => new Audio());
    this.createObjectUrl = options.createObjectUrl ?? ((blob) => URL.createObjectURL(blob));
    this.revokeObjectUrl = options.revokeObjectUrl ?? ((url) => URL.revokeObjectURL(url));
    this.maxCacheItems = options.maxCacheItems ?? DEFAULT_MAX_CACHE_ITEMS;
    this.maxCacheBytes = options.maxCacheBytes ?? DEFAULT_MAX_CACHE_BYTES;
  }

  getStatus(): SpeechStatus {
    return this.status;
  }

  setSettings(next: SpeechSettings): void {
    if (this.disposed) return;
    const previous = this.settings;
    this.settings = next;
    if (this.audio) this.audio.volume = next.volume;
    const voicesChanged = JSON.stringify({ ...previous, volume: 0, autoplay: false })
      !== JSON.stringify({ ...next, volume: 0, autoplay: false });
    if (voicesChanged) {
      this.lastDelivery = null;
      this.lastSpokenTurn = null;
      // A profile/voice/delivery change invalidates everything synthesized so far.
      this.profileMemo.clear();
      this.stop("settings-changed");
      this.clearCache();
      this.publishBaseline();
      this.warmProfileForCursor();
    }
  }

  setActive(active: boolean): void {
    if (this.disposed || this.active === active) return;
    this.active = active;
    if (!active) {
      this.lastSpokenTurn = null;
      this.stop("deactivated");
      this.clearCache();
    }
    this.publishBaseline();
  }

  setVisible(visible: boolean): void {
    if (this.disposed || this.visible === visible) return;
    this.visible = visible;
    if (!visible) {
      this.abortInflight("hidden");
      if (this.playState === "playing"||this.starting) this.pause();
      else if(this.playState!=="paused")this.publishBaseline();
      this.detachAudioListeners();this.onProgress(null);
    }else if(this.playState==='paused'&&this.loadedKey)this.publish({kind:'paused',...this.speakerLabel()});
    else this.publishBaseline();
  }

  /** Chat switch/fork: hard boundary — cursor, playback, and cache all reset. */
  onChatChanged(): void {
    if (this.disposed) return;
    this.cursor = null;
    this.lastDelivery = null;
    this.lastSpokenTurn = null;
    this.stop("chat-changed");
    this.clearCache();
    this.publishBaseline();
  }

  /**
   * Point at the current assistant paragraph. An IDENTICAL cursor (same chat,
   * message, fingerprint, paragraph, text) is a no-op so same-turn rebroadcasts
   * and image/asset updates never replay speech.
   */
  setCursor(cursor: SpeechCursor | null, options: { autoplay?: boolean } = {}): void {
    if (this.disposed) return;
    if (cursor && this.cursor && sameCursorIdentity(this.cursor, cursor)){this.cursor=cursor;this.publishDelivery();this.publishProgress();this.warmProfileForCursor();return;}
    this.lastDelivery = null;
    this.cursor = cursor;
    this.stop("cursor-changed");
    this.publishBaseline();
    this.warmProfileForCursor();
    if (cursor && options.autoplay !== false && this.settings.autoplay && this.gestureUnlocked && this.eligible()) {
      void this.playCurrent({ auto: true });
    }
  }

  private warmProfileForCursor(): void {
    if (this.disposed || !this.cursor || this.settings.deliveryMode !== "gemini-audio-tags" || !this.eligible()) return;
    const resolved = resolveVoiceForParagraph(this.settings, {
      chatId: this.cursor.chatId,
      paragraphSpeaker: this.cursor.paragraphSpeaker,
      turnSpeaker: this.cursor.turnSpeaker,
      ...(this.cursor.aliases !== undefined ? { aliases: this.cursor.aliases } : {}),
    });
    const connectionId = resolved.ref?.connectionId;
    if (!connectionId || this.profileMemo.has(connectionId)) return;
    const capturedEpoch = this.epoch;
    const warmAbort = new AbortController();
    void this.transport.getProfile(connectionId, warmAbort.signal).then((snapshot) => {
      if (this.disposed || this.epoch !== capturedEpoch) return;
      this.profileMemo.set(connectionId, { snapshot, fetchedAt: Date.now() });
      this.publishDelivery();
    }).catch(() => {});
  }

  pause(): void {
    if (this.disposed) return;
    if (this.starting) {
      // Playback was dispatched but audio.play() has not settled yet: remember
      // the pause so the post-await path settles to paused instead of playing.
      this.pauseRequested = true;
      this.audio?.pause();
      this.playState = "paused";
      this.publish({ kind: "paused", ...this.speakerLabel() });
      return;
    }
    if (this.inflight) {
      this.stop("paused during synthesis");
      return;
    }
    if (this.playState !== "playing") return;
    this.audio?.pause();
    this.playState = "paused";
    this.publish({ kind: "paused", ...this.speakerLabel() });
  }

  stop(reason: string): void {
    void reason;
    if (this.disposed) return;
    this.pauseRequested = false;
    this.starting = false;
    this.abortInflight(reason);
    this.detachAudioListeners();this.loadedUrl=null;
    if (this.audio && this.playState !== "stopped") {
      this.audio.pause();
      try { this.audio.currentTime = 0; } catch { /* not seekable yet */ }
    }
    this.playState = "stopped";
    this.loadedKey = null;
    this.publishBaseline();
  }

  /**
   * Manual Play/Resume for the current paragraph. This is the only entry point
   * that can start a synthesis request, and only when every eligibility gate
   * holds at dispatch time AND when the response arrives.
   */
  async playCurrent(options: { auto?: boolean; deliveryOverride?: "plain" | "directed" } = {}): Promise<void> {
    if (this.disposed || !this.settings.enabled) return;
    if (!this.eligible()) {
      this.publishBaseline();
      return;
    }
    const cursor = this.cursor!;
    const resolved = resolveVoiceForParagraph(this.settings, {
      chatId: cursor.chatId,
      paragraphSpeaker: cursor.paragraphSpeaker,
      turnSpeaker: cursor.turnSpeaker,
      ...(cursor.aliases !== undefined ? { aliases: cursor.aliases } : {}),
    });
    if (!resolved.ref) {
      const who = resolved.role === "narrator" ? "the narrator" : `“${resolved.speakerName}”`;
      this.publish({
        kind: "unconfigured",
        message: `No voice is set for ${who}. Choose one under Settings → Visual novel speech.`,
      });
      return;
    }
    // Resume without new requests when the same audio is merely paused. Every
    // boundary (cursor/settings/chat/close) clears the paused state, so a
    // paused player always holds audio for the current cursor and settings.
    // Profile-revision checking happens on each FRESH Play dispatch below.
    if (this.playState === "paused" && this.loadedKey !== null && this.audio && (!options.deliveryOverride || this.lastAuditionMeta?.mode === options.deliveryOverride)) {
      await this.tryPlay(this.audio, this.loadedKey, options.auto === true, this.epoch);
      return;
    }

    // A fresh restart must not keep old audio audible during metadata/synthesis waits.
    this.stop("superseded");
    const myEpoch = ++this.epoch;
    const abort = new AbortController();
    this.inflight = abort;
    this.publish({ kind: "loading", ...this.speakerLabel() });

    // Refresh the profile revision first (host DB read, never a provider call):
    // the cache key includes updated_at + model + effective voice + default-
    // parameter fingerprint, so a host-side profile edit can never silently
    // replay audio synthesized under the previous revision.
    let snapshot: TtsProfileSnapshot;
    try {
      snapshot = await this.transport.getProfile(resolved.ref.connectionId, abort.signal);
      this.profileMemo.set(resolved.ref.connectionId, { snapshot, fetchedAt: Date.now() });
    } catch (error) {
      if (this.inflight === abort) this.inflight = null;
      if (this.disposed || myEpoch !== this.epoch) return;
      if (error instanceof SpeechTransportError && error.kind === "timeout") {
        this.publish({ kind: "error", message: error.message });
        return;
      }
      if (error instanceof SpeechTransportError && error.kind === "aborted") {
        this.publishBaseline();
        return;
      }
      // Without current revision metadata we refuse to guess: no synthesis.
      this.publish({ kind: "error", message: error instanceof Error ? error.message : String(error) });
      return;
    }
    if (this.disposed || myEpoch !== this.epoch) return;

    const spoken = prepareSpeechText(cursor.text);
    const baseFormatted = options.deliveryOverride === "plain"
      ? { text: spoken, tag: null }
      : formatSpeechDelivery(spoken, cursor.text, this.settings, snapshot.model, cursor.speechDirections ?? cursor.speechDirection, cursor.poseExpressionId);
    const formatted = options.deliveryOverride === "plain"
      ? baseFormatted
      : this.applySpeakerHandoff(cursor, snapshot.model, baseFormatted);
    const outbound = formatted.text;
    const tag = formatted.tag;
    const effectiveVoice = resolved.ref.voice || snapshot.voice;
    const key = [
      "v" + DELIVERY_ADAPTER_VERSION,
      resolved.ref.connectionId,
      snapshot.updatedAt,
      snapshot.model,
      effectiveVoice,
      resolved.ref.parameters?.speed ?? "",
      snapshot.parametersFingerprint,
      outbound,
    ].join("\u0000");

    const cached = this.cache.get(key);
    this.lastDelivery = { tag, source: cached ? "cache" : "request" };
    this.lastAuditionMeta = {
      script: outbound,
      mode: options.deliveryOverride ?? (tag ? "directed" : "plain"),
    };
    const firstCue = cursor.speechDirections?.[0] ?? cursor.speechDirection;
    const firstPos = firstCue ? effectiveCuePosition(firstCue) : "after";
    this.lastTagMarker = tag ? {
      paragraphId: `${cursor.sourceFingerprint}:${cursor.paragraphIndex}`,
      tag,
      ...(!outbound.startsWith(tag) && firstCue
        ? (firstPos === "before" ? { before: firstCue.anchor } : { after: firstCue.anchor })
        : {}),
    } : undefined;
    this.publishDelivery();
    if (cached) {
      if (this.inflight === abort) this.inflight = null;
      // LRU touch.
      this.cache.delete(key);
      this.cache.set(key, cached);
      this.recordSpokenTurn(cursor);
      await this.playUrl(cached.url, key, myEpoch, options.auto === true, cached.extraUrls);
      return;
    }

    let parts: Blob[];
    try {
      parts = await this.synthesizePossiblyChunked(resolved.ref, outbound, abort.signal);
    } catch (error) {
      if (this.inflight === abort) this.inflight = null;
      if (this.disposed || myEpoch !== this.epoch) return; // superseded: stay quiet
      if (error instanceof SpeechTransportError && error.kind === "timeout") {
        this.publish({ kind: "error", message: error.message });
        return;
      }
      if (error instanceof SpeechTransportError && error.kind === "aborted") {
        this.publishBaseline();
        return;
      }
      this.publish({ kind: "error", message: error instanceof Error ? error.message : String(error) });
      return;
    }
    if (this.inflight === abort) this.inflight = null;
    // A response that lands after any boundary is dropped: never played, never cached.
    if (this.disposed || myEpoch !== this.epoch) return;
    const totalBytes = parts.reduce((sum, p) => sum + p.size, 0);
    if (totalBytes === 0) {
      this.publish({ kind: "error", message: "The TTS endpoint returned empty audio." });
      return;
    }
    const urls = parts.map((p) => this.createObjectUrl(p));
    const url = urls[0]!;
    const extraUrls = urls.length > 1 ? urls.slice(1) : undefined;
    this.cache.set(key, { url, ...(extraUrls ? { extraUrls } : {}), bytes: totalBytes });
    this.cacheBytes += totalBytes;
    // Protect the entry being played: eviction must take older entries first
    // and never revoke this URL before the element loads it.
    this.evictOverflow(key);
    this.recordSpokenTurn(cursor);
    await this.playUrl(url, key, myEpoch, options.auto === true, extraUrls);
  }

  private applyPlaybackRate(audio: SpeechAudioElement): void {
    if ("defaultPlaybackRate" in audio) {
      try { audio.defaultPlaybackRate = this.playbackRate; } catch { /* ignore */ }
    }
    if ("playbackRate" in audio) {
      try { audio.playbackRate = this.playbackRate; } catch { /* ignore */ }
    }
  }

  setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.5, Math.min(2, Number.isFinite(rate) ? rate : 1));
    this.playbackRate = clamped;
    if (this.audio) {
      this.applyPlaybackRate(this.audio);
    }
    this.publishProgress();
  }

  getPlaybackRate(): number {
    return this.playbackRate;
  }

  /**
   * Explicit lookahead prefetch for Zero-Gap Audiobook playback.
   * Strict guard: no-ops unless actively playing, visible, enabled, and not disposed.
   */
  prefetchCursor(nextCursor: SpeechCursor | null): void {
    if (this.disposed || !this.active || !this.visible || !this.settings.enabled || this.playState !== "playing" || !nextCursor) {
      return;
    }
    const resolved = resolveVoiceForParagraph(this.settings, {
      chatId: nextCursor.chatId,
      paragraphSpeaker: nextCursor.paragraphSpeaker,
      turnSpeaker: nextCursor.turnSpeaker,
      ...(nextCursor.aliases !== undefined ? { aliases: nextCursor.aliases } : {}),
    });
    if (!resolved.ref) return;
    if (this.prefetchAbort) {
      this.prefetchAbort.abort("superseded-prefetch");
    }
    const abort = new AbortController();
    this.prefetchAbort = abort;
    const myEpoch = this.epoch;
    const ref = resolved.ref;

    void (async () => {
      try {
        const snapshot = await this.getProfileCached(ref.connectionId, abort.signal);
        if (this.disposed || myEpoch !== this.epoch || abort.signal.aborted) return;
        const spoken = prepareSpeechText(nextCursor.text);
        if (!spoken.trim()) return;
        const formatted = formatSpeechDelivery(spoken, nextCursor.text, this.settings, snapshot.model, nextCursor.speechDirections ?? nextCursor.speechDirection, nextCursor.poseExpressionId);
        const prevTurn = this.cursor ? {
          chatId: this.cursor.chatId,
          messageId: this.cursor.messageId,
          swipeId: this.cursor.swipeId ?? 0,
          paragraphIndex: this.cursor.paragraphIndex,
          speaker: this.resolvedSpeakerKey(this.cursor),
        } : undefined;
        const { text: outbound } = this.applySpeakerHandoff(nextCursor, snapshot.model, formatted, prevTurn);
        const effectiveVoice = ref.voice || snapshot.voice;
        const key = [
          "v" + DELIVERY_ADAPTER_VERSION,
          ref.connectionId,
          snapshot.updatedAt,
          snapshot.model,
          effectiveVoice,
          ref.parameters?.speed ?? "",
          snapshot.parametersFingerprint,
          outbound,
        ].join("\u0000");
        if (this.cache.has(key)) return;
        const blobs = await this.synthesizePossiblyChunked(ref, outbound, abort.signal);
        const totalBytes = blobs.reduce((sum, p) => sum + p.size, 0);
        if (this.disposed || myEpoch !== this.epoch || abort.signal.aborted || totalBytes === 0) return;
        const urls = blobs.map((p) => this.createObjectUrl(p));
        const url = urls[0]!;
        const extraUrls = urls.length > 1 ? urls.slice(1) : undefined;
        this.cache.set(key, { url, ...(extraUrls ? { extraUrls } : {}), bytes: totalBytes });
        this.cacheBytes += totalBytes;
        this.evictOverflow(key);
      } catch {
        // Prefetch failures are silently ignored; never affect active playback or cache.
      } finally {
        if (this.prefetchAbort === abort) this.prefetchAbort = null;
      }
    })();
  }

  private async getProfileCached(connectionId: string, signal: AbortSignal): Promise<TtsProfileSnapshot> {
    const hit = this.profileMemo.get(connectionId);
    if (hit && Date.now() - hit.fetchedAt < PROFILE_MEMO_TTL_MS) {
      return hit.snapshot;
    }
    const snapshot = await this.transport.getProfile(connectionId, signal);
    this.profileMemo.set(connectionId, { snapshot, fetchedAt: Date.now() });
    return snapshot;
  }

  private async synthesizePossiblyChunked(
    ref: Parameters<TtsTransport["synthesize"]>[0]["ref"],
    outbound: string,
    signal: AbortSignal,
  ): Promise<Blob[]> {
    if (outbound.length <= 2000) {
      const part = await this.transport.synthesize({ ref, text: outbound }, signal);
      return part.size > 0 ? [part] : [];
    }
    const chunks = splitSpeechChunks(outbound, 1900);
    const blobs: Blob[] = [];
    for (const chunk of chunks) {
      if (signal.aborted) break;
      const part = await this.transport.synthesize({ ref, text: chunk }, signal);
      if (part.size > 0) blobs.push(part);
    }
    if (blobs.length <= 1) return blobs;
    const mime = blobs[0]?.type || "audio/mpeg";
    if (/mpeg|mp3/i.test(mime)) {
      return [new Blob(blobs, { type: mime })];
    }
    return blobs;
  }

  dispose(): void {
    this.profileMemo.clear();
    if (this.disposed) return;
    this.pauseRequested = false;
    this.starting = false;
    this.abortInflight("disposed");
    this.detachAudioListeners();this.loadedUrl=null;this.onProgress(null);
    if (this.audio) {
      this.audio.pause();

      this.audio.src = "";
    }
    this.playState = "stopped";
    this.loadedKey = null;
    this.lastSpokenTurn = null;
    this.clearCache();
    this.disposed = true;
  }

  /* ----------------------------------------------------------------------- */

  private resolvedSpeakerKey(cursor: SpeechCursor): string {
    const attributed = cursor.paragraphSpeaker;
    const name = attributed === undefined || attributed === null ? cursor.turnSpeaker : attributed;
    return name.trim().toLocaleLowerCase() || "__narrator__";
  }

  private recordSpokenTurn(cursor: SpeechCursor): void {
    this.lastSpokenTurn = {
      chatId: cursor.chatId,
      messageId: cursor.messageId,
      swipeId: cursor.swipeId ?? 0,
      paragraphIndex: cursor.paragraphIndex,
      speaker: this.resolvedSpeakerKey(cursor),
    };
  }

  /**
   * Gemini 3.x multi-speaker acoustic reset: when switching speakers between
   * paragraphs in the same turn, prepend `<breath> ` if the passage does not
   * already open with an inline tag, reducing voice bleed across turns.
   */
  private applySpeakerHandoff(
    _cursor: SpeechCursor,
    _model: string,
    formatted: { text: string; tag: string | null },
    _precedingTurn?: { chatId: string; messageId: string; swipeId: number; paragraphIndex: number; speaker: string } | null,
  ): { text: string; tag: string | null } {
    return formatted;
  }

  private eligible(): boolean {
    return !this.disposed
      && this.settings.enabled
      && this.active
      && this.visible
      && this.cursor !== null
      && prepareSpeechText(this.cursor.text).length > 0;
  }

  private speakerLabel(): { speaker?: string } {
    const cursor = this.cursor;
    if (!cursor) return {};
    const attributed = cursor.paragraphSpeaker;
    const name = attributed === undefined || attributed === null ? cursor.turnSpeaker : attributed;
    return name.trim() ? { speaker: name } : { speaker: "Narrator" };
  }

  private publish(status: SpeechStatus): void {
    this.status = status;
    this.onStatus(status);
    this.publishDelivery();
    this.publishProgress();
  }

  private publishDelivery(): void {
    const sceneAware = sceneSpeechEnabled(this.settings);
    const eligible = this.eligible();
    let audition: SpeechDeliveryReadout["audition"] | undefined;
    let previewMarker: SpeechTagMarker | undefined;
    if (eligible && this.cursor) {
      const resolved = resolveVoiceForParagraph(this.settings, {
        chatId: this.cursor.chatId,
        paragraphSpeaker: this.cursor.paragraphSpeaker,
        turnSpeaker: this.cursor.turnSpeaker,
        ...(this.cursor.aliases !== undefined ? { aliases: this.cursor.aliases } : {}),
      });
      const snapshot = resolved.ref ? this.profileMemo.get(resolved.ref.connectionId)?.snapshot : undefined;
      const plainScript = prepareSpeechText(this.cursor.text);
      const baseDirected = formatSpeechDelivery(
        plainScript,
        this.cursor.text,
        this.settings,
        snapshot?.model ?? "",
        this.cursor.speechDirections ?? this.cursor.speechDirection,
        this.cursor.poseExpressionId,
      );
      const directed = this.applySpeakerHandoff(this.cursor, snapshot?.model ?? "", baseDirected);
      if (directed.tag) {
        const firstCue = this.cursor.speechDirections?.[0] ?? this.cursor.speechDirection;
        const firstPos = firstCue ? effectiveCuePosition(firstCue) : "after";
        previewMarker = {
          paragraphId: `${this.cursor.sourceFingerprint}:${this.cursor.paragraphIndex}`,
          tag: directed.tag,
          ...(!directed.text.startsWith(directed.tag) && firstCue
            ? (firstPos === "before" ? { before: firstCue.anchor } : { after: firstCue.anchor })
            : {}),
        };
      }
      const hasCached = (script: string): boolean => {
        for (const k of this.cache.keys()) {
          if (k.endsWith(`\u0000${script}`)) return true;
        }
        return false;
      };
      audition = {
        plainScript,
        directedScript: directed.text,
        plainCached: hasCached(plainScript),
        directedCached: hasCached(directed.text),
        tagSupported: this.settings.deliveryMode === "gemini-audio-tags",
        ...(this.lastAuditionMeta?.script ? { lastScript: this.lastAuditionMeta.script } : {}),
        ...(this.lastAuditionMeta?.mode ? { lastMode: this.lastAuditionMeta.mode } : {}),
      };
    }
    const currentParagraphId = this.cursor ? `${this.cursor.sourceFingerprint}:${this.cursor.paragraphIndex}` : "";
    const activeMarker = eligible
      ? (this.lastDelivery?.tag && this.lastTagMarker?.paragraphId === currentParagraphId ? this.lastTagMarker : previewMarker)
      : undefined;
    this.onDelivery({
      sceneAware,
      selected: sceneAware && eligible ? this.cursor?.speechDirection : undefined,
      last: eligible ? this.lastDelivery : null,
      ...(activeMarker ? { marker: activeMarker } : {}),
      ...(audition ? { audition } : {}),
    });
  }

  private publishBaseline(): void {
    if (this.disposed) return;
    this.publish(this.eligible() ? { kind: "idle", ...this.speakerLabel() } : { kind: "off" });
  }

  private abortInflight(reason: string): void {
    this.epoch += 1;
    if (this.inflight) {
      const controller = this.inflight;
      this.inflight = null;
      controller.abort(reason);
    }
    if (this.prefetchAbort) {
      const pre = this.prefetchAbort;
      this.prefetchAbort = null;
      pre.abort(reason);
    }
  }

  private ensureAudio(): SpeechAudioElement {
    if (!this.audio) {
      this.audio = this.createAudio();

    }
    this.audio.volume = this.settings.volume;
    this.applyPlaybackRate(this.audio);
    return this.audio;
  }

  private queuedChunkUrls: string[] = [];
  private publishProgress():void{this.onProgress(this.playState==='playing'&&!this.starting&&this.eligible()&&this.loadedKey&&this.audio&&this.loadedUrl===this.audio.src?speechPlaybackProgress(this.cursor!,this.audio.currentTime,this.audio.duration,this.playbackRate):null);}
  private detachAudioListeners():void{if(this.audio)for(const {type,listener}of this.audioListeners)this.audio.removeEventListener(type,listener);this.audioListeners=[];}
  private bindAudioListeners(audio:SpeechAudioElement,key:string,epoch:number):void{
    this.detachAudioListeners();
    const owns=()=>!this.disposed&&epoch===this.epoch&&this.audio===audio&&this.loadedKey===key&&this.loadedUrl===audio.src;
    const bind=(type:string,listener:()=>void)=>{audio.addEventListener(type,listener);this.audioListeners.push({type,listener});};
    for(const type of ['timeupdate','durationchange','loadedmetadata','seeked'])bind(type,()=>{if(owns()){if(type==='loadedmetadata')this.applyPlaybackRate(audio);this.publishProgress();}});
    bind('play',()=>{if(owns())this.applyPlaybackRate(audio);});
    bind('seeking',()=>{if(owns())this.onProgress(null);});
    bind('pause',()=>{if(owns()&&audio.paused===true&&!audio.ended&&this.playState==='playing'){this.playState='paused';this.publish({kind:'paused',...this.speakerLabel()});}});
    bind('ended',()=>{
      if(!owns()||audio.ended===false)return;
      const nextChunk=this.queuedChunkUrls.shift();
      if(nextChunk){void this.playUrl(nextChunk,key,epoch,true,this.queuedChunkUrls);return;}
      this.playState='stopped';this.publishBaseline();
    });
    bind('error',()=>{if(!owns())return;this.queuedChunkUrls=[];this.stop('media-error');this.publish({kind:'error',message:'Paragraph audio could not be played. Press Play to try again.'});});
  }

  private async playUrl(url: string, key: string, myEpoch: number, auto: boolean, extraUrls?: readonly string[]): Promise<void> {
    // A boundary that lands before the element is touched must leave it alone:
    // never point shared audio at a stale URL.
    if (myEpoch !== this.epoch || this.disposed) return;
    this.queuedChunkUrls = extraUrls ? [...extraUrls] : [];
    const audio = this.ensureAudio();
    audio.src = url;
    this.applyPlaybackRate(audio);
    this.loadedUrl=url;
    try { audio.currentTime = 0; } catch { /* not seekable yet */ }
    if (myEpoch !== this.epoch || this.disposed) return;
    this.loadedKey = key;
    await this.tryPlay(audio, key, auto, myEpoch);
  }

  private async tryPlay(audio: SpeechAudioElement, key: string, auto: boolean, myEpoch: number): Promise<void> {
    const attempt=++this.playAttempt;
    audio.volume = this.settings.volume;
    this.applyPlaybackRate(audio);
    this.starting = true;
    this.bindAudioListeners(audio,key,myEpoch);
    try {
      await audio.play();
    } catch (error) {
      if(attempt!==this.playAttempt)return;
      this.starting = false;
      // A stop/dispose that lands while play() is pending already published
      // its own state; a late rejection must not overwrite it or resurrect.
      if (this.disposed || myEpoch !== this.epoch) return;
      this.pauseRequested = false;
      this.playState = "paused";
      this.loadedKey = key;
      // Browser autoplay policy rejection is expected for auto starts; a manual
      // gesture Play from the dock is the recovery path. Never retried silently.
      this.publish({
        kind: "blocked",
        message: auto
          ? "The browser blocked automatic sound. Press Play once to allow speech."
          : `Playback was blocked: ${error instanceof Error ? error.message : String(error)}`,
      });
      return;
    }
    if(attempt!==this.playAttempt)return;
    this.starting = false;
    // Late success after stop/dispose: pause the element again and stay quiet.
    if (this.disposed || myEpoch !== this.epoch) {
      try { audio.pause(); } catch { /* already torn down */ }
      return;
    }
    if (this.pauseRequested) {
      this.pauseRequested = false;
      try { audio.pause(); } catch { /* not pausable yet */ }
      this.playState = "paused";
      this.loadedKey = key;
      this.publish({ kind: "paused", ...this.speakerLabel() });
      return;
    }
    if (!auto) this.gestureUnlocked = true;
    this.applyPlaybackRate(audio);
    this.playState = "playing";
    this.publish({ kind: "playing", ...this.speakerLabel() });
  }

  /**
   * Evict oldest entries while over either cap. `protectKey` (the entry being
   * played, if any) is evicted last: older entries go first, and a lone
   * oversized entry is kept over the byte cap so its URL stays valid for the
   * element. Everything removed here is revoked exactly once.
   */
  private evictOverflow(protectKey?: string): void {
    while (this.cache.size > this.maxCacheItems || this.cacheBytes > this.maxCacheBytes) {
      const oldestEvictable = (): string | undefined => {
        let fallback: string | undefined;
        for (const candidate of this.cache.keys()) {
          if (candidate === this.loadedKey || candidate === protectKey) {
            fallback ??= candidate;
            continue;
          }
          return candidate;
        }
        return fallback;
      };
      const victim = oldestEvictable();
      if (victim === undefined) break;
      const entry = this.cache.get(victim)!;
      if (victim === this.loadedKey || victim === protectKey) {
        // A URL the element holds (or is about to load) cannot be revoked yet.
        // Keep a lone entry cached over the cap; otherwise drop tracking and
        // revoke later at clearCache/dispose, after the element moved on.
        if (this.cache.size === 1) break;
        this.cache.delete(victim);
        this.cacheBytes -= entry.bytes;
        this.pendingRevoke.push(entry.url);
        for (const extraUrl of entry.extraUrls ?? []) this.pendingRevoke.push(extraUrl);
        continue;
      }
      this.cache.delete(victim);
      this.cacheBytes -= entry.bytes;
      this.revokeObjectUrl(entry.url);
      for (const extraUrl of entry.extraUrls ?? []) this.revokeObjectUrl(extraUrl);
    }
  }

  private pendingRevoke: string[] = [];

  private clearCache(): void {
    for (const entry of this.cache.values()) {
      this.revokeObjectUrl(entry.url);
      for (const extraUrl of entry.extraUrls ?? []) this.revokeObjectUrl(extraUrl);
    }
    this.cache.clear();
    this.cacheBytes = 0;
    for (const url of this.pendingRevoke.splice(0)) this.revokeObjectUrl(url);
    if (this.audio) this.audio.src = "";
    this.loadedKey = null;
  }
}
