// Adopted from cache-review probe `.cache/scene-cache/probes/controller-lifecycle.probe.test.ts` (import paths adjusted).
/**
 * Independent probe (cache-review): the REAL controller lifecycle through
 * registerVisualNovelBackend — host events, frontend requests, planner (mock
 * sidecar), asset pipeline and the process-wide scene cache. No manual
 * bumpEpoch/invalidateScope calls: every cache transition must come from the
 * controller's own wiring.
 */
import { describe, expect, test, spyOn } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { registerVisualNovelBackend, sceneImageCache, viewRegistry } from "./controller.js";
import { sceneImageScope } from "../core/scene-image-cache.js";
import { saveTurnRecord, turnPath, type StoredTurnRecord } from "./storage.js";

async function waitFor(condition: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error("Timed out waiting for condition");
    await new Promise<void>((resolve) => setTimeout(resolve, 5));
  }
}
const settle = (ms = 40) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type Script = { speaker: string; location: string; claimNew: boolean; reason: string; cues: Array<number | [number, string]>; expression?: string };
const CONTENT = "One.\n\nTwo.\n\nThree.\n\nFour.";

function fixture() {
  const handlers = new Map<string, Array<(...args: unknown[]) => void>>();
  let frontend: ((payload: unknown, userId: string) => void) | null = null;
  const data = new Map<string, unknown>();
  const sent: Array<Record<string, unknown>> = [];
  const providerCalls: string[] = [];
  const images = new Set<string>();
  const deletes: string[] = [];
  let seq = 0;
  let script: Script = { speaker: "Mira", location: "Observatory", claimNew: true, reason: "initial", cues: [0] };
  const messages: Array<Record<string, unknown>> = [];
  let gate: { pending: boolean; release: () => void } | null = null;
  data.set("config.json", {
    reviewImages: false, generateImages: true, maxImagesPerTurn: 2, imageConcurrency: 2, referenceAnchoring: false, debugLogging: false,
    includeCharacterContext: false, includePersonaContext: false, includeLorebookContext: false
  });
  const spindle = {
    on: (event: string, handler: (...args: unknown[]) => void) => { handlers.set(event, [...(handlers.get(event) ?? []), handler]); },
    chats: {get:async(id:string)=>({id})}, onFrontendMessage: (fn: (payload: unknown, userId: string) => void) => { frontend = fn; },
    userStorage: {
      getJson: async (path: string, options: { fallback: unknown }) => data.get(path) ?? options.fallback,
      setJson: async (path: string, value: unknown) => { data.set(path, value); }
    },
    chat: { getMessages: async (chatId: string) => messages.filter((m) => m.chat_id === chatId) },
    generate: {
      raw: async () => ({ content: JSON.stringify({
        scenes: [{
          startParagraph: 0,
          boundary: { claimedNewScene: script.claimNew, reason: script.reason, location: script.location, timeOfDay: "night", majorTimeJump: false, environmentReplacement: false, forced: false },
          environment: { location: script.location, timeOfDay: "night", weather: null, lighting: "lantern light", description: `An old ${script.location.toLowerCase()}`, persistentElements: ["brass telescope"] },
          cast: [script.speaker], character: script.speaker,
          basePrompt: "base", compositionLock: `${script.speaker} centered ${Math.random()}`
        }],
        cues: script.cues.map((entry) => Array.isArray(entry) ? { paragraphIndex: entry[0], character: script.speaker, expression: entry[1] } : { paragraphIndex: entry, character: script.speaker, expression: script.expression ?? "smile" }),
        choices: [], effects: [], speakers: [],
        characters: [{ name: "Mira", description: "silver hair, green eyes, red coat" }, { name: "Alex", description: "black hair, brown eyes, grey hoodie" }]
      }) })
    },
    imageGen: {
      generate: async (input: { prompt: string }) => {
        providerCalls.push(input.prompt);
        if (gate?.pending) await new Promise<void>((resolve) => { gate!.release = resolve; });
        const imageId = `img-${++seq}`; images.add(imageId);
        return { imageId, imageUrl: `/api/v1/images/${imageId}`, imageDataUrl: "", model: "m", provider: "comfyui" };
      },
      getConnection: async () => ({ provider: "comfyui" }),
      listConnections: async () => [{ provider: "comfyui", is_default: true }]
    },
    images: { get: async (id: string) => images.has(id) ? { id } : null, delete: async (id: string) => { deletes.push(id); return true; } },
    sendToFrontend: (message: Record<string, unknown>) => { sent.push(message); },
    log: { warn() {}, error() {}, info() {} }
  } as unknown as SpindleAPI;
  const fire = (event: string, ...args: unknown[]) => { for (const handler of handlers.get(event) ?? []) handler(...args); };
  const request = (payload: unknown) => frontend!(payload, "user-1");
  const say = async (chatId: string, id: string, s: Script) => {
    script = s;
    messages.push({ id, chat_id: chatId, content: CONTENT, is_user: false, name: s.speaker, swipe_id: 0, swipes: [CONTENT], swipe_dates: [1], extra: {}, parent_message_id: null, branch_id: null, created_at: 1, index_in_chat: messages.length, send_date: 1 });
    const before = sent.length;
    viewRegistry().open("user-1", chatId);
    fire("GENERATION_ENDED", { chatId, messageId: id, content: CONTENT }, "user-1");
    await waitFor(() => sent.slice(before).some((m) => m.type === "vn_turn" && (m.turn as { messageId: string }).messageId === id));
    await settle();
    return sent.slice(before);
  };
  const record = (chatId: string, id: string) => data.get(turnPath(chatId, id, 0)) as StoredTurnRecord;
  const openGate = () => { gate = { pending: true, release: () => {} }; };
  const closeGate = () => { gate!.pending = false; gate!.release(); };
  return { spindle, fire, request, say, record, sent, providerCalls, images, deletes, data, messages, openGate, closeGate };
}

