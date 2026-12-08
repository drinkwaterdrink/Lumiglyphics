import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { installFakeDocument } from "./stage-test-dom.js";
import { CastStage } from "./cast-stage.js";
import type { TurnView } from "../../protocol.js";

describe("Phase 6A: CastStage Tap-to-Open Folio & rAF Parallax", () => {
  let restoreDom: (() => void) | null = null;

  beforeEach(() => {
    restoreDom = installFakeDocument();
    const origCreate = document.createElement.bind(document);
    (document as any).createElement = (tag: string) => {
      const el = origCreate(tag) as any;
      if (el.style && typeof el.style.removeProperty !== "function") {
        el.style.removeProperty = (prop: string) => {
          delete el.style[prop];
          return "";
        };
      }
      if (typeof el.getClientRects !== "function") {
        el.getClientRects = () => [];
      }
      return el;
    };
  });

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
  });

  test("clicking or pressing Enter on CastStage nameplate opens Folio for that character without bubbling", () => {
    const root = document.createElement("div");
    let rootClicked = false;
    root.addEventListener("click", () => {
      rootClicked = true;
    });
    const opened: string[] = [];
    const cast = new CastStage(root);
    cast.setOpenCharacterHandler((name) => opened.push(name));
    cast.setEnabled(true);

    const turn: TurnView = {
      chatId: "c1",
      messageId: "m1",
      swipeId: 0,
      sourceFingerprint: "fp1",
      revision: 0,
      status: "ready",
      speaker: "Mira",
      paragraphs: ["Hello."],
      paragraphSpeakers: ["Mira"],
      assets: [
        {
          jobId: "j-bg",
          paragraphIndex: 0,
          status: "browser_ready",
          imageUrl: "/api/v1/images/bg-1",
          stageAsset: {
            role: "background",
            sceneId: "scene-1",
            sceneRevision: 0,
          },
        } as any,
        {
          jobId: "j1",
          paragraphIndex: 0,
          status: "browser_ready",
          imageUrl: "/api/v1/images/img-1",
          stageAsset: {
            role: "portrait",
            sceneId: "scene-1",
            sceneRevision: 0,
            character: "Mira",
            attire: "coat",
            displayImageUrl: "/api/v1/images/img-1",
          },
        } as any,
      ],
      choices: [],
    };
    cast.set(turn, 0);

    const label = root.querySelector('[data-vn-cast-inspect="true"]') as HTMLElement | null;
    expect(label).not.toBeNull();
    expect(label!.getAttribute("role")).toBe("button");
    expect(label!.tabIndex).toBe(0);

    let stopped = false;
    label!.onclick?.({
      target: label,
      stopPropagation() {
        stopped = true;
      },
      preventDefault() {},
    } as unknown as PointerEvent);
    expect(stopped).toBe(true);
    expect(rootClicked).toBe(false);
    expect(opened).toEqual(["Mira"]);

    label!.onkeydown?.({
      key: "Enter",
      stopPropagation() {},
      preventDefault() {},
    } as unknown as KeyboardEvent);
    expect(opened).toEqual(["Mira", "Mira"]);

    cast.destroy();
  });

  test("CastStage CSS includes parallax transform variables and reduced-motion resets", () => {
    const root = document.createElement("div");
    const cast = new CastStage(root);
    const styleText = root.querySelector("style")?.textContent ?? "";
    expect(styleText).toContain("--vn-cast-px");
    expect(styleText).toContain("--vn-cast-py");
    expect(styleText).toContain("@media(prefers-reduced-motion:reduce){[data-vn-cast-portraits]{transform:none}");
    expect(styleText).toContain("[data-vn-effect-intensity=off] [data-vn-cast-portraits]{transform:none}");
    expect(styleText).toContain("[data-vn-cast-card] figcaption[data-vn-cast-inspect=true]:focus-visible");
    cast.destroy();
  });
});
