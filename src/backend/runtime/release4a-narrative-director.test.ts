import { afterEach, describe, expect, test } from "bun:test";
import type {
  InterceptorContextDTO,
  InterceptorResultDTO,
  LlmMessageDTO,
  SpindleAPI,
} from "lumiverse-spindle-types";
import { registerVisualNovelBackend, type BackendSession } from "./controller.js";
import {
  buildPreTurnDirectorBrief,
  clearDirectorNotes,
  createNarrativeDirectorInterceptor,
  getLatestDirectorNote,
  injectDirectorMessage,
} from "./narrative-director.js";

function createStorageSpindle(options?: {
  config?: Record<string, unknown>;
  chatState?: Record<string, unknown>;
  turnRecord?: Record<string, unknown>;
  storyDna?: Record<string, unknown>;
  hasInterceptorPermission?: boolean;
  generateImpl?: (req: unknown) => Promise<unknown>;
}) {
  const store = new Map<string, unknown>();
  const userPrefix = "user-1::";

  if (options?.config) {
    store.set(`${userPrefix}config.json`, options.config);
  }
  if (options?.chatState) {
    store.set(`${userPrefix}chats/chat-1/state.json`, options.chatState);
  }
  if (options?.turnRecord) {
    store.set(`${userPrefix}turns/chat-1/m1/0.json`, options.turnRecord);
  }
  if (options?.storyDna) {
    store.set(`${userPrefix}chats/chat-1/story-dna.json`, options.storyDna);
  }

  let generateCalls = 0;
  const frontendMessages: Array<{ payload: unknown; userId?: string | undefined }> = [];

  const spindle = {
    on: () => () => {},
    onFrontendMessage: () => () => {},
    sendToFrontend: (payload: unknown, userId?: string) => {
      frontendMessages.push({ payload, userId });
    },
    log: { info: () => {}, warn: () => {}, error: () => {} },
    permissions: {
      has: (perm: string) => (perm === "interceptor" ? options?.hasInterceptorPermission !== false : true),
      getGranted: async () => (options?.hasInterceptorPermission !== false ? ["generation", "interceptor"] : ["generation"]),
      onDenied: () => () => {},
      onChanged: () => () => {},
    },
    userStorage: {
      getJson: async (key: string, opts?: { fallback?: unknown; userId?: string }) => {
        const uid = opts?.userId ?? "owner";
        const val = store.get(`${uid}::${key}`);
        return val === undefined ? (opts?.fallback ?? null) : val;
      },
      setJson: async (key: string, val: unknown, opts?: { userId?: string }) => {
        const uid = opts?.userId ?? "owner";
        store.set(`${uid}::${key}`, val);
      },
      delete: async (key: string, opts?: { userId?: string }) => {
        const uid = opts?.userId ?? "owner";
        store.delete(`${uid}::${key}`);
      },
    },
    connections: {
      list: async () => [{ id: "conn-1", provider: "openrouter", model: "test-model", is_default: true }],
    },
    generate: {
      raw: async (req: unknown) => {
        generateCalls += 1;
        if (options?.generateImpl) return options.generateImpl(req);
        return { content: "Keep Mira and Kael inside the rain-lashed observatory while the storm clock ticks down." };
      },
    },
    imageGen: {
      connections: async () => [],
      generate: async () => ({ imageId: "img-1" }),
    },
  } as unknown as SpindleAPI;

  return {
    spindle,
    getGenerateCalls: () => generateCalls,
    getFrontendMessages: () => frontendMessages,
  };
}

function makeContext(overrides?: Partial<InterceptorContextDTO>): InterceptorContextDTO {
  const controller = new AbortController();
  return {
    userId: "user-1",
    chatId: "chat-1",
    generationId: "gen-1",
    generationType: "normal",
    isDryRun: false,
    presetId: "preset-1",
    presetMetadata: null,
    personaId: "persona-1",
    characterId: "char-1",
    personaAddonStates: {},
    mainDispatch: {
      source: "main",
      descriptor: null,
      connectionDispatchRevision: null,
      dispatchKind: null,
    },
    prefillCarrier: {} as InterceptorContextDTO["prefillCarrier"],
    interceptorDeadlineAt: Date.now() + 8000,
    boundWorkDeadlineAt: Date.now() + 8000,
    signal: controller.signal,
    ...overrides,
  };
}

const sampleMessages: LlmMessageDTO[] = [
  { role: "system", content: "Base system prompt" },
  { role: "assistant", content: "Rain drummed against the brass dome." },
  { role: "user", content: "I check the cracked astrolabe." },
];

const sampleTurnKey = {
  chatId: "chat-1",
  assistantMessageId: "m1",
  swipeId: "0",
  revision: 0,
  sourceFingerprint: "fp-12345678",
};

