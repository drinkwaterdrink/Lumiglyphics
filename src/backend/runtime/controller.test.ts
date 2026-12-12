import {selectPresentationSnapshot} from '../../shared/presentation-selectors.js';
import { normalizeConfig } from "../../config.js";
import { templateSnapshot } from "../../shared/image-templates.js";
import { describe, expect, test } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { AssetJobSchema, TurnPlanSchema, type AssetJob } from "../../shared/contracts.js";
import { markAssetReady, registerVisualNovelBackend, sendState, turnView, turnViewWithAudio, viewRegistry } from "./controller.js";
import { chatStatePath, singleCharacterStatePath, turnPath, saveTurnRecord, saveChatState, type StoredChatState, type StoredTurnRecord } from "./storage.js";
import { seedSingleCharacter } from "../core/visual-state.js";
import { SINGLE_CHARACTER_SCHEMA_VERSION } from "../../shared/character.js";
import { readBranchChronicle } from "./branch-chronicle.js";
import { fingerprintForMessage } from "./planner.js";
import { loadConfig, saveReadingPosition, updateConfig } from "./storage.js";
import { handleStoryDnaRequest } from "./story-dna-workflow.js";
import { visibleClockProgress, type WorldClockCommand, type WorldClockLedger } from "../../shared/world-clocks.js";
import { changeRehearsalPreset, sceneLook } from "../../shared/reader-preferences.js";

const now = new Date().toISOString();
const key = {
  chatId: "chat",
  assistantMessageId: "message",
  swipeId: 0,
  sourceFingerprint: "12345678abcdef",
  revision: 0
};

const plan = TurnPlanSchema.parse({
  schemaVersion: 1,
  key,
  paragraphs: [{ index: 0, sourceIndex: 0, text: "The door opens." }],
  scenes: [{
    sceneId: "scene",
    revision: 0,
    startParagraph: 0,
    environment: {
      location: "Library",
      timeOfDay: "night",
      weather: null,
      lighting: "lamplight",
      description: "A quiet library.",
      persistentElements: []
    },
    cast: ["Mira"],
    continuity: { revision: 0, characters: {}, facts: {} },
    basePrompt: "quiet library at night",
    cameraLock: {
      framing: "medium wide",
      angle: "eye level",
      perspective: "fixed",
      lens: "50mm",
      subjectAnchor: "center",
      horizon: "upper third",
      safeDialogueRegion: "lower third",
      aspectRatio: "16:9"
    },
    compositionLock: "Mira centered",
    activeAssetId: null,
    priorSceneId: null
  }],
  visualCues: [{
    cueId: "cue",
    paragraphIndex: 0,
    sceneId: "scene",
    sceneRevision: 0,
    kind: "flattened_scene",
    action: null,
    expression: null,
    promptDelta: "Mira looks toward the door",
    assetJobId: "job"
  }],
  choices: [],
  initialContinuity: { revision: 0, characters: {}, facts: {} },
  continuityDeltas: [],
  terminalContinuity: { revision: 0, characters: {}, facts: {} },
  planningStatus: "planned",
  createdAt: now
});

test('turn views transport scoped effect caps and ignore misaligned optional arrays',()=>{
 const saved={schemaVersion:1,speaker:'Mira',status:'ready',plan:{...plan,effectLimits:['off']},jobs:[],updatedAt:now} as StoredTurnRecord;
 expect(turnView({...saved,plan:{...plan,backgroundHoldStarts:[0]}}).backgroundHoldStarts).toEqual([0]);
 expect(turnView({...saved,plan:{...plan,backgroundHoldStarts:[0,0]}}).backgroundHoldStarts).toBeUndefined();
 expect(turnView(saved).effectLimits).toEqual(['off']);
 expect(turnView({...saved,plan:{...plan,effectLimits:['off','gentle']}}).effectLimits).toBeUndefined();
 expect(turnView({...saved,plan:{...plan,musicLimits:['quiet']}}).musicLimits).toEqual(['quiet']);
 expect(turnView({...saved,plan:{...plan,musicLimits:['quiet','mute']}}).musicLimits).toBeUndefined();
});

function generatedJob(): AssetJob {
  return {
    jobId: "job",
    ownerTurnKey: key,
    sceneId: "scene",
    sceneRevision: 0,
    paragraphIndex: 0,
    promptFingerprint: "prompt-fingerprint",
    provider: "image:default",
    priority: "visible",
    status: "generated",
    imageId: "image",
    imageUrl: "/api/v1/images/image",
    error: null,
    queuedAt: now,
    startedAt: now,
    generatedAt: now,
    readyAt: null,
    finishedAt: null
  };
}

function runtime(record: StoredTurnRecord): { spindle: SpindleAPI; writes: Map<string, unknown>; sent: unknown[] } {
  const path = turnPath("chat", "message", 0);
  const state: StoredChatState = {
    schemaVersion: 1,
    activeTurnPath: path,
    latestScene: plan.scenes[0]!,
    terminalContinuity: plan.terminalContinuity,
    updatedAt: now
  };
  const data = new Map<string, unknown>([[chatStatePath("chat"), state], [path, record]]);
  const writes = new Map<string, unknown>();
  const sent: unknown[] = [];
  const spindle = {
    userStorage: {
      getJson: async (storagePath: string, options: { fallback: unknown }) => data.get(storagePath) ?? options.fallback,
      setJson: async (storagePath: string, value: unknown) => {
        data.set(storagePath, value);
        writes.set(storagePath, value);
      }
    },
    sendToFrontend: (message: unknown) => { sent.push(message); }
  } as unknown as SpindleAPI;
  return { spindle, writes, sent };
}

describe("runtime asset readiness", () => {
  test('an unfunded overlapping cache candidate cannot block an existing generated image acknowledgement',async()=>{
    const affected={...structuredClone(plan),cacheCues:[{...plan.visualCues[0]!,cueId:'unfunded-cue',assetJobId:'unfunded-job'}]};
    const record:StoredTurnRecord={schemaVersion:1,speaker:'Mira',status:'ready',plan:affected,jobs:[generatedJob()],updatedAt:now};
    const f=runtime(record);
    await markAssetReady(f.spindle,{type:'vn_asset_ready',chatId:'chat',messageId:'message',jobId:'job',sourceFingerprint:key.sourceFingerprint});
    const saved=f.writes.get(turnPath('chat','message',0)) as StoredTurnRecord;
    expect(saved.jobs[0]?.status).toBe('browser_ready');expect(saved.jobs[0]?.imageId).toBe(record.jobs[0]?.imageId);
    expect(saved.plan.cacheCues).toEqual([]);expect(saved.plan.visualCues).toEqual(plan.visualCues);
    expect(record.plan.cacheCues).toHaveLength(1);
  });
  test('cache recovery cannot hide a cue with a saved job or a different plan error',async()=>{
    for(const protectedCase of ['saved-job','wrong-scene']){
      const affected={...structuredClone(plan),cacheCues:[{...plan.visualCues[0]!,cueId:'extra-cue',assetJobId:'extra-job',...(protectedCase==='wrong-scene'?{sceneId:'not-the-scene'}:{})}]};
      const f=runtime({schemaVersion:1,speaker:'Mira',status:'ready',plan:affected,jobs:protectedCase==='saved-job'?[generatedJob(),{...generatedJob(),jobId:'extra-job',provider:'cache'}]:[generatedJob()],updatedAt:now});
      await expect(markAssetReady(f.spindle,{type:'vn_asset_ready',chatId:'chat',messageId:'message',jobId:'job',sourceFingerprint:key.sourceFingerprint})).rejects.toThrow();
      expect(f.writes.size).toBe(0);
    }
  });
  for (const selection of [null, "turns/chat/new/0.json"]) {
    test(`readiness does not restore a selection changed to ${selection}`, async () => {
      const record: StoredTurnRecord = { schemaVersion: 1, speaker: "Mira", status: "ready", plan, jobs: [generatedJob()], updatedAt: now };
      const f = runtime(record);
      const gate = deferred<void>();
      const original = f.spindle.userStorage.getJson.bind(f.spindle.userStorage);
      let blocked = false;
      f.spindle.userStorage.getJson = (async (...args: Parameters<typeof original>) => {
        const value = await original(...args);
        if (args[0] === chatStatePath("chat") && !blocked) { blocked = true; await gate.promise; }
        return value;
      }) as typeof original;
      const acknowledging = markAssetReady(f.spindle, { type: "vn_asset_ready", chatId: "chat", messageId: "message", jobId: "job", sourceFingerprint: key.sourceFingerprint });
      await waitFor(() => blocked);
      await saveChatState(f.spindle, "chat", { schemaVersion: 1, activeTurnPath: selection, latestScene: null, terminalContinuity: null, updatedAt: now });
      gate.resolve();
      await acknowledging;
      expect(f.writes.has(turnPath("chat", "message", 0))).toBe(false);
      expect(f.sent).toHaveLength(0);
    });
  }
  test("a queued acknowledgement cannot restore a replaced turn snapshot", async () => {
    const record: StoredTurnRecord = { schemaVersion: 1, speaker: "Mira", status: "ready", plan, jobs: [generatedJob()], updatedAt: now };
    const f = runtime(record);
    const gate = deferred<void>();
    const original = f.spindle.userStorage.setJson.bind(f.spindle.userStorage);
    let blocked = false;
    f.spindle.userStorage.setJson = (async (...args: Parameters<typeof original>) => {
      if (!blocked) { blocked = true; await gate.promise; }
      return original(...args);
    }) as typeof original;
    const replacement = { ...record, speaker: "Replacement", plan: { ...plan, key: { ...key, revision: 1 } } };
    const saving = saveTurnRecord(f.spindle, turnPath("chat", "message", 0), replacement);
    await waitFor(() => blocked);
    const acknowledging = markAssetReady(f.spindle, { type: "vn_asset_ready", chatId: "chat", messageId: "message", jobId: "job", sourceFingerprint: key.sourceFingerprint, revision: 0 } as any);
    await new Promise(resolve => setTimeout(resolve, 0));
    gate.resolve();
    await Promise.all([saving, acknowledging]);
    const stored = f.writes.get(turnPath("chat", "message", 0)) as StoredTurnRecord;
    expect(stored.speaker).toBe("Replacement");
    expect(stored.jobs[0]?.status).toBe("generated");
    expect(f.sent).toHaveLength(0);
  });

  test("an old image acknowledgement cannot ready a replacement with the same job id", async () => {
    const record: StoredTurnRecord = { schemaVersion: 1, speaker: "Mira", status: "ready", plan, jobs: [{ ...generatedJob(), imageId: "replacement", imageUrl: "/replacement" }], updatedAt: now };
    const f = runtime(record);
    await markAssetReady(f.spindle, { type: "vn_asset_ready", chatId: "chat", messageId: "message", jobId: "job", sourceFingerprint: key.sourceFingerprint, revision: 0, swipeId: 0, imageId: "image", imageUrl: "/api/v1/images/image" } as any);
    expect(f.writes.size).toBe(0);
    expect(f.sent).toHaveLength(0);
  });
  test("failed replacements expose the previous usable picture and preserve request inspection", () => {
    const record: StoredTurnRecord = { schemaVersion: 1, speaker: "Mira", status: "ready", plan, jobs: [{ ...generatedJob(), status: "failed", imageId: null, imageUrl: null }], previousImages: { job: { imageId: "original", imageUrl: "/original" } }, updatedAt: now };
    expect(turnView(record).assets[0]?.imageUrl).toBe("/original");
    expect(turnView(record).assets[0]?.status).toBe("failed");
    expect(turnView(record).assets[0]?.previousImage).toBe(true);
  });
  test("turn views expose the stable job identity", () => {
    const record: StoredTurnRecord = { schemaVersion: 1, speaker: "Mira", status: "ready", plan, jobs: [generatedJob()], updatedAt: now };
    expect(turnView(record).assets[0]?.jobId).toBe("job");
  });

  test("persists browser readiness only for the active fingerprint", async () => {
    const record: StoredTurnRecord = { schemaVersion: 1, speaker: "Mira", status: "ready", plan, jobs: [generatedJob()], updatedAt: now };
    const { spindle, writes, sent } = runtime(record);
    await markAssetReady(spindle, {
      type: "vn_asset_ready",
      chatId: "chat",
      messageId: "message",
      jobId: "job",
      sourceFingerprint: key.sourceFingerprint
    });
    const stored = writes.get(turnPath("chat", "message", 0)) as StoredTurnRecord;
    expect(stored.jobs[0]?.status).toBe("browser_ready");
    expect(stored.jobs[0]?.readyAt).toBeString();
    expect((sent[0] as { asset: AssetJob }).asset.status).toBe("browser_ready");
  });

  test("ignores readiness from an obsolete turn", async () => {
    const record: StoredTurnRecord = { schemaVersion: 1, speaker: "Mira", status: "ready", plan, jobs: [generatedJob()], updatedAt: now };
    const { spindle, writes, sent } = runtime(record);
    await markAssetReady(spindle, {
      type: "vn_asset_ready",
      chatId: "chat",
      messageId: "message",
      jobId: "job",
      sourceFingerprint: "obsolete-fingerprint"
    });
    expect(writes.size).toBe(0);
    expect(sent).toHaveLength(0);
  });
});


type PlanningMsg = {
  id: string;
  content: string;
  is_user: boolean;
  name: string;
};

function planningRuntime(
  messages: PlanningMsg[],
  options: {
    initial?: ReadonlyMap<string, unknown>;
    generateRaw?: () => unknown;
  } = {}
): {
  spindle: SpindleAPI;
  data: Map<string, unknown>;
  sent: Array<Record<string, unknown>>;
  generateCalls: () => number;
} {
  const data = new Map<string, unknown>(options.initial ?? []);
  data.set("config.json", { generateImages: false, maxImagesPerTurn: 4, includeCharacterContext: false, includePersonaContext: false, includeLorebookContext: false });
  const sent: Array<Record<string, unknown>> = [];
  let generateCalls = 0;
  const spindle = {
    userStorage: {
      getJson: async (path: string, readOptions: { fallback: unknown }) => data.get(path) ?? readOptions.fallback,
      setJson: async (path: string, value: unknown) => { data.set(path, value); }
    },
    chat: {
      getMessages: async () => messages.map((m) => ({
        ...m,
        chat_id: "chat-controller",
        index_in_chat: 1,
        send_date: 1,
        swipe_id: 0,
        swipes: [m.content],
        swipe_dates: [1],
        extra: {},
        parent_message_id: m.is_user ? null : "user-1",
        branch_id: null,
        created_at: 1,
        role: m.is_user ? "user" : "assistant"
      }))
    },
    generate: {
      raw: async () => {
        generateCalls += 1;
        if (options.generateRaw) return { content: JSON.stringify(options.generateRaw()) };
        throw new Error("planner unavailable");
      }
    },
    sendToFrontend: (payload: Record<string, unknown>) => { sent.push(payload); },
    log: { warn() {}, error() {}, info() {} }
  } as unknown as SpindleAPI;
  return { spindle, data, sent, generateCalls: () => generateCalls };
}

function singleCharacterPayload(description: string) {
  return {
    scenes: [{
      startParagraph: 0,
      boundary: { claimedNewScene: true, reason: "initial", location: "Observatory", timeOfDay: "night", majorTimeJump: false, environmentReplacement: false, forced: false },
      environment: { location: "Observatory", timeOfDay: "night", weather: null, lighting: "lantern light", description: "An old observatory", persistentElements: ["brass telescope"] },
      cast: ["Mira"],
      basePrompt: "old observatory, brass telescope",
      compositionLock: "Mira centered"
    }],
    cues: [{ paragraphIndex: 0 }],
    choices: [],
    characters: [{ name: "Mira", description }]
  };
}

