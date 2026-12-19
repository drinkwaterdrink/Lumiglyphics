import { THEME_PRESET_IDS, type VisualNovelConfig, type VisualNovelThemePreset } from "../../config.js";
import { normalizeReaderPreferences } from "../../shared/reader-preferences.js";
import { trapFocusWithin } from "../image-review/focus-trap.js";
import { THEME_PALETTE_SPECS, VN_SHELL_PRESET_TOKENS_CSS } from "../theme/palette-tokens.js";

export type QuickTunerDrawerOptions = {
  mount: HTMLElement;
  onPatch: (patch: Partial<VisualNovelConfig>) => void;
  onSwitchToDirector?: () => void;
  onCinemaLetterbox?: (enabled: boolean) => void;
};

const PRESET_SHORT_LABELS: Record<VisualNovelThemePreset, string> = {
  lumiverse: "Lumiverse",
  "vaporwave-plaza": "Vaporwave",
  "boxed-console": "Boxed",
  "paper-novel": "Paper Novel",
  "midnight-noir": "Noir",
  "yamaku-classic": "Yamaku",
  "literature-club": "Literature",
  "astral-glass": "Astral Glass",
  "neon-rain": "Neon Rain",
  "obsidian-reliquary": "Obsidian",
  "sumi-scroll": "Sumi Scroll",
  "cobalt-blueprint": "Blueprint",
  "botanical-herbarium": "Herbarium",
  "velvet-opera": "Velvet Opera",
};

const PRESET_SWATCH_COLORS = Object.fromEntries(
  THEME_PRESET_IDS.map((id) => [id, THEME_PALETTE_SPECS[id].accent]),
) as Record<VisualNovelThemePreset, string>;

