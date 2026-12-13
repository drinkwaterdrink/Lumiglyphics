import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

describe("Build optimization & ImageStudio timer cleanup", () => {
  test("scripts/build.ts strips non-English Zod locales cross-platform and compacts Aperture/Settings/Studio/Dossier CSS", () => {
    const buildSrc = readFileSync("scripts/build.ts", "utf8");
    expect(buildSrc).toContain(String.raw`[\\/]zod[\\/]v4[\\/]locales[\\/]`);
    expect(buildSrc).toContain("aperture");
    expect(buildSrc).toContain("studio-styles");
    expect(buildSrc).toContain("controls-css");
    expect(buildSrc).toContain("workspace-css");
    expect(buildSrc).toContain("dossier-css");
  });

  test("ImageStudio tracks and clears focusOutTimer and modelStatusTimer in destroy()", () => {
    const studioSrc = readFileSync("src/frontend/image-review/studio.ts", "utf8");
    expect(studioSrc).toContain("private focusOutTimer:");
    expect(studioSrc).toContain("private modelStatusTimer:");
    expect(studioSrc).toContain("clearTimeout(this.focusOutTimer)");
    expect(studioSrc).toContain("clearTimeout(this.modelStatusTimer)");
  });
});
