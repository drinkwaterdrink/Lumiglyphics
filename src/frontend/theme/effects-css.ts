/**
 * Visual Novel Stage Visual Effects & Ambient Stylesheets
 *
 * Camera moves, screen flashes, one-shot particle bursts, ambient weather and
 * mood grades. Particle markup comes from stage/procedural-particles.ts; every
 * shape is a local inline SVG data URI built here (no network assets).
 *
 * Layering contract:
 * - ambient weather / grades live in `[data-vn-ambient]` inside the scene
 *   (under the readability scrim and the dialogue box);
 * - bursts live in `[data-vn-fx]` above the scene, below the dialogue box;
 * - nothing here ever takes pointer events.
 *
 * Motion only animates transform / translate / rotate / scale / opacity (and
 * filter on the scene image for blur_pulse). `prefers-reduced-motion` freezes
 * every particle in place and keeps grades static; the stage's
 * `data-vn-effect-intensity="gentle"` halves particle density.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Inline SVG image as a CSS `url(...)`. Base64 keeps the value free of quotes
 * and of the namespace URL text, so it is safe inside inline style attributes.
 */
export function svgDataUri(body: string, width: number, height: number): string {
  const svg = `<svg xmlns="${SVG_NS}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${body}</svg>`;
  return `url(data:image/svg+xml;base64,${btoa(svg)})`;
}

/* ---------------------------------- shapes --------------------------------- */

const PETAL_PATH = "M20 46C10 39 3.5 28 5 16C6 8 11 3.5 16.5 4.5L20 10.5L23.5 4.5C29 3.5 34 8 35 16C36.5 28 30 39 20 46Z";

function petal(edge: string, mid: string, center: string, blur = 0): string {
  const filter = blur ? `<filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${blur}"/></filter>` : "";
  return svgDataUri(
    `<defs><radialGradient id="g" cx="50%" cy="88%" r="85%"><stop offset="0" stop-color="${center}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${edge}"/></radialGradient>${filter}</defs>` +
      `<g${blur ? ' filter="url(#b)"' : ""}><path d="${PETAL_PATH}" fill="url(#g)"/>` +
      `<path d="M20 44C19.5 34 19.6 22 20 12" stroke="${edge}" stroke-opacity=".35" stroke-width=".9" fill="none"/></g>`,
    40,
    50,
  );
}

const SHAPE_PETAL_A = petal("#f39ab4", "#ffc6d5", "#fff4f7");
const SHAPE_PETAL_B = petal("#e9799d", "#fbb0c6", "#ffe9f0");
const SHAPE_PETAL_C = petal("#f7c1d0", "#ffe1ea", "#ffffff");
const SHAPE_PETAL_SOFT = petal("#f5a8bf", "#ffcbd9", "#fff2f6", 1.6);

function flakeArm(angle: number): string {
  return `<g transform="rotate(${angle} 32 32)"><path d="M32 32V5M32 13l-6-6M32 13l6-6M32 22l-8-6M32 22l8-6"/></g>`;
}

const FLAKE_ARMS = [0, 60, 120, 180, 240, 300].map(flakeArm).join("");
const SHAPE_FLAKE = svgDataUri(
  `<defs><filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter></defs>` +
    `<g stroke="#eef6ff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".6" filter="url(#b)">${FLAKE_ARMS}</g>` +
    `<g stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" fill="none">${FLAKE_ARMS}</g>` +
    `<circle cx="32" cy="32" r="4" fill="#fff"/>`,
  64,
  64,
);

const SPARKLE_PATH = "M32 2C33.6 22 42 30.4 62 32C42 33.6 33.6 42 32 62C30.4 42 22 33.6 2 32C22 30.4 30.4 22 32 2Z";

function sparkle(color: string): string {
  return svgDataUri(
    `<defs><filter id="b" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.2"/></filter>` +
      `<radialGradient id="c"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>` +
      `<path d="${SPARKLE_PATH}" fill="${color}" opacity=".85" filter="url(#b)"/>` +
      `<path d="${SPARKLE_PATH}" fill="${color}"/>` +
      `<path d="${SPARKLE_PATH}" fill="#fff" transform="translate(32 32) scale(.45) translate(-32 -32)"/>` +
      `<circle cx="32" cy="32" r="9" fill="url(#c)"/>`,
    64,
    64,
  );
}

const SHAPE_SPARKLE_A = sparkle("#ffd66b");
const SHAPE_SPARKLE_B = sparkle("#fff6dc");
const SHAPE_SPARKLE_C = sparkle("#8ff0ff");
const SHAPE_SPARKLE_D = sparkle("#ffb0d4");

const HEART_PATH = "M32 55C14 42 5 31 5 19C5 10 11.5 4 19.5 4C25 4 29.5 7 32 12C34.5 7 39 4 44.5 4C52.5 4 59 10 59 19C59 31 50 42 32 55Z";

function heart(light: string, base: string, deep: string, soft = false): string {
  const blur = soft ? 4.5 : 2.6;
  return svgDataUri(
    `<defs><filter id="b" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${blur}"/></filter>` +
      `<linearGradient id="g" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="${light}"/><stop offset=".5" stop-color="${base}"/><stop offset="1" stop-color="${deep}"/></linearGradient></defs>` +
      (soft
        ? `<path d="${HEART_PATH}" fill="url(#g)" opacity=".5" filter="url(#b)" transform="translate(32 30) scale(.82) translate(-32 -30)"/>`
        : `<path d="${HEART_PATH}" fill="${base}" opacity=".6" filter="url(#b)"/>` +
          `<path d="${HEART_PATH}" fill="url(#g)" transform="translate(32 30) scale(.86) translate(-32 -30)"/>` +
          `<ellipse cx="21" cy="17" rx="7" ry="4.2" transform="rotate(-32 21 17)" fill="#fff" opacity=".55"/>`),
    64,
    60,
  );
}

const SHAPE_HEART_A = heart("#ff9fb6", "#ff4d7a", "#c4194a");
const SHAPE_HEART_B = heart("#ffd0dc", "#ff86a6", "#e24f7a");
const SHAPE_HEART_C = heart("#f4c2ff", "#d667ff", "#9a2fd0");
const SHAPE_HEART_SOFT = heart("#ffc2d2", "#ff7aa0", "#e0457a", true);

/**
 * Seamless (stitched) fractal noise rendered as soft white mist. The vertical
 * density profile (`stops`: offset/opacity pairs, top to bottom) is baked into
 * the texture, so the drifting layers need no per-frame CSS mask.
 */
function mistNoise(width: number, height: number, freq: string, seed: number, alphaGain: number, alphaOffset: number, stops: Array<[number, number]>): string {
  const gradient = stops.map(([offset, opacity]) => `<stop offset="${offset}" stop-color="#fff" stop-opacity="${opacity}"/>`).join("");
  return svgDataUri(
    `<defs><linearGradient id="v" x1="0" y1="0" x2="0" y2="1">${gradient}</linearGradient><mask id="m"><rect width="${width}" height="${height}" fill="url(#v)"/></mask></defs>` +
      `<filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="4" seed="${seed}" stitchTiles="stitch"/>` +
      `<feColorMatrix values="0 0 0 0 .9 0 0 0 0 .93 0 0 0 0 .97 ${alphaGain} 0 0 0 ${alphaOffset}"/></filter>` +
      `<g mask="url(#m)"><rect width="${width}" height="${height}" filter="url(#n)"/></g>`,
    width,
    height,
  );
}

const TEX_FOG_FAR = mistNoise(1024, 384, "0.0039 0.0104", 7, 1.9, -0.62, [[0, 0], [0.4, 1], [0.72, 1], [1, 0]]);
const TEX_FOG_MID = mistNoise(896, 384, "0.0045 0.013", 13, 2.1, -0.7, [[0, 0], [0.35, 1], [1, 1]]);
const TEX_FOG_NEAR = mistNoise(1280, 448, "0.0031 0.0089", 21, 2.4, -0.78, [[0, 0], [0.55, 1], [1, 1]]);
const TEX_FOG_BANK = mistNoise(896, 384, "0.0045 0.013", 13, 2.1, -0.7, [[0, 0], [0.75, 1], [1, 1]]);

/** Seamless monochrome film grain (used with an overlay blend). */
const SHAPE_LEAF_MAPLE_RED = svgDataUri(
  `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff733b"/><stop offset=".6" stop-color="#d62e1b"/><stop offset="1" stop-color="#801008"/></linearGradient></defs>` +
    `<path d="M20 38 L17 32 L7 32 L13 26 L5 20 L14 18 L9 8 L18 14 L20 2 L22 14 L31 8 L26 18 L35 20 L27 26 L33 32 L23 32 Z" fill="url(#g)"/>` +
    `<path d="M20 38 L20 12 M20 26 L12 20 M20 24 L28 18" stroke="#ffa366" stroke-width=".8" fill="none" opacity=".5"/>`,
  40,
  42,
);

const SHAPE_LEAF_MAPLE_GOLD = svgDataUri(
  `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe066"/><stop offset=".55" stop-color="#e69500"/><stop offset="1" stop-color="#bf5b00"/></linearGradient></defs>` +
    `<path d="M20 38 L17 32 L7 32 L13 26 L5 20 L14 18 L9 8 L18 14 L20 2 L22 14 L31 8 L26 18 L35 20 L27 26 L33 32 L23 32 Z" fill="url(#g)"/>`,
  40,
  42,
);

const SHAPE_LEAF_GINKGO = svgDataUri(
  `<defs><radialGradient id="g" cx="50%" cy="100%" r="90%"><stop offset="0" stop-color="#ff9900"/><stop offset=".6" stop-color="#ffcc00"/><stop offset="1" stop-color="#ffe680"/></radialGradient></defs>` +
    `<path d="M20 36 C18 28 8 26 2 16 C-2 8 8 2 16 4 C18 4 19 6 20 8 C21 6 22 4 24 4 C32 2 42 8 38 16 C32 26 22 28 20 36 Z" fill="url(#g)"/>`,
  40,
  38,
);

const SHAPE_BUBBLE_A = svgDataUri(
  `<defs><radialGradient id="g" cx="35%" cy="32%" r="65%"><stop offset="0" stop-color="#ffffff" stop-opacity=".75"/><stop offset=".45" stop-color="#b8e8ff" stop-opacity=".35"/><stop offset=".85" stop-color="#5cb8ff" stop-opacity=".2"/><stop offset="1" stop-color="#99d6ff" stop-opacity=".65"/></radialGradient></defs>` +
    `<circle cx="20" cy="20" r="18" fill="url(#g)"/>` +
    `<ellipse cx="14" cy="13" rx="4.5" ry="2.6" transform="rotate(-35 14 13)" fill="#ffffff" opacity=".85"/>`,
  40,
  40,
);

const SHAPE_BUBBLE_B = svgDataUri(
  `<defs><radialGradient id="g" cx="35%" cy="32%" r="65%"><stop offset="0" stop-color="#ffffff" stop-opacity=".6"/><stop offset=".5" stop-color="#c2f0eb" stop-opacity=".25"/><stop offset="1" stop-color="#6ee0d4" stop-opacity=".55"/></radialGradient></defs>` +
    `<circle cx="20" cy="20" r="18" fill="url(#g)"/>` +
    `<circle cx="13" cy="12" r="2.8" fill="#ffffff" opacity=".9"/>`,
  40,
  40,
);

const SHAPE_RUNE_A = svgDataUri(
  `<g stroke="#70d6ff" stroke-width="2.5" stroke-linecap="round" fill="none"><circle cx="20" cy="20" r="15" stroke-dasharray="4 3"/><path d="M20 5 L20 35 M8 12 L32 28 M8 28 L32 12"/></g>`,
  40,
  40,
);

const SHAPE_RUNE_B = svgDataUri(
  `<g stroke="#d68cff" stroke-width="2.5" stroke-linecap="round" fill="none"><polygon points="20,5 34,30 6,30"/><circle cx="20" cy="21" r="5"/><line x1="20" y1="12" x2="20" y2="29"/></g>`,
  40,
  40,
);

const SHAPE_RUNE_C = svgDataUri(
  `<g stroke="#ffd166" stroke-width="2.5" stroke-linecap="round" fill="none"><rect x="9" y="9" width="22" height="22" rx="3" transform="rotate(45 20 20)"/><circle cx="20" cy="20" r="4" fill="#ffd166"/></g>`,
  40,
  40,
);

