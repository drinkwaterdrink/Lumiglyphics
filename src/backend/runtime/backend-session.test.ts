import { expect, test } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { registerVisualNovelBackend } from "./controller.js";

test("registers one backend session, detaches its handlers, and can register again", () => {
  const handlers = new Map<string, (...args: unknown[]) => void>();
  const sent: unknown[] = [];
  let detached = 0;
  function add(event: string, handler: (...args: unknown[]) => void) {
    handlers.set(event, handler);
    return () => {
      detached++;
      handlers.delete(event);
    };
  }
  const spindle = {
    on: add,
    onFrontendMessage: (handler: (...args: unknown[]) => void) => add("frontend", handler),
    log: { info() {}, warn() {} },
    sendToFrontend: (message: unknown) => sent.push(message),
  } as unknown as SpindleAPI;

  const session = registerVisualNovelBackend(spindle);
  expect(registerVisualNovelBackend(spindle)).toBe(session);
  const handlerCount = handlers.size;
  const latePermissionEvent = handlers.get("PERMISSION_CHANGED")!;
  latePermissionEvent({ permission: "generation", granted: true });
  expect(sent).toHaveLength(1);

  session.dispose();
  session.dispose();
  expect(session.signal.aborted).toBe(true);
  expect(detached).toBe(handlerCount);
  expect(handlers.size).toBe(0);
  latePermissionEvent({ permission: "generation", granted: true });
  expect(sent).toHaveLength(1);

  const replacement = registerVisualNovelBackend(spindle);
  expect(replacement).not.toBe(session);
  expect(handlers.size).toBe(handlerCount);
  replacement.dispose();
});
