const FALLBACK_LOCATIONS = new Set([
  "the current setting",
  "current setting",
  "same setting",
  "same location",
  "same as before",
  "same",
  "unspecified",
  "unknown"
]);

export function isGenericLocation(loc: string | null | undefined): boolean {
  if (!loc || !loc.trim()) return true;
  return FALLBACK_LOCATIONS.has(loc.trim().toLowerCase().replace(/\.+$/, ""));
}