describe("probe: real controller lifecycle with the scene cache", () => {
  test("a stalled reader reports a retryable error and its late reply cannot replace a fresh turn", async () => {
    const f = fixture();
    const chatId = "deadline-chat";
    const id = "deadline-message";
    f.data.set("config.json", { generateImages: false, includeCharacterContext: false, includePersonaContext: false, includeLorebookContext: false });
    f.messages.push({ id, chat_id: chatId, content: CONTENT, is_user: false, name: "Mira", swipe_id: 0 });
    const normal = f.spindle.generate.raw.bind(f.spindle.generate);
    let release!: (reason: Error) => void;
    let calls = 0;
    f.spindle.generate.raw = (async (...args: any[]) => {
      calls++;
      if (calls === 1) return new Promise((_, reject) => { release = reject; });
      return normal(...args as [any]);
    }) as any;
    const originalTimer = globalThis.setTimeout;
    const timer = spyOn(globalThis, "setTimeout").mockImplementation(((fn: any, ms: number, ...args: any[]) => originalTimer(fn, ms === 180_000 ? 30 : ms, ...args)) as any);
    try {
      registerVisualNovelBackend(f.spindle);
      viewRegistry().open("user-1", chatId);
      f.fire("GENERATION_ENDED", { chatId, messageId: id, content: CONTENT }, "user-1");
      await waitFor(() => f.sent.some(m => m.type === "vn_error" && String(m.error).includes("took too long")));
      expect(calls).toBe(1); // No automatic second paid request after a timeout.
      expect(f.record(chatId, id)).toBeUndefined();
      timer.mockRestore();
      f.request({ type: "vn_refresh", chatId });
      await waitFor(() => f.sent.some(m => m.type === "vn_turn"));
      const before = JSON.stringify(f.record(chatId, id));
      const turns = f.sent.filter(m => m.type === "vn_turn").length;
      release(new Error("The old provider request finally failed."));
      await settle();
      expect(JSON.stringify(f.record(chatId, id))).toBe(before);
      expect(f.sent.filter(m => m.type === "vn_turn")).toHaveLength(turns);
      expect(f.providerCalls).toHaveLength(0);
      expect(calls).toBe(2); // Late failures must not trigger the planner's normal retry.
    } finally { timer.mockRestore(); viewRegistry().close("user-1", chatId); }
  });
  test("end-to-end: reuse, extra swaps before first vn_turn, retry, chat switch, delete, stale late result", async () => {
    const f = fixture();
    registerVisualNovelBackend(f.spindle);
    const cache = sceneImageCache();
    const scopeA = sceneImageScope("user-1", "chat-A");

    // T1: Mira, cap 2, cues at p0..p3 (same expression -> identical prompts). 2 provider calls; p2/p3 are cache cues.
    const t1 = await f.say("chat-A", "m1", { speaker: "Mira", location: "Observatory", claimNew: true, reason: "initial", cues: [[0, "smile"], [1, "angry"], [2, "smile"], [3, "angry"]] });
    expect(f.providerCalls.length).toBe(2);
    const r1 = f.record("chat-A", "m1");
    expect(r1.plan.visualCues.length).toBe(2);
    expect(r1.plan.cacheCues?.length).toBe(2);
    await waitFor(() => f.record("chat-A", "m1").jobs.filter((j) => j.provider === "cache").length === 2);
    const cacheViews = t1.concat(f.sent).filter((m) => m.type === "vn_asset" && (m.asset as { source?: string }).source === "cache");
    expect(cacheViews.length).toBeGreaterThanOrEqual(2);         // late-population extra swaps broadcast as vn_asset
    expect(f.providerCalls.length).toBe(2);                     // ...without any request
    expect(cache.snapshot(scopeA).length).toBe(2);              // two keys: smile and angry

    // T2: Alex in the same observatory (speaker-induced new scene id): different identity -> 2 calls.
    await f.say("chat-A", "m2", { speaker: "Alex", location: "Observatory", claimNew: false, reason: "none", cues: [[0, "smile"], [1, "angry"]] });
    expect(f.providerCalls.length).toBe(4);
    const r2 = f.record("chat-A", "m2");
    expect(r2.plan.scenes[0]!.sceneId).not.toBe(r1.plan.scenes[0]!.sceneId);
    expect(r2.plan.scenes[0]!.priorSceneId).toBe(r1.plan.scenes[0]!.priorSceneId);

    // T3: Mira again, cues p0..p2: zero calls; the FIRST vn_turn already carries the cache swap for p2.
    const t3 = await f.say("chat-A", "m3", { speaker: "Mira", location: "Observatory", claimNew: false, reason: "none", cues: [[0, "smile"], [1, "angry"], [2, "smile"]] });
    expect(f.providerCalls.length).toBe(4);
    const firstTurnView = t3.find((m) => m.type === "vn_turn") as { turn: { assets: Array<{ paragraphIndex: number; status: string; source?: string; imageId?: string }> } };
    const assets3 = firstTurnView.turn.assets;
    expect(assets3.filter((a) => a.source === "cache").map((a) => a.paragraphIndex)).toEqual([2]);
    expect(assets3.find((a) => a.source === "cache")!.status).toBe("generated");
    await waitFor(() => f.record("chat-A", "m3").jobs.every((j) => j.status === "generated"));
    const r3 = f.record("chat-A", "m3");
    expect(new Set(r3.jobs.map((j) => j.imageId)).size).toBe(2);
    expect(r3.jobs[0]!.imageId).toBe(r1.jobs[0]!.imageId);      // reused turn-1 image
    expect(r3.jobs.every((j) => j.ownerTurnKey.assistantMessageId === "m3")).toBe(true); // owned by T3

    // Retry T3: everything is generated -> kept, no provider call, cache job untouched.
    const beforeRetry = f.sent.length;
    f.request({ type: "vn_retry_turn", chatId: "chat-A", messageId: "m3" });
    await waitFor(() => f.sent.slice(beforeRetry).some((m) => m.type === "vn_turn"));
    await settle();
    expect(f.providerCalls.length).toBe(4);
    expect(f.record("chat-A", "m3").jobs.filter((j) => j.provider === "cache").length).toBe(1);

    // Browser ack on the cache job works from the record alone.
    const cacheJob = r3.jobs.find((j) => j.provider === "cache")!;
    f.request({ type: "vn_asset_ready", chatId: "chat-A", messageId: "m3", jobId: cacheJob.jobId, sourceFingerprint: r3.plan.key.sourceFingerprint });
    await waitFor(() => f.record("chat-A", "m3").jobs.find((j) => j.jobId === cacheJob.jobId)!.status === "browser_ready");

    // Stale late result: T4 starts generating, GENERATION_STARTED interrupts, late completion is not cached.
    f.openGate();
    const messagesBefore = f.providerCalls.length;
    const t4 = f.say("chat-A", "m4", { speaker: "Mira", location: "Observatory", claimNew: false, reason: "none", cues: [0], expression: "laugh" });
    await waitFor(() => f.providerCalls.length === messagesBefore + 1);
    f.fire("GENERATION_STARTED", { chatId: "chat-A" }, "user-1");
    f.closeGate();
    await t4;
    expect(cache.snapshot(scopeA).length).toBe(4);              // 2 Mira + 2 Alex keys; the late "laugh" render was NOT admitted
    expect(f.record("chat-A", "m4").jobs[0]!.status).not.toBe("generated");

    // Chat switch: viewing chat B releases chat A's scope.
    // REVIEW NOTE: the controller only learns the "active" chat from vn_get_state; a chat that
    // only ever received host events is never released by a later switch (P3, see verdict).
    f.request({ type: "vn_get_state", chatId: "chat-A", viewOpen: true });
    await settle();
    expect(cache.snapshot(scopeA).length).toBe(4);              // asking for the same chat releases nothing
    f.request({ type: "vn_get_state", chatId: "chat-B", viewOpen: true });
    await waitFor(() => cache.snapshot(scopeA).length === 0);
    expect(cache.stats().invalidations.chat_switch).toBeGreaterThanOrEqual(1);
    f.request({ type: "vn_get_state", chatId: "chat-A", viewOpen: true });
    await settle();
    // Back in chat A the same Mira cue must generate again (no resurrection).
    const calls = f.providerCalls.length;
    await f.say("chat-A", "m5", { speaker: "Mira", location: "Observatory", claimNew: false, reason: "none", cues: [0] });
    expect(f.providerCalls.length).toBe(calls + 1);
    expect(cache.snapshot(scopeA).length).toBe(1);

    // Delete: scope cleared and generation advanced; nothing was ever deleted from the host.
    f.fire("MESSAGE_DELETED", { chatId: "chat-A", messageId: "m5" }, "user-1");
    await waitFor(() => cache.snapshot(scopeA).length === 0);
    expect(cache.generation(scopeA)).toBeGreaterThanOrEqual(2);  // chat switch + delete
    expect(f.deletes).toEqual([]);
    // Every persisted record still holds its image ids after all cache churn.
    for (const id of ["m1", "m2", "m3"]) expect(f.record("chat-A", id).jobs.every((j) => j.imageId)).toBe(true);
  });

  test("a provider that ignores abort cannot leave the chat looking busy after the reader closes", async () => {
    const f = fixture();
    registerVisualNovelBackend(f.spindle);
    const chatId = "stalled-chat";
    f.openGate();
    const turn = await f.say(chatId, "m1", { speaker: "Mira", location: "Attic", claimNew: true, reason: "initial", cues: [0] });
    await waitFor(() => f.providerCalls.length === 1);
    const record = f.record(chatId, "m1");
    expect(record.jobs[0]!.status === "queued" || record.jobs[0]!.status === "generating").toBe(true);

    // The provider never settles. Closing the reader aborts the batch; ownership
    // must be released immediately, not when (or if) that call returns.
    f.request({ type: "vn_view", chatId, open: false });
    await settle();
    f.request({ type: "vn_view", chatId, open: true });
    await settle();

    const before = f.sent.length;
    f.request({ type: "vn_replan_turn", version: 1, chatId, messageId: "m1", swipeId: 0, sourceFingerprint: record.plan.key.sourceFingerprint, requestId: "replan-1" });
    await waitFor(() => f.sent.slice(before).some((m) => m.type === "vn_turn" || (m.type === "vn_error" && m.operation === "vn_replan_turn")));
    const outcome = f.sent.slice(before).find((m) => m.type === "vn_turn" || m.type === "vn_error");
    expect(String(outcome?.error ?? "")).not.toContain("skip waiting pictures");
    expect(outcome?.type).toBe("vn_turn");
    expect(f.record(chatId, "m1").plan.key.revision).toBe(record.plan.key.revision + 1);

    f.closeGate();
    await turn;
    await settle();
  });
});

  test("a provider that ignores abort cannot leave the chat looking busy after the reader closes", async () => {
    const f = fixture();
    registerVisualNovelBackend(f.spindle);
    const chatId = "stalled-chat";
    f.openGate();
    const turn = await f.say(chatId, "m1", { speaker: "Mira", location: "Attic", claimNew: true, reason: "initial", cues: [0] });
    await waitFor(() => f.providerCalls.length === 1);
    const record = f.record(chatId, "m1");
    expect(record.jobs[0]!.status === "queued" || record.jobs[0]!.status === "generating").toBe(true);

    // The provider never settles. Closing the reader aborts the batch; ownership
    // must be released immediately, not when (or if) that call returns.
    f.request({ type: "vn_view", chatId, open: false });
    await settle();
    f.request({ type: "vn_view", chatId, open: true });
    await settle();

    const before = f.sent.length;
    f.request({ type: "vn_replan_turn", version: 1, chatId, messageId: "m1", swipeId: 0, sourceFingerprint: record.plan.key.sourceFingerprint, requestId: "replan-1" });
    await waitFor(() => f.sent.slice(before).some((m) => m.type === "vn_turn" || (m.type === "vn_error" && m.operation === "vn_replan_turn")));
    const outcome = f.sent.slice(before).find((m) => m.type === "vn_turn" || m.type === "vn_error");
    expect(String(outcome?.error ?? "")).not.toContain("skip waiting pictures");
    expect(outcome?.type).toBe("vn_turn");
    expect(f.record(chatId, "m1").plan.key.revision).toBe(record.plan.key.revision + 1);

    f.closeGate();
    await turn;
    await settle();
  });
