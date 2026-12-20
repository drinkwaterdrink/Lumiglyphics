import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { normalizeConfig } from "../../config.js";
import { FullscreenLightbox } from "../stage/fullscreen-lightbox.js";
import { FakeNode, installFakeDocument } from "../stage/stage-test-dom.js";
import { ImageStudio, prioritizeUnfinishedRetryJobs } from "./studio.js";

describe("Release 6: Artwork Studio & Fullscreen Lightbox Redesign", () => {
  let restoreDom: (() => void) | null = null;
  let hadOptionsDesc = false;

  beforeEach(() => {
    restoreDom = installFakeDocument();
    const doc = globalThis.document as unknown as { body?: HTMLElement };
    if (!doc.body) doc.body = document.createElement("body");
    if (!Object.getOwnPropertyDescriptor(FakeNode.prototype, "options")) {
      hadOptionsDesc = true;
      Object.defineProperty(FakeNode.prototype, "options", {
        configurable: true,
        get(this: FakeNode) {
          return this.children.filter((c) => c.tagName === "OPTION");
        },
      });
    }
  });

  afterEach(() => {
    if (hadOptionsDesc) {
      delete (FakeNode.prototype as unknown as Record<string, unknown>).options;
      hadOptionsDesc = false;
    }
    restoreDom?.();
    restoreDom = null;
  });

  test("ImageStudio propagates themePreset, renders 3 clean tabs, header replan, and Live Prompt strip", () => {
    const mount = document.createElement("div");
    const sent: unknown[] = [];
    const studio = new ImageStudio(mount, (req) => sent.push(req), () => {});

    const cfg = normalizeConfig({ themePreset: "vaporwave-plaza" });
    studio.setConfig(cfg);
    expect(studio.getElement().dataset.vnPreset).toBe("vaporwave-plaza");

    const root = (studio as unknown as { root: ShadowRoot }).root;
    const tabIds = Array.from(root.querySelectorAll<HTMLElement>(".studio-tab-btn")).map((el) => el.dataset.tab);
    expect(tabIds).toEqual(["picture", "scene", "advanced"]);

    expect(root.querySelector("[data-header-replan]")).toBeTruthy();
    expect(root.querySelector("[data-header-pager-label]")).toBeTruthy();
    expect(root.querySelector("[data-visible-cast-section]")).toBeTruthy();
    expect(root.querySelector("[data-template]")).toBeTruthy();
    expect(root.querySelector("[data-artwork-connection]")).toBeTruthy();
    expect(root.querySelector("[data-quick-shape]")).toBeTruthy();
    expect(root.querySelector("[data-quick-ai-rewrite]")).toBeTruthy();
    expect(root.querySelector("[data-live-prompt-strip]")).toBeTruthy();
    expect(root.querySelector("[data-scene-model-select]")).toBeTruthy();
    expect(root.querySelector("[data-studio-scene-grid]")).toBeTruthy();
    const styleText = root.querySelector("style")?.textContent ?? "";
    expect(styleText).not.toContain(":host([data-vn-workspace-tool]) [data-studio-header]{display:none}");
  });

  test("FullscreenLightbox keeps Close in header, actions in bottom dock, and forwards theme preset", () => {
    const themeSource = document.createElement("div");
    themeSource.dataset.vnPreset = "golden-paper";

    const lb = FullscreenLightbox.open({
      src: "data:image/png;base64,iVBORw0KGgo=",
      previousSrc: "data:image/png;base64,iVBORw0KGgo=",
      title: "Observatory",
      themeSource,
      onSetFaceRef: () => {},
      onDelete: () => {},
    });

    const backdrop = document.body.querySelector<HTMLElement>(".vn-lightbox-backdrop")!;
    expect(backdrop).toBeTruthy();
    expect(backdrop.dataset.vnPreset).toBe("golden-paper");

    const header = backdrop.querySelector(".vn-lightbox-header")!;
    const dock = backdrop.querySelector(".vn-lightbox-dock")!;
    expect(header.querySelector('[data-action="close"]')).toBeTruthy();
    expect(header.querySelector<HTMLElement>('[data-action="compare"]')?.hidden).toBe(false);
    expect(header.querySelector('[data-action="face-ref"]')).toBeNull();

    expect(dock.querySelector('[data-action="face-ref"]')).toBeTruthy();
    expect(dock.querySelector('[data-action="keepsake"]')).toBeTruthy();
    expect(dock.querySelector('[data-action="delete"]')).toBeTruthy();

    lb.close();
  });

  test("prioritizeUnfinishedRetryJobs puts selectedJob first, then >= cursor ascending, then < cursor descending", () => {
    const assets = [
      { jobId: "j0", paragraphIndex: 0, status: "failed" },
      { jobId: "j2", paragraphIndex: 2, status: "failed" },
      { jobId: "j4", paragraphIndex: 4, status: "cancelled" },
      { jobId: "j5", paragraphIndex: 5, status: "failed" },
      { jobId: "j6-done", paragraphIndex: 6, status: "generated" },
      { jobId: "j7-cache", paragraphIndex: 7, source: "cache", status: "failed" },
    ];
    const order = prioritizeUnfinishedRetryJobs(assets, "j5", 3, null, new Set());
    expect(order).toEqual(["j5", "j4", "j2", "j0"]);
  });
});
