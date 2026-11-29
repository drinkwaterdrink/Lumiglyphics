import { describe, expect, test } from "bun:test";
import { isOccurrenceSuppressed, occurrenceCorrectionKey, type ReferenceOccurrenceCorrection } from "./reference-corrections.js";
import { advanceWorldLensCheckpoint, computeWorldLensChanges, type WorldLensChangeEvent } from "./world-lens-changes.js";
import { SpeechController, type SpeechAudioElement } from "../frontend/speech/controller.js";
import { DEFAULT_SPEECH_SETTINGS } from "../speech-config.js";

describe("Phase 6 · Reference occurrence corrections, World Lens changes, and speech audition", () => {
  test("occurrence corrections suppress only the exact (fingerprint, paragraph, occurrence, surface) anchor", () => {
    const corrections = new Map<string, ReferenceOccurrenceCorrection>();
    const first = { sourceFingerprint: "fp-1", paragraphIndex: 0, occurrenceIndex: 0, surfaceText: "Mira" };
    const second = { sourceFingerprint: "fp-1", paragraphIndex: 0, occurrenceIndex: 1, surfaceText: "Mira" };
    const otherSwipe = { sourceFingerprint: "fp-2", paragraphIndex: 0, occurrenceIndex: 0, surfaceText: "Mira" };

    corrections.set(occurrenceCorrectionKey(first), {
      anchor: first,
      kind: "hide",
      source: "user",
      updatedAt: "2026-11-29T00:00:00Z",
    });

    expect(isOccurrenceSuppressed(first, corrections)).toBe(true);
    expect(isOccurrenceSuppressed(second, corrections)).toBe(false);
    expect(isOccurrenceSuppressed(otherSwipe, corrections)).toBe(false);
  });

  test("World Lens changes respect reached passages, revision replacement, checkpoints, and swipe isolation", () => {
    const events: WorldLensChangeEvent[] = [
      { id: "e1", kind: "location", label: "Lantern Tavern", detail: "Warm hearth", paragraphIndex: 0, sourceFingerprint: "fp-1", revision: 1 },
      { id: "e1-v2", kind: "location", label: "Lantern Tavern", detail: "Dimmed lamps", paragraphIndex: 0, sourceFingerprint: "fp-1", revision: 2 },
      { id: "e2", kind: "outfit", label: "Mira", detail: "Cloak", paragraphIndex: 2, sourceFingerprint: "fp-1", revision: 1 },
    ];

    const firstOpen = computeWorldLensChanges(events, undefined, 1, "fp-1:1");
    expect(firstOpen).toHaveLength(1);
    expect(firstOpen[0]!.detail).toBe("Dimmed lamps");

    const checkpoint = advanceWorldLensCheckpoint("chat-1", "fp-1:1", 1, events);
    const secondOpen = computeWorldLensChanges(events, checkpoint, 2, "fp-1:1");
    expect(secondOpen).toHaveLength(1);
    expect(secondOpen[0]!.kind).toBe("outfit");

    const swipeSwitch = computeWorldLensChanges(events, checkpoint, 2, "fp-2:1");
    expect(swipeSwitch).toHaveLength(2);
  });

  test("SpeechController auditions plain vs directed with distinct outgoing scripts and cache identities", async () => {
    const synthesizedTexts: string[] = [];
    const deliveries: Array<{ script?: string; mode?: string; plainCached?: boolean; directedCached?: boolean }> = [];
    const fakeAudio = (): SpeechAudioElement => {
      const listeners = new Map<string, Set<() => void>>();
      return {
        src: "",
        volume: 1,
        currentTime: 0,
        duration: 1,
        paused: false,
        ended: false,
        play: async () => undefined,
        pause: () => undefined,
        addEventListener: (type, fn) => {
          const set = listeners.get(type) ?? new Set();
          set.add(fn);
          listeners.set(type, set);
        },
        removeEventListener: (type, fn) => {
          listeners.get(type)?.delete(fn);
        },
      };
    };

    const controller = new SpeechController({
      transport: {
        listProfiles: async () => [],
        listVoices: async () => [],
        getProfile: async () => ({
          id: "tts-1",
          name: "Gemini TTS",
          provider: "google",
          isDefault: true,
          model: "gemini-2.5-flash-tts",
          voice: "Aoede",
          updatedAt: "2026-11-29T00:00:00Z",
          parametersFingerprint: "p1",
        }),
        synthesize: async (input) => {
          synthesizedTexts.push(input.text);
          return new Blob(["audio"], { type: "audio/mpeg" });
        },
      },
      createAudio: fakeAudio,
      createObjectUrl: () => "blob:mock",
      revokeObjectUrl: () => undefined,
      onDelivery: (d) => {
        deliveries.push({
          ...(d.audition?.lastScript ? { script: d.audition.lastScript } : {}),
          ...(d.audition?.lastMode ? { mode: d.audition.lastMode } : {}),
          ...(d.audition ? { plainCached: d.audition.plainCached, directedCached: d.audition.directedCached } : {}),
        });
      },
    });

    controller.setActive(true);
    controller.setVisible(true);
    controller.setSettings({
      ...DEFAULT_SPEECH_SETTINGS,
      enabled: true,
      deliveryMode: "gemini-audio-tags",
      sceneAwareDelivery: true,
      narrator: { connectionId: "tts-1", voice: "Aoede" },
    });
    controller.setCursor({
      chatId: "chat-1",
      messageId: "msg-1",
      sourceFingerprint: "fp-1",
      paragraphIndex: 0,
      text: "She lowered her lantern.",
      paragraphSpeaker: "",
      turnSpeaker: "",
      speechDirection: { paragraphIndex: 0, anchor: "lantern.", event: "sigh" },
    }, { autoplay: false });

    await controller.playCurrent({ deliveryOverride: "plain" });
    await controller.playCurrent({ deliveryOverride: "directed" });
    await controller.playCurrent({ deliveryOverride: "plain" });

    expect(synthesizedTexts).toEqual([
      "She lowered her lantern.",
      "She lowered her lantern. [sighs]",
    ]);
    expect(deliveries.at(-1)?.mode).toBe("plain");
    expect(deliveries.at(-1)?.plainCached).toBe(true);
    expect(deliveries.at(-1)?.directedCached).toBe(true);
    controller.dispose();
  });
});