test('stale same-ID edits and duplicate notices do not replace or abort the current picture batch',async()=>{
 const f=fixture(),chatId='stale-edit-chat';registerVisualNovelBackend(f.spindle);f.openGate();
 await f.say(chatId,'m1',{speaker:'Mira',location:'Attic',claimNew:true,reason:'initial',cues:[0]});
 await waitFor(()=>f.providerCalls.length===1);
 const first=f.record(chatId,'m1'),message=f.messages[0]!;
 f.fire('MESSAGE_EDITED',{chatId,message:{...message,content:'An obsolete version.'}},'user-1');
 await settle();expect(f.providerCalls).toHaveLength(1);expect(f.record(chatId,'m1').plan.key).toEqual(first.plan.key);
 f.fire('MESSAGE_EDITED',{chatId,message:{...message}},'user-1');await settle();
 expect(f.providerCalls).toHaveLength(1);expect(f.record(chatId,'m1').plan.key).toEqual(first.plan.key);
 f.closeGate();await waitFor(()=>f.record(chatId,'m1').jobs.some(j=>j.status==='generated'));
 f.request({type:'vn_view',chatId,open:false});
});

test('a real latest-message edit retires obsolete images while replacement planning waits',async()=>{
 const f=fixture(),chatId='real-edit-chat';registerVisualNovelBackend(f.spindle);f.openGate();
 await f.say(chatId,'m1',{speaker:'Mira',location:'Attic',claimNew:true,reason:'initial',cues:[0]});
 await waitFor(()=>f.providerCalls.length===1);
 const original=f.record(chatId,'m1');let planning=false;let release!:()=>void;
 const normal=f.spindle.generate.raw.bind(f.spindle.generate);
 f.spindle.generate.raw=async(...args:any[])=>{planning=true;await new Promise<void>(resolve=>release=resolve);return normal(...args as [any]);};
 const message={...f.messages[0]!,content:'A changed scene.\n\nAnother paragraph.'};f.messages[0]=message;
 const before=f.sent.length;f.fire('MESSAGE_EDITED',{chatId,message},'user-1');await waitFor(()=>planning);
 f.closeGate();await settle();
 expect(f.sent.slice(before).some(m=>m.type==='vn_asset'&&(m.asset as any)?.status==='generated'&&m.sourceFingerprint===original.plan.key.sourceFingerprint)).toBe(false);
 expect(f.record(chatId,'m1').jobs.some(j=>j.status==='generated')).toBe(false);
 release();await waitFor(()=>f.record(chatId,'m1').plan.key.sourceFingerprint!==original.plan.key.sourceFingerprint);
 f.request({type:'vn_view',chatId,open:false});
});

