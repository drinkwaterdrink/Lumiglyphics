import type { AmbientEffect, StageEffect } from "../store";
import { svgDataUri } from "../theme/effects-css";

/**
 * Procedural stage particles (ambient weather + one-shot bursts).
 *
 * Markup is plain HTML (`<i>` / `<b>` nodes) styled by VN_EFFECTS_CSS. Every
 * particle carries its seeded placement and timing as inline custom
 * properties; the stylesheet turns those into compositor-only animations on
 * the independent `translate` / `rotate` / `scale` / `transform` / `opacity`
 * properties, so one node can fall, sway and tumble at the same time.
 * Overlays are size containers, so `cqw` / `cqh` / `cqmin` units keep fields
 * aspect-correct at 1280x720 and 390x844 alike. Rain uses a few scrolling
 * tiles (seeded SVG textures) instead of hundreds of nodes.
 *
 * Node budget at "full" (asserted by tests): every ambient stays under ~120
 * nodes; "gentle" hides every other `.vn-pt` particle via CSS.
 */

/**
 * Deterministic pseudo-random helper based on an integer avalanche hash.
 * A plain linear-congruential progression correlates across sequential
 * indices and visibly arranges particles into diagonal lattice lines, so the
 * seed/index pair is avalanched first. Deterministic across platforms, which
 * keeps tests stable and markup byte-identical.
 */
