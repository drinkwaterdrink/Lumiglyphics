import assert from "node:assert/strict";
import test from "node:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { isFrontendRequest } from "../../protocol.js";
import { AssetScheduler } from "../core/asset-scheduler.js";
import { cloneChatVisualStateOnFork } from "./controller.js";
import { migrateCharacterAppearanceStates } from "./storage.js";
import { systemOneEndpoint } from "./system-one.js";

test("Phase 2F SEC-01: isFrontendRequest rejects unknown vn_* and malformed payloads while accepting valid ones", () => {
  assert.equal(isFrontendRequest({ type: "vn_bogus", chatId: "c1" }), false);
  assert.equal(isFrontendRequest({ type: "vn_set_system_one_key", key: "" }), false);
  assert.equal(isFrontendRequest({ type: "vn_set_config" }), false);
  assert.equal(isFrontendRequest({ type: "vn_import_audio_file", relativePath: "a.mp3" }), false);

  assert.equal(isFrontendRequest({ type: "vn_set_system_one_key", key: "sk-123" }), true);
  assert.equal(isFrontendRequest({ type: "vn_set_config", patch: { generateImages: false }, chatId: "c1" }), true);
  assert.equal(isFrontendRequest({ type: "vn_view", chatId: "c1", open: true }), true);
  assert.equal(isFrontendRequest({ type: "vn_get_state", chatId: "c1", viewOpen: false, prepare: false }), true);
});

test("Phase 2F SEC-03: systemOneEndpoint blocks RFC1918, link-local, and metadata IPs while allowing public HTTPS and localhost", () => {
  assert.equal(systemOneEndpoint("https://api.typesafe.ai"), "https://api.typesafe.ai/v1/systemone");
  assert.equal(systemOneEndpoint("http://localhost:8080"), "http://localhost:8080/v1/systemone");
  assert.equal(systemOneEndpoint("http://127.0.0.1:8080"), "http://127.0.0.1:8080/v1/systemone");

  for (const blocked of [
    "https://169.254.169.254/latest/meta-data",
    "https://10.0.0.1",
    "https://192.168.1.50",
    "https://172.16.0.10",
    "https://172.31.255.1",
  ]) {
    assert.throws(() => systemOneEndpoint(blocked), /private|link-local/i, `Expected SSRF block for ${blocked}`);
  }
});

test("Phase 2F CON-04: AssetScheduler prunes terminal promptOwners entries when capacity is exceeded", async () => {
  const scheduler = new AssetScheduler();
  const runs: Promise<unknown>[] = [];
  for (let i = 0; i < 270; i++) {
    runs.push(
      scheduler.schedule(
        {
          jobId: `job-${i}`,
          sceneId: "s1",
          sceneRevision: 1,
          promptFingerprint: `fp-000000-${i}`,
          queuedAt: new Date().toISOString(),
          paragraphIndex: 0,
          status: "queued",
          priority: "background",
          provider: "test",
          imageId: null,
          imageUrl: null,
          error: null,
          startedAt: null,
          generatedAt: null,
          readyAt: null,
          finishedAt: null,
          ownerTurnKey: { chatId: "c1", assistantMessageId: "m1", swipeId: 0, sourceFingerprint: "fp-123456", revision: 0 },
        },
        async () => {
          throw new Error("boom");
        },
      ).promise.catch(() => {}),
    );
  }
  await Promise.all(runs);
  await new Promise((r) => setTimeout(r, 10));
  const internals = scheduler as unknown as { scheduled: Map<string, unknown>; promptOwners: Map<string, string> };
  assert.ok(internals.scheduled.size <= 256);
  assert.ok(internals.promptOwners.size <= 256);
});

test("Phase 2F REL-04: cloneChatVisualStateOnFork copies non-ephemeral DNA and art files to forked chat", async () => {
  const store = new Map<string, unknown>([
    ["chats/src_1/character-dna.json", { version: 1, characters: { m1: { name: "Mira" } } }],
    ["chats/src_1/portraits.json", { mira: { imageId: "img-1" } }],
  ]);
  const api = {
    userStorage: {
      getJson: async (p: string, opts: { fallback: unknown }) => (store.has(p) ? store.get(p) : opts.fallback),
      setJson: async (p: string, v: unknown) => { store.set(p, v); },
    },
  } as unknown as SpindleAPI;

  const copied = await cloneChatVisualStateOnFork(api, "src_1", "dst_2", "u1");
  assert.equal(copied, 2);
  assert.deepEqual(store.get("chats/dst_2/character-dna.json"), { version: 1, characters: { m1: { name: "Mira" } } });
  assert.deepEqual(store.get("chats/dst_2/portraits.json"), { mira: { imageId: "img-1" } });
});

test("Phase 2F CON-02: concurrent migrateCharacterAppearanceStates calls serialize cleanly", async () => {
  let scans = 0;
  let marked = false;
  const api = {
    userStorage: {
      getJson: async (p: string, opts: { fallback: unknown }) => (p.includes("migrated") ? marked : opts.fallback),
      setJson: async (p: string, v: unknown) => { if (p.includes("migrated")) marked = Boolean(v); },
      list: async () => { scans += 1; await new Promise((r) => setTimeout(r, 15)); return []; },
    },
  } as unknown as SpindleAPI;

  await Promise.all([
    migrateCharacterAppearanceStates(api, {}, "u-race"),
    migrateCharacterAppearanceStates(api, {}, "u-race"),
  ]);
  assert.equal(scans, 1);
});

test('fork owns its selection and keeps registry and appearance files separate',async()=>{
 const path='turns/src/msg/0.json';
 const store=new Map<string,any>([
  ['chats/src/state.json',{schemaVersion:1,activeTurnPath:path}],
  ['chats/src/characters.json',{Mira:'silver hair'}],
  ['chats/src/character-registry.json',{Mira:{id:'m'}}],
  [path,{plan:{key:{chatId:'src',assistantMessageId:'msg',swipeId:0}},jobs:[]}]
 ]);
 const api={userStorage:{
  getJson:async(p:string,opts:any)=>store.get(p)??opts.fallback,
  setJson:async(p:string,v:any)=>{store.set(p,v);}
 }} as unknown as SpindleAPI;
 await cloneChatVisualStateOnFork(api,'src','dst','user');
 assert.equal(store.get('chats/dst/state.json').activeTurnPath,'turns/dst/msg/0.json');
 assert.equal(store.get('turns/dst/msg/0.json').plan.key.chatId,'dst');
 assert.equal(store.get(path).plan.key.chatId,'src');
 assert.deepEqual(store.get('chats/dst/characters.json'),store.get('chats/src/characters.json'));
 assert.deepEqual(store.get('chats/dst/character-registry.json'),store.get('chats/src/character-registry.json'));
});

test('legacy chat access needs trusted host evidence for the current user',async()=>{
 const {requireChatOwnership}=await import('./controller.js');
 const host=(chats:unknown)=>({chats} as unknown as SpindleAPI);
 assert.equal(await requireChatOwnership(host({}),'other','u'),false);
 const legacy=host({getActive:async(u:string)=>({id:u+'-active'})});
 assert.equal(await requireChatOwnership(legacy,'u-active','u'),true);
 assert.equal(await requireChatOwnership(legacy,'other-active','u'),false);
 assert.equal(await requireChatOwnership(host({get:async()=>null,getActive:async()=>({id:'chat'})}),'chat','u'),false);
 assert.equal(await requireChatOwnership(host({get:async()=>({id:'other'})}),'chat','u'),false);
 assert.equal(await requireChatOwnership(host({list:async()=>({data:[{id:'own'}]})}),'own','u'),true);
});
