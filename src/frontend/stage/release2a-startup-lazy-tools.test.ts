import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { compactThemeCssSource } from "../theme/css-minify.js";
import { ReaderWorkspace } from "./reader-workspace.js";
import { FakeNode, installFakeDocument } from "./stage-test-dom.js";

describe("Release 2A: compactThemeCssSource", () => {
  test("minifies static CSS template literals while preserving calc spacing, quoted strings, and interpolated templates", () => {
    const input = [
      "export const STATIC_CSS = `",
      "  /* Block comment to strip */",
      "  :host {",
      "    height: calc(100dvh - 3rem);",
      '    background-image: url("data:image/svg+xml,foo  bar");',
      '    content: "keep  spaces";',
      "  }",
      "`;",
      "export const DYNAMIC_CSS = (accent: string) => `",
      "  /* Interpolated template stays untouched */",
      "  :host { color: ${accent}; padding: 12px; }",
      "`;",
    ].join("\n");

    const output = compactThemeCssSource(input);

    expect(output).not.toContain("Block comment to strip");
    expect(output).toContain("height: calc(100dvh - 3rem);");
    expect(output).toContain('url("data:image/svg+xml,foo  bar")');
    expect(output).toContain('content: "keep  spaces"');
    expect(output).toContain("Interpolated template stays untouched");
    expect(output).toContain("${accent}");
  });
});

describe("Release 2A: ReaderWorkspace.registerLazy", () => {
  let restore: () => void;

  beforeEach(() => {
    restore = installFakeDocument();
  });

  afterEach(() => {
    restore();
  });

  test("defers factory construction until first open, reuses instance, and clears pending factories on destroy", () => {
    const shell = new FakeNode("main");
    const reader = new FakeNode("div");
    shell.append(reader);
    const workspace = new ReaderWorkspace(
      shell as unknown as HTMLElement,
      reader as unknown as HTMLElement,
      () => {},
      () => {},
    );

    let storyCalls = 0;
    let enterCalls = 0;
    let leaveCalls = 0;
    let artworkCalls = 0;

    workspace.registerLazy("story", () => {
      storyCalls += 1;
      const el = new FakeNode("section");
      el.textContent = "Lazy World Lens";
      return {
        element: el as unknown as HTMLElement,
        hideAtHome: true,
        enter: () => { enterCalls += 1; },
        leave: () => { leaveCalls += 1; },
      };
    });

    workspace.registerLazy("artwork", () => {
      artworkCalls += 1;
      return {
        element: new FakeNode("section") as unknown as HTMLElement,
        hideAtHome: true,
        enter: () => {},
        leave: () => {},
      };
    });

    // Neither factory runs before the user opens the tool
    expect(storyCalls).toBe(0);
    expect(artworkCalls).toBe(0);

    // First open constructs and enters the surface once
    workspace.open("story");
    expect(storyCalls).toBe(1);
    expect(enterCalls).toBe(1);
    expect(shell.querySelector("[data-workspace-content]")?.textContent).toContain("Lazy World Lens");

    // Closing leaves it; reopening reuses the same surface without calling factory again
    workspace.close(false);
    expect(leaveCalls).toBe(1);
    workspace.open("story");
    expect(storyCalls).toBe(1);
    expect(enterCalls).toBe(2);

    // Destroying clears never-opened lazy factories without instantiating them
    workspace.destroy();
    expect(artworkCalls).toBe(0);
  });
});
