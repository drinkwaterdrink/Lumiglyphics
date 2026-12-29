import { describe, expect, it } from "bun:test";
import { THEME_PRESET_IDS } from "../../config.js";
import {
  buildFallbackScenerySvg,
  defaultFallbackSceneryForTheme,
  fallbackSceneryDataUrl,
  normalizeFallbackScenery,
} from "./fallback-scenery.js";

describe("fallback-scenery", () => {
  it("normalizes unknown values to auto", () => {
    expect(normalizeFallbackScenery("celestial")).toBe("celestial");
    expect(normalizeFallbackScenery("none")).toBe("none");
    expect(normalizeFallbackScenery("invalid-pattern")).toBe("auto");
  });

  it("maps every theme preset cleanly under auto mode", () => {
    for (const preset of THEME_PRESET_IDS) {
      const id = defaultFallbackSceneryForTheme(preset);
      const url = fallbackSceneryDataUrl("auto", "#a8c7b8", preset);
      expect(id).not.toBe("auto");
      expect(url.startsWith('url("data:image/svg+xml,')).toBe(true);
    }
  });

  it("returns empty string when mode is none", () => {
    expect(fallbackSceneryDataUrl("none", "#ffffff", "lumiverse")).toBe("");
  });

  it("sanitizes tint colors and never emits scripts, handlers, or external URLs", () => {
    const svg = buildFallbackScenerySvg("celestial", 'red"><script>alert(1)</script>');
    expect(svg).not.toContain("<script");
    expect(svg).not.toContain("alert(");
    const withoutXmlns = svg.replace('xmlns="http://www.w3.org/2000/svg"', "");
    expect(withoutXmlns).not.toContain("http://");
    expect(withoutXmlns).not.toContain("https://");
    expect(svg).toContain("#a8c7b8");
  });
});
