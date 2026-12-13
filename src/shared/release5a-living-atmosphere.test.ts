import { describe, expect, test } from "bun:test";
import { normalizeReaderPreferences } from "./reader-preferences.js";
import { resolveLivingAtmosphere } from "./scene-atmosphere.js";

describe("Release 5A: Unified Living Atmosphere Engine", () => {
  test("livingAtmosphereEnabled defaults off and round-trips when toggled", () => {
    expect(normalizeReaderPreferences({}).livingAtmosphereEnabled).toBeUndefined();
    expect(normalizeReaderPreferences({ livingAtmosphereEnabled: true }).livingAtmosphereEnabled).toBe(true);
    expect(normalizeReaderPreferences({ livingAtmosphereEnabled: false }).livingAtmosphereEnabled).toBe(false);
  });

  test("resolves unified lighting, particle overlay, and audio for outdoor sunset, midnight, and storm", () => {
    const sunset = resolveLivingAtmosphere({
      snapshot: { timeOfDay: "sunset", weather: "clear sky" },
      location: "Cliffside Overlook",
    });
    expect(sunset).toEqual({
      lightingMood: "warm_amber",
      ambientEffect: "sunbeams",
      audioCue: "clear sky",
      indoor: false,
    });

    const midnight = resolveLivingAtmosphere({
      snapshot: { timeOfDay: "midnight" },
      location: "Observatory Terrace",
    });
    expect(midnight).toEqual({
      lightingMood: "nocturne",
      ambientEffect: "starfield",
      audioCue: "night",
      indoor: false,
    });

    const storm = resolveLivingAtmosphere({
      snapshot: { timeOfDay: "evening", weather: "heavy rain" },
      location: "Harbor Pier",
    });
    expect(storm).toEqual({
      lightingMood: "cold_mist",
      ambientEffect: "heavy_rain",
      audioCue: "heavy_rain",
      indoor: false,
    });
  });

  test("protects indoor spaces from outdoor rain particles while keeping muffled audio and mood lighting", () => {
    const indoorStorm = resolveLivingAtmosphere({
      snapshot: { timeOfDay: "night", weather: "heavy rain", indoor: true },
      location: "Wooden Cabin",
    });
    expect(indoorStorm).toEqual({
      lightingMood: "cold_mist",
      ambientEffect: null,
      audioCue: "heavy_rain",
      indoor: true,
    });
  });

  test("explicit ambient cues override weather defaults", () => {
    const hearth = resolveLivingAtmosphere({
      snapshot: { timeOfDay: "night", weather: "snow" },
      explicitAmbient: "embers",
      location: "Tavern Hearth",
    });
    expect(hearth).toEqual({
      lightingMood: "warm_amber",
      ambientEffect: "embers",
      audioCue: "embers",
      indoor: true,
    });

    const neon = resolveLivingAtmosphere({
      snapshot: { timeOfDay: "night" },
      explicitAmbient: "neon_haze",
      location: "Alleyway",
    });
    expect(neon).toEqual({
      lightingMood: "neon_violet",
      ambientEffect: "neon_haze",
      audioCue: "neon_haze",
      indoor: false,
    });
  });
});
