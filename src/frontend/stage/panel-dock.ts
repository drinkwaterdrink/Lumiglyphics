import {createUiId} from '../request-id.js';
import type { TurnView } from "../../protocol.js";
import { MAX_PANELS, PanelArtifactSchema, panelHash, type PanelArtifact } from "../../shared/panels.js";
import { panelDocument } from "./panel-document.js";
import { renderPanelRule, type PanelRule } from "./panel-rules.js";
import { VN_SHELL_PRESET_TOKENS_CSS } from "../theme/palette-tokens.js";

type Pin = { key: string; follow: string | null; card: PanelArtifact; message: string; fingerprint: string; x: number; y: number; width: number; height: number; collapsed: boolean; remote: boolean };
type Capture = { title: string; html: string };
const PIN_ICON = "📌";
/** Extensions allowed to publish live cards over the panel bridge. */
const BRIDGE_PROVIDERS = new Set(["simtracker", "warp"]);

export function clampPanel(value: number, maximum: number): number {
  return Math.max(0, Math.min(Number.isFinite(value) ? value : 0, Math.max(0, maximum)));
}

const CSS = `
${VN_SHELL_PRESET_TOKENS_CSS}
summary{cursor:pointer}summary:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.drawer{box-sizing:border-box;overflow-wrap:anywhere}
:host{position:absolute;inset:0;pointer-events:none;z-index:50;font:13px/1.45 var(--vn-shell-family,system-ui);color:var(--ink);--edge:var(--vn-shell-border,rgba(134,219,178,.22));--ink:var(--vn-shell-text,#dbebe2);--muted:var(--vn-shell-muted,#9ab3a6);--paper:var(--vn-shell-panel,#0e181c);--accent:var(--vn-shell-accent,#86dbb2);--field:var(--vn-shell-field,#101a1e);--btn:var(--vn-shell-button,#16262a);--radius:var(--vn-shell-radius,999px)}
button,input,textarea{font:inherit;color:inherit}button{cursor:pointer;background:var(--btn);border:1px solid var(--edge);border-radius:min(var(--radius),8px);padding:7px 12px;min-height:44px;min-width:44px;transition:border-color .14s ease,background-color .14s ease,transform .12s ease}button:hover{border-color:var(--accent)}button:active{transform:scale(.97)}button:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.launcher{display:none!important;position:absolute;top:max(12px,env(safe-area-inset-top));left:max(12px,env(safe-area-inset-left));pointer-events:auto;display:inline-flex;align-items:center;gap:8px;border-radius:var(--radius);min-height:44px;padding:8px 15px 8px 13px;background:var(--vn-shell-bg,#171822ed);color:var(--ink);font-weight:650;box-shadow:var(--vn-shell-shadow,0 4px 14px #0006);backdrop-filter:blur(12px)}
.launcher::before{content:"";flex:none;width:5px;height:5px;margin:0 7px 7px 0;border-radius:1px;background:var(--accent);box-shadow:7px 0 0 var(--accent),0 7px 0 var(--accent),7px 7px 0 var(--accent)}
.launcher:hover{background:var(--vn-shell-bg-hover,#252632)}.launcher[aria-expanded=true]{border-color:var(--accent)}
.drawer{position:absolute;top:64px;left:12px;width:min(390px,calc(100% - 24px));max-height:calc(100% - 80px);overflow:auto;pointer-events:auto;background:var(--paper);color:var(--ink);border:1px solid var(--edge);border-radius:min(var(--radius),12px);padding:16px;box-shadow:0 14px 40px #0009;z-index:100}
[hidden]{display:none!important}h2{font:600 18px/1.2 Georgia,serif;margin:0 0 10px;color:var(--ink)}p{margin:8px 0;color:var(--muted)}small{color:var(--muted)}.row{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.candidate{border-top:1px solid color-mix(in srgb,var(--edge) 60%,transparent);padding:10px 0}.candidate strong{display:block}.candidate button{margin:6px 5px 0 0}label{display:block;margin:8px 0}input:not([type=checkbox]),textarea{box-sizing:border-box;width:100%;background:var(--field);border:1px solid var(--edge);border-radius:4px;padding:8px}textarea{min-height:90px;font:12px/1.5 ui-monospace,monospace}summary{cursor:pointer;padding:8px 0}.notice{white-space:pre-wrap;color:var(--accent)}
.pin{position:absolute;pointer-events:auto;display:flex;flex-direction:column;box-sizing:border-box;border:1px solid var(--edge);border-radius:min(var(--radius),10px);overflow:hidden;background:var(--paper);color:var(--ink);box-shadow:0 8px 26px #0006}.bar{display:flex;align-items:center;gap:4px;padding:4px;flex-shrink:0;border-bottom:1px solid color-mix(in srgb,var(--edge) 50%,transparent)}.handle{flex:1;min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:grab;touch-action:none;border:0;background:transparent;font-weight:650}.bar button{padding:4px 8px}.body{flex:1;min-height:0;display:flex;flex-direction:column}.body iframe{border:0;width:100%;flex:1;min-height:0;background:transparent}.state{padding:3px 8px;font-size:11px;color:var(--muted)}.resize{position:absolute;bottom:0;right:0;width:24px;height:24px;min-height:24px;padding:0;border-radius:6px 0 0 0;cursor:nwse-resize;touch-action:none}
/* F15: keep the 24px glyph but expose a 44px+ touch target via an invisible hit zone. */
.resize::after{content:"";position:absolute;inset:-10px}
@media(pointer:coarse){.resize::after{inset:-12px}}.remote{font-size:11px;padding:0 8px;margin:3px 0}.waiting{padding:12px;color:var(--muted)}
@media(max-width:560px){button{min-height:44px}.launcher{padding:8px 12px 8px 11px;gap:6px}.drawer{top:62px}.bar button{min-height:44px;min-width:44px}}
@media(pointer:coarse){button{min-height:44px}.bar button{min-width:44px}.resize{width:44px;height:44px;min-height:44px}}
@media(prefers-reduced-motion:reduce){button{transition:none}button:active{transform:none}}
`;

