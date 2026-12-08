import { describe, expect, test } from "bun:test";
import { normalizeConfig } from "../../config.js";
import { MAX_SETTINGS_IMPORT_BYTES, parseSettingsImport, serializeSettingsExport } from "./transfer.js";

describe("Settings JSON Export & Import", () => {
  test("round-trips valid VisualNovelConfig through export and import", () => {
    const config = normalizeConfig({
      themePreset: "paper-novel",
      textScale: 1.25,
      speech: { enabled: true },
    });
    const json = serializeSettingsExport(config);
    const parsed = parseSettingsImport(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.config.themePreset).toBe("paper-novel");
      expect(parsed.config.textScale).toBe(1.25);
      expect(parsed.config.speech.enabled).toBe(true);
    }
  });

  test("accepts raw config objects and clamps out-of-range fields via normalizeConfig", () => {
    const parsed = parseSettingsImport(JSON.stringify({ themePreset: "unknown-id", textScale: 99 }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.config.themePreset).toBe("lumiverse");
      expect(parsed.config.textScale).toBeLessThanOrEqual(2);
    }
  });

  test("rejects empty, oversize, malformed JSON, non-object, and unsupported schemaVersion", () => {
    expect(parseSettingsImport("   ").ok).toBe(false);
    expect(parseSettingsImport("x".repeat(MAX_SETTINGS_IMPORT_BYTES + 1)).ok).toBe(false);
    expect(parseSettingsImport("{bad json").ok).toBe(false);
    expect(parseSettingsImport("[]").ok).toBe(false);
    expect(parseSettingsImport(JSON.stringify({ schemaVersion: 99, config: {} })).ok).toBe(false);
    expect(parseSettingsImport(JSON.stringify({ schemaVersion: 1, config: "not-an-object" })).ok).toBe(false);
  });
});
