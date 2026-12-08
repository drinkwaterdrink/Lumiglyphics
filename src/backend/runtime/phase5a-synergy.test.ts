import { describe, expect, test } from "bun:test";
import {
  buildOutboundDramaticBrief,
  buildSidecarSystemPrompt,
  extractTurnLoreAsync,
  recentContext,
  summarizeDramaticBeatsForSidecar,
} from "./planner.js";
import { normalizeConfig } from "../../config.js";
import type { SpindleAPI } from "lumiverse-spindle-types";
import {
  MASTER_SIDECAR_CURATOR_PROMPT,
  MASTER_SIDECAR_LORE_PROMPT,
  MASTER_SIDECAR_MIND_PROMPT,
  MASTER_SIDECAR_PERFORMANCE_PROMPT,
} from "../../shared/master-system-prompts.js";

describe("Phase 5A: Cross-Modal Beat Sync, Dynamic Sidecar Role & RECENT CHAT Budgeting", () => {
  test("summarizeDramaticBeatsForSidecar extracts scene, pose, effect, and audio cues up to 12 entries", () => {
    const beats = summarizeDramaticBeatsForSidecar({
      scenes: [{ startParagraph: 0, ambient: "storm", environment: { weather: "rain" } }] as any,
      visualCues: [{ paragraphIndex: 0, poseExpressionId: "startled_gasp" }] as any,
      effectCues: [{ paragraphIndex: 0, effect: "shake" }] as any,
      audioCues: [{ paragraphIndex: 0, sfx: "thunder.mp3", bgm: "storm.mp3" }] as any,
    });
    expect(beats).toEqual(["p0: ambient=storm, weather=rain, pose=startled_gasp, effect=shake, sfx=thunder.mp3, bgm=storm.mp3"]);

    const empty = summarizeDramaticBeatsForSidecar({
      scenes: [{}] as any,
      visualCues: [{}] as any,
      effectCues: [],
      audioCues: [],
    });
    expect(empty).toEqual([]);
  });

  test("buildSidecarSystemPrompt dynamically scopes specialist prompt when unified selects a single category", () => {
    const perfPrompt = buildSidecarSystemPrompt(new Set(["speechDirections"]), undefined, "unified");
    expect(perfPrompt.startsWith(MASTER_SIDECAR_PERFORMANCE_PROMPT)).toBe(true);

    const lorePrompt = buildSidecarSystemPrompt(new Set(["storyReferences"]), undefined, "unified");
    expect(lorePrompt.startsWith(MASTER_SIDECAR_LORE_PROMPT)).toBe(true);

    const mindPrompt = buildSidecarSystemPrompt(new Set(["npcBeliefs", "threadUpdates"]), undefined, "unified");
    expect(mindPrompt.startsWith(MASTER_SIDECAR_MIND_PROMPT)).toBe(true);

    const mixedPrompt = buildSidecarSystemPrompt(new Set(["storyReferences", "speechDirections"]), undefined, "unified");
    expect(mixedPrompt.startsWith(MASTER_SIDECAR_CURATOR_PROMPT)).toBe(true);
  });

  test("recentContext deduplicates target reply, truncates long messages, and caps total length keeping newest", () => {
    const messages = [
      { is_user: true, name: "User", content: "Oldest " + "x".repeat(3000) },
      { is_user: false, name: "Mira", content: "Middle message kept cleanly." },
      { is_user: false, name: "Mira", content: "Target reply already in TARGET ASSISTANT RESPONSE." },
    ] as any;

    const out = recentContext(messages, 5, {
      excludeText: "Target reply already in TARGET ASSISTANT RESPONSE.",
      maxPerMessage: 200,
      maxTotalChars: 350,
    });

    expect(out).not.toContain("Target reply already in TARGET ASSISTANT RESPONSE.");
    expect(out).toContain("Middle message kept cleanly.");
    expect(out).toContain("…");
    expect(out.length).toBeLessThanOrEqual(350);
  });

  test("buildOutboundDramaticBrief surfaces active non-paused incomplete worldClocks sorted by urgency", () => {
    const brief = buildOutboundDramaticBrief({
      storyDNASet: {
        schemaVersion: 1,
        npcs: {},
        places: {},
        objects: {},
        documents: {},
        worldClocks: {
          clocks: [
            { id: "c-done", title: "Done Clock", kind: "objective", steps: 2, paused: false },
            { id: "c-paused", title: "Paused Clock", kind: "deadline", steps: 4, paused: true },
            { id: "c-faction", title: "Guild Trust", kind: "faction", steps: 6, paused: false },
            { id: "c-deadline", title: "Storm Wall", kind: "deadline", steps: 4, paused: false },
          ],
          events: [
            { id: "e1", clockId: "c-done", position: { messageId: "m1", paragraphIndex: 0 }, rawFingerprint: "fp-12345678", kind: "correct", value: 2, note: "done" },
            { id: "e2", clockId: "c-paused", position: { messageId: "m1", paragraphIndex: 0 }, rawFingerprint: "fp-12345678", kind: "advance", value: 1, note: "tick" },
            { id: "e3", clockId: "c-faction", position: { messageId: "m1", paragraphIndex: 0 }, rawFingerprint: "fp-12345678", kind: "advance", value: 2, note: "trust" },
            { id: "e4", clockId: "c-deadline", position: { messageId: "m1", paragraphIndex: 0 }, rawFingerprint: "fp-12345678", kind: "correct", value: 3, note: "storm" },
          ],
        },
      } as any,
    });

    expect(brief).toContain("Active World Clocks: [deadline] Storm Wall (3/4) | [faction] Guild Trust (1/6)");
    expect(brief).not.toContain("Done Clock");
    expect(brief).not.toContain("Paused Clock");
  });

  test("extractTurnLoreAsync includes customLexiconTerms only when storyReferences is selected", async () => {
    const prompts: string[] = [];
    const spindle = {
      connections: { list: async () => [{ id: "llm-1", provider: "openrouter", model: "test", is_default: true }] },
      generate: {
        raw: async (req: any) => {
          prompts.push(req.messages[1].content);
          return { content: JSON.stringify({}) };
        },
      },
    } as unknown as SpindleAPI;

    await extractTurnLoreAsync(spindle, {
      config: normalizeConfig({
        collectEntityReferences: true,
        sidecarCollection: { profile: "custom", selected: ["storyReferences"] },
      }),
      paragraphs: [{ index: 0, text: "Mira held the Brass Astrolabe." }],
      customLexiconTerms: ["Brass Astrolabe (object)"],
    });

    await extractTurnLoreAsync(spindle, {
      config: normalizeConfig({
        collectEntityReferences: false,
        tooltips: { enabled: false },
        speech: { enabled: true, deliveryMode: "gemini-audio-tags", sceneAwareDelivery: true },
        sidecarCollection: { profile: "custom", selected: [] },
      }),
      paragraphs: [{ index: 0, text: "Mira held the Brass Astrolabe." }],
      customLexiconTerms: ["Brass Astrolabe (object)"],
    });

    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toContain("Custom lexicon watch-terms");
    expect(prompts[0]).toContain("Brass Astrolabe (object)");
    expect(prompts[1]).not.toContain("Custom lexicon watch-terms");
  });
});