const sampleTurnRecord = {
  schemaVersion: 1,
  speaker: "Mira",
  status: "ready",
  jobs: [],
  updatedAt: "2026-12-12T00:00:00.000Z",
  plan: {
    schemaVersion: 1,
    key: sampleTurnKey,
    paragraphs: [{ index: 0, sourceIndex: 0, text: "Rain drummed against the brass dome." }],
    scenes: [
      {
        sceneId: "scene-1",
        revision: 0,
        startParagraph: 0,
        environment: {
          location: "Observatory Dome",
          description: "A glass-and-brass observatory dome overlooking the bay.",
          persistentElements: ["brass astrolabe"],
        },
        cast: ["Mira", "Kael"],
        continuity: { revision: 0, characters: {}, facts: {} },
        basePrompt: "glass observatory dome",
        cameraLock: {
          framing: "medium",
          angle: "eye-level",
          perspective: "natural",
          subjectAnchor: "center",
          horizon: "mid",
          safeDialogueRegion: "bottom",
          aspectRatio: "16:9",
        },
        compositionLock: "Mira and Kael by the astrolabe",
      },
    ],
    visualCues: [],
    initialContinuity: { revision: 0, characters: {}, facts: {} },
    terminalContinuity: { revision: 0, characters: {}, facts: {} },
    planningStatus: "planned",
    createdAt: "2026-12-12T00:00:00.000Z",
    rpgState: {
      vitals: {},
      quests: [{ id: "q1", title: "Seal the Rift", objective: "Align the brass rings", status: "active" }],
      atlas: { nodes: [], edges: [] },
      turnsSinceProgress: 3,
    },
  },
};

const sampleStoryDna = {
  locations: {},
  items: {},
  thoughtCabinet: [
    { id: "t1", title: "Cracked Astrolabe", category: "mystery", description: "Needs alignment", status: "active" },
  ],
  npcBeliefs: {
    Mira: [
      { topic: "Astrolabe", belief: "Thinks the brass ring is jammed", knowsSecret: false, knowledgeStatus: "knows" },
      { topic: "Traitor", belief: "Secretly sabotaged the lock", knowsSecret: true, knowledgeStatus: "knows" },
    ],
  },
  worldClocks: {
    clocks: [{ id: "c1", title: "Storm Wall", kind: "deadline", steps: 4, paused: false }],
    events: [{
      id: "e1",
      clockId: "c1",
      position: { version: 1, key: sampleTurnKey, paragraphIndex: 0 },
      rawFingerprint: "fp-12345678",
      kind: "correct",
      value: 3,
      note: "rising",
    }],
  },
};

let activeSession: BackendSession | null = null;
afterEach(() => {
  activeSession?.dispose();
  activeSession = null;
  clearDirectorNotes();
});