test('close cleanup preserves a newer queued record write instead of replacing its snapshot',async()=>{
 const f=fixture(),chatId='cleanup-write-race';registerVisualNovelBackend(f.spindle);f.openGate();
 await f.say(chatId,'m1',{speaker:'Mira',location:'Attic',claimNew:true,reason:'initial',cues:[0]});
 await waitFor(()=>f.providerCalls.length===1);
 const record=f.record(chatId,'m1'),path=turnPath(chatId,'m1',0);
 const set=f.spindle.userStorage.setJson.bind(f.spindle.userStorage);let waiting=false,release!:()=>void;
 f.spindle.userStorage.setJson=async(...args:any[])=>{
   if(args[0]===path&&!waiting){waiting=true;await new Promise<void>(resolve=>release=resolve);}
   return set(...args as Parameters<typeof set>);
 };
 const write=saveTurnRecord(f.spindle,path,{...record,error:'Preserve the queued update',correctionRequestIds:['queued-correction']},'user-1');
 await waitFor(()=>waiting);f.request({type:'vn_view',chatId,open:false});await settle();
 release();await write;await waitFor(()=>f.record(chatId,'m1').jobs.every(j=>j.status==='cancelled'));
 expect(f.record(chatId,'m1')).toMatchObject({error:'Preserve the queued update',correctionRequestIds:['queued-correction']});
 f.closeGate();await settle();
});

