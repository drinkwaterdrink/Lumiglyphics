import { afterEach, describe, expect, test } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { StorageMutex, safeStorageSegment } from "../core/storage-mutex.js";
import { registerVisualNovelBackend, sendState, type BackendSession } from "./controller.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function waitFor(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error("Timed out waiting for condition.");
    await new Promise((r) => setTimeout(r, 10));
  }
}

function makePlanJson(paragraphIndices: number[], tag = "Alpha") {
  return JSON.stringify({
    scenes: [{
      startParagraph: 0,
      boundary: {
        claimedNewScene: true,
        reason: "initial",
        location: `Observatory ${tag}`,
        timeOfDay: "night",
        majorTimeJump: false,
        environmentReplacement: false,
        forced: false,
      },
      environment: {
        location: `Observatory ${tag}`,
        timeOfDay: "night",
        weather: null,
        lighting: "starlight",
        description: `Observatory ${tag} overlooking a quiet bay.`,
        persistentElements: ["brass telescope"],
      },
      cast: ["Mira"],
      basePrompt: `old observatory ${tag}, brass telescope`,
      compositionLock: "Mira centered",
    }],
    cues: paragraphIndices.map((paragraphIndex) => ({ paragraphIndex })),
    choices: [],
    characters: [{ name: "Mira", description: "silver hair, green eyes" }],
  });
}

function createHostFixture() {
  const handlers = new Map<string, Set<(...args: unknown[]) => void>>();
  const frontendHandlers = new Set<(payload: unknown, userId: string) => void>();
  const data = new Map<string, unknown>();
  const sent: Array<{ message: unknown; userId?: string | undefined }> = [];
  const plannerGates = new Map<string, ReturnType<typeof deferred<{ content: string }>>>();
  const imageGates = new Map<string, { gate: ReturnType<typeof deferred<{ imageId: string; imageUrl?: string | null }>>; signal?: AbortSignal | undefined }>();
  let generateCalls = 0;

  data.set("config.json", {
    generateImages: true,
    reviewImages: false,
    maxImagesPerTurn: 1,
    imageConcurrency: 1,
    includeCharacterContext: false,
    includePersonaContext: false,
    includeLorebookContext: false,
    collectEntityReferences: false,
    tooltips: { enabled: false, rememberReferences: false },
  });

  const storageKey = (path: string, userId?: string) => `${userId ?? "owner"}::${path}`;

  const spindle = {
    on: (event: string, handler: (...args: unknown[]) => void) => {
      let set = handlers.get(event);
      if (!set) {
        set = new Set();
        handlers.set(event, set);
      }
      set.add(handler);
      return () => {
        set?.delete(handler);
      };
    },
    chats: {get:async(id:string)=>({id})}, onFrontendMessage: (handler: (payload: unknown, userId: string) => void) => {
      frontendHandlers.add(handler);
      return () => {
        frontendHandlers.delete(handler);
      };
    },
    userStorage: {
      getJson: async (path: string, options?: { fallback?: unknown; userId?: string }) =>
        data.get(storageKey(path, options?.userId)) ?? data.get(path) ?? options?.fallback ?? null,
      setJson: async (path: string, value: unknown, options?: { userId?: string }) => {
        data.set(storageKey(path, options?.userId), value);
      },
    },
    chat: {
      getMessages: async (chatId: string) => {
        const tag = chatId === "chat-a" ? "Alpha" : "Beta";
        const content = `Mira steps into Observatory ${tag} and peers through the brass lens.`;
        return [{
          id: `assistant-${chatId}`,
          content,
          is_user: false,
          name: "Mira",
          chat_id: chatId,
          index_in_chat: 1,
          send_date: 1,
          swipe_id: 0,
          swipes: [content],
          swipe_dates: [1],
          extra: {},
          parent_message_id: "user-1",
          branch_id: null,
          created_at: 1,
        }];
      },
    },
    generate: {
      raw: async (opts: { messages?: Array<{ content?: string }> }) => {
        generateCalls += 1;
        const body = opts?.messages?.map((m) => m.content ?? "").join("\n") ?? "";
        const owner = body.includes("Alpha") ? "userA" : "userB";
        const gate = deferred<{ content: string }>();
        plannerGates.set(owner, gate);
        return gate.promise;
      },
    },
    imageGen: {
      generate: async (opts: { prompt?: string; signal?: AbortSignal }) => {
        const owner = (opts?.prompt ?? "").includes("Alpha") ? "userA" : "userB";
        const gate = deferred<{ imageId: string; imageUrl?: string | null }>();
        imageGates.set(owner, { gate, signal: opts?.signal });
        return gate.promise;
      },
    },
    sendToFrontend: (message: unknown, userId?: string) => {
      sent.push({ message, userId });
    },
    log: { warn() {}, error() {}, info() {} },
  } as unknown as SpindleAPI;

  const fire = (event: string, ...args: unknown[]) => {
    for (const handler of [...(handlers.get(event) ?? [])]) {
      handler(...args);
    }
  };

  return {
    spindle,
    data,
    sent,
    handlers,
    frontendHandlers,
    plannerGates,
    imageGates,
    get generateCalls() {
      return generateCalls;
    },
    fire,
  };
}

