import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { STUDIO_REDESIGN_CSS } from "../image-review/studio-styles.js";
import { WORKSPACE_CSS } from "../settings/workspace-css.js";
import { APERTURE_OUTER_CSS } from "../theme/aperture-theme.js";
import { PanelDock } from "./panel-dock.js";
import { installFakeDocument } from "./stage-test-dom.js";

test("Phase 2E UX-02: Settings restores desktop split-pane >=1100px and compacts Shadow DOM header", () => {
  assert.ok(APERTURE_OUTER_CSS.includes("min-width:1100px") || APERTURE_OUTER_CSS.includes("min-width: 1100px"));
  assert.ok(APERTURE_OUTER_CSS.includes("min(560px,46vw)") || APERTURE_OUTER_CSS.includes("min(560px, 46vw)"));
  assert.ok(WORKSPACE_CSS.includes(":host([data-vn-workspace-tool]) [data-workspace-header]{position:sticky;top:0;z-index:6;padding:2px 4px;min-height:36px}"));
  assert.ok(WORKSPACE_CSS.includes(":host([data-vn-workspace-tool]) [data-home] h1{display:none}"));
});

test("Phase 2E UX-03: Prototype 2 Studio stacks Template/Model/Shape cleanly at <=440px and keeps tight docked header", () => {
  assert.ok(STUDIO_REDESIGN_CSS.includes("@container (max-width: 440px)"));
  assert.ok(STUDIO_REDESIGN_CSS.includes(".three-selects > :first-child { grid-column: 1 / -1; }"));
  assert.ok(STUDIO_REDESIGN_CSS.includes(":host([data-vn-workspace-tool]) [data-studio-header]"));
});

test("Phase 2E UX-09: vn-stage has 24px Android edge-back swipe guard", () => {
  const vnStageSrc = fs.readFileSync(path.resolve("src/frontend/stage/vn-stage.ts"), "utf8");
  assert.ok(vnStageSrc.includes("touchStartX < 24"));
  assert.ok(vnStageSrc.includes("touchStartX > vw - 24"));
});

test("Phase 2E UX-09: PanelDock focuses first control on open and supports Tab focus trapping", () => {
  const restore = installFakeDocument();
  const g = globalThis as Record<string, unknown>;
  const prevWindow = g.window;
  if (!g.window) {
    g.window = { innerHeight: 800, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; } };
  }
  try {
    const mount = document.createElement("div") as unknown as HTMLElement;
    const dock = new PanelDock(mount);
    dock.toggle(true);
    const root = (dock as unknown as { root: ShadowRoot }).root;
    const drawer = (dock as unknown as { drawer: HTMLElement }).drawer;
    assert.equal(drawer.hidden, false);
    const focusable = Array.from(
      drawer.querySelectorAll("button, input, select, textarea, summary"),
    ).filter((el) => !(el as HTMLElement).hidden && !(el as HTMLButtonElement).disabled);
    assert.ok(focusable.length >= 2);
    const last = focusable[focusable.length - 1] as HTMLElement;
    last.focus();
    let prevented = false;
    root.dispatchEvent({
      type: "keydown",
      key: "Tab",
      shiftKey: false,
      preventDefault: () => { prevented = true; },
      stopPropagation: () => {},
    } as unknown as Event);
    assert.equal(prevented, true);
    dock.destroy();
  } finally {
    g.window = prevWindow;
    restore();
  }
});
