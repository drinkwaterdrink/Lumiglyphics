import { describe, expect, test } from "bun:test";
import { buildDramaticIronyGroups, buildPlayerEpistemicLeverageOptions } from "./dramatic-irony.js";
import { normalizeReaderPreferences } from "./reader-preferences.js";

describe("Release 5B: Epistemic Fog-of-War & Dramatic Irony Lens", () => {
  test("dramaticIronyLensEnabled defaults off and round-trips when toggled", () => {
    expect(normalizeReaderPreferences({}).dramaticIronyLensEnabled).toBeUndefined();
    expect(normalizeReaderPreferences({ dramaticIronyLensEnabled: true }).dramaticIronyLensEnabled).toBe(true);
    expect(normalizeReaderPreferences({ dramaticIronyLensEnabled: false }).dramaticIronyLensEnabled).toBe(false);
  });

  test("groups beliefs by topic, ranks asymmetry above secrets and consensus, and identifies unaware targets", () => {
    const groups = buildDramaticIronyGroups({
      Mira: [
        { topic: "Weather", belief: "Expects snow tonight", knowsSecret: false, knowledgeStatus: "knows", updatedAt: 1 },
        { topic: "Vault Key", belief: "Hid the brass key under the loose floorboard", knowsSecret: true, knowledgeStatus: "knows", updatedAt: 2 },
        { topic: "Hidden Passage", belief: "Knows the cellar tunnel leads to the harbor", knowsSecret: true, knowledgeStatus: "knows", updatedAt: 3 },
      ],
      Kael: [
        { topic: "Weather", belief: "Expects snow tonight", knowsSecret: false, knowledgeStatus: "knows", updatedAt: 1 },
        { topic: "Hidden Passage", belief: "Assumes the cellar is a dead end", knowsSecret: false, knowledgeStatus: "unaware", updatedAt: 3 },
      ],
    });

    expect(groups).toHaveLength(3);
    expect(groups[0]).toMatchObject({
      topic: "Hidden Passage",
      ironyKind: "asymmetry",
      hasAsymmetry: true,
      hasSecret: true,
      summary: "Mira knows · Kael is unaware",
      unawareOrSuspectingNpc: "Kael",
    });
    expect(groups[1]).toMatchObject({
      topic: "Vault Key",
      ironyKind: "secret",
      hasSecret: true,
      summary: "Hidden secret held by Mira",
    });
    expect(groups[2]).toMatchObject({
      topic: "Weather",
      ironyKind: "consensus",
      hasAsymmetry: false,
      summary: "2 characters tracking",
    });
  });

  test("returns empty array when npcBeliefs is absent or empty", () => {
    expect(buildDramaticIronyGroups(undefined)).toEqual([]);
    expect(buildDramaticIronyGroups(null)).toEqual([]);
    expect(buildDramaticIronyGroups({})).toEqual([]);
  });

  test("buildPlayerEpistemicLeverageOptions blocks NPC-only secrets and surfaces options only when playerKnows or document matches", () => {
    const npcOnly = buildPlayerEpistemicLeverageOptions({
      revision: 1,
      locations: {},
      items: {},
      npcBeliefs: {
        Mara: [{ topic: "Locker 14", belief: "Brass key opens locker 14", knowledgeStatus: "knows", knowsSecret: true, updatedAt: 1 }],
        Mira: [{ topic: "Locker 14", belief: "Knows nothing about locker 14", knowledgeStatus: "unaware", knowsSecret: false, updatedAt: 1 }],
      },
    });
    expect(npcOnly).toEqual([]);

    const unlockedByDoc = buildPlayerEpistemicLeverageOptions(
      {
        revision: 2,
        locations: {},
        items: {},
        documents: {
          doc1: { id: "doc1", name: "Locker 14 Receipt", kind: "document", aliases: [], summary: "Receipt for Locker 14", tags: [], lastUpdated: 1 } as any,
        },
        npcBeliefs: {
          Mara: [{ topic: "Locker 14", belief: "Brass key opens locker 14", knowledgeStatus: "knows", knowsSecret: true, updatedAt: 1 }],
          Mira: [{ topic: "Locker 14", belief: "Knows nothing", knowledgeStatus: "unaware", knowsSecret: false, updatedAt: 1 }],
        },
      },
      { activeSpeaker: "Mira" },
    );
    expect(unlockedByDoc.length).toBe(1);
    expect(unlockedByDoc[0]).toMatchObject({ mode: "reveal", targetNpc: "Mira", topic: "Locker 14" });
  });
});