function pseudo(seed: number, index: number, min: number, max: number): number {
  let h = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(index + 0x632be5ab, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  // `^` yields a signed 32-bit int; force unsigned so v stays inside [0, 1].
  h = (h ^ (h >>> 16)) >>> 0;
  const v = h / 0xffffffff;
  return min + v * (max - min);
}

/**
 * Stratified horizontal placement: particle `index` of `count` lands inside
 * its own even slice of [min, max] with hash jitter. Random sampling alone
 * visibly clumps at these particle counts; stratification guarantees the
 * whole width is covered while still looking organic.
 */
function strat(seed: number, index: number, count: number, min: number, max: number): number {
  const jitter = pseudo(seed, index, 0.06, 0.94);
  return min + ((index + jitter) / count) * (max - min);
}

/** Fixed-precision number formatting (keeps markup compact and stable). */
function n(value: number, digits = 1): string {
  return Number(value.toFixed(digits)).toString();
}

/** Inline style from custom-property pairs. */
function vars(entries: Record<string, string>): string {
  return Object.entries(entries).map(([k, v]) => `${k}:${v}`).join(";");
}

export function generateAmbientMarkup(effect: AmbientEffect): string {
  switch (effect) {
    case "rain":
      return generateRainMarkup(false);
    case "heavy_rain":
      return generateRainMarkup(true);
    case "snow":
      return generateSnowMarkup();
    case "sakura":
      return generateSakuraMarkup();
    case "fog":
      return generateFogMarkup();
    case "fireflies":
      return generateFirefliesMarkup();
    case "embers":
      return generateEmbersMarkup();
    case "sunbeams":
      return generateSunbeamsMarkup();
    case "shooting_stars":
      return generateShootingStarsMarkup();
    case "autumn_leaves":
      return generateAutumnLeavesMarkup();
    case "underwater_bubbles":
      return generateUnderwaterBubblesMarkup();
    case "floating_runes":
      return generateFloatingRunesMarkup();
    case "snowstorm":
      return generateSnowstormMarkup();
    case "sandstorm":
      return generateSandstormMarkup();
    case "spores":
      return generateSporesMarkup();
    case "aurora":
      return generateAuroraMarkup();
    case "candlelight_warmth":
      return generateCandlelightMarkup();
    case "neon_haze":
      return generateNeonHazeMarkup();
    case "starfield":
      return generateStarfieldMarkup();
    case "dandelion":
      return generateDandelionMarkup();
    case "ash_fall":
      return generateAshFallMarkup();
    case "vignette_dark":
    case "sepia_flashback":
    case "desaturate":
    case "dream_haze":
    case "danger_pulse":
      // Mood grades are pure CSS: scene-image filters plus the overlay's own
      // background and ::before / ::after layers (grain, bloom, edge pulse).
      return "";
  }
}

export function generateCueEffectMarkup(effect: StageEffect, instanceId?: string | number): string {
  switch (effect) {
    case "speed_lines":
      return generateSpeedLinesMarkup(instanceId);
    case "sparkle_burst":
      return generateSparkleBurstMarkup();
    case "hearts_burst":
      return generateHeartsBurstMarkup();
    case "confetti":
      return generateConfettiMarkup();
    case "lightning":
      return generateLightningMarkup();
    case "glitch":
      return generateGlitchMarkup();
    case "cinema_bars":
      return generateCinemaBarsMarkup();
    case "slash_arc":
      return generateSlashArcMarkup();
    case "shockwave":
      return generateShockwaveMarkup();
    case "lens_flare":
      return generateLensFlareMarkup();
    case "shatter":
      return generateShatterMarkup();
    case "petal_burst":
      return generatePetalBurstMarkup();
    case "iris_focus":
      return generateIrisFocusMarkup();

    default:
      return "";
  }
}

/* -------------------------------------------------------------------------- */
/* Rain                                                                        */
/* -------------------------------------------------------------------------- */

interface StreakGroup {
  count: number;
  len: [number, number];
  width: number;
  alpha: [number, number];
  color: string;
}

interface RainLayerSpec {
  cls: string;
  seed: number;
  /** Tile size in CSS px (density stays constant at any stage size). */
  w: number;
  h: number;
  /** Fall speed in px per second. */
  speed: number;
  /** Pre-baked softness (stdDeviation) for near, out-of-focus streaks. */
  blur?: number;
  groups: StreakGroup[];
}

/**
 * One seamless rain texture: seeded streaks that fade in from the tail and
 * brighten toward the leading drop. Streaks crossing the bottom edge are
 * wrapped to the top so a vertical scroll by one tile height is seamless.
 * A tile can carry several depth groups (thin far streaks + longer mid ones)
 * so the field keeps its depth with only two scrolling layers.
 */
function rainTile(spec: RainLayerSpec): string {
  const rects: string[] = [];
  const gradients: string[] = [];
  spec.groups.forEach((group, g) => {
    const seed = spec.seed + g * 10;
    gradients.push(`<linearGradient id="g${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${group.color}" stop-opacity="0"/><stop offset=".7" stop-color="${group.color}" stop-opacity=".55"/><stop offset="1" stop-color="${group.color}" stop-opacity="1"/></linearGradient>`);
    for (let i = 0; i < group.count; i++) {
      const x = strat(seed, i, group.count, group.width, spec.w - group.width);
      const y = pseudo(seed + 1, i, 0, spec.h);
      const len = pseudo(seed + 2, i, group.len[0], group.len[1]);
      const alpha = pseudo(seed + 3, i, group.alpha[0], group.alpha[1]);
      const rect = (top: number) =>
        `<rect x="${n(x - group.width / 2)}" y="${n(top)}" width="${n(group.width, 2)}" height="${n(len)}" rx="${n(group.width / 2, 2)}" fill="url(#g${g})" opacity="${n(alpha, 2)}"/>`;
      rects.push(rect(y));
      if (y + len > spec.h) rects.push(rect(y - spec.h));
    }
  });
  const filter = spec.blur ? `<filter id="b" x="-50%" y="-5%" width="200%" height="110%"><feGaussianBlur stdDeviation="${spec.blur}"/></filter>` : "";
  const body = spec.blur ? `<g filter="url(#b)">${rects.join("")}</g>` : rects.join("");
  return svgDataUri(`<defs>${gradients.join("")}${filter}</defs>${body}`, spec.w, spec.h);
}

function rainLayer(spec: RainLayerSpec, tilt: number): string {
  const style = vars({
    "--tile": rainTile(spec),
    "--tw": `${spec.w}px`,
    "--th": `${spec.h}px`,
    "--dur": `${n(spec.h / spec.speed, 3)}s`,
    "--tilt": `${tilt}deg`,
    "--slope": n(Math.tan((tilt * Math.PI) / 180), 3),
  });
  return `<div class="vn-rain-layer ${spec.cls}" style="${style}"><i></i></div>`;
}

function generateRainMarkup(heavy: boolean): string {
  const prefix = heavy ? "vn-heavy-rain" : "vn-rain";
  const tilt = heavy ? 13 : 8;
  // Two scrolling sheets keep compositing cheap: a back sheet (fine far
  // streaks + mid streaks) and a fast, soft, out-of-focus front sheet.
  const layers: RainLayerSpec[] = [
    {
      cls: `${prefix}-bg`, seed: heavy ? 201 : 101, w: 280, h: 400, speed: heavy ? 1500 : 1150,
      groups: [
        { count: heavy ? 40 : 24, len: [12, 26], width: 1, alpha: [0.22, 0.42], color: "#b4c8e2" },
        { count: heavy ? 22 : 13, len: [30, 54], width: 1.4, alpha: [0.38, 0.62], color: "#c9dbf2" },
      ],
    },
    {
      cls: `${prefix}-fg`, seed: heavy ? 221 : 121, w: 430, h: 520, speed: heavy ? 2700 : 2200, blur: 0.7,
      groups: [{ count: heavy ? 9 : 6, len: [70, 130], width: 2.4, alpha: [0.42, 0.66], color: "#e6f0ff" }],
    },
  ];


  const splashCount = heavy ? 22 : 14;
  const splashes: string[] = [];
  for (let i = 0; i < splashCount; i++) {
    const dur = pseudo(305, i, 0.55, 0.95);
    splashes.push(`<i class="vn-pt vn-splash" style="${vars({
      left: `${n(strat(301, i, splashCount, 2, 98))}%`,
      top: `${n(pseudo(302, i, 74, 97))}%`,
      "--sz": `${n(pseudo(303, i, 10, heavy ? 26 : 20))}px`,
      "--dur": `${n(dur, 2)}s`,
      "--dl": `${n(-pseudo(304, i, 0, dur), 2)}s`,
    })}"></i>`);
  }

  let lens = "";
  if (heavy) {
    // Wet lens: water beads on the camera glass. A few grow heavy and run.
    const dropCount = 12;
    const drops: string[] = [];
    for (let i = 0; i < dropCount; i++) {
      const run = i % 4 === 1;
      const dur = pseudo(315, i, 9, 15);
      drops.push(`<i class="vn-pt vn-drop${run ? " vn-drop--run" : ""}" style="${vars({
        left: `${n(strat(311, i, dropCount, 3, 95))}%`,
        top: `${n(pseudo(312, i, run ? 4 : 6, run ? 40 : 82))}%`,
        "--sz": `${n(pseudo(313, i, 9, 24))}px`,
        "--sq": n(pseudo(314, i, 0.9, 1.2), 2),
        "--dur": `${n(dur, 2)}s`,
        "--dl": `${n(-pseudo(316, i, 0, dur), 2)}s`,
      })}"></i>`);
    }
    lens = `<div class="vn-rain-mist"></div><div class="vn-rain-lens" data-vn-lens-droplets>${drops.join("")}</div>`;
  }

  return `<div class="vn-rain-wash"></div>${layers.map((layer) => rainLayer(layer, tilt)).join("")}<div class="vn-rain-splashes">${splashes.join("")}</div>${lens}`;
}

/* -------------------------------------------------------------------------- */
/* Snow                                                                        */
/* -------------------------------------------------------------------------- */

interface FallLayer {
  cls: string;
  seed: number;
  count: number;
  size: [number, number];
  fall: [number, number];
  opacity: [number, number];
}

/**
 * Falling particle: seeded column (`left`), resting row (`--y`, shown under
 * reduced motion), and independent fall / sway / spin durations so the field
 * never moves in lockstep.
 */
function fallingParticle(cls: string, layer: FallLayer, i: number, extra: Record<string, string> = {}): string {
  const fall = pseudo(layer.seed + 2, i, layer.fall[0], layer.fall[1]);
  const sway = pseudo(layer.seed + 4, i, 2.6, 5.2);
  return `<i class="vn-pt ${cls}" style="${vars({
    left: `${n(strat(layer.seed, i, layer.count, 0.5, 99.5))}%`,
    "--y": `${n(pseudo(layer.seed + 1, i, 2, 96))}cqh`,
    "--sz": `${n(pseudo(layer.seed + 3, i, layer.size[0], layer.size[1]))}px`,
    "--o": n(pseudo(layer.seed + 5, i, layer.opacity[0], layer.opacity[1]), 2),
    "--fd": `${n(fall, 2)}s`,
    "--sd": `${n(sway, 2)}s`,
    "--dl": `${n(-pseudo(layer.seed + 6, i, 0, fall), 2)}s`,
    "--sdl": `${n(-pseudo(layer.seed + 7, i, 0, sway), 2)}s`,
    "--dx": `${n(pseudo(layer.seed + 8, i, -7, 3))}cqw`,
    "--sw": `${n(pseudo(layer.seed + 9, i, 8, 26))}px`,
    ...extra,
  })}"></i>`;
}

function generateSnowMarkup(): string {
  const far: FallLayer = { cls: "vn-snow-bg", seed: 10, count: 50, size: [3.5, 6], fall: [11, 16], opacity: [0.55, 0.85] };
  const mid: FallLayer = { cls: "vn-snow-mg", seed: 20, count: 32, size: [9, 15], fall: [7.5, 10.5], opacity: [0.75, 0.95] };
  const near: FallLayer = { cls: "vn-snow-fg", seed: 30, count: 12, size: [24, 36], fall: [4.6, 6.4], opacity: [0.7, 0.95] };
  const group = (layer: FallLayer, cls: (i: number) => string, extra?: (i: number) => Record<string, string>) => {
    const out: string[] = [];
    for (let i = 0; i < layer.count; i++) out.push(fallingParticle(cls(i), layer, i, extra?.(i)));
    return `<div class="vn-fx-layer ${layer.cls}">${out.join("")}</div>`;
  };
  return [
    `<div class="vn-snow-chill"></div>`,
    group(far, () => "vn-flake vn-flake--far"),
    group(mid, () => "vn-flake vn-flake--mid"),
    // Near flakes: crystal and soft bokeh alternate; crystals turn slowly.
    group(near, (i) => (i % 3 === 0 ? "vn-flake vn-flake--bokeh" : "vn-flake vn-flake--crystal"), (i) => ({
      "--rd": `${n(pseudo(37, i, 6, 12), 2)}s`,
      ...(i % 3 === 0 ? { "--sz": `${n(pseudo(38, i, 40, 64))}px` } : {}),
    })),
  ].join("");
}

/* -------------------------------------------------------------------------- */
/* Sakura                                                                      */
/* -------------------------------------------------------------------------- */

function generateSakuraMarkup(): string {
  const far: FallLayer = { cls: "vn-sakura-bg", seed: 40, count: 20, size: [10, 14], fall: [12, 16], opacity: [0.6, 0.8] };
  const mid: FallLayer = { cls: "vn-sakura-mg", seed: 50, count: 18, size: [17, 23], fall: [8.5, 11.5], opacity: [0.85, 0.97] };
  const near: FallLayer = { cls: "vn-sakura-fg", seed: 60, count: 9, size: [30, 42], fall: [5.6, 7.4], opacity: [0.88, 1] };
  const group = (layer: FallLayer, depth: string) => {
    const out: string[] = [];
    for (let i = 0; i < layer.count; i++) {
      // Tumble axis is seeded per petal so no two flip the same way.
      const ax = n(pseudo(layer.seed + 10, i, 0.4, 1), 2);
      const ay = n(pseudo(layer.seed + 11, i, -0.6, 0.9), 2);
      out.push(fallingParticle(`vn-petal vn-petal--${depth} vn-petal--${"abc"[i % 3]}`, layer, i, {
        "--rd": `${n(pseudo(layer.seed + 12, i, 2.2, 4.4), 2)}s`,
        "--ax": `${ax} ${ay} 0.8`,
        "--r0": `${Math.round(pseudo(layer.seed + 13, i, -60, 60))}deg`,
        "--dx": `${n(pseudo(layer.seed + 8, i, -26, -8))}cqw`,
      }));
    }
    return `<div class="vn-fx-layer ${layer.cls}">${out.join("")}</div>`;
  };
  return `<div class="vn-sakura-light"></div>${group(far, "far")}${group(mid, "mid")}${group(near, "near")}`;
}

/* -------------------------------------------------------------------------- */
/* Fireflies & embers                                                          */
/* -------------------------------------------------------------------------- */

function generateFirefliesMarkup(): string {
  const count = 26;
  const flies: string[] = [];
  for (let i = 0; i < count; i++) {
    const near = i % 5 === 2;
    const far = i % 3 === 0 && !near;
    const wander = pseudo(56, i, 12, 20);
    const blink = pseudo(57, i, 2.6, 4.8);
    const offset = (seed: number) => `${n(pseudo(seed, i, -46, 46))}px ${n(pseudo(seed + 1, i, -34, 34))}px`;
    flies.push(`<i class="vn-pt vn-firefly${near ? " vn-firefly--near" : far ? " vn-firefly--far" : ""}" style="${vars({
      left: `${n(strat(50, i, count, 2, 98))}%`,
      top: `${n(pseudo(51, i, near ? 30 : 14, 88))}%`,
      "--sz": `${n(near ? pseudo(52, i, 44, 64) : far ? pseudo(52, i, 12, 16) : pseudo(52, i, 20, 30))}px`,
      "--wd": `${n(wander, 2)}s`,
      "--bd": `${n(blink, 2)}s`,
      "--dl": `${n(-pseudo(53, i, 0, wander), 2)}s`,
      "--bdl": `${n(-pseudo(54, i, 0, blink), 2)}s`,
      "--p1": offset(58),
      "--p2": offset(60),
      "--p3": offset(62),
    })}"></i>`);
  }
  return `<div class="vn-firefly-haze"></div><div class="vn-fx-layer vn-fireflies">${flies.join("")}</div>`;
}

function generateEmbersMarkup(): string {
  const count = 44;
  const sparks: string[] = [];
  for (let i = 0; i < count; i++) {
    const kind = i % 7 === 3 ? "bokeh" : i % 3 === 1 ? "streak" : i % 2 === 0 ? "far" : "spark";
    const rise = kind === "bokeh" ? pseudo(63, i, 5.5, 7.5) : kind === "far" ? pseudo(63, i, 5.2, 7.2) : pseudo(63, i, 3.2, 5.2);
    const size = kind === "bokeh" ? pseudo(61, i, 26, 40) : kind === "far" ? pseudo(61, i, 5, 8) : pseudo(61, i, 9, 14);
    sparks.push(`<i class="vn-pt vn-ember vn-ember--${kind}" style="${vars({
      left: `${n(strat(60, i, count, 1, 99))}%`,
      "--y": `${n(pseudo(64, i, 8, 92))}cqh`,
      "--sz": `${n(size)}px`,
      "--fd": `${n(rise, 2)}s`,
      "--dl": `${n(-pseudo(62, i, 0, rise), 2)}s`,
      "--dx": `${n(pseudo(65, i, -4, 10))}cqw`,
      "--sw": `${n(pseudo(66, i, 8, 22))}px`,
      "--sd": `${n(pseudo(67, i, 1.1, 2.2), 2)}s`,
      "--fl": `${n(pseudo(68, i, 0.12, 0.3), 2)}s`,
    })}"></i>`);
  }
  return `<div class="vn-ember-glow"></div><div class="vn-fx-layer vn-embers">${sparks.join("")}</div>`;
}

/* -------------------------------------------------------------------------- */
/* Fog                                                                         */
/* -------------------------------------------------------------------------- */

function generateFogMarkup(): string {
  // Three seamless noise banks (textures live in VN_EFFECTS_CSS) drifting at
  // different speeds and directions, denser toward the ground.
  return [
    `<div class="vn-fog-wash"></div>`,
    `<div class="vn-fog-layer vn-fog-layer-1"><i></i></div>`,
    `<div class="vn-fog-layer vn-fog-layer-2"><i></i></div>`,
    `<div class="vn-fog-layer vn-fog-layer-3"><i></i></div>`,
  ].join("");
}

/* -------------------------------------------------------------------------- */
/* One-shot bursts                                                             */
/* -------------------------------------------------------------------------- */

const BURST_SVG_ATTRS = `viewBox="0 0 800 600" preserveAspectRatio="none" aria-hidden="true"`;

/**
 * Manga focus lines: tapered wedges converge on an irregular clear centre.
 * Two interleaved sets flicker against each other while the frame settles.
 */
function generateSpeedLinesMarkup(instanceId?: string | number): string {
  const focusId = instanceId !== undefined ? `vn-sl-focus-${instanceId}` : "vn-sl-focus";
  const count = 76;
  const sets: [string[], string[]] = [[], []];
  for (let i = 0; i < count; i++) {
    const angle = ((i + pseudo(70, i, -0.35, 0.35)) / count) * Math.PI * 2;
    const inner = pseudo(71, i, 0.5, 0.78);
    const half = (pseudo(72, i, 0.25, 1.15) * Math.PI) / 180;
    const outer = 1.35;
    const point = (a: number, r: number) => `${n(400 + 400 * r * Math.cos(a))},${n(300 + 300 * r * Math.sin(a))}`;
    const opacity = n(pseudo(73, i, 0.55, 0.95), 2);
    sets[i % 2]!.push(`<polygon points="${point(angle, inner)} ${point(angle - half, outer)} ${point(angle + half, outer)}" opacity="${opacity}"/>`);
  }
  return `<svg class="vn-speed-lines" ${BURST_SVG_ATTRS}>
    <defs><radialGradient id="${focusId}" cx="50%" cy="50%" r="72%"><stop offset=".45" stop-color="#05060a" stop-opacity="0"/><stop offset="1" stop-color="#05060a" stop-opacity=".42"/></radialGradient></defs>
    <rect class="vn-speed-lines-vignette" width="800" height="600" fill="url(#${focusId})"/>
    <g class="vn-speed-lines-a" fill="#fff">${sets[0].join("")}</g>
    <g class="vn-speed-lines-b" fill="#fff">${sets[1].join("")}</g>
  </svg>`.replace(/\n\s*/g, "");
}

/** Shared burst particle: flies from the origin to (--tx, --ty). */
function burstParticle(cls: string, style: Record<string, string>): string {
  return `<i class="vn-pt ${cls}" style="${vars(style)}"></i>`;
}

function generateSparkleBurstMarkup(): string {
  const count = 22;
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const angle = ((i + pseudo(80, i, -0.3, 0.3)) / count) * Math.PI * 2;
    const dist = pseudo(81, i, 16, 42);
    out.push(burstParticle(`vn-sparkle vn-sparkle--${"abcd"[i % 4]}`, {
      "--tx": `${n(Math.cos(angle) * dist)}cqmin`,
      "--ty": `${n(Math.sin(angle) * dist * 0.85)}cqmin`,
      "--sz": `${n(pseudo(82, i, 26, 58))}px`,
      "--dl": `${Math.round(pseudo(83, i, 0, 110))}ms`,
      "--rot": `${Math.round(pseudo(84, i, 45, 140))}deg`,
    }));
  }
  const dust = 14;
  for (let i = 0; i < dust; i++) {
    const angle = ((i + 0.5 + pseudo(85, i, -0.4, 0.4)) / dust) * Math.PI * 2;
    const dist = pseudo(86, i, 24, 46);
    out.push(burstParticle("vn-sparkle-dust", {
      "--tx": `${n(Math.cos(angle) * dist)}cqmin`,
      "--ty": `${n(Math.sin(angle) * dist * 0.85)}cqmin`,
      "--sz": `${n(pseudo(87, i, 5, 10))}px`,
      "--dl": `${Math.round(pseudo(88, i, 40, 160))}ms`,
    }));
  }
  return `<div class="vn-burst vn-burst--sparkle"><b class="vn-burst-bloom"></b><b class="vn-burst-ring"></b>${out.join("")}</div>`;
}

