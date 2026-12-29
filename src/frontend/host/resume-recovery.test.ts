import { describe, expect, it } from "bun:test";
import { ResumeRecoveryController } from "./resume-recovery.js";

function fakeTarget() {
  const listeners = new Map<string, Set<() => void>>();
  return {
    listeners,
    addEventListener(type: string, fn: () => void) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      listeners.get(type)?.delete(fn);
    },
    emit(type: string) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn();
    },
    count() {
      let total = 0;
      for (const set of listeners.values()) total += set.size;
      return total;
    },
  };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("ResumeRecoveryController", () => {
  it("reuses one requestId across backoff retries until acknowledged", async () => {
    const doc = { ...fakeTarget(), visibilityState: "visible" as DocumentVisibilityState };
    const win = fakeTarget();
    const sent: string[] = [];
    let seq = 0;
    const controller = new ResumeRecoveryController({
      shouldRecover: () => true,
      sendSync: (id) => sent.push(id),
      createRequestId: () => `req-${++seq}`,
      doc,
      win,
      debounceMs: 10,
      cooldownMs: 500,
      backoffMs: [20, 30, 40],
    });
    try {
      win.emit("focus");
      // Does not fire synchronously on construction or immediately on event.
      expect(sent).toEqual([]);
      await wait(45);
      expect(sent.length).toBeGreaterThanOrEqual(2);
      expect(new Set(sent).size).toBe(1);
      expect(sent[0]).toBe("req-1");
      const beforeAck = sent.length;
      controller.acknowledge("req-1");
      await wait(80);
      expect(sent.length).toBe(beforeAck);
    } finally {
      controller.destroy();
    }
  });

  it("handles synchronous acknowledge() inside sendSync cleanly", async () => {
    const doc = { ...fakeTarget(), visibilityState: "visible" as DocumentVisibilityState };
    const win = fakeTarget();
    const sent: string[] = [];
    let controller!: ResumeRecoveryController;
    controller = new ResumeRecoveryController({
      shouldRecover: () => true,
      sendSync: (id) => {
        sent.push(id);
        controller.acknowledge(id);
      },
      createRequestId: () => "sync-1",
      doc,
      win,
      debounceMs: 10,
      cooldownMs: 500,
      backoffMs: [20, 30],
    });
    try {
      win.emit("online");
      await wait(70);
      expect(sent).toEqual(["sync-1"]);
    } finally {
      controller.destroy();
    }
  });

  it("cancels retries on pagehide and resets cooldown when returning visible", async () => {
    const doc = { ...fakeTarget(), visibilityState: "visible" as DocumentVisibilityState };
    const win = fakeTarget();
    const sent: string[] = [];
    let seq = 0;
    const controller = new ResumeRecoveryController({
      shouldRecover: () => true,
      sendSync: (id) => {
        sent.push(id);
        controller.acknowledge(id);
      },
      createRequestId: () => `wake-${++seq}`,
      doc,
      win,
      debounceMs: 10,
      cooldownMs: 5000,
      backoffMs: [25, 25],
    });
    try {
      win.emit("focus");
      await wait(25);
      expect(sent).toEqual(["wake-1"]);
      // Within cooldown, another focus does not re-send.
      win.emit("focus");
      await wait(25);
      expect(sent).toEqual(["wake-1"]);
      // Background + foreground resets cooldown and sends a fresh requestId.
      doc.visibilityState = "hidden";
      doc.emit("visibilitychange");
      doc.visibilityState = "visible";
      doc.emit("visibilitychange");
      await wait(25);
      expect(sent).toEqual(["wake-1", "wake-2"]);
    } finally {
      controller.destroy();
    }
  });

  it("suppresses recovery when shouldRecover() is false", async () => {
    const doc = { ...fakeTarget(), visibilityState: "visible" as DocumentVisibilityState };
    const win = fakeTarget();
    const sent: string[] = [];
    const controller = new ResumeRecoveryController({
      shouldRecover: () => false,
      sendSync: (id) => sent.push(id),
      createRequestId: () => "unused",
      doc,
      win,
      debounceMs: 10,
      backoffMs: [20, 20],
    });
    try {
      win.emit("online");
      doc.emit("visibilitychange");
      await wait(50);
      expect(sent).toEqual([]);
    } finally {
      controller.destroy();
    }
  });

  it("removes all listeners and stops dispatching on destroy()", async () => {
    const doc = { ...fakeTarget(), visibilityState: "visible" as DocumentVisibilityState };
    const win = fakeTarget();
    const sent: string[] = [];
    const controller = new ResumeRecoveryController({
      shouldRecover: () => true,
      sendSync: (id) => sent.push(id),
      createRequestId: () => "dead",
      doc,
      win,
      debounceMs: 15,
      backoffMs: [20],
    });
    expect(doc.count() + win.count()).toBe(5);
    win.emit("focus");
    controller.destroy();
    expect(doc.count() + win.count()).toBe(0);
    await wait(50);
    expect(sent).toEqual([]);
  });
});
