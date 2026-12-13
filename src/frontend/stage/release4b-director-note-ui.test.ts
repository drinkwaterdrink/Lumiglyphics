import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { QuickDirectorPopover } from "./quick-director.js";
import { FakeEvent, installFakeDocument } from "./stage-test-dom.js";

describe("Release 4B: QuickDirectorPopover Sticky Note Viewer", () => {
  let restoreDom: (() => void) | null = null;

  beforeEach(() => {
    restoreDom = installFakeDocument();
  });

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
  });

  test("renders Off state with Settings shortcut, Ready state, and active AI/fallback sticky notes", () => {
    const mount = document.createElement("div");
    let openedSettings = 0;

    const popover = new QuickDirectorPopover({
      mount,
      onDirect: () => {},
      onOpenArtwork: () => {},
      onOpenDirectorSettings: () => {
        openedSettings += 1;
      },
    });

    const shadow = popover.getShadowRoot();
    const badge = shadow.querySelector<HTMLElement>("[data-dir-note-badge]")!;
    expect(badge.textContent).toBe("Off");

    const settingsBtn = shadow.querySelector<HTMLButtonElement>("[data-dir-note-settings]")!;
    expect(settingsBtn).toBeTruthy();
    settingsBtn.dispatchEvent(new FakeEvent("click", { bubbles: true }) as unknown as Event);
    expect(openedSettings).toBe(1);

    popover.setDirectorNote({
      enabled: true,
      mode: "ai-assisted",
      latest: null,
    });
    expect(badge.textContent).toBe("AI-Assisted");
    expect(shadow.querySelector("[data-dir-note-text]")).toBeNull();

    popover.setDirectorNote({
      enabled: true,
      mode: "ai-assisted",
      latest: {
        chatId: "chat-1",
        note: "Current Scene: Observatory Dome\nActive World Clocks: [deadline] Storm Wall (3/4)",
        mode: "ai-assisted",
        usedAi: false,
        generationType: "normal",
        updatedAt: "2026-12-12T22:10:00.000Z",
      },
    });
    expect(badge.textContent).toBe("Instant (fallback)");
    expect(shadow.querySelector("[data-dir-note-text]")?.textContent).toContain("Observatory Dome");

    popover.setDirectorNote({
      enabled: true,
      mode: "ai-assisted",
      latest: {
        chatId: "chat-1",
        note: "Keep tension high as the Storm Wall closes in on the Observatory Dome.",
        mode: "ai-assisted",
        usedAi: true,
        generationType: "normal",
        updatedAt: "2026-12-12T22:11:00.000Z",
      },
    });
    expect(badge.textContent).toBe("AI-Assisted");
    expect(shadow.querySelector("[data-dir-note-text]")?.textContent).toContain("Storm Wall closes in");
  });
});
