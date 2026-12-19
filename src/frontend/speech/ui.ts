import { effectiveCuePosition } from "../../shared/speech-direction.js";
import {audioProgressFraction,type SpeechPlaybackProgress} from './read-along.js';
import type { SpeechDeliveryReadout, SpeechStatus, SpeechTagMarker } from "./controller.js";
import type { SpeechSettings } from "../../speech-config.js";
import { VN_SHELL_PRESET_TOKENS_CSS } from "../theme/palette-tokens.js";

/**
 * Minimal speech dock: Play/Pause + Stop + a truthful status line for the
 * current assistant paragraph. Mounted by the host controller into the overlay
 * root as its own element (no VnStage changes), shown only while the overlay is
 * active AND speech is enabled. Errors/blocked autoplay are displayed here and
 * never thrown into the reading flow.
 */
export type SpeechDockSetupState = {
  settings: SpeechSettings;
  hasVoiceProfile: boolean;
};

export type SpeechDockOptions = {
  mount: HTMLElement;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onEnableAndPlay?: () => void;
  onSpeedChange?: (rate: number) => void;
  onSpeechTag?: (marker: SpeechTagMarker | undefined) => void;
  onSetupSceneDirected?: () => void;
  onAudition?: (mode: "plain" | "directed") => void;
};

