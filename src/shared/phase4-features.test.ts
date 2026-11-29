import { describe, expect, test } from "bun:test";
import { selectSmartFramingRatio } from "./image-output-plan.js";
import { changeRehearsalPreset, DEFAULT_READER_PREFERENCES, normalizeReaderPreferences } from "./reader-preferences.js";
import { NarrativePreviewSchema } from "./preparation-preview.js";
import { approveLocationArt, clearApprovedLocationArt, findApprovedLocationArt } from "../backend/runtime/scene-art-index.js";

describe("Phase 4 · Smart Framing, stage crop, location look, and preparation preview", () => {
  test("selectSmartFramingRatio enforces override precedence and model capabilities", () => {
    const rawWins = selectSmartFramingRatio({
      globalAspectRatio: "smart",
      parameters: { rawRequestOverride: { aspect_ratio: "4:3" } },
      templateCategory: "portrait",
      subjectCount: 1,
    });
    expect(rawWins.smartApplied).toBe(false);
    expect(rawWins.requestedRatio).toBe("4:3");

    const manualPictureWins = selectSmartFramingRatio({
      globalAspectRatio: "smart",
      perPictureAspectRatio: "3:2",
      templateCategory: "portrait",
      subjectCount: 1,
    });
    expect(manualPictureWins.smartApplied).toBe(false);
    expect(manualPictureWins.requestedRatio).toBe("3:2");

    const wideGroup = selectSmartFramingRatio({
      globalAspectRatio: "smart",
      templateCategory: "ensemble",
      subjectCount: 3,
      capabilities: { sizes: ["1024x1024", "1344x768"], ratios: ["1:1", "16:9", "9:16"] },
      modelId: "test-model",
    });
    expect(wideGroup.smartApplied).toBe(true);
    expect(wideGroup.requestedRatio).toBe("16:9");
    expect(wideGroup.uncertain).toBe(false);

    const soloPortrait = selectSmartFramingRatio({
      globalAspectRatio: "smart",
      templateCategory: "portrait",
      subjectCount: 1,
      capabilities: { sizes: ["1024x1024", "768x1344"], ratios: ["1:1", "16:9", "9:16"] },
      modelId: "test-model",
    });
    expect(soloPortrait.smartApplied).toBe(true);
    expect(soloPortrait.requestedRatio).toBe("9:16");

    const squareOnly = selectSmartFramingRatio({
      globalAspectRatio: "smart",
      templateCategory: "environment",
      modelId: "flux3-klein",
    });
    expect(squareOnly.smartApplied).toBe(true);
    expect(squareOnly.requestedRatio).toBe("1:1");

    const unknownRoute = selectSmartFramingRatio({
      globalAspectRatio: "smart",
      templateCategory: "environment",
    });
    expect(unknownRoute.smartApplied).toBe(true);
    expect(unknownRoute.requestedRatio).toBe("1:1");
    expect(unknownRoute.uncertain).toBe(true);
  });

  test("stage crop persists normalized focal point per imageId without touching presets", () => {
    const updated = changeRehearsalPreset(DEFAULT_READER_PREFERENCES, {
      action: "set_stage_crop",
      imageId: "img-42",
      focalPoint: { x: 75, y: 20 },
    });
    expect(updated.stageCrops?.["img-42"]).toEqual({ x: 75, y: 20 });

    const normalized = normalizeReaderPreferences(updated);
    expect(normalized.stageCrops?.["img-42"]).toEqual({ x: 75, y: 20 });

    const cleared = changeRehearsalPreset(normalized, {
      action: "set_stage_crop",
      imageId: "img-42",
      focalPoint: null,
    });
    expect(cleared.stageCrops?.["img-42"]).toBeUndefined();
  });

  test("approved location look stores reuse/reference mode and reports missing storage assets", async () => {
    const store = new Map<string, unknown>();
    const images = new Map<string, unknown>([["img-tavern", { id: "img-tavern" }]]);
    const api = {
      userStorage: {
        getJson: async (key: string, opts: { fallback: unknown }) => (store.has(key) ? store.get(key) : opts.fallback),
        setJson: async (key: string, value: unknown) => { store.set(key, value); },
      },
      images: {
        get: async (id: string) => images.get(id) ?? null,
      },
    } as unknown as Parameters<typeof approveLocationArt>[0];

    expect(await approveLocationArt(api, "chat-1", { location: "Lantern Tavern", imageId: "img-tavern", mode: "reuse" })).toBe(true);
    const ready = await findApprovedLocationArt(api, "chat-1", "lantern tavern");
    expect(ready).toEqual({
      status: "ready",
      imageId: "img-tavern",
      imageUrl: "/api/v1/images/img-tavern",
      mode: "reuse",
      location: "Lantern Tavern",
    });

    images.delete("img-tavern");
    const missing = await findApprovedLocationArt(api, "chat-1", "Lantern Tavern");
    expect(missing).toEqual({
      status: "missing",
      imageId: "img-tavern",
      mode: "reuse",
      location: "Lantern Tavern",
    });

    expect(await clearApprovedLocationArt(api, "chat-1", "Lantern Tavern")).toBe(true);
    expect(await findApprovedLocationArt(api, "chat-1", "Lantern Tavern")).toBeNull();
  });

  test("NarrativePreviewSchema accepts stage progress and model reasoning", () => {
    const parsed = NarrativePreviewSchema.safeParse({
      type: "vn_narrative_preview",
      chatId: "chat-1",
      messageId: "msg-1",
      swipeId: 0,
      sourceFingerprint: "fp-1",
      sessionId: "sess-1",
      paragraphs: ["She opened the heavy oak door."],
      stageLabel: "Planning scenes, cast & camera",
      stages: [
        { id: "narrative", label: "Parse reply & prose", status: "done" },
        { id: "planner", label: "Plan scenes, cast & camera", status: "active", detail: "gemini-2.5-flash" },
      ],
      reasoning: "Checking scene location and visible characters.",
    });
    expect(parsed.success).toBe(true);
  });
});