export class PanelDock {
  private host = document.createElement("div");
  private root = this.host.attachShadow({ mode: "open" });
  private launcher = document.createElement("button");
  private drawer = document.createElement("section");
  private list = document.createElement("div");
  private ruleList = document.createElement("div");
  private notice = document.createElement("p");
  private pins: Pin[] = [];
  private rules: PanelRule[] = [];
  private candidates: PanelArtifact[] = [];
  private nodes = new Map<string, HTMLElement>();
  /** F10: candidate/rule rows are built once per content revision; per-cursor
   *  updates only toggle `hidden`, never rebuild the lists. */
  private candidateRows = new Map<string, HTMLElement>();
  private ruleRows = new Map<string, HTMLElement>();
  /** Live iframe per pin, so follow updates can swap srcdoc in place only when
   *  the card HTML actually changed instead of recreating the browsing context. */
  private frames = new Map<string, { iframe: HTMLIFrameElement; htmlHash: string; remote: boolean }>();
  private turn: TurnView | null = null;
  private cursor = 0;
  private epoch = 0;
  private chat = "";
  private dead = false;
  private observer: ResizeObserver;
  private bridgeRevision = new Map<string, number>();
  private editingRuleId = "";
  private ruleFormRefs: { details: HTMLDetailsElement; title: HTMLInputElement; pattern: HTMLTextAreaElement; flags: HTMLInputElement; template: HTMLTextAreaElement } | null = null;
  onCapture: (() => Capture[]) | undefined;
  onResolveTemplate: ((template: string) => Promise<string>) | undefined;
  onSaveRules: ((rules: PanelRule[]) => void) | undefined;

