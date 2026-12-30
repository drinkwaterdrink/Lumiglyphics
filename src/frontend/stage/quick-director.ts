import { trapFocusWithin } from "../image-review/focus-trap.js";
import type { DirectorStickyNoteView } from "../../protocol.js";
import { VN_SHELL_PRESET_TOKENS_CSS } from "../theme/palette-tokens.js";

export type QuickDirectorCommand =
  | { kind: "regenerate"; label: string; guidance: string }
  | { kind: "shot"; label: string; guidance: string }
  | { kind: "relight"; label: string; guidance: string }
  | { kind: "outfit"; label: string; guidance: string; charId: string; wardrobeKey: string; outfit: string };

export type QuickDirectorOutfitOption = {
  charId: string;
  charName: string;
  key: string;
  outfit: string;
  active: boolean;
  sceneInferred?: boolean;
};

export type QuickDirectorPicture =
  | { label: string; imageUrl: string }
  | { unavailable: string; artworkLabel: string };

export type QuickDirectorNoteState = {
  enabled: boolean;
  mode: "deterministic" | "ai-assisted";
  latest: DirectorStickyNoteView | null;
};

export type QuickDirectorPopoverOptions = {
  mount: HTMLElement;
  onDirect: (command: QuickDirectorCommand) => void;
  onOpenArtwork: () => void;
  onVisibility?: (open: boolean) => void;
  onSwitchToTuner?: () => void;
  onRescanLore?: () => void;
  onReplanTurn?: () => void;
  onOpenDirectorSettings?: () => void;
};

const DIRECTOR_CSS = `
${VN_SHELL_PRESET_TOKENS_CSS}
:host {
  position: absolute;
  inset: 0;
  z-index: 91;
  pointer-events: none;
  font: 13px/1.4 var(--vn-shell-family, system-ui, -apple-system, sans-serif);
  color: var(--vn-shell-text, #f4f7ee);
}
:host(:not([data-open="true"])) {
  display: none !important;
}
.dir-backdrop {
  position: absolute;
  inset: 0;
  pointer-events: auto;
  background: rgba(0, 0, 0, 0.28);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 12px 12px calc(74px + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
}
.dir-sheet {
  width: min(440px, 100%);
  max-height: 70dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: min(var(--vn-shell-radius, 18px), 20px);
  border: 1px solid var(--vn-shell-border-strong, var(--vn-shell-border, rgba(255, 255, 255, 0.22)));
  background: var(--vn-shell-surface-gradient, var(--vn-shell-panel, rgba(14, 20, 26, 0.96)));
  box-shadow: var(--vn-shell-shadow, 0 18px 46px rgba(0, 0, 0, 0.6));
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  padding: 14px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dir-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dir-title {
  font-size: 12px;
  font-weight: 750;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--vn-shell-accent, #dcebad);
}
.dir-close {
  min-width: 44px;
  min-height: 44px;
  border-radius: 999px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.16));
  background: var(--vn-shell-button, rgba(255, 255, 255, 0.08));
  color: var(--vn-shell-text, #f4f7ee);
  font-size: 18px;
  cursor: pointer;
}
.dir-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--vn-shell-muted, #9cb5a8);
}
.dir-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.sheet-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border-radius: 12px;
  background: var(--vn-shell-field, rgba(0, 0, 0, 0.28));
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.16));
}
.sheet-tab {
  min-height: 44px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--vn-shell-muted, #9cb5a8);
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.sheet-tab[aria-selected="true"] {
  background: var(--vn-shell-button, rgba(255, 255, 255, 0.14));
  color: var(--vn-shell-accent, #dcebad);
  border-color: color-mix(in srgb, var(--vn-shell-accent, #dcebad) 45%, transparent);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}
.dir-pill {
  min-height: 44px;
  min-width: 44px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.18));
  background: var(--vn-shell-field, rgba(255, 255, 255, 0.06));
  color: var(--vn-shell-text, #f4f7ee);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.dir-pill.primary,
.dir-pill[aria-pressed="true"] {
  background: var(--vn-shell-accent, #dcebad);
  color: var(--vn-shell-accent-contrast, #0d1f17);
  border-color: transparent;
  font-weight: 750;
}
.dir-target {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.dir-target img {
  width: 56px;
  height: 48px;
  object-fit: cover;
  border-radius: 8px;
}
.dir-controls { display: grid; gap: 10px; }
.dir-footer {
  position: sticky;
  bottom: -16px;
  display: grid;
  gap: 6px;
  margin: 4px -16px -16px;
  padding: 10px 16px 14px;
  background: color-mix(in srgb, var(--vn-shell-panel, #0e141a) 94%, transparent);
  border-top: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.14));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.dir-sheet [hidden] { display: none; }
.dir-pill:disabled { cursor: default; opacity: 0.6; }
.dir-empty {
  font-size: 12px;
  color: var(--vn-shell-muted, #9cb5a8);
}
.dir-utility-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dir-note-card {
  border-radius: 12px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.16));
  background: var(--vn-shell-field, rgba(0, 0, 0, 0.24));
  padding: 8px 10px;
}
.dir-note-summary {
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 44px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 700;
  color: var(--vn-shell-text, #f4f7ee);
}
.dir-note-summary::-webkit-details-marker { display: none; }
.dir-note-badge {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.2));
  color: var(--vn-shell-accent, #dcebad);
  background: var(--vn-shell-button, rgba(255, 255, 255, 0.08));
  white-space: nowrap;
}
.dir-note-body {
  margin-top: 8px;
  display: grid;
  gap: 8px;
}
.dir-note-text {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.12));
  background: rgba(0, 0, 0, 0.22);
  color: var(--vn-shell-text, #f4f7ee);
  font-size: 12px;
  line-height: 1.45;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 160px;
  overflow-y: auto;
}
.dir-note-meta {
  font-size: 11px;
  color: var(--vn-shell-muted, #9cb5a8);
}
.dir-note-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dir-close:focus-visible,
.sheet-tab:focus-visible,
.dir-pill:focus-visible,
.dir-note-summary:focus-visible,
.dir-sheet button:focus-visible,
.dir-sheet input:focus-visible,
.dir-sheet textarea:focus-visible {
  outline: 2px solid var(--vn-shell-accent, #dcebad);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .dir-sheet, .dir-pill, .sheet-tab {
    animation: none !important;
    transition: none !important;
  }
}
`;