function generateHeartsBurstMarkup(): string {
  const count = 16;
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const soft = i % 5 === 4;
    const x = strat(90, i, count, -34, 34);
    out.push(burstParticle(`vn-heart vn-heart--${"abc"[i % 3]}${soft ? " vn-heart--soft" : ""}`, {
      "--tx": `${n(x)}cqmin`,
      "--ty": `${n(-pseudo(91, i, 22, 46))}cqh`,
      "--sw": `${n(pseudo(94, i, -5, 5))}cqmin`,
      "--sz": `${n(soft ? pseudo(92, i, 60, 84) : pseudo(92, i, 28, 54))}px`,
      "--dl": `${Math.round(pseudo(93, i, 0, 170))}ms`,
      "--r0": `${Math.round(pseudo(95, i, -22, 22))}deg`,
    }));
  }
  return `<div class="vn-burst vn-burst--hearts"><b class="vn-burst-bloom"></b>${out.join("")}</div>`;
}

function generateConfettiMarkup(): string {
  const count = 46;
  const shapes = ["rect", "ribbon", "rect", "dot", "square"];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(`<i class="vn-pt vn-confetti-piece vn-confetti--${shapes[i % shapes.length]} vn-confetti--c${i % 6}" style="${vars({
      left: `${n(strat(100, i, count, 4, 96))}%`,
      top: `${n(pseudo(101, i, 4, 40))}%`,
      "--kx": `${n(pseudo(102, i, -4, 4))}cqw`,
      "--ky": `${n(-pseudo(103, i, 2, 6))}cqh`,
      "--tx": `${n(pseudo(104, i, -8, 8))}cqw`,
      "--ty": `${n(pseudo(105, i, 50, 76))}cqh`,
      "--ax": `${n(pseudo(106, i, 0.2, 1), 2)} ${n(pseudo(107, i, -1, 1), 2)} ${n(pseudo(108, i, 0.1, 0.6), 2)}`,
      "--spin": `${Math.round(pseudo(109, i, 540, 1260)) * (i % 2 ? 1 : -1)}deg`,
      "--dl": `${Math.round(pseudo(110, i, 0, 90))}ms`,
    })}"></i>`);
  }
  return `<div class="vn-burst vn-burst--confetti">${out.join("")}</div>`;
}