const DOCK_CSS = `
${VN_SHELL_PRESET_TOKENS_CSS}
.tts-delivery { margin-top: 8px; font-size: 12px; overflow-wrap: anywhere; }
.tts-delivery summary { display: list-item; padding: 10px 0; min-height: 44px; box-sizing: border-box; cursor: pointer; }
.tts-delivery p { margin: 2px 0 6px; }
.tts-prereq { display: grid; gap: 6px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--vn-shell-border, rgba(220, 238, 173, 0.28)); background: var(--vn-shell-field, rgba(255, 255, 255, 0.05)); font-size: 12px; }
.tts-prereq[hidden] { display: none; }
.tts-prereq-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.tts-prereq-actions button { flex: 1 1 auto; min-height: 44px; padding: 6px 10px; font-size: 11.5px; border-radius: 10px; }
:host {
  position: absolute;
  top: calc(58px + env(safe-area-inset-top, 0px));
  right: max(12px, env(safe-area-inset-right, 0px));
  z-index: 85;
  width: min(310px, calc(100vw - 24px));
  font: 13px/1.4 var(--vn-shell-family, var(--lumiverse-font-family, system-ui, -apple-system, sans-serif));
  pointer-events: none;
}
:host(:not([data-open="true"])) {
  display: none !important;
}
[data-dock] {
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: min(480px, 75dvh);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px 14px;
  border-radius: min(var(--vn-shell-radius, 16px), 16px);
  border: 1px solid var(--vn-shell-border, var(--aperture-border, rgba(220, 238, 173, 0.28)));
  background: var(--vn-shell-surface-gradient, var(--vn-shell-panel, var(--aperture-surface-strong, rgba(11, 22, 18, 0.94))));
  color: var(--vn-shell-text, var(--aperture-text, #f4f7ee));
  font-family: var(--vn-shell-family, inherit);
  box-shadow: var(--vn-shell-shadow, 0 14px 36px rgba(0, 0, 0, 0.55));
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  margin-top: 6px;
  animation: tts-pop 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes tts-pop {
  from { opacity: 0; transform: scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.tts-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tts-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--vn-shell-accent, var(--aperture-accent, #dcebad));
}
.tts-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--vn-shell-accent, #dcebad) 40%, transparent);
}
:host([data-playing="true"]) .tts-dot {
  background: var(--vn-shell-accent, var(--aperture-accent, #dcebad));
  box-shadow: 0 0 8px var(--vn-shell-accent, var(--aperture-accent, #dcebad));
}
.tts-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  min-width: 44px;
  padding: 0 14px;
  flex: 1 1 auto;
  border-radius: var(--vn-shell-radius, 999px);
  border: 1px solid var(--vn-shell-border, rgba(220, 238, 173, 0.28));
  background: var(--vn-shell-button, rgba(220, 238, 173, 0.12));
  color: var(--vn-shell-text, var(--aperture-text, #f4f7ee));
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
}
button[data-tts-primary] {
  background: var(--vn-shell-accent, var(--aperture-accent, #dcebad));
  color: var(--vn-shell-accent-contrast, var(--aperture-accent-fg, #0d1f17));
  border-color: transparent;
  font-weight: 750;
}
button[data-tts-icon] {
  flex: 0 0 44px;
  min-width: 44px;
  width: 44px;
  height: 44px;
  min-height: 44px;
  padding: 0;
  background: var(--vn-shell-field, rgba(255, 255, 255, 0.06));
  border-color: var(--vn-shell-border, rgba(255, 255, 255, 0.14));
}
button[data-speech-close] {
  flex: 0 0 44px;
  min-width: 44px;
  width: 44px;
  height: 44px;
  min-height: 44px;
  padding: 0;
  font-size: 15px;
  background: transparent;
  border-color: transparent;
  color: var(--vn-shell-muted, rgba(244, 247, 238, 0.68));
}
button:hover:not(:disabled) {
  border-color: var(--vn-shell-accent, var(--aperture-accent, #dcebad));
  filter: brightness(1.06);
}
button:active:not(:disabled) { transform: scale(0.95); }
button:focus-visible { outline: 2px solid var(--vn-shell-accent, var(--aperture-accent, #dcebad)); outline-offset: 2px; }
button:disabled { opacity: 0.42; cursor: default; }
[data-status] {
  font-size: 12px;
  line-height: 1.35;
  color: var(--vn-shell-muted, var(--aperture-muted, rgba(235, 242, 230, 0.78)));
  overflow-wrap: anywhere;
}
[data-status]:empty { display: none; }
[data-status][data-tone="error"] { color: var(--vn-shell-danger-ink, #ff9aa8); }
.tts-speed-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.tts-speed-label {
  font-size: 11px;
  font-weight: 650;
  color: var(--vn-shell-muted, var(--aperture-muted, rgba(235, 242, 230, 0.78)));
  margin-right: auto;
}
button[data-tts-speed] {
  flex: 0 0 auto;
  min-width: 44px;
  min-height: 44px;
  padding: 0 9px;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  border-radius: 999px;
  background: var(--vn-shell-field, rgba(255, 255, 255, 0.06));
  border-color: var(--vn-shell-border, rgba(255, 255, 255, 0.14));
}
button[data-tts-speed][aria-pressed="true"] {
  background: var(--vn-shell-accent, var(--aperture-accent, #dcebad));
  color: var(--vn-shell-accent-contrast, var(--aperture-accent-fg, #0d1f17));
  border-color: transparent;
  font-weight: 750;
}
@media (prefers-reduced-motion: reduce) {
  [data-dock] { animation: none; }
  button { transition: none; }
  button:active:not(:disabled) { transform: none; }
}`;

export class SpeechDock {
  private readonly host: HTMLElement;
  private readonly playButton: HTMLButtonElement;
  private readonly stopButton: HTMLButtonElement;
  private readonly settingsButton: HTMLButtonElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly statusEl: HTMLElement;
  private readonly progressWrap:HTMLElement;
  private readonly progressBar:HTMLProgressElement;
  private readonly progressLabel:HTMLElement;
  private readonly selectedCue: HTMLElement;
  private readonly sentCue: HTMLElement;
  private readonly auditionWrap: HTMLElement;
  private readonly auditionPlainBtn: HTMLButtonElement;
  private readonly auditionDirectedBtn: HTMLButtonElement;
  private readonly auditionScriptEl: HTMLElement;
  private readonly auditionNoteEl: HTMLElement;
  private readonly showTags: HTMLInputElement;
  private readonly profilePrereq: HTMLElement;
  private readonly profilePrereqText: HTMLElement;
  private readonly profilePrereqBtn: HTMLButtonElement;
  private readonly deliveryPrereq: HTMLElement;
  private readonly deliveryPrereqText: HTMLElement;
  private readonly deliveryPrereqLink: HTMLButtonElement;
  private readonly deliveryPrereqSetup: HTMLButtonElement;
  private deliveryPrereqField = "speech:delivery-mode";
  private marker: SpeechTagMarker | undefined;
  private enabled = false;
  private overlayActive = false;
  private playing = false;
  private speedButtons: HTMLButtonElement[] = [];
  private popoverOpen = false;
  private lastStatus: SpeechStatus = { kind: "off" };