const TUNER_CSS = `
${VN_SHELL_PRESET_TOKENS_CSS}
:host {
  position: absolute;
  inset: 0;
  z-index: 92;
  pointer-events: none;
  font: 13px/1.4 var(--vn-shell-family, system-ui, -apple-system, sans-serif);
  color: var(--vn-shell-text, #f4f7ee);
}
:host(:not([data-open="true"])) {
  display: none !important;
}
.tuner-backdrop {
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
.tuner-sheet {
  width: min(460px, 100%);
  max-height: 76dvh;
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
  gap: 12px;
}
.tuner-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tuner-title {
  font-size: 12px;
  font-weight: 750;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--vn-shell-accent, #dcebad);
}
.tuner-close {
  min-width: 44px;
  min-height: 44px;
  border-radius: 999px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.16));
  background: var(--vn-shell-button, rgba(255, 255, 255, 0.08));
  color: var(--vn-shell-text, #f4f7ee);
  font-size: 18px;
  cursor: pointer;
}
.tuner-presets {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  gap: 6px;
  max-height: 152px;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 2px 2px 4px;
  scrollbar-width: thin;
}
.sheet-tabs {
  flex: 0 0 auto;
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
.tuner-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  min-height: 36px;
  min-width: 0;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.18));
  background: var(--vn-shell-field, rgba(255, 255, 255, 0.06));
  color: var(--vn-shell-text, #f4f7ee);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.tuner-swatch {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex: none;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.35));
}
button:focus-visible,
input:focus-visible {
  outline: 2px solid var(--vn-shell-accent, #dcebad);
  outline-offset: 2px;
}
.tuner-pill[aria-pressed="true"] {
  background: var(--vn-shell-accent, #dcebad);
  color: var(--vn-shell-accent-contrast, #0d1f17);
  border-color: transparent;
  font-weight: 750;
}
.tuner-field {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.tuner-field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 600;
}
.tuner-field-val {
  color: var(--vn-shell-accent, #dcebad);
  font-variant-numeric: tabular-nums;
}
input[type="range"] {
  width: 100%;
  min-height: 36px;
  accent-color: var(--vn-shell-accent, #dcebad);
}
.tuner-toggle {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  padding: 0 2px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.tuner-toggle input {
  width: 20px;
  height: 20px;
  accent-color: var(--vn-shell-accent, #dcebad);
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;

/**
 * Live Quick-Appearance & Audio Tuner Drawer (#14):
 * Slides over the live Reader View for instant preset, opacity, Chromatic Rim,
 * text scale, and ambience/TTS volume adjustments.
 */
export class QuickTunerDrawer {
  private readonly host: HTMLElement;
  private readonly shadow: ShadowRoot;
  private readonly closeBtn: HTMLButtonElement;
  private readonly presetButtons = new Map<VisualNovelThemePreset, HTMLButtonElement>();
  private readonly opacityInput: HTMLInputElement;
  private readonly opacityVal: HTMLElement;
  private readonly toolbarOpacityInput: HTMLInputElement;
  private readonly toolbarOpacityVal: HTMLElement;
  private readonly textScaleInput: HTMLInputElement;
  private readonly textScaleVal: HTMLElement;
  private readonly ambientInput: HTMLInputElement;
  private readonly ambientVal: HTMLElement;
  private readonly bgmInput: HTMLInputElement;
  private readonly bgmVal: HTMLElement;
  private readonly typewriterInput: HTMLInputElement;
  private readonly typewriterVal: HTMLElement;
  private readonly ttsInput: HTMLInputElement;
  private readonly ttsVal: HTMLElement;
  private readonly rimCheckbox: HTMLInputElement;
  private readonly letterboxCheckbox: HTMLInputElement;
  private readonly memoryCheckbox: HTMLInputElement;
  private openState = false;
  private opener: HTMLElement | null = null;
  private config: VisualNovelConfig | null = null;

  constructor(private readonly options: QuickTunerDrawerOptions) {
    this.host = document.createElement("div");
    this.host.dataset.vnQuickTuner = "";
    this.host.dataset.open = "false";
    this.host.style.display = "none";
    this.shadow = this.host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = TUNER_CSS;

    const backdrop = document.createElement("div");
    backdrop.className = "tuner-backdrop";
    backdrop.addEventListener("click", (event) => {
      event.stopPropagation();
      if (event.target === backdrop) this.close();
    });

    const sheet = document.createElement("div");
    sheet.className = "tuner-sheet";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-label", "Quick Look and Audio Tuner");
    sheet.addEventListener("click", (event) => event.stopPropagation());
    sheet.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") {
        event.preventDefault();
        this.close();
        return;
      }
      trapFocusWithin(sheet, event, this.shadow.activeElement);
    });

    const head = document.createElement("div");
    head.className = "tuner-head";
    const title = document.createElement("span");
    title.className = "tuner-title";
    title.textContent = "Scene & Look";
    this.closeBtn = document.createElement("button");
    this.closeBtn.type = "button";
    this.closeBtn.className = "tuner-close";
    this.closeBtn.setAttribute("aria-label", "Close Quick Tuner");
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
    lookTab.setAttribute("aria-selected", "true");
    lookTab.textContent = "Look & Audio";
    const steerTab = document.createElement("button");
    steerTab.type = "button";
    steerTab.className = "sheet-tab";
    steerTab.setAttribute("role", "tab");
    steerTab.setAttribute("aria-selected", "false");
    steerTab.textContent = "Steer Scene";
    steerTab.hidden = !this.options.onSwitchToDirector;
    steerTab.addEventListener("click", () => {
      this.close();
      this.options.onSwitchToDirector?.();
    });
    tabs.append(lookTab, steerTab);

    const presetsWrap = document.createElement("div");
    presetsWrap.className = "tuner-presets";
    presetsWrap.setAttribute("role", "group");
    presetsWrap.setAttribute("aria-label", "Theme preset");
    for (const id of THEME_PRESET_IDS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tuner-pill";
      btn.dataset.tunerPreset = id;
      const swatch = document.createElement("span");
      swatch.className = "tuner-swatch";
      swatch.setAttribute("aria-hidden", "true");
      swatch.style.background = PRESET_SWATCH_COLORS[id];
      btn.append(swatch, document.createTextNode(PRESET_SHORT_LABELS[id]));
      btn.setAttribute("aria-pressed", "false");
      btn.addEventListener("click", () => {
        if (!this.config) return;
        this.config = { ...this.config, themePreset: id };
        this.syncUi();
        this.options.onPatch({ themePreset: id });
      });
      this.presetButtons.set(id, btn);
      presetsWrap.appendChild(btn);
    }

    const makeRange = (labelText: string, min: number, max: number, step: number, name: string) => {
      const wrap = document.createElement("label");
      wrap.className = "tuner-field";
      const row = document.createElement("div");
      row.className = "tuner-field-row";
      const lbl = document.createElement("span");
      lbl.textContent = labelText;
      const val = document.createElement("span");
      val.className = "tuner-field-val";
      row.append(lbl, val);
      const input = document.createElement("input");
      input.type = "range";
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.dataset.tunerRange = name;
      wrap.append(row, input);
      return { wrap, input, val };
    };

    const op = makeRange("Glass Opacity", 0, 1, 0.05, "opacity");
    this.opacityInput = op.input;
    this.opacityVal = op.val;
    this.opacityInput.addEventListener("input", () => {
      if (!this.config) return;
      const v = Number(this.opacityInput.value);
      this.opacityVal.textContent = `${Math.round(v * 100)}%`;
      const nextPrefs = normalizeReaderPreferences({ ...this.config.readerPreferences, backgroundOpacity: v });
      this.config = { ...this.config, readerPreferences: nextPrefs };
      this.options.onPatch({ readerPreferences: nextPrefs });
    });

    const top = makeRange("Toolbar Opacity", 0, 1, 0.05, "toolbarOpacity");
    this.toolbarOpacityInput = top.input;
    this.toolbarOpacityVal = top.val;
    this.toolbarOpacityInput.addEventListener("input", () => {
      if (!this.config) return;
      const v = Number(this.toolbarOpacityInput.value);
      this.toolbarOpacityVal.textContent = `${Math.round(v * 100)}%`;
      const nextPrefs = normalizeReaderPreferences({ ...this.config.readerPreferences, toolbarOpacity: v });
      this.config = { ...this.config, readerPreferences: nextPrefs };
      this.options.onPatch({ readerPreferences: nextPrefs });
    });

    const ts = makeRange("Text Scale", 0.8, 1.6, 0.05, "textScale");
    this.textScaleInput = ts.input;
    this.textScaleVal = ts.val;
    this.textScaleInput.addEventListener("input", () => {
      if (!this.config) return;
      const v = Number(this.textScaleInput.value);
      this.textScaleVal.textContent = `${Math.round(v * 100)}%`;
      this.config = { ...this.config, textScale: v };
      this.options.onPatch({ textScale: v });
    });

    const bgm = makeRange("BGM Volume", 0, 1, 0.05, "bgmVolume");
    this.bgmInput = bgm.input;
    this.bgmVal = bgm.val;
    this.bgmInput.addEventListener("input", () => {
      if (!this.config) return;
      const v = Number(this.bgmInput.value);
      this.bgmVal.textContent = `${Math.round(v * 100)}%`;
      this.config = { ...this.config, bgmVolume: v };
      this.options.onPatch({ bgmVolume: v });
    });

    const amb = makeRange("Ambience Volume", 0, 1, 0.05, "ambientVolume");
    this.ambientInput = amb.input;
    this.ambientVal = amb.val;
    this.ambientInput.addEventListener("input", () => {
      if (!this.config) return;
      const v = Number(this.ambientInput.value);
      this.ambientVal.textContent = `${Math.round(v * 100)}%`;
      this.config = { ...this.config, ambientVolume: v };
      this.options.onPatch({ ambientVolume: v });
    });

    const tw = makeRange("Typewriter Volume", 0, 1, 0.05, "typewriterVolume");
    this.typewriterInput = tw.input;
    this.typewriterVal = tw.val;
    this.typewriterInput.addEventListener("input", () => {
      if (!this.config) return;
      const v = Number(this.typewriterInput.value);
      this.typewriterVal.textContent = `${Math.round(v * 100)}%`;
      const nextPrefs = normalizeReaderPreferences({ ...this.config.readerPreferences, typewriterVolume: v });
      this.config = { ...this.config, readerPreferences: nextPrefs };
      this.options.onPatch({ readerPreferences: nextPrefs });
    });

    const tts = makeRange("TTS Volume", 0, 1, 0.05, "ttsVolume");
    this.ttsInput = tts.input;
    this.ttsVal = tts.val;
    this.ttsInput.addEventListener("input", () => {
      if (!this.config) return;
      const v = Number(this.ttsInput.value);
      this.ttsVal.textContent = `${Math.round(v * 100)}%`;
      const nextSpeech = { ...this.config.speech, volume: v };
      this.config = { ...this.config, speech: nextSpeech };
      this.options.onPatch({ speech: nextSpeech });
    });

    const rimLabel = document.createElement("label");
    rimLabel.className = "tuner-toggle";
    const rimText = document.createElement("span");
    rimText.textContent = "Chromatic Rim (adaptive glass tint)";
    this.rimCheckbox = document.createElement("input");
    this.rimCheckbox.type = "checkbox";
    this.rimCheckbox.dataset.tunerRim = "";
    this.rimCheckbox.addEventListener("change", () => {
      if (!this.config) return;
      const nextPrefs = normalizeReaderPreferences({ ...this.config.readerPreferences, adaptiveTint: this.rimCheckbox.checked });
      this.config = { ...this.config, readerPreferences: nextPrefs };
      this.options.onPatch({ readerPreferences: nextPrefs });
    });
    rimLabel.append(rimText, this.rimCheckbox);

    const letterboxLabel = document.createElement("label");
    letterboxLabel.className = "tuner-toggle";
    const letterboxText = document.createElement("span");
    letterboxText.textContent = "Cinema letterbox (2.39:1 matte)";
    const letterboxCheckbox = document.createElement("input");
    letterboxCheckbox.type = "checkbox";
    letterboxCheckbox.dataset.tunerLetterbox = "";
    this.letterboxCheckbox = letterboxCheckbox;
    try { letterboxCheckbox.checked = globalThis.localStorage?.getItem("lumiglyphics.cinemaLetterbox") === "true"; } catch {}
    letterboxCheckbox.addEventListener("change", () => {
      try { globalThis.localStorage?.setItem("lumiglyphics.cinemaLetterbox", letterboxCheckbox.checked ? "true" : "false"); } catch {}
      this.options.onCinemaLetterbox?.(letterboxCheckbox.checked);
      if (this.config) {
        this.options.onPatch({
          readerPreferences: { ...this.config.readerPreferences, cinemaLetterbox: letterboxCheckbox.checked },
        });
      }
    });
    letterboxLabel.append(letterboxText, letterboxCheckbox);

    const memoryLabel = document.createElement("label");
    memoryLabel.className = "tuner-toggle";
    const memoryText = document.createElement("span");
    memoryText.textContent = "Remember look for this story";
    const memoryCheckbox = document.createElement("input");
    memoryCheckbox.type = "checkbox";
    memoryCheckbox.dataset.tunerStoryMemory = "";
    this.memoryCheckbox = memoryCheckbox;
    try { memoryCheckbox.checked = globalThis.localStorage?.getItem("lumiglyphics.rememberStoryTheme") !== "false"; } catch { memoryCheckbox.checked = true; }
    memoryCheckbox.addEventListener("change", () => {
      try { globalThis.localStorage?.setItem("lumiglyphics.rememberStoryTheme", memoryCheckbox.checked ? "true" : "false"); } catch {}
      if (this.config) {
        this.options.onPatch({
          readerPreferences: { ...this.config.readerPreferences, rememberStoryTheme: memoryCheckbox.checked },
        });
      }
    });
    memoryLabel.append(memoryText, memoryCheckbox);

    sheet.append(head, tabs, presetsWrap, op.wrap, top.wrap, ts.wrap, bgm.wrap, amb.wrap, tw.wrap, tts.wrap, rimLabel, letterboxLabel, memoryLabel);
    backdrop.appendChild(sheet);
    this.shadow.append(style, backdrop);
    options.mount.appendChild(this.host);
  }

  setConfig(config: VisualNovelConfig | null): void {
    this.config = config;
    if (config) {
      this.host.dataset.vnPreset = config.themePreset;
      this.syncUi();
    }
  }

  isOpen(): boolean {
    return this.openState;
  }

  getShadowRoot(): ShadowRoot {
    return this.shadow;
  }

  open(opener?: HTMLElement | null): void {
    this.opener = opener ?? null;
    this.openState = true;
    this.host.dataset.open = "true";
    this.host.style.display = "block";
    this.syncUi();
    this.closeBtn.focus?.({ preventScroll: true });
  }

  close(restoreFocus = true): void {
    if (!this.openState) return;
    this.openState = false;
    this.host.dataset.open = "false";
    this.host.style.display = "none";
    if (restoreFocus) {
      this.opener?.focus?.({ preventScroll: true });
    }
    this.opener = null;
  }

  destroy(): void {
    this.host.remove();
  }

  private syncUi(): void {
    const cfg = this.config;
    if (!cfg) return;
    this.host.dataset.vnPreset = cfg.themePreset;
    for (const [id, btn] of this.presetButtons.entries()) {
      btn.setAttribute("aria-pressed", id === cfg.themePreset ? "true" : "false");
    }
    const opacity = cfg.readerPreferences.backgroundOpacity ?? 0.9;
    this.opacityInput.value = String(opacity);
    this.opacityVal.textContent = `${Math.round(opacity * 100)}%`;

    const toolbarOpacity = cfg.readerPreferences.toolbarOpacity ?? 0.86;
    this.toolbarOpacityInput.value = String(toolbarOpacity);
    this.toolbarOpacityVal.textContent = `${Math.round(toolbarOpacity * 100)}%`;

    this.textScaleInput.value = String(cfg.textScale);
    this.textScaleVal.textContent = `${Math.round(cfg.textScale * 100)}%`;

    const bgmVol = cfg.bgmVolume ?? 0.5;
    this.bgmInput.value = String(bgmVol);
    this.bgmVal.textContent = `${Math.round(bgmVol * 100)}%`;

    this.ambientInput.value = String(cfg.ambientVolume);
    this.ambientVal.textContent = `${Math.round(cfg.ambientVolume * 100)}%`;

    const twVol = cfg.readerPreferences.typewriterVolume ?? 0.35;
    this.typewriterInput.value = String(twVol);
    this.typewriterVal.textContent = `${Math.round(twVol * 100)}%`;

    const ttsVol = cfg.speech?.volume ?? 1;
    this.ttsInput.value = String(ttsVol);
    this.ttsVal.textContent = `${Math.round(ttsVol * 100)}%`;

    this.rimCheckbox.checked = cfg.readerPreferences.adaptiveTint !== false;
    if (cfg.readerPreferences.cinemaLetterbox !== undefined) {
      this.letterboxCheckbox.checked = cfg.readerPreferences.cinemaLetterbox;
    }
    if (cfg.readerPreferences.rememberStoryTheme !== undefined) {
      this.memoryCheckbox.checked = cfg.readerPreferences.rememberStoryTheme;
    }
  }
}
