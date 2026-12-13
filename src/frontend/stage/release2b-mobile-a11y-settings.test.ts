import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

describe("Release 2B: mobile layout, focus return, and settings save clarity", () => {
  test("dossiers tooltip popover clamps narrow widths, returns focus on Escape/Close, and closes before opening Folio", () => {
    const src = readFileSync("src/frontend/stage/dossiers.ts", "utf8");
    expect(src).toContain("private dismissTooltipPopover(restoreFocus=false):void");
    expect(src).toContain("pop.style.maxWidth='calc(100vw - 20px)';");
    expect(src).toContain("closeBtn.onclick=()=>this.dismissTooltipPopover(true);");
    expect(src).toContain("folio.onclick=()=>{this.dismissTooltipPopover();this.open(id,trigger);};");
    expect(src).toContain("if(e.key==='Escape'){e.preventDefault();e.stopPropagation();this.dismissTooltipPopover(true);}");
  });

  test("ImageStudio guards docked close focus and prevents narrow-phone hub overflow", () => {
    const src = readFileSync("src/frontend/image-review/studio.ts", "utf8");
    const styles = readFileSync("src/frontend/image-review/studio-styles.ts", "utf8");
    expect(styles).toContain("overflow-x: hidden;");
    expect(styles).toContain("@container (max-width: 340px)");
    expect(styles).toContain("-webkit-line-clamp: 2;");
    expect(src).toContain("if (launch && !launch.hidden && launch.isConnected && launch.getClientRects().length > 0)");
  });

  test("SettingsPanel distinguishes immediate-save groups with [data-autosave-chip] from Apply-gated groups", () => {
    const src = readFileSync("src/frontend/settings/panel.ts", "utf8");
    expect(src).toContain("[data-autosave-chip]");
    expect(src).toContain("<span data-autosave-chip>Auto-saves</span>");
    expect(src).toContain("<span data-apply-chip>Save changes</span>");
  });

  test("Settings CSS preserves Apply badge, removes dead overrides, enforces 44px coarse targets, and clamps narrow grids", () => {
    const workspaceCss = readFileSync("src/frontend/settings/workspace-css.ts", "utf8");
    const panelSrc = readFileSync("src/frontend/settings/panel.ts", "utf8");

    expect(workspaceCss).not.toContain("[data-apply-chip]{display:none}");
    expect(workspaceCss).not.toContain("[data-check]{border:0!important");
    expect(workspaceCss).toContain("env(safe-area-inset-bottom,0px)");
    expect(workspaceCss).toContain("[data-draft-bar] [data-actions]{width:100%}");

    expect(panelSrc).toContain("minmax(min(11.5rem, 100%), 1fr)");
    expect(panelSrc).toContain("[data-style-category-tab]");
    expect(panelSrc).toContain(".settings-sub-btn { min-height: 2.75rem; min-width: 2.75rem; }");
  });
});
