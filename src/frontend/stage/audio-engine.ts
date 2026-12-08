import { AmbientSynth, type FoleyKind } from "./ambient-synth.js";

export interface AudioPlayerElement {
  src: string;
  volume: number;
  loop: boolean;
  paused: boolean;
  currentTime: number;
  play(): Promise<void>;
  pause(): void;
  addEventListener(event: string, listener: (...args: unknown[]) => void): void;
  removeEventListener(event: string, listener: (...args: unknown[]) => void): void;
}

export type AudioFactory = (src: string) => AudioPlayerElement;

export function createMockAudioPlayer(src: string): AudioPlayerElement {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  let currentVolume = 1;
  let isPaused = true;

  return {
    src,
    loop: false,
    currentTime: 0,
    get volume() {
      return currentVolume;
    },
    set volume(val: number) {
      currentVolume = Math.max(0, Math.min(1, val));
    },
    get paused() {
      return isPaused;
    },
    async play() {
      isPaused = false;
      const playListeners = listeners.get("play");
      playListeners?.forEach((fn) => fn());
    },
    pause() {
      isPaused = true;
      const pauseListeners = listeners.get("pause");
      pauseListeners?.forEach((fn) => fn());
    },
    addEventListener(event: string, listener: (...args: unknown[]) => void) {
      if (!listeners.has(event)) {
        listeners.set(event, new Set());
      }
      listeners.get(event)!.add(listener);
    },
    removeEventListener(event: string, listener: (...args: unknown[]) => void) {
      listeners.get(event)?.delete(listener);
    },
  };
}

export function formatAudioUrl(src: string): string {
  const trimmed = src.trim();
  if (!trimmed) return "";
  if (/^[a-zA-Z]:[\\/]/.test(trimmed)) {
    return `file:///${trimmed.replace(/\\/g, "/")}`;
  }
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !/^\/(?:api|assets|static|audio|music|sfx|extensions|public|media|files)\//i.test(trimmed)) {
    return `file://${trimmed}`;
  }
  return trimmed;
}

function defaultAudioFactory(src: string): AudioPlayerElement {
  const formatted = formatAudioUrl(src);
  if (typeof Audio !== "undefined") {
    const audio = new Audio(formatted);
    return audio as unknown as AudioPlayerElement;
  }
  return createMockAudioPlayer(formatted);
}

export type TimerHandle = unknown;

export interface AudioEngineOptions {
  bgmVolume?: number;
  sfxVolume?: number;
  ambientVolume?: number;
  builtInAudioEnabled?: boolean;
  crossfadeDuration?: number;
  /** F12: duration of the eased presentation-duck ramp. 0 restores instant steps. */
  attenuationRampMs?: number;
  audioFactory?: AudioFactory;
  now?: () => number;
  setInterval?: (handler: () => void, timeout?: number) => TimerHandle;
  clearInterval?: (handle: TimerHandle) => void;
}

interface ActiveBgm {
  /** Fade envelope independent of global music volume and presentation attenuation. */
  gain: number;
  player: AudioPlayerElement;
  src: string;
  fadeTimer?: TimerHandle | undefined;
  /** F12: timer driving the eased attenuation ramp, independent of fadeTimer. */
  attenTimer?: TimerHandle | undefined;
  /** Effective attenuation while a ramp is in flight; equals bgmAttenuation when idle. */
  attenLevel: number;
  speechLevel:number;
  speechTimer?:TimerHandle|undefined;
}

const DEFAULT_CROSSFADE_DURATION_MS = 1500;
/** F12: ducking ("Quiet"/"Mute" boundaries) eases over this window by default. */
const DEFAULT_ATTENUATION_RAMP_MS = 420;
/** F14: stalled SFX elements that never fire ended/error must not accumulate forever. */
export const MAX_ACTIVE_SFX = 32;

export class AudioEngine {
  private bgmVolume: number;
  private bgmAttenuation=1;
  private speechDucking=1;
  private readonly bgmTracks=new Set<ActiveBgm>();
  private unlockCleanup: (() => void) | null = null;
  private sfxVolume: number;
  private readonly crossfadeDuration: number;
  private readonly attenuationRampMs: number;
  private readonly audioFactory: AudioFactory;
  private readonly now: () => number;
  private readonly setInterval: (handler: () => void, timeout?: number) => TimerHandle;
  private readonly clearInterval: (handle: TimerHandle) => void;
  private activeBgm: ActiveBgm | null = null;
  private activeSfx = new Map<AudioPlayerElement, () => void>();
  private destroyed = false;
  private readonly ambientSynth = new AmbientSynth();