  constructor(mount: HTMLElement) {
    this.host.setAttribute("data-vn-panel-layer", "");
    const style = document.createElement("style"); style.textContent = CSS;
    this.launcher.className = "launcher";
    this.launcher.textContent = "Panels";
    this.launcher.setAttribute("aria-expanded", "false");
    this.drawer.className = "drawer"; this.drawer.hidden = true;
    this.drawer.setAttribute("aria-label", "Pinned panels");
    this.notice.className = "notice"; this.notice.setAttribute("role", "status");
    const heading = document.createElement("h2"); heading.textContent = "Pin a card from this reply";
    const description = document.createElement("p");
    description.textContent = "Put a status card or other display beside the dialogue. SimTracker is not required. Drag a pinned card's title to move it, or its bottom-right corner to resize it.";
    const pinHelp = document.createElement("p");
    pinHelp.textContent = "Pin this card saves the version you see now. Keep it updated follows newer versions when available. Your cards and positions are saved for this chat in this browser.";
    const capture = this.button("Capture SimTracker snapshot", () => this.capture());
    const reset = this.button("Reset positions", () => { this.pins.forEach((pin, i) => { pin.x = i % 2; pin.y = Math.min(.8, Math.floor(i / 2) * .12); pin.width = 300; pin.height = 320; }); this.layout(); this.save(); });
    const clear = this.button("Unpin all", () => { this.pins = []; this.renderPins(); this.save(); });
    const refresh = this.button("Refresh live sources", () => this.requestBridge());
    const close = this.button("Close", () => this.toggle(false));
    const actions = document.createElement("div"); actions.className = "row"; actions.append(reset, clear, close);
    const advanced = document.createElement("details"); advanced.setAttribute("data-panel-advanced", "");
    const advancedTitle = document.createElement("summary"); advancedTitle.textContent = "Advanced tools";
    const advancedHelp = document.createElement("p"); advancedHelp.textContent = "Optional tools for other extensions and custom status formats. You don't need these to pin a card listed above.";
    const trackerHelp = document.createElement("p"); trackerHelp.textContent = "Already use SimTracker? Let its card appear in normal chat, then capture a copy here. Live updates need the companion adapter; capture alone saves a snapshot.";
    const tools = document.createElement("div"); tools.className = "row"; tools.append(capture, refresh);
    advanced.append(advancedTitle, advancedHelp, trackerHelp, tools, this.importForm(), this.ruleForm(), this.ruleList);
    this.drawer.append(heading, description, actions, this.notice, this.list, pinHelp, advanced);
    this.root.append(style, this.launcher, this.drawer); mount.append(this.host);
    this.launcher.onclick = () => this.toggle(Boolean(this.drawer.hidden));
    this.host.addEventListener("lumiglyphics:panels-toggle", () => this.toggle());
    // This layer is outside the stage's narrative root. Also stop host-level shortcuts.
    for (const event of ["click", "pointerdown", "keydown", "wheel"]) this.host.addEventListener(event, (e) => e.stopPropagation());
    this.root.addEventListener("keydown", (event) => {
      const kb = event as KeyboardEvent;
      if (kb.key === "Escape") {
        this.toggle(false);
        const panelsBtn = mount.closest?.<HTMLElement>("[data-vn-shell]")?.querySelector<HTMLButtonElement>('[data-action="panels-toggle"]');
        if (panelsBtn && !panelsBtn.hidden) panelsBtn.focus();
      } else if (kb.key === "Tab" && !this.drawer.hidden) {
        const focusable = this.drawerFocusable();
        if (focusable.length === 0) return;
        const active = (this.root.activeElement ?? document.activeElement) as HTMLElement | null;
        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        if (kb.shiftKey) {
          if (active === first || !this.drawer.contains(active)) {
            kb.preventDefault();
            last.focus();
          }
        } else if (active === last || !this.drawer.contains(active)) {
          kb.preventDefault();
          first.focus();
        }
      }
    });
    this.observer = new ResizeObserver(() => this.layout()); this.observer.observe(mount);
    window.addEventListener("vn-panel-export-v1", this.receiveBridge);
  }

