import { describe, expect, test } from "bun:test";
import { detectChoiceEchoes, extractConfirmedChoices } from "./choice-echoes.js";
import { selectSmartFramingRatio } from "./image-output-plan.js";
import { changeRehearsalPreset, DEFAULT_READER_PREFERENCES } from "./reader-preferences.js";
import { buildSidecarSystemPrompt } from "../backend/runtime/planner.js";
import { deriveSidecarReceipt } from "./sidecar-receipt.js";
import { previewTextFiltering } from "../backend/runtime/filter-preview.js";
import { isOccurrenceSuppressed, occurrenceCorrectionKey, type ReferenceOccurrenceCorrection } from "./reference-corrections.js";
import { computeWorldLensChanges } from "./world-lens-changes.js";

describe("Phase 7 · Optional choice echoes and cross-system integration", () => {
  test("extractConfirmedChoices + detectChoiceEchoes links confirmed CYOA choices, deduplicates retries, and abstains when uncertain", () => {
    const messages = [
      {
        id: "user-1",
        role: "user",
        is_user: true,
        content: "Inspect the brass compass on the desk",
        metadata: {
          visualNovelPreview: {
            choiceScope: "scope-1",
            choiceId: "c-compass",
            choiceLabel: "Inspect the brass compass",
            choiceSourceMessageId: "a-0",
            choiceSourceSwipeId: 0,
            choiceSourceFingerprint: "fp-0",
          },
        },
      },
      {
        id: "user-1-dup",
        role: "user",
        is_user: true,
        content: "Inspect the brass compass on the desk",
        metadata: {
          visualNovelPreview: {
            choiceScope: "scope-1",
            choiceId: "c-compass",
            choiceLabel: "Inspect the brass compass",
            choiceSourceMessageId: "a-0",
            choiceSourceSwipeId: 0,
            choiceSourceFingerprint: "fp-0",
          },
        },
      },
      {
        id: "user-free",
        role: "user",
        is_user: true,
        content: "Ordinary free-text message",
      },
      {
        id: "a-1",
        role: "assistant",
        is_user: false,
        content: "Reply text",
      },
    ];

    const confirmed = extractConfirmedChoices(messages, "a-1");
    expect(confirmed).toHaveLength(1);
    expect(confirmed[0]!.choiceId).toBe("c-compass");

    const echoes = detectChoiceEchoes(
      [
        { index: 0, text: "Rain tapped softly against the tavern window." },
        { index: 1, text: "You turned the brass compass over in your palm and noticed an engraved map." },
        { index: 2, text: "The innkeeper swept the stone hearth." },
      ],
      confirmed,
    );
    expect(echoes).toHaveLength(1);
    expect(echoes[0]!.paragraphIndex).toBe(1);
    expect(echoes[0]!.choiceLabel).toBe("Inspect the brass compass");

    // Alternate swipe without the confirmed choice yields zero echoes
    const alternateConfirmed = extractConfirmedChoices(
      [{ id: "a-alt", role: "assistant", is_user: false, content: "Alt" }],
      "a-alt",
    );
    expect(detectChoiceEchoes([{ index: 0, text: "You turned the brass compass." }], alternateConfirmed)).toEqual([]);
  });

  test("cross-system flow integrates framing, stage crop, Sidecar prompt/receipt, filter preview, reference corrections, and World Lens changes", () => {
    const framing = selectSmartFramingRatio({
      globalAspectRatio: "smart",
      templateCategory: "ensemble",
      subjectCount: 2,
      capabilities: { sizes: ["1024x1024", "1344x768"], ratios: ["1:1", "16:9", "9:16"] },
      modelId: "test-model",
    });
    expect(framing.requestedRatio).toBe("16:9");

    const cropped = changeRehearsalPreset(DEFAULT_READER_PREFERENCES, {
      action: "set_stage_crop",
      imageId: "img-scene",
      focalPoint: { x: 25, y: 40 },
    });
    expect(cropped.stageCrops?.["img-scene"]).toEqual({ x: 25, y: 40 });

    const sidecarPrompt = buildSidecarSystemPrompt(new Set(["storyReferences", "speechDirections"]));
    expect(sidecarPrompt).not.toContain('"storyDocuments"');

    const receipt = deriveSidecarReceipt({
      chatId: "chat-1",
      messageId: "a-1",
      swipeId: 0,
      sourceFingerprint: "fp-1",
      revision: 1,
      channels: {
        storyReferences: "valid",
        storyDocuments: "disabled",
        suppressedDocumentNouns: "disabled",
        npcBeliefs: "disabled",
        threadUpdates: "disabled",
        wardrobeDeltas: "disabled",
        speechDirections: "unavailable",
      },
      acceptedCounts: {
        storyReferences: 1,
        storyDocuments: 0,
        suppressedDocumentNouns: 0,
        npcBeliefs: 0,
        threadUpdates: 0,
        wardrobeDeltas: 0,
        speechDirections: 0,
      },
      notice: "Speech directions unavailable.",
    });
    expect(receipt.channels.find((c) => c.channel === "speechDirections")?.retryable).toBe(true);

    const filterPreview = previewTextFiltering(
      "<think>Hidden</think>\n\nMira waited by the lantern.",
      { ignoredTags: "", displayRegexRules: "" },
      { ignoredTags: "", displayRegexRules: "/lantern/g => brazier" },
    );
    expect(filterPreview.draftCounts.prose).toBe(1);
    expect(filterPreview.draftCounts.hidden).toBe(1);

    const corrections = new Map<string, ReferenceOccurrenceCorrection>();
    const occ0 = { sourceFingerprint: "fp-1", paragraphIndex: 0, occurrenceIndex: 0, surfaceText: "Mira" };
    corrections.set(occurrenceCorrectionKey(occ0), { anchor: occ0, kind: "hide", source: "user", updatedAt: "2026-11-29T00:00:00Z" });
    expect(isOccurrenceSuppressed(occ0, corrections)).toBe(true);

    const lensChanges = computeWorldLensChanges(
      [{ id: "c1", kind: "location", label: "Tavern", detail: "Evening", paragraphIndex: 0, sourceFingerprint: "fp-1", revision: 1 }],
      undefined,
      0,
      "fp-1:1",
    );
    expect(lensChanges).toHaveLength(1);
  });
});
