import { describe, expect, test } from "bun:test";
import { buildSidecarSystemPrompt } from "../backend/runtime/planner.js";
import { deriveSidecarReceipt } from "./sidecar-receipt.js";
import { previewTextFiltering } from "../backend/runtime/filter-preview.js";

describe("Phase 5 · Sidecar prompts, receipts, and text-filter preview", () => {
  test("buildSidecarSystemPrompt eliminates references-only storyDocuments conflict and scopes overrides", () => {
    const refsOnly = buildSidecarSystemPrompt(new Set(["storyReferences"]));
    expect(refsOnly).toContain("storyReferences:");
    expect(refsOnly).toContain('Return only a JSON object with these exact keys: ["storyReferences"]');
    expect(refsOnly).not.toContain('"storyDocuments"');

    const docsOnly = buildSidecarSystemPrompt(new Set(["storyDocuments", "suppressedDocumentNouns"]));
    expect(docsOnly).toContain("storyDocuments:");
    expect(docsOnly).toContain("suppressedDocumentNouns:");
    expect(docsOnly).not.toContain("storyReferences:");

    const full = buildSidecarSystemPrompt(
      new Set([
        "storyReferences",
        "storyDocuments",
        "suppressedDocumentNouns",
        "npcBeliefs",
        "threadUpdates",
        "wardrobeDeltas",
        "speechDirections",
      ]),
    );
    expect(full).toContain('"storyReferences","storyDocuments"');
    expect(full).toContain("speechDirections:");

    const withOverride = buildSidecarSystemPrompt(
      new Set(["storyReferences"]),
      'Also emit "storyDocuments" and "wardrobeDeltas".',
    );
    expect(withOverride).toContain("Scoped instructions for storyReferences only (ignore any request for unselected keys):");
    expect(withOverride).toContain('Return only a JSON object with these exact keys: ["storyReferences"]');
  });

  test("deriveSidecarReceipt maps channel statuses and limits retryable to speechDirections", () => {
    const receipt = deriveSidecarReceipt({
      chatId: "chat-1",
      messageId: "msg-1",
      swipeId: 0,
      sourceFingerprint: "fp-1",
      revision: 1,
      channels: {
        storyReferences: "valid",
        storyDocuments: "valid",
        suppressedDocumentNouns: "disabled",
        npcBeliefs: "partial",
        threadUpdates: "invalid",
        wardrobeDeltas: "unavailable",
        speechDirections: "unavailable",
      },
      acceptedCounts: {
        storyReferences: 2,
        storyDocuments: 0,
        suppressedDocumentNouns: 0,
        npcBeliefs: 1,
        threadUpdates: 0,
        wardrobeDeltas: 0,
        speechDirections: 0,
      },
      notice: "Some requested background details were missing or invalid.",
    });

    const byName = Object.fromEntries(receipt.channels.map((c) => [c.channel, c]));
    expect(byName.storyReferences).toEqual({ channel: "storyReferences", status: "applied", acceptedCount: 2, retryable: false });
    expect(byName.storyDocuments).toEqual({ channel: "storyDocuments", status: "checked_empty", acceptedCount: 0, retryable: false });
    expect(byName.suppressedDocumentNouns).toEqual({ channel: "suppressedDocumentNouns", status: "disabled", acceptedCount: 0, retryable: false });
    expect(byName.npcBeliefs).toEqual({ channel: "npcBeliefs", status: "partial", acceptedCount: 1, retryable: false });
    expect(byName.threadUpdates).toEqual({ channel: "threadUpdates", status: "invalid", acceptedCount: 0, retryable: false });
    expect(byName.wardrobeDeltas).toEqual({ channel: "wardrobeDeltas", status: "unavailable", acceptedCount: 0, retryable: false });
    expect(byName.speechDirections).toEqual({ channel: "speechDirections", status: "unavailable", acceptedCount: 0, retryable: true });
  });

  test("previewTextFiltering classifies prose, metadata, and hidden blocks without mutating raw input", () => {
    const raw = [
      "<think>Internal chain of thought</think>",
      "<customnote>Draft note</customnote>",
      "Mira stepped into the lantern-lit courtyard.",
      '"Keep your voice down," she whispered.',
    ].join("\n\n");
    const snapshot = raw.slice();

    const result = previewTextFiltering(
      raw,
      { ignoredTags: "", displayRegexRules: "", smartProseFilter: true },
      { ignoredTags: "customnote", displayRegexRules: "/lantern-lit/g => warm", smartProseFilter: true },
    );

    expect(raw).toBe(snapshot);
    expect(result.currentCounts.prose).toBe(3);
    expect(result.draftCounts.prose).toBe(2);
    expect(result.draftCounts.hidden).toBe(2);
    expect(result.blocks.some((b) => b.kind === "prose" && b.excerpt.includes("warm courtyard"))).toBe(true);
    expect(result.blocks.some((b) => b.kind === "hidden" && b.reason.includes("<customnote>"))).toBe(true);
    expect(result.ruleIssues).toEqual([]);
  });
});
