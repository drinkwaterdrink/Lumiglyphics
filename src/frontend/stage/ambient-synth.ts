/**
 * Pure Web Audio API procedural soundscape & foley synthesizer.
 * Zero external files, zero network requests, safe no-op in headless/test runtimes.
 */

export type AmbientPresetKind =
  | "rain"
  | "heavy_rain"
  | "storm"
  | "candlelight_warmth"
  | "embers"
  | "snow"
  | "snowstorm"
  | "cold_mist"
  | "fog"
  | "fireflies"
  | "forest"
  | "ocean"
  | "underwater_bubbles"
  | "room_tone"
  | "tavern"
  | "neon_haze"
  | "library"
  | "train"
  | "wind_chimes"
  | "cathedral"
  | "crickets"
  | "spaceship"
  | "coffee_shop"
  | "clocktower"
  | "desert_wind"
  | "harbor"
  | "dungeon_drips"
  | "vinyl_crackle";

export type FoleyKind =
  | "parchment"
  | "bond_chime"
  | "dice_roll"
  | "page_turn"
  | "door_creak"
  | "sword_draw"
  | "heartbeat"
  | "chime_discovery"
  | "glass_clink"
  | "footstep"
  | "thunder_crack"
  | "magic_cast"
  | "lock_click"
  | "coin_clink"
  | "bell_toll"
  | "paper_tear";

export function resolveProceduralFoley(query: string): FoleyKind | null {
  const q = query.trim().toLowerCase().replace(/[_-]+/g, " ");
  if (!q) return null;
  const rules: ReadonlyArray<readonly [RegExp, FoleyKind]> = [
    [/\b(?:sword|blade|dagger|katana|steel|unsheathe|sheathe|draw)\b/, "sword_draw"],
    [/\b(?:door|creak|hinge|gate|shutter)\b/, "door_creak"],
    [/\b(?:footstep|step|footfall|walk|boot|stride|pace)\b/, "footstep"],
    [/\b(?:thunder|lightning|clap|boom|storm)\b/, "thunder_crack"],
    [/\b(?:heart|heartbeat|pulse|thump)\b/, "heartbeat"],
    [/\b(?:glass|clink|cup|goblet|bottle|toast|wine|mug)\b/, "glass_clink"],
    [/\b(?:coin|gold|purse|metal|clink|jingle)\b/, "coin_clink"],
    [/\b(?:lock|unlock|latch|key|click|bolt)\b/, "lock_click"],
    [/\b(?:bell|toll|chime_bell|gong|tower)\b/, "bell_toll"],
    [/\b(?:magic|spell|cast|arcane|mana|sparkle|shimmer)\b/, "magic_cast"],
    [/\b(?:tear|rip|shred|paper_tear)\b/, "paper_tear"],
    [/\b(?:page|book|flip|turn|journal)\b/, "page_turn"],
    [/\b(?:parchment|scroll|letter|write|quill|paper)\b/, "parchment"],
    [/\b(?:dice|roll|d20|check)\b/, "dice_roll"],
    [/\b(?:bond|affection|trust|romance)\b/, "bond_chime"],
    [/\b(?:discover|clue|reveal|chime|eureka|insight)\b/, "chime_discovery"],
  ];
  for (const [pattern, kind] of rules) {
    if (pattern.test(q)) return kind;
  }
  return null;
}

export const BUILTIN_AMBIENT_AUDITION_LIST: readonly { id: AmbientPresetKind; label: string }[] = [
  { id: "rain", label: "🌧️ Rain" },
  { id: "storm", label: "⛈️ Storm" },
  { id: "embers", label: "🔥 Hearth" },
  { id: "ocean", label: "🌊 Ocean" },
  { id: "library", label: "📚 Library" },
  { id: "train", label: "🚂 Night Train" },
  { id: "wind_chimes", label: "🎐 Wind Chimes" },
  { id: "cathedral", label: "⛪ Cathedral" },
  { id: "crickets", label: "🦗 Summer Night" },
  { id: "spaceship", label: "🚀 Starship" },
  { id: "coffee_shop", label: "☕ Coffee Shop" },
  { id: "clocktower", label: "🕰️ Clocktower" },
  { id: "desert_wind", label: "🏜️ Desert Wind" },
  { id: "harbor", label: "⚓ Harbor" },
  { id: "dungeon_drips", label: "💧 Dungeon Drips" },
  { id: "vinyl_crackle", label: "📻 Vinyl Crackle" },
];

