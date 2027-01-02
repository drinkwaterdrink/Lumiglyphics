import { describe, expect, it } from "bun:test";
import { THEME_PALETTE_SPECS } from "./palette-tokens.js";
import {
  computeChromeContrastVars,
  contrastRatio,
  ensureReadableColor,
  extractHexFromCssValue,
  relativeLuminance,
} from "./chrome-contrast.js";

describe("chrome-contrast WCAG guard", () => {
  it("computes accurate luminance and contrast ratio bounds", () => {
    expect(relativeLuminance("#000000")).toBeCloseTo(0, 4);
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 4);
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
  });

  it("extracts hex literals from var() and gradient fallbacks", () => {
    expect(extractHexFromCssValue("var(--lumiverse-primary, #dcebad)")).toBe("#dcebad");
    expect(extractHexFromCssValue("linear-gradient(155deg, #14211c 0%, #081013 100%)")).toBe("#14211c");
    expect(extractHexFromCssValue("#fff")).toBe("#ffffff");
    expect(extractHexFromCssValue("transparent")).toBeNull();
  });

  it("repairs adversarial low-contrast pairs to >= 4.5:1", () => {
    const fixedDark = ensureReadableColor("#1a1a1a", "#111111", 4.5);
    expect(contrastRatio(fixedDark, "#111111")).toBeGreaterThanOrEqual(4.5);

    const fixedLight = ensureReadableColor("#eeeeee", "#ffffff", 4.5);
    expect(contrastRatio(fixedLight, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("guarantees >= 4.5:1 chrome ink and accent across every built-in theme preset", () => {
    for (const [id, spec] of Object.entries(THEME_PALETTE_SPECS)) {
      const bg = extractHexFromCssValue(spec.panel) ?? extractHexFromCssValue(spec.dialogueBg) ?? "#111a1e";
      const text = extractHexFromCssValue(spec.text) ?? "#eff4e9";
      const accent = extractHexFromCssValue(spec.accent) ?? "#dcebad";
      const muted = extractHexFromCssValue(spec.muted) ?? "#9cb5a8";
      const vars = computeChromeContrastVars(bg, text, accent, muted);
      expect(contrastRatio(vars["--vn-chrome-ink"]!, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(vars["--vn-chrome-accent"]!, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(vars["--vn-chrome-muted"]!, bg)).toBeGreaterThanOrEqual(4.5);
      expect(vars["--vn-chrome-on-accent"]).toBeTruthy();
      expect(id.length).toBeGreaterThan(0);
    }
  });
});