describe("Release 4A: Opt-In Pre-Turn Narrative Director", () => {
  test("returns messages untouched when narrativeDirectorEnabled is false (default)", async () => {
    const { spindle, getGenerateCalls } = createStorageSpindle({
      config: { enabled: true, narrativeDirectorEnabled: false },
      chatState: { activeTurnPath: "turns/chat-1/m1/0.json" },
      turnRecord: sampleTurnRecord,
      storyDna: sampleStoryDna,
    });

    const handler = createNarrativeDirectorInterceptor(spindle);
    const result = await handler(sampleMessages, makeContext());

    expect(result).toBe(sampleMessages);
    expect(getGenerateCalls()).toBe(0);
  });

  test("deterministic mode injects scene, cast, clocks, storylets, quests, and public beliefs before final user message", async () => {
    const { spindle, getGenerateCalls } = createStorageSpindle({
      config: { enabled: true, narrativeDirectorEnabled: true, narrativeDirectorMode: "deterministic" },
      chatState: { activeTurnPath: "turns/chat-1/m1/0.json" },
      turnRecord: sampleTurnRecord,
      storyDna: sampleStoryDna,
    });

    const handler = createNarrativeDirectorInterceptor(spindle);
    const result = (await handler(sampleMessages, makeContext())) as InterceptorResultDTO;

    expect(getGenerateCalls()).toBe(0);
    expect(result.messages).toHaveLength(4);
    expect(result.messages[2]?.role).toBe("system");
    expect(result.messages[3]?.role).toBe("user");
    expect(result.breakdown).toEqual([{ messageIndex: 2, name: "Lumiglyphics Narrative Director" }]);

    const injected = String(result.messages[2]?.content);
    expect(injected).toContain("Current Scene: Observatory Dome");
    expect(injected).toContain("Present Cast: Mira, Kael");
    expect(injected).toContain("Active World Clocks: [deadline] Storm Wall (3/4)");
    expect(injected).toContain("Open Storylets: [active] Cracked Astrolabe");
    expect(injected).toContain("Open Quests: Seal the Rift: Align the brass rings");
    expect(injected).toContain("Thinks the brass ring is jammed");
    expect(injected).not.toContain("Secretly sabotaged the lock");
  });

  test("skips quiet generations and respects missing interceptor permission", async () => {
    const { spindle } = createStorageSpindle({
      config: { enabled: true, narrativeDirectorEnabled: true },
      chatState: { activeTurnPath: "turns/chat-1/m1/0.json" },
      turnRecord: sampleTurnRecord,
      hasInterceptorPermission: false,
    });

    const handler = createNarrativeDirectorInterceptor(spindle);
    expect(await handler(sampleMessages, makeContext())).toBe(sampleMessages);

    const permitted = createStorageSpindle({
      config: { enabled: true, narrativeDirectorEnabled: true },
      chatState: { activeTurnPath: "turns/chat-1/m1/0.json" },
      turnRecord: sampleTurnRecord,
      hasInterceptorPermission: true,
    });
    const quietHandler = createNarrativeDirectorInterceptor(permitted.spindle);
    expect(await quietHandler(sampleMessages, makeContext({ generationType: "quiet" }))).toBe(sampleMessages);
  });

  test("ai-assisted mode polishes on live turns, skips LLM on dry-run, and falls back on error", async () => {
    const live = createStorageSpindle({
      config: { enabled: true, narrativeDirectorEnabled: true, narrativeDirectorMode: "ai-assisted" },
      chatState: { activeTurnPath: "turns/chat-1/m1/0.json" },
      turnRecord: sampleTurnRecord,
      storyDna: sampleStoryDna,
    });

    const liveHandler = createNarrativeDirectorInterceptor(live.spindle);
    const liveRes = (await liveHandler(sampleMessages, makeContext({ isDryRun: false }))) as InterceptorResultDTO;
    expect(live.getGenerateCalls()).toBe(1);
    expect(String(liveRes.messages[2]?.content)).toContain("Keep Mira and Kael inside the rain-lashed observatory");

    const dryRes = (await liveHandler(sampleMessages, makeContext({ isDryRun: true }))) as InterceptorResultDTO;
    expect(live.getGenerateCalls()).toBe(1);
    expect(String(dryRes.messages[2]?.content)).toContain("Current Scene: Observatory Dome");
    expect(live.getFrontendMessages()).toHaveLength(1);
    expect((live.getFrontendMessages()[0]?.payload as { type: string; usedAi: boolean }).type).toBe("vn_director_note");
    expect((live.getFrontendMessages()[0]?.payload as { usedAi: boolean }).usedAi).toBe(true);
    expect(getLatestDirectorNote("user-1", "chat-1")?.usedAi).toBe(true);

    const failing = createStorageSpindle({
      config: { enabled: true, narrativeDirectorEnabled: true, narrativeDirectorMode: "ai-assisted" },
      chatState: { activeTurnPath: "turns/chat-1/m1/0.json" },
      turnRecord: sampleTurnRecord,
      storyDna: sampleStoryDna,
      generateImpl: async () => { throw new Error("Provider offline"); },
    });
    const failHandler = createNarrativeDirectorInterceptor(failing.spindle);
    const failRes = (await failHandler(sampleMessages, makeContext())) as InterceptorResultDTO;
    expect(failing.getGenerateCalls()).toBe(1);
    expect(String(failRes.messages[2]?.content)).toContain("Current Scene: Observatory Dome");
  });

  test("helper edge cases: buildPreTurnDirectorBrief empty state and injectDirectorMessage positioning", () => {
    expect(buildPreTurnDirectorBrief({})).toBe("");
    const noUser = injectDirectorMessage([{ role: "assistant", content: "Hi" }], "Keep steady.");
    expect(noUser.breakdown).toEqual([{ messageIndex: 0, name: "Lumiglyphics Narrative Director" }]);
    expect(noUser.messages[0]?.role).toBe("system");
  });

  test("registerVisualNovelBackend registers interceptor and disposes cleanly", () => {
    const { spindle } = createStorageSpindle();
    let registeredCount = 0;
    let disposedCount = 0;
    (spindle as unknown as { registerInterceptor: SpindleAPI["registerInterceptor"] }).registerInterceptor = () => {
      registeredCount += 1;
      return () => {
        disposedCount += 1;
      };
    };

    activeSession = registerVisualNovelBackend(spindle);
    expect(registeredCount).toBe(1);
    activeSession.dispose();
    expect(disposedCount).toBe(1);
  });
});
