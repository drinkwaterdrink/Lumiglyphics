import { normalizeConfig, type VisualNovelConfig } from "../../config.js";

export const MAX_SETTINGS_IMPORT_BYTES = 256 * 1024;

export function serializeSettingsExport(config: VisualNovelConfig): string {
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      config: normalizeConfig(config),
    },
    null,
    2,
  );
}

export function parseSettingsImport(
  rawJson: string,
): { ok: true; config: VisualNovelConfig } | { ok: false; error: string } {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { ok: false, error: "Settings file is empty." };
  }
  if (rawJson.length > MAX_SETTINGS_IMPORT_BYTES) {
    return { ok: false, error: "Settings file exceeds the 256 KB import limit." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: "Settings file is not valid JSON." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Settings JSON must be an object." };
  }
  const obj = parsed as Record<string, unknown>;
  let candidate: unknown = obj;
  if ("config" in obj) {
    if ("schemaVersion" in obj && obj.schemaVersion !== 1) {
      return { ok: false, error: `Unsupported settings export schema version: ${String(obj.schemaVersion)}.` };
    }
    if (!obj.config || typeof obj.config !== "object" || Array.isArray(obj.config)) {
      return { ok: false, error: "Settings export is missing a valid config object." };
    }
    candidate = obj.config;
  }
  return { ok: true, config: normalizeConfig(candidate) };
}
