import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { installFakeDocument } from "./stage-test-dom.js";
import { DEFAULT_CONFIG } from "../../config.js";
import { QuickTunerDrawer } from "./quick-tuner.js";
import { DialogueSheet } from "./dialogue-sheet.js";
import { APERTURE_CSS_ROUTE_BAR_READER } from "../theme/aperture/route-bar-reader.js";
import { APERTURE_CSS_LENS_FOLIO } from "../theme/aperture/lens-folio.js";
import { APERTURE_STAGE_PRESET_PALETTES } from "../theme/aperture/sheets-stage-palettes.js";
import { THEME_PALETTE_SPECS } from "../theme/palette-tokens.js";

describe("Phase 4A Mobile, Opacity Halo & WCAG 2.2 AA Regressions", () => {
  let restoreDom: (() => void) | null = null;

  beforeEach(() => {
    restoreDom = installFakeDocument();
    if (!(document as any).body) {
      (document as any).body = document.createElement("body");
    }
  });

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
  });

  test("QuickTunerDrawer unifies Glass Opacity and Toolbar Opacity bounds to [0, 1]", () => {
    const mount = document.createElement("div");
    const drawer = new QuickTunerDrawer({ mount, onPatch: () => {} });
    drawer.setConfig(DEFAULT_CONFIG);
    const shadow = (drawer as any).shadow as ShadowRoot;
    const opacityInput = shadow.querySelector('[data-tuner-range="opacity"]') as HTMLInputElement;
    const toolbarInput = shadow.querySelector('[data-tuner-range="toolbarOpacity"]') as HTMLInputElement;
    expect(opacityInput.min).toBe("0");
    expect(opacityInput.max).toBe("1");
    expect(toolbarInput.min).toBe("0");
    expect(toolbarInput.max).toBe("1");
    drawer.destroy();
  });

  test("APERTURE_CSS_ROUTE_BAR_READER includes landscape compaction, low-opacity contrast halos, and 44px inline send hit box", () => {
    expect(APERTURE_CSS_ROUTE_BAR_READER).toContain("width: 44px !important;");
    expect(APERTURE_CSS_ROUTE_BAR_READER).toContain("height: 44px !important;");
    expect(APERTURE_CSS_ROUTE_BAR_READER).toContain('[data-vn-root][data-vn-low-opacity-sheet="true"] [data-vn-dialogue-text]');
    expect(APERTURE_CSS_ROUTE_BAR_READER).toContain('[data-vn-root][data-vn-low-opacity-toolbar="true"] [data-vn-reader-header]');
    expect(APERTURE_CSS_ROUTE_BAR_READER).toContain("@media (max-height: 460px) and (orientation: landscape)");
    expect(APERTURE_CSS_ROUTE_BAR_READER).toContain("max-height: 38dvh !important;");
  });

  test("DialogueSheet exposes 0-100 percentage ARIA attributes and clears active touch drag on touchcancel", () => {
    const root = document.createElement("div");
    const dialogue = document.createElement("div");
    root.append(dialogue);
    const origResizeObserver = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
    const origAdd = window.addEventListener;
    const origRemove = window.removeEventListener;
    const winListeners = new Map<string, Set<EventListener>>();
    window.addEventListener = ((type: string, fn: EventListener) => {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type)!.add(fn);
    }) as typeof window.addEventListener;
    window.removeEventListener = ((type: string, fn: EventListener) => {
      winListeners.get(type)?.delete(fn);
    }) as typeof window.removeEventListener;
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    try {
      const sheet = new DialogueSheet(root, dialogue, () => {}, () => {});
      const handle = dialogue.querySelector("[data-vn-sheet-handle]") as HTMLElement;
      expect(handle.getAttribute("aria-valuemin")).toBe("0");
      expect(handle.getAttribute("aria-valuemax")).toBe("100");
      expect(handle.getAttribute("aria-valuetext")).toMatch(/^\d+% height$/);

      const touchStartEvent = {
        type: "touchstart",
        touches: [{ identifier: 1, clientY: 400 }],
        preventDefault() {},
        stopPropagation() {},
      } as unknown as TouchEvent;
      handle.dispatchEvent(touchStartEvent);
      expect((sheet as any).drag).not.toBeNull();

      for (const fn of [...(winListeners.get("touchcancel") ?? [])]) {
        fn({ type: "touchcancel", preventDefault() {}, stopPropagation() {} } as unknown as Event);
      }
      expect((sheet as any).drag).toBeNull();
      sheet.destroy();
    } finally {
      (globalThis as { ResizeObserver?: unknown }).ResizeObserver = origResizeObserver;
      window.addEventListener = origAdd;
      window.removeEventListener = origRemove;
    }
  });

  test("lumiverse adapts to light hosts and all 4 light presets use light contrast halos at low opacity", () => {
    expect(THEME_PALETTE_SPECS.lumiverse.ghostBg).toContain("--lumiverse-bg-elevated");
    expect(APERTURE_STAGE_PRESET_PALETTES).toContain("color-mix(in srgb, var(--lumiverse-card-bg");
    for (const preset of ["paper-novel", "literature-club", "sumi-scroll", "botanical-herbarium"]) {
      expect(APERTURE_CSS_ROUTE_BAR_READER).toContain(`[data-vn-preset="${preset}"]`);
    }
    expect(APERTURE_CSS_ROUTE_BAR_READER).toContain("rgba(255, 255, 255, 0.92)");
    expect(APERTURE_CSS_LENS_FOLIO).toContain("grid-template-columns: repeat(2, minmax(0, 1fr));");
  });
});
