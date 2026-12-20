import { describe, expect, test } from "bun:test";
import { normalizeConfig } from "../../config.js";
import {
  MAX_SETTINGS_IMPORT_BYTES,
  parseSettingsImport,
  prepareSettingsExport,
  serializeSettingsExport,
  utf8ByteLength,
} from "./transfer.js";

describe("Settings JSON Export & Import", () => {
  test("default share export omits provider parameters, connections, custom prompts, CSS, story overrides, and unknown fields", () => {
    const sentinel = "AUDIT_SENTINEL_SECRET_VALUE";
    const config = normalizeConfig({
      themePreset: "paper-novel",
      textScale: 1.25,
      imageConnectionId: `conn-${sentinel}`,
      parserConnectionId: `parser-${sentinel}`,
      imageModel: `model-${sentinel}`,
      imageParameters: { apiKey: sentinel, nested: { headers: [`Bearer ${sentinel}`] } },
      parserParameters: { token: sentinel },
      systemOneApiUrl: `https://example.invalid/${sentinel}`,
      audioDirectory: `audio/${sentinel}`,
      customCss: `/* ${sentinel} */`,
      displayRegexRules: `/${sentinel}/g => hidden`,
      ignoredTags: sentinel,
      customPlannerInstructions: `planner ${sentinel}`,
      referencePromptOverride: `ref ${sentinel}`,
      characterDnaPromptOverride: `dna ${sentinel}`,
      promptEngineerOverride: `eng ${sentinel}`,
      promptPrefix: `prefix ${sentinel}`,
      promptSuffix: `suffix ${sentinel}`,
      negativePrompt: `neg ${sentinel}`,
      originalCreationName: `orig ${sentinel}`,
      promptPresets: [{ id: "p1", name: sentinel, promptPrefix: sentinel, promptSuffix: "", negativePrompt: "" }],
      systemPromptProfiles: { p1: { name: sentinel, customPlannerInstructions: sentinel } },
      speech: {
        enabled: true,
        volume: 0.65,
        narrator: { connectionId: `voice-conn-${sentinel}`, voice: `voice-${sentinel}` },
        characters: { [`chat::c1::${sentinel}`]: { connectionId: sentinel, voice: sentinel } },
      },
      tooltips: {
        enabled: true,
        overrides: [{ chatId: "c1", kind: "npc", name: sentinel, suppressed: false, pinned: true, note: sentinel }],
      },
      readerPreferences: {
        layout: "image-first",
        stageCrops: { [`img-${sentinel}`]: { x: 50, y: 50, zoom: 1.5 } },
      },
    }) as ReturnType<typeof normalizeConfig> & { unknownFutureField?: string };
    config.unknownFutureField = sentinel;

    const prepared = prepareSettingsExport(config);
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.mode).toBe("share");
    expect(prepared.json).not.toContain(sentinel);
    expect(prepared.json).not.toContain("unknownFutureField");

    const parsedEnvelope = JSON.parse(prepared.json) as { schemaVersion: number; mode: string; omittedCategories?: string[] };
    expect(parsedEnvelope.schemaVersion).toBe(2);
    expect(parsedEnvelope.mode).toBe("share");
    expect(Array.isArray(parsedEnvelope.omittedCategories)).toBe(true);
  });

  test("private backup export round-trips non-secret custom fields while keeping export detached", () => {
    const config = normalizeConfig({
      themePreset: "paper-novel",
      customCss: ".vn-stage { opacity: 0.95; }",
      customPlannerInstructions: "Keep camera steady.",
      promptPrefix: "cinematic framing",
      speech: { enabled: true, narrator: { connectionId: "conn-1", voice: "alloy" } },
    });

    const prepared = prepareSettingsExport(config, { mode: "backup" });
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.mode).toBe("backup");

    config.customCss = "mutated-after-export";
    const parsed = parseSettingsImport(prepared.json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.mode).toBe("backup");
      expect(parsed.config.themePreset).toBe("paper-novel");
      expect(parsed.config.customCss).toBe(".vn-stage { opacity: 0.95; }");
      expect(parsed.config.customPlannerInstructions).toBe("Keep camera steady.");
      expect(parsed.config.promptPrefix).toBe("cinematic framing");
      expect(parsed.config.speech.narrator).toEqual({ connectionId: "conn-1", voice: "alloy" });
    }
  });

  test("partial share import merges supplied allowlisted fields without resetting unspecified settings or nested siblings", () => {
    const existing = normalizeConfig({
      themePreset: "lumiverse",
      textScale: 1.5,
      customCss: ".keep-me { color: red; }",
      imageParameters: { customParam: "keep-local" },
      speech: {
        enabled: false,
        volume: 0.4,
        narrator: { connectionId: "local-tts", voice: "narrator-1" },
      },
      tooltips: {
        enabled: false,
        overrides: [{ chatId: "c1", kind: "npc", name: "Mira", suppressed: false, pinned: true, note: "local note" }],
      },
      readerPreferences: {
        layout: "overlay",
        stageCrops: { "turn-1": { x: 25, y: 75, zoom: 1.2 } },
      },
    });

    const shareJson = serializeSettingsExport(
      normalizeConfig({
        themePreset: "paper-novel",
        speech: { enabled: true },
        readerPreferences: { layout: "image-first" },
      }),
      "share",
    );

    const parsed = parseSettingsImport(shareJson, existing);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.config.themePreset).toBe("paper-novel");
    expect(parsed.config.customCss).toBe(".keep-me { color: red; }");
    expect(parsed.config.imageParameters).toEqual({ customParam: "keep-local" });
    expect(parsed.config.speech.enabled).toBe(true);
    expect(parsed.config.speech.narrator).toEqual({ connectionId: "local-tts", voice: "narrator-1" });
    expect(parsed.config.tooltips.overrides.length).toBe(1);
    expect(parsed.config.readerPreferences.layout).toBe("image-first");
    expect(parsed.config.readerPreferences.stageCrops).toEqual({ "turn-1": { x: 25, y: 75, zoom: 1.2 } });
  });

  test("enforces exact 256 KiB UTF-8 byte boundary across export and import for ASCII and multibyte text", () => {
    const buildPayloadAtExactBytes = (targetBytes: number, multibyte: boolean): string => {
      const unit = multibyte ? "\u{1F327}" : "a"; // 4 UTF-8 bytes vs 1 UTF-8 byte
      const unitBytes = utf8ByteLength(unit);
      const base = JSON.stringify({ themePreset: "lumiverse", customCss: "" });
      const baseBytes = utf8ByteLength(base);
      const needed = targetBytes - baseBytes;
      const count = Math.floor(needed / unitBytes);
      const pad = "b".repeat(needed - count * unitBytes);
      return JSON.stringify({ themePreset: "lumiverse", customCss: unit.repeat(count) + pad });
    };

    for (const multibyte of [false, true]) {
      const atMinusOne = buildPayloadAtExactBytes(MAX_SETTINGS_IMPORT_BYTES - 1, multibyte);
      const atExact = buildPayloadAtExactBytes(MAX_SETTINGS_IMPORT_BYTES, multibyte);
      const atPlusOne = buildPayloadAtExactBytes(MAX_SETTINGS_IMPORT_BYTES + 1, multibyte);

      expect(utf8ByteLength(atMinusOne)).toBe(MAX_SETTINGS_IMPORT_BYTES - 1);
      expect(utf8ByteLength(atExact)).toBe(MAX_SETTINGS_IMPORT_BYTES);
      expect(utf8ByteLength(atPlusOne)).toBe(MAX_SETTINGS_IMPORT_BYTES + 1);

      expect(parseSettingsImport(atMinusOne).ok).toBe(true);
      expect(parseSettingsImport(atExact).ok).toBe(true);
      expect(parseSettingsImport(atPlusOne).ok).toBe(false);
    }

    // Export blocker must reject multibyte backup > 256 KiB before creating download
    const oversizedConfig = normalizeConfig({ customCss: "\u{1F327}".repeat(95_000) });
    const exportResult = prepareSettingsExport(oversizedConfig, { mode: "backup" });
    expect(exportResult.ok).toBe(false);
    if (!exportResult.ok) {
      expect(exportResult.bytes).toBeGreaterThan(MAX_SETTINGS_IMPORT_BYTES);
      expect(exportResult.error).toContain("262,144");
    }
  });

  test("accepts legacy schemaVersion 1 and raw config objects, and rejects corrupt/unsupported inputs without echoing secrets", () => {
    const legacyV1 = JSON.stringify({
      schemaVersion: 1,
      exportedAt: "2026-01-01T00:00:00.000Z",
      config: normalizeConfig({ themePreset: "paper-novel", textScale: 1.4 }),
    });
    const parsedV1 = parseSettingsImport(legacyV1);
    expect(parsedV1.ok).toBe(true);
    if (parsedV1.ok) {
      expect(parsedV1.schemaVersion).toBe(1);
      expect(parsedV1.config.themePreset).toBe("paper-novel");
      expect(parsedV1.config.textScale).toBe(1.4);
    }

    const raw = parseSettingsImport(JSON.stringify({ themePreset: "unknown-id", textScale: 99 }));
    expect(raw.ok).toBe(true);
    if (raw.ok) {
      expect(raw.config.themePreset).toBe("lumiverse");
      expect(raw.config.textScale).toBeLessThanOrEqual(2);
    }

    const secret = "SECRET_SHOULD_NOT_APPEAR_IN_ERROR";
    const badVersion = parseSettingsImport(JSON.stringify({ schemaVersion: 99, config: { apiKey: secret } }));
    expect(badVersion.ok).toBe(false);
    if (!badVersion.ok) expect(badVersion.error).not.toContain(secret);

    const badMode = parseSettingsImport(JSON.stringify({ schemaVersion: 2, mode: "invalid", config: { apiKey: secret } }));
    expect(badMode.ok).toBe(false);
    if (!badMode.ok) expect(badMode.error).not.toContain(secret);

    const badJson = parseSettingsImport(`{bad ${secret}`);
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.error).not.toContain(secret);

    expect(parseSettingsImport("   ").ok).toBe(false);
    expect(parseSettingsImport("[]").ok).toBe(false);
    expect(parseSettingsImport(JSON.stringify({ schemaVersion: 1, config: "not-an-object" })).ok).toBe(false);
  });
});
