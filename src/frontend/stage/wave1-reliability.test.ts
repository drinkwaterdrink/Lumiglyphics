import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { installFakeDocument } from "./stage-test-dom.js";
import { DossierCard } from "./dossier-card.js";
import { StageDossiers } from "./dossiers.js";
import { FullscreenLightbox } from "./fullscreen-lightbox.js";
import { openReferenceCropperModal } from "./reference-cropper.js";
import { RpgStageController } from "./rpg-hud.js";
import { APERTURE_CSS_ROUTE_BAR_READER } from "../theme/aperture/route-bar-reader.js";
import { APERTURE_CSS_SHEETS_STAGE_PALETTES } from "../theme/aperture/sheets-stage-palettes.js";

describe("Wave 1 reliability & interaction state regressions", () => {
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

  test("DossierCard.setStoryDnaError re-enables item art & autofill buttons", () => {
    const mount = document.createElement("div");
    const card = new DossierCard(mount);
    const itemArtBtn = document.createElement("button");
    itemArtBtn.setAttribute("data-generate-item-art", "");
    itemArtBtn.disabled = true;
    itemArtBtn.textContent = "Generating Item Art…";

    const autofillBtn = document.createElement("button");
    autofillBtn.setAttribute("data-story-dna-autofill", "");
    autofillBtn.disabled = true;

    const statusEl = document.createElement("div");
    statusEl.setAttribute("data-story-dna-status", "");
    statusEl.hidden = true;

    const host = (mount.firstElementChild as HTMLElement | null) ?? mount;
    host.append(itemArtBtn, autofillBtn, statusEl);
    card.setStoryDnaError("Image provider timed out.");

    expect(itemArtBtn.disabled).toBe(false);
    expect(itemArtBtn.textContent).toBe("✨ Generate Item Art");
    expect(autofillBtn.disabled).toBe(false);
    expect(statusEl.hidden).toBe(false);
    expect(statusEl.textContent).toBe("Image provider timed out.");
  });

  test("StageDossiers.setDocumentAssets preserves unrelated in-flight documentArtBusy entries", () => {
    const root = document.createElement("div");
    const text = document.createElement("div");
    const controls = document.createElement("div");
    const dossiers = new StageDossiers(root, text, controls, () => {}, () => {}, () => {});

    // Access internal busy set through public documentArtBusy check via setDocumentArtRequester + open or direct state
    (dossiers as any).documentArtBusy.add("doc-a");
    (dossiers as any).documentArtBusy.add("doc-b");

    dossiers.setDocumentAssets({
      "doc-a": {
        documentId: "doc-a",
        contentHash: "hash-a",
        imageId: "img-a",
        imageUrl: "https://example.com/a.png",
      },
    });

    expect((dossiers as any).documentArtBusy.has("doc-a")).toBe(false);
    expect((dossiers as any).documentArtBusy.has("doc-b")).toBe(true);

    dossiers.clearDocumentArtState();
    expect((dossiers as any).documentArtBusy.size).toBe(0);
  });

  test("openReferenceCropperModal disables Apply until image loads and cleans up on close", () => {
    const mount = document.createElement("div");
    const modal = openReferenceCropperModal({
      slot: "face",
      sourceUrl: "data:image/png;base64,iVBORw0KGgo=",
      mount,
      onConfirm: () => {},
    });

    const applyBtn = modal.element.querySelector("[data-cropper-apply]") as HTMLButtonElement | null;
    expect(applyBtn).not.toBeNull();
    expect(applyBtn?.disabled).toBe(true);

    modal.close();
    expect(mount.children.length).toBe(0);
  });

  test("FullscreenLightbox sets dialog ARIA attributes and restores focus on close", () => {
    const trigger = document.createElement("button");
    document.body.append(trigger);
    Object.defineProperties(trigger, {
      isConnected: { get: () => document.body.contains(trigger) },
      getClientRects: { value: () => [trigger.getBoundingClientRect()] },
    });
    let focusedTrigger = false;
    trigger.focus = () => {
      focusedTrigger = true;
      (document as any).activeElement = trigger;
    };
    trigger.focus();
    focusedTrigger = false;

    const lightbox = new FullscreenLightbox();
    lightbox.show({ src: "data:image/png;base64,iVBORw0KGgo=", title: "Scene" });

    const backdrop = document.body.querySelector(".vn-lightbox-backdrop") as HTMLElement | null;
    expect(backdrop).not.toBeNull();
    expect(backdrop?.getAttribute("role")).toBe("dialog");
    expect(backdrop?.getAttribute("aria-modal")).toBe("true");
    const infoBtn = backdrop?.querySelector('[data-action="info-toggle"]');
    expect(infoBtn?.getAttribute("aria-expanded")).toBe("false");

    lightbox.close();
    expect(focusedTrigger).toBe(true);
    expect(document.body.querySelector(".vn-lightbox-backdrop")).toBeNull();
  });

  test("Wave 1C UX-01/UX-08: cropper & lightbox sit above VN overlay and lightbox binds keepsake once", () => {
    const cropper = openReferenceCropperModal({
      slot: "face",
      sourceUrl: "data:image/png;base64,iVBORw0KGgo=",
      onConfirm: () => {},
    });
    expect(cropper.element.style.cssText).toContain("z-index:2147483620");
    expect((cropper.element.firstElementChild as HTMLElement)?.style.cssText).toContain("92dvh");
    const handle = cropper.element.querySelector("[data-crop-handle]") as HTMLElement | null;
    expect(handle?.style.cssText).toContain("width:44px;height:44px");
    cropper.close();

    const lb = FullscreenLightbox.open({ src: "data:image/png;base64,iVBORw0KGgo=", title: "Test" });
    const backdrop = document.body.querySelector(".vn-lightbox-backdrop") as HTMLElement;
    const styleText = backdrop.querySelector("style")?.textContent ?? "";
    expect(styleText).toContain("z-index: 2147483600");

    const keepsakeBtn = backdrop.querySelector('[data-action="keepsake"]') as HTMLButtonElement;
    let listenerAdds = 0;
    const origAdd = keepsakeBtn.addEventListener.bind(keepsakeBtn);
    keepsakeBtn.addEventListener = ((type: string, fn: any, opts?: any) => {
      if (type === "click") listenerAdds += 1;
      return origAdd(type, fn, opts);
    }) as any;
    (lb as any).setZoom(2);
    (lb as any).setZoom(1);
    expect(listenerAdds).toBe(0);

    FullscreenLightbox.destroyActive();
    expect(document.body.querySelector(".vn-lightbox-backdrop")).toBeNull();
  });

  test("Wave 1C UX-04/CIN-05: landscape keyboard inset, 44px send hit box, and reduced-motion sentiment pulses", () => {
    expect(APERTURE_CSS_ROUTE_BAR_READER).toContain("bottom: calc(6px + env(safe-area-inset-bottom, 0px) + var(--reader-keyboard-inset, 0px)) !important;");
    const send = APERTURE_CSS_ROUTE_BAR_READER.match(/\[data-vn-inline-send\]\s*\{([^}]*)\}/)?.[1];
    expect(send).toContain("min-width: 44px !important;");
    expect(send).toContain("min-height: 44px !important;");
    expect(APERTURE_CSS_SHEETS_STAGE_PALETTES).toContain("@media (prefers-reduced-motion: reduce)");
  });

  test("Wave 1C UX-05: RPG choice info button mounts in parent and Push Effort defers choice submission until resolved", () => {
    const stage = document.createElement("div");
    const sceneEl = document.createElement("div");
    sceneEl.setAttribute("data-vn-scene", "");
    const hudEl = document.createElement("div");
    hudEl.setAttribute("data-vn-hud", "");
    stage.append(sceneEl, hudEl);
    // Natural 1 and 20 bypass Push Effort. Exercise an ordinary failed roll.
    const hud = new RpgStageController(()=>10);
    hud.mount(sceneEl, hudEl);
    hud.update("full", {
      mode: "full",
      vitals: {
        hp: 100, maxHp: 100, stamina: 60, maxStamina: 100, stress: 0, maxStress: 100,
        stats: { AGI: 0 }, conditions: [], inventory: [],
      },
      conditions: [],
      inventory: [],
      quests: [],
      factions: [],
      atlas: { nodes: [], edges: [] },
      activeTrackers: [],
      rollLog: [],
    } as any);

    const item = document.createElement("li");
    const choiceBtn = document.createElement("button");
    item.append(choiceBtn);
    const impossibleChoice = {
      id: "c1",
      label: "Vault the chasm",
      value: "Vault the chasm",
      check: { stat: "AGI", dc: 99, modifier: 0 },
    };
    hud.decorateChoiceButton(choiceBtn, impossibleChoice as any);
    expect(item.querySelector("[data-vn-check-info]")).not.toBeNull();

    let resolvedValue: string | null = null;
    const promise = hud.resolveChoiceSubmissionAsync(impossibleChoice as any).then((v) => {
      resolvedValue = v;
      return v;
    });
    expect(resolvedValue).toBeNull();

    const keepBtn = stage.querySelector("[data-rpg-keep-roll]") as HTMLButtonElement | null;
    expect(keepBtn).not.toBeNull();
    keepBtn?.click();
    return promise.then((val) => {
      expect(val).toContain("Vault the chasm");
      hud.destroy();
    });
  });
});
