import type { PanelArtifact } from "../../shared/panels.js";
import { panelDocument, type PanelThemeVars } from "./panel-document.js";
import { VN_SHELL_PRESET_TOKENS_CSS } from "../theme/palette-tokens.js";

const OVERLAY_CSS = `
${VN_SHELL_PRESET_TOKENS_CSS}
:host {
  position: absolute;
  inset: 0;
  z-index: 65;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  box-sizing: border-box;
  pointer-events: auto;
  font: 13px/1.45 var(--vn-shell-family, system-ui, sans-serif);
  color: var(--ink, #e8edf2);
  --edge: var(--vn-shell-border, rgba(134, 219, 178, 0.28));
  --ink: var(--vn-shell-text, #e8edf2);
  --muted: var(--vn-shell-muted, #9ab3a6);
  --paper: var(--vn-shell-panel, #0f1720);
  --accent: var(--vn-shell-accent, #86dbb2);
  --btn: var(--vn-shell-button, #17242c);
}
:host([hidden]) { display: none !important; }
.backdrop {
  position: absolute;
  inset: 0;
  background: rgba(6, 8, 14, 0.68);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.dialog {
  position: relative;
  z-index: 1;
  width: min(560px, calc(100vw - 24px));
  max-height: min(82dvh, 620px);
  display: flex;
  flex-direction: column;
  background: var(--paper);
  color: var(--ink);
  border: 1px solid var(--edge);
  border-radius: 14px;
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.62);
  overflow: hidden;
  animation: propPop 0.18s cubic-bezier(0.2, 0.9, 0.3, 1);
}
@keyframes propPop {
  from { opacity: 0; transform: translateY(8px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px 8px 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--edge) 60%, transparent);
  background: color-mix(in srgb, var(--paper) 88%, black 12%);
  flex-shrink: 0;
}
.glyph {
  flex: none;
  font-size: 15px;
  line-height: 1;
}
.title {
  margin: 0;
  flex: 1;
  min-width: 0;
  font: 650 14px/1.25 var(--vn-shell-family, system-ui, sans-serif);
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.head-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
button {
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: var(--btn);
  border: 1px solid var(--edge);
  border-radius: 999px;
  min-height: 36px;
  padding: 4px 11px;
  transition: border-color 0.14s ease, background-color 0.14s ease, transform 0.12s ease;
}
button:hover { border-color: var(--accent); }
button:active { transform: scale(0.97); }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.quote-btn {
  font-size: 12px;
  font-weight: 600;
  color: var(--accent);
}
.close-btn {
  width: 38px;
  height: 38px;
  min-width: 38px;
  min-height: 38px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  line-height: 1;
}
.tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--edge) 45%, transparent);
  flex-shrink: 0;
}
.tabs[hidden] { display: none !important; }
.tab {
  min-height: 32px;
  padding: 3px 10px;
  font-size: 12px;
}
.tab[aria-selected="true"] {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 18%, var(--btn));
  color: var(--ink);
  font-weight: 650;
}
.body {
  flex: 1;
  min-height: 0;
  display: flex;
  padding: 8px;
  background: color-mix(in srgb, var(--paper) 92%, black 8%);
}
iframe {
  width: 100%;
  height: min(62dvh, 420px);
  min-height: 200px;
  border: 0;
  border-radius: 8px;
  background: transparent;
}
@media (max-width: 560px) {
  .dialog { width: calc(100vw - 16px); max-height: min(86dvh, 620px); }
  .quote-btn, .close-btn, .tab { min-height: 44px; }
  .close-btn { min-width: 44px; }
  iframe { height: min(58dvh, 380px); }
}
@media (prefers-reduced-motion: reduce) {
  .dialog { animation: none; }
  button { transition: none; }
  button:active { transform: none; }
}
`;

export type StagePropOverlayOptions = {
  onOpenChange?: (open: boolean) => void;
  onQuoteInReply?: (card: PanelArtifact) => void;
  getThemeVars?: () => PanelThemeVars;
};

export class StagePropOverlay {
  readonly host = document.createElement("div");
  private root = this.host.attachShadow({ mode: "open" });
  private dialog = document.createElement("section");
  private titleEl = document.createElement("h2");
  private tabsEl = document.createElement("div");
  private quoteBtn = document.createElement("button");
  private closeBtn = document.createElement("button");
  private frame = document.createElement("iframe");
  private props: PanelArtifact[] = [];
  private activeIndex = 0;
  private returnFocus: HTMLElement | null = null;
  private lastTurnIdentity = "";
  private autoOpenedKeys = new Set<string>();
  private options: StagePropOverlayOptions;