  constructor(private readonly options: SpeechDockOptions) {
    this.host = document.createElement("div");
    this.host.className = "vn-speech-dock";
    this.host.dataset.vnSpeechDock = "";
    const shadow = this.host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = DOCK_CSS;
    const dock = document.createElement("div");
    dock.setAttribute("data-dock", "");
    dock.setAttribute("role", "group");
    dock.setAttribute("aria-label", "Paragraph speech");

    const head = document.createElement("div");
    head.className = "tts-head";
    const title = document.createElement("span");
    title.className = "tts-title";
    const dot = document.createElement("span");
    dot.className = "tts-dot";
    const titleLabel = document.createElement("span");
    titleLabel.textContent = "Voice Reader";
    title.append(dot, titleLabel);

    this.closeButton = document.createElement("button");
    this.closeButton.type = "button";
    this.closeButton.setAttribute("data-speech-close", "");
    this.closeButton.setAttribute("aria-label", "Close voice player");
    this.closeButton.title = "Close voice player";
    this.closeButton.textContent = "×";
    this.closeButton.addEventListener("click", () => {
      this.popoverOpen = false;
      this.sync();
    });
    head.append(title, this.closeButton);

    const controls = document.createElement("div");
    controls.className = "tts-controls";

    this.playButton = document.createElement("button");
    this.playButton.type = "button";
    this.playButton.setAttribute("data-tts-primary", "");
    this.playButton.addEventListener("click", () => {
      if (this.playing) {
        this.options.onPause();
      } else if (!this.enabled && this.options.onEnableAndPlay) {
        this.options.onEnableAndPlay();
      } else {
        this.options.onPlay();
      }
    });

    this.stopButton = document.createElement("button");
    this.stopButton.type = "button";
    this.stopButton.textContent = "■ Stop";
    this.stopButton.setAttribute("aria-label", "Stop speech");
    this.stopButton.addEventListener("click", () => this.options.onStop());

    this.settingsButton = document.createElement("button");
    this.settingsButton.type = "button";
    this.settingsButton.setAttribute("data-tts-icon", "");
    this.settingsButton.setAttribute("aria-label", "Voice settings");
    this.settingsButton.title = "Voice settings";
    this.settingsButton.textContent = "⚙";
    this.settingsButton.addEventListener("click", () => {
      this.popoverOpen = false;
      this.sync();
      this.host.dispatchEvent(new CustomEvent("lumiglyphics:open-voice-settings", {
        bubbles: true,
        composed: true,
        detail: { field: "speech:enable", reopenDock: true, focusSelector: "[data-tts-icon]" },
      }));
    });

    controls.append(this.playButton, this.stopButton, this.settingsButton);

    const speedRow = document.createElement("div");
    speedRow.className = "tts-speed-row";
    speedRow.setAttribute("role", "group");
    speedRow.setAttribute("aria-label", "Playback speed");
    const speedLabel = document.createElement("span");
    speedLabel.className = "tts-speed-label";
    speedLabel.textContent = "Speed";
    speedRow.appendChild(speedLabel);
    const speedRates = [0.85, 1, 1.15, 1.3, 1.5, 1.75, 2];
    const speedButtons: HTMLButtonElement[] = [];
    this.speedButtons = speedButtons;
    for (const rate of speedRates) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.ttsSpeed = String(rate);
      btn.setAttribute("aria-pressed", rate === 1 ? "true" : "false");
      btn.textContent = `${rate}×`;
      btn.addEventListener("click", () => {
        for (const other of speedButtons) {
          other.setAttribute("aria-pressed", other === btn ? "true" : "false");
        }
        this.options.onSpeedChange?.(rate);
      });
      speedButtons.push(btn);
      speedRow.appendChild(btn);
    }

