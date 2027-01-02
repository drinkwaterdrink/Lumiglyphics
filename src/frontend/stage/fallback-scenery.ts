import type { VisualNovelThemePreset } from "../../config.js";

/**
 * Zero-network procedural SVG fallback backdrops displayed only when no scene
 * image is currently active (generating, skipped, or Data Saver mode).
 * Every SVG is built strictly from fixed geometry and a validated #rrggbb tint.
 */
export const FALLBACK_SCENERY_IDS = [
  "auto",
  "none",
  "celestial",
  "botanical",
  "deco",
  "halftone",
  "manuscript",
  "ink",
] as const;

export type FallbackSceneryId = (typeof FALLBACK_SCENERY_IDS)[number];
export type ConcreteFallbackSceneryId = Exclude<FallbackSceneryId, "auto" | "none">;

export const FALLBACK_SCENERY_OPTIONS: ReadonlyArray<{ id: FallbackSceneryId; label: string }> = [
  { id: "auto", label: "Auto (match theme)" },
  { id: "none", label: "None (plain surface)" },
  { id: "celestial", label: "Celestial Atlas" },
  { id: "botanical", label: "Herbarium" },
  { id: "deco", label: "Gilded Deco" },
  { id: "halftone", label: "Ink & Halftone" },
  { id: "manuscript", label: "Manuscript" },
  { id: "ink", label: "Mountain Ink" },
];

export function normalizeFallbackScenery(value: unknown): FallbackSceneryId {
  return typeof value === "string" && (FALLBACK_SCENERY_IDS as readonly string[]).includes(value)
    ? (value as FallbackSceneryId)
    : "auto";
}

export function defaultFallbackSceneryForTheme(preset: VisualNovelThemePreset): ConcreteFallbackSceneryId {
  const key = preset.toLowerCase();
  if (key.includes("noir") || key.includes("cyber") || key.includes("neon") || key.includes("comic") || key.includes("manga")) return "halftone";
  if (key.includes("parchment") || key.includes("paper") || key.includes("archive") || key.includes("library") || key.includes("folio")) return "manuscript";
  if (key.includes("deco") || key.includes("velvet") || key.includes("royal") || key.includes("gold")) return "deco";
  if (key.includes("garden") || key.includes("botan") || key.includes("forest") || key.includes("matcha") || key.includes("sage")) return "botanical";
  if (key.includes("ink") || key.includes("zen") || key.includes("sakura") || key.includes("mist")) return "ink";
  return "celestial";
}

function sanitizeTint(tintHex: string): string {
  if (/^#[0-9a-f]{6}$/i.test(tintHex.trim())) return tintHex.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(tintHex.trim())) {
    const t = tintHex.trim().toLowerCase();
    return `#${t[1]}${t[1]}${t[2]}${t[2]}${t[3]}${t[3]}`;
  }
  return "#a8c7b8";
}