test('a duplicate notice during pending asset startup does not spend another planning call',async()=>{
 const f=fixture(),chatId='pending-start-duplicate';registerVisualNovelBackend(f.spindle);
 const get=f.spindle.userStorage.getJson.bind(f.spindle.userStorage);let held=false,release!:()=>void,calls=0;
 const raw=f.spindle.generate.raw.bind(f.spindle.generate);
 f.spindle.generate.raw=async(...args:any[])=>{calls++;return raw(...args as [any]);};
 f.spindle.userStorage.getJson=async<T>(path:string,options?:{fallback?:T;userId?:string}):Promise<T>=>{
   if(path==='config.json'&&!held&&f.sent.some(m=>m.type==='vn_turn')){held=true;await new Promise<void>(resolve=>release=resolve);}
   return get<T>(path,options);
 };
 await f.say(chatId,'m1',{speaker:'Mira',location:'Attic',claimNew:true,reason:'initial',cues:[0]});
 await waitFor(()=>held);expect(calls).toBe(1);
 try {
   f.fire('MESSAGE_EDITED',{chatId,message:{...f.messages[0]!}},'user-1');await settle(100);
   expect(calls).toBe(1);expect(f.providerCalls).toHaveLength(0);
 } finally {release();}
 await waitFor(()=>f.record(chatId,'m1').jobs.some(j=>j.status==='generated'));
 expect(f.providerCalls).toHaveLength(1);f.request({type:'vn_view',chatId,open:false});
});