    this.statusEl = document.createElement("span");
    this.statusEl.setAttribute("data-status", "");
    this.statusEl.setAttribute("role", "status");
    this.statusEl.setAttribute("aria-live", "polite");

    this.progressWrap=document.createElement('div');this.progressWrap.dataset.speechProgress='';this.progressWrap.setAttribute('aria-live','off');this.progressWrap.hidden=true;
    this.progressBar=document.createElement('progress');this.progressBar.max=1;this.progressBar.setAttribute('aria-label','Paragraph audio playback');this.progressBar.style.cssText='width:100%;height:6px;margin:8px 0;accent-color:var(--vn-shell-accent,#dcebad)';
    this.progressLabel=document.createElement('span');this.progressLabel.dataset.speechElapsed='';this.progressLabel.style.cssText='font-variant-numeric:tabular-nums;font-size:12px';
    const timing=document.createElement('small');timing.textContent='Paragraph tracking · word timing unavailable';timing.style.cssText='display:block;margin-top:4px;opacity:.8';
    this.progressWrap.append(this.progressLabel,this.progressBar,timing);
    this.profilePrereq = document.createElement("div");
    this.profilePrereq.className = "tts-prereq";
    this.profilePrereq.dataset.speechProfilePrereq = "";
    this.profilePrereq.hidden = true;
    this.profilePrereqText = document.createElement("span");
    const profileActions = document.createElement("div");
    profileActions.className = "tts-prereq-actions";
    this.profilePrereqBtn = document.createElement("button");
    this.profilePrereqBtn.type = "button";
    this.profilePrereqBtn.dataset.speechPrereqLink = "speech:narrator-profile";
    this.profilePrereqBtn.textContent = "Choose voice profile";
    this.profilePrereqBtn.addEventListener("click", () => {
      this.popoverOpen = false;
      this.sync();
      this.host.dispatchEvent(new CustomEvent("lumiglyphics:open-voice-settings", {
        bubbles: true,
        composed: true,
        detail: { field: "speech:narrator-profile", reopenDock: true, focusSelector: "[data-speech-prereq-link='speech:narrator-profile']" },
      }));
    });
    profileActions.append(this.profilePrereqBtn);
    this.profilePrereq.append(this.profilePrereqText, profileActions);