  constructor(private mount: HTMLElement, options: StagePropOverlayOptions = {}) {
    this.options = options;
    this.host.setAttribute("data-vn-stage-prop-overlay", "");
    this.host.hidden = true;

    const style = document.createElement("style");
    style.textContent = OVERLAY_CSS;

    const backdrop = document.createElement("div");
    backdrop.className = "backdrop";
    backdrop.addEventListener("click", (e) => {
      e.stopPropagation();
      this.close();
    });

    this.dialog.className = "dialog";
    this.dialog.setAttribute("role", "dialog");
    this.dialog.setAttribute("aria-modal", "true");
    this.dialog.setAttribute("aria-label", "Story visual prop");

    const head = document.createElement("div");
    head.className = "head";
    const glyph = document.createElement("span");
    glyph.className = "glyph";
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = "📜";
    this.titleEl.className = "title";

    const headActions = document.createElement("div");
    headActions.className = "head-actions";
    this.quoteBtn.type = "button";
    this.quoteBtn.className = "quote-btn";
    this.quoteBtn.setAttribute("data-prop-quote", "");
    this.quoteBtn.textContent = "Quote in Reply →";
    this.quoteBtn.onclick = (e) => {
      e.stopPropagation();
      const active = this.props[this.activeIndex];
      if (active) this.options.onQuoteInReply?.(active);
    };

    this.closeBtn.type = "button";
    this.closeBtn.className = "close-btn";
    this.closeBtn.setAttribute("data-prop-close", "");
    this.closeBtn.setAttribute("aria-label", "Close visual prop");
    this.closeBtn.title = "Close (Esc)";
    this.closeBtn.textContent = "×";
    this.closeBtn.onclick = (e) => {
      e.stopPropagation();
      this.close();
    };
    headActions.append(this.quoteBtn, this.closeBtn);
    head.append(glyph, this.titleEl, headActions);

    this.tabsEl.className = "tabs";
    this.tabsEl.setAttribute("role", "tablist");
    this.tabsEl.hidden = true;

    const body = document.createElement("div");
    body.className = "body";
    this.frame.setAttribute("sandbox", "");
    this.frame.setAttribute("referrerpolicy", "no-referrer");
    body.append(this.frame);

    this.dialog.append(head, this.tabsEl, body);
    this.root.append(style, backdrop, this.dialog);
    this.mount.append(this.host);

    for (const eventName of ["click", "pointerdown", "keydown", "wheel"] as const) {
      this.host.addEventListener(eventName, (e) => e.stopPropagation());
    }
    this.root.addEventListener("keydown", (event) => {
      const kb = event as KeyboardEvent;
      if (kb.key === "Escape") {
        kb.preventDefault();
        this.close();
        return;
      }
      if (kb.key === "Tab" && !this.host.hidden) {
        const focusable = this.focusableControls();
        if (focusable.length === 0) return;
        const active = (this.root.activeElement ?? document.activeElement) as HTMLElement | null;
        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        if (kb.shiftKey) {
          if (active === first || !this.dialog.contains(active)) {
            kb.preventDefault();
            last.focus();
          }
        } else if (active === last || !this.dialog.contains(active)) {
          kb.preventDefault();
          first.focus();
        }
      }
    });
  }

  private focusableControls(): HTMLElement[] {
    return Array.from(
      this.dialog.querySelectorAll<HTMLElement>('button, [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => !el.hasAttribute("disabled") && !el.hidden && !el.closest("[hidden]"));
  }

  setTurnIdentity(turnIdentity: string): void {
    if (turnIdentity !== this.lastTurnIdentity) {
      this.lastTurnIdentity = turnIdentity;
      this.autoOpenedKeys.clear();
      if (this.isOpen()) this.close();
    }
  }

  shouldAutoOpen(turnIdentity: string, card: PanelArtifact): boolean {
    if (!turnIdentity) return false;
    return !this.autoOpenedKeys.has(`${turnIdentity}:${card.id}`);
  }

  markAutoOpened(turnIdentity: string, card: PanelArtifact): void {
    if (!turnIdentity) return;
    this.autoOpenedKeys.add(`${turnIdentity}:${card.id}`);
  }

  isOpen(): boolean {
    return !this.host.hidden;
  }

  open(props: ReadonlyArray<PanelArtifact>, selectedIndex = 0, trigger?: HTMLElement | null): void {
    if (props.length === 0) return;
    const wasOpen = this.isOpen();
    if (!wasOpen) {
      this.returnFocus = trigger ?? ((document.activeElement as HTMLElement | null) ?? null);
    }
    this.props = [...props];
    this.activeIndex = Math.max(0, Math.min(selectedIndex, this.props.length - 1));
    this.renderActive();
    this.host.hidden = false;
    this.mount.dataset.vnPropOpen = "true";
    if (!wasOpen) this.options.onOpenChange?.(true);
    this.closeBtn.focus?.({ preventScroll: true });
  }

  close(): void {
    if (!this.isOpen()) return;
    this.host.hidden = true;
    delete this.mount.dataset.vnPropOpen;
    this.frame.srcdoc = "";
    this.options.onOpenChange?.(false);
    const target = this.returnFocus;
    this.returnFocus = null;
    if (target && typeof target.focus === "function" && target.isConnected !== false) {
      target.focus({ preventScroll: true });
    }
  }

  destroy(): void {
    this.close();
    this.host.remove();
  }

  private renderActive(): void {
    const active = this.props[this.activeIndex];
    if (!active) return;
    const label = active.title && active.title !== "Inline card" ? active.title : "Story Visual";
    this.titleEl.textContent = label;
    this.dialog.setAttribute("aria-label", label);
    this.frame.title = label;

    const hasExcerpt = Boolean(active.plainTextExcerpt?.trim());
    this.quoteBtn.hidden = !hasExcerpt || !this.options.onQuoteInReply;

    if (this.props.length > 1) {
      this.tabsEl.hidden = false;
      const tabButtons = this.props.map((card, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tab";
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", String(idx === this.activeIndex));
        btn.textContent = card.title && card.title !== "Inline card" ? card.title : `Visual ${idx + 1}`;
        btn.onclick = (e) => {
          e.stopPropagation();
          this.activeIndex = idx;
          this.renderActive();
        };
        return btn;
      });
      this.tabsEl.replaceChildren(...tabButtons);
    } else {
      this.tabsEl.hidden = true;
      this.tabsEl.replaceChildren();
    }

    const themeVars = this.options.getThemeVars?.();
    this.frame.srcdoc = panelDocument(active.html, false, {
      ...(active.preset ? { preset: active.preset } : {}),
      ...(themeVars ? { themeVars } : {}),
    });
  }
}