test('data saver pauses automatic dispatch after cache misses, resumes current work, and keeps provider totals scoped',async()=>{
 const f=fixture(),chatId='saver-initial';f.data.set('config.json',{...(f.data.get('config.json') as any),dataSaverMode:true,imageConcurrency:1});registerVisualNovelBackend(f.spindle);
 await f.say(chatId,'saver-message',{speaker:'Mira',location:'Observatory',claimNew:true,reason:'initial',cues:[[0,'smile'],[1,'angry']]});
 await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_image_activity'&&m.chatId===chatId&&m.activity.totals.held>0));expect(f.providerCalls).toHaveLength(0);
 const current=f.record(chatId,'saver-message'),held=current.imageRequests!.find(r=>r.state==='prepared')!;f.request({type:'vn_image_review',chatId,messageId:current.plan.key.assistantMessageId,sourceFingerprint:current.plan.key.sourceFingerprint,requestId:held.requestId,action:'generate'});await waitFor(()=>f.providerCalls.length===1);await settle();expect(f.providerCalls).toHaveLength(1);
 f.request({type:'vn_set_config',patch:{dataSaverMode:false},requestId:'saver-off'});await waitFor(()=>f.providerCalls.length===2);await settle();
 const activity=f.sent.filter((m:any)=>m.type==='vn_image_activity'&&m.chatId===chatId).at(-1) as any;expect(activity.activity.totals.attempts).toBe(2);expect(activity.activity.totals.succeeded).toBe(2);expect(activity.activity.price).toBe('unavailable');
 f.request({type:'vn_view',chatId,open:false});
});