  private previousFocus: HTMLElement | null = null;
  private drawerFocusable(): HTMLElement[] {
    return Array.from(
      this.drawer.querySelectorAll<HTMLElement>('button, input, select, textarea, summary, a[href], [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => !el.hasAttribute("disabled") && !el.hidden && !el.closest("[hidden]"));
  }
  private button(text: string, action: () => void): HTMLButtonElement {
    const button = document.createElement("button"); button.type = "button"; button.textContent = text; button.onclick = action; return button;
  }
  public toggle(open?: boolean): void {
    const next = typeof open === "boolean" ? open : Boolean(this.drawer.hidden);
    if (next && this.drawer.hidden) {
      this.previousFocus = (document.activeElement as HTMLElement | null) ?? null;
    }
    this.drawer.hidden = !next;
    this.launcher.setAttribute("aria-expanded", String(next));
    if (next) {
      this.drawerFocusable()[0]?.focus();
    } else if (this.previousFocus && typeof this.previousFocus.focus === "function") {
      this.previousFocus.focus();
      this.previousFocus = null;
    }
  }
  private error(error: unknown): void { this.notice.textContent = error instanceof Error ? error.message : String(error); }
  private storageKey(): string { return `vn-panels-v1:${this.chat}`; }
  private save(): void {
    if (!this.chat) return;
    try {
      localStorage.setItem(this.storageKey(), JSON.stringify({ pins: this.pins, rules: this.rules }));
      this.onSaveRules?.(this.rules);
    }
    catch { this.error("Browser storage is full or unavailable. These changes will last only for this session."); }
  }
  private load(): void {
    this.pins = []; this.rules = [];
    try {
      const data = JSON.parse(localStorage.getItem(this.storageKey()) ?? "{}");
      for (const pin of Array.isArray(data.pins) ? data.pins.slice(0, MAX_PANELS) : []) {
        if (!PanelArtifactSchema.safeParse(pin.card).success || typeof pin.key !== "string" || typeof pin.message !== "string" || typeof pin.fingerprint !== "string") continue;
        if (pin.follow !== null && typeof pin.follow !== "string") continue;
        this.pins.push({ ...pin, x: clampPanel(pin.x, 1), y: clampPanel(pin.y, 1), width: clampPanel(pin.width, 900) || 300, height: clampPanel(pin.height, 900) || 320, collapsed: !!pin.collapsed, remote: false });
      }
      for (const rule of Array.isArray(data.rules) ? data.rules.slice(0, 12) : []) {
        if ([rule.id, rule.title, rule.pattern, rule.flags, rule.template].every((value) => typeof value === "string") && rule.template.length <= 100_000 && rule.pattern.length <= 4000) this.rules.push(rule);
      }
    } catch { this.error("Saved panels could not be loaded. You can pin new cards."); }
  }

  setTurn(turn: TurnView | null, cursor = 0): void {
    const changedChat = (turn?.chatId ?? "") !== this.chat;
    const changedSource = !this.turn || !turn || this.turn.messageId !== turn.messageId || this.turn.sourceFingerprint !== turn.sourceFingerprint;
    this.turn = turn; this.cursor = cursor;
    if (changedChat) { this.chat = turn?.chatId ?? ""; this.load(); this.notice.textContent = ""; }
    if (changedSource || changedChat) {
      this.epoch++; this.bridgeRevision.clear();
      this.candidates = [...(turn?.panels ?? [])];
      if (changedChat) {
        // New chat: the loaded pin set is entirely different; drop every node.
        for (const key of this.nodes.keys()) this.removePinNode(key);
      } else {
        // Same chat, new turn/swipe: keep rendered nodes and their iframe
        // browsing contexts alive (no reload flicker). Follow pins are
        // reconciled in place by syncFollowPins — hidden only if their source
        // is absent, swapped in place when its HTML changed.
        for (const pin of this.pins) if (pin.follow) pin.fingerprint = "";
      }
      this.renderLists();
    }
    this.refresh();
    if (turn && changedSource) this.requestBridge();
  }
  setCursor(cursor: number): void { this.cursor = cursor; this.refresh(); }
  /** Drop a pin's rendered node and its iframe registration together. */
  private removePinNode(key: string): void {
    this.nodes.get(key)?.remove();
    this.nodes.delete(key);
    this.frames.delete(key);
  }
  /**
   * F10: cheap per-paragraph path — follow pins update in place (srcdoc only
   * when the HTML hash changed) and candidate rows merely hide/show. No row or
   * iframe browsing contexts are created here.
   */
  private refresh(): void {
    this.syncFollowPins();
    this.applyCursorVisibility();
    this.renderPins();
  }
  private syncFollowPins(): void {
    const visible = this.candidates.filter((card) => card.paragraphIndex <= this.cursor);
    for (const pin of this.pins) {
      if (!pin.follow || !this.turn) continue;
      const latest = visible.filter((card) => card.followKey === pin.follow).at(-1);
      if (!latest && (pin.fingerprint || this.frames.has(pin.key))) {
        pin.fingerprint = "";
        this.removePinNode(pin.key);
      }
      if (!latest) continue;
      const nextHash = panelHash(latest.html);
      pin.card = latest; pin.message = this.turn.messageId; pin.fingerprint = this.turn.sourceFingerprint;
      const frame = this.frames.get(pin.key);
      if (!frame) {
        // The pin was retired to a waiting placeholder (or never rendered):
        // the fresh follow target makes it valid again, so force the trailing
        // renderPins pass to build its iframe instead of leaving it waiting.
        this.removePinNode(pin.key);
        continue;
      }
      if (frame.htmlHash === nextHash) continue;
      // Same pin, new content: swap the document in place. The iframe element
      // (and therefore its position, focus and browsing history) survives.
      frame.iframe.srcdoc = panelDocument(latest.html, frame.remote);
      frame.htmlHash = nextHash;
      frame.iframe.title = latest.title;
      this.nodes.get(pin.key)?.setAttribute("aria-label", latest.title);
    }
  }
  private applyCursorVisibility(): void {
    let visibleCount = 0;
    for (const card of this.candidates) {
      const visible = card.paragraphIndex <= this.cursor;
      if (visible) visibleCount += 1;
      const row = this.candidateRows.get(card.id);
      if (row) row.hidden = !visible;
    }
    this.launcher.textContent = `Panels${visibleCount ? ` · ${visibleCount}` : ""}`;
  }
  /**
   * F10: rebuild the drawer lists only when their content actually changes
   * (new turn, rule run, capture, bridge event or rule removal). Rows remember
   * their card so the per-cursor refresh never touches this DOM.
   */
  private renderLists(): void {
    this.list.replaceChildren();
    this.candidateRows.clear();
    if (!this.candidates.some((card) => card.paragraphIndex <= this.cursor)) {
      const p = document.createElement("p");
      p.textContent = this.candidates.length
        ? "No cards have appeared up to this reading position yet. Continue reading to reveal more."
        : "No cards to pin yet. Keep reading: supported cards appear here when you reach them in a new reply. Not every reply contains a card, and older saved replies may not have any available.";
      this.list.append(p);
    }
    for (const card of this.candidates) {
      const row = document.createElement("div"); row.className = "candidate";
      row.hidden = card.paragraphIndex > this.cursor;
      const label = document.createElement("strong"); label.textContent = card.title;
      row.append(label, this.button("Pin this card", () => this.pin(card, false)));
      if (card.followKey) row.append(this.button("Keep it updated", () => this.pin(card, true)));
      this.list.append(row);
      this.candidateRows.set(card.id, row);
    }
    this.ruleList.replaceChildren();
    this.ruleRows.clear();
    for (const rule of this.rules) {
      const row = document.createElement("div"); row.className = "candidate";
      const enabled = rule.enabled !== false;
      const label = document.createElement("span"); label.textContent = `Rule: ${rule.title}${enabled ? "" : " (off)"} `;
      const toggleBtn = this.button(enabled ? "Disable" : "Enable", () => {
        rule.enabled = !enabled;
        if (!rule.enabled) {
          this.candidates = this.candidates.filter((c) => !c.id.startsWith(`rule:${rule.id}:`));
        }
        this.epoch++; this.save(); void this.runRules(); this.renderLists(); this.refresh();
      });
      const editBtn = this.button("Edit", () => {
        if (!this.ruleFormRefs) return;
        this.editingRuleId = rule.id;
        this.ruleFormRefs.title.value = rule.title;
        this.ruleFormRefs.pattern.value = rule.pattern;
        this.ruleFormRefs.flags.value = rule.flags;
        this.ruleFormRefs.template.value = rule.template;
        this.ruleFormRefs.details.open = true;
        this.ruleFormRefs.title.focus();
      });
      const removeBtn = this.button("Remove rule", () => {
        this.rules = this.rules.filter((r) => r.id !== rule.id);
        this.candidates = this.candidates.filter((c) => !c.id.startsWith(`rule:${rule.id}:`));
        if (this.editingRuleId === rule.id) this.editingRuleId = "";
        this.epoch++;
        for (const pin of this.pins) if (pin.follow === `rule:${rule.id}`) { pin.fingerprint = ""; this.removePinNode(pin.key); }
        this.save(); this.renderLists(); this.refresh();
      });
      row.append(label, toggleBtn, editBtn, removeBtn);
      this.ruleList.append(row);
      this.ruleRows.set(rule.id, row);
    }
  }
  private pin(card: PanelArtifact, follow: boolean): void {
    if (!this.turn) { this.error("Open an assistant turn before pinning a card."); return; }
    const key = follow ? `follow:${card.followKey}` : `snapshot:${this.turn.messageId}:${panelHash(card.html)}`;
    if (this.pins.some((p) => p.key === key)) { this.error("That card is already pinned."); return; }
    if (this.pins.length >= MAX_PANELS) { this.error("Unpin a card before adding another. The limit is 12."); return; }
    try { panelDocument(card.html); } catch (e) { this.error(e); return; }
    this.pins.push({ key, follow: follow ? card.followKey ?? null : null, card, message: this.turn.messageId, fingerprint: this.turn.sourceFingerprint, x: this.pins.length % 2, y: Math.min(.8, Math.floor(this.pins.length / 2) * .12), width: 300, height: 320, collapsed: false, remote: false });
    this.renderPins(); this.save(); this.toggle(false);
  }

  private renderPins(): void {
    for (const key of this.nodes.keys()) if (!this.pins.some((p) => p.key === key)) this.removePinNode(key);
    for (const pin of this.pins) {
      if (this.nodes.has(pin.key)) continue;
      const node = document.createElement("section"); node.className = "pin"; node.setAttribute("aria-label", pin.card.title);
      node.onpointerdown = () => { for (const other of this.nodes.values()) other.style.zIndex = "1"; node.style.zIndex = "2"; };
      const bar = document.createElement("div"); bar.className = "bar";
      const handle = this.button(pin.card.title, () => {}); handle.className = "handle";
      handle.title = "Drag to move. Arrow keys move; Shift + arrows resize.";
      const collapse = this.button(pin.collapsed ? "+" : "−", () => { pin.collapsed = !pin.collapsed; collapse.textContent = pin.collapsed ? "+" : "−"; body.hidden = pin.collapsed; resize.hidden = pin.collapsed; this.layout(); this.save(); }); collapse.setAttribute("aria-label", "Collapse or expand panel");
      const unpin = this.button(PIN_ICON, () => { this.pins = this.pins.filter((p) => p !== pin); this.renderPins(); this.save(); }); unpin.setAttribute("aria-label", "Unpin panel"); unpin.title = "Unpin panel";
      bar.append(handle, collapse, unpin); node.append(bar);
      const body = document.createElement("div"); body.className = "body"; body.hidden = pin.collapsed;
      const state = document.createElement("div"); state.className = "state"; state.textContent = pin.follow ? "Following this source · updates appear when revealed" : "Saved snapshot · does not update"; body.append(state);
      const valid = !pin.follow || (pin.fingerprint === this.turn?.sourceFingerprint && pin.message === this.turn?.messageId);
      if (valid) {
        try {
          const frame = document.createElement("iframe"); frame.title = pin.card.title; frame.setAttribute("sandbox", ""); frame.referrerPolicy = "no-referrer"; frame.srcdoc = panelDocument(pin.card.html, pin.remote); body.append(frame);
          this.frames.set(pin.key, { iframe: frame, htmlHash: panelHash(pin.card.html), remote: pin.remote });
          const remoteLabel = document.createElement("label"); remoteLabel.className = "remote";
          const remote = document.createElement("input"); remote.type = "checkbox"; remote.checked = pin.remote;
          remote.onchange = () => {
            pin.remote = remote.checked;
            frame.srcdoc = panelDocument(pin.card.html, pin.remote);
            const registered = this.frames.get(pin.key);
            if (registered) registered.remote = pin.remote;
          };
          remoteLabel.append(remote, " Allow remote images/fonts (contacts third-party sites)"); body.append(remoteLabel);
        } catch (error) { const p = document.createElement("p"); p.textContent = String(error); body.append(p); }
      } else { const p = document.createElement("p"); p.className = "waiting"; p.textContent = "Waiting for this source in the current turn. Previous-turn values are hidden."; body.append(p); }
      const resize = this.button("◢", () => {}); resize.className = "resize"; resize.setAttribute("aria-label", "Resize panel with arrow keys or drag"); resize.hidden = pin.collapsed;
      node.append(body, resize); this.root.append(node); this.nodes.set(pin.key, node);
      this.drag(handle, pin, false); this.drag(resize, pin, true);
    }
    this.layout();
  }
  private rebuild(pin: Pin): void { this.removePinNode(pin.key); this.renderPins(); }
  private layout(): void {
    const rect = this.host.getBoundingClientRect(); const box = { width: this.host.clientWidth || rect.width, height: this.host.clientHeight || rect.height };
    for (const pin of this.pins) {
      const node = this.nodes.get(pin.key); if (!node) continue;
      const width = Math.min(Math.max(180, pin.width), Math.max(0, box.width - 24));
      const height = pin.collapsed ? 46 : Math.min(Math.max(140, pin.height), Math.max(0, box.height - 80));
      Object.assign(node.style, { width: `${width}px`, height: `${height}px`, left: `${12 + clampPanel(pin.x, 1) * Math.max(0, box.width - width - 24)}px`, top: `${64 + clampPanel(pin.y, 1) * Math.max(0, box.height - height - 80)}px` });
    }
  }
  private drag(handle: HTMLButtonElement, pin: Pin, resizing: boolean): void {
    const move = (dx: number, dy: number, resize: boolean) => {
      const rect = this.host.getBoundingClientRect(); const box = { width: this.host.clientWidth || rect.width, height: this.host.clientHeight || rect.height }; const scale = rect.width > 0 && this.host.clientWidth > 0 ? this.host.clientWidth / rect.width : 1; dx *= scale; dy *= scale; const bw = box.width, bh = box.height; if (resize) { pin.width = Math.max(180, Math.min(bw - 24, pin.width + dx)); pin.height = Math.max(140, Math.min(bh - 80, pin.height + dy)); } else { pin.x = clampPanel(pin.x + dx / Math.max(1, bw - Math.min(pin.width, bw - 24) - 24), 1); pin.y = clampPanel(pin.y + dy / Math.max(1, bh - (pin.collapsed ? 46 : Math.min(pin.height, bh - 80)) - 80), 1); } return this.layout();



    };
    handle.onkeydown = (event) => {
      const delta: Record<string, [number, number]> = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };
      const d = delta[event.key]; if (!d) return; event.preventDefault(); move(d[0], d[1], resizing || event.shiftKey); this.save();
    };
    handle.onpointerdown = (event) => {
      if (event.button !== 0) return; event.preventDefault(); handle.setPointerCapture(event.pointerId);
      let x = event.clientX, y = event.clientY;
      handle.onpointermove = (e) => { move(e.clientX - x, e.clientY - y, resizing); x = e.clientX; y = e.clientY; };
      const done = () => { handle.onpointermove = null; this.save(); };
      handle.onpointerup = done; handle.onpointercancel = done; handle.onlostpointercapture = done;
    };
  }

  private importForm(): HTMLElement {
    const details = document.createElement("details"); const summary = document.createElement("summary"); summary.textContent = "Paste rendered HTML or SVG";
    const text = document.createElement("textarea"); text.setAttribute("aria-label", "Rendered HTML or SVG"); text.maxLength = 100_000;
    const help = document.createElement("p"); help.textContent = "Use rendered markup, not a template with host macros. Scripts and navigation are disabled. Remote assets start blocked.";
    details.append(summary, help, text, this.button("Pin pasted card", () => this.pin({ id: `paste:${panelHash(text.value)}`, title: "Imported card", html: text.value, paragraphIndex: 0 }, false)));
    return details;
  }
  private ruleForm(): HTMLElement {
    const details = document.createElement("details"); const summary = document.createElement("summary"); summary.textContent = "Add status template rule";
    const help = document.createElement("p"); help.textContent = "Rules create panels from this chat's source text (first 200,000 characters). They do not hide dialogue or exclude image planning. Use Ignored tags for that. Matches appear at the end of the turn to avoid spoilers. Language and other host macros are resolved without committing variable changes. Multiple matches are snapshots; use a more specific pattern to follow one entity.";
    const field = <T extends HTMLInputElement | HTMLTextAreaElement>(label: string, multiline = false): T => { const wrapper = document.createElement("label"); wrapper.textContent = label; const input = document.createElement(multiline ? "textarea" : "input") as T; wrapper.append(input); details.append(wrapper); return input; };
    details.append(summary, help);
    const title = field<HTMLInputElement>("Rule name");
    const pattern = field<HTMLTextAreaElement>("Regex pattern (without / delimiters)", true);
    const flags = field<HTMLInputElement>("Flags"); flags.value = "gi";
    const template = field<HTMLTextAreaElement>("HTML replacement ($1, $2, ... $36)", true);
    this.ruleFormRefs = { details, title, pattern, flags, template };
    const actions = document.createElement("div"); actions.className = "row";
    actions.append(
      this.button("Test rule", async () => {
        if (!this.turn) { this.error("Open an assistant turn before testing a panel rule."); return; }
        if (!pattern.value || !template.value) { this.error("Fill in the pattern and HTML replacement to test."); return; }
        try {
          let resolvedTemplate = template.value;
          if (resolvedTemplate.includes("{{")) {
            if (!this.onResolveTemplate) throw new Error("Host macro resolution is unavailable. Paste rendered HTML instead.");
            resolvedTemplate = await this.onResolveTemplate(resolvedTemplate);
          }
          const testRule: PanelRule = { id: "test", title: title.value.trim() || "Test rule", pattern: pattern.value, flags: flags.value, template: resolvedTemplate };
          const cards = await renderPanelRule(this.turn.panelSource ?? this.turn.paragraphs.join("\n\n"), testRule, Math.max(0, this.turn.paragraphs.length - 1));
          this.error(cards.length ? `Test matched ${cards.length} card(s). Ready to save.` : "Test ran cleanly with 0 matches in this turn.");
        } catch (error) { this.error(error); }
      }),
      this.button("Save and test rule", () => {
        if (!this.turn) { this.error("Open an assistant turn before saving a panel rule."); return; }
        if (!title.value.trim() || !pattern.value || !template.value) { this.error("Fill in the rule name, pattern, and HTML replacement."); return; }
        const existingIdx = this.editingRuleId ? this.rules.findIndex((r) => r.id === this.editingRuleId) : -1;
        if (existingIdx < 0 && this.rules.length >= 12) { this.error("Remove a rule before adding another. The limit is 12."); return; }
        const rule: PanelRule = {
          id: existingIdx >= 0 ? this.editingRuleId : createUiId(),
          title: title.value.trim().slice(0, 120),
          pattern: pattern.value,
          flags: flags.value,
          template: template.value,
          enabled: existingIdx >= 0 ? this.rules[existingIdx]!.enabled !== false : true,
        };
        if (existingIdx >= 0) this.rules[existingIdx] = rule;
        else this.rules.push(rule);
        this.editingRuleId = "";
        this.epoch++; this.save(); void this.runRules();
      }),
    );
    details.append(actions);
    return details;
  }
  private async runRules(): Promise<void> {
    const turn = this.turn; if (!turn) return;
    const epoch = this.epoch;
    const notices: string[] = [];
    for (const rule of this.rules) {
      if (rule.enabled === false) continue;
      try {
        let resolvedRule = rule;
        if (rule.template.includes("{{")) {
          if (!this.onResolveTemplate) throw new Error("Host macro resolution is unavailable. Paste rendered HTML instead.");
          resolvedRule = { ...rule, template: await this.onResolveTemplate(rule.template) };
          if (this.dead || epoch !== this.epoch) return;
        }
        const cards = await renderPanelRule(turn.panelSource ?? turn.paragraphs.join("\n\n"), resolvedRule, Math.max(0, turn.paragraphs.length - 1));
        if (this.dead || epoch !== this.epoch) return;
        this.candidates = this.candidates.filter((c) => !c.id.startsWith(`rule:${rule.id}:`));
        this.candidates.push(...cards);
        if (!cards.length) notices.push(`No match for rule "${rule.title}" in this turn.`);
      } catch (error) {
        if (epoch === this.epoch && !this.dead) notices.push(error instanceof Error ? error.message : String(error));
      }
    }
    if (epoch === this.epoch && !this.dead) {
      if (notices.length) this.error(notices.join("\n"));
      this.renderLists(); this.refresh();
    }
  }
  private capture(): void {
    const cards = this.onCapture?.() ?? [];
    if (!cards.length) { this.error("No mounted SimTracker card found. Capture before opening VN, use pasted HTML, or install a compatible live export bridge. Snapshot capture cannot follow updates."); return; }
    this.candidates = this.candidates.filter((c) => !c.id.startsWith("capture:"));
    for (const card of cards.slice(0, 12)) this.candidates.push({ id: `capture:${panelHash(card.html)}`, title: `${card.title} · snapshot`, html: card.html, paragraphIndex: this.cursor });
    this.renderLists(); this.refresh();
  }
  private requestBridge(): void {
    const turn = this.turn; if (!turn) return;
    this.epoch++;
    void this.runRules();
    window.dispatchEvent(new CustomEvent("vn-panel-request-v1", { detail: { version: 1, chatId: turn.chatId, messageId: turn.messageId, swipeId: turn.swipeId, sourceFingerprint: turn.sourceFingerprint } }));
  }
  private receiveBridge = (event: Event): void => {
    // Explicit versioned companion contract. Never treat arbitrary window messages as cards.
    const data = (event as CustomEvent).detail;
    const turn = this.turn;
    if (!turn || !data || data.version !== 1 || !BRIDGE_PROVIDERS.has(data.provider) || data.chatId !== turn.chatId || data.messageId !== turn.messageId || data.sourceFingerprint !== turn.sourceFingerprint || data.swipeId !== turn.swipeId) return;
    if (typeof data.cardId !== "string" || data.cardId.length > 100 || !Number.isSafeInteger(data.revision) || data.revision < 0) return;
    const key = `${data.provider}:${data.cardId}`;
    if (!this.bridgeRevision.has(key) && this.bridgeRevision.size >= MAX_PANELS) return;
    if (data.revision <= (this.bridgeRevision.get(key) ?? -1)) return;
    if (data.status !== "removed" && data.status !== "ready") return;
    const parsed = PanelArtifactSchema.safeParse({ id: key, title: data.title, html: data.html, paragraphIndex: Math.max(0, turn.paragraphs.length - 1), followKey: key });
    if (data.status === "ready" && !parsed.success) return;
    this.bridgeRevision.set(key, data.revision);
    this.candidates = this.candidates.filter((c) => c.followKey !== key);
    if (data.status === "ready" && parsed.success) this.candidates.push(parsed.data);
    else for (const pin of this.pins) if (pin.follow === key) { pin.fingerprint = ""; this.removePinNode(pin.key); }
    this.renderLists(); this.refresh();
  };
  destroy(): void { this.dead = true; this.epoch++; this.observer.disconnect(); window.removeEventListener("vn-panel-export-v1", this.receiveBridge); this.host.remove(); }
}