const SHAPE_RUNE_D = svgDataUri(
  `<g stroke="#ff70a6" stroke-width="2.5" stroke-linecap="round" fill="none"><path d="M10 20 Q20 5 30 20 Q20 35 10 20 Z"/><circle cx="20" cy="20" r="3" fill="#ff70a6"/></g>`,
  40,
  40,
);

const SHAPE_MOTE = svgDataUri(
  `<defs><radialGradient id="g"><stop offset="0" stop-color="#ffffff"/><stop offset=".4" stop-color="#ffe8a3" stop-opacity=".9"/><stop offset="1" stop-color="#ffb833" stop-opacity="0"/></radialGradient></defs>` +
    `<circle cx="16" cy="16" r="15" fill="url(#g)"/>`,
  32,
  32,
);

const SHAPE_SHOOTING_STAR = svgDataUri(
  `<defs><linearGradient id="g" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".2" stop-color="#a8ecff" stop-opacity=".8"/><stop offset="1" stop-color="#00aaff" stop-opacity="0"/></linearGradient></defs>` +
    `<line x1="56" y1="4" x2="4" y2="40" stroke="url(#g)" stroke-width="3.2" stroke-linecap="round"/>` +
    `<circle cx="56" cy="4" r="3.6" fill="#ffffff"/>`,
  60,
  44,
);

const TEX_GRAIN = svgDataUri(
  `<filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="2" seed="5" stitchTiles="stitch"/>` +
    `<feColorMatrix values="1.6 0 0 0 -.3 1.6 0 0 0 -.3 1.6 0 0 0 -.3 0 0 0 0 1"/></filter><rect width="160" height="160" filter="url(#n)"/>`,
  160,
  160,
);

