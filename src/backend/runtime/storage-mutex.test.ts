import { expect, test } from "bun:test";
import { safeStorageSegment, StorageMutex } from "./storage-mutex.js";

test("serializes conflicting writes, lets other scopes proceed, and recovers after failure", async () => {
  const mutex = new StorageMutex();
  const spindle = {};
  const { promise, resolve } = Promise.withResolvers<void>();
  const writes: string[] = [];

  const failed = mutex.runFor(spindle, "a", "chat", async () => {
    writes.push("first");
    await promise;
    throw new Error("write failed");
  });
  const failure = failed.catch((error: unknown) => error);
  const second = mutex.runFor(spindle, "a", "chat", async () => { writes.push("second"); });
  await mutex.runFor(spindle, "b", "chat", async () => { writes.push("other user"); });
  expect(writes).toEqual(["first", "other user"]);

  resolve();
  expect(await failure).toEqual(new Error("write failed"));
  await second;
  expect(writes).toEqual(["first", "other user", "second"]);
});

test("keeps existing storage filenames and neutralizes dot path segments", () => {
  expect(safeStorageSegment("a/b%")).toBe("a_2Fb_25");
  expect(safeStorageSegment(".")).toBe("_dot_1");
  expect(safeStorageSegment("..")).toBe("_dot_2");
});