test('enabling data saver leaves an already sent call running and pauses the next queued call',async()=>{
 const f=fixture(),chatId='saver-inflight';f.data.set('config.json',{...(f.data.get('config.json') as any),imageConcurrency:1});registerVisualNovelBackend(f.spindle);f.openGate();
 await f.say(chatId,'saver-inflight-message',{speaker:'Mira',location:'Garden',claimNew:true,reason:'initial',cues:[[0,'smile'],[1,'angry']]});await waitFor(()=>f.providerCalls.length===1);
 f.request({type:'vn_set_config',patch:{dataSaverMode:true},requestId:'saver-on'});await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_config'&&m.requestId==='saver-on'));f.closeGate();
 await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_image_activity'&&m.chatId===chatId&&m.activity.totals.held>0));expect(f.providerCalls).toHaveLength(1);
 f.request({type:'vn_view',chatId,open:false});f.request({type:'vn_set_config',patch:{dataSaverMode:false},requestId:'closed-off'});await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_config'&&m.requestId==='closed-off'));await settle();expect(f.providerCalls).toHaveLength(1);
});

test('a user-approved reviewed picture may dispatch with data saver enabled',async()=>{
 const f=fixture(),chatId='saver-manual';f.data.set('config.json',{...(f.data.get('config.json') as any),dataSaverMode:true,reviewImages:true,imageConcurrency:1});registerVisualNovelBackend(f.spindle);
 await f.say(chatId,'saver-manual-message',{speaker:'Mira',location:'Garden',claimNew:true,reason:'initial',cues:[0]});await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_image_requests'&&m.requests.some((r:any)=>r.state==='review')));
 const record=f.record(chatId,'saver-manual-message'),request=record.imageRequests!.find(r=>r.state==='review')!;expect(f.providerCalls).toHaveLength(0);
 f.request({type:'vn_image_review',chatId,messageId:record.plan.key.assistantMessageId,sourceFingerprint:record.plan.key.sourceFingerprint,requestId:request.requestId,action:'generate'});await waitFor(()=>f.providerCalls.length===1);await settle();expect(f.providerCalls).toHaveLength(1);f.request({type:'vn_view',chatId,open:false});
});


test('turn replacement while paused cannot revive the old reply when data saver turns off',async()=>{
 const f=fixture(),chatId='saver-replacement';f.data.set('config.json',{...(f.data.get('config.json') as any),dataSaverMode:true});registerVisualNovelBackend(f.spindle);
 await f.say(chatId,'old-paused',{speaker:'Mira',location:'Garden',claimNew:true,reason:'initial',cues:[0]});await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_image_activity'&&m.chatId===chatId&&m.activity.totals.held>0));
 await f.say(chatId,'new-current',{speaker:'Alex',location:'Observatory',claimNew:true,reason:'changed',cues:[0]});f.request({type:'vn_set_config',patch:{dataSaverMode:false},requestId:'replacement-off'});await waitFor(()=>f.providerCalls.length===1);await settle();const events=(f.sent.filter((m:any)=>m.type==='vn_image_activity'&&m.chatId===chatId).at(-1) as any).activity.events;expect(events.filter((e:any)=>e.kind==='provider-start').map((e:any)=>e.key.assistantMessageId)).toEqual(['new-current']);f.request({type:'vn_view',chatId,open:false});
});