export const VN_EFFECTS_CSS = `
/* ==========================================================================
   CAMERA & SCREEN EFFECTS (ONE-SHOT)
   Root (UI) moves are kept small so the dialogue stays readable; the scene
   carries the big motion and over-scales slightly so edges never show.
   ========================================================================== */

/* Shake: refines the base 300ms jolt into a damped hit. */
@keyframes vn-shake-root {
  0%, 100% { transform: translate3d(0, 0, 0); }
  12% { transform: translate3d(-3px, 2px, 0); }
  28% { transform: translate3d(3px, -2px, 0); }
  46% { transform: translate3d(-2px, -1px, 0); }
  66% { transform: translate3d(1px, 1px, 0); }
  84% { transform: translate3d(-0.5px, 0, 0); }
}

@keyframes vn-shake-scene {
  0%, 100% { transform: translate3d(0, 0, 0) scale(1.02); }
  12% { transform: translate3d(-5px, 3px, 0) rotate(-0.25deg) scale(1.02); }
  28% { transform: translate3d(5px, -3px, 0) rotate(0.2deg) scale(1.02); }
  46% { transform: translate3d(-3px, -2px, 0) scale(1.02); }
  66% { transform: translate3d(2px, 1px, 0) scale(1.02); }
  84% { transform: translate3d(-1px, 0, 0) scale(1.02); }
}

[data-vn-root].vn-shake,
[data-vn-root][data-vn-shake="true"] {
  animation: vn-shake-root 300ms cubic-bezier(0.33, 0, 0.3, 1) both;
}

[data-vn-scene].vn-shake,
[data-vn-scene][data-vn-shake="true"] {
  animation: vn-shake-scene 300ms cubic-bezier(0.33, 0, 0.3, 1) both;
}

/* Shake Hard: violent impact / explosion with a decaying, slightly rotating recoil */
@keyframes vn-shake-hard {
  0%, 100% { transform: translate3d(0, 0, 0); }
  8% { transform: translate3d(-6px, 4px, 0); }
  18% { transform: translate3d(6px, -4px, 0); }
  30% { transform: translate3d(-5px, -3px, 0); }
  44% { transform: translate3d(4px, 3px, 0); }
  58% { transform: translate3d(-3px, 1px, 0); }
  72% { transform: translate3d(2px, -1px, 0); }
  86% { transform: translate3d(-1px, 0, 0); }
}

@keyframes vn-shake-hard-scene {
  0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1.04); }
  8% { transform: translate3d(-14px, 9px, 0) rotate(-0.7deg) scale(1.05); }
  18% { transform: translate3d(15px, -10px, 0) rotate(0.6deg) scale(1.05); }
  30% { transform: translate3d(-12px, -7px, 0) rotate(-0.45deg) scale(1.045); }
  44% { transform: translate3d(9px, 7px, 0) rotate(0.3deg) scale(1.04); }
  58% { transform: translate3d(-6px, 3px, 0) rotate(-0.2deg) scale(1.04); }
  72% { transform: translate3d(4px, -2px, 0) rotate(0.1deg) scale(1.04); }
  86% { transform: translate3d(-2px, 1px, 0) scale(1.04); }
}

.vn-shake-hard,
[data-vn-shake="hard"],
[data-vn-root].vn-shake-hard,
[data-vn-root][data-vn-shake="hard"] {
  animation: vn-shake-hard 500ms cubic-bezier(0.25, 0.1, 0.25, 1) both;
}

[data-vn-scene].vn-shake-hard,
[data-vn-scene][data-vn-shake="hard"] {
  animation: vn-shake-hard-scene 500ms cubic-bezier(0.25, 0.1, 0.25, 1) both;
}

/* Rumble: continuous low-amplitude tremor that swells in and settles out */
@keyframes vn-rumble {
  0%, 100% { transform: translate3d(0, 0, 0); }
  10% { transform: translate3d(-1px, 1px, 0); }
  20% { transform: translate3d(1.5px, -1px, 0); }
  30% { transform: translate3d(-1.5px, -1px, 0); }
  40% { transform: translate3d(1.5px, 1px, 0); }
  50% { transform: translate3d(-2px, 0.5px, 0); }
  60% { transform: translate3d(1.5px, -1px, 0); }
  70% { transform: translate3d(-1px, 1px, 0); }
  80% { transform: translate3d(1px, -0.5px, 0); }
  90% { transform: translate3d(-0.5px, 0.5px, 0); }
}

@keyframes vn-rumble-scene {
  0%, 100% { transform: translate3d(0, 0, 0) scale(1.015); }
  6% { transform: translate3d(-1.5px, 1px, 0) scale(1.015); }
  12% { transform: translate3d(2px, -1.5px, 0) scale(1.015); }
  18% { transform: translate3d(-3px, -1px, 0) scale(1.015); }
  24% { transform: translate3d(3px, 2px, 0) scale(1.015); }
  30% { transform: translate3d(-3.5px, 1px, 0) scale(1.015); }
  36% { transform: translate3d(3px, -2px, 0) scale(1.015); }
  42% { transform: translate3d(-3.5px, -1.5px, 0) scale(1.015); }
  48% { transform: translate3d(3.5px, 1.5px, 0) scale(1.015); }
  54% { transform: translate3d(-3px, 2px, 0) scale(1.015); }
  60% { transform: translate3d(3px, -1.5px, 0) scale(1.015); }
  66% { transform: translate3d(-2.5px, 1px, 0) scale(1.015); }
  72% { transform: translate3d(2.5px, -1px, 0) scale(1.015); }
  78% { transform: translate3d(-2px, -1px, 0) scale(1.015); }
  84% { transform: translate3d(1.5px, 1px, 0) scale(1.015); }
  90% { transform: translate3d(-1px, 0.5px, 0) scale(1.015); }
  95% { transform: translate3d(0.5px, -0.5px, 0) scale(1.015); }
}

.vn-rumble,
[data-vn-shake="rumble"],
[data-vn-root].vn-rumble,
[data-vn-root][data-vn-shake="rumble"] {
  animation: vn-rumble 800ms linear both;
}

[data-vn-scene].vn-rumble,
[data-vn-scene][data-vn-shake="rumble"] {
  animation: vn-rumble-scene 800ms linear both;
}

/* Zoom Out: the camera pulls back from a close framing to the full shot.
   (Ends at scale 1 so a cover-fit image never reveals its edges.) */
@keyframes vn-zoom-pull {
  0% { transform: scale(1.14); }
  100% { transform: scale(1); }
}

[data-vn-scene-image].vn-zoom-out,
[data-vn-scene-image][data-vn-zoom="out"],
[data-vn-scene].vn-zoom-out [data-vn-scene-image],
[data-vn-scene][data-vn-zoom="out"] [data-vn-scene-image],
[data-vn-root].vn-zoom-out [data-vn-scene-image],
[data-vn-root][data-vn-zoom="out"] [data-vn-scene-image] {
  transform: scale(1);
  animation: vn-zoom-pull 1.6s cubic-bezier(0.22, 0.68, 0.18, 1) both;
}

/* Zoom Punch: sharp punch-in, small rebound, settle */
@keyframes vn-zoom-punch {
  0% { transform: scale(1); animation-timing-function: cubic-bezier(0.2, 0.9, 0.3, 1); }
  16% { transform: scale(1.17); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
  42% { transform: scale(0.985); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
  66% { transform: scale(1.012); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
  100% { transform: scale(1); }
}

[data-vn-scene-image].vn-zoom-punch,
[data-vn-scene-image][data-vn-zoom="punch"],
[data-vn-scene].vn-zoom-punch [data-vn-scene-image],
[data-vn-scene][data-vn-zoom="punch"] [data-vn-scene-image] {
  animation: vn-zoom-punch 450ms linear both;
}

/* Tilt: Dutch-angle cant. The scale covers the rotated corners at 16:9 and portrait. */
@keyframes vn-tilt {
  0% { transform: rotate(0deg) scale(1); animation-timing-function: cubic-bezier(0.3, 0, 0.2, 1); }
  32% { transform: rotate(2.2deg) scale(1.095); animation-timing-function: linear; }
  68% { transform: rotate(2.4deg) scale(1.1); animation-timing-function: cubic-bezier(0.5, 0, 0.3, 1); }
  100% { transform: rotate(0deg) scale(1); }
}

[data-vn-scene-image].vn-tilt,
[data-vn-scene-image][data-vn-tilt="true"],
[data-vn-scene].vn-tilt [data-vn-scene-image],
[data-vn-scene][data-vn-tilt="true"] [data-vn-scene-image] {
  animation: vn-tilt 700ms linear both;
}

/* Heartbeat: lub-dub pulse of the scene plus a red edge vignette */
@keyframes vn-heartbeat {
  0% { transform: scale(1); }
  12% { transform: scale(1.04); }
  24% { transform: scale(1.005); }
  36% { transform: scale(1.06); }
  62% { transform: scale(1); }
  100% { transform: scale(1); }
}

@keyframes vn-heartbeat-flash {
  0% { opacity: 0; }
  12% { opacity: 0.8; }
  24% { opacity: 0.25; }
  36% { opacity: 1; }
  70% { opacity: 0.08; }
  100% { opacity: 0; }
}

.vn-heartbeat,
[data-vn-heartbeat],
[data-vn-root].vn-heartbeat,
[data-vn-root][data-vn-heartbeat],
[data-vn-scene].vn-heartbeat,
[data-vn-scene][data-vn-heartbeat] {
  animation: vn-heartbeat 850ms cubic-bezier(0.3, 0.2, 0.3, 1) both;
}

[data-vn-flash].vn-heartbeat-flash {
  background: radial-gradient(ellipse 80% 75% at 50% 44%, rgba(160, 0, 30, 0) 38%, rgba(185, 12, 42, 0.42) 78%, rgba(110, 0, 18, 0.78) 100%);
  animation: vn-heartbeat-flash 850ms ease-out both;
}

/* Blur Pulse: camera defocus shock with a brief exposure lift */
@keyframes vn-blur-pulse {
  0% { filter: blur(0px) brightness(1); }
  28% { filter: blur(7px) brightness(1.12) saturate(0.9); }
  100% { filter: blur(0px) brightness(1); }
}

[data-vn-scene-image].vn-blur-pulse,
[data-vn-scene-image][data-vn-blur],
[data-vn-scene].vn-blur-pulse [data-vn-scene-image],
[data-vn-scene][data-vn-blur] [data-vn-scene-image] {
  animation: vn-blur-pulse 650ms cubic-bezier(0.3, 0, 0.2, 1) both;
}

/* Flash red: hot edges, lighter centre, so it reads as a hit rather than a flat wash */
@keyframes vn-flash-red-hit {
  0% { opacity: 0.86; }
  100% { opacity: 0; }
}

[data-vn-flash].vn-flash-red,
[data-vn-flash][data-vn-flash="red"] {
  background: radial-gradient(ellipse 85% 80% at 50% 45%, rgba(255, 92, 72, 0.5) 0%, rgba(214, 26, 36, 0.86) 68%, rgba(120, 4, 14, 0.96) 100%);
  animation: vn-flash-red-hit 500ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards;
}

/* Fades & Flashes: Fade from Black, Fade to White, Lightning */
@keyframes vn-fade-from-black {
  0% { opacity: 1; }
  100% { opacity: 0; }
}

@keyframes vn-fade-to-white {
  0% { opacity: 0; }
  35% { opacity: 1; }
  70% { opacity: 1; }
  100% { opacity: 0; }
}

/* Lightning: double strike. The flash peaks are short so the bolt drawn in
   [data-vn-fx] stays readable between them. */
@keyframes vn-lightning {
  0% { opacity: 0; }
  3% { opacity: 0.82; }
  9% { opacity: 0.06; }
  17% { opacity: 0; }
  21% { opacity: 0.66; }
  28% { opacity: 0.1; }
  44% { opacity: 0.04; }
  100% { opacity: 0; }
}

[data-vn-flash].vn-fade-from-black,
[data-vn-flash][data-vn-flash="fade_from_black"] {
  background: #000000;
  animation: vn-fade-from-black 800ms cubic-bezier(0.45, 0, 0.2, 1) forwards;
}

[data-vn-flash].vn-fade-to-white,
[data-vn-flash][data-vn-flash="fade_to_white"] {
  background: radial-gradient(ellipse 90% 85% at 50% 42%, #ffffff 0%, #fffdf8 55%, #f1f0f6 100%);
  animation: vn-fade-to-white 800ms cubic-bezier(0.45, 0, 0.55, 1) forwards;
}

[data-vn-flash].vn-lightning,
[data-vn-flash][data-vn-flash="lightning"] {
  background: radial-gradient(ellipse 120% 95% at 66% 6%, #f7f9ff 0%, #dfe7fb 48%, #aebcde 100%);
  animation: vn-lightning 550ms linear forwards;
}

/* ==========================================================================
   ONE-SHOT BURSTS ([data-vn-fx], above the scene, below the dialogue box)
   ========================================================================== */

[data-vn-fx] {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  overflow: hidden;
  container-type: size;
}

[data-vn-fx] svg,
[data-vn-flash] svg {
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

[data-vn-fx][data-vn-effect],
[data-vn-flash][data-vn-effect] {
  opacity: 1;
}

.vn-burst,
.vn-bolt {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

[data-vn-fx] .vn-pt,
[data-vn-fx] .vn-burst > b,
[data-vn-fx] .vn-bolt > b {
  position: absolute;
  display: block;
  pointer-events: none;
}

.vn-burst .vn-pt {
  left: var(--ox);
  top: var(--oy);
  width: var(--sz);
  height: var(--sz);
  margin: calc(var(--sz) / -2) 0 0 calc(var(--sz) / -2);
  background: center / contain no-repeat;
  opacity: 0;
}

.vn-burst-bloom {
  left: var(--ox);
  top: var(--oy);
  width: 56cqmin;
  height: 56cqmin;
  margin: -28cqmin 0 0 -28cqmin;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 250, 228, 0.7) 0%, rgba(255, 222, 160, 0.26) 34%, rgba(255, 210, 150, 0) 68%);
  mix-blend-mode: screen;
  opacity: 0;
  animation: vn-burst-bloom 700ms cubic-bezier(0.2, 0.7, 0.3, 1) both;
}

.vn-burst-ring {
  left: var(--ox);
  top: var(--oy);
  width: 40cqmin;
  height: 40cqmin;
  margin: -20cqmin 0 0 -20cqmin;
  border-radius: 50%;
  border: 2px solid rgba(255, 246, 214, 0.75);
  box-shadow: 0 0 18px rgba(255, 230, 170, 0.45), inset 0 0 14px rgba(255, 230, 170, 0.35);
  opacity: 0;
  animation: vn-burst-ring 620ms cubic-bezier(0.1, 0.8, 0.3, 1) both;
}

@keyframes vn-burst-bloom {
  0% { opacity: 0; transform: scale(0.3); }
  20% { opacity: 1; transform: scale(0.95); }
  100% { opacity: 0; transform: scale(1.25); }
}

@keyframes vn-burst-ring {
  0% { opacity: 0.9; transform: scale(0.1); }
  100% { opacity: 0; transform: scale(1.35); }
}

@keyframes vn-burst-fly {
  from { translate: 0 0; }
  to { translate: var(--tx) var(--ty); }
}

/* Sparkle Burst: four-point glints fly out from the focus point and twinkle */
.vn-burst--sparkle { --ox: 50%; --oy: 42%; }

.vn-burst .vn-sparkle--a { background-image: ${SHAPE_SPARKLE_A}; }
.vn-burst .vn-sparkle--b { background-image: ${SHAPE_SPARKLE_B}; }
.vn-burst .vn-sparkle--c { background-image: ${SHAPE_SPARKLE_C}; }
.vn-burst .vn-sparkle--d { background-image: ${SHAPE_SPARKLE_D}; }

.vn-burst .vn-sparkle {
  animation:
    vn-burst-fly 700ms cubic-bezier(0.12, 0.8, 0.25, 1) var(--dl) both,
    vn-sparkle-twinkle 720ms ease-out var(--dl) both;
}

@keyframes vn-sparkle-twinkle {
  0% { opacity: 0; transform: scale(0.2) rotate(0deg); }
  14% { opacity: 1; transform: scale(1.2) rotate(calc(var(--rot) * 0.3)); }
  34% { opacity: 1; transform: scale(0.8) rotate(calc(var(--rot) * 0.55)); }
  52% { opacity: 1; transform: scale(1.06) rotate(calc(var(--rot) * 0.72)); }
  72% { opacity: 0.9; transform: scale(0.72) rotate(calc(var(--rot) * 0.86)); }
  100% { opacity: 0; transform: scale(0.2) rotate(var(--rot)); }
}

.vn-burst .vn-sparkle-dust {
  border-radius: 50%;
  background: radial-gradient(circle, #ffffff 0 28%, rgba(255, 238, 190, 0.7) 48%, rgba(255, 238, 190, 0) 72%);
  animation:
    vn-burst-fly 740ms cubic-bezier(0.1, 0.75, 0.3, 1) var(--dl) both,
    vn-dust-fade 680ms ease-out var(--dl) both;
}

@keyframes vn-dust-fade {
  0% { opacity: 0; }
  20% { opacity: 1; }
  70% { opacity: 0.8; }
  100% { opacity: 0; }
}

/* Hearts Burst: hearts pop with a lub-dub beat and float upward with a sway */
.vn-burst--hearts { --ox: 50%; --oy: 62%; }

.vn-burst--hearts .vn-burst-bloom {
  background: radial-gradient(circle, rgba(255, 196, 214, 0.62) 0%, rgba(255, 120, 160, 0.22) 36%, rgba(255, 120, 160, 0) 68%);
}

.vn-burst .vn-heart--a { background-image: ${SHAPE_HEART_A}; }
.vn-burst .vn-heart--b { background-image: ${SHAPE_HEART_B}; }
.vn-burst .vn-heart--c { background-image: ${SHAPE_HEART_C}; }
.vn-burst .vn-heart--soft { background-image: ${SHAPE_HEART_SOFT}; }

.vn-burst .vn-heart {
  height: calc(var(--sz) * 0.94);
  animation:
    vn-heart-rise 820ms cubic-bezier(0.2, 0.65, 0.35, 1) var(--dl) both,
    vn-heart-beat 820ms linear var(--dl) both;
}

@keyframes vn-heart-rise {
  from { translate: 0 4cqh; }
  to { translate: var(--tx) var(--ty); }
}

@keyframes vn-heart-beat {
  0% { opacity: 0; transform: translateX(0) rotate(var(--r0)) scale(0.2); }
  14% { opacity: 1; transform: translateX(calc(var(--sw) * -0.4)) rotate(var(--r0)) scale(1.22); }
  26% { opacity: 1; transform: translateX(calc(var(--sw) * -0.6)) rotate(var(--r0)) scale(0.92); }
  38% { opacity: 1; transform: translateX(calc(var(--sw) * -0.4)) rotate(var(--r0)) scale(1.08); }
  72% { opacity: 0.95; transform: translateX(var(--sw)) rotate(calc(var(--r0) * -0.5)) scale(1); }
  100% { opacity: 0; transform: translateX(calc(var(--sw) * 0.5)) rotate(calc(var(--r0) * -0.8)) scale(0.78); }
}

/* Confetti: pieces kick up, then fall under gravity while flipping in 3D */
.vn-burst .vn-confetti-piece {
  width: 11px;
  height: 18px;
  margin: -9px 0 0 -5px;
  border-radius: 1.5px;
  background: linear-gradient(118deg, var(--c1) 0%, var(--c1) 42%, var(--c3) 52%, var(--c2) 100%);
  animation:
    vn-confetti-path 1100ms linear var(--dl) both,
    vn-confetti-flip 1100ms linear var(--dl) both,
    vn-confetti-life 1100ms linear var(--dl) both;
}

.vn-burst .vn-confetti--ribbon { width: 6px; height: 28px; margin: -14px 0 0 -3px; border-radius: 3px; }
.vn-burst .vn-confetti--dot { width: 11px; height: 11px; margin: -5px 0 0 -5px; border-radius: 50%; }
.vn-burst .vn-confetti--square { width: 13px; height: 13px; margin: -6px 0 0 -6px; }

.vn-confetti--c0 { --c1: #ff5d73; --c2: #c9304b; --c3: #ffb3bf; }
.vn-confetti--c1 { --c1: #ffc94a; --c2: #d69a12; --c3: #fff0b8; }
.vn-confetti--c2 { --c1: #4fd1a5; --c2: #23966f; --c3: #b8f5df; }
.vn-confetti--c3 { --c1: #5aa7ff; --c2: #2c6fcf; --c3: #c4e0ff; }
.vn-confetti--c4 { --c1: #b07cff; --c2: #7a46d4; --c3: #e3d1ff; }
.vn-confetti--c5 { --c1: #fff4e0; --c2: #d9c49f; --c3: #ffffff; }

@keyframes vn-confetti-path {
  0% { translate: 0 0; animation-timing-function: cubic-bezier(0.2, 0.6, 0.35, 1); }
  14% { translate: var(--kx) var(--ky); animation-timing-function: cubic-bezier(0.38, 0, 0.78, 0.78); }
  100% { translate: calc(var(--kx) + var(--tx)) var(--ty); }
}

@keyframes vn-confetti-flip {
  from { rotate: var(--ax) 0deg; }
  to { rotate: var(--ax) var(--spin); }
}

@keyframes vn-confetti-life {
  0% { opacity: 0; scale: 0.4; }
  6% { opacity: 1; scale: 1; }
  78% { opacity: 1; }
  100% { opacity: 0; scale: 1; }
}

/* Speed Lines: manga focus lines with a clear centre and alternating flicker */
[data-vn-fx] .vn-speed-lines {
  position: absolute;
  inset: 0;
  animation: vn-speed-lines-pop 650ms cubic-bezier(0.12, 0.9, 0.22, 1) both;
}

.vn-speed-lines-a { animation: vn-speed-lines-flicker 120ms steps(1, end) infinite; }
.vn-speed-lines-b { animation: vn-speed-lines-flicker 120ms steps(1, end) -60ms infinite; }

@keyframes vn-speed-lines-pop {
  0% { opacity: 0; transform: scale(1.14); }
  12% { opacity: 1; transform: scale(1.03); }
  72% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(0.99); }
}

@keyframes vn-speed-lines-flicker {
  0% { opacity: 1; }
  50% { opacity: 0.45; }
}

/* Lightning bolt (paired with the double flash on [data-vn-flash]) */
.vn-bolt svg {
  position: absolute;
  inset: 0;
  overflow: visible;
  filter: drop-shadow(0 0 3px rgba(226, 236, 255, 0.95)) drop-shadow(0 0 14px rgba(120, 160, 255, 0.85));
  opacity: 0;
  animation: vn-bolt-strike 540ms linear both;
}

.vn-bolt path {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.vn-bolt-glow path { stroke: #9dbcff; stroke-opacity: 0.45; stroke-width: 9px; }
.vn-bolt-glow .vn-bolt-fork { stroke-width: 5px; }
.vn-bolt-core path { stroke: #ffffff; stroke-width: 2.6px; }
.vn-bolt-core .vn-bolt-fork { stroke-width: 1.4px; stroke: #eef3ff; }

.vn-bolt .vn-bolt-sky {
  inset: 0;
  background: radial-gradient(ellipse 60% 60% at 66% 0%, rgba(205, 222, 255, 0.6) 0%, rgba(150, 180, 255, 0.18) 45%, rgba(150, 180, 255, 0) 72%);
  mix-blend-mode: screen;
  opacity: 0;
  animation: vn-bolt-strike 540ms linear both;
}

@keyframes vn-bolt-strike {
  0% { opacity: 0; }
  3% { opacity: 1; }
  10% { opacity: 0.2; }
  17% { opacity: 0.35; }
  21% { opacity: 1; }
  40% { opacity: 0.85; }
  70% { opacity: 0.3; }
  100% { opacity: 0; }
}

/* ==========================================================================
   AMBIENT OVERLAY & MOOD GRADES (PERSISTENT, SCENE-LEVEL)
   ========================================================================== */

[data-vn-ambient] {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  overflow: hidden;
  container-type: size;
  contain: layout paint;
}

[data-vn-ambient] svg {
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

[data-vn-ambient] .vn-fx-layer,
[data-vn-ambient] .vn-rain-wash,
[data-vn-ambient] .vn-rain-lens,
[data-vn-ambient] .vn-rain-splashes,
[data-vn-ambient] .vn-snow-chill,
[data-vn-ambient] .vn-sakura-light,
[data-vn-ambient] .vn-firefly-haze,
[data-vn-ambient] .vn-fog-wash {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

[data-vn-ambient] .vn-pt {
  position: absolute;
  display: block;
  pointer-events: none;
}

/* Shared film grain for the photographic grades */
[data-vn-ambient].vn-ambient-vignette_dark::after,
[data-vn-ambient].vn-ambient-sepia_flashback::after,
[data-vn-ambient].vn-ambient-desaturate::after,
[data-vn-ambient].vn-ambient-danger_pulse::after {
  content: "";
  position: absolute;
  inset: -64px;
  background: ${TEX_GRAIN} 0 0 / 160px 160px repeat;
  mix-blend-mode: overlay;
  opacity: 0.16;
  pointer-events: none;
}

/* Film grain suppression when turned off */
[data-vn-root][data-vn-film-grain="false"] [data-vn-ambient]::after,
[data-vn-ambient][data-vn-film-grain="false"]::after,
[data-vn-scene][data-vn-film-grain="false"] [data-vn-ambient]::after,
.vn-no-film-grain::after {
  display: none !important;
  background: none !important;
  animation: none !important;
  opacity: 0 !important;
}

@keyframes vn-grain {
  0% { transform: translate3d(0, 0, 0); }
  17% { transform: translate3d(-23px, 14px, 0); }
  33% { transform: translate3d(31px, -9px, 0); }
  50% { transform: translate3d(-12px, -27px, 0); }
  67% { transform: translate3d(19px, 22px, 0); }
  83% { transform: translate3d(-34px, 5px, 0); }
}

/* Mood Grade: Vignette Dark (deep elliptical falloff + fine grain) */
[data-vn-ambient].vn-ambient-vignette_dark {
  background:
    radial-gradient(ellipse 78% 72% at 50% 44%, rgba(0, 0, 0, 0) 36%, rgba(4, 4, 12, 0.38) 68%, rgba(0, 0, 0, 0.8) 100%);
  opacity: 1;
}

[data-vn-scene].vn-ambient-vignette_dark [data-vn-scene-image],
[data-vn-scene][data-vn-scene-ambient="vignette_dark"] [data-vn-scene-image] {
  filter: contrast(1.06) brightness(0.94);
}

/* Mood Grade: Sepia Flashback (aged print: warm tone, burnt edges, projector flicker, grain) */
[data-vn-scene].vn-ambient-sepia_flashback [data-vn-scene-image],
[data-vn-scene][data-vn-scene-ambient="sepia_flashback"] [data-vn-scene-image] {
  filter: sepia(0.72) contrast(1.1) brightness(1.02) saturate(0.88);
}

[data-vn-ambient].vn-ambient-sepia_flashback {
  background:
    radial-gradient(ellipse 80% 75% at 50% 45%, rgba(255, 226, 170, 0.14) 0%, rgba(150, 92, 34, 0.1) 58%, rgba(58, 30, 8, 0.62) 100%);
  opacity: 1;
}

[data-vn-ambient].vn-ambient-sepia_flashback::before {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(104deg, rgba(255, 196, 120, 0) 0%, rgba(255, 196, 120, 0.16) 16%, rgba(255, 196, 120, 0) 38%);
  mix-blend-mode: screen;
  pointer-events: none;
  animation: vn-projector-flicker 3.3s steps(1, end) infinite;
}

[data-vn-ambient].vn-ambient-sepia_flashback::after {
  opacity: 0.24;
  animation: vn-grain 0.6s steps(1, end) infinite;
}

@keyframes vn-projector-flicker {
  0% { opacity: 1; }
  9% { opacity: 0.72; }
  13% { opacity: 1; }
  41% { opacity: 0.85; }
  44% { opacity: 1; }
  77% { opacity: 0.66; }
  80% { opacity: 0.95; }
}

/* Mood Grade: Desaturate (bleak, cold, melancholic) */
[data-vn-scene].vn-ambient-desaturate [data-vn-scene-image],
[data-vn-scene][data-vn-scene-ambient="desaturate"] [data-vn-scene-image] {
  filter: saturate(0.88) contrast(1.02) brightness(0.98);
}

[data-vn-ambient].vn-ambient-desaturate {
  background:
    radial-gradient(ellipse 82% 78% at 50% 44%, rgba(10, 14, 22, 0) 48%, rgba(10, 14, 24, 0.5) 100%),
    linear-gradient(180deg, rgba(120, 140, 172, 0.14), rgba(70, 86, 112, 0.18));
  opacity: 1;
}

[data-vn-ambient].vn-ambient-desaturate::after {
  opacity: 0.12;
}

/* Mood Grade: Dream Haze (bloom, pastel light, drifting glow, soft edges) */
[data-vn-scene].vn-ambient-dream_haze [data-vn-scene-image],
[data-vn-scene][data-vn-scene-ambient="dream_haze"] [data-vn-scene-image] {
  filter: brightness(1.08) contrast(0.9) saturate(1.14) blur(0.6px);
}

[data-vn-ambient].vn-ambient-dream_haze {
  background:
    radial-gradient(ellipse 85% 80% at 50% 42%, rgba(255, 240, 248, 0) 44%, rgba(246, 230, 255, 0.5) 100%),
    radial-gradient(circle at 50% 38%, rgba(255, 236, 246, 0.18) 0%, rgba(230, 212, 255, 0.1) 60%, rgba(186, 166, 226, 0.2) 100%);
  opacity: 1;
}

[data-vn-ambient].vn-ambient-dream_haze::before {
  content: "";
  position: absolute;
  inset: -12%;
  background:
    radial-gradient(circle at 22% 30%, rgba(255, 226, 242, 0.34), rgba(255, 226, 242, 0) 24%),
    radial-gradient(circle at 76% 58%, rgba(214, 206, 255, 0.3), rgba(214, 206, 255, 0) 26%),
    radial-gradient(circle at 58% 16%, rgba(255, 248, 226, 0.3), rgba(255, 248, 226, 0) 18%),
    radial-gradient(circle at 34% 78%, rgba(255, 214, 236, 0.22), rgba(255, 214, 236, 0) 20%);
  pointer-events: none;
  animation: vn-dream-drift 16s ease-in-out infinite alternate;
}

@keyframes vn-dream-drift {
  0% { transform: translate3d(-2%, 1%, 0) scale(1); opacity: 0.8; }
  50% { opacity: 1; }
  100% { transform: translate3d(2.5%, -1.5%, 0) scale(1.06); opacity: 0.85; }
}

/* Mood Grade: Danger Pulse (lub-dub red edge pulse, unobtrusive to dialogue) */
@keyframes vn-danger-pulse {
  0% { opacity: 0.3; }
  10% { opacity: 0.85; }
  20% { opacity: 0.45; }
  30% { opacity: 1; }
  62% { opacity: 0.3; }
  100% { opacity: 0.3; }
}

[data-vn-scene].vn-ambient-danger_pulse [data-vn-scene-image],
[data-vn-scene][data-vn-scene-ambient="danger_pulse"] [data-vn-scene-image] {
  filter: contrast(1.08) saturate(1.08) brightness(0.95);
}

[data-vn-ambient].vn-ambient-danger_pulse {
  background: radial-gradient(ellipse 80% 76% at 50% 46%, rgba(20, 0, 0, 0) 46%, rgba(30, 0, 4, 0.42) 100%);
  opacity: 1;
}

[data-vn-ambient].vn-ambient-danger_pulse::before {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 78% 74% at 50% 46%, rgba(200, 20, 20, 0) 50%, rgba(210, 22, 30, 0.3) 78%, rgba(235, 24, 36, 0.66) 100%);
  pointer-events: none;
  animation: vn-danger-pulse 1.9s ease-in-out infinite;
}

/* ==========================================================================
   AMBIENT WEATHER & PARTICLES
   Falling particles share one keyframe: --y is the resting row (shown under
   reduced motion), --dx the wind drift, --fd / --dl the seeded timing.
   ========================================================================== */

@keyframes vn-pt-fall {
  from { translate: calc(var(--dx) * -0.5) calc(-6cqh - var(--y) - var(--sz) * 1.5); }
  to { translate: calc(var(--dx) * 0.5) calc(106cqh - var(--y)); }
}

@keyframes vn-pt-sway {
  from { transform: translateX(calc(var(--sw) * -1)); }
  to { transform: translateX(var(--sw)); }
}

@keyframes vn-pt-spin {
  from { rotate: 0deg; }
  to { rotate: 360deg; }
}

/* Rain: tiled multi-depth streak sheets, wet wash, ground splashes */
[data-vn-scene].vn-ambient-rain [data-vn-scene-image],
[data-vn-scene][data-vn-scene-ambient="rain"] [data-vn-scene-image] {
  filter: brightness(0.9) saturate(0.84) contrast(1.04);
}

[data-vn-scene].vn-ambient-heavy_rain [data-vn-scene-image],
[data-vn-scene][data-vn-scene-ambient="heavy_rain"] [data-vn-scene-image] {
  filter: blur(1.2px) brightness(0.8) saturate(0.76) contrast(1.05);
}

[data-vn-ambient] .vn-rain-wash {
  background: linear-gradient(180deg, rgba(12, 20, 36, 0.34) 0%, rgba(20, 32, 52, 0.14) 46%, rgba(70, 92, 124, 0.14) 100%);
}

.vn-ambient-heavy_rain .vn-rain-wash {
  background: linear-gradient(180deg, rgba(8, 14, 28, 0.5) 0%, rgba(18, 28, 48, 0.24) 46%, rgba(80, 100, 132, 0.2) 100%);
}

/* Skewed (not rotated) frame: streaks and their fall direction slant together,
   and the layer only needs extra width, not a 1.5x oversized square. */
[data-vn-ambient] .vn-rain-layer {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  right: calc(-100cqh * var(--slope));
  transform: skewX(calc(var(--tilt) * -1));
  transform-origin: 0 0;
  pointer-events: none;
  contain: layout paint;
}

[data-vn-ambient] .vn-rain-layer > i {
  position: absolute;
  display: block;
  left: 0;
  right: 0;
  top: calc(var(--th) * -1);
  bottom: 0;
  background-image: var(--tile);
  background-size: var(--tw) var(--th);
  will-change: transform;
  animation: vn-rain-scroll var(--dur) linear infinite;
}

@keyframes vn-rain-scroll {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(0, var(--th), 0); }
}

.vn-rain-fg, .vn-heavy-rain-fg { opacity: 0.9; }

[data-vn-ambient] .vn-splash {
  width: var(--sz);
  height: calc(var(--sz) * 0.3);
  margin-left: calc(var(--sz) / -2);
  border-radius: 50%;
  border: 1px solid rgba(214, 230, 252, 0.7);
  opacity: 0;
  animation: vn-rain-splash var(--dur) ease-out var(--dl) infinite;
}

[data-vn-ambient] .vn-splash::before,
[data-vn-ambient] .vn-splash::after {
  content: "";
  position: absolute;
  bottom: 55%;
  width: 2px;
  height: 2px;
  border-radius: 50%;
  background: rgba(228, 240, 255, 0.85);
}

[data-vn-ambient] .vn-splash::before { left: 30%; translate: 0 -4px; }
[data-vn-ambient] .vn-splash::after { right: 28%; translate: 0 -6px; }

@keyframes vn-rain-splash {
  0% { transform: scale(0.15); opacity: 0; }
  10% { opacity: 0.9; }
  100% { transform: scale(1.2); opacity: 0; }
}

/* Heavy rain: low storm mist and water beads on the lens */
[data-vn-ambient] .vn-rain-mist {
  position: absolute;
  left: 0;
  bottom: 0;
  width: calc(100% + 896px);
  height: 46%;
  background: ${TEX_FOG_BANK} 0 0 / 896px 100% repeat-x;
  opacity: 0.42;
  pointer-events: none;
  animation: vn-mist-drift 34s linear infinite;
}

@keyframes vn-mist-drift {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(-896px, 0, 0); }
}

[data-vn-ambient] .vn-drop {
  width: var(--sz);
  height: calc(var(--sz) * var(--sq));
  border-radius: 47% 53% 50% 50% / 42% 42% 58% 58%;
  background:
    radial-gradient(ellipse 26% 20% at 36% 28%, rgba(255, 255, 255, 0.9), rgba(255, 255, 255, 0) 100%),
    radial-gradient(ellipse 58% 34% at 52% 84%, rgba(222, 236, 255, 0.42), rgba(222, 236, 255, 0) 100%),
    radial-gradient(circle at 50% 46%, rgba(150, 175, 210, 0.05) 42%, rgba(6, 12, 24, 0.42) 100%);
  box-shadow: 0 1px 1.5px rgba(0, 0, 0, 0.3);
  opacity: 0.72;
}

[data-vn-ambient] .vn-drop--run {
  animation: vn-drop-run var(--dur) linear var(--dl) infinite;
}

[data-vn-ambient] .vn-drop--run::after {
  content: "";
  position: absolute;
  left: 32%;
  width: 36%;
  bottom: 70%;
  height: calc(var(--sz) * 3);
  border-radius: 50% 50% 40% 40%;
  background: linear-gradient(to bottom, rgba(220, 234, 255, 0), rgba(220, 234, 255, 0.24));
}

@keyframes vn-drop-run {
  0%, 52% { translate: 0 0; opacity: 0.72; animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.5); }
  90% { translate: 0.4cqw 34cqh; opacity: 0.6; }
  100% { translate: 0.5cqw 42cqh; opacity: 0; }
}

/* Snow: soft far/mid flakes, near bokeh and turning six-point crystals */
[data-vn-scene].vn-ambient-snow [data-vn-scene-image],
[data-vn-scene][data-vn-scene-ambient="snow"] [data-vn-scene-image] {
  filter: saturate(0.82) brightness(1.03) contrast(0.96);
}

[data-vn-ambient] .vn-snow-chill {
  background: linear-gradient(180deg, rgba(186, 212, 244, 0.12) 0%, rgba(206, 224, 248, 0.04) 55%, rgba(234, 242, 255, 0.16) 100%);
}

[data-vn-ambient] .vn-flake {
  top: var(--y);
  width: var(--sz);
  height: var(--sz);
  margin-left: calc(var(--sz) / -2);
  border-radius: 50%;
  background: radial-gradient(circle, #ffffff 0 40%, rgba(240, 247, 255, 0.55) 60%, rgba(240, 247, 255, 0) 76%);
  opacity: var(--o);
  animation:
    vn-pt-fall var(--fd) linear var(--dl) infinite,
    vn-pt-sway var(--sd) ease-in-out var(--sdl) infinite alternate;
}

[data-vn-ambient] .vn-flake--far {
  background: #f4f9ff;
  /* Soft radial glow baked directly into flake fill for compositor-only snow FPS */
  background: radial-gradient(circle, #f4f9ff 0%, rgba(236, 244, 255, 0.55) 58%, transparent 100%);
  animation: vn-pt-fall var(--fd) linear var(--dl) infinite;
}

[data-vn-ambient] .vn-flake--bokeh {
  background: radial-gradient(circle, rgba(255, 255, 255, 0.62) 0%, rgba(240, 247, 255, 0.42) 38%, rgba(240, 247, 255, 0) 70%);
}

[data-vn-ambient] .vn-flake--crystal {
  border-radius: 0;
  background: ${SHAPE_FLAKE} center / contain no-repeat;
  animation:
    vn-pt-fall var(--fd) linear var(--dl) infinite,
    vn-pt-sway var(--sd) ease-in-out var(--sdl) infinite alternate,
    vn-pt-spin var(--rd) linear var(--dl) infinite;
}

/* Sakura: notched petals that fall on the wind and tumble in 3D */
[data-vn-ambient] .vn-sakura-light {
  background:
    radial-gradient(ellipse 70% 60% at 12% 0%, rgba(255, 206, 220, 0.2), rgba(255, 206, 220, 0) 70%),
    linear-gradient(180deg, rgba(255, 226, 236, 0.06), rgba(255, 210, 226, 0.08));
  mix-blend-mode: screen;
}

[data-vn-ambient] .vn-petal {
  top: var(--y);
  width: var(--sz);
  height: calc(var(--sz) * 1.2);
  margin-left: calc(var(--sz) / -2);
  background: ${SHAPE_PETAL_A} center / contain no-repeat;
  opacity: var(--o);
  animation:
    vn-pt-fall var(--fd) linear var(--dl) infinite,
    vn-pt-sway var(--sd) ease-in-out var(--sdl) infinite alternate,
    vn-petal-tumble var(--rd) linear var(--dl) infinite;
}

[data-vn-ambient] .vn-petal--b { background-image: ${SHAPE_PETAL_B}; }
[data-vn-ambient] .vn-petal--c { background-image: ${SHAPE_PETAL_C}; }
[data-vn-ambient] .vn-petal--far { background-image: ${SHAPE_PETAL_SOFT}; }

@keyframes vn-petal-tumble {
  from { rotate: var(--ax) var(--r0); }
  to { rotate: var(--ax) calc(var(--r0) + 360deg); }
}

/* Fireflies: wandering glows with an irregular slow blink, at three depths */
[data-vn-scene].vn-ambient-fireflies [data-vn-scene-image],
[data-vn-scene][data-vn-scene-ambient="fireflies"] [data-vn-scene-image] {
  filter: brightness(0.84) saturate(0.92) contrast(1.04);
}

[data-vn-ambient] .vn-firefly-haze {
  background:
    radial-gradient(ellipse 90% 55% at 50% 100%, rgba(160, 214, 96, 0.14), rgba(160, 214, 96, 0) 70%),
    linear-gradient(180deg, rgba(10, 18, 40, 0.24), rgba(10, 18, 40, 0) 60%);
}

[data-vn-ambient] .vn-firefly {
  width: var(--sz);
  height: var(--sz);
  margin: calc(var(--sz) / -2) 0 0 calc(var(--sz) / -2);
  border-radius: 50%;
  background: radial-gradient(circle, #fbffe2 0 8%, rgba(232, 255, 150, 0.95) 15%, rgba(200, 255, 96, 0.42) 32%, rgba(176, 240, 84, 0.12) 52%, rgba(176, 240, 84, 0) 70%);
  opacity: 0.5;
  animation:
    vn-firefly-wander var(--wd) ease-in-out var(--dl) infinite,
    vn-firefly-blink var(--bd) ease-in-out var(--bdl) infinite;
}

[data-vn-ambient] .vn-firefly--far {
  background: radial-gradient(circle, #f6ffd0 0 12%, rgba(214, 255, 120, 0.6) 26%, rgba(190, 250, 90, 0) 66%);
}

[data-vn-ambient] .vn-firefly--near {
  background: radial-gradient(circle, rgba(246, 255, 200, 0.62) 0%, rgba(214, 255, 120, 0.36) 28%, rgba(190, 250, 90, 0.1) 50%, rgba(190, 250, 90, 0) 68%);
}

@keyframes vn-firefly-wander {
  0%, 100% { translate: 0 0; }
  25% { translate: var(--p1); }
  50% { translate: var(--p2); }
  75% { translate: var(--p3); }
}

@keyframes vn-firefly-blink {
  0%, 100% { opacity: 0.28; scale: 0.74; }
  36% { opacity: 0.36; scale: 0.82; }
  50% { opacity: 1; scale: 1.06; }
  62% { opacity: 0.9; scale: 1; }
  80% { opacity: 0.34; scale: 0.8; }
}

/* Embers: rising sparks with glow, flicker and wobble over a heat glow */
[data-vn-scene].vn-ambient-embers [data-vn-scene-image],
[data-vn-scene][data-vn-scene-ambient="embers"] [data-vn-scene-image] {
  filter: saturate(1.08) contrast(1.06) sepia(0.12);
}

[data-vn-ambient] .vn-ember-glow {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 80%;
  background: radial-gradient(ellipse 90% 80% at 50% 100%, rgba(255, 120, 40, 0.34) 0%, rgba(255, 90, 30, 0.12) 48%, rgba(255, 80, 20, 0) 78%);
  pointer-events: none;
  animation: vn-ember-heat 2.8s ease-in-out infinite alternate;
}

@keyframes vn-ember-heat {
  from { opacity: 0.62; }
  to { opacity: 1; }
}

[data-vn-ambient] .vn-ember {
  top: var(--y);
  width: var(--sz);
  height: var(--sz);
  margin-left: calc(var(--sz) / -2);
  border-radius: 50%;
  background: radial-gradient(circle, #fff8e0 0 16%, #ffcb66 30%, rgba(255, 118, 36, 0.82) 48%, rgba(255, 70, 20, 0) 72%);
  opacity: 0.9;
  animation:
    vn-ember-rise var(--fd) linear var(--dl) infinite,
    vn-ember-life var(--fd) linear var(--dl) infinite,
    vn-ember-wobble var(--sd) ease-in-out var(--dl) infinite alternate,
    vn-ember-flicker var(--fl) ease-in-out infinite alternate;
}

[data-vn-ambient] .vn-ember--streak {
  width: calc(var(--sz) * 0.6);
  height: calc(var(--sz) * 3.2);
  border-radius: 50% / 22%;
  background: radial-gradient(ellipse 50% 22% at 50% 18%, #fff4d0 0 30%, rgba(255, 196, 92, 0.9) 60%, rgba(255, 140, 40, 0) 100%),
    linear-gradient(to bottom, rgba(255, 150, 50, 0.85), rgba(255, 90, 20, 0));
}

[data-vn-ambient] .vn-ember--far {
  background: radial-gradient(circle, #ffe2a8 0 20%, rgba(255, 130, 40, 0.7) 44%, rgba(255, 90, 20, 0) 72%);
}

[data-vn-ambient] .vn-ember--bokeh {
  background: radial-gradient(circle, rgba(255, 196, 110, 0.55) 0%, rgba(255, 140, 56, 0.3) 40%, rgba(255, 110, 40, 0) 70%);
}

@keyframes vn-ember-rise {
  from { translate: calc(var(--dx) * -0.3) calc(104cqh - var(--y)); }
  to { translate: var(--dx) calc(-8cqh - var(--y)); }
}

@keyframes vn-ember-life {
  0% { opacity: 0; }
  8% { opacity: 1; }
  62% { opacity: 0.88; }
  100% { opacity: 0; }
}

@keyframes vn-ember-wobble {
  from { transform: translateX(calc(var(--sw) * -1)) rotate(-10deg); }
  to { transform: translateX(var(--sw)) rotate(10deg); }
}

@keyframes vn-ember-flicker {
  from { scale: 0.7; }
  to { scale: 1.08; }
}

/* Fog: three seamless noise banks drifting at different speeds, denser low */
[data-vn-scene].vn-ambient-fog [data-vn-scene-image],
[data-vn-scene][data-vn-scene-ambient="fog"] [data-vn-scene-image] {
  filter: contrast(0.88) saturate(0.8) brightness(1.02);
}

[data-vn-ambient] .vn-fog-wash {
  background: linear-gradient(180deg, rgba(222, 232, 244, 0.1) 0%, rgba(216, 228, 242, 0.2) 52%, rgba(228, 236, 246, 0.42) 100%);
}

[data-vn-ambient] .vn-fog-layer {
  position: absolute;
  left: 0;
  right: 0;
  overflow: hidden;
  pointer-events: none;
  animation: vn-fog-breathe var(--bd, 13s) ease-in-out infinite alternate;
}

[data-vn-ambient] .vn-fog-layer > i {
  position: absolute;
  display: block;
  top: 0;
  bottom: 0;
  left: 0;
  width: calc(100% + var(--fw));
  background-size: var(--fw) 100%;
  background-repeat: repeat-x;
  will-change: transform;
  animation: vn-fog-drift var(--fd) linear infinite;
}

@keyframes vn-fog-drift {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(calc(var(--fw) * -1), 0, 0); }
}

@keyframes vn-fog-breathe {
  from { opacity: var(--o0); }
  to { opacity: var(--o1); }
}

.vn-fog-layer-1 {
  top: 0;
  height: 78%;
  --fw: 1024px;
  --fd: 120s;
  --bd: 14s;
  --o0: 0.36;
  --o1: 0.58;
}

.vn-fog-layer-1 > i { background-image: ${TEX_FOG_FAR}; }

.vn-fog-layer-2 {
  top: 26%;
  height: 74%;
  --fw: 896px;
  --fd: 84s;
  --bd: 17s;
  --o0: 0.38;
  --o1: 0.62;
}

.vn-fog-layer-2 > i {
  background-image: ${TEX_FOG_MID};
  animation-direction: reverse;
}

.vn-fog-layer-3 {
  bottom: 0;
  height: 54%;
  --fw: 1280px;
  --fd: 58s;
  --bd: 11s;
  --o0: 0.72;
  --o1: 0.95;
}

.vn-fog-layer-3 > i { background-image: ${TEX_FOG_NEAR}; }

/* ==========================================================================
   EFFECT INTENSITY: "gentle" halves particle density and drops near layers
   ========================================================================== */

[data-vn-effect-intensity="gentle"] [data-vn-ambient] .vn-pt:nth-child(2n),
[data-vn-effect-intensity="gentle"] [data-vn-fx] .vn-pt:nth-child(3n),
[data-vn-effect-intensity="gentle"] [data-vn-ambient] .vn-rain-fg,
[data-vn-effect-intensity="gentle"] [data-vn-ambient] .vn-heavy-rain-fg {
  display: none;
}

[data-vn-effect-intensity="gentle"] [data-vn-ambient]::after {
  animation: none;
}

/* ==========================================================================
   PREFERS-REDUCED-MOTION OVERRIDES
   Static grade only: particles freeze at their seeded resting positions,
   transient elements (splashes, runs, flicker, bolt) are hidden.
   ========================================================================== */

/* Global Off retains established atmosphere while freezing its motion, matching
   the existing separate ambient/one-shot contract. OS reduced motion stays authoritative. */
[data-vn-effect-intensity="off"] [data-vn-ambient],
[data-vn-effect-intensity="off"] [data-vn-ambient]::before,
[data-vn-effect-intensity="off"] [data-vn-ambient]::after,
[data-vn-effect-intensity="off"] [data-vn-ambient] * {
  display: none !important;
  animation: none !important;
  transition: none !important;
}


@media (prefers-reduced-motion: reduce) {
  /* Suppress camera motion, shakes, punches, tilts, and rapid particle motion */
  .vn-shake-hard,
  .vn-rumble,
  .vn-heartbeat,
  [data-vn-shake="hard"],
  [data-vn-shake="rumble"],
  [data-vn-heartbeat],
  .vn-zoom-punch,
  .vn-tilt,
  [data-vn-zoom="punch"],
  [data-vn-tilt],
  .vn-blur-pulse,
  [data-vn-blur],
  [data-vn-scene].vn-glitch,
  [data-vn-scene][data-vn-glitch="true"] {
    animation: none !important;
    transform: none !important;
    filter: none !important;
  }

  [data-vn-scene-image].vn-zoom-out,
  [data-vn-scene-image][data-vn-zoom="out"],
  [data-vn-scene][data-vn-zoom="out"] [data-vn-scene-image],
  [data-vn-root][data-vn-zoom="out"] [data-vn-scene-image] {
    animation: none !important;
  }

  [data-vn-ambient] .vn-pt[style*="--y"] {
    top: var(--y, 50%) !important;
  }
  [data-vn-ambient] *,
  [data-vn-ambient] *::before,
  [data-vn-ambient] *::after,
  [data-vn-ambient]::before,
  [data-vn-ambient]::after,
  [data-vn-fx] *,
  .vn-fx-slash,
  .vn-fx-shockwave,
  .vn-fx-lens-flare,
  .vn-fx-shatter,
  .vn-fx-glitch,
  .vn-cinema-bar,
  .vn-rain-bg, .vn-rain-mg, .vn-rain-fg,
  .vn-heavy-rain-bg, .vn-heavy-rain-mg, .vn-heavy-rain-fg,
  .vn-snow-bg, .vn-snow-mg, .vn-snow-fg,
  .vn-sakura-bg, .vn-sakura-mg, .vn-sakura-fg, .vn-petal,
  .vn-firefly, .vn-ember,
  .vn-fog-layer-1, .vn-fog-layer-2, .vn-fog-layer-3 {
    animation: none !important;
  }

  [data-vn-ambient] .vn-splash,
  [data-vn-ambient] .vn-drop--run::after,
  [data-vn-fx] .vn-bolt,
  [data-vn-fx] .vn-burst-ring {
    display: none !important;
  }

  [data-vn-ambient] .vn-fog-layer { opacity: var(--o1); }
  [data-vn-ambient] .vn-firefly { opacity: 0.7; }

  /* Bursts: particles rest at their destinations; only the frame fades. */
  [data-vn-fx] .vn-burst .vn-pt {
    opacity: 1;
    translate: var(--tx, 0) var(--ty, 0);
  }

  [data-vn-fx] .vn-burst .vn-confetti-piece {
    translate: 0 calc(var(--ty) * 0.45);
    rotate: var(--ax) 35deg;
  }

  [data-vn-fx][data-vn-effect] {
    animation: vn-fx-still-fade var(--vn-fx-still, 800ms) linear both !important;
  }

  [data-vn-ambient].vn-ambient-danger_pulse::before {
    animation: none !important;
    opacity: 0.6 !important;
  }
}

[data-vn-fx][data-vn-effect="speed_lines"] { --vn-fx-still: 650ms; }
[data-vn-fx][data-vn-effect="sparkle_burst"] { --vn-fx-still: 850ms; }
[data-vn-fx][data-vn-effect="hearts_burst"] { --vn-fx-still: 950ms; }
[data-vn-fx][data-vn-effect="confetti"] { --vn-fx-still: 1200ms; }
[data-vn-fx][data-vn-effect="lightning"] { --vn-fx-still: 550ms; }
[data-vn-fx][data-vn-effect="slash_arc"] { --vn-fx-still: 480ms; }
[data-vn-fx][data-vn-effect="shockwave"] { --vn-fx-still: 620ms; }
[data-vn-fx][data-vn-effect="lens_flare"] { --vn-fx-still: 860ms; }
[data-vn-fx][data-vn-effect="shatter"] { --vn-fx-still: 640ms; }
[data-vn-fx][data-vn-effect="glitch"] { --vn-fx-still: 350ms; }
[data-vn-fx][data-vn-effect="cinema_bars"] { --vn-fx-still: 450ms; }

@keyframes vn-fx-still-fade {
  0% { opacity: 0; }
  15% { opacity: 1; }
  75% { opacity: 1; }
  100% { opacity: 0; }
}


/* ==========================================================================
   NEW AMBIENT OVERLAYS & GRADES
   ========================================================================== */

/* Sunbeams & Dust Motes */
[data-vn-ambient].vn-ambient-sunbeams {
  background: radial-gradient(ellipse 95% 75% at 85% 8%, rgba(255, 232, 160, 0.24) 0%, rgba(255, 200, 100, 0.08) 45%, rgba(0, 0, 0, 0) 80%);
}
.vn-sunbeams-light {
  position: absolute;
  inset: 0;
  background: linear-gradient(125deg, rgba(255, 240, 180, 0.18) 0%, rgba(255, 220, 140, 0.08) 32%, rgba(255, 220, 140, 0) 65%);
  pointer-events: none;
}
.vn-pt.vn-mote {
  position: absolute;
  width: var(--sz);
  height: var(--sz);
  border-radius: 50%;
  background-image: ${SHAPE_MOTE};
  background-size: contain;
  background-repeat: no-repeat;
  animation:
    vn-mote-drift var(--fd) linear var(--dl) infinite,
    vn-mote-pulse var(--sd) ease-in-out var(--dl) infinite;
}
@keyframes vn-mote-drift {
  0% { translate: 0 0; opacity: 0; }
  20% { opacity: var(--o); }
  80% { opacity: var(--o); }
  100% { translate: var(--dx) var(--dy); opacity: 0; }
}
@keyframes vn-mote-pulse {
  0%, 100% { transform: scale(0.8); }
  50% { transform: scale(1.25); }
}

/* Shooting Stars */
[data-vn-ambient].vn-ambient-shooting_stars {
  background: radial-gradient(ellipse 80% 50% at 50% 20%, rgba(30, 60, 120, 0.2) 0%, rgba(0, 0, 0, 0) 70%);
}
.vn-stars-sky {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.vn-pt.vn-shooting-star {
  position: absolute;
  top: var(--y, 18%);
  left: var(--x, 12%);
  width: var(--sz);
  height: 24px;
  background-image: ${SHAPE_SHOOTING_STAR};
  background-size: contain;
  background-repeat: no-repeat;
  animation: vn-star-shoot var(--fd) ease-out var(--dl) infinite;
}
@keyframes vn-star-shoot {
  0% { translate: 0 0; opacity: 0; transform: rotate(calc(var(--rot) + 180deg)) scale(0.3); }
  12% { opacity: 1; transform: rotate(calc(var(--rot) + 180deg)) scale(1); }
  70% { opacity: 0.9; }
  100% { translate: var(--tx) var(--ty); opacity: 0; transform: rotate(calc(var(--rot) + 180deg)) scale(0.5); }
}

/* Autumn Leaves */
[data-vn-ambient].vn-ambient-autumn_leaves {
  background: radial-gradient(ellipse 90% 70% at 50% 40%, rgba(220, 110, 30, 0.08) 0%, rgba(0, 0, 0, 0) 75%);
}
.vn-autumn-light {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(255, 180, 80, 0.06) 0%, rgba(200, 80, 20, 0.04) 100%);
  pointer-events: none;
}
.vn-pt.vn-leaf {
  position: absolute;
  width: var(--sz);
  height: var(--sz);
  background-size: contain;
  background-repeat: no-repeat;
  animation:
    vn-leaf-fall var(--fd) linear var(--dl) infinite,
    vn-leaf-sway var(--sd) ease-in-out var(--sdl) infinite,
    vn-leaf-tumble var(--rd) linear var(--dl) infinite;
}
.vn-leaf--a { background-image: ${SHAPE_LEAF_MAPLE_RED}; }
.vn-leaf--b { background-image: ${SHAPE_LEAF_MAPLE_GOLD}; }
.vn-leaf--c { background-image: ${SHAPE_LEAF_GINKGO}; }
@keyframes vn-leaf-fall {
  0% { translate: 0 -4cqh; opacity: 0; }
  15% { opacity: var(--o); }
  85% { opacity: var(--o); }
  100% { translate: var(--dx) 106cqh; opacity: 0; }
}
@keyframes vn-leaf-sway {
  0%, 100% { transform: translateX(0); }
  50% { transform: translateX(var(--sw)); }
}
@keyframes vn-leaf-tumble {
  0% { rotate: var(--ax) var(--r0); }
  100% { rotate: var(--ax) calc(var(--r0) + 360deg); }
}

/* Underwater Bubbles */
[data-vn-ambient].vn-ambient-underwater_bubbles {
  background: radial-gradient(circle at 50% 15%, rgba(60, 210, 230, 0.22) 0%, rgba(10, 50, 90, 0.35) 75%, rgba(4, 20, 45, 0.6) 100%);
}
.vn-underwater-caustic {
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(140, 240, 255, 0.12) 0%, rgba(50, 160, 200, 0.04) 50%, rgba(0, 80, 140, 0.15) 100%);
  pointer-events: none;
}
.vn-pt.vn-bubble {
  position: absolute;
  width: var(--sz);
  height: var(--sz);
  background-size: contain;
  background-repeat: no-repeat;
  animation:
    vn-bubble-rise var(--fd) linear var(--dl) infinite,
    vn-bubble-wobble var(--sd) ease-in-out var(--sdl) infinite;
}
.vn-bubble--a { background-image: ${SHAPE_BUBBLE_A}; }
.vn-bubble--b { background-image: ${SHAPE_BUBBLE_B}; }
@keyframes vn-bubble-rise {
  0% { translate: 0 105cqh; opacity: 0; }
  10% { opacity: var(--o); }
  90% { opacity: var(--o); }
  100% { translate: var(--dx) -6cqh; opacity: 0; }
}
@keyframes vn-bubble-wobble {
  0%, 100% { transform: translateX(0) scale(1, 1); }
  33% { transform: translateX(var(--sw)) scale(0.92, 1.08); }
  66% { transform: translateX(calc(var(--sw) * -1)) scale(1.08, 0.92); }
}

/* Floating Runes */
[data-vn-ambient].vn-ambient-floating_runes {
  background: radial-gradient(ellipse 80% 65% at 50% 50%, rgba(120, 50, 180, 0.16) 0%, rgba(20, 10, 40, 0.25) 70%, rgba(0, 0, 0, 0.5) 100%);
}
.vn-runes-glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.vn-pt.vn-rune {
  position: absolute;
  width: var(--sz);
  height: var(--sz);
  background-size: contain;
  background-repeat: no-repeat;
  animation:
    vn-rune-ascend var(--fd) linear var(--dl) infinite,
    vn-rune-spin 8s linear var(--dl) infinite;
}
.vn-rune--a { background-image: ${SHAPE_RUNE_A}; }
.vn-rune--b { background-image: ${SHAPE_RUNE_B}; }
.vn-rune--c { background-image: ${SHAPE_RUNE_C}; }
.vn-rune--d { background-image: ${SHAPE_RUNE_D}; }
@keyframes vn-rune-ascend {
  0% { translate: 0 102cqh; opacity: 0; transform: scale(0.7); }
  20% { opacity: var(--o); transform: scale(1); }
  80% { opacity: var(--o); }
  100% { translate: var(--dx) -5cqh; opacity: 0; transform: scale(1.1); }
}
@keyframes vn-rune-spin {
  0% { rotate: 0deg; }
  100% { rotate: var(--spin); }
}

/* Snowstorm */
[data-vn-ambient].vn-ambient-snowstorm {
  background: radial-gradient(ellipse 90% 70% at 50% 40%, rgba(200, 230, 255, 0.15) 0%, rgba(120, 180, 240, 0.2) 65%, rgba(40, 80, 140, 0.35) 100%);
}
.vn-snowstorm-frost {
  position: absolute;
  inset: 0;
  box-shadow: inset 0 0 60px rgba(220, 240, 255, 0.45);
  pointer-events: none;
}
.vn-pt.vn-snowstorm-shard {
  position: absolute;
  top: var(--y, 0%);
  width: var(--sz);
  height: 2.5px;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0) 0%, #ffffff 50%, rgba(200, 230, 255, 0.8) 100%);
  border-radius: 2px;
  rotate: -35deg;
  animation: vn-blizzard-gust var(--fd) linear var(--dl) infinite;
}
@keyframes vn-blizzard-gust {
  0% { translate: 105cqw -15cqh; opacity: 0; }
  15% { opacity: var(--o); }
  85% { opacity: var(--o); }
  100% { translate: -15cqw 105cqh; opacity: 0; }
}

/* ==========================================================================
   NEW STAGE EFFECTS
   ========================================================================== */

/* Glitch */
@keyframes vn-glitch-jitter {
  0%, 100% { transform: translate3d(0, 0, 0); }
  20% { transform: translate3d(-6px, 2px, 0); }
  40% { transform: translate3d(5px, -3px, 0); }
  60% { transform: translate3d(-3px, -1px, 0); }
  80% { transform: translate3d(4px, 2px, 0); }
}
[data-vn-scene].vn-glitch,
[data-vn-scene][data-vn-glitch="true"] {
  animation: vn-glitch-jitter 350ms cubic-bezier(0.2, 0.8, 0.3, 1) both;
}
.vn-fx-glitch {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.vn-glitch-scanlines {
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(0deg, rgba(0, 255, 255, 0.08) 0px, rgba(0, 255, 255, 0.08) 2px, transparent 2px, transparent 4px);
  mix-blend-mode: overlay;
}
.vn-glitch-slice {
  position: absolute;
  left: 0;
  right: 0;
  top: 35%;
  height: 18%;
  background: rgba(255, 0, 80, 0.12);
  mix-blend-mode: screen;
}

/* Cinema Bars (Letterbox) */
@keyframes vn-cinema-bar-top {
  0% { transform: scaleY(0); }
  100% { transform: scaleY(1); }
}
@keyframes vn-cinema-bar-bottom {
  0% { transform: scaleY(0); }
  100% { transform: scaleY(1); }
}
.vn-cinema-bar {
  position: absolute;
  left: 0;
  right: 0;
  height: 9%;
  background: #000000;
  z-index: 3;
  pointer-events: none;
  transform-origin: center;
}
.vn-cinema-bar--top {
  top: 0;
  transform-origin: top;
  animation: vn-cinema-bar-top 450ms cubic-bezier(0.16, 1, 0.3, 1) both;
}
.vn-cinema-bar--bottom {
  bottom: 0;
  transform-origin: bottom;
  animation: vn-cinema-bar-bottom 450ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

/* -------------------------------------------------------------------------- */
/* New Ambient Effects: Sandstorm, Bioluminescent Spores, Aurora,             */
/* Candlelight & Hearth, Neon Haze                                            */
/* -------------------------------------------------------------------------- */

@keyframes vn-sand-blow {
  0% { transform: translate3d(-14cqw, 0, 0) scaleX(0.9); opacity: 0; }
  18% { opacity: var(--o, 0.65); }
  85% { opacity: var(--o, 0.65); }
  100% { transform: translate3d(118cqw, 6cqh, 0) scaleX(1.3); opacity: 0; }
}
.vn-sandstorm-haze {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(125deg, rgba(180, 118, 48, 0.24) 0%, rgba(217, 160, 82, 0.14) 55%, rgba(154, 92, 34, 0.26) 100%);
}
.vn-sand-grain {
  position: absolute;
  width: var(--sz, 20px);
  height: 2px;
  border-radius: 999px;
  background: linear-gradient(90deg, transparent, rgba(245, 208, 138, 0.85), rgba(217, 152, 72, 0.45));
  pointer-events: none;
  animation: vn-sand-blow var(--fd, 1.4s) linear var(--dl, 0s) infinite;
}

@keyframes vn-spore-float {
  0% { transform: translate3d(0, 12px, 0) scale(0.7); opacity: 0; }
  25% { opacity: var(--o, 0.78); }
  50% { transform: translate3d(var(--dx, 18px), -28px, 0) scale(1.08); opacity: var(--o, 0.85); }
  80% { opacity: var(--o, 0.68); }
  100% { transform: translate3d(calc(var(--dx, 18px) * 1.4), -68px, 0) scale(0.65); opacity: 0; }
}
.vn-spores-glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at 50% 80%, rgba(16, 185, 129, 0.15), transparent 65%);
}
.vn-spore {
  position: absolute;
  width: var(--sz, 6px);
  height: var(--sz, 6px);
  border-radius: 50%;
  pointer-events: none;
  animation: vn-spore-float var(--fd, 9s) ease-in-out var(--dl, 0s) infinite;
}
.vn-spore--emerald {
  background: radial-gradient(circle, rgba(167, 243, 208, 0.96) 0%, rgba(52, 211, 153, 0.45) 48%, rgba(52, 211, 153, 0.14) 76%, transparent 100%);
}
.vn-spore--cyan {
  background: radial-gradient(circle, rgba(165, 243, 252, 0.96) 0%, rgba(34, 211, 238, 0.45) 48%, rgba(34, 211, 238, 0.14) 76%, transparent 100%);
}

@keyframes vn-aurora-wave {
  0%, 100% { transform: translate3d(-4%, -2%, 0) scaleX(1) skewX(-8deg); opacity: 0.52; }
  50% { transform: translate3d(4%, 3%, 0) scaleX(1.08) skewX(6deg); opacity: 0.78; }
}
@keyframes vn-aurora-twinkle {
  0%, 100% { transform: scale(0.75); opacity: 0.25; }
  50% { transform: scale(1.15); opacity: var(--o, 0.75); }
}
.vn-aurora-veil {
  position: absolute;
  inset: 0 0 42% 0;
  overflow: hidden;
  pointer-events: none;
}
.vn-aurora-band {
  position: absolute;
  inset: -12% -12% 0 -12%;
  pointer-events: none;
  mix-blend-mode: screen;
}
.vn-aurora-band--1 {
  background: linear-gradient(180deg, rgba(16, 185, 129, 0.34) 0%, rgba(52, 211, 153, 0.16) 52%, transparent 100%);
  animation: vn-aurora-wave 14s ease-in-out infinite;
}
.vn-aurora-band--2 {
  background: linear-gradient(170deg, rgba(139, 92, 246, 0.24) 0%, rgba(34, 211, 238, 0.18) 55%, transparent 100%);
  animation: vn-aurora-wave 19s ease-in-out -5s infinite reverse;
}
.vn-aurora-band--3 {
  background: radial-gradient(ellipse at 52% 18%, rgba(110, 231, 183, 0.26), transparent 68%);
  animation: vn-aurora-wave 11s ease-in-out -3s infinite;
}
.vn-aurora-star {
  position: absolute;
  width: var(--sz, 4px);
  height: var(--sz, 4px);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(236, 253, 245, 0.94) 0%, rgba(167, 243, 208, 0.45) 55%, transparent 100%);
  pointer-events: none;
  animation: vn-aurora-twinkle var(--fd, 4s) ease-in-out var(--dl, 0s) infinite;
}

@keyframes vn-candle-flicker {
  0%, 100% { transform: scale(1); opacity: 0.78; }
  35% { transform: scale(1.03); opacity: 0.94; }
  70% { transform: scale(0.985); opacity: 0.74; }
}
@keyframes vn-candle-mote-rise {
  0% { transform: translate3d(0, 10px, 0) scale(0.7); opacity: 0; }
  25% { opacity: var(--o, 0.6); }
  75% { opacity: var(--o, 0.55); }
  100% { transform: translate3d(var(--dx, 10px), -54px, 0) scale(0.5); opacity: 0; }
}
.vn-candle-glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse at 50% 78%, rgba(251, 146, 60, 0.22) 0%, rgba(245, 158, 11, 0.1) 42%, transparent 74%),
    radial-gradient(ellipse at center, transparent 58%, rgba(41, 22, 8, 0.34) 100%);
  animation: vn-candle-flicker 3.6s ease-in-out infinite;
}
.vn-candle-mote {
  position: absolute;
  width: var(--sz, 4px);
  height: var(--sz, 4px);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(254, 240, 138, 0.95) 0%, rgba(251, 146, 60, 0.45) 60%, transparent 100%);
  pointer-events: none;
  animation: vn-candle-mote-rise var(--fd, 8s) ease-in-out var(--dl, 0s) infinite;
}

@keyframes vn-neon-scan-drift {
  0% { transform: translate3d(0, -12%, 0); opacity: 0.28; }
  50% { transform: translate3d(0, 12%, 0); opacity: 0.48; }
  100% { transform: translate3d(0, -12%, 0); opacity: 0.28; }
}
@keyframes vn-neon-prism-drift {
  0%, 100% { transform: translate3d(0, 0, 0) scale(0.85); opacity: 0.25; }
  50% { transform: translate3d(var(--dx, 12px), -18px, 0) scale(1.1); opacity: var(--o, 0.65); }
}
.vn-neon-wash {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(125deg, rgba(6, 182, 212, 0.16) 0%, transparent 44%, rgba(236, 72, 153, 0.16) 100%);
  mix-blend-mode: screen;
}
.vn-neon-scan {
  position: absolute;
  inset: -15% 0;
  pointer-events: none;
  background: repeating-linear-gradient(0deg, rgba(34, 211, 238, 0.05) 0px, rgba(34, 211, 238, 0.05) 2px, transparent 2px, transparent 6px);
  animation: vn-neon-scan-drift 7s ease-in-out infinite;
}
.vn-neon-prism {
  position: absolute;
  width: var(--sz, 5px);
  height: var(--sz, 5px);
  border-radius: 50%;
  pointer-events: none;
  animation: vn-neon-prism-drift var(--fd, 7s) ease-in-out var(--dl, 0s) infinite;
}
.vn-neon-prism--cyan {
  background: radial-gradient(circle, rgba(165, 243, 252, 0.95) 0%, rgba(6, 182, 212, 0.42) 52%, rgba(6, 182, 212, 0.12) 78%, transparent 100%);
}
.vn-neon-prism--magenta {
  background: radial-gradient(circle, rgba(251, 207, 232, 0.95) 0%, rgba(236, 72, 153, 0.42) 52%, rgba(236, 72, 153, 0.12) 78%, transparent 100%);
}

/* -------------------------------------------------------------------------- */
/* New One-Shot Stage Effects: Slash Arc, Shockwave, Lens Flare, Shatter      */
/* -------------------------------------------------------------------------- */

@keyframes vn-slash-cut {
  0% { transform: translate3d(-12%, 12%, 0) scale(0.5); opacity: 0; }
  22% { transform: translate3d(0, 0, 0) scale(1.04); opacity: 1; }
  100% { transform: translate3d(6%, -6%, 0) scale(1.08); opacity: 0; }
}
@keyframes vn-slash-spark-fly {
  0% { transform: translate3d(0, 0, 0) scale(1); opacity: 1; }
  100% { transform: translate3d(var(--tx, 20px), var(--ty, -20px), 0) scale(0.2); opacity: 0; }
}
.vn-fx-slash {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.vn-slash-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  animation: vn-slash-cut 480ms cubic-bezier(0.16, 1, 0.3, 1) both;
}
.vn-slash-spark {
  position: absolute;
  width: var(--sz, 5px);
  height: var(--sz, 5px);
  border-radius: 50%;
  background: #e0f2fe;
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.9);
  pointer-events: none;
  animation: vn-slash-spark-fly 460ms ease-out both;
}

@keyframes vn-shockwave-expand {
  0% { transform: translate3d(-50%, -50%, 0) scale(0.12); opacity: 0.95; }
  65% { opacity: 0.55; }
  100% { transform: translate3d(-50%, -50%, 0) scale(1.75); opacity: 0; }
}
.vn-fx-shockwave {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}
.vn-shockwave-ring {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 72cqmin;
  height: 72cqmin;
  border-radius: 50%;
  pointer-events: none;
}
.vn-shockwave-ring--outer {
  border: 3px solid rgba(224, 242, 254, 0.85);
  box-shadow: 0 0 28px rgba(56, 189, 248, 0.55), inset 0 0 22px rgba(255, 255, 255, 0.35);
  animation: vn-shockwave-expand 620ms cubic-bezier(0.16, 1, 0.3, 1) both;
}
.vn-shockwave-ring--inner {
  border: 2px solid rgba(255, 255, 255, 0.75);
  animation: vn-shockwave-expand 520ms cubic-bezier(0.16, 1, 0.3, 1) 70ms both;
}

@keyframes vn-lens-flare-sweep {
  0% { transform: translate3d(-25%, 0, 0) scaleX(0.45); opacity: 0; }
  30% { transform: translate3d(0, 0, 0) scaleX(1.1); opacity: 0.95; }
  100% { transform: translate3d(25%, 0, 0) scaleX(0.75); opacity: 0; }
}
@keyframes vn-lens-halo-pulse {
  0% { transform: translate3d(-50%, -50%, 0) scale(0.4); opacity: 0; }
  35% { transform: translate3d(-50%, -50%, 0) scale(1.05); opacity: 0.82; }
  100% { transform: translate3d(-50%, -50%, 0) scale(1.35); opacity: 0; }
}
.vn-fx-lens-flare {
  position: absolute;
  inset: 0;
  pointer-events: none;
  mix-blend-mode: screen;
}
.vn-flare-streak {
  position: absolute;
  left: -10%;
  right: -10%;
  top: 38%;
  height: 16%;
  background: linear-gradient(90deg, transparent 0%, rgba(56, 189, 248, 0.35) 28%, rgba(254, 240, 138, 0.85) 50%, rgba(251, 146, 60, 0.42) 72%, transparent 100%);
  pointer-events: none;
  animation: vn-lens-flare-sweep 840ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.vn-flare-core {
  position: absolute;
  left: 50%;
  top: 46%;
  width: 34cqmin;
  height: 34cqmin;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.92) 0%, rgba(253, 224, 71, 0.45) 36%, transparent 72%);
  pointer-events: none;
  animation: vn-lens-halo-pulse 820ms ease-out both;
}
.vn-flare-halo {
  position: absolute;
  left: 62%;
  top: 42%;
  width: 48cqmin;
  height: 48cqmin;
  border-radius: 50%;
  background: radial-gradient(circle, transparent 48%, rgba(56, 189, 248, 0.28) 62%, rgba(251, 191, 36, 0.2) 72%, transparent 82%);
  pointer-events: none;
  animation: vn-lens-halo-pulse 860ms ease-out 40ms both;
}

@keyframes vn-shatter-web-flash {
  0% { transform: scale(0.92); opacity: 0; }
  16% { transform: scale(1); opacity: 0.95; }
  100% { transform: scale(1.06); opacity: 0; }
}
@keyframes vn-shatter-shard-fly {
  0% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); opacity: 0.95; }
  100% { transform: translate3d(var(--tx, 60px), var(--ty, 40px), 0) rotate(var(--rot, 90deg)) scale(0.45); opacity: 0; }
}
.vn-fx-shatter {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.vn-shatter-web {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  animation: vn-shatter-web-flash 640ms cubic-bezier(0.16, 1, 0.3, 1) both;
}
.vn-shatter-shard {
  position: absolute;
  width: var(--sz, 14px);
  height: var(--sz, 14px);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.92) 0%, rgba(186, 230, 253, 0.65) 100%);
  clip-path: polygon(50% 0%, 100% 62%, 18% 100%);
  pointer-events: none;
  animation: vn-shatter-shard-fly 640ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

/* Enclosure awareness: soften outdoor weather layers when viewing an indoor scene */
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-rain,
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-heavy_rain,
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-snow,
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-snowstorm,
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-autumn_leaves,
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-sandstorm,
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-dandelion,
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-shooting_stars,
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-aurora,
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-starfield {
  opacity: 0.34;
}

/* Wave F2 Ambient & One-Shot Visual Effects */
@keyframes vn-starfield-twinkle {
  0%, 100% { opacity: 0.28; transform: scale(0.85); }
  50% { opacity: var(--o, 0.9); transform: scale(1.22); }
}
.vn-starfield-glow {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 90% 55% at 50% 0%, rgba(99, 102, 241, 0.14), transparent 70%);
  pointer-events: none;
}
.vn-starfield-star {
  position: absolute;
  width: var(--sz, 3px);
  height: var(--sz, 3px);
  border-radius: 50%;
  background: radial-gradient(circle, #f8fafc 0%, rgba(186, 230, 253, 0.55) 55%, transparent 100%);
  animation: vn-starfield-twinkle var(--fd, 3.6s) ease-in-out var(--dl, 0s) infinite;
}
.vn-starfield-star--bright {
  background: radial-gradient(circle, #e0f2fe 0%, rgba(125, 211, 252, 0.65) 52%, transparent 100%);
}

@keyframes vn-dandelion-drift {
  0% { transform: translate3d(0, 0, 0) rotate(-8deg); opacity: 0; }
  14% { opacity: var(--o, 0.8); }
  86% { opacity: var(--o, 0.72); }
  100% { transform: translate3d(var(--dx, 24cqw), var(--dy, -10cqh), 0) rotate(24deg); opacity: 0; }
}
.vn-dandelion-haze {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 80% 70% at 75% 20%, rgba(254, 249, 195, 0.12), transparent 68%);
  pointer-events: none;
}
.vn-dandelion-seed {
  position: absolute;
  width: var(--sz, 9px);
  height: var(--sz, 9px);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 253, 240, 0.96) 0%, rgba(254, 240, 138, 0.52) 48%, transparent 74%);
  animation: vn-dandelion-drift var(--fd, 10s) linear var(--dl, 0s) infinite;
}

@keyframes vn-ash-fall-drift {
  0% { transform: translate3d(0, -10cqh, 0) rotate(0deg); opacity: 0; }
  12% { opacity: var(--o, 0.75); }
  88% { opacity: var(--o, 0.65); }
  100% { transform: translate3d(var(--dx, 6cqw), 108cqh, 0) rotate(210deg); opacity: 0; }
}
.vn-ash-haze {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(30, 27, 26, 0.18) 0%, transparent 45%, rgba(120, 53, 15, 0.14) 100%);
  pointer-events: none;
}
.vn-ash-flake {
  position: absolute;
  top: 0;
  width: var(--sz, 6px);
  height: calc(var(--sz, 6px) * 0.62);
  border-radius: 40% 60% 55% 45%;
  background: rgba(214, 211, 209, 0.78);
  animation: vn-ash-fall-drift var(--fd, 8.5s) linear var(--dl, 0s) infinite;
}
.vn-ash-flake--ember {
  background: radial-gradient(circle, rgba(254, 215, 170, 0.96) 0%, rgba(251, 146, 60, 0.65) 48%, rgba(249, 115, 22, 0.16) 78%, transparent 100%);
}

@keyframes vn-petal-burst-fly {
  0% { transform: translate3d(-50%, -50%, 0) scale(0.35) rotate(0deg); opacity: 0; }
  18% { opacity: 0.96; }
  100% { transform: translate3d(calc(-50% + var(--tx, 20cqmin)), calc(-50% + var(--ty, 20cqmin)), 0) scale(1.05) rotate(var(--rot, 160deg)); opacity: 0; }
}
.vn-petal-burst-piece {
  position: absolute;
  left: 50%;
  top: 48%;
  width: var(--sz, 20px);
  height: calc(var(--sz, 20px) * 1.15);
  background: ${SHAPE_PETAL_A} center / contain no-repeat;
  animation: vn-petal-burst-fly 820ms cubic-bezier(0.16, 1, 0.3, 1) var(--dl, 0ms) both;
}
.vn-petal-burst--b { background-image: ${SHAPE_PETAL_B}; }
.vn-petal-burst--c { background-image: ${SHAPE_PETAL_C}; }

@keyframes vn-iris-vignette-pulse {
  0% { opacity: 0; transform: scale(1.18); }
  28% { opacity: 0.92; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.08); }
}
@keyframes vn-iris-ring-pulse {
  0% { opacity: 0; transform: translate3d(-50%, -50%, 0) scale(1.35); }
  30% { opacity: 0.85; transform: translate3d(-50%, -50%, 0) scale(0.95); }
  100% { opacity: 0; transform: translate3d(-50%, -50%, 0) scale(0.72); }
}
.vn-fx-iris-focus {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.vn-iris-vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 45%, transparent 30%, rgba(4, 6, 14, 0.56) 72%, rgba(2, 4, 10, 0.88) 100%);
  animation: vn-iris-vignette-pulse 720ms cubic-bezier(0.16, 1, 0.3, 1) both;
}
.vn-iris-ring {
  position: absolute;
  left: 50%;
  top: 45%;
  width: 52cqmin;
  height: 52cqmin;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.65);
  box-shadow: 0 0 24px rgba(186, 230, 253, 0.45);
  animation: vn-iris-ring-pulse 720ms cubic-bezier(0.16, 1, 0.3, 1) both;
}
/* Gentle compositor-only Ken Burns drift on active artwork; paused in menus & reduced motion. */
@keyframes vn-ken-burns-drift {
  0% { transform: scale(1) translate3d(0, 0, 0); }
  100% { transform: scale(1.042) translate3d(0, -0.6%, 0); }
}
@media (prefers-reduced-motion: no-preference) {
  [data-vn-root]:not([data-vn-effect-intensity="off"]):not([data-vn-workspace-open="true"]) [data-vn-scene-image][data-vn-layer="active"]:not([data-vn-empty="true"]):not(.vn-zoom-in):not(.vn-zoom-out) {
    animation: vn-ken-burns-drift 20s ease-in-out infinite alternate;
  }
}
/* Parallax lives on the scene container so scene-image opacity crossfades & zoom_in keep working cleanly. */
[data-vn-root]:not([data-vn-effect-intensity="off"]) [data-vn-scene] {
  transform: translate3d(var(--vn-px, 0px), var(--vn-py, 0px), 0) scale(1.015);
  transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
}
@media (prefers-reduced-motion: reduce) {
  [data-vn-scene],
  [data-vn-scene-image] {
    animation: none !important;
    transform: none !important;
    transition: none !important;
  }
}
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-rain::after,
[data-vn-ambient][data-vn-indoor="true"].vn-ambient-heavy_rain::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(circle at 20% 20%, rgba(200, 230, 255, 0.08), transparent 45%), radial-gradient(circle at 80% 75%, rgba(186, 230, 253, 0.07), transparent 42%);
}

`;