/** Jagged bolt polyline from the top edge toward the horizon, plus forks. */
function generateLightningMarkup(): string {
  const segments = 11;
  const x0 = 545;
  const points: Array<[number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = x0 - 60 * t + (i === 0 ? 0 : pseudo(120, i, -26, 26));
    const y = -10 + t * 400 + (i === 0 || i === segments ? 0 : pseudo(121, i, -10, 10));
    points.push([x, y]);
  }
  const fork = (from: number, seed: number, dir: number, steps: number) => {
    const out: Array<[number, number]> = [points[from]!];
    let [x, y] = points[from]!;
    for (let i = 1; i <= steps; i++) {
      x += dir * pseudo(seed, i, 14, 30);
      y += pseudo(seed + 1, i, 22, 36);
      out.push([x, y]);
    }
    return out;
  };
  const d = (pts: Array<[number, number]>) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}`;
  const main = d(points);
  const forks = [fork(3, 122, 1, 4), fork(6, 124, -1, 3), fork(8, 126, 1, 2)].map(d);
  const path = (dd: string, cls: string) => `<path class="${cls}" d="${dd}" vector-effect="non-scaling-stroke"/>`;
  return `<div class="vn-bolt"><b class="vn-bolt-sky"></b><svg ${BURST_SVG_ATTRS}>
    <g class="vn-bolt-glow">${path(main, "vn-bolt-main")}${forks.map((f) => path(f, "vn-bolt-fork")).join("")}</g>
    <g class="vn-bolt-core">${path(main, "vn-bolt-main")}${forks.map((f) => path(f, "vn-bolt-fork")).join("")}</g>
  </svg></div>`.replace(/\n\s*/g, "");
}


/* -------------------------------------------------------------------------- */
/* Sunbeams & Dust Motes                                                      */
/* -------------------------------------------------------------------------- */

function generateSunbeamsMarkup(): string {
  const count = 28;
  const motes: string[] = [];
  for (let i = 0; i < count; i++) {
    const sz = pseudo(81, i, 2.5, 6);
    const dur = pseudo(82, i, 6.5, 12);
    const sway = pseudo(83, i, 4, 8);
    motes.push(`<i class="vn-pt vn-mote" style="${vars({
      left: `${n(strat(80, i, count, 2, 98))}%`,
      top: `${n(pseudo(84, i, 4, 94))}%`,
      "--sz": `${n(sz)}px`,
      "--o": n(pseudo(85, i, 0.45, 0.95), 2),
      "--fd": `${n(dur, 2)}s`,
      "--sd": `${n(sway, 2)}s`,
      "--dl": `${n(-pseudo(86, i, 0, dur), 2)}s`,
      "--dx": `${n(pseudo(87, i, -12, 12))}cqw`,
      "--dy": `${n(pseudo(88, i, -20, -5))}cqh`,
    })}"></i>`);
  }
  return `<div class="vn-sunbeams-light"></div><div class="vn-fx-layer vn-sunbeams-motes">${motes.join("")}</div>`;
}

