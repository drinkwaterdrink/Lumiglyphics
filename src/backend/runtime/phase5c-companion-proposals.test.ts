import { describe, expect, test } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { DEFAULT_CONFIG } from "../../config.js";
import type { ContextProposal } from "../../shared/context-sources.js";
import { TurnPlanSchema, type TurnPlan } from "../../shared/contracts.js";
import { loadVisualContext } from "./context.js";
import { ContextSourceSession } from "./context-providers/session.js";
import { turnView } from "./controller.js";
import { projectTurnPresentation, readerPresentationFor } from "./entity-projection.js";

function samplePlan(): TurnPlan {
  return TurnPlanSchema.parse({
    schemaVersion: 1,
    key: {
      chatId: "chat-1",
      assistantMessageId: "msg-1",
      swipeId: 0,
      sourceFingerprint: "fingerprint-msg-1",
      revision: 1,
    },
    paragraphs: [
      { index: 0, sourceIndex: 0, text: "Mira stood inside the Library." },
    ],
    scenes: [
      {
        sceneId: "scene-1",
        revision: 1,
        startParagraph: 0,
        environment: {
          location: "Library",
          timeOfDay: "night",
          weather: null,
          lighting: "lamplight",
          description: "Quiet oak library.",
          persistentElements: ["oak shelves"],
        },
        cast: ["Mira"],
        continuity: { revision: 0, characters: {}, facts: {} },
        basePrompt: "library at night",
        identityPrompt: "silver hair",
        cameraLock: {
          framing: "medium",
          angle: "eye level",
          perspective: "fixed",
          lens: "50mm",
          subjectAnchor: "center",
          horizon: "upper third",
          safeDialogueRegion: "lower third",
          aspectRatio: "16:9",
        },
        compositionLock: "Mira centered",
        activeAssetId: null,
        priorSceneId: null,
        character: "Mira",
        characterId: "mira",
        subjectCategory: "female",
        attire: "red coat",
      },
    ],
    visualCues: [
      {
        cueId: "cue-1",
        sceneId: "scene-1",
        sceneRevision: 1,
        kind: "flattened_scene",
        paragraphIndex: 0,
        assetJobId: "job-1",
        character: "Mira",
        characterId: "mira",
        subjectCategory: "female",
        resolvedIdentity: "silver hair",
        resolvedAttire: "red coat",
        poseExpressionId: "smile",
        action: null,
        expression: null,
        promptDelta: "",
      },
    ],
    choices: [],
    initialContinuity: { revision: 0, characters: {}, facts: {} },
    continuityDeltas: [],
    terminalContinuity: { revision: 0, characters: {}, facts: {} },
    planningStatus: "planned",
    createdAt: new Date().toISOString(),
  });
}

function sampleProposal(overrides: Partial<ContextProposal> = {}): ContextProposal & { provider?: "lumibooks" | "lumiscript" } {
  return {
    version: 1,
    provider: "lumibooks",
    chatId: "chat-1",
    userId: "owner",
    updatedAt: Date.now(),
    entities: [
      {
        id: "book-mira",
        kind: "npc",
        name: "Mira",
        aliases: [],
        facts: [
          { field: "description", value: "Archivist of the Clocktower.", visibility: "observed" },
          { field: "description", value: "Secretly hunting the stolen key.", visibility: "private" },
        ],
      },
    ],
    ...overrides,
  };
}