export const BUILTIN_FOLEY_AUDITION_LIST: readonly { id: FoleyKind; label: string }[] = [
  { id: "page_turn", label: "📖 Page Turn" },
  { id: "parchment", label: "📜 Parchment" },
  { id: "bond_chime", label: "✨ Bond Chime" },
  { id: "chime_discovery", label: "🔔 Discovery" },
  { id: "dice_roll", label: "🎲 Dice Roll" },
  { id: "sword_draw", label: "⚔️ Steel Draw" },
  { id: "door_creak", label: "🚪 Door Creak" },
  { id: "heartbeat", label: "💓 Heartbeat" },
  { id: "glass_clink", label: "🥂 Glass Clink" },
  { id: "footstep", label: "👣 Footstep" },
  { id: "thunder_crack", label: "⚡ Thunder" },
  { id: "magic_cast", label: "🪄 Magic Cast" },
  { id: "lock_click", label: "🔒 Lock Click" },
  { id: "coin_clink", label: "🪙 Coin Clink" },
  { id: "bell_toll", label: "🛎️ Bell Toll" },
  { id: "paper_tear", label: "📄 Paper Tear" },
];

const KNOWN_PRESETS: ReadonlySet<string> = new Set<AmbientPresetKind>([
  "rain",
  "heavy_rain",
  "storm",
  "candlelight_warmth",
  "embers",
  "snow",
  "snowstorm",
  "cold_mist",
  "fog",
  "fireflies",
  "forest",
  "ocean",
  "underwater_bubbles",
  "room_tone",
  "tavern",
  "neon_haze",
  "library",
  "train",
  "wind_chimes",
  "cathedral",
  "crickets",
  "spaceship",
  "coffee_shop",
  "clocktower",
  "desert_wind",
  "harbor",
  "dungeon_drips",
  "vinyl_crackle",
]);

export function normalizeAmbientPreset(raw?: string | null): AmbientPresetKind | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!cleaned || cleaned === "none" || cleaned === "off" || cleaned === "clear") return null;
  if (KNOWN_PRESETS.has(cleaned)) return cleaned as AmbientPresetKind;
  if (cleaned.includes("train") || cleaned.includes("rail") || cleaned.includes("carriage")) return "train";
  if (cleaned.includes("thunder") || cleaned.includes("storm")) return "storm";
  if (cleaned.includes("heavy") && cleaned.includes("rain")) return "heavy_rain";
  if (cleaned.includes("rain") || cleaned.includes("drizzle")) return "rain";
  if (cleaned.includes("snow") || cleaned.includes("blizzard")) return "snow";
  if (cleaned.includes("mist") || cleaned.includes("frost")) return "cold_mist";
  if (cleaned.includes("fog")) return "fog";
  if (cleaned.includes("ember") || cleaned.includes("fire") || cleaned.includes("hearth")) return "embers";
  if (cleaned.includes("candle")) return "candlelight_warmth";
  if (cleaned.includes("underwater") || cleaned.includes("bubble")) return "underwater_bubbles";
  if (cleaned.includes("ocean") || cleaned.includes("sea") || cleaned.includes("wave")) return "ocean";
  if (cleaned.includes("chime") || cleaned.includes("temple_wind")) return "wind_chimes";
  if (cleaned.includes("cathedral") || cleaned.includes("sanctuary") || cleaned.includes("chapel")) return "cathedral";
  if (cleaned.includes("library") || cleaned.includes("study") || cleaned.includes("archive")) return "library";
  if (cleaned.includes("coffee") || cleaned.includes("cafe") || cleaned.includes("bistro") || cleaned.includes("bakery")) return "coffee_shop";
  if (cleaned.includes("clock") || cleaned.includes("belfry") || cleaned.includes("tower")) return "clocktower";
  if (cleaned.includes("desert") || cleaned.includes("dune") || cleaned.includes("sand")) return "desert_wind";
  if (cleaned.includes("harbor") || cleaned.includes("harbour") || cleaned.includes("dock") || cleaned.includes("pier")) return "harbor";
  if (cleaned.includes("dungeon") || cleaned.includes("cave") || cleaned.includes("cavern") || cleaned.includes("sewer")) return "dungeon_drips";
  if (cleaned.includes("vinyl") || cleaned.includes("record") || cleaned.includes("gramophone") || cleaned.includes("lofi")) return "vinyl_crackle";
  if (cleaned.includes("cricket") || cleaned.includes("cicada") || cleaned.includes("meadow")) return "crickets";
  if (cleaned.includes("ship") || cleaned.includes("bridge") || cleaned.includes("station") || cleaned.includes("cockpit")) return "spaceship";
  if (cleaned.includes("forest") || cleaned.includes("woods")) return "forest";
  if (cleaned.includes("firefl") || cleaned.includes("night")) return "fireflies";
  if (cleaned.includes("tavern") || cleaned.includes("inn") || cleaned.includes("pub")) return "tavern";
  if (cleaned.includes("neon") || cleaned.includes("cyber") || cleaned.includes("synth")) return "neon_haze";
  if (cleaned.includes("room") || cleaned.includes("indoor") || cleaned.includes("quiet")) return "room_tone";
  return null;
}