/* -------------------------------------------------------------------------- */
/* Shooting Stars                                                             */
/* -------------------------------------------------------------------------- */

function generateShootingStarsMarkup(): string {
  const count = 12;
  const stars: string[] = [];
  for (let i = 0; i < count; i++) {
    const dur = pseudo(91, i, 1.8, 3.2);
    const len = pseudo(92, i, 60, 110);
    stars.push(`<i class="vn-pt vn-shooting-star" style="${vars({
      left: `${n(strat(90, i, count, 5, 85))}%`,
      top: `${n(pseudo(93, i, 2, 50))}%`,
      "--sz": `${n(len)}px`,
      "--fd": `${n(dur, 2)}s`,
      "--dl": `${n(pseudo(94, i, 0.2, 5.5), 2)}s`,
      "--tx": `${n(pseudo(95, i, 18, 32))}cqw`,
      "--ty": `${n(pseudo(96, i, 16, 28))}cqh`,
      "--rot": `${Math.round(pseudo(97, i, 32, 48))}deg`,
    })}"></i>`);
  }
  return `<div class="vn-stars-sky"></div><div class="vn-fx-layer vn-shooting-stars">${stars.join("")}</div>`;
}

/* -------------------------------------------------------------------------- */
/* Autumn Leaves                                                              */
/* -------------------------------------------------------------------------- */