    const delivery = document.createElement("div");
    delivery.className = "tts-delivery";
    this.deliveryPrereq = document.createElement("div");
    this.deliveryPrereq.className = "tts-prereq";
    this.deliveryPrereq.dataset.speechPrerequisite = "";
    this.deliveryPrereq.hidden = true;
    this.deliveryPrereqText = document.createElement("span");
    const deliveryActions = document.createElement("div");
    deliveryActions.className = "tts-prereq-actions";
    this.deliveryPrereqLink = document.createElement("button");
    this.deliveryPrereqLink.type = "button";
    this.deliveryPrereqLink.dataset.speechDeliveryLink = "";
    this.deliveryPrereqLink.textContent = "Open setting";
    this.deliveryPrereqLink.addEventListener("click", () => {
      this.popoverOpen = false;
      this.sync();
      this.host.dispatchEvent(new CustomEvent("lumiglyphics:open-voice-settings", {
        bubbles: true,
        composed: true,
        detail: { field: this.deliveryPrereqField, reopenDock: true, focusSelector: "[data-speech-delivery-link]" },
      }));
    });
    this.deliveryPrereqSetup = document.createElement("button");
    this.deliveryPrereqSetup.type = "button";
    this.deliveryPrereqSetup.dataset.speechSetupSceneAware = "";
    this.deliveryPrereqSetup.textContent = "Set up scene-directed speech";
    this.deliveryPrereqSetup.hidden = true;
    this.deliveryPrereqSetup.addEventListener("click", () => {
      this.options.onSetupSceneDirected?.();
    });
    deliveryActions.append(this.deliveryPrereqLink, this.deliveryPrereqSetup);
    this.deliveryPrereq.append(this.deliveryPrereqText, deliveryActions);
    const toggle = document.createElement("label");
    this.showTags = document.createElement("input");
    this.showTags.type = "checkbox";
    try {
      this.showTags.checked = globalThis.localStorage?.getItem("lumiglyphics.speech.showTags") === "true";
    } catch {}
    toggle.append(this.showTags, " Show speech tags");
    const readout = document.createElement("div");
    readout.setAttribute("aria-live", "polite");
    this.selectedCue = document.createElement("p");
    this.sentCue = document.createElement("p");
    readout.append(this.selectedCue, this.sentCue);
    readout.hidden = !this.showTags.checked;
    this.auditionWrap = document.createElement("div");
    this.auditionWrap.dataset.ttsAudition = "";
    this.auditionWrap.hidden = true;
    const auditionBtns = document.createElement("div");
    auditionBtns.className = "tts-prereq-actions";
    this.auditionPlainBtn = document.createElement("button");
    this.auditionPlainBtn.type = "button";
    this.auditionPlainBtn.dataset.ttsAuditionPlain = "";
    this.auditionPlainBtn.textContent = "Play plain";
    this.auditionPlainBtn.onclick = () => this.options.onAudition?.("plain");
    this.auditionDirectedBtn = document.createElement("button");
    this.auditionDirectedBtn.type = "button";
    this.auditionDirectedBtn.dataset.ttsAuditionDirected = "";
    this.auditionDirectedBtn.textContent = "Play directed";
    this.auditionDirectedBtn.onclick = () => this.options.onAudition?.("directed");
    auditionBtns.append(this.auditionPlainBtn, this.auditionDirectedBtn);
    this.auditionScriptEl = document.createElement("small");
    this.auditionScriptEl.dataset.ttsScript = "";
    this.auditionScriptEl.style.cssText = "display:block;margin-top:4px;opacity:.9;overflow-wrap:anywhere;";
    this.auditionNoteEl = document.createElement("small");
    this.auditionNoteEl.dataset.ttsAuditionNote = "";
    this.auditionNoteEl.style.cssText = "display:block;margin-top:2px;opacity:.8;";
    this.auditionWrap.append(auditionBtns, this.auditionScriptEl, this.auditionNoteEl);
    this.showTags.onchange = () => {
      try {
        globalThis.localStorage?.setItem("lumiglyphics.speech.showTags", String(this.showTags.checked));
      } catch {}
      readout.hidden = !this.showTags.checked;
      this.options.onSpeechTag?.(this.showTags.checked ? this.marker : undefined);
    };
    delivery.append(this.deliveryPrereq, toggle, readout, this.auditionWrap);
    this.setDelivery({ sceneAware: false, selected: undefined, last: null });
    dock.addEventListener("click", (event) => event.stopPropagation());
    dock.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape" && this.popoverOpen) {
        this.popoverOpen = false;
        this.sync();
      } else if (event.key === "Tab" && this.popoverOpen) {
        const focusable = Array.from(
          dock.querySelectorAll<HTMLElement>('button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'),
        ).filter((el) => !el.hasAttribute("disabled") && !el.hidden && !el.closest("[hidden]"));
        if (focusable.length === 0) return;
        const active = (shadow.activeElement ?? document.activeElement) as HTMLElement | null;
        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        if (event.shiftKey) {
          if (active === first || !dock.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !dock.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    });
    dock.append(head, controls, speedRow, this.statusEl, this.profilePrereq, this.progressWrap, delivery);
    shadow.append(style, dock);
    this.setStatus({ kind: "off" });
    this.sync();
    this.host.addEventListener("lumiglyphics:speech-toggle", () => {
      this.overlayActive = true;
      this.popoverOpen = !this.popoverOpen;
      this.sync();
    });
    options.mount.appendChild(this.host);
  }

  togglePlay(): void {
    this.overlayActive = true;
    this.popoverOpen = !this.popoverOpen;
    this.sync();
  }

  openPopover(focusSelector?: string): void {
    this.overlayActive = true;
    this.popoverOpen = true;
    this.sync();
    if (focusSelector) {
      this.host.shadowRoot?.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
    } else {
      this.playButton.focus({ preventScroll: true });
    }
  }

  public setPlaybackRate(rate: number): void {
    const target = Number.isFinite(rate) ? rate : 1;
    for (const btn of this.speedButtons) {
      const btnRate = Number(btn.dataset.ttsSpeed);
      btn.setAttribute("aria-pressed", Math.abs(btnRate - target) < 0.01 ? "true" : "false");
    }
  }

  setSetupState({ settings, hasVoiceProfile }: SpeechDockSetupState): void {
    if (!hasVoiceProfile) {
      this.profilePrereq.hidden = false;
      this.profilePrereqText.textContent = "Needs setup · Choose a TTS voice profile";
    } else {
      this.profilePrereq.hidden = true;
      this.profilePrereqText.textContent = "";
    }

    if (settings.deliveryMode !== "gemini-audio-tags") {
      this.deliveryPrereq.hidden = false;
      this.deliveryPrereqText.textContent = "Needs setup · Select Gemini audio tags";
      this.deliveryPrereqField = "speech:delivery-mode";
      this.deliveryPrereqLink.textContent = "Open setting";
      this.deliveryPrereqSetup.hidden = !this.options.onSetupSceneDirected || Boolean(settings.deliveryTag.trim());
      this.deliveryPrereqSetup.title = "Enables Gemini audio tags and Scene-aware delivery";
      return;
    }
    if (settings.deliveryTag.trim()) {
      this.deliveryPrereq.hidden = false;
      this.deliveryPrereqText.textContent = "Clear the manual tag to let the Sidecar choose";
      this.deliveryPrereqField = "speech:delivery-tag";
      this.deliveryPrereqLink.textContent = "Open manual tag";
      this.deliveryPrereqSetup.hidden = true;
      return;
    }
    if (!settings.sceneAwareDelivery) {
      this.deliveryPrereq.hidden = false;
      this.deliveryPrereqText.textContent = "Needs setup · Enable Scene-aware delivery";
      this.deliveryPrereqField = "speech:scene-aware-delivery";
      this.deliveryPrereqLink.textContent = "Open setting";
      this.deliveryPrereqSetup.hidden = !this.options.onSetupSceneDirected;
      this.deliveryPrereqSetup.title = "Enables Scene-aware delivery";
      return;
    }
    this.deliveryPrereq.hidden = true;
    this.deliveryPrereqText.textContent = "";
    this.deliveryPrereqSetup.hidden = true;
  }

  /** Enabled = the speech setting; the dock stays hidden until opened or actively speaking. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.setStatus(this.lastStatus);
    this.sync();
  }

  setOverlayActive(active: boolean): void {
    this.overlayActive = active;
    if (!active) this.popoverOpen = false;
    this.sync();
  }

  setProgress(progress:SpeechPlaybackProgress|null):void{
    this.progressWrap.hidden=!progress;if(!progress){this.progressLabel.textContent='';this.progressBar.value=0;return;}
    const format=(time:number)=>{const seconds=Math.floor(time);return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;};
    const fraction=audioProgressFraction(progress);this.progressBar.hidden=fraction===null;this.progressBar.value=fraction??0;
    this.progressLabel.textContent=progress.durationSeconds===null?`${format(progress.elapsedSeconds)} elapsed · duration unavailable`:`${format(progress.elapsedSeconds)} / ${format(progress.durationSeconds)} · paragraph audio`;
  }

  setStatus(status: SpeechStatus): void {
    this.lastStatus = status;
    if(status.kind!=="playing")this.setProgress(null);
    const wasPlaying = this.playing;
    this.playing = status.kind === "playing";
    this.host.dataset.playing = String(this.playing);
    if (wasPlaying !== this.playing) {
      this.host.dispatchEvent(new CustomEvent("lumiglyphics:speech-state", {
        bubbles: true,
        composed: true,
        detail: { playing: this.playing }
      }));
    }
    this.playButton.textContent = status.kind === "loading" ? "… Loading" : this.playing ? "❚❚ Pause" : "▶ Start";
    this.playButton.setAttribute("aria-label", this.playing ? "Pause speech" : "Play this paragraph");
    this.playButton.disabled = status.kind === "loading";
    this.stopButton.disabled = status.kind === "off" || status.kind === "idle";
    const tone = status.kind === "error" || status.kind === "blocked" || status.kind === "unconfigured" ? "error" : "info";
    this.statusEl.setAttribute("data-tone", tone);
    const desc = describeStatus(status);
    this.statusEl.textContent = desc || (this.enabled ? "Ready to read current passage" : "Tap Start to read aloud");
    this.sync();
  }

  setDelivery({ sceneAware, selected, last, marker, audition }: SpeechDeliveryReadout): void {
    if (marker !== this.marker) {
      this.marker = marker;
      if (this.showTags.checked) this.options.onSpeechTag?.(marker);
    }
    const picked = selected ? `Sidecar picked ${selected.event} ${effectiveCuePosition(selected)} “${selected.anchor}”`
      : sceneAware ? "No Sidecar cue for this passage yet." : "Scene-aware delivery is off or overridden.";
    const sent = last
      ? `${last.source === "cache" ? "Cached take" : "Last TTS request"} · ${last.tag ?? "plain speech"}`
      : marker
        ? `Ready to send · ${[marker, ...(marker.additional ?? [])].map(item => item.tag).join(" ")}`
        : audition && !audition.tagSupported
          ? "Tags off — select Gemini audio tags in Voice settings."
          : "Press Play to see what is sent.";
    if (this.selectedCue.textContent !== picked) this.selectedCue.textContent = picked;
    if (this.sentCue.textContent !== sent) this.sentCue.textContent = sent;
    if (!audition || !this.options.onAudition) {
      this.auditionWrap.hidden = true;
    } else {
      this.auditionWrap.hidden = false;
      this.auditionPlainBtn.textContent = audition.plainCached ? "Play plain (cached)" : "Play plain (new audio)";
      this.auditionDirectedBtn.textContent = audition.directedCached ? "Play directed (cached)" : "Play directed (new audio)";
      this.auditionDirectedBtn.disabled = !audition.tagSupported;
      const activeScript = audition.lastScript ?? (audition.tagSupported ? audition.directedScript : audition.plainScript);
      this.auditionScriptEl.textContent = `Outgoing script: ${activeScript}`;
      this.auditionNoteEl.textContent = audition.tagSupported
        ? "Compare plain vs directed using the same voice & settings."
        : "Active delivery mode uses plain speech without audio tags. Enable Gemini audio tags in Voice settings to audition directed tags.";
    }
  }

  destroy(): void {
    this.host.remove();
  }

  private sync(): void {
    const isOpen = this.overlayActive && this.popoverOpen;
    this.host.dataset.open = isOpen ? "true" : "false";
    this.host.style.display = isOpen ? "block" : "none";
  }
}

export function describeStatus(status: SpeechStatus): string {
  switch (status.kind) {
    case "off": return "";
    case "idle": return status.speaker ? `Speech ready — ${status.speaker}` : "Speech ready";
    case "loading": return "Fetching audio…";
    case "playing": return status.speaker ? `Speaking — ${status.speaker}` : "Speaking";
    case "paused": return "Paused";
    case "blocked": return status.message;
    case "unconfigured": return status.message;
    case "error": return status.message;
  }
}