export function buildFallbackScenerySvg(id: ConcreteFallbackSceneryId, tintHex: string): string {
  const c = sanitizeTint(tintHex);
  const series = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join("");
  let body = "";
  switch (id) {
    case "celestial":
      body = `<g fill="none" stroke="${c}" stroke-width="1.2">${series(4, (i) => `<circle cx="320" cy="200" r="${55 + i * 42}" opacity="${(0.9 - i * 0.16).toFixed(2)}"/>`)}<ellipse cx="320" cy="200" rx="275" ry="94" transform="rotate(-27 320 200)"/><ellipse cx="320" cy="200" rx="250" ry="110" transform="rotate(31 320 200)" stroke-dasharray="2 8"/>${series(36, (i) => `<path d="M320 7v${i % 3 === 0 ? 12 : 6}" transform="rotate(${i * 10} 320 200)"/>`)}</g><g fill="${c}">${series(60, (i) => `<circle cx="${(i * 139 + 21) % 640}" cy="${(i * 83 + 17) % 400}" r="${(0.6 + (i % 4) * 0.5).toFixed(1)}" opacity="${(0.25 + (i % 5) * 0.12).toFixed(2)}"/>`)}<path d="M320 137l12 50 50 13-50 12-12 51-12-51-50-12 50-13Z" opacity="0.6"/><circle cx="320" cy="200" r="18" fill="none" stroke="${c}"/></g>`;
      break;
    case "botanical":
      body = `<g fill="${c}" stroke="${c}">${series(10, (i) => {
        const x = i * 70 - 15;
        const h = 180 + (i % 4) * 44;
        return `<g transform="translate(${x} 410) rotate(${i % 2 ? 11 : -11})"><path d="M0 0Q-36 ${-h / 2} 18 ${-h}" stroke-width="2" fill="none" opacity="0.7"/>${series(6, (j) => `<ellipse cx="${j % 2 ? -12 : 12}" cy="${-28 - (j * h) / 7}" rx="${10 + (j % 3) * 3}" ry="${20 + (j % 2) * 8}" transform="rotate(${j % 2 ? -42 : 42} ${j % 2 ? -12 : 12} ${-28 - (j * h) / 7})" opacity="${(0.24 + j * 0.06).toFixed(2)}"/>`)}</g>`;
      })}</g><g fill="none" stroke="${c}" opacity="0.35"><path d="M14 14H626V386H14Z"/><path d="M26 26H614V374H26Z"/></g>`;
      break;
    case "deco":
      body = `<g fill="none" stroke="${c}">${series(9, (i) => `<path d="M${i * 86 - 165} 400L${i * 86 - 43} 35 ${i * 86 + 79} 400M${i * 86 - 120} 400L${i * 86 - 43} 112 ${i * 86 + 34} 400M${i * 86 - 82} 400L${i * 86 - 43} 215 ${i * 86 - 4} 400" stroke-width="1.8" opacity="0.7"/>`)}<rect x="14" y="14" width="612" height="372" stroke-width="2.5"/><rect x="25" y="25" width="590" height="350"/><path d="M0 70H640M0 330H640" opacity="0.45"/><path d="M320 15l18 20-18 20-18-20Z" stroke-width="2"/></g>`;
      break;
    case "halftone":
      body = `<g fill="${c}">${series(26, (i) => series(16, (j) => `<circle cx="${i * 25 + 12}" cy="${j * 25 + 12}" r="${(1 + ((i + j) % 10) * 0.45).toFixed(1)}" opacity="${(0.16 + (j % 4) * 0.1).toFixed(2)}"/>`))}</g><g fill="${c}" opacity="0.28"><path d="M0 0H260L0 140Z M640 400H380L640 260Z"/></g>`;
      break;
    case "manuscript":
      body = `<g stroke="${c}" fill="none"><rect x="24" y="18" width="592" height="364" stroke-width="2" opacity="0.65"/><rect x="34" y="28" width="572" height="344" opacity="0.4"/>${series(16, (i) => `<path d="M62 ${52 + i * 19}H578" opacity="0.22"/>`)}<path d="M84 28V372M556 28V372" opacity="0.45"/></g><g fill="${c}" opacity="0.32">${series(5, (i) => `<ellipse cx="${52 + i * 9}" cy="${48 + i * 10}" rx="5" ry="12" transform="rotate(-45 ${52 + i * 9} ${48 + i * 10})"/>`)}</g>`;
      break;
    case "ink":
      body = `<circle cx="484" cy="82" r="44" fill="${c}" opacity="0.45"/><g fill="${c}"><path d="M0 400V235L70 180 125 210 207 89 285 212 348 137 431 236 520 127 640 215V400Z" opacity="0.18"/><path d="M0 400V270L93 192 160 270 260 164 318 255 417 185 508 273 570 213 640 257V400Z" opacity="0.32"/><path d="M0 400V325L84 272 140 313 224 252 283 331 392 264 510 324 640 278V400Z" opacity="0.54"/></g>`;
      break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
}

export function fallbackSceneryDataUrl(id: FallbackSceneryId, tintHex: string, preset: VisualNovelThemePreset): string {
  if (id === "none") return "";
  const resolved = id === "auto" ? defaultFallbackSceneryForTheme(preset) : id;
  return `url("data:image/svg+xml,${encodeURIComponent(buildFallbackScenerySvg(resolved, tintHex))}")`;
}
