import { describe, expect, test } from "bun:test";
import { DEFAULT_CONFIG } from "../../config.js";
import { DEFAULT_SPEECH_SETTINGS, type SpeechSettings } from "../../speech-config.js";
import { extractTurnLoreAsync } from "../../backend/runtime/planner.js";
import { normalizeSpeechDirections, applySpeechDirections, anchorBounds } from "../../shared/speech-direction.js";
import { formatSpeechDelivery } from "./delivery.js";
import { SpeechController, type SpeechAudioElement, type SpeechCursor } from "./controller.js";
import type { TtsProfileSnapshot, TtsTransport } from "./transport.js";

function makeSettings(overrides: Partial<SpeechSettings> = {}): SpeechSettings {
  return {
    ...DEFAULT_SPEECH_SETTINGS,
    enabled: true,
    deliveryMode: "gemini-audio-tags",
    sceneAwareDelivery: true,
    narrator: { connectionId: "conn-1", voice: "Aoede" },
    characterDefault: { connectionId: "conn-1", voice: "Puck" },
    ...overrides,
  };
}

function fakeControllerRig(model: string, settingsOverrides: Partial<SpeechSettings> = {}) {
  const requests: Array<{ text: string }> = [];
  const snapshot: TtsProfileSnapshot = {
    id: "conn-1",
    name: "conn-1",
    provider: "openrouter_tts",
    model,
    voice: "Aoede",
    isDefault: true,
    updatedAt: "2026-12-06T00:00:00Z",
    parametersFingerprint: "fp-1",
  };
  const transport: TtsTransport = {
    async listProfiles() { return [snapshot]; },
    async listVoices() { return []; },
    async getProfile() { return snapshot; },
    async synthesize(input) {
      requests.push({ text: input.text });
      return new Blob([new Uint8Array([1, 2, 3])], { type: "audio/mpeg" });
    },
  };
  const audio: SpeechAudioElement = {
    src: "",
    volume: 1,
    currentTime: 0,
    duration: 5,
    paused: true,
    ended: false,
    async play() { this.paused = false; },
    pause() { this.paused = true; },
    addEventListener() {},
    removeEventListener() {},
  };
  const controller = new SpeechController({
    transport,
    createAudio: () => audio,
    createObjectUrl: () => "blob:mock",
    revokeObjectUrl: () => {},
  });
  controller.setActive(true);
  controller.setVisible(true);
  controller.setSettings(makeSettings(settingsOverrides));
  return { controller, requests };
}

