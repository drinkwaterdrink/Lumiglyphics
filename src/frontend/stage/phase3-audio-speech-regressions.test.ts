import { describe, expect, it } from "bun:test";
import { autoCastVoicesForCast, characterOverrideKey } from "../speech/voice-resolution.js";
import { TypewriterAudioSynthesizer } from "./typewriter-audio.js";
import { AmbientSynth } from "./ambient-synth.js";
import { AudioEngine } from "./audio-engine.js";
import { anchorBounds } from "../../shared/speech-direction.js";
import { SpeechController } from "../speech/controller.js";
import type { TtsTransport } from "../speech/transport.js";
import { DEFAULT_SPEECH_SETTINGS } from "../../speech-config.js";

describe("Phase 3 Audio & Speech/TTS Regressions", () => {
  it("autoCastVoicesForCast respects existing chat::chatId::character overrides", () => {
    const existingKey = characterOverrideKey("chat-42", "Mira");
    const result = autoCastVoicesForCast({
      chatId: "chat-42",
      cast: [
        { name: "Mira", gender: "female" },
        { name: "Kael", gender: "male" },
      ],
      availableVoices: [
        { connectionId: "tts-1", voiceId: "Aoede", gender: "female" },
        { connectionId: "tts-1", voiceId: "Fenrir", gender: "male" },
      ],
      existingOverrides: {
        [existingKey]: { connectionId: "tts-1", voice: "Aoede" },
      },
    });

    expect(result.assignedCount).toBe(1);
    expect(result.assignments).toEqual([{ name: "Kael", connectionId: "tts-1", voice: "Fenrir" }]);
  });

  it("TypewriterAudioSynthesizer.destroy() does not close a shared AudioContext", () => {
    let closedCount = 0;
    const sharedCtx = {
      state: "running",
      sampleRate: 44100,
      currentTime: 0,
      close: async () => {
        closedCount += 1;
      },
    } as unknown as AudioContext;

    const synth = new TypewriterAudioSynthesizer();
    synth.setSharedContext(sharedCtx);
    synth.destroy();
    expect(closedCount).toBe(0);
  });

  it("TypewriterAudioSynthesizer.destroy() closes a self-owned AudioContext", () => {
    let closedCount = 0;
    const origWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      AudioContext: class {
        state = "running";
        sampleRate = 44100;
        currentTime = 0;
        destination = {};
        createBuffer() {
          return { getChannelData: () => new Float32Array(128) };
        }
        createBufferSource() {
          return { buffer: null, connect() {}, start() {}, stop() {} };
        }
        createBiquadFilter() {
          return { type: "bandpass", frequency: { setValueAtTime() {} }, Q: { setValueAtTime() {} }, connect() {} };
        }
        createGain() {
          return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
        }
        close() {
          closedCount += 1;
          return Promise.resolve();
        }
      },
    };
    try {
      const synth = new TypewriterAudioSynthesizer();
      synth.setMode("click");
      synth.play();
      synth.destroy();
      expect(closedCount).toBe(1);
    } finally {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  });

  it("AmbientSynth foley routes through foleyBus/duckGain decoupled from masterGain", () => {
    const connections: Array<[string, string]> = [];
    let gainCounter = 0;
    let filterCounter = 0;
    let oscCounter = 0;

    const makeGain = (label?: string) => {
      const id = label ?? `gain-${++gainCounter}`;
      return {
        id,
        gain: { value: 1, setValueAtTime() {}, setTargetAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} },
        connect(target: { id?: string }) {
          connections.push([id, target.id ?? "dest"]);
        },
        disconnect() {},
      };
    };

    const g = globalThis as unknown as { AudioContext?: unknown };
    const prevAudioContext = g.AudioContext;
    g.AudioContext = class {
      state = "running";
      sampleRate = 44100;
      currentTime = 0;
      destination = { id: "destination" };
      createGain() {
        return makeGain();
      }
      createBiquadFilter() {
        const id = `filter-${++filterCounter}`;
        return {
          id,
          type: "lowpass",
          frequency: { value: 1000, setValueAtTime() {}, setTargetAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} },
          Q: { setValueAtTime() {} },
          connect(target: { id?: string }) {
            connections.push([id, target.id ?? "dest"]);
          },
          disconnect() {},
        };
      }
      createOscillator() {
        const id = `osc-${++oscCounter}`;
        return {
          id,
          type: "sine",
          frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} },
          connect(target: { id?: string }) {
            connections.push([id, target.id ?? "dest"]);
          },
          start() {},
          stop() {},
          disconnect() {},
        };
      }
      createBuffer() {
        return { getChannelData: () => new Float32Array(4410) };
      }
      createBufferSource() {
        const id = "buf-src";
        return {
          id,
          buffer: null,
          connect(target: { id?: string }) {
            connections.push([id, target.id ?? "dest"]);
          },
          start() {},
          stop() {},
          disconnect() {},
        };
      }
      close() {
        return Promise.resolve();
      }
    };

    try {
      const synth = new AmbientSynth();
      synth.playFoley("bond_chime", 0.8);
      // Gain nodes in ensureContext: gain-1=indoorBus, gain-2=foleyBus, gain-3=duckGain, gain-4=masterGain
      expect(connections).toContainEqual(["gain-2", "gain-3"]);
      expect(connections).toContainEqual(["gain-3", "destination"]);
      // bond_chime oscillators should connect to their envelope gain -> gain-2 (foleyBus), NOT destination directly
      expect(connections).toContainEqual(["gain-5", "gain-2"]);
      expect(connections.some(([from, to]) => from === "gain-5" && to === "destination")).toBe(false);
      synth.dispose();
    } finally {
      g.AudioContext = prevAudioContext;
    }
  });

  it("SpeechController revokes extraUrls on cache eviction and clearCache", async () => {
    let urlCounter = 0;
    const revoked: string[] = [];
    const transport: TtsTransport = {
      listProfiles: async () => [],
      listVoices: async () => [],
      getProfile: async () => ({
        id: "tts-1",
        name: "TTS",
        provider: "openai",
        isDefault: true,
        connectionId: "tts-1",
        updatedAt: "1",
        model: "tts-1",
        voice: "alloy",
        parametersFingerprint: "fp",
      }),
      synthesize: async () => new Blob(["chunk"], { type: "audio/wav" }),
    };

    const controller = new SpeechController({
      transport,
      createObjectUrl: () => `blob:test-${++urlCounter}`,
      revokeObjectUrl: (url) => {
        revoked.push(url);
      },
      createAudio: () => {
        const el = {
          src: "",
          playbackRate: 1,
          preload: "auto",
          currentTime: 0,
          duration: 1,
          addEventListener() {},
          removeEventListener() {},
          play: async () => {},
          pause() {},
        };
        return el as unknown as HTMLAudioElement;
      },
    });
    controller.setSettings({
      ...DEFAULT_SPEECH_SETTINGS,
      enabled: true,
      narrator: { connectionId: "tts-1", voice: "alloy" },
    });

    // Directly test multi-chunk cache via long text (>2000 chars) and dispose
    const longText = "Sentence one with enough characters to force chunking. ".repeat(60);
    controller.setActive(true);
    controller.setVisible(true);
    controller.setCursor({
      chatId: "chat-1",
      messageId: "1",
      swipeId: 0,
      sourceFingerprint: "fp-1",
      paragraphIndex: 0,
      paragraphSpeaker: "",
      turnSpeaker: "Narrator",
      text: longText,
    });
    await controller.playCurrent();
    expect(urlCounter).toBeGreaterThan(1);
    controller.dispose();
    expect(revoked.length).toBe(urlCounter);
  });

  it("AudioEngine schedules one-shot autoplay unlock on play() rejection and cleans up on destroy()", async () => {
    const listeners = new Map<string, Set<() => void>>();
    const origWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      addEventListener(type: string, fn: () => void) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: () => void) {
        listeners.get(type)?.delete(fn);
      },
    };
    try {
      let playCalls = 0;
      let paused = true;
      const engine = new AudioEngine({
        crossfadeDuration: 0,
        audioFactory: (src) => ({
          src,
          volume: 1,
          loop: false,
          get paused() {
            return paused;
          },
          currentTime: 0,
          play() {
            playCalls += 1;
            if (playCalls === 1) return Promise.reject(new Error("NotAllowedError"));
            paused = false;
            return Promise.resolve();
          },
          pause() {
            paused = true;
          },
          addEventListener() {},
          removeEventListener() {},
        }),
      });
      engine.playBgm("theme.mp3");
      await Promise.resolve();
      expect(playCalls).toBe(1);
      expect(listeners.get("pointerdown")?.size).toBe(1);
      expect(listeners.get("keydown")?.size).toBe(1);

      for (const fn of [...(listeners.get("pointerdown") ?? [])]) fn();
      await Promise.resolve();
      expect(playCalls).toBe(2);
      expect(listeners.get("pointerdown")?.size).toBe(0);
      expect(listeners.get("keydown")?.size).toBe(0);

      engine.destroy();
    } finally {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  });

  it("anchorBounds resolves curly quotes, em-dashes, and normalized whitespace for speech tag placement", () => {
    const text = "“Wait\u2014don’t move,”   she whispered.";
    const bounds = anchorBounds(text, `"Wait-don't move," she whispered.`);
    expect(bounds).not.toBeNull();
    expect(bounds!.start).toBe(0);
    expect(bounds!.end).toBe(text.length);
  });
});
