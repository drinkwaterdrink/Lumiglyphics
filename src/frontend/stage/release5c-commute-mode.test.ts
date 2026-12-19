import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { normalizeReaderPreferences } from "../../shared/reader-preferences.js";
import { CommuteAudioBar } from "./commute-bar.js";
import { FakeEvent, installFakeDocument } from "./stage-test-dom.js";

describe("Release 5C: Hands-Free Audio Drama / Commute Mode", () => {
  let restoreDom: (() => void) | null = null;

  beforeEach(() => {
    restoreDom = installFakeDocument();
  });

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
  });

  test("commuteModeEnabled defaults off and round-trips when toggled", () => {
    expect(normalizeReaderPreferences({}).commuteModeEnabled).toBeUndefined();
    expect(normalizeReaderPreferences({ commuteModeEnabled: true }).commuteModeEnabled).toBe(true);
    expect(normalizeReaderPreferences({ commuteModeEnabled: false }).commuteModeEnabled).toBe(false);
  });

  test("CommuteAudioBar starts hidden, updates state cleanly, and triggers all controls", () => {
    const calls: string[] = [];
    const bar = new CommuteAudioBar({
      onPrevious: () => calls.push("prev"),
      onTogglePlay: () => calls.push("play"),
      onNext: () => calls.push("next"),
      onExit: () => calls.push("exit"),
    });

    expect(bar.element.hidden).toBe(true);
    bar.setEnabled(true);
    expect(bar.element.hidden).toBe(false);

    bar.update({ playing: true, current: 2, total: 5, canPrevious: true, canNext: true });
    expect(bar.element.querySelector("[data-commute-status]")?.textContent).toBe("Listening · 2/5");
    const playBtn = bar.element.querySelector<HTMLButtonElement>("[data-commute-play]")!;
    expect(playBtn.textContent).toBe("Pause");
    expect(playBtn.getAttribute("aria-pressed")).toBe("true");

    const prevBtn = bar.element.querySelector<HTMLButtonElement>("[data-commute-prev]")!;
    const nextBtn = bar.element.querySelector<HTMLButtonElement>("[data-commute-next]")!;
    const exitBtn = bar.element.querySelector<HTMLButtonElement>("[data-commute-exit]")!;

    prevBtn.dispatchEvent(new FakeEvent("click", { bubbles: true }) as unknown as Event);
    playBtn.dispatchEvent(new FakeEvent("click", { bubbles: true }) as unknown as Event);
    nextBtn.dispatchEvent(new FakeEvent("click", { bubbles: true }) as unknown as Event);
    exitBtn.dispatchEvent(new FakeEvent("click", { bubbles: true }) as unknown as Event);

    expect(calls).toEqual(["prev", "play", "next", "exit"]);
    bar.destroy();
  });
});
