import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizeConfig, DEFAULT_CONFIG } from "./config.js";
import { SETTINGS_FIELD_PAGES, SETTINGS_PAGES } from "./frontend/settings/routes.js";

const rootDir = resolve(import.meta.dir, "..");
const read = (relPath: string): string => readFileSync(resolve(rootDir, relPath), "utf8");

describe("Phase 6 consolidation parity & cost-class guarantees", () => {
  test("Library -> Studio scoped routing falls back to read-only History with an explicit reason for missing jobs", () => {
    const studioSrc = read("src/frontend/image-review/studio.ts");
    const hostControllerSrc = read("src/frontend/host/controller.ts");

    expect(studioSrc).toContain("openPicture(jobId: string, options?: { versionId?: string; imageId?: string }): boolean");
    expect(studioSrc).toContain("if (!asset) return false;");
    expect(hostControllerSrc).toContain("This picture's live job is no longer active on the current reply. Saved details remain readable here.");
  });

  test("Quick Director -> Studio preserves unsaved prompt drafts instead of silently overwriting them", () => {
    const studioSrc = read("src/frontend/image-review/studio.ts");
    expect(studioSrc).toContain("if (this.hasDraftForPicture(request.jobId))");
    expect(studioSrc).toContain("You have an unsaved prompt draft for this picture. Apply or discard it before using Quick Director.");
  });

  test("Recovery labels never misrepresent writer-backed fit as local and disclose story-reader token cost", () => {
    const studioSrc = read("src/frontend/image-review/studio.ts");
    expect(studioSrc).not.toContain("Fit locally");
    expect(studioSrc).toContain("Compresses the current edited draft while preserving named subjects and their appearance facts. Uses story-reader text tokens; generation still requires approval.");
  });

  test("Settings and Quick Tuner share normalizeReaderPreferences and preserve drafts on external navigation", () => {
    const quickTunerSrc = read("src/frontend/stage/quick-tuner.ts");
    const hostControllerSrc = read("src/frontend/host/controller.ts");

    expect(quickTunerSrc).toContain("normalizeReaderPreferences");
    expect(hostControllerSrc).toContain("settingsPanel?.openDestination({ field }, { preserveDraft: true, fromExternalTool: true })");
  });

  test("Unified Director destination owns Story and Picture direction routes for all director config keys", () => {
    const fieldPages: Record<string, string> = SETTINGS_FIELD_PAGES;
    expect(SETTINGS_PAGES.some((page) => page.id === "director")).toBe(true);
    expect(fieldPages.narrativeDirectorEnabled).toBe("director");
    expect(fieldPages.narrativeDirectorMode).toBe("director");
    expect(fieldPages.imageFramingDirector).toBe("director");
    expect(fieldPages.narrativeDirectorPromptOverride).toBe("context");
    expect(fieldPages.framingDirectorPromptOverride).toBe("context");

    const clean = normalizeConfig({});
    expect(clean.imageFramingDirector).toBe(true);
    expect(DEFAULT_CONFIG.imageFramingDirector).toBe(true);
    expect(normalizeConfig({ imageFramingDirector: false }).imageFramingDirector).toBe(false);
  });
});