function generateAutumnLeavesMarkup(): string {
  const count = 28;
  const leaves: string[] = [];
  for (let i = 0; i < count; i++) {
    const fall = pseudo(101, i, 6.5, 11);
    const sway = pseudo(102, i, 2.8, 5);
    const ax = n(pseudo(103, i, 0.3, 0.9), 2);
    const ay = n(pseudo(104, i, -0.7, 0.8), 2);
    leaves.push(fallingParticle(`vn-leaf vn-leaf--${"abc"[i % 3]}`, { cls: "", seed: 100, count, size: [16, 28], fall: [6.5, 11], opacity: [0.8, 0.98] }, i, {
      "--rd": `${n(pseudo(105, i, 2.5, 4.8), 2)}s`,
      "--ax": `${ax} ${ay} 0.8`,
      "--r0": `${Math.round(pseudo(106, i, -70, 70))}deg`,
      "--dx": `${n(pseudo(107, i, -22, -6))}cqw`,
      "--sw": `${n(pseudo(108, i, 14, 32))}px`,
    }));
  }
  return `<div class="vn-autumn-light"></div><div class="vn-fx-layer vn-autumn-leaves">${leaves.join("")}</div>`;
}

/* -------------------------------------------------------------------------- */
/* Underwater Bubbles                                                         */
/* -------------------------------------------------------------------------- */

function generateUnderwaterBubblesMarkup(): string {
  const count = 26;
  const bubbles: string[] = [];
  for (let i = 0; i < count; i++) {
    const rise = pseudo(111, i, 4.5, 9);
    const wobble = pseudo(112, i, 1.8, 3.4);
    bubbles.push(`<i class="vn-pt vn-bubble vn-bubble--${"ab"[i % 2]}" style="${vars({
      left: `${n(strat(110, i, count, 2, 98))}%`,
      "--sz": `${n(pseudo(113, i, 8, 26))}px`,
      "--o": n(pseudo(114, i, 0.5, 0.92), 2),
      "--fd": `${n(rise, 2)}s`,
      "--sd": `${n(wobble, 2)}s`,
      "--dl": `${n(-pseudo(115, i, 0, rise), 2)}s`,
      "--sdl": `${n(-pseudo(116, i, 0, wobble), 2)}s`,
      "--dx": `${n(pseudo(117, i, -8, 8))}cqw`,
      "--sw": `${n(pseudo(118, i, 6, 16))}px`,
    })}"></i>`);
  }
  return `<div class="vn-underwater-caustic"></div><div class="vn-fx-layer vn-bubbles">${bubbles.join("")}</div>`;
}

/* -------------------------------------------------------------------------- */
/* Floating Runes                                                             */
/* -------------------------------------------------------------------------- */

function generateFloatingRunesMarkup(): string {
  const count = 20;
  const runes: string[] = [];
  for (let i = 0; i < count; i++) {
    const rise = pseudo(121, i, 6, 12);
    runes.push(`<i class="vn-pt vn-rune vn-rune--${"abcd"[i % 4]}" style="${vars({
      left: `${n(strat(120, i, count, 4, 96))}%`,
      "--sz": `${n(pseudo(122, i, 18, 32))}px`,
      "--o": n(pseudo(123, i, 0.45, 0.9), 2),
      "--fd": `${n(rise, 2)}s`,
      "--dl": `${n(-pseudo(124, i, 0, rise), 2)}s`,
      "--dx": `${n(pseudo(125, i, -10, 10))}cqw`,
      "--spin": `${Math.round(pseudo(126, i, -180, 180))}deg`,
    })}"></i>`);
  }
  return `<div class="vn-runes-glow"></div><div class="vn-fx-layer vn-floating-runes">${runes.join("")}</div>`;
}

/* -------------------------------------------------------------------------- */
/* Snowstorm                                                                  */
/* -------------------------------------------------------------------------- */

function generateSnowstormMarkup(): string {
  const count = 48;
  const shards: string[] = [];
  for (let i = 0; i < count; i++) {
    const gust = pseudo(131, i, 1.2, 2.6);
    shards.push(`<i class="vn-pt vn-snowstorm-shard" style="${vars({
      left: `${n(strat(130, i, count, -10, 110))}%`,
      top: `${n(pseudo(132, i, -10, 100))}%`,
      "--sz": `${n(pseudo(133, i, 14, 38))}px`,
      "--o": n(pseudo(134, i, 0.6, 0.95), 2),
      "--fd": `${n(gust, 2)}s`,
      "--dl": `${n(-pseudo(135, i, 0, gust), 2)}s`,
    })}"></i>`);
  }
  return `<div class="vn-snowstorm-frost"></div><div class="vn-fx-layer vn-snowstorm-gusts">${shards.join("")}</div>`;
}

/* -------------------------------------------------------------------------- */
/* New Stage Effects                                                          */
/* -------------------------------------------------------------------------- */

function generateGlitchMarkup(): string {
  return `<div class="vn-fx-glitch"><div class="vn-glitch-scanlines"></div><div class="vn-glitch-slice"></div></div>`;
}

function generateCinemaBarsMarkup(): string {
  return `<div class="vn-cinema-bar vn-cinema-bar--top"></div><div class="vn-cinema-bar vn-cinema-bar--bottom"></div>`;
}

/* -------------------------------------------------------------------------- */
/* New Ambient Effects: Sandstorm, Bioluminescent Spores, Aurora,             */
/* Candlelight & Hearth, Neon Haze                                            */
/* -------------------------------------------------------------------------- */