/**
 * In-Reader Quick-Director Popover (#3): Steer or reshoot the current passage's scene.
 */
export class QuickDirectorPopover {
  private readonly host: HTMLElement;
  private readonly shadow: ShadowRoot;
  private readonly closeBtn: HTMLButtonElement;
  private readonly outfitRow: HTMLElement;
  private readonly picture: HTMLImageElement;
  private readonly targetStatus: HTMLElement;
  private readonly controls: HTMLElement;
  private readonly openArtworkBtn: HTMLButtonElement;
  private readonly prepareBtn: HTMLButtonElement;
  private readonly direction: HTMLElement;
  private readonly noteCard: HTMLDetailsElement;
  private readonly noteBadge: HTMLElement;
  private readonly noteBody: HTMLElement;
  private userToggledNote = false;
  private staged: QuickDirectorCommand | undefined;
  private selectedButton: HTMLButtonElement | undefined;
  private openState = false;
  private opener: HTMLElement | null = null;

  constructor(private readonly options: QuickDirectorPopoverOptions) {
    this.host = document.createElement("div");
    this.host.dataset.vnQuickDirector = "";
    this.host.dataset.open = "false";
    this.host.style.display = "none";
    this.shadow = this.host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = DIRECTOR_CSS;

    const backdrop = document.createElement("div");
    backdrop.className = "dir-backdrop";
    backdrop.addEventListener("click", (event) => {
      event.stopPropagation();
      if (event.target === backdrop) this.close();
    });

    const sheet = document.createElement("div");
    sheet.className = "dir-sheet";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-label", "Quick Director");
    sheet.addEventListener("click", (event) => event.stopPropagation());
    sheet.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Tab") trapFocusWithin(sheet, event, this.shadow.activeElement);
      if (event.key === "Escape") {
        event.preventDefault();
        this.close();
      }
    });

    const head = document.createElement("div");
    head.className = "dir-head";
    const title = document.createElement("span");
    title.className = "dir-title";
    title.textContent = "Scene & Look";
    this.closeBtn = document.createElement("button");
    this.closeBtn.type = "button";
    this.closeBtn.className = "dir-close";
    this.closeBtn.setAttribute("aria-label", "Close Quick Director");
    this.closeBtn.textContent = "×";
    this.closeBtn.addEventListener("click", () => this.close());
    head.append(title, this.closeBtn);

    const tabs = document.createElement("div");
    tabs.className = "sheet-tabs";
    tabs.setAttribute("role", "tablist");
    const lookTab = document.createElement("button");
    lookTab.type = "button";
    lookTab.className = "sheet-tab";
    lookTab.setAttribute("role", "tab");
    lookTab.setAttribute("aria-selected", "false");
    lookTab.textContent = "Look & Audio";
    lookTab.hidden = !this.options.onSwitchToTuner;
    lookTab.addEventListener("click", () => {
      this.close(false);
      this.options.onSwitchToTuner?.();
    });
    const steerTab = document.createElement("button");
    steerTab.type = "button";
    steerTab.className = "sheet-tab";
    steerTab.setAttribute("role", "tab");
    steerTab.setAttribute("aria-selected", "true");
    steerTab.textContent = "Steer Scene";
    tabs.append(lookTab, steerTab);

    const target = document.createElement("div");
    target.className = "dir-target";
    this.picture = document.createElement("img");
    this.picture.alt = "";
    this.picture.hidden = true;
    this.picture.addEventListener("error", () => { this.picture.hidden = true; });
    this.targetStatus = document.createElement("span");
    target.append(this.picture, this.targetStatus);
    this.openArtworkBtn = document.createElement("button");
    this.openArtworkBtn.type = "button";
    this.openArtworkBtn.className = "dir-pill";
    this.openArtworkBtn.addEventListener("click", () => {
      this.close(false);
      this.options.onOpenArtwork();
    });

    const regenRow = document.createElement("div");
    regenRow.className = "dir-row";
    const regenBtn = document.createElement("button");
    regenBtn.type = "button";
    regenBtn.className = "dir-pill";
    regenBtn.dataset.dirAction = "regenerate";
    regenBtn.textContent = "Fresh composition";
    regenBtn.addEventListener("click", () => {
      this.preview(regenBtn, { kind: "regenerate", label: "Fresh composition", guidance: "Fresh composition with stronger detail" });
    });
    regenRow.appendChild(regenBtn);

    const makeGroup = (heading: string, items: Array<{ label: string; kind: "shot" | "relight"; guidance: string }>) => {
      const wrap = document.createElement("div");
      const lbl = document.createElement("div");
      lbl.className = "dir-label";
      lbl.textContent = heading;
      const row = document.createElement("div");
      row.className = "dir-row";
      for (const item of items) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dir-pill";
        btn.dataset.dirKind = item.kind;
        btn.dataset.dirLabel = item.label;
        btn.textContent = item.label;
        btn.addEventListener("click", () => {
          this.preview(btn, item);
        });
        row.appendChild(btn);
      }
      wrap.append(lbl, row);
      return wrap;
    };

    const shotGroup = makeGroup("Switch Shot", [
      { label: "Close-up", kind: "shot", guidance: "Frame as an intimate close-up portrait focusing on facial expression" },
      { label: "Medium", kind: "shot", guidance: "Frame as a balanced medium waist-up shot showing gesture and posture" },
      { label: "Wide", kind: "shot", guidance: "Frame as a wide establishing shot showcasing the full environment" },
      { label: "Over-Shoulder", kind: "shot", guidance: "Frame as a dramatic over-the-shoulder perspective shot" },
    ]);

    const relightGroup = makeGroup("Relight", [
      { label: "Golden Hour", kind: "relight", guidance: "Relight with warm golden hour sunlight and long soft shadows" },
      { label: "Noir", kind: "relight", guidance: "Relight in high-contrast noir chiaroscuro shadows and crisp rim light" },
      { label: "Candlelight", kind: "relight", guidance: "Relight with warm flickering candlelight glow and intimate shadows" },
      { label: "Moonlit", kind: "relight", guidance: "Relight with cool silver moonlight and soft nocturnal contrast" },
    ]);

    const outfitWrap = document.createElement("div");
    const outfitLbl = document.createElement("div");
    outfitLbl.className = "dir-label";
    outfitLbl.textContent = "Outfit for this picture";
    this.outfitRow = document.createElement("div");
    this.outfitRow.className = "dir-row";
    outfitWrap.append(outfitLbl, this.outfitRow);

    this.controls = document.createElement("div");
    this.controls.className = "dir-controls";
    this.direction = document.createElement("div");
    this.direction.className = "dir-empty";
    this.direction.setAttribute("role", "status");
    this.prepareBtn = document.createElement("button");
    this.prepareBtn.type = "button";
    this.prepareBtn.dataset.dirPrepare = "";
    this.prepareBtn.className = "dir-pill primary";
    this.prepareBtn.textContent = "Prepare revised prompt";
    this.prepareBtn.addEventListener("click", () => {
      const command = this.staged;
      if (!command || this.controls.hidden) return;
      this.close();
      this.options.onDirect(command);
    });
    const dirFooter = document.createElement("div");
    dirFooter.className = "dir-footer";
    dirFooter.append(this.direction, this.prepareBtn);
    this.controls.append(regenRow, shotGroup, relightGroup, outfitWrap, dirFooter);
    sheet.append(head, tabs, target, this.controls, this.openArtworkBtn);
    if (options.onRescanLore || options.onReplanTurn) {
      const utilityRow = document.createElement("div");
      utilityRow.className = "dir-utility-row";
      if (options.onRescanLore) {
        const rescanBtn = document.createElement("button");
        rescanBtn.type = "button";
        rescanBtn.className = "dir-pill";
        rescanBtn.dataset.dirRescan = "";
        rescanBtn.textContent = "Rescan lore";
        rescanBtn.addEventListener("click", () => {
          this.close();
          options.onRescanLore?.();
        });
        utilityRow.appendChild(rescanBtn);
      }
      if (options.onReplanTurn) {
        const replanBtn = document.createElement("button");
        replanBtn.type = "button";
        replanBtn.className = "dir-pill";
        replanBtn.dataset.dirReplan = "";
        replanBtn.textContent = "Replan reply";
        replanBtn.addEventListener("click", () => {
          this.close();
          options.onReplanTurn?.();
        });
        utilityRow.appendChild(replanBtn);
      }
      sheet.appendChild(utilityRow);
    }

    this.noteCard = document.createElement("details");
    this.noteCard.className = "dir-note-card";
    this.noteCard.dataset.dirStickyNote = "";
    const noteSummary = document.createElement("summary");
    noteSummary.className = "dir-note-summary";
    const noteTitle = document.createElement("span");
    noteTitle.textContent = "Pre-Turn Director Note";
    this.noteBadge = document.createElement("span");
    this.noteBadge.className = "dir-note-badge";
    this.noteBadge.dataset.dirNoteBadge = "";
    noteSummary.append(noteTitle, this.noteBadge);
    noteSummary.addEventListener("click", () => {
      this.userToggledNote = true;
    });
    this.noteBody = document.createElement("div");
    this.noteBody.className = "dir-note-body";
    this.noteCard.append(noteSummary, this.noteBody);
    sheet.appendChild(this.noteCard);

    backdrop.appendChild(sheet);
    this.shadow.append(style, backdrop);
    options.mount.appendChild(this.host);
    this.setOutfits([]);
    this.setDirectorNote({ enabled: false, mode: "deterministic", latest: null });
  }

  setPicture(picture: QuickDirectorPicture): void {
    const unavailable = "unavailable" in picture;
    this.controls.hidden = unavailable;
    this.openArtworkBtn.hidden = !unavailable;
    this.openArtworkBtn.textContent = unavailable ? picture.artworkLabel : "";
    this.targetStatus.textContent = unavailable ? picture.unavailable : picture.label;
    this.picture.hidden = unavailable;
    if (unavailable) this.picture.removeAttribute("src");
    else this.picture.src = picture.imageUrl;
  }

  private preview(button: HTMLButtonElement, command: QuickDirectorCommand): void {
    this.selectedButton?.setAttribute("aria-pressed", "false");
    this.selectedButton = button;
    button.setAttribute("aria-pressed", "true");
    this.staged = command;
    this.direction.textContent = command.guidance;
    this.prepareBtn.disabled = false;
  }

  setOutfits(outfits: ReadonlyArray<QuickDirectorOutfitOption>): void {
    this.outfitRow.replaceChildren();
    if (outfits.length === 0) {
      const empty = document.createElement("span");
      empty.className = "dir-empty";
      empty.textContent = "No wardrobe states saved for the active speaker yet.";
      this.outfitRow.appendChild(empty);
      return;
    }
    for (const opt of outfits) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dir-pill";
      btn.dataset.dirOutfit = opt.key;
      btn.title = opt.sceneInferred
        ? "Inferred from the current scene (read-only for this picture; does not change Character Folio)"
        : opt.active
          ? "Current saved outfit"
          : "";
      btn.textContent = opt.sceneInferred ? `Scene: ${opt.charName}` : `${opt.charName}: ${opt.key}`;
      const guidance = "Change " + opt.charName + "'s outfit to: " + opt.outfit;
      if (guidance.length > 400) {
        btn.disabled = true;
        btn.title = "This outfit is too long for Quick Director. Use Artwork Studio to edit the full prompt.";
      }
      btn.addEventListener("click", () => {
        this.preview(btn, {
          kind: "outfit",
          label: opt.key,
          guidance,
          charId: opt.charId,
          wardrobeKey: opt.key,
          outfit: opt.outfit,
        });
      });
      this.outfitRow.appendChild(btn);
    }
  }

  setDirectorNote(state: QuickDirectorNoteState): void {
    this.noteBody.replaceChildren();
    if (!state.enabled) {
      this.noteBadge.textContent = "Off";
      const hint = document.createElement("div");
      hint.className = "dir-empty";
      hint.textContent = "Off in Settings → Reading → Pre-Turn Narrative Director.";
      this.noteBody.appendChild(hint);
      if (this.options.onOpenDirectorSettings) {
        const settingsBtn = document.createElement("button");
        settingsBtn.type = "button";
        settingsBtn.className = "dir-pill";
        settingsBtn.dataset.dirNoteSettings = "";
        settingsBtn.textContent = "Open Settings";
        settingsBtn.addEventListener("click", () => {
          this.close(false);
          this.options.onOpenDirectorSettings?.();
        });
        const actions = document.createElement("div");
        actions.className = "dir-note-actions";
        actions.appendChild(settingsBtn);
        this.noteBody.appendChild(actions);
      }
      return;
    }

    if (!state.latest) {
      this.noteBadge.textContent = state.mode === "ai-assisted" ? "AI-Assisted" : "Instant";
      const waiting = document.createElement("div");
      waiting.className = "dir-empty";
      waiting.textContent = "Ready — your next reply will show the whispered continuity note here.";
      this.noteBody.appendChild(waiting);
      return;
    }

    const badgeText = state.latest.usedAi
      ? "AI-Assisted"
      : state.latest.mode === "ai-assisted"
        ? "Instant (fallback)"
        : "Instant";
    this.noteBadge.textContent = badgeText;
    if (!this.userToggledNote) {
      this.noteCard.open = true;
    }

    const textBox = document.createElement("pre");
    textBox.className = "dir-note-text";
    textBox.dataset.dirNoteText = "";
    textBox.textContent = state.latest.note;

    const meta = document.createElement("div");
    meta.className = "dir-note-meta";
    const parsedTime = Date.parse(state.latest.updatedAt);
    const timeStr = Number.isFinite(parsedTime) ? new Date(parsedTime).toLocaleTimeString() : state.latest.updatedAt;
    meta.textContent = `Turn type: ${state.latest.generationType} · ${timeStr}`;

    const actions = document.createElement("div");
    actions.className = "dir-note-actions";
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "dir-pill";
    copyBtn.dataset.dirNoteCopy = "";
    copyBtn.textContent = "Copy note";
    copyBtn.addEventListener("click", () => {
      const text = state.latest?.note ?? "";
      if (!text) return;
      void globalThis.navigator?.clipboard?.writeText?.(text).then(() => {
        copyBtn.textContent = "Copied";
        setTimeout(() => {
          copyBtn.textContent = "Copy note";
        }, 1400);
      }).catch(() => {});
    });
    actions.appendChild(copyBtn);

    if (this.options.onOpenDirectorSettings) {
      const settingsBtn = document.createElement("button");
      settingsBtn.type = "button";
      settingsBtn.className = "dir-pill";
      settingsBtn.dataset.dirNoteSettings = "";
      settingsBtn.textContent = "Settings";
      settingsBtn.addEventListener("click", () => {
        this.close(false);
        this.options.onOpenDirectorSettings?.();
      });
      actions.appendChild(settingsBtn);
    }

    this.noteBody.append(textBox, meta, actions);
  }

  setPreset(preset: string): void {
    this.host.dataset.vnPreset = preset;
  }

  isOpen(): boolean {
    return this.openState;
  }

  getShadowRoot(): ShadowRoot {
    return this.shadow;
  }

  open(opener?: HTMLElement | null): void {
    this.opener = opener ?? null;
    this.staged = undefined;
    this.selectedButton?.setAttribute("aria-pressed", "false");
    this.selectedButton = undefined;
    this.direction.textContent = "Choose a direction, then prepare a prompt for review.";
    this.prepareBtn.disabled = true;
    this.openState = true;
    this.host.dataset.open = "true";
    this.host.style.display = "block";
    this.closeBtn.focus?.({ preventScroll: true });
    this.options.onVisibility?.(true);
  }

  close(restoreFocus = true): void {
    if (!this.openState) return;
    this.openState = false;
    this.host.dataset.open = "false";
    this.host.style.display = "none";
    if (restoreFocus) this.opener?.focus?.({ preventScroll: true });
    this.opener = null;
    this.options.onVisibility?.(false);
  }

  destroy(): void {
    this.host.remove();
  }
}