export class AmbientSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enclosureFilter: BiquadFilterNode | null = null;
  private foleyEnclosureFilter: BiquadFilterNode | null = null;
  private foleyBus: GainNode | null = null;
  private indoorBus: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private readonly noiseCache = new Map<string, AudioBuffer>();
  private bedNodes: Array<{ stop?: () => void; disconnect: () => void }> = [];
  private bedTimers: Array<ReturnType<typeof setInterval>> = [];
  private activePreset: AmbientPresetKind | null = null;
  private indoor = false;
  private enabled = true;
  private volume = 0.45;
  private duckFactor = 1;
  private userTrackActive = false;
  private disposed = false;
  private readonly lastFoleyAt = new Map<FoleyKind, number>();

  setEnabled(enabled: boolean): void {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.teardownBed();
    } else if (this.activePreset && !this.userTrackActive) {
      this.rebuildBed();
    }
    this.updateGainTargets();
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.45));
    this.updateGainTargets();
  }

  setSpeechDucking(active: boolean): void {
    this.duckFactor = active ? 0.38 : 1;
    this.updateGainTargets();
  }

  setUserTrackActive(active: boolean): void {
    if (this.userTrackActive === active) return;
    this.userTrackActive = active;
    if (active) {
      this.updateGainTargets();
    } else if (this.enabled && this.activePreset) {
      if (this.bedNodes.length === 0) this.rebuildBed();
      this.updateGainTargets();
    }
  }

  setAtmosphere(preset?: string | null, options: { indoor?: boolean } = {}): void {
    if (this.disposed) return;
    const normalized = normalizeAmbientPreset(preset);
    const nextIndoor = Boolean(options.indoor);
    const presetChanged = normalized !== this.activePreset;
    const indoorChanged = nextIndoor !== this.indoor;
    this.activePreset = normalized;
    this.indoor = nextIndoor;

    if (!normalized || !this.enabled) {
      this.teardownBed();
      return;
    }
    if (presetChanged || this.bedNodes.length === 0) {
      this.rebuildBed();
    }
    if (presetChanged || indoorChanged) {
      this.updateEnclosureFilter();
      this.updateGainTargets();
    }
  }

  playFoley(kind: FoleyKind, sfxVolume = 0.8): void {
    if (this.disposed || !this.enabled || sfxVolume <= 0) return;
    const wallNow = Date.now();
    const prev = this.lastFoleyAt.get(kind) ?? 0;
    if (wallNow - prev < 150) return;
    this.lastFoleyAt.set(kind, wallNow);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = Math.max(0, Math.min(1, sfxVolume)) * 0.25;
    const now = ctx.currentTime;

    const foleyOut: AudioNode = (kind === "thunder_crack" ? this.foleyEnclosureFilter : this.foleyBus) ?? this.duckGain ?? ctx.destination;
    if (kind === "bond_chime") {
      // Warm crystalline harmonic triad (C5 - E5 - G5)
      for (const [idx, freq] of [523.25, 659.25, 783.99].entries()) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.045);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
        gain.gain.exponentialRampToValueAtTime(vol * 0.35, now + idx * 0.045 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.55);
        osc.connect(gain);
        gain.connect(foleyOut);
        osc.start(now + idx * 0.045);
        osc.stop(now + idx * 0.045 + 0.6);
      }
      return;
    }

    if (kind === "dice_roll") {
      // 3 crisp woody clicks
      for (const offset of [0, 0.055, 0.12]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(240 + offset * 600, now + offset);
        osc.frequency.exponentialRampToValueAtTime(90, now + offset + 0.035);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.linearRampToValueAtTime(vol * 0.5, now + offset + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.04);
        osc.connect(gain);
        gain.connect(foleyOut);
        osc.start(now + offset);
        osc.stop(now + offset + 0.05);
      }
      return;
    }

    if (kind === "chime_discovery") {
      for (const [idx, freq] of [587.33, 739.99, 880.0, 1174.66].entries()) {
        const t = now + idx * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(vol * 0.32, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
        osc.connect(gain);
        gain.connect(foleyOut);
        osc.start(t);
        osc.stop(t + 0.52);
      }
      return;
    }

    if (kind === "heartbeat") {
      for (const [offset, peak] of [[0, 0.65], [0.22, 0.48]] as const) {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(76, t);
        osc.frequency.exponentialRampToValueAtTime(36, t + 0.14);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(vol * peak, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
        osc.connect(gain);
        gain.connect(foleyOut);
        osc.start(t);
        osc.stop(t + 0.19);
      }
      return;
    }

    if (kind === "sword_draw") {
      const buf = this.createNoiseBuffer(ctx, 0.28, "pink");
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1800, now);
      bp.frequency.exponentialRampToValueAtTime(5200, now + 0.22);
      bp.Q.setValueAtTime(6.0, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol * 0.5, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(foleyOut);
      src.start(now);
      src.stop(now + 0.28);
      const ring = ctx.createOscillator();
      const rg = ctx.createGain();
      ring.type = "sine";
      ring.frequency.setValueAtTime(3120, now + 0.05);
      rg.gain.setValueAtTime(0.0001, now + 0.05);
      rg.gain.exponentialRampToValueAtTime(vol * 0.22, now + 0.08);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      ring.connect(rg);
      rg.connect(foleyOut);
      ring.start(now + 0.05);
      ring.stop(now + 0.44);
      return;
    }

    if (kind === "door_creak") {
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.linearRampToValueAtTime(290, now + 0.16);
      osc.frequency.linearRampToValueAtTime(135, now + 0.34);
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(620, now);
      bp.Q.setValueAtTime(4.5, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol * 0.34, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      osc.connect(bp);
      bp.connect(gain);
      gain.connect(foleyOut);
      osc.start(now);
      osc.stop(now + 0.38);
      return;
    }

    if (kind === "glass_clink") {
      for (const freq of [2480, 3920]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(vol * 0.28, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
        osc.connect(gain);
        gain.connect(foleyOut);
        osc.start(now);
        osc.stop(now + 0.28);
      }
      return;
    }

    if (kind === "footstep") {
      const buf = this.createNoiseBuffer(ctx, 0.14, "brown");
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(260, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol * 0.72, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      src.connect(lp);
      lp.connect(gain);
      gain.connect(foleyOut);
      src.start(now);
      src.stop(now + 0.15);
      return;
    }

    if (kind === "thunder_crack") {
      const buf = this.createNoiseBuffer(ctx, 0.85, "brown");
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1400, now);
      lp.frequency.exponentialRampToValueAtTime(140, now + 0.78);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol * 0.9, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.82);
      src.connect(lp);
      lp.connect(gain);
      gain.connect(foleyOut);
      src.start(now);
      src.stop(now + 0.85);
      return;
    }

    if (kind === "magic_cast") {
      for (const [idx, freq] of [440, 659.25, 880, 1318.51, 1760].entries()) {
        const t = now + idx * 0.04;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.28);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(vol * 0.28, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
        osc.connect(gain);
        gain.connect(foleyOut);
        osc.start(t);
        osc.stop(t + 0.38);
      }
      return;
    }

    if (kind === "lock_click") {
      for (const [offset, freq] of [[0, 1480], [0.032, 960]] as const) {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.45, t + 0.018);
        gain.gain.setValueAtTime(vol * 0.42, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
        osc.connect(gain);
        gain.connect(foleyOut);
        osc.start(t);
        osc.stop(t + 0.026);
      }
      return;
    }

    if (kind === "coin_clink") {
      for (const [offset, freq] of [[0, 3150], [0.045, 4280]] as const) {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(vol * 0.28, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(gain);
        gain.connect(foleyOut);
        osc.start(t);
        osc.stop(t + 0.24);
      }
      return;
    }

    if (kind === "bell_toll") {
      for (const [mult, amp] of [[1, 0.38], [2.01, 0.2], [2.99, 0.12]] as const) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(293.66 * mult, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(vol * amp, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
        osc.connect(gain);
        gain.connect(foleyOut);
        osc.start(now);
        osc.stop(now + 1.2);
      }
      return;
    }

    if (kind === "paper_tear") {
      const buf = this.createNoiseBuffer(ctx, 0.24, "pink");
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(2400, now);
      bp.frequency.linearRampToValueAtTime(3800, now + 0.2);
      bp.Q.setValueAtTime(1.8, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol * 0.45, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(foleyOut);
      src.start(now);
      src.stop(now + 0.24);
      return;
    }

    // parchment / page_turn: short band-passed noise rustle
    const duration = kind === "parchment" ? 0.22 : 0.12;
    const buf = this.createNoiseBuffer(ctx, duration, "pink");
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(kind === "parchment" ? 2100 : 1600, now);
    filter.Q.setValueAtTime(1.4, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol * 0.45, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(foleyOut);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  stop(): void {
    this.activePreset = null;
    this.teardownBed();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    if (this.ctx) {
      try { void this.ctx.close(); } catch { /* ignore */ }
      this.ctx = null;
    }
    this.masterGain = null;
    this.enclosureFilter = null;
    this.foleyEnclosureFilter = null;
    this.foleyBus = null;
    this.indoorBus = null;
    this.duckGain = null;
    this.noiseCache.clear();
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null;
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        try { void this.ctx.resume(); } catch { /* ignore */ }
      }
      return this.ctx;
    }
    const g = globalThis as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = g.AudioContext ?? g.webkitAudioContext;
    if (!Ctor) return null;
    try {
      const ctx = new Ctor();
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = this.indoor ? 650 : 18000;
      const foleyFilter = ctx.createBiquadFilter();
      foleyFilter.type = "lowpass";
      foleyFilter.frequency.value = this.indoor ? 650 : 18000;
      const indoorBus = ctx.createGain();
      indoorBus.gain.value = 1;
      const foleyBus = ctx.createGain();
      foleyBus.gain.value = 1;
      const duck = ctx.createGain();
      duck.gain.value = this.duckFactor;
      const master = ctx.createGain();
      master.gain.value = 0;

      // Beds route through masterGain (0 when no bed/userTrackActive) -> duck -> destination.
      filter.connect(master);
      indoorBus.connect(master);
      master.connect(duck);
      // Foley bypasses masterGain so UI/cue foley still plays without an active ambient bed, while still ducking under speech.
      foleyFilter.connect(foleyBus);
      foleyBus.connect(duck);
      duck.connect(ctx.destination);

      this.ctx = ctx;
      this.enclosureFilter = filter;
      this.foleyEnclosureFilter = foleyFilter;
      this.foleyBus = foleyBus;
      this.indoorBus = indoorBus;
      this.duckGain = duck;
      this.masterGain = master;
      return ctx;
    } catch {
      return null;
    }
  }

  private updateEnclosureFilter(): void {
    if (!this.ctx || !this.enclosureFilter) return;
    const targetFreq = this.indoor ? 650 : 18000;
    try {
      this.enclosureFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.25);
      this.foleyEnclosureFilter?.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.25);
    } catch {
      this.enclosureFilter.frequency.value = targetFreq;
      if (this.foleyEnclosureFilter) this.foleyEnclosureFilter.frequency.value = targetFreq;
    }
  }

  private updateGainTargets(): void {
    if (!this.ctx || !this.masterGain || !this.duckGain) return;
    const indoorScale = this.indoor ? 0.68 : 1;
    const trackScale = this.userTrackActive ? 0.3 : 1;
    const targetMaster = !this.enabled || !this.activePreset
      ? 0
      : this.volume * 0.26 * indoorScale * trackScale;
    try {
      this.masterGain.gain.setTargetAtTime(targetMaster, this.ctx.currentTime, 0.2);
      this.duckGain.gain.setTargetAtTime(this.duckFactor, this.ctx.currentTime, 0.15);
    } catch {
      this.masterGain.gain.value = targetMaster;
      this.duckGain.gain.value = this.duckFactor;
    }
  }

  private teardownBed(): void {
    for (const timer of this.bedTimers) clearInterval(timer);
    this.bedTimers = [];
    for (const node of this.bedNodes) {
      try { node.stop?.(); } catch { /* ignore */ }
      try { node.disconnect(); } catch { /* ignore */ }
    }
    this.bedNodes = [];
  }

  getContext(): AudioContext | null {
    return this.ensureContext();
  }

  private canPlayInterval(): boolean {
    return !this.disposed && Boolean(this.ctx && this.ctx.state === "running") && this.enabled;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number, color: "pink" | "brown"): AudioBuffer {
    const cacheKey = `${ctx.sampleRate}:${color}:${seconds}`;
    const cached = this.noiseCache.get(cacheKey);
    if (cached) return cached;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (color === "brown") {
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = Math.max(-1, Math.min(1, lastOut * 3.2));
      } else {
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.14));
      }
    }
    this.noiseCache.set(cacheKey, buffer);
    return buffer;
  }

  private rebuildBed(): void {
    this.teardownBed();
    if (!this.activePreset || !this.enabled || this.disposed) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.enclosureFilter) return;

    const preset = this.activePreset;
    const isIndoorBed = preset === "candlelight_warmth" || preset === "embers" || preset === "room_tone"
      || preset === "tavern" || preset === "library" || preset === "cathedral" || preset === "spaceship"
      || preset === "coffee_shop" || preset === "clocktower" || preset === "vinyl_crackle" || preset === "neon_haze";
    const out = isIndoorBed && this.indoorBus ? this.indoorBus : this.enclosureFilter;

    if (preset === "rain" || preset === "heavy_rain" || preset === "storm") {
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 3, "pink");
      noise.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = preset === "rain" ? 1300 : 1750;
      bp.Q.value = 0.6;
      const gain = ctx.createGain();
      gain.gain.value = preset === "rain" ? 0.7 : 1.0;
      noise.connect(bp);
      bp.connect(gain);
      gain.connect(out);
      noise.start();
      this.bedNodes.push(noise, bp, gain);

      if (preset === "storm") {
        const thunderTimer = setInterval(() => {
          if (!this.canPlayInterval() || !this.ctx || !this.enclosureFilter) return;
          const filter = this.enclosureFilter;
          const now = this.ctx.currentTime;
          const sub = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          sub.type = "triangle";
          sub.frequency.setValueAtTime(62, now);
          sub.frequency.exponentialRampToValueAtTime(34, now + 2.4);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(0.42, now + 0.35);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
          sub.connect(g);
          g.connect(this.enclosureFilter as AudioNode);
          sub.start(now);
          sub.stop(now + 2.7);
        }, 11_000);
        this.bedTimers.push(thunderTimer);
      }
      return;
    }

    if (preset === "candlelight_warmth" || preset === "embers") {
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 3, "brown");
      noise.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 420;
      const gain = ctx.createGain();
      gain.gain.value = 0.75;
      noise.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      noise.start();
      this.bedNodes.push(noise, lp, gain);

      const crackleTimer = setInterval(() => {
        if (!this.canPlayInterval() || !this.ctx) return;
        if (Math.random() > 0.55) return;
        const now = this.ctx.currentTime;
        const pop = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        pop.type = "square";
        pop.frequency.setValueAtTime(1400 + Math.random() * 1800, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.08, now + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
        pop.connect(g);
        g.connect(this.enclosureFilter as AudioNode);
        pop.start(now);
        pop.stop(now + 0.032);
      }, 420);
      this.bedTimers.push(crackleTimer);
      return;
    }

    if (preset === "snow" || preset === "snowstorm" || preset === "cold_mist" || preset === "fog" || preset === "ocean" || preset === "underwater_bubbles") {
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 4, preset === "underwater_bubbles" ? "brown" : "pink");
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = preset === "ocean" || preset === "underwater_bubbles" ? "lowpass" : "bandpass";
      filter.frequency.value = preset === "underwater_bubbles" ? 320 : preset === "ocean" ? 520 : 680;
      filter.Q.value = preset === "ocean" ? 0.9 : 1.5;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.value = preset === "ocean" ? 0.14 : 0.09;
      lfoGain.gain.value = preset === "underwater_bubbles" ? 120 : 280;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      const gain = ctx.createGain();
      gain.gain.value = preset === "snowstorm" ? 0.85 : 0.6;
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      noise.start();
      lfo.start();
      this.bedNodes.push(noise, lfo, lfoGain, filter, gain);
      return;
    }

    if (preset === "neon_haze" || preset === "spaceship" || preset === "cathedral") {
      const baseFreq = preset === "spaceship" ? 72 : preset === "cathedral" ? 130.81 : 110;
      const osc = ctx.createOscillator();
      osc.type = preset === "cathedral" ? "sine" : "triangle";
      osc.frequency.value = baseFreq;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = preset === "spaceship" ? 260 : 380;
      const gain = ctx.createGain();
      gain.gain.value = preset === "cathedral" ? 0.2 : 0.25;
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      osc.start();
      this.bedNodes.push(osc, lp, gain);
      if (preset === "cathedral" || preset === "spaceship") {
        const fifth = ctx.createOscillator();
        const fg = ctx.createGain();
        fifth.type = "sine";
        fifth.frequency.value = preset === "cathedral" ? baseFreq * 1.5 : baseFreq * 2;
        fg.gain.value = 0.09;
        fifth.connect(fg);
        fg.connect(lp);
        fifth.start();
        this.bedNodes.push(fifth, fg);
      }
      return;
    }

    if (preset === "library" || preset === "train" || preset === "wind_chimes" || preset === "crickets") {
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 3, preset === "wind_chimes" ? "pink" : "brown");
      noise.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = preset === "train" ? 340 : preset === "wind_chimes" ? 720 : 460;
      const gain = ctx.createGain();
      gain.gain.value = preset === "train" ? 0.55 : 0.34;
      noise.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      noise.start();
      this.bedNodes.push(noise, lp, gain);

      if (preset === "library") {
        let tickToggle = false;
        const clockTimer = setInterval(() => {
          if (!this.canPlayInterval() || !this.ctx) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(tickToggle ? 920 : 780, now);
          tickToggle = !tickToggle;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.06, now + 0.003);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
          osc.connect(g);
          g.connect(this.enclosureFilter as AudioNode);
          osc.start(now);
          osc.stop(now + 0.03);
        }, 1000);
        this.bedTimers.push(clockTimer);
      } else if (preset === "train") {
        const railTimer = setInterval(() => {
          if (!this.canPlayInterval() || !this.ctx) return;
          const now = this.ctx.currentTime;
          for (const offset of [0, 0.16]) {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = "triangle";
            osc.frequency.setValueAtTime(125, now + offset);
            osc.frequency.exponentialRampToValueAtTime(52, now + offset + 0.06);
            g.gain.setValueAtTime(0.0001, now + offset);
            g.gain.linearRampToValueAtTime(0.16, now + offset + 0.003);
            g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.08);
            osc.connect(g);
            g.connect(this.enclosureFilter as AudioNode);
            osc.start(now + offset);
            osc.stop(now + offset + 0.09);
          }
        }, 1450);
        this.bedTimers.push(railTimer);
      } else if (preset === "wind_chimes") {
        const scale = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0];
        const chimeTimer = setInterval(() => {
          if (!this.canPlayInterval() || !this.ctx) return;
          if (Math.random() > 0.6) return;
          const now = this.ctx.currentTime;
          const freq = scale[Math.floor(Math.random() * scale.length)]!;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
          osc.connect(g);
          g.connect(this.enclosureFilter as AudioNode);
          osc.start(now);
          osc.stop(now + 1.45);
        }, 1600);
        this.bedTimers.push(chimeTimer);
      } else if (preset === "crickets") {
        const cricketTimer = setInterval(() => {
          if (!this.canPlayInterval() || !this.ctx) return;
          if (Math.random() > 0.65) return;
          const now = this.ctx.currentTime;
          for (const offset of [0, 0.06, 0.12]) {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(4200, now + offset);
            g.gain.setValueAtTime(0.0001, now + offset);
            g.gain.exponentialRampToValueAtTime(0.045, now + offset + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.045);
            osc.connect(g);
            g.connect(this.enclosureFilter as AudioNode);
            osc.start(now + offset);
            osc.stop(now + offset + 0.05);
          }
        }, 1200);
        this.bedTimers.push(cricketTimer);
      }
      return;
    }

    if (
      preset === "coffee_shop" ||
      preset === "clocktower" ||
      preset === "desert_wind" ||
      preset === "harbor" ||
      preset === "dungeon_drips" ||
      preset === "vinyl_crackle"
    ) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 3, preset === "desert_wind" || preset === "vinyl_crackle" ? "pink" : "brown");
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = preset === "desert_wind" ? "bandpass" : "lowpass";
      filter.frequency.value = preset === "desert_wind" ? 640 : preset === "harbor" ? 420 : preset === "coffee_shop" ? 560 : 340;
      const gain = ctx.createGain();
      gain.gain.value = preset === "vinyl_crackle" ? 0.22 : preset === "dungeon_drips" ? 0.28 : 0.44;
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      noise.start();
      this.bedNodes.push(noise, filter, gain);

      if (preset === "clocktower") {
        let heavyTick = false;
        const tmr = setInterval(() => {
          if (!this.canPlayInterval() || !this.ctx) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(heavyTick ? 210 : 165, now);
          heavyTick = !heavyTick;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.14, now + 0.003);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
          osc.connect(g);
          g.connect(this.enclosureFilter as AudioNode);
          osc.start(now);
          osc.stop(now + 0.09);
        }, 1250);
        this.bedTimers.push(tmr);
      } else if (preset === "dungeon_drips") {
        const tmr = setInterval(() => {
          if (!this.canPlayInterval() || !this.ctx) return;
          if (Math.random() > 0.55) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "sine";
          const base = 980 + Math.random() * 520;
          osc.frequency.setValueAtTime(base, now);
          osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.06);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(0.11, now + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
          osc.connect(g);
          g.connect(this.enclosureFilter as AudioNode);
          osc.start(now);
          osc.stop(now + 0.16);
        }, 1500);
        this.bedTimers.push(tmr);
      } else if (preset === "vinyl_crackle") {
        const tmr = setInterval(() => {
          if (!this.canPlayInterval() || !this.ctx) return;
          if (Math.random() > 0.6) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "square";
          osc.frequency.setValueAtTime(2200 + Math.random() * 2600, now);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.045, now + 0.002);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.009);
          osc.connect(g);
          g.connect(this.enclosureFilter as AudioNode);
          osc.start(now);
          osc.stop(now + 0.012);
        }, 320);
        this.bedTimers.push(tmr);
      } else if (preset === "harbor") {
        const tmr = setInterval(() => {
          if (!this.canPlayInterval() || !this.ctx) return;
          if (Math.random() > 0.45) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(520, now);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(0.07, now + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
          osc.connect(g);
          g.connect(this.enclosureFilter as AudioNode);
          osc.start(now);
          osc.stop(now + 0.95);
        }, 2800);
        this.bedTimers.push(tmr);
      }
      return;
    }

    // fireflies / forest / room_tone / tavern: soft warm ambient noise bed
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 3, "brown");
    noise.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = preset === "forest" || preset === "fireflies" ? 900 : 480;
    const gain = ctx.createGain();
    gain.gain.value = 0.42;
    noise.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    noise.start();
    this.bedNodes.push(noise, lp, gain);
  }
}
