import type { TypewriterAudioMode } from "../../shared/reader-preferences.js";
export type { TypewriterAudioMode };

/**
 * Web Audio procedural typewriter click/blip synthesizer.
 * Completely self-contained, zero external network sound assets, zero latency.
 */
export class TypewriterAudioSynthesizer {
  private ctx: AudioContext | null = null;
  private ownsContext = false;
  private clickNoiseBuffer: AudioBuffer | null = null;
  private mode: TypewriterAudioMode = "blip";
  private speakerName = "";
  private volume = 0.35;
  private lastPlayTime = 0;
  private readonly minIntervalMs = 30;

  constructor(mode: TypewriterAudioMode = "blip", volume = 0.35) {
    this.mode = mode;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  setMode(mode: TypewriterAudioMode): void {
    this.mode = mode;
  }

  setSpeaker(speaker?: string | null): void {
    this.speakerName = (speaker ?? "").trim().toLowerCase();
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
  }

  getMode(): TypewriterAudioMode {
    return this.mode;
  }

  private jitter(base: number, spread = 0.05): number {
    return base * (1 + (Math.random() * 2 - 1) * spread);
  }

  setSharedContext(ctx: AudioContext | null): void {
    if (!ctx) return;
    if (this.ctx && this.ctx !== ctx && this.ownsContext && this.ctx.state !== "closed") {
      this.ctx.close().catch(() => {});
    }
    this.ctx = ctx;
    this.ownsContext = false;
  }

  private initContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === "undefined") return null;
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      this.ctx = new AudioContextClass();
      this.ownsContext = true;
    } catch {
      this.ctx = null;
      this.ownsContext = false;
    }
    return this.ctx;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.clickNoiseBuffer || this.clickNoiseBuffer.sampleRate !== ctx.sampleRate) {
      const bufferSize = Math.floor(ctx.sampleRate * 0.018);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.32));
      }
      this.clickNoiseBuffer = buffer;
    }
    return this.clickNoiseBuffer;
  }

  play(): void {
    if (this.mode === "off" || this.volume <= 0) return;
    const now = typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
    if (now - this.lastPlayTime < this.minIntervalMs) return;
    this.lastPlayTime = now;

    const ctx = this.initContext();
    if (!ctx) return;

    if (ctx.state !== "running") {
      ctx.resume().catch(() => {});
      return;
    }

    try {
      switch (this.mode) {
        case "click":
          this.playClick(ctx);
          break;
        case "pip":
          this.playPip(ctx);
          break;
        case "quill":
          this.playQuill(ctx);
          break;
        case "mechanical":
          this.playMechanical(ctx);
          break;
        case "harp":
          this.playHarp(ctx);
          break;
        case "terminal":
          this.playTerminal(ctx);
          break;
        case "soft_chime":
          this.playSoftChime(ctx);
          break;
        case "adaptive":
          this.playAdaptiveVoiceprint(ctx);
          break;
        case "blip":
        default:
          this.playBlip(ctx);
          break;
      }
    } catch {
      // Audio autoplay or device permissions safe fallback
    }
  }

  private playAdaptiveVoiceprint(ctx: AudioContext): void {
    let hash = 2166136261;
    const key = this.speakerName || "narrator";
    for (let i = 0; i < key.length; i++) {
      hash ^= key.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const norm = (hash >>> 0) / 0xffffffff;
    const baseFreq = 360 + norm * 540;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = (hash & 1) === 0 ? "sine" : "triangle";
    osc.frequency.setValueAtTime(this.jitter(baseFreq, 0.03), t);
    osc.frequency.exponentialRampToValueAtTime(this.jitter(baseFreq * 0.86, 0.03), t + 0.032);
    const masterVol = this.volume * 0.14;
    gain.gain.setValueAtTime(masterVol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.034);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.036);
  }

  private playBlip(ctx: AudioContext): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime;

    osc.type = "sine";
    osc.frequency.setValueAtTime(this.jitter(680, 0.04), t);
    osc.frequency.exponentialRampToValueAtTime(this.jitter(540, 0.04), t + 0.025);

    const masterVol = this.volume * 0.15;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(masterVol, t + 0.0025);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.026);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t);
    osc.stop(t + 0.028);
  }

  private playClick(ctx: AudioContext): void {
    const noise = ctx.createBufferSource();
    noise.buffer = this.ensureNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = this.jitter(1600, 0.06);
    filter.Q.value = 2.5;

    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(this.volume * 0.22, t + 0.0025);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.012);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    noise.start(t);
  }

  private playPip(ctx: AudioContext): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime;

    osc.type = "triangle";
    osc.frequency.setValueAtTime(this.jitter(1150, 0.04), t);
    osc.frequency.exponentialRampToValueAtTime(this.jitter(920, 0.04), t + 0.02);

    const masterVol = this.volume * 0.12;
    gain.gain.setValueAtTime(masterVol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t);
    osc.stop(t + 0.024);
  }

  private playQuill(ctx: AudioContext): void {
    // Soft scratch of fountain nib on rag paper
    const noise = ctx.createBufferSource();
    noise.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = this.jitter(3100, 0.08);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(this.volume * 0.16, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(t);
  }

  private playMechanical(ctx: AudioContext): void {
    // Crisp vintage typewriter keystrike (transient snap + low woody thock)
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.ensureNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.value = this.jitter(2250, 0.06);
    hp.Q.value = 2.0;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(this.volume * 0.24, t + 0.0025);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.014);
    noise.connect(hp);
    hp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(t);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(this.jitter(195, 0.06), t);
    osc.frequency.exponentialRampToValueAtTime(82, t + 0.02);
    og.gain.setValueAtTime(0.0001, t);
    og.gain.linearRampToValueAtTime(this.volume * 0.14, t + 0.0025);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.022);
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.024);
  }

  private playHarp(ctx: AudioContext): void {
    // Gentle pentatonic plucked string note
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0];
    const freq = this.jitter(scale[Math.floor(Math.random() * scale.length)]!, 0.015);
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(this.volume * 0.11, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.072);
  }

  private playTerminal(ctx: AudioContext): void {
    // Retro phosphor CRT terminal square-pulse chirp
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(this.jitter(840, 0.05), t);
    lp.type = "lowpass";
    lp.frequency.value = 1900;
    gain.gain.setValueAtTime(this.volume * 0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.016);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.018);
  }

  private playSoftChime(ctx: AudioContext): void {
    // Warm glass celesta micro-chime
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(this.jitter(1480, 0.04), t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(this.volume * 0.09, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  destroy(): void {
    this.clickNoiseBuffer = null;
    if (this.ctx && this.ownsContext && this.ctx.state !== "closed") {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.ownsContext = false;
  }
}
