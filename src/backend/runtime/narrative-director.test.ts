import { expect, test } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { DEFAULT_CONFIG } from "../../config.js";
import { buildEstablishedDocumentsContext, createNarrativeDirectorInterceptor, polishDirectorBriefWithAi } from "./narrative-director.js";
import { chatStatePath } from "./storage.js";
import { filterStoryDnaForActiveBranch } from "./story-dna-projection.js";

test("Wave 1B AI-03: polishDirectorBriefWithAi uses 5,000 token cap and suppresses Gemini thinking", async () => {
  let capturedCall: Record<string, unknown> | null = null;
  const spindle = {
    connections: {
      get: async () => ({ id: "gemini-conn", provider: "google", model: "gemini-2.5-flash" }),
      list: async () => [{ id: "gemini-conn", provider: "google", model: "gemini-2.5-flash", is_default: true }],
    },
    generate: {
      raw: async (req: Record<string, unknown>) => {
        capturedCall = req;
        return { content: "Keep Elena beside the hearth and emphasize the quiet rain outside." };
      },
    },
  } as unknown as SpindleAPI;

  const outcome = await polishDirectorBriefWithAi(spindle, {
    config: { ...DEFAULT_CONFIG, parserConnectionId: "gemini-conn" },
    deterministicBrief: "Location: Hearth\nPresent: Elena",
    recentMessages: [{ role: "assistant", content: "Rain taps against the leaded glass." }],
    signal: new AbortController().signal,
  });

  expect(outcome.usedAi).toBe(true);
  expect(outcome.note).toContain("hearth");
  const params = (capturedCall as any)?.parameters;
  expect(params?.max_tokens).toBe(12000);
  expect(params?.thinkingConfig).toEqual({ thinkingBudget: 0 });
});

test("Wave 1B AI-09/NAR-01: Narrative Director filters out dead swipes and projects active loreEvents", async () => {
  const store = new Map<string, unknown>();
  store.set("config.json", {
    ...DEFAULT_CONFIG,
    enabled: true,
    narrativeDirectorEnabled: true,
    narrativeDirectorMode: "deterministic",
  });
  store.set(chatStatePath("chat-1"), {
    latestScene: {
      sceneId: "s1",
      revision: 0,
      paragraphStart: 0,
      paragraphEnd: 0,
      environment: {
        location: "Observatory",
        timeOfDay: "night",
        weather: "clear",
        lighting: "lantern glow",
        description: "Stone observatory",
        persistentElements: [],
      },
      cast: ["Mira"],
    },
  });
  store.set("chats/chat-1/reading-position.json", {
    key: { chatId: "chat-1", assistantMessageId: "m-live", swipeId: 0, sourceFingerprint: "fp-live1234", revision: 0 },
    paragraphIndex: 0,
  });
  const storyDnaData = {
    locations: {},
    items: {},
    thoughtCabinet: [
      {
        id: "dead-thread",
        title: "Dead Branch Secret",
        category: "mystery",
        description: "Should never leak",
        status: "germinating",
        updatedAt: 1,
        seenInSwipes: ["m-dead::1"],
      },
    ],
    loreEvents: [
      {
        key: { chatId: "chat-1", assistantMessageId: "m-live", swipeId: 0, sourceFingerprint: "fp-live1234", revision: 0 },
        paragraphIndex: 0,
        npcBeliefs: [
          { npc: "Mira", topic: "Lantern Code", belief: "Expects a three-flash signal", status: "knows", isSecret: false, paragraphIndex: 0 },
          { npc: "Mira", topic: "Hidden Dagger", belief: "Carries a poisoned blade", status: "knows", isSecret: true, paragraphIndex: 0 },
        ],
        threadUpdates: [
          { title: "Signal the Harbor", action: "open", summary: "Light the eastern lantern", paragraphIndex: 0 },
        ],
        wardrobeDeltas: [],
      },
    ],
    revision: 1,
  };

  const spindle = {
    permissions: { has: () => true },
    userStorage: {
      getJson: async (path: string, opts: { fallback: unknown }) => {
        if (path.endsWith("story-dna.json")) return storyDnaData;
        return store.get(path) ?? opts.fallback;
      },
    },
    chat: {
      getMessages: async () => [{ id: "m-live", role: "assistant", swipe_id: 0, content: "Live reply" }],
    },
    sendToFrontend: () => {},
  } as unknown as SpindleAPI;

  const interceptor = createNarrativeDirectorInterceptor(spindle);
  const result = await interceptor(
    [{ role: "user", content: "I step up to the railing." }],
    { chatId: "chat-1", generationType: "normal", isDryRun: true } as any,
  );
  const injected = (Array.isArray(result) ? result : (result as any).messages) as Array<{ role: string; content: string }>;
  const note = injected.find((m) => m.role === "system")?.content ?? "";

  expect(note).toContain("Signal the Harbor");
  expect(note).toContain("Lantern Code");
  expect(note).not.toContain("Dead Branch Secret");
  expect(note).not.toContain("Hidden Dagger");
});

test("Established documents sync into Main Story AI context even when Narrative Director is disabled, scoped to active swipes", async () => {
  const store = new Map<string, unknown>();
  store.set("config.json", {
    ...DEFAULT_CONFIG,
    enabled: true,
    narrativeDirectorEnabled: false,
  });
  const storyDnaData = {
    locations: {},
    items: {},
    documents: {
      "doc-live": {
        id: "doc-live",
        name: "Returner Estate Notice",
        kind: "letter",
        aliases: [],
        sections: [],
        autoDiscovered: true,
        composedContent: "Present the brass disc in person at Vault #03 on Trade Row.",
        composedByAi: true,
        seenInSwipes: ["m-live::0"],
      },
      "doc-dead": {
        id: "doc-dead",
        name: "Dead Branch Memo",
        kind: "note",
        aliases: [],
        sections: [],
        autoDiscovered: true,
        composedContent: "This belongs to an abandoned swipe and must not leak.",
        composedByAi: true,
        seenInSwipes: ["m-live::1"],
      },
    },
    thoughtCabinet: [],
    loreEvents: [],
    revision: 2,
  };

  const filtered = filterStoryDnaForActiveBranch(storyDnaData as any, new Set(["m-live::0"]));
  const directBrief = buildEstablishedDocumentsContext(filtered, 2000);
  expect(directBrief).toContain("Returner Estate Notice");
  expect(directBrief).toContain("Vault #03");
  expect(directBrief).not.toContain("Dead Branch Memo");

  const spindle = {
    permissions: { has: () => true },
    userStorage: {
      getJson: async (path: string, opts: { fallback: unknown }) => {
        if (path.endsWith("story-dna.json")) return storyDnaData;
        return store.get(path) ?? opts.fallback;
      },
    },
    chat: {
      getMessages: async () => [{ id: "m-live", role: "assistant", swipe_id: 0, content: "Live reply" }],
    },
    sendToFrontend: () => {},
  } as unknown as SpindleAPI;

  const interceptor = createNarrativeDirectorInterceptor(spindle);
  const result = await interceptor(
    [{ role: "user", content: "What does the notice say?" }],
    { chatId: "chat-1", generationType: "normal", isDryRun: true } as any,
  );
  const injected = (Array.isArray(result) ? result : (result as any).messages) as Array<{ role: string; content: string }>;
  const note = injected.find((m) => m.role === "system")?.content ?? "";

  expect(note).toContain("[Established In-Story Documents — Keep Canon]:");
  expect(note).toContain("Returner Estate Notice");
  expect(note).toContain("Vault #03");
  expect(note).not.toContain("Dead Branch Memo");
});