  constructor(options: AudioEngineOptions = {}) {
    this.bgmVolume = Math.max(0, Math.min(1, options.bgmVolume ?? 0.7));
    this.sfxVolume = Math.max(0, Math.min(1, options.sfxVolume ?? 0.8));
    this.ambientSynth.setVolume(options.ambientVolume ?? 0.45);
    this.ambientSynth.setEnabled(options.builtInAudioEnabled ?? true);
    this.crossfadeDuration = options.crossfadeDuration ?? DEFAULT_CROSSFADE_DURATION_MS;
    this.attenuationRampMs = options.attenuationRampMs ?? DEFAULT_ATTENUATION_RAMP_MS;
    this.audioFactory = options.audioFactory ?? defaultAudioFactory;
    this.now = options.now ?? (() => Date.now());
    this.setInterval = options.setInterval ?? ((handler, timeout) => setInterval(handler, timeout));
    this.clearInterval = options.clearInterval ?? ((handle) => clearInterval(handle as ReturnType<typeof setInterval>));
  }

  getBgmVolume(): number {
    return this.bgmVolume;
  }

  setBgmVolume(volume: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, volume));
    for(const item of this.bgmTracks)this.setTrackVolume(item,item===this.activeBgm&&item.fadeTimer===undefined?1:item.gain);
  }

  /**
   * Presentation-only gain: keep the track and its playback position. F12 —
   * the factor eases in over `attenuationRampMs` instead of snapping, so a
   * "Quiet"/"Mute" boundary reads as a deliberate music-bed change. The ramp
   * timer is independent of the crossfade envelope (fadeTimer); retargeting
   * mid-ramp starts again from the level currently heard.
   */
  setBgmAttenuation(factor:number,rampMs:number=this.attenuationRampMs):void {
    const next=Number.isFinite(factor)?Math.max(0,Math.min(1,factor)):1;
    const previous=this.bgmAttenuation;
    if(previous===next)return;
    this.bgmAttenuation=next;
    for(const item of this.bgmTracks){
      this.clearAtten(item);
      if(rampMs<=0||previous===next){
        item.attenLevel=next;
        this.setTrackVolume(item,item.gain);
        continue;
      }
      const startLevel=item.attenLevel;
      const startedAt=this.now();
      const intervalMs=25;
      item.attenTimer=this.setInterval(()=>{
        const progress=Math.min(1,(this.now()-startedAt)/rampMs);
        // Ease-out: fast initial duck, gentle settle.
        const eased=1-(1-progress)*(1-progress);
        item.attenLevel=startLevel+(next-startLevel)*eased;
        this.setTrackVolume(item,item.gain);
        if(progress>=1){
          this.clearAtten(item);
          item.attenLevel=next;
          this.setTrackVolume(item,item.gain);
        }
      },intervalMs);
    }
  }

  private clearAtten(item:ActiveBgm):void {
    if(item.attenTimer!==undefined){
      this.clearInterval(item.attenTimer);
      item.attenTimer=undefined;
    }
  }

  /** Duck BGM while speech/TTS playback is active, then restore cleanly. */
  setSpeechDucking(active:boolean):void {
    if(this.destroyed)return;
    this.ambientSynth.setSpeechDucking(active);
    const next=active?0.38:1;if(this.speechDucking===next)return;this.speechDucking=next;
    for(const item of this.bgmTracks){
      this.clearSpeech(item);const start=item.speechLevel,startedAt=this.now(),duration=this.attenuationRampMs;
      if(duration<=0){item.speechLevel=next;this.setTrackVolume(item,item.gain);continue;}
      item.speechTimer=this.setInterval(()=>{const progress=Math.min(1,(this.now()-startedAt)/duration),eased=1-(1-progress)*(1-progress);item.speechLevel=start+(next-start)*eased;this.setTrackVolume(item,item.gain);if(progress>=1){this.clearSpeech(item);item.speechLevel=next;this.setTrackVolume(item,item.gain);}},25);
    }
  }
  private clearSpeech(item:ActiveBgm):void{if(item.speechTimer!==undefined){this.clearInterval(item.speechTimer);item.speechTimer=undefined;}}

  private setTrackVolume(item:ActiveBgm,gain:number):void {
    item.gain=Math.max(0,Math.min(1,gain));
    item.player.volume=item.gain*this.bgmVolume*item.speechLevel*item.attenLevel;  }

  setAmbientVolume(volume: number): void {
    if (this.destroyed) return;
    this.ambientSynth.setVolume(volume);
  }

  setBuiltInAudioEnabled(enabled: boolean): void {
    if (this.destroyed) return;
    this.ambientSynth.setEnabled(enabled);
  }

  setAtmosphere(preset?: string | null, options: { indoor?: boolean } = {}): void {
    if (this.destroyed) return;
    this.ambientSynth.setAtmosphere(preset, options);
  }

  playFoley(kind: FoleyKind, volumeScale = 1): void {
    if (this.destroyed) return;
    const scaled = Math.max(0, Math.min(1, this.sfxVolume * volumeScale));
    this.ambientSynth.playFoley(kind, scaled);
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    for (const sfx of this.activeSfx.keys()) {
      sfx.volume = this.sfxVolume;
    }
  }

  getCurrentBgm(): string | null {
    return this.activeBgm?.src ?? null;
  }

  /**
   * Play or crossfade to a new BGM track.
   * If the track is already playing, maintains playback and ensures volume is restored.
   * If a previous track is playing, smoothly fades it out over 1.5s while fading in the new track.
   */
  playBgm(src: string, options: { crossfadeDuration?: number } = {}): void {
    if (this.destroyed) return;
    const cleanSrc = src ? src.trim() : "";
    if (!cleanSrc) {
      this.stopBgm(options);
      return;
    }
    this.ambientSynth.setUserTrackActive(true);

    const duration = options.crossfadeDuration ?? this.crossfadeDuration;

    // Already playing the exact same track?
    if (this.activeBgm && this.activeBgm.src === cleanSrc) {
      if (this.activeBgm.player.paused) {
        this.activeBgm.player.play().catch(() => {
          this.scheduleAutoplayUnlock();
        });
      }
      this.fadeVolume(this.activeBgm, 1, duration);
      return;
    }

    // Rescue an in-flight fading track matching the requested source instead of spawning a duplicate element.
    const rescue = [...this.bgmTracks].find((item) => item !== this.activeBgm && item.src === cleanSrc);
    if (rescue) {
      if (this.activeBgm) {
        this.fadeOutAndCleanup(this.activeBgm, duration);
        this.activeBgm = null;
      }
      this.clearFade(rescue);
      this.activeBgm = rescue;
      if (rescue.player.paused) {
        rescue.player.play().catch(() => {
          this.scheduleAutoplayUnlock();
        });
      }
      this.fadeVolume(rescue, 1, duration);
      return;
    }

    // Fade out previous active track
    if (this.activeBgm) {
      this.fadeOutAndCleanup(this.activeBgm, duration);
      this.activeBgm = null;
    }

    // Create and start new BGM track
    const player = this.audioFactory(cleanSrc);
    player.loop = true;
    player.volume = 0;

    const bgm: ActiveBgm = { player, src: cleanSrc, gain:0, attenLevel:this.bgmAttenuation,speechLevel:this.speechDucking };
    this.bgmTracks.add(bgm);
    this.activeBgm = bgm;

    player.play().catch(() => {
      // Browser autoplay policy blocked initial playback; unlock on next user gesture.
      this.scheduleAutoplayUnlock();
    });

    this.fadeVolume(bgm, 1, duration);
  }

  /**
   * Stop current BGM with a smooth fade-out.
   */
  stopBgm(options: { fadeDuration?: number; crossfadeDuration?: number } = {}): void {
    this.clearAutoplayUnlock();
    const duration = options.fadeDuration ?? options.crossfadeDuration ?? this.crossfadeDuration;
    for (const item of [...this.bgmTracks]) {
      this.fadeOutAndCleanup(item, duration);
    }
    this.activeBgm = null;
    this.ambientSynth.setUserTrackActive(false);
  }

  /**
   * Play a one-shot SFX cue.
   */
  playSfx(src: string, options: { volume?: number } = {}): void {
    if (this.destroyed) return;
    const cleanSrc = src ? src.trim() : "";
    if (!cleanSrc || this.sfxVolume <= 0) return;

    // Enforce the cap before creating/wiring a new element. An evicted player
    // detaches ended/error listeners so its closure graph never leaks.
    if (this.activeSfx.size >= MAX_ACTIVE_SFX) {
      const oldest = this.activeSfx.entries().next().value;
      if (oldest) {
        const [oldPlayer, oldCleanup] = oldest;
        oldPlayer.pause();
        oldPlayer.removeEventListener("ended", oldCleanup);
        oldPlayer.removeEventListener("error", oldCleanup);
        this.activeSfx.delete(oldPlayer);
      }
    }
    const player = this.audioFactory(cleanSrc);
    player.loop = false;
    const sfxVol = Math.max(0, Math.min(1, (options.volume ?? 1) * this.sfxVolume));
    player.volume = sfxVol;

    const onEnded = () => {
      this.activeSfx.delete(player);
      player.removeEventListener("ended", onEnded);
      player.removeEventListener("error", onEnded);
    };

    player.addEventListener("ended", onEnded);
    player.addEventListener("error", onEnded);
    this.activeSfx.set(player, onEnded);

    player.play().catch(() => {
      onEnded();
    });
  }

  /**
   * Stop all audio immediately.
   */
  stopAll(): void {
    for(const item of this.bgmTracks){this.clearFade(item);this.clearAtten(item);this.clearSpeech(item);item.player.pause();}
    this.bgmTracks.clear();
    this.activeBgm = null;
    for (const [sfx, cleanup] of this.activeSfx.entries()) {
      sfx.pause();
      sfx.removeEventListener("ended", cleanup);
      sfx.removeEventListener("error", cleanup);
    }
    this.activeSfx.clear();
    this.ambientSynth.setUserTrackActive(false);
    this.ambientSynth.stop();
  }

  getSharedAudioContext(): AudioContext | null {
    return this.ambientSynth.getContext();
  }

  destroy(): void {
    this.destroyed = true;
    this.clearAutoplayUnlock();
    this.stopAll();
    this.ambientSynth.dispose();
  }

  private scheduleAutoplayUnlock(): void {
    if (this.destroyed || this.unlockCleanup || typeof window === "undefined" || typeof window.addEventListener !== "function") {
      return;
    }
    const onGesture = (): void => {
      this.clearAutoplayUnlock();
      if (this.destroyed) return;
      const ctx = this.ambientSynth.getContext();
      if (ctx && ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      if (this.activeBgm?.player.paused) {
        this.activeBgm.player.play().catch(() => {});
      }
    };
    window.addEventListener("pointerdown", onGesture, { once: true, passive: true });
    window.addEventListener("keydown", onGesture, { once: true, passive: true });
    this.unlockCleanup = () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }

  private clearAutoplayUnlock(): void {
    if (!this.unlockCleanup) return;
    this.unlockCleanup();
    this.unlockCleanup = null;
  }

  private clearFade(item: ActiveBgm): void {
    if (item.fadeTimer !== undefined) {
      this.clearInterval(item.fadeTimer);
      item.fadeTimer = undefined;
    }
  }

  private fadeVolume(item: ActiveBgm, targetVolume: number, durationMs: number): void {
    this.clearFade(item);
    if (durationMs <= 0) {
      this.setTrackVolume(item,targetVolume);
      return;
    }

    const startVolume = item.gain;
    const startTime = this.now();
    const intervalMs = 25;

    item.fadeTimer = this.setInterval(() => {
      const elapsed = this.now() - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 0.5 - 0.5 * Math.cos(progress * Math.PI);
      const newVolume = startVolume + (targetVolume - startVolume) * eased;
      this.setTrackVolume(item,newVolume);

      if (progress >= 1) {
        this.clearFade(item);
        this.setTrackVolume(item,targetVolume);
      }
    }, intervalMs);
  }

  private fadeOutAndCleanup(item: ActiveBgm, durationMs: number): void {
    this.clearFade(item);

    if (durationMs <= 0) {
      item.player.pause();
      this.clearAtten(item);this.clearSpeech(item);
      this.bgmTracks.delete(item);
      return;
    }

    const startVolume = item.gain;
    const startTime = this.now();
    const intervalMs = 25;

    item.fadeTimer = this.setInterval(() => {
      const elapsed = this.now() - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 0.5 - 0.5 * Math.cos(progress * Math.PI);
      const newVolume = startVolume * (1 - eased);
      this.setTrackVolume(item,newVolume);

      if (progress >= 1) {
        this.clearFade(item);
        this.clearAtten(item);this.clearSpeech(item);
        item.player.pause();
        this.bgmTracks.delete(item);
      }
    }, intervalMs);
  }
}
