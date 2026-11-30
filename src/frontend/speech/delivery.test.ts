import { describe, expect, test } from "bun:test";

import { formatOutboundText, GEMINI_AUDIO_TAG_SUGGESTIONS } from "./delivery.js";

describe("speech delivery formatting", () => {
  test("mode none sends the prose byte-identical", () => {
    const prose = "  “You came back,” she says. [sic]\n";
    expect(formatOutboundText(prose, "none", "whispers")).toBe(prose);
  });

  test("gemini-audio-tags prepends exactly one documented-style inline tag", () => {
    expect(formatOutboundText("Have a wonderful day!", "gemini-audio-tags", "whispers"))
      .toBe("[whispers] Have a wonderful day!");
  });

  test("an empty tag selection never invents a tag", () => {
    expect(formatOutboundText("Hello.", "gemini-audio-tags", "")).toBe("Hello.");
    expect(formatOutboundText("Hello.", "gemini-audio-tags", "   ")).toBe("Hello.");
  });

  test("user-typed brackets are not doubled", () => {
    expect(formatOutboundText("Hello.", "gemini-audio-tags", "[laughs]")).toBe("[laughs] Hello.");
  });

  test("suggestions are the documented commonly-used set, lowercase, no brackets", () => {
    expect(GEMINI_AUDIO_TAG_SUGGESTIONS).toContain("whispers");
    expect(GEMINI_AUDIO_TAG_SUGGESTIONS).toContain("sighs");
    for (const tag of GEMINI_AUDIO_TAG_SUGGESTIONS) {
      expect(tag).not.toMatch(/[\[\]<>=]/);
    }
  });
});

describe("delivery tag route gating", () => {
  test("tags require gemini-audio-tags mode AND a Gemini-family model, or the explicit opt-in", async () => {
    const { deliveryTagAllowedForModel } = await import("./delivery.js");
    expect(deliveryTagAllowedForModel("none", "google/gemini-2.5-flash-tts", true)).toBe(false);
    expect(deliveryTagAllowedForModel("gemini-audio-tags", "google/gemini-2.5-flash-tts", false)).toBe(true);
    expect(deliveryTagAllowedForModel("gemini-audio-tags", "Gemini-2.5-pro-tts", false)).toBe(true);
    expect(deliveryTagAllowedForModel("gemini-audio-tags", "gpt-4o-mini-tts", false)).toBe(false);
    expect(deliveryTagAllowedForModel("gemini-audio-tags", "", false)).toBe(false);
    expect(deliveryTagAllowedForModel("gemini-audio-tags", "gpt-4o-mini-tts", true)).toBe(true);
  });
});

describe("delivery tag sanitizing (audit remediation)", () => {
  test("bracket and markup content in a tag collapses to one safe token", () => {
    expect(formatOutboundText("Good morning.", "gemini-audio-tags", 'whispers] [shouts] <break time="10s"/>'))
      .toBe("[whispers shouts break time10s] Good morning.");
  });

  test("a tag that is only punctuation sends no tag at all", () => {
    expect(formatOutboundText("Hello.", "gemini-audio-tags", "[[[ ]]]")).toBe("Hello.");
    expect(formatOutboundText("Hello.", "gemini-audio-tags", "<>")).toBe("Hello.");
  });

  test("plain tags keep working, including user-typed brackets", () => {
    expect(formatOutboundText("Hello.", "gemini-audio-tags", "very slow")).toBe("[very slow] Hello.");
    expect(formatOutboundText("Hello.", "gemini-audio-tags", "[laughs]")).toBe("[laughs] Hello.");
  });

  test("scene-aware delivery applies Sidecar cues when allowed by model or deliveryAllProviders and falls back to pose tags", async () => {
    const { formatSpeechDelivery } = await import("./delivery.js");
    const { normalizeSpeechSettings } = await import("../../speech-config.js");
    const settings = { ...normalizeSpeechSettings(undefined), enabled: true, deliveryMode: "gemini-audio-tags" as const, sceneAwareDelivery: true };
    const sidecarDirected = formatSpeechDelivery("Wait there.", "Wait there.", settings, "gemini-2.5-flash-preview", { paragraphIndex: 0, anchor: "Wait", event: "gasp" });
    expect(sidecarDirected).toEqual({ text: "Wait [gasp] there.", tag: "[gasp]" });

    const allProviders = { ...settings, deliveryAllProviders: true };
    const customDirected = formatSpeechDelivery("Wait there.", "Wait there.", allProviders, "custom-tts-model", { paragraphIndex: 0, anchor: "Wait", event: "sigh" });
    expect(customDirected).toEqual({ text: "Wait [sighs] there.", tag: "[sighs]" });

    const poseFallback = formatSpeechDelivery("Look out!", "<whisper>Look out!</whisper>", settings, "google/gemini-2.5-flash-tts", undefined, "nervous");
    expect(poseFallback).toEqual({ text: "[whispers] Look out!", tag: "[whispers]" });
  });

  test("deliveryTagSyntax supports auto, angle, and brackets overrides", async () => {
    const { formatSpeechDelivery } = await import("./delivery.js");
    const { normalizeSpeechSettings } = await import("../../speech-config.js");
    const base = { ...normalizeSpeechSettings(undefined), enabled: true, deliveryMode: "gemini-audio-tags" as const, sceneAwareDelivery: true };
    const cue = { paragraphIndex: 0, anchor: "Wait", event: "gasp" as const };

    expect(formatSpeechDelivery("Wait there.", "Wait there.", { ...base, deliveryTagSyntax: "auto" }, "google/gemini-2.5-flash-tts", cue))
      .toEqual({ text: "Wait [gasp] there.", tag: "[gasp]" });
    expect(formatSpeechDelivery("Wait there.", "Wait there.", { ...base, deliveryTagSyntax: "angle" }, "google/gemini-2.5-flash-tts", cue))
      .toEqual({ text: "Wait <gasp> there.", tag: "<gasp>" });
    expect(formatSpeechDelivery("Wait there.", "Wait there.", { ...base, deliveryTagSyntax: "brackets" }, "google/gemini-2.5-flash-tts", cue))
      .toEqual({ text: "Wait [gasp] there.", tag: "[gasp]" });
  });

  test("Gemini 3.8 TTS supports all 40 official angle tags and pose fallback", async () => {
    const { formatSpeechDelivery } = await import("./delivery.js");
    const { normalizeSpeechSettings } = await import("../../speech-config.js");
    const base = { ...normalizeSpeechSettings(undefined), enabled: true, deliveryMode: "gemini-audio-tags" as const, sceneAwareDelivery: true };

    expect(formatSpeechDelivery("Listen closely.", "Listen closely.", base, "gemini-3.8-flash-tts", { paragraphIndex: 0, anchor: "Listen", event: "heavy breath" }))
      .toEqual({ text: "Listen <heavy breath> closely.", tag: "<heavy breath>" });
    expect(formatSpeechDelivery("Listen closely.", "Listen closely.", { ...base, deliveryTag: "throat-clearing" }, "gemini-3.8-flash-tts"))
      .toEqual({ text: "<throat-clearing> Listen closely.", tag: "<throat-clearing>" });
    expect(formatSpeechDelivery("Look out!", "<whisper>Look out!</whisper>", base, "gemini-3.8-flash-tts", undefined, "nervous"))
      .toEqual({ text: "<whispers> Look out!", tag: "<whispers>" });
  });
});