let activeSession: BackendSession | null = null;
afterEach(() => {
  activeSession?.dispose();
  activeSession = null;
});

describe("Release 1C: StorageMutex and safeStorageSegment", () => {
  test("safeStorageSegment guards dot segments and path separators", () => {
    expect(safeStorageSegment(".")).toBe("_dot_1");
    expect(safeStorageSegment("..")).toBe("_dot_2");
    expect(safeStorageSegment("../secret")).toBe(".._2Fsecret");
    expect(safeStorageSegment("a/b")).toBe("a_2Fb");
    expect(safeStorageSegment("chat-123")).toBe("chat-123");
  });

  test("StorageMutex serializes same-key work even after rejections while keeping distinct keys concurrent", async () => {
    const mutex = new StorageMutex();
    const events: string[] = [];

    const first = mutex.run("same", async () => {
      events.push("first:start");
      await new Promise((r) => setTimeout(r, 15));
      events.push("first:fail");
      throw new Error("boom");
    });

    const second = mutex.run("same", async () => {
      events.push("second:start");
      events.push("second:end");
      return "ok";
    });

    const other = mutex.run("other", async () => {
      events.push("other:start");
      return "other-ok";
    });

    await expect(first).rejects.toThrow("boom");
    expect(await second).toBe("ok");
    expect(await other).toBe("other-ok");

    expect(events.indexOf("other:start")).toBeLessThan(events.indexOf("first:fail"));
    expect(events.indexOf("first:fail")).toBeLessThan(events.indexOf("second:start"));
  });
});

