import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { registerVisualNovelBackend } from "../../backend/runtime/controller.js";
import { ImageStudio } from "../image-review/studio.js";
import { FullscreenLightbox } from "./fullscreen-lightbox.js";
import { QuickDirectorPopover } from "./quick-director.js";
import { ReaderWorkspace } from "./reader-workspace.js";
import { FakeNode, installFakeDocument } from "./stage-test-dom.js";

describe("Release 7: Frontend 30-cycle & Backend 25-cycle lifecycle soak", () => {
  let restoreDom: () => void;
  let activeWindowKeydownListeners: Set<unknown>;
  let restoreGlobals: () => void;

  beforeEach(() => {
    restoreDom = installFakeDocument();
    activeWindowKeydownListeners = new Set();

    const doc = globalThis.document as unknown as Record<string, unknown>;
    const prevBody = doc.body;
    const prevQuerySelector = doc.querySelector;
    const body = new FakeNode("body");
    doc.body = body;
    if (typeof prevQuerySelector !== "function") {
      doc.querySelector = (selector: string) => body.querySelector(selector);
    }

    const win = (globalThis.window ?? globalThis) as unknown as Record<string, unknown>;
    const hadWindow = "window" in globalThis;
    if (!hadWindow) {
      (globalThis as unknown as Record<string, unknown>).window = win;
    }
    const prevWinAdd = win.addEventListener;
    const prevWinRemove = win.removeEventListener;
    win.addEventListener = (type: string, listener: unknown) => {
      if (type === "keydown") activeWindowKeydownListeners.add(listener);
    };
    win.removeEventListener = (type: string, listener: unknown) => {
      if (type === "keydown") activeWindowKeydownListeners.delete(listener);
    };

    restoreGlobals = () => {
      if (prevBody === undefined) delete doc.body;
      else doc.body = prevBody;
      if (prevQuerySelector === undefined) delete doc.querySelector;
      else doc.querySelector = prevQuerySelector;
      if (prevWinAdd === undefined) delete win.addEventListener;
      else win.addEventListener = prevWinAdd;
      if (prevWinRemove === undefined) delete win.removeEventListener;
      else win.removeEventListener = prevWinRemove;
      if (!hadWindow) delete (globalThis as unknown as Record<string, unknown>).window;
    };
  });

  afterEach(() => {
    restoreGlobals();
    restoreDom();
  });

  test("30 cycles of workspace, ImageStudio, QuickDirectorPopover, and FullscreenLightbox open/close/destroy leave zero leaked nodes or window listeners", () => {
    let openedSurfaceConstructs = 0;
    let unopenedSurfaceConstructs = 0;
    const lightbox = new FullscreenLightbox();

    for (let cycle = 0; cycle < 30; cycle++) {
      const shell = new FakeNode("main");
      const reader = new FakeNode("div");
      const studioMount = new FakeNode("div");
      const directorMount = new FakeNode("div");
      shell.append(reader);

      const workspace = new ReaderWorkspace(
        shell as unknown as HTMLElement,
        reader as unknown as HTMLElement,
        () => {},
        () => {},
      );
      workspace.registerLazy("story", () => {
        openedSurfaceConstructs += 1;
        return {
          element: new FakeNode("section") as unknown as HTMLElement,
          hideAtHome: true,
          enter: () => {},
          leave: () => {},
        };
      });
      workspace.registerLazy("artwork", () => {
        unopenedSurfaceConstructs += 1;
        return {
          element: new FakeNode("section") as unknown as HTMLElement,
          hideAtHome: true,
          enter: () => {},
          leave: () => {},
        };
      });

      const studio = new ImageStudio(
        studioMount as unknown as HTMLElement,
        () => {},
        () => {},
      );
      const director = new QuickDirectorPopover({
        mount: directorMount as unknown as HTMLElement,
        onDirect: () => {},
        onOpenArtwork: () => {},
      });

      workspace.open("story");
      studio.open();
      director.open();
      lightbox.show({
        title: `Scene ${cycle}`,
        src: "data:image/png;base64,iVBORw0KGgo=",
      });

      lightbox.close();
      director.close();
      studio.close();
      workspace.close(false);

      director.destroy();
      studio.destroy();
      workspace.destroy();

      expect(studioMount.children.length).toBe(0);
      expect(directorMount.children.length).toBe(0);
      const bodyNode = (globalThis.document as unknown as { body: FakeNode }).body;
      expect(bodyNode.children.length).toBe(0);
      expect(activeWindowKeydownListeners.size).toBe(0);
    }

    expect(openedSurfaceConstructs).toBe(30);
    expect(unopenedSurfaceConstructs).toBe(0);
  // All 30 cycles share one DOM and listener ledger. A loaded Windows runner can take 41s.
  }, { timeout: 75000 });

  test("25 cycles of registerVisualNovelBackend + session.dispose() leave zero leaked host listeners", () => {
    const handlers = new Map<string, Set<(...args: unknown[]) => void>>();
    const frontendHandlers = new Set<(payload: unknown, userId: string) => void>();
    const interceptors = new Set<unknown>();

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
      onFrontendMessage: (handler: (payload: unknown, userId: string) => void) => {
        frontendHandlers.add(handler);
        return () => {
          frontendHandlers.delete(handler);
        };
      },
      registerInterceptor: (interceptor: unknown) => {
        interceptors.add(interceptor);
        return () => {
          interceptors.delete(interceptor);
        };
      },
      log: {
        info: () => {},
        warn: () => {},
        error: () => {},
        debug: () => {},
      },
      userStorage: {
        getJson: async (_path: string, options?: { fallback?: unknown }) => options?.fallback ?? null,
        setJson: async () => {},
      },
      chat: {
        getMessages: async () => [],
      },
      sendFrontendMessage: () => {},
      uuid: () => "00000000-0000-4000-8000-000000000000",
    } as unknown as SpindleAPI;

    for (let cycle = 0; cycle < 25; cycle++) {
      const session = registerVisualNovelBackend(spindle);
      expect(frontendHandlers.size).toBeGreaterThan(0);
      session.dispose();
      expect(frontendHandlers.size).toBe(0);
      expect(interceptors.size).toBe(0);
      for (const set of handlers.values()) {
        expect(set.size).toBe(0);
      }
    }
  });
});