describe("Gemini TTS Tagging Deep Playtest Suite", () => {
  test("1. Sidecar places delivery modifiers BEFORE the clause and reactions AFTER", () => {
    const paragraphs = [
      { index: 0, text: "Stay quiet, they're right outside the door." },
    ];
    const cues = normalizeSpeechDirections([
      { paragraphIndex: 0, anchor: "Stay quiet,", event: "whispers", position: "before" },
      { paragraphIndex: 0, anchor: "outside the door.", event: "gasp", position: "after" },
    ], paragraphs);

    expect(cues).toHaveLength(2);
    const gemini25 = formatSpeechDelivery(paragraphs[0]!.text, paragraphs[0]!.text, makeSettings(), "gemini-2.5-flash-tts", cues);
    expect(gemini25.text).toBe("[whispers] Stay quiet, they're right outside the door. [gasp]");

    const gemini38 = formatSpeechDelivery(paragraphs[0]!.text, paragraphs[0]!.text, makeSettings(), "gemini-3.8-flash-tts", cues);
    expect(gemini38.text).toBe("<whispers> Stay quiet, they're right outside the door. <gasp>");
  });

  test("2. Fuzzy anchor matching handles curly quotes, em-dashes, and extra whitespace from sidecar", () => {
    const text = "“I didn’t mean it—truly,” she murmured.";
    const paragraphs = [{ index: 0, text }];
    const cues = normalizeSpeechDirections([
      { paragraphIndex: 0, anchor: '"I didn’t mean it-truly,"', event: "trembling", position: "before" },
    ], paragraphs);
    expect(cues).toHaveLength(1);
    const res = formatSpeechDelivery(text, text, makeSettings(), "gemini-2.5-pro-tts", cues);
    expect(res.text).toBe("[trembling] “I didn’t mean it—truly,” she murmured.");
  });

  test("3. Supports 2-character short emotional anchors like 'No.' and 'Oh!'", () => {
    const text = "No. You cannot go down there alone.";
    const cues = normalizeSpeechDirections([
      { paragraphIndex: 0, anchor: "No.", event: "panicked", position: "before" },
    ], [{ index: 0, text }]);
    expect(cues).toHaveLength(1);
    const res38 = formatSpeechDelivery(text, text, makeSettings(), "gemini-3.8-flash-tts", cues);
    expect(res38.text).toBe("<gasp> No. You cannot go down there alone.");
    const res31 = formatSpeechDelivery(text, text, makeSettings(), "gemini-3.1-flash-tts", cues);
    expect(res31.text).toBe("[panicked] No. You cannot go down there alone.");
  });

  test("4. Rejects overlapping cues on the same span and caps at 2 cues per paragraph", () => {
    const text = "Wait a second, listen to me! Look over there now!";
    const cues = normalizeSpeechDirections([
      { paragraphIndex: 0, anchor: "Wait a second,", event: "short pause", position: "after" },
      { paragraphIndex: 0, anchor: "Wait a second, listen", event: "urgent", position: "before" }, // overlaps 1st
      { paragraphIndex: 0, anchor: "listen to me!", event: "shout", position: "before" },
      { paragraphIndex: 0, anchor: "Look over there now!", event: "gasp", position: "after" }, // 3rd cue dropped
    ], [{ index: 0, text }]);
    expect(cues).toHaveLength(2);
    expect(cues.map(c => c.event)).toEqual(["short pause", "shout"]);
  });

  test("5. Rejects ambiguous repeated anchors and partial-word boundary matches", () => {
    const text = "run! He screamed, run away from the cellar!";
    expect(anchorBounds(text, "run")).toBeNull();
    expect(anchorBounds("The darkroom door opened.", "dark")).toBeNull();
    const cues = normalizeSpeechDirections([
      { paragraphIndex: 0, anchor: "dark", event: "whispers" },
    ], [{ index: 0, text: "The darkroom door opened." }]);
    expect(cues).toHaveLength(0);
  });

  test("6. Rejects hallucinated/unsupported events while preserving valid expressive modifiers", () => {
    const text = "Oh, brilliant plan, truly inspired.";
    const cues = normalizeSpeechDirections([
      { paragraphIndex: 0, anchor: "Oh, brilliant plan,", event: "door_slam" },
      { paragraphIndex: 0, anchor: "truly inspired.", event: "sarcastic", position: "before" },
    ], [{ index: 0, text }]);
    expect(cues).toHaveLength(1);
    expect(cues[0]!.event).toBe("sarcastic");
    const res = formatSpeechDelivery(text, text, makeSettings(), "gemini-2.5-flash-tts", cues);
    expect(res.text).toBe("Oh, brilliant plan, [sarcastic] truly inspired.");
  });

  test("7. End-to-end SpeechController: alternating speakers do NOT spam <breath> across consecutive messages", async () => {
    const { controller, requests } = fakeControllerRig("gemini-3.8-flash-tts");
    const turns: SpeechCursor[] = [
      { chatId: "c1", messageId: "m1", sourceFingerprint: "fp1", paragraphIndex: 0, text: "The rain hammered the glass.", paragraphSpeaker: "", turnSpeaker: "Thorne" },
      { chatId: "c1", messageId: "m1", sourceFingerprint: "fp1", paragraphIndex: 1, text: "Sit down and warm your hands.", paragraphSpeaker: "Thorne", turnSpeaker: "Thorne" },
      { chatId: "c1", messageId: "m1", sourceFingerprint: "fp1", paragraphIndex: 2, text: "He slid the cup across the table.", paragraphSpeaker: "", turnSpeaker: "Thorne" },
    ];
    for (const c of turns) {
      controller.setCursor(c);
      await controller.playCurrent();
    }
    expect(requests.map(r => r.text)).toEqual([
      "The rain hammered the glass.",
      "Sit down and warm your hands.",
      "He slid the cup across the table.",
    ]);
    expect(requests.some(r => r.text.includes("<breath>"))).toBe(false);
    controller.dispose();
  });

  test("8. End-to-end SpeechController: sidecar multi-cue direction flows cleanly to Gemini 2.5 and 3.8", async () => {
    const text = "Don't move a muscle. It's right behind you.";
    const cues = normalizeSpeechDirections([
      { paragraphIndex: 0, anchor: "Don't move a muscle.", event: "softly", position: "before" },
      { paragraphIndex: 0, anchor: "It's right behind you.", event: "trembling", position: "before" },
    ], [{ index: 0, text }]);

    const rig25 = fakeControllerRig("gemini-2.5-pro-tts");
    rig25.controller.setCursor({
      chatId: "c1", messageId: "m2", sourceFingerprint: "fp2", paragraphIndex: 0, text,
      paragraphSpeaker: "Mira", turnSpeaker: "Mira", speechDirection: cues[0], speechDirections: cues,
    });
    await rig25.controller.playCurrent();
    expect(rig25.requests[0]!.text).toBe("[softly] Don't move a muscle. [trembling] It's right behind you.");
    rig25.controller.dispose();

    const rig38 = fakeControllerRig("gemini-3.8-flash-tts");
    rig38.controller.setCursor({
      chatId: "c1", messageId: "m2", sourceFingerprint: "fp2", paragraphIndex: 0, text,
      paragraphSpeaker: "Mira", turnSpeaker: "Mira", speechDirection: cues[0], speechDirections: cues,
    });
    await rig38.controller.playCurrent();
    expect(rig38.requests[0]!.text).toBe("Don't move a muscle. <whimper> It's right behind you.");
    rig38.controller.dispose();

    const rig31 = fakeControllerRig("gemini-3.1-flash-tts");
    rig31.controller.setCursor({
      chatId: "c1", messageId: "m2", sourceFingerprint: "fp2", paragraphIndex: 0, text,
      paragraphSpeaker: "Mira", turnSpeaker: "Mira", speechDirection: cues[0], speechDirections: cues,
    });
    await rig31.controller.playCurrent();
    expect(rig31.requests[0]!.text).toBe("[softly] Don't move a muscle. [trembling] It's right behind you.");
    rig31.controller.dispose();
  });

  test("9. Plain audition override strips all Gemini tags and keeps separate cache key", async () => {
    const text = "Listen closely before the bell rings.";
    const cues = normalizeSpeechDirections([
      { paragraphIndex: 0, anchor: "Listen closely", event: "whispers", position: "before" },
    ], [{ index: 0, text }]);
    const { controller, requests } = fakeControllerRig("gemini-2.5-flash-tts");
    controller.setCursor({
      chatId: "c1", messageId: "m3", sourceFingerprint: "fp3", paragraphIndex: 0, text,
      paragraphSpeaker: "Mira", turnSpeaker: "Mira", speechDirection: cues[0], speechDirections: cues,
    });
    await controller.playCurrent({ deliveryOverride: "directed" });
    await controller.playCurrent({ deliveryOverride: "plain" });
    expect(requests.map(r => r.text)).toEqual([
      "[whispers] Listen closely before the bell rings.",
      "Listen closely before the bell rings.",
    ]);
    controller.dispose();
  });

  test("10. Non-Gemini provider suppresses tags unless deliveryAllProviders is true", () => {
    const text = "Get down now!";
    const cues = normalizeSpeechDirections([
      { paragraphIndex: 0, anchor: "Get down now!", event: "shout", position: "before" },
    ], [{ index: 0, text }]);
    expect(formatSpeechDelivery(text, text, makeSettings({ deliveryAllProviders: false }), "openai/tts-1", cues).text).toBe(text);
    expect(formatSpeechDelivery(text, text, makeSettings({ deliveryAllProviders: true }), "openai/tts-1", cues).text).toBe("[shouting] Get down now!");
  });

  test("11. Default position heuristic places delivery modifiers before and vocal reactions after when position is omitted", () => {
    const text = "You actually believed that? Well done.";
    const { text: out } = applySpeechDirections(
      text,
      [
        { paragraphIndex: 0, anchor: "You actually believed that?", event: "sarcastic" },
        { paragraphIndex: 0, anchor: "Well done.", event: "chuckle" },
      ],
      (cue) => `[${cue.event}]`,
    );
    expect(out).toBe("[sarcastic] You actually believed that? Well done. [chuckle]");
  });

  test("12. Enforces BEFORE placement even if sidecar emitted position: 'after' for a tone modifier like sarcastic", () => {
    const text = 'She rolled her eyes. "Oh, you\'re so funny."';
    const cues = normalizeSpeechDirections([
      { paragraphIndex: 0, anchor: '"Oh, you\'re so funny."', event: "sarcastic", position: "after" },
    ], [{ index: 0, text }]);
    expect(cues).toHaveLength(1);
    const gemini31 = formatSpeechDelivery(text, text, makeSettings(), "gemini-3.1-flash-tts", cues);
    expect(gemini31.text).toBe('She rolled her eyes. [sarcastic] "Oh, you\'re so funny."');
    const gemini38 = formatSpeechDelivery(text, text, makeSettings(), "gemini-3.8-flash-tts", cues);
    expect(gemini38.text).toBe('She rolled her eyes. <snicker> "Oh, you\'re so funny."');
  });

  test("13. Visual SpeechTagMarker uses before for mid-paragraph tone modifiers and after for vocal reactions", async () => {
    const text = 'He sighed quietly. "Never mind."';
    const cues = normalizeSpeechDirections([
      { paragraphIndex: 0, anchor: '"Never mind."', event: "whispers", position: "after" },
    ], [{ index: 0, text }]);
    const { controller } = fakeControllerRig("gemini-3.1-flash-tts");
    const markers: Array<unknown> = [];
    const customRig = new SpeechController({
      transport: {
        async listProfiles() { return []; },
        async listVoices() { return []; },
        async getProfile() {
          return {
            id: "conn-1", name: "conn-1", provider: "openrouter_tts", model: "gemini-3.1-flash-tts",
            voice: "Aoede", isDefault: true, updatedAt: "rev-1", parametersFingerprint: "fp-1",
          };
        },
        async synthesize() { return new Blob([new Uint8Array([1, 2])], { type: "audio/mpeg" }); },
      },
      onDelivery: (d) => { if (d.marker) markers.push(d.marker); },
      createAudio: () => ({
        src: "", volume: 1, currentTime: 0, duration: 5, paused: true, ended: false,
        async play() {}, pause() {}, addEventListener() {}, removeEventListener() {},
      }),
      createObjectUrl: () => "blob:mock",
      revokeObjectUrl: () => {},
    });
    customRig.setActive(true);
    customRig.setVisible(true);
    customRig.setSettings(makeSettings());
    customRig.setCursor({
      chatId: "c1", messageId: "m4", sourceFingerprint: "fp4", paragraphIndex: 0, text,
      paragraphSpeaker: "Mira", turnSpeaker: "Mira", speechDirection: cues[0], speechDirections: cues,
    });
    await customRig.playCurrent();
    expect(markers.at(-1)).toEqual({
      paragraphId: "fp4:0",
      tag: "[whispers]",
      before: '"Never mind."',
    });
    customRig.dispose();
    controller.dispose();
  });

  test("14. Backend-to-frontend integration: extractTurnLoreAsync -> normalizeSpeechDirections -> SpeechController across Gemini 2.5, 3.1, 3.8 & syntax overrides", async () => {
    const paragraphs = [
      { index: 0, text: 'She rolled her eyes. "Oh, you\'re so funny."' },
      { index: 1, text: "Stay quiet, they're right outside the door." },
    ];
    const mockSpindle = {
      connections: {
        get: async () => ({ id: "conn-llm", name: "Sidecar", provider: "openrouter", model: "google/gemini-2.5-flash", is_default: true }),
        list: async () => [],
      },
      generate: {
        raw: async () => ({
          content: JSON.stringify({
            speechDirections: [
              // Deliberately wrong position: "after" on a tone modifier — must be corrected to BEFORE!
              { paragraphIndex: 0, anchor: '"Oh, you\'re so funny."', event: "sarcastic", position: "after" },
              { paragraphIndex: 1, anchor: "Stay quiet,", event: "whispers", position: "before" },
              { paragraphIndex: 1, anchor: "outside the door.", event: "gasp", position: "after" },
              { paragraphIndex: 1, anchor: "right outside", event: "nonexistent_fx", position: "after" },
            ],
          }),
        }),
      },
    } as unknown as Parameters<typeof extractTurnLoreAsync>[0];

    const lore = await extractTurnLoreAsync(mockSpindle, {
      config: {
        ...DEFAULT_CONFIG,
        collectEntityReferences: false,
        tooltips: { ...DEFAULT_CONFIG.tooltips, enabled: false },
        speech: makeSettings(),
      },
      paragraphs,
    });
    expect(lore.speechDirections).toHaveLength(3);

    const p0Cues = lore.speechDirections.filter((c) => c.paragraphIndex === 0);
    const p1Cues = lore.speechDirections.filter((c) => c.paragraphIndex === 1);

    for (const [model, expected0, expected1] of [
      ["google/gemini-2.5-flash-preview-tts", 'She rolled her eyes. [sarcastic] "Oh, you\'re so funny."', "[whispers] Stay quiet, they're right outside the door. [gasp]"],
      ["gemini-3.1-flash-tts", 'She rolled her eyes. [sarcastic] "Oh, you\'re so funny."', "[whispers] Stay quiet, they're right outside the door. [gasp]"],
      ["gemini-3.8-flash-tts", 'She rolled her eyes. <snicker> "Oh, you\'re so funny."', "<whispers> Stay quiet, they're right outside the door. <gasp>"],
    ] as const) {
      const rig = fakeControllerRig(model);
      rig.controller.setCursor({
        chatId: "c1", messageId: "m-int", sourceFingerprint: "fp-int", paragraphIndex: 0,
        text: paragraphs[0]!.text, paragraphSpeaker: "Mira", turnSpeaker: "Mira",
        speechDirection: p0Cues[0], speechDirections: p0Cues,
      });
      await rig.controller.playCurrent();
      rig.controller.setCursor({
        chatId: "c1", messageId: "m-int", sourceFingerprint: "fp-int", paragraphIndex: 1,
        text: paragraphs[1]!.text, paragraphSpeaker: "Mira", turnSpeaker: "Mira",
        speechDirection: p1Cues[0], speechDirections: p1Cues,
      });
      await rig.controller.playCurrent();
      expect(rig.requests.map((r) => r.text)).toEqual([expected0, expected1]);
      rig.controller.dispose();
    }

    // Explicit syntax overrides still work on any Gemini model
    expect(formatSpeechDelivery(paragraphs[0]!.text, paragraphs[0]!.text, makeSettings({ deliveryTagSyntax: "brackets" }), "gemini-3.8-flash-tts", p0Cues).text)
      .toBe('She rolled her eyes. [sarcastic] "Oh, you\'re so funny."');
    expect(formatSpeechDelivery(paragraphs[0]!.text, paragraphs[0]!.text, makeSettings({ deliveryTagSyntax: "angle" }), "gemini-3.1-flash-tts", p0Cues).text)
      .toBe('She rolled her eyes. <snicker> "Oh, you\'re so funny."');
  });
});
