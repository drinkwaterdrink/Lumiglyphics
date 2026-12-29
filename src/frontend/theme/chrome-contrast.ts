/**
 * Pure WCAG 2.x relative-luminance & contrast-ratio utilities.
 * Guarantees interactive VN reader chrome controls remain >= 4.5:1 readable
 * across built-in theme presets and custom palettes without altering artwork.
 */

function normalizeHex(input: string): string | null {
  const raw = input.trim();
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(raw)) {
    const r = raw[1]!;
    const g = raw[2]!;
    const b = raw[3]!;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

/** Extracts the first `#rrggbb` or `#rgb` color literal from a CSS value or fallback expression. */
export function extractHexFromCssValue(value: string | undefined | null): string | null {
  if (!value) return null;
  const match = /#([0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(value);
  return match ? normalizeHex(match[0]) : null;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const norm = normalizeHex(hex);
  if (!norm) return null;
  return [
    parseInt(norm.slice(1, 3), 16),
    parseInt(norm.slice(3, 5), 16),
    parseInt(norm.slice(5, 7), 16),
  ];
}

export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const linear = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return linear[0]! * 0.2126 + linear[1]! * 0.7152 + linear[2]! * 0.0722;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  return (Math.max(lumA, lumB) + 0.05) / (Math.min(lumA, lumB) + 0.05);
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA) ?? [17, 26, 30];
  const b = hexToRgb(hexB) ?? [255, 255, 255];
  const w = Math.max(0, Math.min(1, weightB));
  const toHex = (v: number) => Math.round(v).toString(16).padStart(2, "0");
  return `#${toHex(a[0] * (1 - w) + b[0] * w)}${toHex(a[1] * (1 - w) + b[1] * w)}${toHex(a[2] * (1 - w) + b[2] * w)}`;
}

export function ensureReadableColor(candidateHex: string, bgHex: string, minRatio = 4.5): string {
  const bg = normalizeHex(bgHex) ?? "#111a1e";
  const candidate = normalizeHex(candidateHex) ?? "#eff4e9";
  if (contrastRatio(candidate, bg) >= minRatio) return candidate;
  const whiteRatio = contrastRatio("#ffffff", bg);
  const blackRatio = contrastRatio("#000000", bg);
  const target = whiteRatio >= blackRatio ? "#ffffff" : "#000000";
  // Step gently toward the higher-contrast pole to preserve hue identity when possible.
  for (const step of [0.25, 0.45, 0.65, 0.85, 1]) {
    const adjusted = mixHex(candidate, target, step);
    if (contrastRatio(adjusted, bg) >= minRatio) return adjusted;
  }
  return target;
}

export function computeChromeContrastVars(
  bgHex: string,
  textHex: string,
  accentHex: string,
  mutedHex: string,
): Record<string, string> {
  const bg = normalizeHex(bgHex) ?? "#111a1e";
  const ink = ensureReadableColor(textHex, bg, 4.5);
  const accent = ensureReadableColor(accentHex, bg, 4.5);
  const muted = ensureReadableColor(mutedHex, bg, 4.5);
  const buttonBg = mixHex(bg, ink, 0.1);
  const buttonInk = ensureReadableColor(ink, buttonBg, 4.5);
  const onAccent = ensureReadableColor(bg, accent, 4.5);
  return {
    "--vn-chrome-ink": ink,
    "--vn-chrome-accent": accent,
    "--vn-chrome-muted": muted,
    "--vn-chrome-button-ink": buttonInk,
    "--vn-chrome-on-accent": onAccent,
  };
}