test('compatible cache artwork remains reusable while data saver pauses new calls',async()=>{
 const f=fixture(),chatId='saver-cache';registerVisualNovelBackend(f.spindle);await f.say(chatId,'cache-owner',{speaker:'Mira',location:'Observatory',claimNew:true,reason:'initial',cues:[0]});await waitFor(()=>f.providerCalls.length===1);await settle();f.request({type:'vn_set_config',patch:{dataSaverMode:true},requestId:'cache-saver-on'});await waitFor(()=>f.sent.some((m:any)=>m.type==='vn_config'&&m.requestId==='cache-saver-on'));
 await f.say(chatId,'cache-reuse',{speaker:'Mira',location:'Observatory',claimNew:false,reason:'same room',cues:[0]});await waitFor(()=>f.record(chatId,'cache-reuse').jobs.some(j=>j.imageId));expect(f.providerCalls).toHaveLength(1);const activity=f.sent.filter((m:any)=>m.type==='vn_image_activity'&&m.chatId===chatId).at(-1) as any;expect(activity.activity.totals.cacheReuses).toBeGreaterThan(0);f.request({type:'vn_view',chatId,open:false});
});


test('explicit bulk retry approves already-prepared paused jobs without creating duplicate calls',async()=>{
 const f=fixture(),chatId='saver-bulk';f.data.set('config.json',{...(f.data.get('config.json') as any),dataSaverMode:true,imageConcurrency:2});registerVisualNovelBackend(f.spindle);
 await f.say(chatId,'bulk-current',{speaker:'Mira',location:'Garden',claimNew:true,reason:'initial',cues:[[0,'smile'],[1,'angry']]});await waitFor(()=>f.record(chatId,'bulk-current').imageRequests?.filter(r=>r.state==='prepared').length===2);const record=f.record(chatId,'bulk-current');
 f.request({type:'vn_queue_image_retries',version:1,chatId,sourceFingerprint:record.plan.key.sourceFingerprint,revision:record.plan.key.revision,messageId:record.plan.key.assistantMessageId,swipeId:Number(record.plan.key.swipeId),action:'enqueue',requestId:'bulk-approval',jobIds:record.jobs.map(j=>j.jobId)});await waitFor(()=>f.providerCalls.length===2);await settle();expect(f.providerCalls).toHaveLength(2);f.request({type:'vn_view',chatId,open:false});
});


test('an archived prepared request cannot approve a newer paused request for the same job',async()=>{
 const f=fixture(),chatId='saver-old-request',messageId='same-job';f.data.set('config.json',{...(f.data.get('config.json') as any),dataSaverMode:true});
 const write=f.spindle.userStorage.setJson.bind(f.spindle.userStorage);f.spindle.userStorage.setJson=(async(path:string,value:any,options:any)=>{if(path===turnPath(chatId,messageId,0)&&value.jobs?.[0]?.status==='queued'&&!value.imageRequests)value={...value,imageRequests:[{requestId:'archived-prepared',jobId:value.jobs[0].jobId,paragraphIndex:0,state:'prepared',prompt:'Earlier wording.',negativePrompt:'',model:'old',provider:'comfyui',connectionId:'old',parameters:{},referenceSummary:'none',createdAt:new Date(0).toISOString()}]};return write(path,value,options);}) as any;
 registerVisualNovelBackend(f.spindle);await f.say(chatId,messageId,{speaker:'Mira',location:'Garden',claimNew:true,reason:'initial',cues:[0]});await waitFor(()=>f.record(chatId,messageId).imageRequests?.filter(r=>r.state==='prepared').length===2);const record=f.record(chatId,messageId);
 f.request({type:'vn_image_review',chatId,messageId,sourceFingerprint:record.plan.key.sourceFingerprint,requestId:'archived-prepared',action:'generate'});await settle();expect(f.providerCalls).toHaveLength(0);expect(f.sent.some((m:any)=>m.type==='vn_error')).toBe(true);f.request({type:'vn_view',chatId,open:false});
});
