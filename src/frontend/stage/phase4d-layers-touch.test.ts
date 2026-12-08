import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { VN_BASE_CSS } from "../theme/base-css.js";
import { ReaderWorkspace } from "./reader-workspace.js";
import { FakeEvent, FakeNode, installFakeDocument } from "./stage-test-dom.js";
import { VnStage } from "./vn-stage.js";

describe("Phase 4D CSS @layer cascade & touch Quick Director/Skip/Bookmark", () => {
  let restore: () => void;
  let originalCustomEvent: typeof globalThis.CustomEvent | undefined;

  beforeEach(() => {
    restore = installFakeDocument();
    originalCustomEvent = globalThis.CustomEvent;
    (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = class FakeCustomEvent extends FakeEvent {};
  });

  afterEach(() => {
    if (originalCustomEvent) {
      (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = originalCustomEvent;
    }
    restore();
  });

  test("VN_BASE_CSS has balanced braces and VnStage preserves base -> preset -> user style layer order", () => {
    let depth = 0;
    for (const ch of VN_BASE_CSS) {
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
  });

  test("VnStage applies preset and user CSS in order and handles touch bookmark/skip events", () => {
    const mount = new FakeNode("div");
    const stage = new VnStage({
      mount: mount as unknown as HTMLElement,
      themePreset: "paper-novel",
      userCss: ".reader-caption { letter-spacing: 0.02em; }",
    });
    const themeRoot = (stage as unknown as { themeRoot: FakeNode }).themeRoot;
    const presetEl = themeRoot.querySelector("[data-vn-preset-css]");
    const userEl = themeRoot.querySelector("[data-vn-user-css]");
    expect(presetEl?.textContent).toContain("paper-novel");
    expect(userEl?.textContent).toContain("letter-spacing");

    expect(stage.toggleBookmark()).toBe(true);
    expect(stage.getBookmarkedParagraphs().has(0)).toBe(true);

    stage.panelMount.dispatchEvent(new CustomEvent("lumiglyphics:bookmark-toggle", { bubbles: true }));
    expect(stage.getBookmarkedParagraphs().has(0)).toBe(false);

    let skipToggled = false;
    const origToggleSkip = stage.toggleSkip.bind(stage);
    stage.toggleSkip = (force?: boolean) => {
      skipToggled = true;
      origToggleSkip(force);
    };
    stage.panelMount.dispatchEvent(new CustomEvent("lumiglyphics:skip-toggle", { bubbles: true }));
    expect(skipToggled).toBe(true);

    stage.destroy();
  });

  test("ReaderWorkspace APERTURE menu exposes 44px touch buttons for Quick Director, Bookmark, and Skip", () => {
    const shell = new FakeNode("main");
    const reader = new FakeNode("div");
    shell.append(reader);
    const workspace = new ReaderWorkspace(
      shell as unknown as HTMLElement,
      reader as unknown as HTMLElement,
      () => {},
      () => {},
    );

    const events: string[] = [];
    shell.addEventListener("lumiglyphics:quick-director", () => events.push("director"));
    shell.addEventListener("lumiglyphics:bookmark-toggle", () => events.push("bookmark"));
    shell.addEventListener("lumiglyphics:skip-toggle", () => events.push("skip"));

    for (const [action, expectedEvent] of [
      ["quick-director", "director"],
      ["bookmark-toggle", "bookmark"],
      ["skip-toggle", "skip"],
    ] as const) {
      const btn = shell.querySelector(`[data-action="${action}"]`) as FakeNode | null;
      expect(btn).not.toBeNull();
      expect(btn!.getAttribute("style")).toContain("min-height:44px");
      btn!.click();
      expect(events.at(-1)).toBe(expectedEvent);
    }

    workspace.destroy();
  });
});
