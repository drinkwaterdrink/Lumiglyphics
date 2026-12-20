import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const rootDir = resolve(import.meta.dir, "..");
const read = (relPath: string): string => readFileSync(resolve(rootDir, relPath), "utf8");

describe("documentation authority & version sync (DOC-01)", () => {
  test("docs/README.md marks STATUS.md and ARCHITECTURE.md historical and points to live sources", () => {
    const docsIndex = read("docs/README.md");
    const historicalHeading = "## Historical (kept for context; do not treat as current status)";
    const historicalIdx = docsIndex.indexOf(historicalHeading);
    expect(historicalIdx).toBeGreaterThan(-1);

    const currentSection = docsIndex.slice(0, historicalIdx);
    const historicalSection = docsIndex.slice(historicalIdx);

    expect(currentSection).toContain("[../README.md](../README.md)");
    expect(currentSection).toContain("[STATUS-TABLE.md](STATUS-TABLE.md)");
    expect(currentSection).toContain("[../spindle.json](../spindle.json)");
    expect(currentSection).toContain("[review-evidence/build-verification.json](review-evidence/build-verification.json)");
    expect(currentSection).not.toContain("[../STATUS.md]");

    expect(historicalSection).toContain("[../STATUS.md](../STATUS.md)");
    expect(historicalSection).toContain("[../ARCHITECTURE.md](../ARCHITECTURE.md)");
  });

  test("STATUS.md and ARCHITECTURE.md carry historical banners", () => {
    const status = read("STATUS.md");
    const arch = read("ARCHITECTURE.md");
    expect(status.startsWith("> **Historical snapshot:**")).toBe(true);
    expect(arch.startsWith("> **Historical note:**")).toBe(true);
  });

  test("package.json, spindle.json, build-info.ts, and docs/STATUS-TABLE.md share the exact version", () => {
    const pkg = JSON.parse(read("package.json")) as { version: string };
    const spindle = JSON.parse(read("spindle.json")) as { version: string };
    const buildInfo = read("src/shared/build-info.ts");
    const statusTable = read("docs/STATUS-TABLE.md");

    expect(spindle.version).toBe(pkg.version);
    expect(buildInfo).toContain(`'${pkg.version}'`);
    expect(statusTable).toContain(`| Extension version | ${pkg.version} |`);
  });
});