function generateSandstormMarkup(): string {
  const count = 42;
  const grains: string[] = [];
  for (let i = 0; i < count; i++) {
    const dur = pseudo(141, i, 0.9, 2.0);
    grains.push(`<i class="vn-pt vn-sand-grain" style="${vars({
      left: `${n(pseudo(140, i, -15, 25))}%`,
      top: `${n(strat(142, i, count, 2, 98))}%`,
      "--sz": `${n(pseudo(143, i, 12, 34))}px`,
      "--o": n(pseudo(144, i, 0.4, 0.85), 2),
      "--fd": `${n(dur, 2)}s`,
      "--dl": `${n(-pseudo(145, i, 0, dur), 2)}s`,
    })}"></i>`);
  }
  return `<div class="vn-sandstorm-haze"></div><div class="vn-fx-layer vn-sandstorm-gusts">${grains.join("")}</div>`;
}

function generateSporesMarkup(): string {
  const count = 30;
  const spores: string[] = [];
  for (let i = 0; i < count; i++) {
    const dur = pseudo(151, i, 6.5, 13);
    spores.push(`<i class="vn-pt vn-spore vn-spore--${i % 2 === 0 ? "emerald" : "cyan"}" style="${vars({
      left: `${n(strat(150, i, count, 2, 98))}%`,
      top: `${n(pseudo(152, i, 18, 96))}%`,
      "--sz": `${n(pseudo(153, i, 4, 10))}px`,
      "--dx": `${n(pseudo(154, i, -36, 36))}px`,
      "--o": n(pseudo(155, i, 0.45, 0.92), 2),
      "--fd": `${n(dur, 2)}s`,
      "--dl": `${n(-pseudo(156, i, 0, dur), 2)}s`,
    })}"></i>`);
  }
  return `<div class="vn-spores-glow"></div><div class="vn-fx-layer vn-spores">${spores.join("")}</div>`;
}

function generateAuroraMarkup(): string {
  const glints: string[] = [];
  const count = 20;
  for (let i = 0; i < count; i++) {
    const dur = pseudo(161, i, 2.8, 5.5);
    glints.push(`<i class="vn-pt vn-aurora-star" style="${vars({
      left: `${n(strat(160, i, count, 3, 97))}%`,
      top: `${n(pseudo(162, i, 3, 46))}%`,
      "--sz": `${n(pseudo(163, i, 3, 6))}px`,
      "--o": n(pseudo(164, i, 0.35, 0.85), 2),
      "--fd": `${n(dur, 2)}s`,
      "--dl": `${n(-pseudo(165, i, 0, dur), 2)}s`,
    })}"></i>`);
  }
  return `<div class="vn-aurora-veil"><div class="vn-aurora-band vn-aurora-band--1"></div><div class="vn-aurora-band vn-aurora-band--2"></div><div class="vn-aurora-band vn-aurora-band--3"></div></div><div class="vn-fx-layer vn-aurora">${glints.join("")}</div>`;
}

function generateCandlelightMarkup(): string {
  const count = 22;
  const motes: string[] = [];
  for (let i = 0; i < count; i++) {
    const dur = pseudo(171, i, 5.5, 11);
    motes.push(`<i class="vn-pt vn-candle-mote" style="${vars({
      left: `${n(strat(170, i, count, 6, 94))}%`,
      top: `${n(pseudo(172, i, 30, 96))}%`,
      "--sz": `${n(pseudo(173, i, 3.2, 6.5))}px`,
      "--dx": `${n(pseudo(174, i, -18, 18))}px`,
      "--o": n(pseudo(175, i, 0.35, 0.78), 2),
      "--fd": `${n(dur, 2)}s`,
      "--dl": `${n(-pseudo(176, i, 0, dur), 2)}s`,
    })}"></i>`);
  }
  return `<div class="vn-candle-glow"></div><div class="vn-fx-layer vn-candle-motes">${motes.join("")}</div>`;
}

function generateNeonHazeMarkup(): string {
  const count = 18;
  const prisms: string[] = [];
  for (let i = 0; i < count; i++) {
    const dur = pseudo(181, i, 5.0, 9.5);
    prisms.push(`<i class="vn-pt vn-neon-prism vn-neon-prism--${i % 2 === 0 ? "cyan" : "magenta"}" style="${vars({
      left: `${n(strat(180, i, count, 4, 96))}%`,
      top: `${n(pseudo(182, i, 8, 92))}%`,
      "--sz": `${n(pseudo(183, i, 3.5, 8))}px`,
      "--dx": `${n(pseudo(184, i, -22, 22))}px`,
      "--o": n(pseudo(185, i, 0.28, 0.72), 2),
      "--fd": `${n(dur, 2)}s`,
      "--dl": `${n(-pseudo(186, i, 0, dur), 2)}s`,
    })}"></i>`);
  }
  return `<div class="vn-neon-wash"></div><div class="vn-neon-scan"></div><div class="vn-fx-layer vn-neon-prisms">${prisms.join("")}</div>`;
}

/* -------------------------------------------------------------------------- */
/* New One-Shot Stage Effects: Slash Arc, Shockwave, Lens Flare, Shatter      */
/* -------------------------------------------------------------------------- */

function generateSlashArcMarkup(): string {
  const sparks: string[] = [];
  for (let i = 0; i < 6; i++) {
    sparks.push(`<i class="vn-pt vn-slash-spark" style="${vars({
      left: `${n(18 + i * 13)}%`,
      top: `${n(80 - i * 11.5)}%`,
      "--sz": `${n(pseudo(190, i, 4, 7.5))}px`,
      "--tx": `${n(pseudo(191, i, -36, 36))}px`,
      "--ty": `${n(pseudo(192, i, -36, 36))}px`,
    })}"></i>`);
  }
  return `<div class="vn-fx-slash"><svg class="vn-slash-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M 8 88 Q 48 44 92 10 Q 52 52 12 92 Z" fill="rgba(165,243,252,0.85)"/><path d="M 10 89 Q 50 47 90 12 Q 50 49 11 90 Z" fill="rgba(255,255,255,0.96)"/></svg>${sparks.join("")}</div>`;
}