describe("single-character planning flow", () => {
  test("persists the terminal subject and wardrobe without rewriting the opening scene", async () => {
    const runtime = planningRuntime([
      { id: "assistant-timeline", content: "Mira listens.\n\nA visitor enters.", is_user: false, name: "Scenario" }
    ], { generateRaw: () => ({ ...singleCharacterPayload("silver hair, green eyes"),
      cues: [{ paragraphIndex: 0, character: "Mira" }, { paragraphIndex: 1, character: "Visitor", attire: "blue pajamas" }],
      characters: [{ name: "Mira", description: "silver hair, green eyes" }, { name: "Visitor", description: "red hair, blue eyes" }]
    }) });
    await sendState(runtime.spindle, "chat-controller", "user-timeline", { viewOpen: true });
    const state = runtime.data.get(chatStatePath("chat-controller")) as StoredChatState;
    const record = runtime.data.get(state.activeTurnPath!) as StoredTurnRecord;
    expect(record.plan.scenes[0]?.character).toBe("Mira");
    expect(record.plan.scenes[0]?.attire).toBeNull();
    expect(state.latestScene?.character).toBe("Visitor");
    expect(state.latestScene?.attire).toBe("blue pajamas");
    expect(state.latestScene?.identityPrompt).toBe("red hair, blue eyes");
    const roster = runtime.data.get("chats/chat-controller/characters.json") as Record<string, string>;
    expect(roster.Mira).toBe("silver hair, green eyes");
    expect(roster.Visitor).toBe("red hair, blue eyes");
  });

  test("seeds the single-character state once from the planner on a fresh chat", async () => {
    const runtime = planningRuntime([
      { id: "user-1", content: "Open the door.", is_user: true, name: "User" },
      { id: "assistant-1", content: "Mira steps forward.", is_user: false, name: "Mira" }
    ], { generateRaw: () => singleCharacterPayload("silver hair, green eyes") });

    await sendState(runtime.spindle, "chat-controller", "user-1", { viewOpen: true });

    const stored = runtime.data.get(singleCharacterStatePath("chat-controller")) as Record<string, unknown>;
    expect(stored.schemaVersion).toBe(SINGLE_CHARACTER_SCHEMA_VERSION);
    expect((stored.protagonist as Record<string, unknown>).name).toBe("Mira");
    expect((stored.protagonist as Record<string, unknown>).tags).toEqual(["silver hair", "green eyes"]);
  });

  test("freezes the seeded identity on a later plan even if the planner drifts", async () => {
    const seeded = seedSingleCharacter("Mira", "brown hair, violet eyes");
    const runtime = planningRuntime([
      { id: "user-2", content: "Continue.", is_user: true, name: "User" },
      { id: "assistant-2", content: "A new scene begins.", is_user: false, name: "Mira" }
    ], {
      initial: new Map<string, unknown>([[singleCharacterStatePath("chat-controller"), seeded]]),
      generateRaw: () => singleCharacterPayload("silver hair, green eyes, red coat")
    });

    await sendState(runtime.spindle, "chat-controller", "user-1", { viewOpen: true });

    const stored = runtime.data.get(singleCharacterStatePath("chat-controller")) as Record<string, unknown>;
    // Frozen identity wins; the planner's drifted description is ignored.
    expect((stored.protagonist as Record<string, unknown>).name).toBe("Mira");
    expect((stored.protagonist as Record<string, unknown>).tags).toEqual(["brown hair", "violet eyes"]);
  });

  test("re-sends a valid stored turn without re-planning (reuse guard)", async () => {
    const record: StoredTurnRecord = { schemaVersion: 1, speaker: "Mira", status: "ready", plan, jobs: [], updatedAt: now };
    const path = turnPath("chat", "message", 0);
    const state: StoredChatState = {
      schemaVersion: 1,
      activeTurnPath: path,
      latestScene: plan.scenes[0]!,
      terminalContinuity: plan.terminalContinuity,
      updatedAt: now
    };
    const runtime = planningRuntime([], {
      initial: new Map<string, unknown>([
        [chatStatePath("chat"), state],
        [path, record]
      ]),
      generateRaw: () => { throw new Error("must not re-plan"); }
    });

    await sendState(runtime.spindle, "chat", "user-1", { viewOpen: true });

    // The stored turn is returned as-is; the planner is never invoked again.
    expect(runtime.sent[0]).toMatchObject({ type: "vn_state", chatId: "chat", turn: { messageId: "message" } });
    expect(runtime.generateCalls()).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// GENERATION_STARTED abort / ownership invalidation
// ---------------------------------------------------------------------------

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

async function waitFor(condition: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error("Timed out waiting for condition");
    await new Promise<void>((resolve) => setTimeout(resolve, 5));
  }
}

const generationContent = "First paragraph.\n\nSecond paragraph.";

function generationPayload(cues: number[]) {
  return {
    scenes: [{
      startParagraph: 0,
      boundary: { claimedNewScene: true, reason: "initial", location: "Observatory", timeOfDay: "night", majorTimeJump: false, environmentReplacement: false, forced: false },
      environment: { location: "Observatory", timeOfDay: "night", weather: null, lighting: "lantern light", description: "An old observatory", persistentElements: ["brass telescope"] },
      cast: ["Mira"],
      basePrompt: "old observatory, brass telescope",
      compositionLock: "Mira centered"
    }],
    cues: cues.map((paragraphIndex) => ({ paragraphIndex })),
    choices: [],
    characters: [{ name: "Mira", description: "silver hair, green eyes" }]
  };
}

function generationFixture() {
  let frontend: (payload: unknown, userId: string) => void = () => {};
  const handlers = new Map<string, Array<(...args: unknown[]) => void>>();
  const data = new Map<string, unknown>();
  const sent: unknown[] = [];
  const gates: Array<{ resolve: (value: { imageId: string; imageUrl?: string | null }) => void; reject: (reason?: unknown) => void }> = [];
  data.set("config.json", {
    generateImages: true,
    reviewImages: false,
    maxImagesPerTurn: 2,
    imageConcurrency: 1,
    includeCharacterContext: false,
    includePersonaContext: false,
    includeLorebookContext: false
  });
  const spindle = {
    on: (event: string, handler: (...args: unknown[]) => void) => {
      const list = handlers.get(event) ?? [];
      list.push(handler);
      handlers.set(event, list);
    },
    onFrontendMessage: (handler: typeof frontend) => { frontend = handler; },
    userStorage: {
      getJson: async (path: string, options: { fallback: unknown }) => data.get(path) ?? options.fallback,
      setJson: async (path: string, value: unknown) => { data.set(path, value); }
    },
    chat: {
      getMessages: async () => [{
        id: "assistant-1",
        content: generationContent,
        is_user: false,
        name: "Mira",
        chat_id: "chat",
        index_in_chat: 1,
        send_date: 1,
        swipe_id: 0,
        swipes: [generationContent],
        swipe_dates: [1],
        extra: {},
        parent_message_id: "user-1",
        branch_id: null,
        created_at: 1
      }]
    },
    generate: {
      raw: async () => ({ content: JSON.stringify(generationPayload([0, 1])) })
    },
    imageGen: {
      generate: async () => {
        const gate = deferred<{ imageId: string; imageUrl?: string | null }>();
        gates.push(gate);
        return gate.promise;
      }
    },
    sendToFrontend: (message: unknown) => { sent.push(message); },
    log: { warn() {}, error() {}, info() {} }
  } as unknown as SpindleAPI;
  const fire = (event: string, ...args: unknown[]) => {
    for (const handler of handlers.get(event) ?? []) handler(...args);
  };
  const assetStatuses = (): string[] => (sent as Array<Record<string, unknown>>)
    .filter((message) => message.type === "vn_asset")
    .map((message) => (message.asset as Record<string, unknown>).status as string);
  return { spindle, fire, data, sent, gates, assetStatuses, request: (payload: unknown, userId = "review-user") => frontend(payload, userId) };
}

test('preparation preview arrives before the planning model settles and is view-session scoped',async()=>{
 const f=generationFixture(),gate=deferred<any>();let calls=0;
 f.spindle.generate.raw=async()=>{calls++;return gate.promise;};
 registerVisualNovelBackend(f.spindle);
 void sendState(f.spindle,'chat','preview-user',{viewOpen:true,requestId:'preview-session'});
 await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_narrative_preview'));
 const preview=f.sent.find((m:any)=>m.type==='vn_narrative_preview') as any;
 expect(preview).toMatchObject({chatId:'chat',messageId:'assistant-1',sessionId:'preview-session',swipeId:0});
 expect(preview.paragraphs.length).toBeGreaterThan(0);expect(f.gates).toHaveLength(0);
 expect(f.sent.some((m:any)=>m.type==='vn_turn')).toBe(false);
 await waitFor(()=>calls>0);expect(calls).toBe(1);
 gate.resolve({content:JSON.stringify(generationPayload([0,1]))});
 await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_turn'));
 const final=f.sent.find((m:any)=>m.type==='vn_turn') as any;
 expect(preview.paragraphs).toEqual(final.turn.paragraphs);expect(preview.sourceFingerprint).toBe(final.turn.sourceFingerprint);
 f.request({type:'vn_view',chatId:'chat',open:false},'preview-user');
});

test('closing the reader before narrative preparation suppresses the optional preview',async()=>{
 const f=generationFixture(),gate=deferred<any[]>(),original=f.spindle.chat.getMessages.bind(f.spindle.chat);let reads=0;
 f.spindle.chat.getMessages=async(...args:any[])=>{reads++;if(reads===2)return gate.promise;return original(...args as [string]);};
 registerVisualNovelBackend(f.spindle);
 void sendState(f.spindle,'chat','closed-preview',{viewOpen:true,requestId:'closed-session'});
 await waitFor(()=>reads===2);f.request({type:'vn_view',chatId:'chat',open:false},'closed-preview');
 gate.resolve(await original('chat'));await new Promise(resolve=>setTimeout(resolve,25));
 expect(f.sent.some((m:any)=>m.type==='vn_narrative_preview')).toBe(false);expect(f.gates).toHaveLength(0);
});

test('Sidecar resumes interrupted enrichment, grounds references and preserves literal documents after a partial result', async () => {
  const f = generationFixture();
  const original = (await f.spindle.chat.getMessages('chat'))[0]!;
  f.spindle.chat.getMessages = async () => [{
    ...original,
    content: 'Mira has silver hair. Mira opens the sealed letter. The sealed letter reads: "Meet me at dawn."\n\n' +
      'Mira suspects the ferry is late. She puts on a green coat and decides to meet the ferryman.\n\n' +
      '<soul_deliberation>{"whisper":"Private observatory direction"}</soul_deliberation>\n\n' +
      '<oracle_paths>\n@moon|Stay here|I wait here.|Private oracle consequence\n</oracle_paths>',
  }];
  f.data.set('config.json', {
    generateImages: false, collectEntityReferences: true, tooltips: { enabled: true },
    includeCharacterContext: false, includePersonaContext: false, includeLorebookContext: false,
  });
  const abandoned = deferred<any>();
  const sidecar = deferred<any>();
  let scans = 0;
  let sidecarInput = '';
  f.spindle.generate.raw = (async (request: any) => {
    if (request.messages[0]?.content?.includes('Master Narrative Sidecar Curator')) {
      scans += 1;
      sidecarInput = JSON.stringify(request.messages);
      return scans === 1 ? abandoned.promise : sidecar.promise;
    }
    return { content: JSON.stringify(generationPayload([])) };
  }) as typeof f.spindle.generate.raw;
  registerVisualNovelBackend(f.spindle);
  try {
    await sendState(f.spindle, 'chat', 'sidecar-readiness', { viewOpen: true });
    await waitFor(() => scans === 1);
    expect(sidecarInput).toContain('Mira opens the sealed letter.');
    expect(sidecarInput).not.toContain('Private observatory direction');
    expect(sidecarInput).not.toContain('Private oracle consequence');
    expect(f.sent.some((m: any) => m.type === 'vn_turn' && m.turn.status === 'ready')).toBe(true);
    expect(f.sent.some((m: any) => m.type === 'vn_turn_lore_patch')).toBe(false);
    await sendState(f.spindle, 'chat', 'sidecar-readiness', { viewOpen: false });
    abandoned.resolve({ content: JSON.stringify({ storyReferences: [] }) });
    await sendState(f.spindle, 'chat', 'sidecar-readiness', { viewOpen: true, readOnly: true });
    expect(scans).toBe(1);
    await sendState(f.spindle, 'chat', 'sidecar-readiness', { viewOpen: true });
    await waitFor(() => scans === 2);
    expect(f.sent.some((m: any) => m.type === 'vn_turn_lore_patch')).toBe(false);
    const path = turnPath('chat', 'assistant-1', 0);
    const earlierSnapshot = f.data.get(path) as StoredTurnRecord;
    const reference = { kind: 'npc', name: 'Mira', field: 'appearance', paragraphIndex: 0, value: 'silver hair', evidence: 'Mira has silver hair.' } as const;
    sidecar.resolve({ content: JSON.stringify({
      suppressedDocumentNouns: ['sealed letter'],
      storyReferences: [reference, { ...reference, value: 'green eyes' }],
      npcBeliefs: [{ npc: 'Mira', topic: 'Ferry', belief: 'The ferry is late', status: 'suspects' }],
      threadUpdates: [{ title: 'Meet the ferryman', action: 'open' }],
      wardrobeDeltas: [{ character: 'Mira', activeOutfit: 'green coat' }],
    }) });
    await waitFor(() => f.sent.some((m: any) => m.type === 'vn_turn_lore_patch'));
    const saved = f.data.get(path) as StoredTurnRecord;
    expect(saved.sidecarState).toBe('settled');
    expect(saved.plan.storyReferences).toEqual([reference]);
    expect(saved.plan.storyDocuments?.flatMap(d => d.sections).map(s => s.text).join(' ')).toContain('Meet me at dawn.');
    const { loadStoryDNASet } = await import('./story-dna-store.js');
    const dna = await loadStoryDNASet(f.spindle, 'chat', 'sidecar-readiness');
    const event = dna.loreEvents?.find(entry => entry.key.sourceFingerprint === saved.plan.key.sourceFingerprint);
    expect(event).toMatchObject({
      paragraphIndex: saved.plan.paragraphs.length - 1,
      npcBeliefs: [{ npc: 'Mira', topic: 'Ferry', status: 'suspects' }],
      threadUpdates: [{ title: 'Meet the ferryman', action: 'open' }],
      wardrobeDeltas: [{ character: 'Mira', activeOutfit: 'green coat' }],
    });
    const patch = f.sent.find((m: any) => m.type === 'vn_turn_lore_patch') as any;
    expect(selectPresentationSnapshot(patch.presentation, 0)?.entities.some(entity => entity.name === 'Mira' &&
      entity.facts.some(fact => fact.value === 'silver hair'))).toBe(true);
    await saveTurnRecord(f.spindle, path, earlierSnapshot, 'sidecar-readiness');
    expect(f.data.get(path)).toMatchObject({ sidecarState: 'settled', plan: { storyReferences: [reference] } });
    await sendState(f.spindle, 'chat', 'sidecar-readiness', { viewOpen: true });
    await new Promise(resolve => setTimeout(resolve, 1550));
    expect(scans).toBe(2);
  } finally {
    abandoned.resolve({ content: '{}' });
    sidecar.resolve({ content: '{}' });
    f.request({ type: 'vn_view', chatId: 'chat', open: false }, 'sidecar-readiness');
  }
});

test("scene-aware speech uses a single background pass with lore disabled", async () => {
  const f = generationFixture();
  const original = (await f.spindle.chat.getMessages("chat"))[0]!;
  const content = "Wait… did you hear that?";
  const direction = { paragraphIndex: 0, anchor: "Wait…", event: "short pause" } as const;
  f.spindle.chat.getMessages = async () => [{ ...original, content }];
  f.data.set("config.json", {
    generateImages: false, collectEntityReferences: false, tooltips: { enabled: false },
    speech: { enabled: true, deliveryMode: "gemini-audio-tags", sceneAwareDelivery: true },
  });
  let scans = 0;
  f.spindle.generate.raw = (async (request: any) => {
    if (!(request.messages[0]?.content ?? "").includes("Sidecar")) return { content: JSON.stringify(generationPayload([])) };
    scans++;
    expect(request.messages[0].content).toContain("speechDirections");
    expect(request.messages[0].content).not.toContain("storyReferences:");
    return { content: JSON.stringify({ speechDirections: [direction, { ...direction, event: "explosion" }] }) };
  }) as typeof f.spindle.generate.raw;
  registerVisualNovelBackend(f.spindle);
  try {
    await sendState(f.spindle, "chat", "speech-direction", { viewOpen: true });
    await waitFor(() => f.sent.some((m: any) => m.type === "vn_turn_lore_patch"));
    const initial = f.sent.find((m: any) => m.type === "vn_turn" && m.turn.status === "ready") as any;
    expect(initial.turn.paragraphs).toEqual([content]);
    expect(initial.turn.speechDirections).toBeUndefined();
    const patch = f.sent.find((m: any) => m.type === "vn_turn_lore_patch") as any;
    expect(patch.speechDirections).toEqual([direction]);
    const saved = f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord;
    expect(saved.sidecarState).toBe("settled");
    expect(saved.plan.speechDirections).toEqual([direction]);
    expect(scans).toBe(1);
  } finally {
    f.request({ type: "vn_view", chatId: "chat", open: false }, "speech-direction");
  }
});
test('new plans capture reference ancestry and views retain only verified earlier source observations',async()=>{
 const f=generationFixture(),template=(await f.spindle.chat.getMessages('chat'))[0]!,messages=[{...template,id:'prior-ref',content:'Mira has silver hair.'}];let calls=0;
 f.spindle.chat.getMessages=async()=>messages;
 f.data.set('config.json',{generateImages:false,maxImagesPerTurn:0,tooltips:{enabled:true},includeCharacterContext:false,includePersonaContext:false,includeLorebookContext:false});
 f.spindle.generate.raw=async()=>{calls++;return {content:JSON.stringify({...generationPayload([]),storyReferences:[{kind:'npc',name:'Mira',field:'appearance',value:'silver hair',paragraphIndex:0,evidence:'Mira has silver hair.'}]})} as any;};
 registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat','retained-reader',{viewOpen:true,requestId:'retained-session'});
 const prior=f.data.get(turnPath('chat','prior-ref',0)) as StoredTurnRecord;expect((prior.referenceLineage as any)?.version).toBe(1);
 messages.push({...template,id:'current-ref',content:'Mira opens the door.'});
 await sendState(f.spindle,'chat','retained-reader',{viewOpen:true,requestId:'current-session'});
 const current=f.data.get(turnPath('chat','current-ref',0)) as StoredTurnRecord;expect((current.referenceLineage as any)?.version).toBe(1);
 const view=await turnViewWithAudio(f.spindle,current,'retained-reader');expect(view.referenceHistory?.entries[0]).toMatchObject({sourceKey:prior.plan.key,reference:{name:'Mira',value:'silver hair'}});
 const before=calls;messages[0]!.content='An edited earlier reply.';const after=await turnViewWithAudio(f.spindle,current,'retained-reader');
 expect(after.referenceHistory).toBeUndefined();expect(after.status).toBe('ready');expect(calls).toBe(before);
 f.fire('MESSAGE_EDITED',{chatId:'chat',message:messages[0]!},'retained-reader');await new Promise(resolve=>setTimeout(resolve,20));
 expect(calls).toBe(before);expect((f.sent.filter((m:any)=>m.type==='vn_turn').at(-1) as any).turn.messageId).toBe('current-ref');
 f.request({type:'vn_view',chatId:'chat',open:false},'retained-reader');
});
test('user edits and ancestor deletion immediately invalidate displayed earlier references without generation',async()=>{
 const f=generationFixture();f.data.set('config.json',{enabled:false});registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat','reference-events',{viewOpen:true});
 const count=()=>f.sent.filter((m:any)=>m.type==='vn_reference_history_invalidated').length;
 f.fire('MESSAGE_EDITED',{chatId:'chat',message:{id:'earlier-user',content:'Changed choice',is_user:true}},'reference-events');expect(count()).toBe(1);
 f.fire('MESSAGE_DELETED',{chatId:'chat',messageId:'earlier-assistant'},'reference-events');expect(count()).toBe(2);expect(f.gates).toHaveLength(0);
 f.request({type:'vn_view',chatId:'chat',open:false},'reference-events');
});
test('a target changed between initial intake and the planning history read receives no ancestry certificate',async()=>{
 const f=generationFixture(),original=(await f.spindle.chat.getMessages('chat'))[0]!;let reads=0;
 f.spindle.chat.getMessages=async()=>{reads++;return [{...original,content:reads===1?original.content:'The target changed before planning.'}];};
 f.data.set('config.json',{generateImages:false,includeCharacterContext:false,includePersonaContext:false,includeLorebookContext:false});
 registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat','changed-intake',{viewOpen:true});
 const saved=f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;
 expect(saved.plan.paragraphs[0]?.text).toBe('First paragraph.');expect(saved.referenceLineage).toBeUndefined();
 f.request({type:'vn_view',chatId:'chat',open:false},'changed-intake');
});

test("concurrent submissions reserve one append before reading persisted metadata", async () => {
  const f = generationFixture();
  const gate = deferred<any[]>();
  let reads = 0;
  let appends = 0;
  f.spindle.chat.getMessages = async () => { reads++; return gate.promise; };
  f.spindle.chat.appendMessage = async () => { appends++; return {} as any; };
  registerVisualNovelBackend(f.spindle);
  const request = { type: "vn_submit", chatId: "submit-race", requestId: "same-request", content: "Continue" };
  f.request(request, "submit-user");
  f.request(request, "submit-user");
  await waitFor(() => reads > 0);
  gate.resolve([]);
  await waitFor(() => appends > 0);
  await new Promise(resolve => setTimeout(resolve, 10));
  expect(appends).toBe(1);
});

test("submission reservations release on failure and never join across users", async () => {
  const f = generationFixture();
  const gate = deferred<any[]>();
  let reads = 0;
  let appends = 0;
  f.spindle.chat.getMessages = async () => { reads++; return gate.promise; };
  f.spindle.chat.appendMessage = async () => { appends++; throw new Error("offline"); };
  registerVisualNovelBackend(f.spindle);
  const request = { type: "vn_submit", chatId: "submit-users", requestId: "same-request", content: "Continue" };
  f.request(request, "alice");
  f.request(request, "bob");
  await waitFor(() => reads === 2);
  gate.resolve([]);
  await waitFor(() => f.sent.filter((m: any) => m.type === "vn_error").length === 2);
  expect(appends).toBe(2);
  f.request(request, "alice");
  await waitFor(() => appends === 3);
});

test("a saved submission with failed generation remains deduplicated after reservation cleanup", async () => {
  const f = generationFixture();
  const messages: any[] = [];
  let appends = 0;
  f.spindle.chat.getMessages = async () => messages;
  f.spindle.chat.appendMessage = async (_chatId, message) => {
    appends++;
    messages.push(message);
    throw new Error("provider unavailable");
  };
  registerVisualNovelBackend(f.spindle);
  const request = { type: "vn_submit", chatId: "submit-saved", requestId: "persisted-request", content: "Continue" };
  f.request(request, "saved-user");
  await waitFor(() => f.sent.some((m: any) => m.error?.includes("Your response was saved, but Lumiverse could not start generation")));
  f.request(request, "saved-user");
  await waitFor(() => f.sent.some((m: any) => m.error?.includes("already saved")));
  expect(appends).toBe(1);
});

test("World Lens autofill routes through the active reply and rejects a changed swipe", async () => {
  const f = generationFixture();
  f.data.set("config.json", { generateImages: false, includeCharacterContext: false, includePersonaContext: false });
  registerVisualNovelBackend(f.spindle);
  await sendState(f.spindle, "chat", "review-user", { viewOpen: true });
  const record = () => f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord | undefined;
  await waitFor(() => Boolean(record()));
  const stored = record()!;
  const readingPosition = { version: 1, key: stored.plan.key, paragraphIndex: 0 };
  const request = { type: "vn_story_dna", chatId: "chat", readingPosition };
  f.request({ ...request, action: "review_autofill", requestId: "proposal-1", kind: "place", name: "First paragraph" });
  const messages = f.sent as Array<{ type: string; requestId?: string; result?: { proposal?: { evidence: string[] } } }>;
  await waitFor(() => messages.some(message => message.requestId === "proposal-1"));
  const result = messages.find(message => message.requestId === "proposal-1");
  expect(result?.type).toBe("vn_story_autofill");
  expect(result?.result?.proposal?.evidence.join(" ")).toContain("First paragraph");
  expect(result?.result?.proposal?.evidence.join(" ")).not.toContain("Second paragraph");

  const original = f.spindle.chat.getMessages.bind(f.spindle.chat);
  f.spindle.chat.getMessages = async (...args) => (await original(...args)).map(message => ({ ...message, swipe_id: 1 }));
  f.request({ ...request, action: "apply_autofill", requestId: "apply-stale", proposalId: "proposal-1", fields: ["environmentDescription"] });
  await waitFor(() => messages.some(message => message.requestId === "apply-stale"));
  expect(messages.find(message => message.requestId === "apply-stale")?.type).toBe("vn_error");
  expect((f.data.get("chats/chat/story-dna.json") as { locations?: Record<string, unknown> } | undefined)
    ?.locations?.["first-paragraph"]).toBeUndefined();
});

test("CYOA commit validates mode and deduplicates choices across retries", async () => {
  const f = generationFixture();
  f.data.set("config.json", { mode: "cyoa", generateChoices: false, generateImages: false });
  registerVisualNovelBackend(f.spindle);
  await sendState(f.spindle, "chat", "review-user", { viewOpen: true });
  const recordPath = turnPath("chat", "assistant-1", 0);
  await waitFor(() => Boolean(f.data.get(recordPath)));
  const record = f.data.get(recordPath) as StoredTurnRecord;
  record.plan.choices = [
    { id: "look", label: "Look", submission: "I look.", source: "authored", unlocksAfterParagraph: 1 },
    { id: "leave", label: "Leave", submission: "I leave.", source: "generated", unlocksAfterParagraph: 1 },
  ];
  const history = [...await f.spindle.chat.getMessages("chat")];
  f.spindle.chat.getMessages = async () => history;
  const allowWrite = Promise.withResolvers<void>();
  let writes = 0;
  f.spindle.chat.appendMessage = (async (_chatId: string, message: { content: string; metadata: Record<string, unknown> }) => {
    writes++;
    await allowWrite.promise;
    history.push({ ...history[0]!, id: "user-choice", is_user: true, content: message.content, metadata: message.metadata });
  }) as unknown as typeof f.spindle.chat.appendMessage;
  const sent = f.sent as Array<{ type: string; requestId?: string; error?: string }>;
  const request = (requestId: string, choiceId: string, key = record.plan.key) => f.request({
    type: "vn_submit", chatId: "chat", content: "I look.", requestId, choiceScope: { key, choiceId, paragraphIndex: 1 },
  });
  const reply = async (requestId: string) => {
    await waitFor(() => sent.some(message => message.requestId === requestId));
    return sent.find(message => message.requestId === requestId)!;
  };
  request("disabled-generated", "leave");
  expect((await reply("disabled-generated")).error).toContain("disabled");
  request("stale-choice", "look", { ...record.plan.key, swipeId: 1 });
  expect((await reply("stale-choice")).error).toContain("current reply");
  request("first-choice", "look");
  await waitFor(() => writes === 1);
  try {
    request("second-choice", "look");
    expect((await reply("second-choice")).error).toContain("already saving");
  } finally {
    allowWrite.resolve();
  }
  expect((await reply("first-choice")).type).toBe("vn_choice_saved");
  request("retry-choice", "look");
  expect((await reply("retry-choice")).error).toContain("already been saved");
  expect(writes).toBe(1);
});

test("state replies echo the requesting identity for active and empty chat selections", async () => {
  const f = generationFixture();
  f.data.set("config.json", { enabled: false });
  registerVisualNovelBackend(f.spindle);
  f.request({ type: "vn_get_state", chatId: "chat", requestId: "active-selection", prepare: false });
  f.request({ type: "vn_get_state", chatId: "", requestId: "empty-selection", prepare: false });
  await waitFor(() => f.sent.filter((m: any) => m.type === "vn_state").length === 2);
  expect(f.sent).toContainEqual(expect.objectContaining({ type: "vn_state", chatId: "chat", requestId: "active-selection" }));
  expect(f.sent).toContainEqual(expect.objectContaining({ type: "vn_state", chatId: "", requestId: "empty-selection" }));
});

describe("image review controller lifecycle", () => {
  test('prompt reroll is scoped, uses a text call, and still requires image approval',async()=>{
    const f=generationFixture();
    f.data.set('config.json',{generateImages:true,reviewImages:true,referenceAnchoring:false,maxImagesPerTurn:1,includeCharacterContext:false,includePersonaContext:false});
    const originalRaw=f.spindle.generate.raw.bind(f.spindle.generate);
    let rewrites=0;const repairInputs:any[]=[];
    (f.spindle as any).connections={list:async()=>[{id:'writer',provider:'openrouter',model:'writer',is_default:true}]};
    (f.spindle.generate as any).raw=async(request:any)=>{
      if(request.messages?.[0]?.content.includes('You rewrite ONE image prompt')){
        rewrites++;const source=JSON.parse(request.messages[1].content);repairInputs.push(source);
        return {content:JSON.stringify({prompt:`${source.brief?.subjects??''}. A fresh composition in the existing library.`,negativePrompt:'blur, watermark'})};
      }
      return originalRaw(request);
    };
    registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat','reroll-user',{viewOpen:true});
    const saved=()=>f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;
    const latest=()=>saved()?.imageRequests?.at(-1);
    await waitFor(()=>latest()?.state==='review');const old=latest()!;
    const action={type:'vn_regenerate_image_prompt',chatId:'chat',messageId:'assistant-1',sourceFingerprint:saved().plan.key.sourceFingerprint,requestId:old.requestId,edits:{prompt:old.prompt+' Edited draft. '+'x'.repeat(4000),negativePrompt:'blur',parameters:{seed:8}}};
    f.request(action,'wrong-reroll-user');await new Promise(r=>setTimeout(r,3));expect(rewrites).toBe(0);
    f.request(action,'reroll-user');await waitFor(()=>latest()?.requestId!==old.requestId&&latest()?.state==='review');
    expect(rewrites).toBe(1);expect(repairInputs[0].prompt).toContain('Edited draft.');expect(f.gates).toHaveLength(0);expect(latest()?.prompt).toContain('fresh composition');
    f.request({type:'vn_image_review',chatId:'chat',messageId:'assistant-1',sourceFingerprint:action.sourceFingerprint,requestId:latest()!.requestId,action:'generate'},'reroll-user');
    await waitFor(()=>f.gates.length===1);f.gates[0]!.resolve({imageId:'rerolled-image',imageUrl:'/rerolled'});
    await waitFor(()=>saved().jobs[0]?.status==='generated');await new Promise(r=>setTimeout(r,3));
    const completed=latest()!;
    f.request({type:'vn_prepare_image',chatId:'chat',messageId:'assistant-1',sourceFingerprint:action.sourceFingerprint,jobId:completed.jobId,regeneratePrompt:true,edits:{prompt:old.prompt+' Replacement edited draft. '+'x'.repeat(4000),negativePrompt:'blur',parameters:{seed:8}}},'reroll-user');
    await waitFor(()=>latest()?.requestId!==completed.requestId&&latest()?.state==='review');
    expect(rewrites).toBe(2);expect(repairInputs[1].prompt).toContain('Replacement edited draft.');expect(f.gates).toHaveLength(1);expect(saved().previousImages?.[completed.jobId]?.imageId).toBe('rerolled-image');
    f.request({type:'vn_image_review',chatId:'chat',messageId:'assistant-1',sourceFingerprint:action.sourceFingerprint,requestId:latest()!.requestId,action:'skip'},'reroll-user');
  });
  test("manual held and replacement choices accept templates excluded from dynamic mode", async () => {
    const f = generationFixture();
    f.data.set("config.json", { generateImages: true, reviewImages: true, referenceAnchoring: false, maxImagesPerTurn: 1, includeCharacterContext: false, includePersonaContext: false });
    registerVisualNovelBackend(f.spindle);
    await sendState(f.spindle, "chat", "review-user", { viewOpen: true });
    const record = () => f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord;
    const latest = () => record()?.imageRequests?.at(-1);
    await waitFor(() => latest()?.state === "review");
    const scope = { chatId: "chat", messageId: "assistant-1", sourceFingerprint: record().plan.key.sourceFingerprint };
    f.request({ type: "vn_reprepare_image_template", ...scope, requestId: latest()!.requestId, templateId: "manga-page" });
    await waitFor(() => latest()?.imagePromptMetadata?.template.id === "manga-page");
    expect(f.gates).toHaveLength(0);
    const first = latest()!;
    f.request({ type: "vn_image_review", ...scope, requestId: first.requestId, action: "generate" });
    await waitFor(() => f.gates.length === 1);
    f.gates[0]!.resolve({ imageId: "original", imageUrl: "/original" });
    await waitFor(() => record().jobs[0]?.status === "generated");
    await new Promise(resolve => setTimeout(resolve, 5));
    const directorScope = { swipeId: 0, revision: record().plan.key.revision, paragraphIndex: record().jobs[0]!.paragraphIndex };
    f.request({ type: "vn_prepare_image", ...scope, jobId: first.jobId, directorScope: { ...directorScope, paragraphIndex: directorScope.paragraphIndex + 1 } });
    await waitFor(() => f.sent.some((m: any) => m.type === "vn_error" && m.error.includes("older passage")));
    expect(latest()?.requestId).toBe(first.requestId);
    f.request({ type: "vn_prepare_image", ...scope, jobId: first.jobId, directorScope: { ...directorScope, imageId: "replaced-image" } });
    await waitFor(() => f.sent.some((m: any) => m.type === "vn_error" && m.error.includes("selected picture changed")));
    expect(latest()?.requestId).toBe(first.requestId);
    expect(record().jobs[0]?.imageId).toBe("original");
    f.request({ type: "vn_prepare_image", ...scope, jobId: first.jobId, templateId: "manga-page", directorScope, quickGenerate: true });
    await waitFor(() => latest()?.requestId !== first.requestId && latest()?.state === "review");
    expect(latest()?.imagePromptMetadata?.template.id).toBe("manga-page");
    expect(f.gates).toHaveLength(1);
  });
  test("rejects cross-user and duplicate approval; retains old art after replacement failure", async () => {
    const f = generationFixture();
    const dispatchedPrompts: string[] = [];
    const generate = f.spindle.imageGen.generate.bind(f.spindle.imageGen);
    f.spindle.imageGen.generate = input => {
      dispatchedPrompts.push(input.prompt);
      return generate(input);
    };
    f.data.set("config.json", { generateImages: true, reviewImages: true, referenceAnchoring: false, maxImagesPerTurn: 1, includeCharacterContext: false, includePersonaContext: false });
    registerVisualNovelBackend(f.spindle);
    await sendState(f.spindle, "chat", "review-user", { viewOpen: true });
    const latestRequest = () => (f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord)?.imageRequests?.at(-1);
    await waitFor(() => latestRequest()?.state === "review");
    expect(f.gates).toHaveLength(0);
    const first = latestRequest()!;
    const action = { type: "vn_image_review", chatId: "chat", messageId: "assistant-1", sourceFingerprint: (f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord).plan.key.sourceFingerprint, requestId: first.requestId, action: "generate", edits: { prompt: "my exact portrait" } };
    f.request(action, "other-user");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(f.gates).toHaveLength(0);
    f.request({...action, action: "preview"});
    await waitFor(() => latestRequest()?.state === "review" && latestRequest()?.requestId !== first.requestId);
    const revision = latestRequest()!;
    expect(revision.prompt).toBe("my exact portrait");
    const records = (f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord).imageRequests;
    expect(records?.find(entry => entry.requestId === first.requestId)?.state).toBe("cancelled");
    f.request(action);
    await waitFor(() => f.sent.some((entry: any) => entry.type === "vn_error"
      && entry.requestId === first.requestId && /already been handled/.test(entry.error)));
    expect(dispatchedPrompts).toEqual([]);
    const approve = {...action, requestId: revision.requestId, edits: undefined};
    f.request(approve);
    f.request(approve);
    await waitFor(() => f.gates.length === 1);
    expect(dispatchedPrompts).toEqual(["my exact portrait"]);
    f.gates[0]!.resolve({ imageId: "original", imageUrl: "/original" });
    await waitFor(() => (f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord).jobs[0]?.status === "generated");
    expect(latestRequest()?.prompt).toBe("my exact portrait");
    await new Promise((resolve) => setTimeout(resolve, 5));
    f.data.set("config.json", { ...(f.data.get("config.json") as object), generateImages: false });
    f.request({ type: "vn_prepare_image", chatId: "chat", messageId: "assistant-1", sourceFingerprint: action.sourceFingerprint, jobId: first.jobId });
    await waitFor(() => f.sent.some((entry: any) => entry.type === "vn_error" && /Enable generated pictures/.test(entry.error)));
    expect((f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord).jobs[0]?.status).toBe("generated");
    f.data.set("config.json", { ...(f.data.get("config.json") as object), generateImages: true });
    f.request({ type: "vn_prepare_image", chatId: "chat", messageId: "assistant-1", sourceFingerprint: action.sourceFingerprint, jobId: first.jobId });
    await waitFor(() => latestRequest()?.state === "review" && latestRequest()?.requestId !== first.requestId);
    const replacement = latestRequest()!;
    f.request({ ...action, requestId: replacement.requestId });
    await waitFor(() => f.gates.length === 2);
    f.gates[1]!.reject(new Error("provider failed"));
    await waitFor(() => (f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord).jobs[0]?.status === "failed");
    const view = turnView(f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord);
    // New pictures store the canonical persisted-image route, not the host URL.
    expect(view.assets[0]?.imageUrl).toBe("/api/v1/images/original");
    expect(view.assets[0]?.previousImage).toBe(true);
    expect(view.assets[0]?.error).toContain("provider failed");
    expect(f.gates).toHaveLength(2);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const stored = f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord;
    stored.plan.cacheCues = stored.plan.visualCues;
    stored.plan.visualCues = [];
    f.request({ type: "vn_prepare_image", chatId: "chat", messageId: "assistant-1", sourceFingerprint: action.sourceFingerprint, jobId: first.jobId });
    await waitFor(() => latestRequest()?.state === "review" && latestRequest()?.requestId !== replacement.requestId);
    expect(f.gates).toHaveLength(2);
    f.request({ type: "vn_view", chatId: "chat", open: false });
  });

  test("turning review off keeps an existing draft held; close cancels it without paid calls", async () => {
    const f = generationFixture();
    f.data.set("config.json", { generateImages: true, reviewImages: true, referenceAnchoring: false, maxImagesPerTurn: 1, includeCharacterContext: false, includePersonaContext: false });
    registerVisualNovelBackend(f.spindle);
    await sendState(f.spindle, "chat", "toggle-user", { viewOpen: true });
    const saved = () => f.data.get(turnPath("chat", "assistant-1", 0)) as StoredTurnRecord;
    await waitFor(() => saved().imageRequests?.at(-1)?.state === "review");
    f.request({ type: "vn_set_config", patch: { reviewImages: false }, requestId: "config-toggle-test" }, "toggle-user");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(f.sent.some((entry:any)=>entry.type==="vn_config"&&entry.requestId==="config-toggle-test")).toBe(true);
    expect(f.gates).toHaveLength(0);
    f.request({ type: "vn_view", chatId: "chat", open: false }, "toggle-user");
    await waitFor(() => saved().jobs[0]?.status === "cancelled");
    expect(f.gates).toHaveLength(0);
    await sendState(f.spindle, "chat", "toggle-user", { viewOpen: true });
    expect((f.sent.filter((entry: any) => entry.type === "vn_state").at(-1) as any).turn.imageRequests.at(-1).state).toBe("cancelled");
    await new Promise((resolve) => setTimeout(resolve, 5));
    const old = saved().imageRequests!.at(-1)!;
    f.request({ type: "vn_prepare_image", chatId: "chat", messageId: "assistant-1", sourceFingerprint: saved().plan.key.sourceFingerprint, jobId: old.jobId }, "toggle-user");
    await waitFor(() => saved().imageRequests?.at(-1)?.state === "review" && saved().imageRequests?.at(-1)?.requestId !== old.requestId);
    expect(f.gates).toHaveLength(0);
    f.request({ type: "vn_view", chatId: "chat", open: false }, "toggle-user");
  });
});

describe("GENERATION_STARTED abort and ownership invalidation", () => {
  test("without GENERATION_STARTED a completion is still accepted", async () => {
    const { spindle, fire, gates, assetStatuses } = generationFixture();
    registerVisualNovelBackend(spindle);
    viewRegistry().open(undefined, "chat");
    fire("GENERATION_ENDED", { chatId: "chat", messageId: "assistant-1", content: generationContent });
    await waitFor(() => gates.length >= 1);
    gates[0]!.resolve({ imageId: "image-0", imageUrl: "/api/v1/images/image-0" });
    await waitFor(() => assetStatuses().includes("generated"));
    expect(assetStatuses()).toContain("generated");
  });

  test("aborts the asset controller and invalidates ownership so a running completion cannot persist/send", async () => {
    const { spindle, fire, gates, sent, assetStatuses } = generationFixture();
    registerVisualNovelBackend(spindle);
    viewRegistry().open(undefined, "chat");
    fire("GENERATION_ENDED", { chatId: "chat", messageId: "assistant-1", content: generationContent });
    // The first job is running (its image call is in flight).
    await waitFor(() => gates.length >= 1);
    await waitFor(() => assetStatuses().includes("generating"));
    // A new generation starts (user submitted a new message): abort + invalidate ownership.
    fire("GENERATION_STARTED", { chatId: "chat" });
    // Let any late completion try to land.
    gates[0]!.resolve({ imageId: "image-0", imageUrl: "/api/v1/images/image-0" });
    await new Promise<void>((resolve) => setTimeout(resolve, 30));
    // The running completion must NOT be surfaced as a vn_asset "generated".
    expect(assetStatuses()).not.toContain("generated");
    // The queued second job never started: the image provider saw exactly one call.
    expect(gates.length).toBe(1);
  });
});

describe("Finding #3: vn_retry_turn recovery and settings snapshotting", () => {
  for (const missingIdentity of [false, true]) test(`recovers failed jobs${missingIdentity ? " by replanning unresolved identity" : " with changed settings"}`, async () => {
    let frontendHandler!: (payload: unknown) => void;
    const sent: any[] = [];
    const calls: any[] = [];
    const data = new Map<string, unknown>();
    const message = {
      id: "assistant-retry-1",
      chat_id: "chat",
      content: "Mira smiles warmly.",
      is_user: false,
      name: "Mira",
      swipe_id: 0
    };

    const p = TurnPlanSchema.parse({
      schemaVersion: 1,
      key: { chatId: "chat", assistantMessageId: message.id, swipeId: 0, sourceFingerprint: "fingerprint-1", revision: 1 },
      paragraphs: [{ index: 0, sourceIndex: 0, text: "Mira smiles warmly." }],
      scenes: [{
        sceneId: "scene", revision: 1, startParagraph: 0,
        environment: { location: "Garden", timeOfDay: "day", weather: null, lighting: "sunlight", description: "A garden.", persistentElements: [] },
        cast: ["Mira"], character: "Mira", continuity: { revision: 0, characters: {}, facts: {} },
        basePrompt: "garden", identityPrompt: "silver hair, green eyes",
        cameraLock: { framing: "upper body", angle: "eye level", perspective: "fixed", lens: "50mm", subjectAnchor: "center", horizon: "upper third", safeDialogueRegion: "lower third", aspectRatio: "16:9" },
        compositionLock: "centered", activeAssetId: null, priorSceneId: null
      }],
      visualCues: [{
        cueId: "cue-0", paragraphIndex: 0, sceneId: "scene", sceneRevision: 1, kind: "flattened_scene",
        action: null, expression: null, poseExpressionId: "smile", character: "Mira", promptDelta: "", assetJobId: "job-0"
      }],
      choices: [], initialContinuity: { revision: 0, characters: {}, facts: {} }, continuityDeltas: [], terminalContinuity: { revision: 0, characters: {}, facts: {} }, planningStatus: "planned", createdAt: now
    });

    const failedJob: AssetJob = AssetJobSchema.parse({
      jobId: "job-0", ownerTurnKey: p.key, sceneId: "scene", sceneRevision: 1, paragraphIndex: 0,
      promptFingerprint: "old-fingerprint-12345678", provider: "image:default", priority: "visible",
      status: "failed", startedAt: now, finishedAt: now, error: "Temporary outage",
      queuedAt: now, imageId: null, imageUrl: null, readyAt: null, generatedAt: null
    });

    if (missingIdentity) p.visualCues[0]!.resolvedIdentity = "";
    let planningCalls = 0;
    const record: StoredTurnRecord = {
      schemaVersion: 1,
      speaker: "Mira",
      status: "ready",
      plan: p,
      jobs: [failedJob],
      updatedAt: now
    };
    data.set(turnPath("chat", message.id, 0), record);
    data.set("config.json", {
      generateImages: true,
      reviewImages: false,
      maxImagesPerTurn: 2,
      imageConcurrency: 1,
      promptPrefix: "new quality tags"
    });

    const spindle = {
      on: () => {},
      onFrontendMessage: (fn: any) => { frontendHandler = fn; },
      userStorage: {
        getJson: async (path: string, options: any) => data.get(path) ?? options.fallback,
        setJson: async (path: string, value: unknown) => { data.set(path, value); }
      },
      chat: { getMessages: async () => [message] },
      generate: { raw: async () => {
        planningCalls++;
        return { text: JSON.stringify(singleCharacterPayload("silver hair, green eyes")) };
      } },
      imageGen: {
        getConnection: async () => ({ provider: "comfyui" }),
        listConnections: async () => [{ provider: "comfyui", is_default: true }],
        generate: async (input: any) => {
          calls.push(input);
          return { imageId: "img-recovered-0", imageUrl: "/api/v1/images/img-recovered-0" };
        }
      },
      sendToFrontend: (msg: unknown) => { sent.push(msg); },
      log: { info: () => {}, warn: () => {}, error: () => {} }
    } as any;

    registerVisualNovelBackend(spindle);
    await frontendHandler({ type: "vn_retry_turn", chatId: "chat", messageId: message.id });

    // Wait for the asset to finish generating
    for (let i = 0; i < 50; i++) {
      const saved = data.get(turnPath("chat", message.id, 0)) as StoredTurnRecord | undefined;
      if (saved?.jobs[0]?.status === "generated") break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    expect(calls).toHaveLength(1);
    expect(planningCalls).toBe(missingIdentity ? 1 : 0);
    expect(calls[0].prompt).toContain("new quality tags");

    const saved = data.get(turnPath("chat", message.id, 0)) as StoredTurnRecord;
    expect(saved.jobs[0]?.status).toBe("generated");
    expect(saved.jobs[0]?.imageId).toBe("img-recovered-0");
    expect(saved.settingsSnapshot?.promptPrefix).toBe("new quality tags");
    expect(saved.attempts && saved.attempts.length >= 1).toBe(true);
  });
});

describe("paragraph effects and scene ambients", () => {
  function view(overrides: Record<string, unknown> = {}) {
    const effectPlan = TurnPlanSchema.parse({
      ...plan,
      paragraphs: [0, 1, 2, 3].map((index) => ({ index, sourceIndex: index, text: `Beat ${index}.` })),
      ...overrides
    });
    return turnView({ schemaVersion: 1, speaker: "Mira", status: "ready", plan: effectPlan, jobs: [], updatedAt: now });
  }

  test("uncapped effect cues reach paragraphs without image cues and override legacy effects", () => {
    expect(view({
      visualCues: [{ ...plan.visualCues[0], effect: "shake" }],
      effectCues: [{ paragraphIndex: 3, effect: "confetti" }]
    }).effects).toEqual([null, null, null, "confetti"]);
  });

  test("absent effectCues falls back to legacy cues, but [] does not", () => {
    const visualCues = [{ ...plan.visualCues[0], effect: "shake" }];
    expect(view({ visualCues }).effects).toEqual(["shake", null, null, null]);
    expect(view({ visualCues, effectCues: [] }).effects).toBeUndefined();
  });

  test("scene boundaries change and clear ambient even without image cues", () => {
    expect(view({ scenes: [
      { ...plan.scenes[0], ambient: "rain" },
      { ...plan.scenes[0], sceneId: "scene-2", priorSceneId: "scene", startParagraph: 1, ambient: "fog" },
      { ...plan.scenes[0], sceneId: "scene-3", priorSceneId: "scene-2", startParagraph: 2, ambient: null }
    ] }).ambients).toEqual(["rain", "fog", null, null]);
  });

  test("all-null ambients and clear recorded legacy environments clear the overlay", () => {
    expect(view({ scenes: [{ ...plan.scenes[0], ambient: null }] }).ambients).toEqual([null, null, null, null]);
    expect(view().ambients).toEqual([null,null,null,null]);
  });

  test("effect cue schema rejects unknown effects and indexes outside the turn", () => {
    expect(() => view({ effectCues: [{ paragraphIndex: 4, effect: "shake" }] })).toThrow();
    expect(() => view({ effectCues: [{ paragraphIndex: 0, effect: "unknown" }] })).toThrow();
    expect(() => view({ effectCues: [{ paragraphIndex: -1, effect: "shake" }] })).toThrow();
  });
});


test("cached Manga pages carry page presentation without a prepared image request", () => {
  const manga = normalizeConfig({}).imageTemplates.find(t => t.id === "manga-page")!;
  const pagePlan = TurnPlanSchema.parse({ ...plan, visualCues: plan.visualCues.map(c => ({ ...c, imageTemplate: templateSnapshot(manga) })) });
  const job = { ...generatedJob(), provider: "cache", imageId: "page", imageUrl: "/images/page" };
  const record: StoredTurnRecord = { schemaVersion: 1, speaker: "Narrator", status: "ready", plan: pagePlan, jobs: [job], updatedAt: now };
  expect(turnView(record).assets[0]?.presentation).toBe("page");
});


describe('scoped picture subject recovery',()=>{
 test('corrects one failed picture, preserves completed art and holds review with review mode off',async()=>{
  const f=generationFixture();registerVisualNovelBackend(f.spindle);
  await sendState(f.spindle,'chat','recovery-user',{viewOpen:true});
  const saved=()=>f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;
  await waitFor(()=>f.gates.length===1);f.gates[0]!.resolve({imageId:'first',imageUrl:'/first'});
  await waitFor(()=>f.gates.length===2 || saved().jobs.every(j=>j.status==='generated'));
  if(f.gates[1]) f.gates[1].resolve({imageId:'second',imageUrl:'/second'});
  await waitFor(()=>saved().jobs.every(j=>j.status==='generated'));
  const paidBefore=f.gates.length;const keptImage=saved().jobs[1]!.imageId;
  await new Promise(r=>setTimeout(r,10));
  const failed=saved().jobs[0]!;
  f.data.set(turnPath('chat','assistant-1',0),{...saved(),plan:{...saved().plan,visualCues:saved().plan.visualCues.map(c=>c.assetJobId===failed.jobId?{...c,visualDescription:'Mira in a silver dress waves',action:'Mira adjusts her silver dress'}:c)},jobs:saved().jobs.map(j=>j.jobId===failed.jobId?{...j,status:'failed',imageId:null,imageUrl:null,generatedAt:null,readyAt:null,finishedAt:new Date().toISOString(),error:'No usable appearance'}:j)});
  const action={type:'vn_correct_image_subject',version:1,chatId:'chat',messageId:'assistant-1',swipeId:0,sourceFingerprint:saved().plan.key.sourceFingerprint,requestId:'manual-recovery',jobId:failed.jobId,templateId:'portrait',subject:{kind:'character',name:'Mira',appearance:'black hair, brown eyes',saveAppearance:false}};
  f.request({...action,sourceFingerprint:'stale'},'recovery-user');
  await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_error'&&m.operation==='vn_correct_image_subject'));
  expect(saved().jobs[0]?.status).toBe('failed');expect(f.gates).toHaveLength(paidBefore);
  f.request(action,'recovery-user');
  await waitFor(()=>saved().imageRequests?.at(-1)?.state==='review');
  const review=saved().imageRequests!.at(-1)!;
  expect(review.prompt).toContain('black hair');expect(review.prompt).not.toContain('silver hair');expect(review.prompt).not.toContain('silver dress');
  expect(f.gates).toHaveLength(paidBefore);expect(saved().jobs[1]?.imageId).toBe(keptImage);
  expect((f.data.get('chats/chat/characters.json') as Record<string,string>).Mira).toContain('silver hair');
  f.request({type:'vn_image_review',chatId:'chat',messageId:'assistant-1',sourceFingerprint:action.sourceFingerprint,requestId:review.requestId,action:'skip'},'recovery-user');
  await waitFor(()=>saved().imageRequests?.at(-1)?.state==='skipped');
  await new Promise(r=>setTimeout(r,10));
  f.request(action,'recovery-user');await new Promise(r=>setTimeout(r,10));
  expect(saved().imageRequests?.at(-1)?.requestId).toBe(review.requestId);expect(f.gates).toHaveLength(paidBefore);
  f.request({type:'vn_view',chatId:'chat',open:false},'recovery-user');
 });
 test('environment repair prepares without a character or paid call',async()=>{
  const f=generationFixture();f.data.set('config.json',{generateImages:true,reviewImages:false,referenceAnchoring:false,maxImagesPerTurn:1,includeCharacterContext:false,includePersonaContext:false});
  registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat','environment-user',{viewOpen:true});
  const saved=()=>f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;
  await waitFor(()=>f.gates.length===1);f.gates[0]!.resolve({imageId:'first',imageUrl:'/first'});await waitFor(()=>saved().jobs[0]?.status==='generated');await new Promise(r=>setTimeout(r,10));
  f.request({type:'vn_correct_image_subject',version:1,chatId:'chat',messageId:'assistant-1',swipeId:0,sourceFingerprint:saved().plan.key.sourceFingerprint,requestId:'environment-recovery',jobId:saved().jobs[0]!.jobId,subject:{kind:'environment',templateId:'environment'}},'environment-user');
  await waitFor(()=>saved().imageRequests?.at(-1)?.state==='review');
  expect(saved().imageRequests?.at(-1)?.imagePromptMetadata?.brief.subjectMode).toBe('none');expect(f.gates).toHaveLength(1);
  f.request({type:'vn_view',chatId:'chat',open:false},'environment-user');
 });
});


test('role choice persists for the attached card and applies to future planning only',async()=>{
 const f=generationFixture();
 (f.spindle as any).chats={get:async()=>({character_id:'world-card'})};
 f.data.set('config.json',{generateImages:false,includeCharacterContext:false,includePersonaContext:false,includeLorebookContext:false});
 registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat','role-user',{viewOpen:true});
 const path=turnPath('chat','assistant-1',0);
 const saved=()=>f.data.get(path) as StoredTurnRecord;
 const action={type:'vn_set_card_role',version:1,chatId:'chat',messageId:'assistant-1',swipeId:0,sourceFingerprint:saved().plan.key.sourceFingerprint,requestId:'role-choice',role:'scenario'};
 f.request({...action,swipeId:1},'role-user');await new Promise(r=>setTimeout(r,10));
 expect(f.data.has('chats/chat/card-role.json')).toBe(false);
 f.request(action,'role-user');await waitFor(()=>f.data.has('chats/chat/card-role.json'));
 await new Promise(r=>setTimeout(r,10));expect(saved().speaker).toBe('Mira');
 f.data.delete(path);f.data.delete(chatStatePath('chat'));
 await sendState(f.spindle,'chat','role-user',{viewOpen:true});
 expect(saved().speaker).toBe('Narrator');expect(saved().cardRole).toBe('scenario');expect(f.gates).toHaveLength(0);
 f.request({type:'vn_view',chatId:'chat',open:false},'role-user');
});


test('new generation during appearance save cannot restart or broadcast the old correction',async()=>{
 const f=generationFixture();f.data.set('config.json',{generateImages:true,reviewImages:false,referenceAnchoring:false,maxImagesPerTurn:1,includeCharacterContext:false,includePersonaContext:false});
 registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat','race-user',{viewOpen:true});
 const path=turnPath('chat','assistant-1',0);const saved=()=>f.data.get(path) as StoredTurnRecord;
 await waitFor(()=>f.gates.length===1);f.gates[0]!.resolve({imageId:'original',imageUrl:'/original'});await waitFor(()=>saved().jobs[0]?.status==='generated');await new Promise(r=>setTimeout(r,10));
 const original=saved();const hold=deferred<void>();let reached=false;
 const write=f.spindle.userStorage.setJson.bind(f.spindle.userStorage);
 (f.spindle.userStorage as any).setJson=async(path:string,value:unknown,options:any)=>{
   if(path==='chats/chat/characters.json'&&!reached){reached=true;await hold.promise;}
   return write(path,value,options);
 };
 f.request({type:'vn_correct_image_subject',version:1,chatId:'chat',messageId:'assistant-1',swipeId:0,sourceFingerprint:original.plan.key.sourceFingerprint,requestId:'save-race',jobId:original.jobs[0]!.jobId,templateId:'portrait',subject:{kind:'character',name:'Mira',appearance:'black hair, brown eyes',saveAppearance:true}},'race-user');
 await waitFor(()=>reached);
 const turnsBefore=f.sent.filter((m:any)=>m.type==='vn_turn').length;
 f.fire('GENERATION_STARTED',{chatId:'chat'},'race-user');hold.resolve();await new Promise(r=>setTimeout(r,25));
 expect(f.sent.filter((m:any)=>m.type==='vn_turn')).toHaveLength(turnsBefore);
 expect(saved().jobs[0]?.imageId).toBe('original');expect(f.gates).toHaveLength(1);
 f.request({type:'vn_view',chatId:'chat',open:false},'race-user');
});

describe('explicit scoped replanning',()=>{
 test('replans once, keeps old art as fallback and holds new prompts even with review off',async()=>{
  const f=generationFixture();registerVisualNovelBackend(f.spindle);
  await sendState(f.spindle,'chat','replan-user',{viewOpen:true});
  const path=turnPath('chat','assistant-1',0);const saved=()=>f.data.get(path) as StoredTurnRecord;
  await waitFor(()=>f.gates.length===1);f.gates[0]!.resolve({imageId:'original',imageUrl:'/original'});
  await waitFor(()=>f.gates.length===2 || saved().jobs.every(j=>j.status==='generated'));
  if(f.gates[1])f.gates[1].resolve({imageId:'second',imageUrl:'/second'});
  await waitFor(()=>saved().jobs.every(j=>j.status==='generated'));await new Promise(r=>setTimeout(r,10));
  const old=saved();const paidBefore=f.gates.length;let plannerCalls=0;
  (f.spindle.generate as any).raw=async()=>{plannerCalls++;const payload=generationPayload([0,1]);payload.scenes[0]!.environment.lighting='bright sunlight';return {content:JSON.stringify(payload)};};
  const action={type:'vn_replan_turn',version:1,chatId:'chat',messageId:'assistant-1',swipeId:0,sourceFingerprint:old.plan.key.sourceFingerprint,requestId:'explicit-replan'};
  f.request({...action,swipeId:1},'replan-user');await new Promise(r=>setTimeout(r,10));expect(plannerCalls).toBe(0);
  f.request(action,'replan-user');
  await waitFor(()=>Boolean(saved().imageRequests?.some(r=>r.state==='review')));
  expect(plannerCalls).toBe(1);expect(f.gates).toHaveLength(paidBefore);
  expect(saved().plan.key.revision).toBe(old.plan.key.revision+1);
  expect(turnView(saved()).assets[0]).toMatchObject({imageId:'original',previousImage:true});
  f.request(action,'replan-user');await new Promise(r=>setTimeout(r,10));expect(plannerCalls).toBe(1);
  f.request({type:'vn_view',chatId:'chat',open:false},'replan-user');
  await new Promise(r=>setTimeout(r,15));
  await sendState(f.spindle,'chat','replan-user',{viewOpen:true});
  f.request({type:'vn_retry_turn',chatId:'chat',messageId:'assistant-1'},'replan-user');
  await waitFor(()=>Boolean(saved().imageRequests?.some(r=>r.state==='review')));
  expect(saved().forceImageReview).toBe(true);expect(f.gates).toHaveLength(paidBefore);
  f.request({type:'vn_view',chatId:'chat',open:false},'replan-user');
 });
 test('a generation starting during replanning leaves the existing record and cannot publish old work',async()=>{
  const f=generationFixture();f.data.set('config.json',{generateImages:false,includeCharacterContext:false,includePersonaContext:false});
  registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat','replan-race',{viewOpen:true});
  const path=turnPath('chat','assistant-1',0);const old=f.data.get(path) as StoredTurnRecord;
  const hold=deferred<{content:string}>();let reached=false;
  (f.spindle.generate as any).raw=async()=>{reached=true;return hold.promise;};
  f.request({type:'vn_replan_turn',version:1,chatId:'chat',messageId:'assistant-1',swipeId:0,sourceFingerprint:old.plan.key.sourceFingerprint,requestId:'replan-race'},'replan-race');
  await waitFor(()=>reached);const before=f.sent.filter((m:any)=>m.type==='vn_turn').length;
  f.fire('GENERATION_STARTED',{chatId:'chat'},'replan-race');hold.resolve({content:JSON.stringify(generationPayload([0,1]))});
  await new Promise(r=>setTimeout(r,35));
  expect((f.data.get(path) as StoredTurnRecord).plan.key.revision).toBe(old.plan.key.revision);
  expect(f.sent.filter((m:any)=>m.type==='vn_turn')).toHaveLength(before);expect(f.gates).toHaveLength(0);
  f.request({type:'vn_view',chatId:'chat',open:false},'replan-race');
 });
});


test('replan claims a reopened stored reply and preserves verified exact cached pictures',async()=>{
 const f=generationFixture();
 f.data.set('config.json',{generateImages:true,reviewImages:false,referenceAnchoring:false,maxImagesPerTurn:1,includeCharacterContext:false,includePersonaContext:false,imageConnectionId:'images'});
 (f.spindle.imageGen as any).getConnection=async()=>({id:'images',provider:'nanogpt',model:'test-model',updated_at:1});
 (f.spindle as any).images={get:async(id:string)=>({id})};
 registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat','replan-cache',{viewOpen:true});
 const path=turnPath('chat','assistant-1',0);const saved=()=>f.data.get(path) as StoredTurnRecord;
 await waitFor(()=>f.gates.length===1);f.gates[0]!.resolve({imageId:'cached-original',imageUrl:'/cached-original'});
 await waitFor(()=>saved().jobs.every(j=>j.status==='generated'));await new Promise(r=>setTimeout(r,15));
 const old=saved();
 f.request({type:'vn_view',chatId:'chat',open:false},'replan-cache');await new Promise(r=>setTimeout(r,15));
 await sendState(f.spindle,'chat','replan-cache',{viewOpen:true});
 f.request({type:'vn_replan_turn',version:1,chatId:'chat',messageId:'assistant-1',swipeId:0,sourceFingerprint:old.plan.key.sourceFingerprint,requestId:'replan-cache'},'replan-cache');
 await waitFor(()=>saved().plan.key.revision===old.plan.key.revision+1);
 await new Promise(r=>setTimeout(r,15));
 expect(saved().jobs[0]).toMatchObject({status:'generated',provider:'cache',imageId:'cached-original'});
 expect(f.gates).toHaveLength(1);expect(saved().imageRequests?.some(r=>r.state==='review')??false).toBe(false);
 f.request({type:'vn_view',chatId:'chat',open:false},'replan-cache');
});


test('an edit without a host event invalidates a replan before persistence',async()=>{
 const f=generationFixture();f.data.set('config.json',{generateImages:false,includeCharacterContext:false,includePersonaContext:false});
 registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat','replan-edit',{viewOpen:true});
 const path=turnPath('chat','assistant-1',0);const old=f.data.get(path) as StoredTurnRecord;
 const hold=deferred<{content:string}>();let reached=false;
 (f.spindle.generate as any).raw=async()=>{reached=true;return hold.promise;};
 f.request({type:'vn_replan_turn',version:1,chatId:'chat',messageId:'assistant-1',swipeId:0,sourceFingerprint:old.plan.key.sourceFingerprint,requestId:'replan-edit'},'replan-edit');
 await waitFor(()=>reached);
 const getMessages=f.spindle.chat.getMessages.bind(f.spindle.chat);
 (f.spindle.chat as any).getMessages=async()=> (await getMessages('chat')).map(m=>({...m,content:'Changed reply after planning began.'}));
 hold.resolve({content:JSON.stringify(generationPayload([0,1]))});
 await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_error'&&m.operation==='vn_replan_turn'));
 expect((f.data.get(path) as StoredTurnRecord).plan.key.revision).toBe(old.plan.key.revision);expect(f.gates).toHaveLength(0);
 f.request({type:'vn_view',chatId:'chat',open:false},'replan-edit');
});

test('local replacement edits become a held preview and oversize edits leave completed art intact',async()=>{
 const f=generationFixture();f.data.set('config.json',{generateImages:true,reviewImages:false,referenceAnchoring:false,maxImagesPerTurn:1,includeCharacterContext:false,includePersonaContext:false});
 registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat','editable-user',{viewOpen:true});
 const path=turnPath('chat','assistant-1',0);const saved=()=>f.data.get(path) as StoredTurnRecord;
 await waitFor(()=>f.gates.length===1);f.gates[0]!.resolve({imageId:'original',imageUrl:'/original'});await waitFor(()=>saved().jobs[0]?.status==='generated');await new Promise(r=>setTimeout(r,10));
 const action={type:'vn_prepare_image',chatId:'chat',messageId:'assistant-1',sourceFingerprint:saved().plan.key.sourceFingerprint,jobId:saved().jobs[0]!.jobId,edits:{prompt:'A silver-haired character opens a sealed letter.',negativePrompt:'blurry, watermark',parameters:{seed:42}}};
 f.request({...action,edits:{...action.edits,prompt:'x'.repeat(3001)}},'editable-user');
 await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_error'&&m.operation==='vn_prepare_image'));
 expect(saved().jobs[0]?.imageId).toBe('original');expect(f.gates).toHaveLength(1);
 f.request(action,'editable-user');await waitFor(()=>saved().imageRequests?.at(-1)?.state==='review');
 expect(saved().imageRequests?.at(-1)?.prompt).toBe(action.edits.prompt);expect(saved().imageRequests?.at(-1)?.negativePrompt).toBe('blurry, watermark');expect(saved().imageRequests?.at(-1)?.parameters.seed).toBe(42);expect(f.gates).toHaveLength(1);
 f.request({type:'vn_view',chatId:'chat',open:false},'editable-user');
});

test('turn views expose bounded immutable presentation and keep old/future records compatible',()=>{
 const record:StoredTurnRecord={schemaVersion:1,speaker:'Narrator',status:'ready',plan:structuredClone(plan),jobs:[],updatedAt:now};
 const view=turnView(record);
 expect(view.presentation?.version).toBe(2);
 expect((view.presentation?selectPresentationSnapshot(view.presentation,0):undefined)?.entities.some(e=>e.kind==='place'&&e.name==='Library')).toBe(true);
 expect((view.presentation?selectPresentationSnapshot(view.presentation,0):undefined)?.presentEntityIds).toHaveLength(1);
 record.presentation={version:99,opaque:'preserve'};
 expect(turnView(record).presentation).toBeUndefined();
 expect(record.presentation).toEqual({version:99,opaque:'preserve'});
});


test('stage asset roles derive from explicit templates and legacy jobs remain scenes',()=>{
 const record:StoredTurnRecord={schemaVersion:1,speaker:'Mira',status:'ready',plan,jobs:[generatedJob()],updatedAt:now};
 expect(turnView(record).assets[0]?.stageAsset).toEqual({role:'scene',sceneId:'scene',sceneRevision:0});
 for(const [id,role] of [['portrait','portrait'],['environment','background'],['manga-page','scene']] as const){
  const config=normalizeConfig({});const template=templateSnapshot(config.imageTemplates.find(t=>t.id===id)!);
  const updated={...record,plan:{...plan,visualCues:[{...plan.visualCues[0]!,character:'Mira',resolvedAttire:'raincoat',imageTemplate:template}]}};
  expect(turnView(updated).assets[0]?.stageAsset).toMatchObject({role,sceneId:'scene'});
  if(role==='portrait')expect(turnView(updated).assets[0]?.stageAsset?.character).toBe('Mira');
 }
});


describe('single picture recovery',()=>{
 test('an aborted provider batch cannot block a new single preview or overwrite it later',async()=>{
  const f=generationFixture(),user='single-recover-abort';
  f.data.set('config.json',{generateImages:true,reviewImages:false,referenceAnchoring:false,maxImagesPerTurn:1,includeCharacterContext:false,includePersonaContext:false});
  registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat',user,{viewOpen:true});
  const saved=()=>f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;
  await waitFor(()=>f.gates.length===1);const job=saved().jobs[0]!.jobId;
  f.request({type:'vn_view',chatId:'chat',open:false},user);await waitFor(()=>saved().jobs[0]?.status==='cancelled');
  await sendState(f.spindle,'chat',user,{viewOpen:true});
  f.request({type:'vn_prepare_image',chatId:'chat',messageId:'assistant-1',sourceFingerprint:saved().plan.key.sourceFingerprint,jobId:job},user);
  await waitFor(()=>saved().imageRequests?.at(-1)?.state==='review');
  const pending=saved().imageRequests!.at(-1)!.requestId;expect(f.gates).toHaveLength(1);
  f.gates[0]!.resolve({imageId:'obsolete',imageUrl:'/obsolete'});await new Promise(r=>setTimeout(r,15));
  expect(saved().jobs[0]?.status).toBe('generating');expect(saved().jobs[0]?.imageId).toBeNull();expect(saved().imageRequests?.at(-1)?.requestId).toBe(pending);
  f.request({type:'vn_view',chatId:'chat',open:false},user);
 });
 test('scoped stop keeps completed images and retry unfinished requires fresh approval',async()=>{
  const f=generationFixture(),user='batch-recover';
  f.data.set('config.json',{generateImages:true,reviewImages:true,referenceAnchoring:false,maxImagesPerTurn:2,includeCharacterContext:false,includePersonaContext:false});
  registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat',user,{viewOpen:true});
  const saved=()=>f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;
  await waitFor(()=>saved().imageRequests?.at(-1)?.state==='review');const first=saved().imageRequests!.at(-1)!;
  f.request({type:'vn_image_review',chatId:'chat',messageId:'assistant-1',sourceFingerprint:saved().plan.key.sourceFingerprint,requestId:first.requestId,action:'generate'},user);
  await waitFor(()=>f.gates.length===1);f.gates[0]!.resolve({imageId:'keep',imageUrl:'/keep'});
  await waitFor(()=>saved().imageRequests?.some(r=>r.jobId!==first.jobId&&r.state==='review')===true);
  const scope={type:'vn_recover_images',version:1,chatId:'chat',messageId:'assistant-1',swipeId:0,revision:saved().plan.key.revision,sourceFingerprint:saved().plan.key.sourceFingerprint};
  f.request({...scope,requestId:'wrong',action:'stop',swipeId:99},user);await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_error'&&m.requestId==='wrong'));
  expect(saved().jobs.find(j=>j.jobId===first.jobId)?.imageId).toBe('keep');expect(saved().imageRequests?.some(r=>r.state==='review')).toBe(true);
  f.request({...scope,requestId:'stop',action:'stop'},user);await waitFor(()=>saved().jobs.some(j=>j.status==='cancelled'));
  expect(saved().imageRequests?.some(r=>r.state==='review')).toBe(false);
  f.request({...scope,requestId:'retry',action:'retry'},user);f.request({...scope,requestId:'retry',action:'retry'},user);
  await waitFor(()=>saved().imageRequests?.some(r=>r.jobId!==first.jobId&&r.state==='review')===true);
  expect(f.gates).toHaveLength(1);expect(saved().jobs.find(j=>j.jobId===first.jobId)?.imageId).toBe('keep');
  expect(saved().jobs).toHaveLength(2);f.request({type:'vn_view',chatId:'chat',open:false},user);
 });
});


test('stopping during deferred retry initialization cannot resurrect an image batch',async()=>{
 const f=generationFixture(),user='recover-delayed-start';f.data.set('config.json',{generateImages:true,reviewImages:true,referenceAnchoring:false,maxImagesPerTurn:1,includeCharacterContext:false,includePersonaContext:false});
 registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat',user,{viewOpen:true});
 const saved=()=>f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;
 await waitFor(()=>saved().imageRequests?.at(-1)?.state==='review');
 const scope={type:'vn_recover_images',version:1,chatId:'chat',messageId:'assistant-1',swipeId:0,revision:saved().plan.key.revision,sourceFingerprint:saved().plan.key.sourceFingerprint};
 f.request({...scope,requestId:'initial-stop',action:'stop'},user);await waitFor(()=>saved().jobs[0]?.status==='cancelled');
 const configGate=deferred<any>();let block=false,blocked=false;const get=f.spindle.userStorage.getJson.bind(f.spindle.userStorage),send=f.spindle.sendToFrontend.bind(f.spindle);
 (f.spindle.userStorage as any).getJson=async(path:string,options:any)=>{if(path==='config.json'&&block){block=false;blocked=true;return configGate.promise;}return get(path,options);};
 (f.spindle as any).sendToFrontend=(message:any,id:any)=>{send(message,id);if(message.type==='vn_turn'&&message.turn.assets.some((a:any)=>a.status==='queued'))block=true;};
 f.request({...scope,requestId:'retry-start',action:'retry'},user);await waitFor(()=>blocked);
 f.request({...scope,requestId:'stop-during-start',action:'stop'},user);await waitFor(()=>saved().imageRecoveryRequestIds?.includes('stop-during-start')===true);
 configGate.resolve(f.data.get('config.json'));await new Promise(r=>setTimeout(r,20));
 expect(saved().jobs[0]?.status).toBe('cancelled');expect(saved().imageRequests?.some(r=>r.state==='review')).toBe(false);expect(f.gates).toHaveLength(0);
 f.request({type:'vn_view',chatId:'chat',open:false},user);
});


test('unreadable optional scene cache does not block saved reply reload or a new reply',async()=>{
 const oldPath=turnPath('chat','message',0);
 const {fingerprintForMessage}=await import('./planner.js');const storedKey={...plan.key,sourceFingerprint:fingerprintForMessage({id:'message',swipe_id:0,content:'The door opens.'})};
 const saved:StoredTurnRecord={schemaVersion:1,speaker:'Mira',status:'ready',plan:{...plan,key:storedKey},jobs:[{...generatedJob(),ownerTurnKey:storedKey}],updatedAt:now};
 const broken={schemaVersion:1,activeTurnPath:oldPath,latestScene:{obsolete:true},terminalContinuity:{obsolete:true},updatedAt:now};
 const old=planningRuntime([{id:'message',content:'The door opens.',is_user:false,name:'Mira'}],{initial:new Map<string,unknown>([[chatStatePath('chat'),broken],[oldPath,saved]]),generateRaw:()=>{throw new Error('must not regenerate saved story');}});
 await sendState(old.spindle,'chat','cache-reload-user',{viewOpen:true});
 expect(old.generateCalls()).toBe(0);expect((old.sent.find((m:any)=>m.type==='vn_state') as any)?.turn.messageId).toBe('message');expect(old.data.get(chatStatePath('chat'))).toEqual(broken);
 const fresh=planningRuntime([{id:'new-reply',content:'Mira steps into the observatory.',is_user:false,name:'Mira'}],{initial:new Map([[chatStatePath('chat-controller'),{...broken,activeTurnPath:null}]]),generateRaw:()=>singleCharacterPayload('silver hair, green eyes')});
 await sendState(fresh.spindle,'chat-controller','cache-new-user',{viewOpen:true});
 expect(fresh.generateCalls()).toBe(1);expect((fresh.sent.find((m:any)=>m.type==='vn_turn') as any)?.turn.messageId).toBe('new-reply');
});

test('quick retry queues multiple cancelled pictures without review, preserves completed artwork and cancels queued spending on close',async()=>{
 const f=generationFixture(),user='queued-retries';f.data.set('config.json',{...(f.data.get('config.json') as object),reviewImages:true});
 registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat',user,{viewOpen:true});
 const saved=()=>f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;
 await waitFor(()=>saved().imageRequests?.some(r=>r.state==='review')===true);
 const key=saved().plan.key;const scope={type:'vn_queue_image_retries',version:1,chatId:'chat',messageId:key.assistantMessageId,sourceFingerprint:key.sourceFingerprint,swipeId:0,revision:key.revision,action:'enqueue'};
 f.request({type:'vn_recover_images',version:1,chatId:'chat',messageId:key.assistantMessageId,sourceFingerprint:key.sourceFingerprint,swipeId:0,revision:key.revision,requestId:'stop-before-queue',action:'stop'},user);
 await waitFor(()=>saved().jobs.every(j=>j.status==='cancelled'));
 const ids=saved().jobs.map(j=>j.jobId);
 f.request({...scope,requestId:'queue-two',jobIds:ids},user);
 f.request({...scope,requestId:'queue-two',jobIds:ids},user);
 f.request({...scope,requestId:'racing-duplicate-click',jobIds:ids},user);
 await waitFor(()=>f.gates.length===1);
 f.request({...scope,requestId:'duplicate-click',jobIds:ids},user);
 await new Promise(r=>setTimeout(r,10));expect(f.gates).toHaveLength(1);
 expect(saved().imageRequests?.filter(r=>r.state==='review')).toHaveLength(0);
 f.gates[0]!.resolve({imageId:'first-retry',imageUrl:'/first-retry'});
 await waitFor(()=>f.gates.length===2);f.gates[1]!.reject(new Error('one provider failure'));
 await waitFor(()=>saved().jobs[1]?.status==='failed');await new Promise(r=>setTimeout(r,10));
 expect(saved().jobs[0]?.imageId).toBe('first-retry');expect(f.gates).toHaveLength(2);
 f.request({...scope,requestId:'regen-ready-and-failed',jobIds:ids},user);
 await waitFor(()=>f.gates.length===3);
 expect(saved().previousImages?.[ids[0]!]?.imageId).toBe('first-retry');
 expect(saved().imageRequests?.filter(r=>r.state==='review')).toHaveLength(0);
 f.request({type:'vn_view',chatId:'chat',open:false},user);f.gates[2]!.resolve({imageId:'late',imageUrl:'/late'});
 await new Promise(r=>setTimeout(r,30));expect(f.gates).toHaveLength(3);
 expect(saved().jobs[0]?.imageId).not.toBe('late');
});

test('retry unfinished approves only the selected existing batch and never schedules a duplicate image',async()=>{
 const f=generationFixture(),user='quick-existing-batch';f.data.set('config.json',{...(f.data.get('config.json') as object),reviewImages:true});
 registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat',user,{viewOpen:true});
 const saved=()=>f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;
 await waitFor(()=>saved().imageRequests?.some(r=>r.state==='review')===true);
 const key=saved().plan.key,scope={type:'vn_queue_image_retries',version:1,chatId:'chat',messageId:key.assistantMessageId,sourceFingerprint:key.sourceFingerprint,swipeId:0,revision:key.revision,action:'enqueue',requestId:'existing-batch',jobIds:saved().jobs.map(j=>j.jobId)};
 f.request({...scope,revision:key.revision+1,requestId:'stale'},user);
 await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_error'&&m.operation==='vn_queue_image_retries'));expect(f.gates).toHaveLength(0);
 f.request(scope,user);await waitFor(()=>f.gates.length===1);f.gates[0]!.resolve({imageId:'one',imageUrl:'/one'});
 await waitFor(()=>f.gates.length===2);expect(saved().imageRequests?.some(r=>r.state==='review')).toBe(false);
 f.gates[1]!.resolve({imageId:'two',imageUrl:'/two'});await waitFor(()=>saved().jobs.every(j=>j.status==='generated'));
 f.request(scope,user);await new Promise(r=>setTimeout(r,20));expect(f.gates).toHaveLength(2);
 f.request({type:'vn_view',chatId:'chat',open:false},user);
});

test('clearing queued retries during delayed admission cannot start a paid request afterwards',async()=>{
 const f=generationFixture(),user='clear-queue-admission';registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat',user,{viewOpen:true});
 await waitFor(()=>f.gates.length===1);const opening=f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;f.request({type:'vn_recover_images',version:1,chatId:'chat',messageId:'assistant-1',sourceFingerprint:opening.plan.key.sourceFingerprint,revision:opening.plan.key.revision,swipeId:0,requestId:'stop-initial-work',action:'stop'},user);
 await waitFor(()=>(f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord).jobs.every(j=>j.status==='cancelled'));
 const saved=f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;
 const scope={type:'vn_queue_image_retries',version:1,chatId:'chat',messageId:'assistant-1',sourceFingerprint:saved.plan.key.sourceFingerprint,revision:saved.plan.key.revision,swipeId:0};
 const original=f.spindle.userStorage.getJson.bind(f.spindle.userStorage),held=deferred<any>();let delayed=false;
 f.spindle.userStorage.getJson=(async(path:string,options:any)=>{if(path==='config.json'&&!delayed){delayed=true;return held.promise;}return original(path,options);}) as any;
 f.request({...scope,requestId:'delayed-enqueue',action:'enqueue',jobIds:saved.jobs.map(j=>j.jobId)},user);
 await waitFor(()=>delayed);f.request({...scope,requestId:'clear-during-admission',action:'clear'},user);
 await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_image_retry_queue'&&m.queue.activeJobId===null&&m.queue.jobIds.length===0));
 held.resolve(f.data.get('config.json'));await new Promise(r=>setTimeout(r,40));expect(f.gates).toHaveLength(1);
 f.gates[0]!.resolve({imageId:'old-late',imageUrl:'/old-late'});f.request({type:'vn_view',chatId:'chat',open:false},user);
});

test('cast-mode planning uses shared background and portrait slots and keeps review independent',async()=>{
 const f=generationFixture(),user='cast-shared-budget';f.data.set('config.json',{...(f.data.get('config.json') as object),castMode:true,reviewImages:true,maxImagesPerTurn:2,referenceAnchoring:false});
 let textCalls=0;const original=f.spindle.generate.raw.bind(f.spindle.generate);f.spindle.generate.raw=(async(...args:any[])=>{textCalls++;return original(...args as [any]);}) as any;
 registerVisualNovelBackend(f.spindle);await sendState(f.spindle,'chat',user,{viewOpen:true});
 const saved=()=>f.data.get(turnPath('chat','assistant-1',0)) as StoredTurnRecord;
 await waitFor(()=>saved()?.imageRequests?.some(r=>r.state==='review')===true);
 expect(saved().jobs).toHaveLength(2);expect(saved().plan.visualCues.map(c=>c.imageTemplate?.category)).toEqual(['environment','portrait']);
 expect(saved().jobs.map(j=>j.paragraphIndex)).toEqual([0,0]);expect(textCalls).toBe(1);expect(f.gates).toHaveLength(0);
 for(let i=0;i<2;i++){
  await waitFor(()=>saved().imageRequests?.some(r=>r.state==='review')===true);
  const held=saved().imageRequests!.find(r=>r.state==='review')!;
  f.request({type:'vn_image_review',chatId:'chat',messageId:'assistant-1',sourceFingerprint:saved().plan.key.sourceFingerprint,requestId:held.requestId,action:'generate'},user);
  await waitFor(()=>f.gates.length===i+1);f.gates[i]!.resolve({imageId:`cast-${i}`,imageUrl:`/cast-${i}`});
 }
 await waitFor(()=>saved().jobs.every(j=>j.status==='generated'));
 const view=turnView(saved());expect(view.assets.map(a=>a.stageAsset?.role)).toEqual(['background','portrait']);
 expect(view.assets[1]?.stageAsset?.character).toBe('Mira');expect(textCalls).toBe(1);
 f.request({type:'vn_view',chatId:'chat',open:false},user);
});

test('turn assets carry bounded recorded picture explanations',()=>{
 const record:StoredTurnRecord={schemaVersion:1,speaker:'Mira',status:'ready',plan,jobs:[generatedJob()],updatedAt:now};
 const asset=turnView(record).assets[0]!;
 expect(asset.explanation).toMatchObject({version:1,cache:'provider'});
 expect(asset.explanation?.cue?.paragraphIndex).toBe(0);
 expect(JSON.stringify(asset.explanation)).not.toContain('quiet library at night');
});

test('recorded legacy scene weather clears inside and projects cursor-specific locations',()=>{const record:StoredTurnRecord={schemaVersion:1,speaker:'Mira',status:'ready',plan:{...plan,paragraphs:[...plan.paragraphs,{...plan.paragraphs[0]!,index:1,sourceIndex:1}],scenes:[{...plan.scenes[0]!,ambient:undefined,environment:{...plan.scenes[0]!.environment,location:'Garden',weather:'rain'}},{...plan.scenes[0]!,sceneId:'inside',startParagraph:1,ambient:undefined,environment:{...plan.scenes[0]!.environment,location:'Library',weather:'rain'}}]},jobs:[],updatedAt:now} as StoredTurnRecord;const view=turnView(record);expect(view.ambients).toEqual(['rain',null]);expect(view.sceneLocations).toEqual([{paragraphIndex:0,location:'Garden'},{paragraphIndex:1,location:'Library'}]);});

test('P1 #14: reopening a view with reviewImages off sweeps orphaned queued/generating jobs cleanly', async () => {
  const f = generationFixture();
  const orphanPath = turnPath('chat', 'message', 0);
  f.spindle.chat.getMessages = async () => [{ id: 'message', role: 'assistant', is_user: false, swipe_id: 0, name: 'Mira', content: 'The door opens.' }] as any;
  registerVisualNovelBackend(f.spindle);
  const { fingerprintForMessage } = await import('./planner.js');
  const exactFingerprint = fingerprintForMessage({ id: 'message', swipe_id: 0, content: 'The door opens.' });
  const exactKey = { ...key, sourceFingerprint: exactFingerprint };
  const queuedOrphan = AssetJobSchema.parse({
    ...generatedJob(),
    jobId: 'queued-job',
    ownerTurnKey: exactKey,
    status: 'queued',
    imageId: null,
    imageUrl: null,
    readyAt: null,
    generatedAt: null
  });
  const doneJob = AssetJobSchema.parse({ ...generatedJob(), jobId: 'done-job', ownerTurnKey: exactKey });
  await saveTurnRecord(f.spindle, orphanPath, {
    schemaVersion: 1,
    speaker: 'Mira',
    status: 'planning',
    plan: { ...plan, key: exactKey },
    jobs: [queuedOrphan, doneJob],
    updatedAt: now
  }, 'orphan-user');
  await saveChatState(f.spindle, 'chat', {
    schemaVersion: 1,
    activeTurnPath: orphanPath,
    latestScene: null,
    terminalContinuity: { revision: 0, characters: {}, facts: {} },
    updatedAt: now
  }, 'orphan-user');

  await sendState(f.spindle, 'chat', 'orphan-user', { viewOpen: true, requestId: 'reopen-check' });
  const stateReply = [...f.sent].reverse().find((m: any) => m.type === 'vn_state' && m.requestId === 'reopen-check') as any;
  expect(stateReply?.turn?.assets.find((a: any) => a.jobId === 'queued-job')?.status).toBe('cancelled');
  expect(stateReply?.turn?.assets.find((a: any) => a.jobId === 'done-job')?.status).toBe('generated');
  expect(f.sent.filter((m: any) => m.type === 'vn_planning').length).toBe(0);
});

test('P1 #39: vn_get_turn_snapshot inspects historical turns read-only without planning', async () => {
  const f = generationFixture();
  f.data.set('config.json', { ...(f.data.get('config.json') as object), enabled: true });
  const histPath = turnPath('chat', 'older-msg', 1);
  await saveTurnRecord(f.spindle, histPath, {
    schemaVersion: 1,
    speaker: 'Mira',
    status: 'ready',
    plan: { ...plan, key: { chatId: 'chat', assistantMessageId: 'older-msg', swipeId: 1, sourceFingerprint: 'feedface1234', revision: 0 } },
    jobs: [generatedJob()],
    updatedAt: now
  }, 'hist-user');
  registerVisualNovelBackend(f.spindle);

  f.request({ type: 'vn_get_turn_snapshot', chatId: 'chat', messageId: 'older-msg', swipeId: 1, requestId: 'snap-1' }, 'hist-user');
  await waitFor(() => f.sent.some((m: any) => m.type === 'vn_turn_snapshot' && m.requestId === 'snap-1'));
  const snap = f.sent.find((m: any) => m.type === 'vn_turn_snapshot' && m.requestId === 'snap-1') as any;
  expect(snap.turn?.historical).toBe(true);
  expect(snap.turn?.messageId).toBe('older-msg');
  expect(snap.turn?.swipeId).toBe(1);
  expect(f.sent.some((m: any) => m.type === 'vn_planning')).toBe(false);
});

test('Branch Chronicle compares only authorized, previously bookmarked swipe passages', async () => {
  const storage = new Map<string, unknown>();
  let writes = 0;
  const message = {
    id: 'message', is_user: false, swipe_id: 0, content: 'First version.',
    swipes: ['First version.', 'Second version.'], swipe_dates: [1, 2],
  };
  const spindle = {
    chats: { get: async (chat: string) => chat === 'chat' ? { id: chat } : null },
    chat: { getMessages: async () => [message] },
    userStorage: {
      getJson: async (path: string, { userId, fallback }: { userId: string; fallback: unknown }) =>
        structuredClone(storage.get(`${userId}/${path}`) ?? fallback),
      setJson: async (path: string, data: unknown, { userId }: { userId: string }) => {
        writes++;
        storage.set(`${userId}/${path}`, structuredClone(data));
      },
    },
  } as unknown as SpindleAPI;
  const common = { type: 'vn_branch_chronicle', chatId: 'chat' } as const;
  const choice = { id: 'late-choice', label: 'Open the observatory', submission: 'Open it', source: 'generated', unlocksAfterParagraph: 1 } as const;
  for (const swipeId of [0, 1]) {
    const content = message.swipes[swipeId]!;
    message.swipe_id = swipeId;
    message.content = content;
    const turnKey = { ...key, swipeId, sourceFingerprint: fingerprintForMessage({ id: message.id, swipe_id: swipeId, content }) };
    const savedPlan = TurnPlanSchema.parse({
      ...plan, key: { ...turnKey, swipeId: swipeId === 0 ? null : String(swipeId) },
      paragraphs: [{ index: 0, sourceIndex: 0, text: content }, { index: 1, sourceIndex: 1, text: 'Future passage.' }],
      scenes: [plan.scenes[0], {
        ...plan.scenes[0], sceneId: 'late', startParagraph: 1, priorSceneId: plan.scenes[0]!.sceneId,
        environment: { ...plan.scenes[0]!.environment, location: 'Secret observatory' },
      }],
      choices: [choice],
    });
    const record: StoredTurnRecord = {
      schemaVersion: 1, speaker: 'Mira', status: 'ready', plan: savedPlan,
      jobs: [0, 1].map(paragraphIndex => ({ ...generatedJob(), ownerTurnKey: savedPlan.key, paragraphIndex, imageId: `image-${paragraphIndex}` })),
      updatedAt: now,
    };
    storage.set(`reader/${turnPath('chat', message.id, swipeId)}`, record);
    const position = { version: 1, key: turnKey, paragraphIndex: swipeId } as const;
    await saveReadingPosition(spindle, position, 'reader');
    await expect(readBranchChronicle(spindle, {
      ...common, action: 'bookmark', requestId: 'unread', position: { ...position, paragraphIndex: 1 - swipeId },
    }, 'reader', turnView)).rejects.toThrow('reading position changed');
    const bookmark = { ...common, action: 'bookmark', requestId: `bookmark-${swipeId}`, position } as const;
    await readBranchChronicle(spindle, bookmark, 'reader', turnView);
    const writesBeforeRetry = writes;
    const retried = await readBranchChronicle(spindle, bookmark, 'reader', turnView);
    expect(retried.bookmarks).toHaveLength(swipeId + 1);
    expect(writes).toBe(writesBeforeRetry);
  }

  const compare = { ...common, action: 'compare', requestId: 'comparison', firstId: 'bookmark-0', secondId: 'bookmark-1' } as const;
  const before = writes;
  const result = await readBranchChronicle(spindle, compare, 'reader', turnView);
  expect(writes).toBe(before);
  expect(result.comparison?.[0]).toMatchObject({
    status: 'ready', passage: 'First version.', choices: [],
    pictures: [{ passage: 1, imageId: 'image-0' }],
  });
  expect(result.comparison?.[1]).toMatchObject({
    status: 'ready', passage: 'Future passage.',
    choices: [], pictures: [{ passage: 1 }, { passage: 2 }],
  });
  expect(result.comparison?.map(side => side.status === 'ready' ? side.facts.filter(fact => fact.startsWith('Location:')) : []))
    .toEqual([['Location: Library'], ['Location: Library', 'Location: Secret observatory']]);
  storage.set('reader/config.json', { mode: 'cyoa' });
  expect((await readBranchChronicle(spindle, compare, 'reader', turnView)).comparison?.[1])
    .toMatchObject({ choices: [{ label: 'Open the observatory', locked: false }] });
  expect(await readBranchChronicle(spindle, { ...common, action: 'list', requestId: 'other-user' }, 'other', turnView))
    .toEqual({ bookmarks: [] });
  await expect(readBranchChronicle(spindle, { ...compare, chatId: 'another-chat' }, 'reader', turnView)).rejects.toThrow('unavailable');

  message.swipe_dates[0] = 3;
  expect((await readBranchChronicle(spindle, compare, 'reader', turnView)).comparison?.[0]).toEqual({ status: 'changed' });
  message.swipe_dates[0] = 1;
  message.swipes[0] = 'An edited opening.';
  expect((await readBranchChronicle(spindle, compare, 'reader', turnView)).comparison?.[0]).toEqual({ status: 'changed' });
  message.swipes = [];
  expect((await readBranchChronicle(spindle, compare, 'reader', turnView)).comparison?.[0]).toEqual({ status: 'missing' });
  expect((await readBranchChronicle(spindle, {
    ...common, action: 'remove', requestId: 'remove', bookmarkId: 'bookmark-0',
  }, 'reader', turnView)).bookmarks.map(bookmark => bookmark.id)).toEqual(['bookmark-1']);
});

test('Living World clocks persist accepted beats and project through the current branch and reveal boundary', async () => {
  const store = new Map<string, unknown>();
  const messages: Record<string, string>[] = [];
  let writes = 0;
  let reply = { id: 'message', is_user: false, swipe_id: 0, content: 'Mira takes the ferry.' };
  const spindle = {
    chats: { get: async (chatId: string, userId: string) => chatId === 'chat' && userId === 'reader' ? { id: chatId } : null },
    chat: { getMessages: async () => [reply] },
    userStorage: {
      getJson: async (path: string, { userId, fallback }: { userId: string; fallback: unknown }) =>
        structuredClone(store.get(`${userId}/${path}`) ?? fallback),
      setJson: async (path: string, value: unknown, { userId }: { userId: string }) => {
        writes++;
        store.set(`${userId}/${path}`, structuredClone(value));
      },
    },
    sendToFrontend: (message: Record<string, string>) => messages.push(message),
  } as unknown as SpindleAPI;
  const recordPassage = async (paragraphIndex: number) => {
    const turnKey = { ...key, swipeId: reply.swipe_id, sourceFingerprint: fingerprintForMessage(reply) };
    const path = turnPath('chat', reply.id, reply.swipe_id);
    store.set(`reader/${path}`, {
      schemaVersion: 1, status: 'ready', speaker: 'Mira', jobs: [], updatedAt: now,
      plan: { ...plan, key: turnKey, paragraphs: [plan.paragraphs[0], { index: 1, sourceIndex: 1, text: reply.content }] },
    });
    await saveChatState(spindle, 'chat', {
      schemaVersion: 1, activeTurnPath: path, latestScene: null, terminalContinuity: plan.terminalContinuity, updatedAt: now,
    }, 'reader');
    const position = { version: 1, key: turnKey, paragraphIndex } as const;
    await saveReadingPosition(spindle, position, 'reader');
    return position;
  };
  let position = await recordPassage(0);
  const send = (requestId: string, command?: WorldClockCommand, userId = 'reader') =>
    handleStoryDnaRequest(spindle, {
      type: 'vn_story_dna', chatId: 'chat', requestId, readingPosition: position,
      ...(command ? { action: 'world_clock', command } : { action: 'list' }),
    }, userId);
  const progress = () => {
    const view = messages.at(-1) as unknown as { storyDna: { worldClocks: WorldClockLedger } };
    return visibleClockProgress(view.storyDna.worldClocks, 'ferry');
  };
  const disabledWrites = writes;
  await send('before');
  expect(messages.at(-1)).toMatchObject({ storyDna: { revision: 0 } });
  expect(writes).toBe(disabledWrites);
  await send('forbidden', { kind: 'create', clock: { title: 'Ferry', kind: 'deadline', steps: 2 } }, 'other');
  expect(messages.at(-1)).toMatchObject({ type: 'vn_error', error: 'This chat is unavailable.' });
  await send('ferry', { kind: 'create', clock: { title: 'Catch the ferry', kind: 'deadline', steps: 2 } });
  expect(progress()).toBe(0);
  const advance = { kind: 'advance', clockId: 'ferry', note: 'Mira reaches the pier.' } as const;
  await send('first', advance);
  expect(progress()).toBe(1);
  const afterFirst = writes;
  await send('first', advance);
  expect(progress()).toBe(1);
  expect(writes).toBe(afterFirst);
  await send('revisit', advance);
  expect(messages.at(-1)?.error).toMatch(/already contributed/);
  position = await recordPassage(1);
  await send('pause', { kind: 'pause', clockId: 'ferry', paused: true });
  await send('paused-advance', advance);
  expect(messages.at(-1)?.error).toMatch(/Resume this clock/);
  await send('resume', { kind: 'pause', clockId: 'ferry', paused: false });
  await send('second', { ...advance, note: 'Mira boards the ferry.' });
  expect(progress()).toBe(2);
  await send('correction', { kind: 'correct', clockId: 'ferry', value: 1, note: 'Her ticket still needs checking.' });
  expect(progress()).toBe(1);
  position = await recordPassage(0);
  await send('rewind');
  expect(progress()).toBe(1);
  expect(JSON.stringify(messages.at(-1))).not.toContain('ticket');
  reply = { ...reply, swipe_id: 1, content: 'Mira stays at the inn.' };
  position = await recordPassage(1);
  await send('alternate');
  expect(progress()).toBe(0);
  await send('alternate-step', { ...advance, note: 'Mira books tomorrow’s crossing.' });
  expect(progress()).toBe(1);
  reply.content = 'An edited alternate.';
  await send('edited');
  expect(progress()).toBe(0);
});

test('Scene Rehearsal saves named looks independently of the live reader and applies them explicitly', async () => {
  const values = new Map<string, unknown>();
  const spindle = {
    userStorage: {
      getJson: async (path: string, { fallback }: { fallback: unknown }) => structuredClone(values.get(path) ?? fallback),
      setJson: async (path: string, value: unknown) => { values.set(path, structuredClone(value)); },
    },
  } as unknown as SpindleAPI;
  const original = await loadConfig(spindle, 'reader');
  const preview = { name: 'Night watch', camera: 'gentle', lighting: false, captionOpacity: 0.7 } as const;
  const change = (command: Parameters<typeof changeRehearsalPreset>[1]) => updateConfig(spindle, current => ({
    readerPreferences: changeRehearsalPreset(current.readerPreferences, command),
  }), 'reader');
  await Promise.all([
    change({ action: 'save', preset: preview }),
    change({ action: 'save', preset: { ...preview, name: 'Study', camera: 'off' } }),
    updateConfig(spindle, { generateImages: false }, 'reader'),
  ]);
  const saved = await loadConfig(spindle, 'reader');
  expect(sceneLook(saved.readerPreferences)).toEqual(sceneLook(original.readerPreferences));
  expect(saved.readerPreferences.rehearsalPresets?.map(preset => preset.name)).toEqual(['Study', 'Night watch']);
  expect(saved.generateImages).toBe(false);
  await change({ action: 'apply', name: 'Night watch' });
  const applied = await loadConfig(spindle, 'reader');
  expect(sceneLook(applied.readerPreferences)).toEqual({ camera: 'gentle', lighting: false, captionOpacity: 0.7 });
  expect(applied.readerPreferences.layout).toBe(original.readerPreferences.layout);
  await change({ action: 'remove', name: 'Night watch' });
  await expect(change({ action: 'apply', name: 'Night watch' })).rejects.toThrow(/unavailable/);
  expect(sceneLook((await loadConfig(spindle, 'reader')).readerPreferences)).toEqual(sceneLook(applied.readerPreferences));
});

test('P1 rollback: deleting the active turn restores chatState to the surviving prior assistant turn', async () => {
  const f = generationFixture();
  const { fingerprintForMessage } = await import('./planner.js');
  const firstFp = fingerprintForMessage({ id: 'msg-1', swipe_id: 0, content: 'First beat.' });
  const secondFp = fingerprintForMessage({ id: 'msg-2', swipe_id: 0, content: 'Second beat.' });
  const firstPath = turnPath('chat', 'msg-1', 0);
  const secondPath = turnPath('chat', 'msg-2', 0);
  const firstPlan = TurnPlanSchema.parse({
    ...plan,
    key: { chatId: 'chat', assistantMessageId: 'msg-1', swipeId: 0, sourceFingerprint: firstFp, revision: 0 },
    paragraphs: [{ index: 0, sourceIndex: 0, text: 'First beat.' }]
  });
  const secondPlan = TurnPlanSchema.parse({
    ...plan,
    key: { chatId: 'chat', assistantMessageId: 'msg-2', swipeId: 0, sourceFingerprint: secondFp, revision: 0 },
    paragraphs: [{ index: 0, sourceIndex: 0, text: 'Second beat.' }]
  });
  await saveTurnRecord(f.spindle, firstPath, { schemaVersion: 1, speaker: 'Mira', status: 'ready', plan: firstPlan, jobs: [], updatedAt: now }, 'del-user');
  await saveTurnRecord(f.spindle, secondPath, { schemaVersion: 1, speaker: 'Mira', status: 'ready', plan: secondPlan, jobs: [], updatedAt: now }, 'del-user');
  await saveChatState(f.spindle, 'chat', {
    schemaVersion: 1,
    activeTurnPath: secondPath,
    latestScene: secondPlan.scenes[0]!,
    terminalContinuity: secondPlan.terminalContinuity,
    updatedAt: now
  }, 'del-user');
  f.spindle.chat.getMessages = async () => [{ id: 'msg-1', role: 'assistant', is_user: false, swipe_id: 0, name: 'Mira', content: 'First beat.' }] as any;
  registerVisualNovelBackend(f.spindle);

  f.fire('MESSAGE_DELETED', { chatId: 'chat', messageId: 'msg-2' }, 'del-user');
  await waitFor(() => (f.data.get(chatStatePath('chat')) as StoredChatState | undefined)?.activeTurnPath === firstPath);
  const saved = f.data.get(chatStatePath('chat')) as StoredChatState;
  expect(saved.activeTurnPath).toBe(firstPath);
  expect(saved.latestScene?.sceneId).toBe(firstPlan.scenes[0]!.sceneId);
});

test('six-picture review queue dispatches only the two approved payloads and honors skip, swipeId, jobId, double-tap, and Data Saver', async () => {
  const f = generationFixture();
  const dispatched: Array<{ prompt: string }> = [];
  f.spindle.imageGen.generate = (async (input: { prompt: string }) => {
    dispatched.push({ prompt: input.prompt });
    return { imageId: `img-${dispatched.length}`, imageUrl: `/img-${dispatched.length}`, imageDataUrl: null, model: 'mock', provider: 'mock' };
  }) as any;
  const sixParagraphs = [
    'Passage 1: Dawn breaks over the harbor.',
    'Passage 2: Mira checks the brass compass.',
    'Passage 3: Fog curls around the stone pier.',
    'Passage 4: A lantern flickers near the gate.',
    'Passage 5: Mira steps onto the wooden deck.',
    'Passage 6: The shipbell rings in the mist.',
  ].join('\n\n');
  f.spindle.chat.getMessages = async () => [{ id: 'assistant-1', role: 'assistant', is_user: false, swipe_id: 0, swipes: [sixParagraphs], name: 'Mira', content: sixParagraphs }] as any;
  f.spindle.generate.raw = async () => ({
    content: JSON.stringify(generationPayload([0, 1, 2, 3, 4, 5])),
  });
  f.data.set('config.json', {
    generateImages: true,
    reviewImages: true,
    referenceAnchoring: false,
    maxImagesPerTurn: 6,
    imageConcurrency: 6,
    includeCharacterContext: false,
    includePersonaContext: false,
  });
  registerVisualNovelBackend(f.spindle);
  await sendState(f.spindle, 'chat', 'batch-user', { viewOpen: true });
  const saved = () => f.data.get(turnPath('chat', 'assistant-1', 0)) as StoredTurnRecord;
  await waitFor(() => (saved()?.imageRequests?.filter(r => r.state === 'review').length ?? 0) === 6);
  const requests = saved().imageRequests!.filter(r => r.state === 'review');
  expect(requests).toHaveLength(6);
  expect(dispatched).toHaveLength(0);

  const scope = {
    chatId: 'chat',
    messageId: 'assistant-1',
    swipeId: 0,
    sourceFingerprint: saved().plan.key.sourceFingerprint,
  };
  // Wrong swipeId and mismatched jobId are rejected with zero dispatches.
  f.request({ type: 'vn_image_review', ...scope, swipeId: 1, jobId: requests[1]!.jobId, requestId: requests[1]!.requestId, action: 'generate' }, 'batch-user');
  f.request({ type: 'vn_image_review', ...scope, jobId: requests[0]!.jobId, requestId: requests[1]!.requestId, action: 'generate' }, 'batch-user');
  await new Promise(resolve => setTimeout(resolve, 10));
  expect(dispatched).toHaveLength(0);

  // Approve #2 and #5 only; double-tap #2 must not dispatch twice.
  f.request({ type: 'vn_image_review', ...scope, jobId: requests[1]!.jobId, requestId: requests[1]!.requestId, action: 'generate' }, 'batch-user');
  f.request({ type: 'vn_image_review', ...scope, jobId: requests[1]!.jobId, requestId: requests[1]!.requestId, action: 'generate' }, 'batch-user');
  f.request({ type: 'vn_image_review', ...scope, jobId: requests[4]!.jobId, requestId: requests[4]!.requestId, action: 'generate' }, 'batch-user');
  // Skip #3 (0 provider calls).
  f.request({ type: 'vn_image_review', ...scope, jobId: requests[2]!.jobId, requestId: requests[2]!.requestId, action: 'skip' }, 'batch-user');
  await waitFor(() => dispatched.length === 2);
  await new Promise(resolve => setTimeout(resolve, 15));

  expect(dispatched.map(d => d.prompt)).toEqual([requests[1]!.prompt, requests[4]!.prompt]);
  const latestByJob = new Map(saved().imageRequests!.map(r => [r.jobId, r]));
  expect(latestByJob.get(requests[1]!.jobId)?.state).toBe('approved');
  expect(latestByJob.get(requests[4]!.jobId)?.state).toBe('approved');
  expect(latestByJob.get(requests[2]!.jobId)?.state).toBe('skipped');
  for (const idx of [0, 3, 5]) {
    expect(latestByJob.get(requests[idx]!.jobId)?.state).toBe('review');
  }
});

test('held ensemble slot repair updates only the selected slot in-place with zero provider calls and rejects overflow or swapped traits', async () => {
  const f = generationFixture();
  const dispatched: Array<{ prompt: string }> = [];
  f.spindle.imageGen.generate = (async (input: { prompt: string }) => {
    dispatched.push({ prompt: input.prompt });
    return { imageId: `img-${dispatched.length}`, imageUrl: `/img-${dispatched.length}`, imageDataUrl: null, model: 'mock', provider: 'mock' };
  }) as any;
  const twoParagraphs = [
    'Mira, Mira Vale, and Lady Mira gather at the conservatory fountain.',
    'A brass lantern glows beside the marble steps.',
  ].join('\n\n');
  f.spindle.chat.getMessages = async () => [{ id: 'assistant-1', role: 'assistant', is_user: false, swipe_id: 0, swipes: [twoParagraphs], name: 'Mira', content: twoParagraphs }] as any;
  const payload = generationPayload([0, 1]);
  payload.scenes[0]!.cast = ['Mira', 'Mira Vale', 'Lady Mira'];
  (payload as any).characters = [
    { name: 'Mira', description: 'black hair, brown eyes' },
    { name: 'Mira Vale', description: 'red hair, hazel eyes' },
    { name: 'Lady Mira', description: 'blonde hair, blue eyes' },
  ];
  (payload.cues[0] as any) = {
    ...payload.cues[0],
    imageTemplateId: 'ensemble',
    visibleCharacters: ['Mira', 'Mira Vale', 'Lady Mira'],
  };
  f.spindle.generate.raw = async () => ({ content: JSON.stringify(payload) });
  f.data.set('config.json', {
    generateImages: true,
    reviewImages: true,
    referenceAnchoring: false,
    dynamicImageTemplates: false,
    defaultImageTemplateId: 'ensemble',
    maxImagesPerTurn: 2,
    imageConcurrency: 2,
    includeCharacterContext: false,
    includePersonaContext: false,
  });
  registerVisualNovelBackend(f.spindle);
  await sendState(f.spindle, 'chat', 'ens-user', { viewOpen: true });
  const saved = () => f.data.get(turnPath('chat', 'assistant-1', 0)) as StoredTurnRecord;
  await waitFor(() => (saved()?.imageRequests?.filter(r => r.state === 'review').length ?? 0) === 2);
  const initialReview = saved().imageRequests!.filter(r => r.state === 'review');
  expect(initialReview).toHaveLength(2);
  expect(dispatched).toHaveLength(0);

  const ensReq = initialReview[0]!;
  const otherReq = initialReview[1]!;
  const scope = {
    chatId: 'chat',
    messageId: 'assistant-1',
    swipeId: 0,
    sourceFingerprint: saved().plan.key.sourceFingerprint,
  };

  // Repair the 2nd of 3 similar aliases in-place while the 2nd picture remains held.
  f.request({
    type: 'vn_correct_image_subject',
    version: 1,
    ...scope,
    requestId: 'corr-slot-1',
    jobId: ensReq.jobId,
    reviewRequestId: ensReq.requestId,
    templateId: 'ensemble',
    subject: {
      kind: 'ensemble_member',
      slotIndex: 1,
      slotId: 'slot-1',
      name: 'Mira Vale',
      appearance: 'silver hair, emerald eyes',
      attire: 'emerald coat',
      saveAppearance: false,
    },
  }, 'ens-user');

  await waitFor(() => {
    const reqs = saved().imageRequests?.filter(r => r.jobId === ensReq.jobId && r.state === 'review') ?? [];
    return reqs.some(r => r.requestId !== ensReq.requestId && r.prompt.includes('silver hair, emerald eyes'));
  });
  expect(dispatched).toHaveLength(0);
  const afterRepair = saved().imageRequests!.filter(r => r.state === 'review');
  const repairedEns = afterRepair.find(r => r.jobId === ensReq.jobId)!;
  const untouchedOther = afterRepair.find(r => r.jobId === otherReq.jobId)!;
  expect(repairedEns.prompt).toContain('Mira (black hair, brown eyes)');
  expect(repairedEns.prompt).toContain('Mira Vale (silver hair, emerald eyes');
  expect(repairedEns.prompt).toContain('Lady Mira (blonde hair, blue eyes)');
  expect(untouchedOther.requestId).toBe(otherReq.requestId);
  expect(untouchedOther.prompt).toBe(otherReq.prompt);

  // Swapped traits in an edit are rejected while keeping the held draft intact.
  f.request({
    type: 'vn_image_review',
    ...scope,
    jobId: ensReq.jobId,
    requestId: repairedEns.requestId,
    action: 'preview',
    edits: {
      prompt: repairedEns.prompt.replace(
        /black hair, brown eyes|blonde hair, blue eyes/g,
        m => m === 'black hair, brown eyes' ? 'blonde hair, blue eyes' : 'black hair, brown eyes'
      ),
    },
  }, 'ens-user');
  await waitFor(() => f.sent.some((m: any) => m.type === 'vn_error' && String(m.error).includes('cast')));
  expect(saved().imageRequests!.find(r => r.requestId === repairedEns.requestId)?.state).toBe('review');

  // Budget overflow on strict slot repair retains the previous held draft.
  f.request({
    type: 'vn_correct_image_subject',
    version: 1,
    ...scope,
    requestId: 'corr-overflow',
    jobId: ensReq.jobId,
    reviewRequestId: repairedEns.requestId,
    templateId: 'ensemble',
    subject: {
      kind: 'ensemble_member',
      slotIndex: 1,
      slotId: 'slot-1',
      name: 'everyone',
      appearance: 'silver hair, emerald eyes',
      saveAppearance: false,
    },
  }, 'ens-user');
  await waitFor(() => f.sent.filter((m: any) => m.type === 'vn_error').length >= 2);
  expect(saved().imageRequests!.find(r => r.requestId === repairedEns.requestId)?.state).toBe('review');
  expect(dispatched).toHaveLength(0);
});

test("extension-wide generation revocation cancels the first plan before a turn key exists", async () => {
  const f = generationFixture();
  const gate = deferred<any>();
  let calls = 0;
  f.spindle.generate.raw = async () => { calls++; return gate.promise; };
  const session = registerVisualNovelBackend(f.spindle);
  const pending = sendState(f.spindle, "chat", "permission-user", { viewOpen: true, requestId: "permission-open" });
  try {
    await waitFor(() => calls > 0);
    f.fire("PERMISSION_CHANGED", { permission: "generation", granted: false });
    gate.resolve({ content: JSON.stringify(generationPayload([0, 1])) });
    await pending;
    expect(f.sent.some((message: any) => message.type === "vn_turn")).toBe(false);
    expect(f.gates).toHaveLength(0);
    expect([...f.data.keys()].some(path => path.startsWith("turns/"))).toBe(false);
  } finally {
    session.dispose();
  }
});