describe("Release 1C: PERMISSION_CHANGED and BackendSession", () => {
  test("revoking generation cancels queued/in-flight planning for target user only", async () => {
    const f = createHostFixture();
    activeSession = registerVisualNovelBackend(f.spindle);

    void sendState(f.spindle, "chat-a", "userA", { viewOpen: true, requestId: "req-a" });
    void sendState(f.spindle, "chat-b", "userB", { viewOpen: true, requestId: "req-b" });

    await waitFor(() => f.plannerGates.has("userA") && f.plannerGates.has("userB"));

    // Revoke generation for userA while planning is still in flight (before activeTurnKeys is set)
    f.fire("PERMISSION_CHANGED", { permission: "generation", granted: false }, "userA");

    // Resolve both deferred planner calls afterwards
    f.plannerGates.get("userA")!.resolve({ content: makePlanJson([0], "Alpha") });
    f.plannerGates.get("userB")!.resolve({ content: makePlanJson([0], "Beta") });

    await waitFor(() =>
      f.sent.some((entry) => entry.userId === "userB" && (entry.message as Record<string, unknown>).type === "vn_turn")
    );
    await new Promise((r) => setTimeout(r, 30));

    const userATurns = f.sent.filter(
      (entry) => entry.userId === "userA" && (entry.message as Record<string, unknown>).type === "vn_turn"
    );
    const userBTurns = f.sent.filter(
      (entry) => entry.userId === "userB" && (entry.message as Record<string, unknown>).type === "vn_turn"
    );
    expect(userATurns).toHaveLength(0);
    expect(userBTurns).toHaveLength(1);
  });

  test("revoking image_gen aborts active image batch for target user without affecting other users", async () => {
    const f = createHostFixture();
    activeSession = registerVisualNovelBackend(f.spindle);

    void sendState(f.spindle, "chat-a", "userA", { viewOpen: true, requestId: "req-a" });
    void sendState(f.spindle, "chat-b", "userB", { viewOpen: true, requestId: "req-b" });

    await waitFor(() => f.plannerGates.has("userA") && f.plannerGates.has("userB"));
    f.plannerGates.get("userA")!.resolve({ content: makePlanJson([0], "Alpha") });
    f.plannerGates.get("userB")!.resolve({ content: makePlanJson([0], "Beta") });

    await waitFor(() => f.imageGates.has("userA") && f.imageGates.has("userB"));

    f.fire("PERMISSION_CHANGED", { permission: "image_gen", granted: false }, "userA");

    // Late resolution for userA must not emit a generated asset; userB should finish normally
    f.imageGates.get("userA")!.gate.resolve({ imageId: "img-a", imageUrl: "https://example.com/a.png" });
    f.imageGates.get("userB")!.gate.resolve({ imageId: "img-b", imageUrl: "https://example.com/b.png" });

    await waitFor(() =>
      f.sent.some(
        (entry) =>
          entry.userId === "userB" &&
          (entry.message as Record<string, unknown>).type === "vn_asset" &&
          ((entry.message as Record<string, unknown>).asset as Record<string, unknown>).status === "generated"
      )
    );
    await new Promise((r) => setTimeout(r, 30));

    const userAGenerated = f.sent.filter(
      (entry) =>
        entry.userId === "userA" &&
        (entry.message as Record<string, unknown>).type === "vn_asset" &&
        ((entry.message as Record<string, unknown>).asset as Record<string, unknown>).status === "generated"
    );
    expect(userAGenerated).toHaveLength(0);
  });

  test("BackendSession.dispose unsubscribes listeners, aborts batches, and allows clean re-registration", async () => {
    const f = createHostFixture();
    const session = registerVisualNovelBackend(f.spindle);
    activeSession = session;

    expect(f.frontendHandlers.size).toBe(1);
    expect((f.handlers.get("GENERATION_STARTED")?.size ?? 0)).toBe(1);

    void sendState(f.spindle, "chat-a", "userA", { viewOpen: true, requestId: "req-a" });
    await waitFor(() => f.plannerGates.has("userA"));
    f.plannerGates.get("userA")!.resolve({ content: makePlanJson([0], "Alpha") });
    await waitFor(() => f.imageGates.has("userA"));

    session.dispose();
    // Idempotent second call
    session.dispose();

    expect(f.frontendHandlers.size).toBe(0);
    expect((f.handlers.get("GENERATION_STARTED")?.size ?? 0)).toBe(0);

    // Late resolution after dispose must not emit generated assets
    f.imageGates.get("userA")!.gate.resolve({ imageId: "img-a", imageUrl: "https://example.com/a.png" });
    await new Promise((r) => setTimeout(r, 30));
    const generatedAfterDispose = f.sent.filter(
      (entry) =>
        (entry.message as Record<string, unknown>).type === "vn_asset" &&
        ((entry.message as Record<string, unknown>).asset as Record<string, unknown>).status === "generated"
    );
    expect(generatedAfterDispose).toHaveLength(0);

    // Re-registering binds exactly one set of listeners cleanly
    activeSession = registerVisualNovelBackend(f.spindle);
    expect(f.frontendHandlers.size).toBe(1);
    expect((f.handlers.get("GENERATION_STARTED")?.size ?? 0)).toBe(1);
  });
});