function generateShockwaveMarkup(): string {
  return `<div class="vn-fx-shockwave"><div class="vn-shockwave-ring vn-shockwave-ring--outer"></div><div class="vn-shockwave-ring vn-shockwave-ring--inner"></div></div>`;
}

function generateLensFlareMarkup(): string {
  return `<div class="vn-fx-lens-flare"><div class="vn-flare-halo"></div><div class="vn-flare-streak"></div><div class="vn-flare-core"></div></div>`;
}

function generateShatterMarkup(): string {
  const shards: string[] = [];
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + pseudo(200, i, -0.2, 0.2);
    const dist = pseudo(201, i, 65, 160);
    shards.push(`<i class="vn-pt vn-shatter-shard" style="${vars({
      left: `${n(50 + Math.cos(angle) * 8)}%`,
      top: `${n(48 + Math.sin(angle) * 8)}%`,
      "--sz": `${n(pseudo(202, i, 10, 22))}px`,
      "--tx": `${n(Math.cos(angle) * dist)}px`,
      "--ty": `${n(Math.sin(angle) * dist)}px`,
      "--rot": `${n(pseudo(203, i, -180, 180))}deg`,
    })}"></i>`);
  }
  const cracks = [
    "50,48 32,34 14,18", "50,48 68,30 88,12", "50,48 76,54 96,62",
    "50,48 64,74 78,94", "50,48 30,72 16,90", "50,48 22,46 4,40",
    "32,34 26,18", "68,30 72,44", "64,74 44,88"
  ].map(pts => `<polyline points="${pts}" fill="none" stroke="rgba(224,247,255,0.88)" stroke-width="0.55" stroke-linecap="round"/>`).join("");
  return `<div class="vn-fx-shatter"><svg class="vn-shatter-web" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${cracks}</svg>${shards.join("")}</div>`;
}

/* -------------------------------------------------------------------------- */
/* Wave F2 Ambient & One-Shot Visual Effects                                  */
/* -------------------------------------------------------------------------- */

function generateStarfieldMarkup(): string {
  const count = 36;
  const stars: string[] = [];
  for (let i = 0; i < count; i++) {
    const dur = pseudo(211, i, 2.4, 5.4);
    stars.push(`<i class="vn-pt vn-starfield-star${i % 4 === 0 ? " vn-starfield-star--bright" : ""}" style="${vars({
      left: `${n(strat(210, i, count, 2, 98))}%`,
      top: `${n(pseudo(212, i, 3, 72))}%`,
      "--sz": `${n(pseudo(213, i, 2, i % 4 === 0 ? 5.2 : 3.4))}px`,
      "--o": n(pseudo(214, i, 0.35, 0.92), 2),
      "--fd": `${n(dur, 2)}s`,
      "--dl": `${n(-pseudo(215, i, 0, dur), 2)}s`,
    })}"></i>`);
  }
  return `<div class="vn-starfield-glow"></div><div class="vn-fx-layer vn-starfield">${stars.join("")}</div>`;
}

function generateDandelionMarkup(): string {
  const count = 24;
  const seeds: string[] = [];
  for (let i = 0; i < count; i++) {
    const dur = pseudo(221, i, 7.5, 13.5);
    seeds.push(`<i class="vn-pt vn-dandelion-seed" style="${vars({
      left: `${n(strat(220, i, count, 2, 98))}%`,
      top: `${n(pseudo(222, i, 8, 92))}%`,
      "--sz": `${n(pseudo(223, i, 6, 13))}px`,
      "--dx": `${n(pseudo(224, i, 14, 34))}cqw`,
      "--dy": `${n(pseudo(225, i, -18, 12))}cqh`,
      "--o": n(pseudo(226, i, 0.45, 0.92), 2),
      "--fd": `${n(dur, 2)}s`,
      "--dl": `${n(-pseudo(227, i, 0, dur), 2)}s`,
    })}"></i>`);
  }
  return `<div class="vn-dandelion-haze"></div><div class="vn-fx-layer vn-dandelion">${seeds.join("")}</div>`;
}

function generateAshFallMarkup(): string {
  const count = 36;
  const flakes: string[] = [];
  for (let i = 0; i < count; i++) {
    const dur = pseudo(231, i, 6.2, 11.5);
    flakes.push(`<i class="vn-pt vn-ash-flake${i % 6 === 0 ? " vn-ash-flake--ember" : ""}" style="${vars({
      left: `${n(strat(230, i, count, 1, 99))}%`,
      "--y": `${n(pseudo(232, i, 2, 96))}cqh`,
      "--sz": `${n(pseudo(233, i, 3.5, 9))}px`,
      "--dx": `${n(pseudo(234, i, -10, 12))}cqw`,
      "--o": n(pseudo(235, i, 0.38, 0.86), 2),
      "--fd": `${n(dur, 2)}s`,
      "--dl": `${n(-pseudo(236, i, 0, dur), 2)}s`,
    })}"></i>`);
  }
  return `<div class="vn-ash-haze"></div><div class="vn-fx-layer vn-ash-fall">${flakes.join("")}</div>`;
}

function generatePetalBurstMarkup(): string {
  const count = 22;
  const petals: string[] = [];
  for (let i = 0; i < count; i++) {
    const angle = ((i + pseudo(240, i, -0.25, 0.25)) / count) * Math.PI * 2;
    const dist = pseudo(241, i, 18, 46);
    petals.push(burstParticle(`vn-petal-burst-piece vn-petal-burst--${"abc"[i % 3]}`, {
      "--tx": `${n(Math.cos(angle) * dist)}cqmin`,
      "--ty": `${n(Math.sin(angle) * dist * 0.85)}cqmin`,
      "--sz": `${n(pseudo(242, i, 14, 28))}px`,
      "--rot": `${Math.round(pseudo(243, i, -220, 220))}deg`,
      "--dl": `${Math.round(pseudo(244, i, 0, 110))}ms`,
    }));
  }
  return `<div class="vn-burst vn-burst--petals">${petals.join("")}</div>`;
}

function generateIrisFocusMarkup(): string {
  return `<div class="vn-fx-iris-focus"><div class="vn-iris-vignette"></div><div class="vn-iris-ring"></div></div>`;
}