describe("Phase 5C LumiBooks/LumiScript companion proposals wiring", () => {
  test("loadVisualContext injects public LumiBooks facts, filters private ones, and skips RPC when disabled", async () => {
    let rpcCalls = 0;
    const spindle = {
      chats: { get: async () => ({ id: "chat-1", character_id: "char-1" }) },
      characters: { get: async () => ({ id: "char-1", name: "Mira", description: "Archivist", tags: [] }) },
      personas: { getActive: async () => null },
      rpcPool: {
        read: async (endpoint: string) => {
          rpcCalls += 1;
          expect(endpoint).toBe("lumi_books.codex.chat-1");
          return {
            userId: "u1",
            chatId: "chat-1",
            updatedAt: Date.now(),
            fileStates: {},
            files: {
              characters: {
                entities: [
                  {
                    id: "ent-mira",
                    name: "Mira",
                    description: "Archivist of the Clocktower.",
                    secret: "Must remain hidden from planner.",
                  },
                ],
              },
            },
          };
        },
      },
    } as unknown as SpindleAPI;

    const disabledSnap = await loadVisualContext(spindle, {
      chatId: "chat-1",
      userId: "u1",
      target: "Mira looks around.",
      config: { ...DEFAULT_CONFIG, contextSources: { lumibooks: false, lumiscriptEndpoint: "" } },
    });
    expect(rpcCalls).toBe(0);
    expect(disabledSnap.companionProposals).toBeUndefined();

    const enabledSnap = await loadVisualContext(spindle, {
      chatId: "chat-1",
      userId: "u1",
      target: "Mira looks around.",
      config: { ...DEFAULT_CONFIG, contextSources: { lumibooks: true, lumiscriptEndpoint: "" } },
    });
    expect(rpcCalls).toBe(1);
    expect(enabledSnap.companionProposals).toHaveLength(1);
    expect(enabledSnap.plannerContext).toContain("Companion codex context (LumiBooks/LumiScript");
    expect(enabledSnap.plannerContext).toContain("Archivist of the Clocktower.");
    expect(enabledSnap.plannerContext).not.toContain("Must remain hidden from planner.");
  });

  test("readerPresentationFor merges companionProposals without mutating saved presentation", () => {
    const plan = samplePlan();
    const saved = projectTurnPresentation(plan)!;
    const savedSnapshot = JSON.stringify(saved);

    const enriched = readerPresentationFor(plan, saved, {
      companionProposals: [sampleProposal()],
    });
    expect(enriched?.version).toBe(2);
    if (enriched?.version === 2) {
      const mira = enriched.entities.find((e) => e.name === "Mira");
      expect(mira).toBeDefined();
      expect(
        mira!.facts.some(
          (f) => f.field === "description" && f.value.includes("Archivist of the Clocktower.") && f.source.provider === "lumibooks",
        ),
      ).toBe(true);
      expect(mira!.facts.some((f) => f.value.includes("stolen key"))).toBe(false);
    }
    expect(JSON.stringify(saved)).toBe(savedSnapshot);
  });

  test("ContextSourceSession caches proposals per user+chat, clears on cancel, and keeps report status-only", async () => {
    const session = new ContextSourceSession();
    const report = await session.refresh(
      {
        rpcPool: {
          read: async () => ({
            userId: "u1",
            chatId: "chat-a",
            updatedAt: Date.now(),
            fileStates: {},
            files: { characters: { entities: [{ id: "e1", name: "HiddenName", background: "SecretLore" }] } },
          }),
        },
      } as unknown as SpindleAPI,
      { lumibooks: true, lumiscriptEndpoint: "" },
      "u1",
      "chat-a",
      "req-1",
    );
    expect(report?.sources[0]?.status).toBe("available");
    expect(JSON.stringify(report)).not.toContain("HiddenName");
    expect(JSON.stringify(report)).not.toContain("SecretLore");

    expect(session.getProposals("u1", "chat-a")).toHaveLength(1);
    expect(session.getProposals("u1", "chat-b")).toEqual([]);

    session.cancel("u1");
    expect(session.getProposals("u1", "chat-a")).toEqual([]);
  });

  test("turnView passes companionProposals into view.presentation with provider lumibooks", () => {
    const plan = samplePlan();
    const view = turnView(
      {
        plan,
        jobs: [],
        presentation: projectTurnPresentation(plan),
      } as any,
      [sampleProposal()],
    );
    expect(view.presentation?.version).toBe(2);
    if (view.presentation?.version === 2) {
      const mira = view.presentation.entities.find((e) => e.name === "Mira");
      expect(mira?.facts.some((f) => f.source.provider === "lumibooks" && f.value.includes("Archivist"))).toBe(true);
    }
  });
});
