import { READER_STAGE_CSS } from "./reader-shell-css.js";
import { VN_EFFECTS_CSS } from "./effects-css.js";
import { VN_TEXT_EFFECTS_CSS } from "./text-effects-css.js";
import { APERTURE_STAGE_CSS } from "./aperture-theme.js";

const LEGACY_BASE_CSS = `
:host {
  --vn-accent: #e0eeb1;
  --vn-text: #fff;
  --vn-muted-text: rgba(255, 255, 255, 0.76);
  --vn-dialogue-bg: linear-gradient(180deg, rgba(16, 26, 30, 0.85), rgba(12, 18, 25, 0.95));
  --vn-dialogue-border: rgba(255, 255, 255, 0.3);
  --vn-dialogue-width: min(72rem, calc(100 * var(--vn-vw, 1vw) - 3rem));
  --vn-font-family: ui-rounded, "Segoe UI", system-ui, sans-serif;
  --vn-dialogue-font-size: clamp(1rem, 1.1 * var(--vn-vw, 1vw) + 0.75rem, 1.35rem);
  --vn-transition-duration: 280ms;
  /* Reader text size multiplier (config textScale); the host sets it on the root. */
  --vn-text-scale: 1;
  /* Height of a toolbar chip. Grows to a 44px touch target on coarse pointers. */
  --vn-control-size: 2rem;
  display: block;
  width: 100%;
  height: 100%;
  font-family: var(--vn-font-family);
  color: var(--vn-text);
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

button,
textarea {
  font: inherit;
}

[hidden] {
  display: none !important;
}

/* Typewriter: untyped text keeps its place in the layout (so lines never
   re-wrap while typing) but is not painted until it is revealed. */
[data-vn-typing-rest],
[data-vn-typing-pending] {
  visibility: hidden !important;
}

[data-vn-root] {
  /*
   * Chrome tokens. Declared on the root (not :host) so a preset that changes
   * --vn-accent / --vn-text on the root also re-derives these. Presets may set
   * any of them directly; custom CSS can too.
   */
  --vn-accent-contrast: #160d1f;
  --vn-focus-ring: var(--vn-accent);
  --vn-chrome-bg: rgba(13, 12, 22, 0.8);
  --vn-chrome-border: rgba(255, 255, 255, 0.18);
  --vn-chrome-text: var(--vn-muted-text);
  --vn-chrome-hover: rgba(255, 255, 255, 0.1);
  --vn-control-radius: 999px;
  --vn-panel-bg: rgba(14, 13, 24, 0.86);
  --vn-panel-solid: #12101d;
  --vn-panel-border: rgba(255, 255, 255, 0.16);
  /* Text drawn straight on the scene (Your turn heading, hint, move groups). */
  --vn-overlay-text: var(--vn-text);
  --vn-overlay-muted: var(--vn-muted-text);
  --vn-odds-good: #86e3a6;
  --vn-odds-fair: #f2d27e;
  --vn-odds-poor: #f4a0a0;
  --vn-interaction-width: min(42rem, 100%);
  --vn-composer-width: min(48rem, 100%);
  /* Space kept free above the dialogue box for the reply area. */
  --vn-interaction-clearance: calc(11.5rem + var(--vn-nameplate-lift, 0rem));
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100%;
  min-height: calc(100 * var(--vn-dvh, 1dvh));
  overflow: hidden;
  background: #08090d;
  touch-action: manipulation;
}

[data-vn-scene] {
  position: absolute;
  inset: 0;
  overflow: hidden;
  /* Establish a stacking context so the readability scrim (z-index 3) stays
     beneath the dialogue box (z-index 2) instead of painting over it. */
  isolation: isolate;
  background:
    radial-gradient(circle at 50% 35%, rgba(73, 58, 91, 0.55), transparent 48%),
    #08090d;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

[data-vn-scene-image] {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center center;
  opacity: 1;
  user-select: none;
  -webkit-user-drag: none;
  transform: scale(1);
  transform-origin: center center;
  transition: opacity var(--vn-transition-duration, 280ms) ease, transform 2s ease;
}

[data-vn-root][data-vn-sheet-detent] [data-vn-scene-image] {
  object-position: center calc(50% - var(--vn-dialogue-occupied-ratio, 0) * 18%);
}

[data-vn-fallback-scenery] {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  opacity: 0.42;
  pointer-events: none;
  transition: opacity 0.35s ease;
}

[data-vn-fallback-scenery][data-vn-hidden="true"] {
  opacity: 0;
}

[data-vn-scene-backdrop] {
  position: absolute;
  inset: -32px;
  width: calc(100% + 64px);
  height: calc(100% + 64px);
  object-fit: cover;
  filter: blur(28px) saturate(1.15) brightness(0.35);
  opacity: 0;
  display: none;
  pointer-events: none;
  z-index: 0;
  transition: opacity var(--vn-transition-duration, 280ms) ease;
}

/* Only rasterize the blurred backdrop when letterboxing is actually visible. */
[data-vn-scene]:has([data-vn-scene-image][data-vn-scene-image-fit="contain"]) [data-vn-scene-backdrop][data-vn-empty="false"],
[data-vn-scene]:has([data-vn-scene-image][data-vn-scene-image-fit="scale-down"]) [data-vn-scene-backdrop][data-vn-empty="false"],
[data-vn-scene]:has([data-vn-scene-image][data-vn-scene-image-fit="none"]) [data-vn-scene-backdrop][data-vn-empty="false"],
[data-vn-scene]:has([data-vn-scene-image][data-vn-page="true"]) [data-vn-scene-backdrop][data-vn-empty="false"] {
  display: block;
  opacity: 1;
}

[data-vn-scene-image][data-vn-layer="active"] {
  z-index: 1;
}

[data-vn-scene-image][data-vn-layer="incoming"] {
  z-index: 2;
}

/*
 * User-selectable scene-image fit. The stage sets data-vn-scene-image-fit on
 * the image element whenever the saved config changes, so object-fit always
 * reflects the persisted setting (cover is the backward-compatible default).
 */
[data-vn-scene-image][data-vn-scene-image-fit="contain"] {
  object-fit: contain;
}

[data-vn-scene-image][data-vn-scene-image-fit="fill"] {
  object-fit: fill;
}

[data-vn-scene-image][data-vn-scene-image-fit="none"] {
  object-fit: none;
}

[data-vn-scene-image][data-vn-scene-image-fit="scale-down"] {
  object-fit: scale-down;
}

[data-vn-scene-image][data-vn-empty="true"] {
  opacity: 0;
  pointer-events: none;
}

/*
 * Camera zoom / push-in: CSS transform on scene image (scale 1.12 with smooth 2s ease)
 */
[data-vn-scene-image].vn-zoom-in,
[data-vn-scene-image][data-vn-zoom="in"],
[data-vn-scene].vn-zoom-in [data-vn-scene-image],
[data-vn-scene][data-vn-zoom="in"] [data-vn-scene-image],
[data-vn-root].vn-zoom-in [data-vn-scene-image],
[data-vn-root][data-vn-zoom="in"] [data-vn-scene-image],
[data-vn-root][data-vn-effect="zoom_in"] [data-vn-scene-image] {
  transform: scale(1.12);
}

[data-vn-scrim] {
  position: absolute;
  inset: 0;
  z-index: 3;
  pointer-events: none;
  background:
    linear-gradient(180deg, rgba(4, 7, 14, 0.24) 0%, transparent 28%),
    linear-gradient(
      0deg,
      rgba(4, 7, 14, 0.72) 0%,
      rgba(4, 7, 14, 0.4) 18%,
      rgba(4, 7, 14, 0.12) 34%,
      transparent 48%
    );
}

[data-vn-root][data-vn-scrim-enabled="false"] [data-vn-scrim] {
  display: none !important;
}

/*
 * Screen flashes: Fullscreen overlay <div data-vn-flash> supporting white flash,
 * red flash, and fade to black.
 */
[data-vn-flash] {
  position: absolute;
  inset: 0;
  z-index: 10;
  pointer-events: none;
  opacity: 0;
}

/*
 * Shared framework-owned ornament layer. It is a direct child of the root,
 * sits above the scene and below the narrative/interaction content, never
 * intercepts clicks, and is invisible to assistive tech. Each preset reveals
 * only its own group via a scoped rule in its own CSS block.
 */
[data-vn-ornaments] {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  overflow: hidden;
  color: var(--vn-accent);
}

[data-vn-ornaments] svg {
  display: block;
  width: 100%;
  height: 100%;
}

/* Only the active preset's ornament group is shown (see presets.ts). */
[data-vn-root][data-vn-workspace-open="true"] [data-vn-ambient] *, [data-vn-root][data-vn-workspace-open="true"] [data-vn-fx] * { animation-play-state: paused !important; }
[data-vn-ornament-group] {
  display: none;
}

[data-vn-status-stack] {
  position: absolute;
  z-index: 3;
  /* The Panels launcher (panel-dock) sits at the top-left corner, 44px tall at
     12px from the top. Start the status badges below it so they are never
     covered by that button. */
  --vn-status-top-clearance: 3.6rem;
  top: calc(max(0.85rem, env(safe-area-inset-top)) + var(--vn-status-top-clearance));
  left: max(0.85rem, env(safe-area-inset-left));
  display: flex;
  max-width: min(36rem, calc(100 * var(--vn-vw, 1vw) - 10rem));
  flex-wrap: wrap;
  gap: 0.45rem;
  pointer-events: none;
}

/* While the reply area is open, keep status cards in the left margin beside it. */
[data-vn-root]:has([data-vn-interaction]:not([hidden])) [data-vn-status-stack] {
  z-index: 5;
  max-width: clamp(16rem, calc((100 * var(--vn-vw, 1vw) - 42rem) / 2 - 1.75rem), 28rem);
}

[data-vn-badge] {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 2rem;
  padding: 0.38rem 0.75rem;
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-radius: 999px;
  background: rgba(8, 9, 15, 0.78);
  color: var(--vn-text);
  font-size: 0.82rem;
  font-weight: 500;
  line-height: 1.2;
  box-shadow: 0 0.2rem 0.8rem rgba(0, 0, 0, 0.25);
  backdrop-filter: blur(0.7rem);
  user-select: none;
  transition: transform 160ms ease, box-shadow 160ms ease, background 160ms ease, border-color 160ms ease;
}

[data-vn-badge-icon] {
  display: inline-block;
  flex-shrink: 0;
  width: 0.95rem;
  height: 0.95rem;
  vertical-align: middle;
}

[data-vn-badge-icon="spinner"] {
  color: var(--vn-accent);
  animation: vn-spin 1.4s linear infinite;
  transform-origin: center;
}

[data-vn-badge-icon="spinner"] .vn-spinner-head {
  animation: vn-spinner-dash 1.4s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  transform-origin: center;
}

[data-vn-badge-icon="image"] {
  color: #93c5fd;
  animation: vn-pulse 1.35s ease-in-out infinite;
}

[data-vn-badge-icon="check"] {
  color: #86efac;
}

[data-vn-badge-icon="alert"] {
  color: #fde047;
}

[data-vn-badge-icon="reroll"] {
  color: var(--vn-accent);
  transition: transform 300ms ease;
}

[data-vn-badge-kind="loading"] {
  border-color: rgba(216, 168, 255, 0.38);
  background: linear-gradient(135deg, rgba(25, 18, 38, 0.88), rgba(8, 9, 15, 0.92));
}

[data-vn-badge-kind="loading"]:not(:has([data-vn-badge-icon]))::before {
  width: 0.72rem;
  height: 0.72rem;
  margin-right: 0.45rem;
  border: 2px solid rgba(255, 255, 255, 0.35);
  border-top-color: var(--vn-accent);
  border-radius: 50%;
  content: "";
  animation: vn-spin 800ms linear infinite;
}

[data-vn-badge-kind="image"] {
  border-color: rgba(147, 197, 253, 0.42);
  background: linear-gradient(135deg, rgba(16, 26, 44, 0.88), rgba(8, 12, 20, 0.92));
  color: #dbeafe;
}

[data-vn-badge-kind="success"] {
  border-color: rgba(74, 222, 128, 0.45);
  background: linear-gradient(135deg, rgba(14, 34, 22, 0.88), rgba(6, 18, 12, 0.92));
  color: #bbf7d0;
}

[data-vn-badge-kind="warning"] {
  border-color: rgba(251, 191, 36, 0.5);
  background: linear-gradient(135deg, rgba(38, 28, 10, 0.88), rgba(20, 14, 6, 0.92));
  color: #fef08a;
}

[data-vn-badge-kind="reroll"] {
  border-color: rgba(216, 168, 255, 0.45);
  background: linear-gradient(135deg, rgba(30, 20, 48, 0.92), rgba(12, 10, 22, 0.94));
  color: var(--vn-text);
  cursor: pointer;
  pointer-events: auto;
}

[data-vn-badge][data-vn-badge-interactive="true"],
button[data-vn-badge] {
  cursor: pointer;
  pointer-events: auto;
}

[data-vn-badge][data-vn-badge-interactive="true"]:hover,
button[data-vn-badge]:hover {
  border-color: var(--vn-accent);
  background: linear-gradient(135deg, rgba(48, 30, 76, 0.95), rgba(20, 15, 34, 0.95));
  transform: translateY(-1px);
  box-shadow: 0 0.35rem 1.1rem rgba(0, 0, 0, 0.35), 0 0 0.75rem rgba(216, 168, 255, 0.25);
}

[data-vn-badge][data-vn-badge-interactive="true"]:hover [data-vn-badge-icon="reroll"],
button[data-vn-badge]:hover [data-vn-badge-icon="reroll"] {
  transform: rotate(180deg);
}

[data-vn-badge][data-vn-badge-interactive="true"]:active,
button[data-vn-badge]:active {
  transform: translateY(0);
}

[data-vn-badge-kind="error"] {
  align-items: flex-start;
  max-width: min(28rem, 100%);
  padding: 0.7rem 0.9rem;
  border-color: rgba(255, 132, 151, 0.7);
  border-radius: 0.8rem;
  background: rgba(62, 10, 23, 0.9);
  color: #fecdd3;
  pointer-events: auto;
  user-select: text;
}

[data-vn-badge-kind="error"] [data-vn-badge-icon] {
  margin-top: 0.15rem;
}

[data-vn-badge-kind="error"]:has([data-vn-dismiss-error]) { padding-right: 3rem; }
[data-vn-dismiss-error] {
  position: absolute; right: 0; top: 0; width: 44px; height: 44px;
  display: grid; place-items: center; padding: 0; border: 0;
  background: transparent; color: inherit; font: inherit; font-size: 1.4rem;
  cursor: pointer; border-radius: inherit;
}
[data-vn-dismiss-error]:hover { background: rgba(128,128,128,.15); }
[data-vn-dismiss-error]:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }

/* Errors keep a red edge, title and icon in every preset (presets restyle the card itself). */
[data-vn-badge-kind="error"] {
  position: relative;
  padding-left: 1.05rem;
}

[data-vn-badge-kind="error"]::before {
  position: absolute;
  top: 0.65rem;
  bottom: 0.65rem;
  left: 0.3rem;
  width: 3px;
  border-radius: 3px;
  background: var(--vn-error, #ff8497);
  content: "";
}

[data-vn-badge-kind="error"] [data-vn-badge-icon="alert"] {
  color: var(--vn-error, #ff8497);
}

[data-vn-badge-kind="error"] [data-vn-badge-title] {
  color: var(--vn-error-title, #ffc2cc);
}

[data-vn-badge-body] {
  display: grid;
  gap: 0.35rem;
  min-width: 0;
}

[data-vn-badge-title] {
  color: #fff;
  font-size: 0.86rem;
  font-weight: 750;
}

[data-vn-badge-kind="error"] [data-vn-badge-text] {
  font-weight: 450;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

[data-vn-badge-details] {
  font-size: 0.76rem;
}

[data-vn-badge-details] summary {
  cursor: pointer;
  color: rgba(254, 205, 211, 0.85);
  text-decoration: underline;
  text-underline-offset: 0.15em;
}

[data-vn-badge-details] pre {
  max-height: 9rem;
  margin: 0.35rem 0 0;
  padding: 0.5rem 0.6rem;
  overflow: auto;
  border-radius: 0.4rem;
  background: rgba(0, 0, 0, 0.35);
  color: rgba(255, 255, 255, 0.85);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.72rem;
  line-height: 1.4;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: text;
}

[data-vn-badge-actions] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.7rem;
  margin-top: 0.15rem;
}

[data-vn-badge-action] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 2.1rem;
  padding: 0.35rem 1rem;
  border: 1px solid rgba(255, 255, 255, 0.6);
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0.08));
  color: #fff;
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25), 0 0.2rem 0.6rem rgba(0, 0, 0, 0.25);
  transition: background-color 140ms ease, border-color 140ms ease, transform 140ms ease;
}

[data-vn-badge-action]:hover {
  border-color: #fff;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.3), rgba(255, 255, 255, 0.14));
}

[data-vn-badge-action]:active {
  transform: translateY(1px) scale(0.98);
}

[data-vn-badge-note] {
  flex-basis: 100%;
  color: rgba(254, 205, 211, 0.85);
  font-size: 0.76rem;
  font-weight: 450;
}

@media (pointer: coarse), (max-width: 640px) {
  /* 2.8rem = 44.8px: stays >= 44px after device-pixel rounding on 2.x/3x screens. */
  [data-vn-badge-action] {
    min-height: 2.8rem;
  }

  [data-vn-badge][data-vn-badge-interactive="true"],
  button[data-vn-badge] {
    min-height: 2.8rem;
  }
}

[data-vn-narrative] {
  position: absolute;
  z-index: 2;
  right: 0;
  bottom: 0;
  left: 0;
  display: grid;
  place-items: end center;
  padding:
    1.5rem
    max(1.5rem, env(safe-area-inset-right))
    max(1.5rem, env(safe-area-inset-bottom))
    max(1.5rem, env(safe-area-inset-left));
  pointer-events: none;
}

[data-vn-dialogue] {
  position: relative;
  width: var(--vn-dialogue-width);
  min-height: 8.5rem;
  padding: 1.6rem 4rem 1.45rem 1.8rem;
  border: 1px solid var(--vn-dialogue-border);
  border-radius: 1rem;
  background: color-mix(in srgb, var(--vn-dialogue-bg) calc(var(--caption-opacity, var(--vn-sheet-opacity, 0.9)) * 100%), transparent);
  box-shadow:
    0 1.2rem 3rem rgba(0, 0, 0, 0.45),
    0 0.2rem 0.6rem rgba(0, 0, 0, 0.25),
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    inset 0 0 0 1px rgba(255, 255, 255, 0.03);
  backdrop-filter: blur(1.2rem) saturate(1.15);
  pointer-events: auto;
}

[data-vn-speaker] {
  position: absolute;
  top: -1.35rem;
  left: 1.8rem;
  z-index: 4;
  display: inline-flex;
  align-items: center;
  min-height: 2.1rem;
  padding: 0.34rem 1.15rem;
  border: 1px solid color-mix(in srgb, var(--vn-accent) 40%, var(--vn-dialogue-border));
  border-radius: 0.55rem;
  background: color-mix(in srgb, var(--vn-dialogue-bg) calc(var(--caption-opacity, var(--vn-sheet-opacity, 0.9)) * 100%), transparent);
  color: var(--vn-accent);
  font-size: 0.88rem;
  font-weight: 750;
  letter-spacing: 0.12em;
  line-height: 1.2;
  text-transform: uppercase;
  box-shadow:
    0 0.35rem 1rem rgba(0, 0, 0, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    inset 0 -2px 0 color-mix(in srgb, var(--vn-accent) 65%, transparent);
  backdrop-filter: blur(1.2rem);
}

[data-vn-speaker][hidden] {
  display: none !important;
}

/* Mobile Chromium/WebView stutters and flickers when live backdrop-filter blurs
   fast-scrolling skewed rain SVG tiles every frame; switch to a crisp translucent fill. */
[data-vn-scene].vn-ambient-rain [data-vn-dialogue],
[data-vn-scene].vn-ambient-heavy_rain [data-vn-dialogue],
[data-vn-scene][data-vn-scene-ambient="rain"] [data-vn-dialogue],
[data-vn-scene][data-vn-scene-ambient="heavy_rain"] [data-vn-dialogue],
[data-vn-scene].vn-ambient-rain [data-vn-speaker],
[data-vn-scene].vn-ambient-heavy_rain [data-vn-speaker],
[data-vn-scene][data-vn-scene-ambient="rain"] [data-vn-speaker],
[data-vn-scene][data-vn-scene-ambient="heavy_rain"] [data-vn-speaker] {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  background: color-mix(in srgb, var(--vn-dialogue-bg) 94%, transparent);
}

/* Speaking paragraph only: no word wrappers, text mutation or animated tracking. */
[data-vn-dialogue-text][data-vn-speech-speaking="true"] {
  outline:2px solid var(--vn-accent,#dcebad);
  outline-offset:-1px;
  border-radius:6px;
  background:color-mix(in srgb,var(--vn-accent,#dcebad) 8%,transparent);
}
[data-vn-dialogue-text] {
  margin: 0;
  color: var(--vn-text);
  font-size: calc(var(--vn-dialogue-font-size) * var(--vn-text-scale, 1));
  line-height: 1.44;
  letter-spacing: 0;
  word-spacing: normal;
  font-kerning: normal;
  text-align: left;
  text-wrap: pretty;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85), 0 2px 8px rgba(0, 0, 0, 0.6);
  white-space: pre-wrap;
}

[data-vn-dialogue-text] em,
[data-vn-dialogue-text] i {
  font-style: italic;
}

[data-vn-dialogue-text] strong,
[data-vn-dialogue-text] b {
  font-weight: 700;
}

[data-vn-dialogue-text] code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.9em;
  padding: 0.1em 0.35em;
  background: rgba(255, 255, 255, 0.12);
  border-radius: 0.25rem;
}

[data-vn-dialogue-text] del,
[data-vn-dialogue-text] s {
  text-decoration: line-through;
}

[data-vn-dialogue-text] mark {
  background: rgba(255, 220, 100, 0.35);
  color: inherit;
  padding: 0.1em 0.25em;
  border-radius: 0.2rem;
}

[data-vn-dialogue-text] u {
  text-decoration: underline;
}

[data-vn-dialogue-text] .vn-transmission {
  font-style: italic;
  opacity: 0.72;
  color: var(--vn-muted-text, #9ca3af);
  filter: drop-shadow(0 0 2px rgba(255, 255, 255, 0.15));
}

[data-vn-dialogue-footer] {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.35rem 0.9rem;
  margin-top: 0.75rem;
  min-height: 1.1rem;
}

[data-vn-progress] {
  display: block;
  color: var(--vn-muted-text);
  font-size: 0.78rem;
}

/* Plain-words playback state: "Auto play on", "Skipping text you have read", ... */
[data-vn-reading-state] {
  display: inline-block;
  color: var(--vn-accent);
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.02em;
}

[data-vn-reading-state][data-vn-playback="skip-stopped"] {
  color: var(--vn-muted-text);
  font-weight: 500;
}

[data-vn-continue] {
  position: absolute;
  right: 1rem;
  bottom: 1rem;
  display: grid;
  width: 2.4rem;
  height: 2.4rem;
  place-items: center;
  padding: 0;
  border: 1px solid var(--vn-chrome-border);
  border-radius: 999px;
  background:
    radial-gradient(circle at 50% 30%, rgba(255, 255, 255, 0.16), transparent 70%),
    var(--vn-chrome-bg);
  color: var(--vn-accent);
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  box-shadow: 0 0.25rem 0.8rem rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  transform: translateY(6px);
  transition:
    opacity 240ms ease,
    transform 240ms cubic-bezier(0.175, 0.885, 0.32, 1.275),
    border-color 160ms ease,
    box-shadow 160ms ease;
}

/* A drawn chevron (no font glyph), so it stays crisp in every font stack. */
[data-vn-continue]::before {
  display: block;
  width: 0.5rem;
  height: 0.5rem;
  margin-top: -0.22rem;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  border-radius: 0 0 1px 0;
  content: "";
  transform: rotate(45deg);
}

[data-vn-continue][data-vn-ready="true"] {
  opacity: 1;
  pointer-events: auto;
  transform: translateY(0);
}

/* The control keeps its place while it cannot advance; it only fades. */
[data-vn-continue]:disabled {
  cursor: default;
  animation: none;
}

[data-vn-continue][data-vn-ready="true"]:hover {
  border-color: var(--vn-accent);
  box-shadow: 0 0.25rem 0.8rem rgba(0, 0, 0, 0.3), 0 0 0 3px color-mix(in srgb, var(--vn-accent) 22%, transparent);
  animation: none;
}

[data-vn-continue][data-vn-ready="true"]:active {
  transform: translateY(1px) scale(0.94);
}

@keyframes vn-continue-bob {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-4px);
  }
}

[data-vn-continue]:focus-visible,
[data-vn-submit]:focus-visible,
[data-vn-input]:focus-visible,
[data-vn-badge]:focus-visible,
[data-vn-badge-action]:focus-visible,
[data-vn-badge-details] summary:focus-visible {
  outline: 3px solid var(--vn-focus-ring);
  outline-offset: 3px;
}

/* Choices sit in a scrolling list; a tighter ring stays inside its padding. */
[data-vn-choice]:focus-visible {
  outline: 3px solid var(--vn-focus-ring);
  outline-offset: 2px;
}

/* The reply field shows its focus with a softer ring: it is focused on arrival. */
[data-vn-input]:focus-visible {
  outline-width: 2px;
  outline-offset: 2px;
}

[data-vn-interaction] {
  position: absolute;
  z-index: 4;
  inset: 0;
  display: grid;
  align-content: safe center;
  justify-items: center;
  gap: 0.85rem;
  /* The bottom padding keeps the reply area above the dialogue box, so the
     last line stays readable while the reader chooses. */
  padding:
    max(4.5rem, env(safe-area-inset-top))
    max(1.25rem, env(safe-area-inset-right))
    calc(var(--vn-interaction-clearance) + env(safe-area-inset-bottom, 0px))
    max(1.25rem, env(safe-area-inset-left));
  overflow-y: auto;
  background:
    radial-gradient(ellipse 70% 60% at 50% 45%, rgba(4, 5, 9, 0.42), transparent 75%),
    linear-gradient(180deg, rgba(4, 5, 9, 0.18), rgba(4, 5, 9, 0.38));
  /* The scrim is only a visual; the reading toolbar beneath stays clickable. */
  pointer-events: none;
}

[data-vn-interaction] > * {
  pointer-events: auto;
}

/* Mid-size screens: status cards and a centred reply area would collide, so
   the reply area settles just above the dialogue box instead. */
@media (min-width: 641px) and (max-width: 1180px) {
  [data-vn-root]:has([data-vn-status-stack] > *) [data-vn-interaction] {
    align-content: safe end;
  }
}

/* "Your turn" heading: names the hand-off from reading to replying. */
[data-vn-interaction-heading] {
  display: grid;
  gap: 0.3rem;
  width: var(--vn-interaction-width);
  padding: 0 0.35rem;
  text-align: left;
  pointer-events: none;
}

[data-vn-interaction-title] {
  display: flex;
  align-items: center;
  gap: 0.65em;
  margin: 0;
  color: var(--vn-overlay-text);
  font-size: 0.86rem;
  font-weight: 750;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55), 0 2px 14px rgba(0, 0, 0, 0.55);
}

[data-vn-interaction-title]::before {
  flex: none;
  width: 0.55em;
  height: 0.55em;
  border-radius: 999px;
  background: var(--vn-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--vn-accent) 22%, transparent), 0 0 0.7rem var(--vn-accent);
  content: "";
}

/* A fading rule after the words ties the heading to the panel below. */
[data-vn-interaction-title]::after {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--vn-accent) 70%, transparent), transparent);
  content: "";
}

[data-vn-interaction-hint] {
  margin: 0;
  color: var(--vn-overlay-muted);
  font-size: 0.88rem;
  line-height: 1.4;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6), 0 1px 10px rgba(0, 0, 0, 0.6);
}

[data-vn-interaction-hint]:empty {
  display: none;
}

/* Moves from a game-engine extension (Warp etc.): compact chips above the reply options. */
[data-vn-game-choices] {
  display: grid;
  width: var(--vn-interaction-width);
  max-height: min(34 * var(--vn-vh, 1vh), 20rem);
  gap: 0.6rem;
  padding: 0.3rem 0.35rem;
  overflow: auto;
}

[data-vn-game-group] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

[data-vn-game-group-label] {
  flex-basis: 100%;
  color: var(--vn-overlay-muted);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6), 0 1px 8px rgba(0, 0, 0, 0.6);
}

[data-vn-game-choice] {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  min-height: 2.5rem;
  padding: 0.4rem 0.5rem 0.4rem 0.95rem;
  border: 1px solid var(--vn-chrome-border);
  border-radius: 999px;
  background-color: var(--vn-panel-bg);
  background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.08), transparent 70%);
  color: var(--vn-text);
  font: inherit;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 0.3rem 0.9rem rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(0.8rem);
  transition: transform 160ms ease, border-color 160ms ease, background-color 160ms ease, box-shadow 160ms ease;
}

/* Chips without odds keep even padding on both sides. */
[data-vn-game-choice]:not(:has([data-vn-game-odds])) {
  padding-right: 0.95rem;
}

[data-vn-game-choice]:hover:not(:disabled) {
  border-color: var(--vn-accent);
  background-color: color-mix(in srgb, var(--vn-accent) 16%, var(--vn-panel-solid));
  transform: translateY(-1px);
  box-shadow: 0 0.45rem 1.1rem rgba(0, 0, 0, 0.32), 0 0 0 3px color-mix(in srgb, var(--vn-accent) 16%, transparent);
}

[data-vn-game-choice]:active:not(:disabled) {
  transform: translateY(0) scale(0.97);
}

[data-vn-game-choice]:focus-visible {
  outline: 3px solid var(--vn-focus-ring);
  outline-offset: 3px;
}

[data-vn-game-choice]:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

[data-vn-game-odds] {
  --vn-odds: var(--vn-odds-fair);
  padding: 0.12rem 0.5rem;
  border: 1px solid color-mix(in srgb, var(--vn-odds) 45%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--vn-odds) 16%, transparent);
  color: var(--vn-odds);
  font-size: 0.74rem;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}

[data-vn-game-odds="good"] { --vn-odds: var(--vn-odds-good); }
[data-vn-game-odds="fair"] { --vn-odds: var(--vn-odds-fair); }
[data-vn-game-odds="poor"] { --vn-odds: var(--vn-odds-poor); }

[data-vn-choice-list] {
  display: grid;
  width: var(--vn-interaction-width);
  max-height: min(calc(100 * var(--vn-dvh, 1dvh) - var(--vn-interaction-clearance) - 10rem), 42rem);
  gap: 0.7rem;
  margin: 0;
  padding: 0.5rem 0.65rem 0.5rem 0.4rem;
  overflow: auto;
  list-style: none;
}

/*
 * CYOA choices. A lit edge on the left (inset shadow, so presets keep both
 * pseudo-elements free) grows on hover and focus, the row slides a little
 * toward the reader, and a drawn chevron appears on the right.
 */
[data-vn-choice] {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.85rem;
  width: 100%;
  min-height: 3.3rem;
  padding: 0.8rem 1.15rem 0.8rem 1.4rem;
  border: 1px solid var(--vn-chrome-border);
  border-radius: 0.8rem;
  background-color: var(--vn-panel-bg);
  background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.07), transparent 65%);
  color: var(--vn-text);
  font-size: 1rem;
  font-weight: 560;
  line-height: 1.35;
  text-align: left;
  cursor: pointer;
  box-shadow:
    inset 3px 0 0 color-mix(in srgb, var(--vn-accent) 55%, transparent),
    inset 0 1px 0 rgba(255, 255, 255, 0.08),
    0 0.45rem 1.25rem rgba(0, 0, 0, 0.3);
  backdrop-filter: blur(0.8rem);
  transition:
    transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1),
    border-color 160ms ease,
    background-color 160ms ease,
    box-shadow 200ms ease,
    color 160ms ease;
}

[data-vn-choice]::after {
  flex: none;
  width: 0.5rem;
  height: 0.5rem;
  margin-left: auto;
  border-top: 2px solid currentColor;
  border-right: 2px solid currentColor;
  color: var(--vn-accent);
  content: "";
  opacity: 0;
  transform: translateX(-6px) rotate(45deg);
  transition: opacity 160ms ease, transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

[data-vn-choice]:hover:not(:disabled),
[data-vn-choice]:focus-visible {
  border-color: color-mix(in srgb, var(--vn-accent) 80%, white);
  background-color: color-mix(in srgb, var(--vn-accent) 18%, var(--vn-panel-solid));
  box-shadow:
    inset 5px 0 0 var(--vn-accent),
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 0.6rem 1.6rem rgba(0, 0, 0, 0.36),
    0 0 1.2rem color-mix(in srgb, var(--vn-accent) 22%, transparent);
}

[data-vn-choice]:hover:not(:disabled) {
  transform: translateX(4px);
}

[data-vn-choice]:hover:not(:disabled)::after,
[data-vn-choice]:focus-visible::after {
  opacity: 1;
  transform: translateX(0) rotate(45deg);
}

[data-vn-choice]:active:not(:disabled) {
  transform: translateX(4px) scale(0.985);
  transition-duration: 80ms;
}

[data-vn-choice]:disabled,
[data-vn-submit]:disabled,
[data-vn-input]:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

[data-vn-interaction]:has([data-vn-input-form]:not([hidden])) [data-vn-interaction-heading] {
  width: var(--vn-composer-width);
}

[data-vn-input-form] {
  display: grid;
  width: var(--vn-composer-width);
  gap: 0.7rem;
  padding: 0.85rem;
  border: 1px solid var(--vn-panel-border);
  border-radius: 1rem;
  background-color: var(--vn-panel-bg);
  background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.06), transparent 40%);
  box-shadow: 0 1rem 2.6rem rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(1rem);
}

[data-vn-steering-chips] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.42rem;
  padding: 0.05rem 0;
}

[data-vn-steering-chips]::-webkit-scrollbar {
  display: none;
}

[data-vn-steering-chip] {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  flex: 0 0 auto;
  min-height: 2rem;
  padding: 0.3rem 0.68rem;
  border: 1px solid var(--vn-chrome-border);
  border-radius: 999px;
  background: color-mix(in srgb, var(--vn-chrome-bg, rgba(255, 255, 255, 0.06)) 85%, transparent);
  color: var(--vn-muted-text);
  font: 600 0.78rem/1.2 var(--vn-font-family, system-ui);
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease, transform 120ms ease;
}

[data-vn-steering-chip]:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--vn-accent) 65%, transparent);
  color: var(--vn-text);
}

[data-vn-steering-chip][aria-pressed="true"] {
  border-color: var(--vn-accent);
  background: color-mix(in srgb, var(--vn-accent) 22%, transparent);
  color: var(--vn-accent);
}

[data-vn-steering-chip]:focus-visible {
  outline: 2px solid var(--vn-focus-ring);
  outline-offset: 2px;
}

[data-vn-context-choices] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.42rem;
  padding: 0.05rem 0;
}

[data-vn-context-choices]::-webkit-scrollbar {
  display: none;
}

[data-vn-context-choice] {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  flex: 0 0 auto;
  min-height: 2rem;
  padding: 0.3rem 0.68rem;
  border: 1px solid color-mix(in srgb, var(--vn-accent) 34%, var(--vn-chrome-border));
  border-radius: 999px;
  background: color-mix(in srgb, var(--vn-accent) 10%, var(--vn-chrome-bg, rgba(255, 255, 255, 0.06)));
  color: var(--vn-text);
  font: 600 0.78rem/1.2 var(--vn-font-family, system-ui);
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, transform 120ms ease;
}

[data-vn-context-choice]:hover:not(:disabled) {
  border-color: var(--vn-accent);
  background: color-mix(in srgb, var(--vn-accent) 18%, var(--vn-chrome-bg, rgba(255, 255, 255, 0.08)));
}

[data-vn-context-choice]:focus-visible {
  outline: 2px solid var(--vn-focus-ring);
  outline-offset: 2px;
}

@media (pointer: coarse) {
  [data-vn-context-choice] {
    min-height: 44px;
  }
}

[data-vn-steering-chip]:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

@media (pointer: coarse) {
  [data-vn-steering-chip] {
    min-height: 2.75rem;
    padding: 0.4rem 0.82rem;
    font-size: 0.82rem;
  }
}

[data-vn-input] {
  width: 100%;
  min-height: 6rem;
  max-height: calc(35 * var(--vn-vh, 1vh));
  resize: vertical;
  padding: 0.85rem 1rem;
  border: 1px solid var(--vn-chrome-border);
  border-radius: 0.65rem;
  background: rgba(0, 0, 0, 0.28);
  color: var(--vn-text);
  font-size: 1rem;
  line-height: 1.5;
  caret-color: var(--vn-accent);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.35);
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

[data-vn-input]:focus {
  border-color: color-mix(in srgb, var(--vn-accent) 70%, transparent);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.35), 0 0 0 3px color-mix(in srgb, var(--vn-accent) 18%, transparent);
}

[data-vn-input]::placeholder {
  color: var(--vn-muted-text);
  opacity: 0.85;
}

[data-vn-submit] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  justify-self: end;
  gap: 0.5rem;
  min-height: 2.75rem;
  padding: 0.55rem 1.05rem 0.55rem 1.3rem;
  border: 1px solid color-mix(in srgb, var(--vn-accent), white 28%);
  border-radius: 999px;
  background-color: var(--vn-accent);
  background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 55%);
  color: var(--vn-accent-contrast);
  font-weight: 750;
  letter-spacing: 0.02em;
  cursor: pointer;
  box-shadow: 0 0.35rem 1rem color-mix(in srgb, var(--vn-accent) 30%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.35);
  transition: transform 160ms ease, box-shadow 160ms ease, filter 160ms ease;
}

[data-vn-submit]:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
  box-shadow: 0 0.5rem 1.3rem color-mix(in srgb, var(--vn-accent) 42%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.4);
}

[data-vn-submit]:active:not(:disabled) {
  transform: translateY(0) scale(0.97);
}

[data-vn-submit-icon] {
  display: inline-flex;
  transition: transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

[data-vn-submit-icon] svg,
[data-vn-control-icon] svg,
[data-vn-backlog-close] svg,
[data-vn-empty-icon] svg {
  display: block;
  width: 1em;
  height: 1em;
  overflow: visible;
}

[data-vn-submit]:hover:not(:disabled) [data-vn-submit-icon] {
  transform: translateX(2px);
}

[data-vn-empty-state] {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 2rem;
  color: var(--vn-muted-text);
  text-align: center;
  pointer-events: none;
}

[data-vn-empty-card] {
  display: grid;
  justify-items: center;
  gap: 0.8rem;
  max-width: 27rem;
  padding: 1.5rem 1.75rem 1.6rem;
  border: 1px solid var(--vn-panel-border);
  border-radius: 1rem;
  background-color: var(--vn-panel-bg);
  box-shadow: 0 1rem 2.6rem rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(1rem);
}

[data-vn-empty-icon] {
  display: grid;
  width: 2.75rem;
  height: 2.75rem;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--vn-accent) 40%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--vn-accent) 14%, transparent);
  color: var(--vn-accent);
  font-size: 1.25rem;
}

[data-vn-empty-text] {
  margin: 0;
  color: var(--vn-text);
  font-size: 0.95rem;
  line-height: 1.55;
  text-wrap: pretty;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85), 0 2px 8px rgba(0, 0, 0, 0.6);
}

@keyframes vn-spin {
  to { transform: rotate(1turn); }
}

@keyframes vn-spin-smooth {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

@keyframes vn-spinner-dash {
  0% {
    stroke-dasharray: 1 55;
    stroke-dashoffset: 0;
  }
  50% {
    stroke-dasharray: 40 16;
    stroke-dashoffset: -12;
  }
  100% {
    stroke-dasharray: 1 55;
    stroke-dashoffset: -56.55;
  }
}

@media (max-width: 640px) {
  :host {
    --vn-dialogue-width: 100%;
    --vn-dialogue-font-size: 1rem;
  }

  [data-vn-root] {
    /* Leave the dialogue box and its toolbar reachable below the reply area. */
    --vn-interaction-clearance: calc(var(--vn-control-size) + 13rem + var(--vn-nameplate-lift, 0rem));
    --vn-interaction-width: 100%;
    --vn-composer-width: 100%;
  }

  [data-vn-narrative] {
    padding: 0.75rem max(0.75rem, env(safe-area-inset-right)) max(0.75rem, env(safe-area-inset-bottom)) max(0.75rem, env(safe-area-inset-left));
  }

  [data-vn-dialogue] {
    min-height: 8rem;
    padding: 1.3rem 3.6rem 1.15rem 1.2rem;
    border-radius: 0.8rem;
  }

  [data-vn-interaction] {
    align-content: safe end;
    gap: 0.7rem;
    padding-top: max(3.75rem, env(safe-area-inset-top));
  }

  /* Status badges sit under the top bar; start the reply area below them. */
  [data-vn-root]:has([data-vn-status-stack] > *) [data-vn-interaction] {
    padding-top: calc(max(0.85rem, env(safe-area-inset-top)) + 7.25rem);
  }

  [data-vn-choice-list] {
    gap: 0.55rem;
    max-height: calc(100 * var(--vn-dvh, 1dvh) - var(--vn-interaction-clearance) - 8rem);
  }

  [data-vn-choice] {
    min-height: 3rem;
    padding: 0.7rem 1rem 0.7rem 1.2rem;
    font-size: 0.95rem;
  }

  [data-vn-input] {
    min-height: 5rem;
  }

  [data-vn-game-choices] {
    max-height: min(30 * var(--vn-vh, 1vh), 16rem);
    gap: 0.45rem;
    padding-right: 0;
    padding-left: 0;
  }

  [data-vn-game-group] {
    gap: 0.4rem;
  }

  [data-vn-game-choice] {
    min-height: 2.75rem;
    padding: 0.3rem 0.4rem 0.3rem 0.75rem;
    font-size: 0.85rem;
  }
}

@media (prefers-reduced-motion: no-preference) {
  [data-vn-scene-image] {
    transition: opacity var(--vn-transition-duration) ease;
  }

  /* "backwards" fill: the entrance never pins transform, so hover and press
     transforms keep working once it ends. */
  [data-vn-dialogue],
  [data-vn-choice],
  [data-vn-game-choices],
  [data-vn-input-form],
  [data-vn-empty-card] {
    animation: vn-enter var(--vn-transition-duration) cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
  }

  [data-vn-choice-list] li:nth-child(2) [data-vn-choice] { animation-delay: 45ms; }
  [data-vn-choice-list] li:nth-child(3) [data-vn-choice] { animation-delay: 90ms; }
  [data-vn-choice-list] li:nth-child(4) [data-vn-choice] { animation-delay: 135ms; }
  [data-vn-choice-list] li:nth-child(n + 5) [data-vn-choice] { animation-delay: 180ms; }

  [data-vn-continue][data-vn-ready="true"]:not(:hover) {
    animation: vn-continue-bob 1.4s ease-in-out infinite;
  }

  [data-vn-control="skip"][data-vn-active="true"] [data-vn-control-icon] {
    animation: vn-skip-nudge 0.7s ease-in-out infinite;
  }

  @keyframes vn-skip-nudge {
    0%, 100% { transform: translateX(0); }
    50% { transform: translateX(2px); }
  }

  [data-vn-badge] {
    animation: vn-badge-enter 220ms ease backwards;
  }

  [data-vn-badge-icon="check"] {
    animation: vn-badge-pop 320ms cubic-bezier(0.175, 0.885, 0.32, 1.275) both;
  }

  @keyframes vn-enter {
    from { opacity: 0; transform: translateY(0.6rem); }
    to { opacity: 1; transform: translateY(0); }
  }

  @keyframes vn-badge-enter {
    from { opacity: 0; transform: translateY(-0.35rem) scale(0.96); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }

  @keyframes vn-badge-pop {
    0% { transform: scale(0.5); opacity: 0; }
    65% { transform: scale(1.2); opacity: 1; }
    100% { transform: scale(1); }
  }

  @keyframes vn-pulse {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(0.22rem); }
  }

  /*
   * Shared decorative keyframes, referenced by preset CSS. All preset
   * animation is authored under this same no-preference media query and the
   * reduced-motion block below zeroes durations/iterations globally.
   */
  @keyframes vn-sparkle {
    0%, 100% { opacity: 0.4; transform: scale(0.8); }
    50% { opacity: 1; transform: scale(1.15); }
  }

  @keyframes vn-glow-breathe {
    0%, 100% { box-shadow: 0 1rem 3rem rgba(80, 45, 10, 0.5), inset 0 0 0 1px rgba(255, 236, 196, 0.08); }
    50% { box-shadow: 0 1rem 3.4rem rgba(120, 70, 15, 0.6), inset 0 0 0 1px rgba(255, 236, 196, 0.14); }
  }

  @keyframes vn-chevron-bob {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(0.18rem); }
  }

  @keyframes vn-console-caret {
    0%, 49% { opacity: 1; }
    50%, 100% { opacity: 0; }
  }

  @keyframes vn-led-blink {
    0%, 60% { opacity: 1; }
    61%, 100% { opacity: 0.18; }
  }

  @keyframes vn-hud-scan {
    0% { transform: translateY(-8rem); }
    100% { transform: translateY(110%); }
  }

  @keyframes vn-noir-sweep {
    0% { transform: translateX(-130%) skewX(-12deg); }
    100% { transform: translateX(150%) skewX(-12deg); }
  }

  @keyframes vn-film-flicker {
    0%, 100% { opacity: 0.02; }
    50% { opacity: 0.06; }
  }

  /*
   * Ornament micro-motion. Only the active preset's group is displayed, and
   * these selectors live inside the ornaments layer, so they never animate
   * page content. data-vn-anim-delay staggers the twinkle.
   */
  [data-vn-ornaments] [data-vn-anim="sparkle"] {
    animation: vn-sparkle 2.4s ease-in-out infinite;
    transform-box: fill-box;
    transform-origin: center;
  }

  [data-vn-ornaments] [data-vn-anim="led"] {
    animation: vn-led-blink 1.6s steps(1) infinite;
  }

  /* Effect intensity "off" also stills the decorative ornament twinkle. */
  [data-vn-root][data-vn-effect-intensity="off"] [data-vn-ornaments] [data-vn-anim] {
    animation: none;
  }

  [data-vn-anim-delay="0s"] { animation-delay: 0s; }
  [data-vn-anim-delay="0.6s"] { animation-delay: 0.6s; }
  [data-vn-anim-delay="1.2s"] { animation-delay: 1.2s; }
  [data-vn-anim-delay="1.8s"] { animation-delay: 1.8s; }
  [data-vn-anim-delay="0.3s"] { animation-delay: 0.3s; }

  /*
   * Camera & Screen Effects:
   * - Screen shake: Keyframe animation for impacts, earthquakes, shocks (300ms)
   * - Screen flashes: White and red fullscreen flashes
   * - Fade to black: Scene blackout transition
   */
  @keyframes vn-shake {
    0%, 100% {
      transform: translate3d(0, 0, 0);
    }
    15% {
      transform: translate3d(-4px, 2px, 0);
    }
    30% {
      transform: translate3d(4px, -3px, 0);
    }
    45% {
      transform: translate3d(-4px, -2px, 0);
    }
    60% {
      transform: translate3d(3px, 3px, 0);
    }
    75% {
      transform: translate3d(-2px, 1px, 0);
    }
    90% {
      transform: translate3d(2px, -1px, 0);
    }
  }

  .vn-shake,
  [data-vn-shake],
  [data-vn-root].vn-shake,
  [data-vn-root][data-vn-shake],
  [data-vn-scene].vn-shake,
  [data-vn-scene][data-vn-shake] {
    animation: vn-shake 300ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
  }

  @keyframes vn-flash-white {
    0% {
      opacity: 0.88;
      background-color: #ffffff;
    }
    100% {
      opacity: 0;
      background-color: #ffffff;
    }
  }

  @keyframes vn-flash-red {
    0% {
      opacity: 0.82;
      background-color: #e53935;
    }
    100% {
      opacity: 0;
      background-color: #e53935;
    }
  }

  @keyframes vn-fade-to-black {
    0% {
      opacity: 0;
      background-color: #000000;
    }
    35% {
      opacity: 1;
      background-color: #000000;
    }
    65% {
      opacity: 1;
      background-color: #000000;
    }
    100% {
      opacity: 0;
      background-color: #000000;
    }
  }

  [data-vn-flash].vn-flash-white,
  [data-vn-flash][data-vn-flash="white"] {
    background-color: #ffffff;
    animation: vn-flash-white 500ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards;
  }

  [data-vn-flash].vn-flash-red,
  [data-vn-flash][data-vn-flash="red"] {
    background-color: #e53935;
    animation: vn-flash-red 500ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards;
  }

  [data-vn-flash].vn-fade-to-black,
  [data-vn-flash][data-vn-flash="fade_to_black"],
  [data-vn-flash][data-vn-flash="black"] {
    background-color: #000000;
    animation: vn-fade-to-black 1000ms ease-in-out forwards;
  }
}

@media (prefers-reduced-motion: reduce) {
  /* Suppress disorienting vestibular camera motion effects while preserving UI loading spinners and timers */
  .vn-shake,
  [data-vn-shake],
  [data-vn-root].vn-shake,
  [data-vn-root][data-vn-shake],
  [data-vn-scene].vn-shake,
  [data-vn-scene][data-vn-shake] {
    animation: none !important;
    transform: none !important;
  }

  [data-vn-scene-image] {
    transform: none !important;
    transition: none !important;
  }

  [data-vn-scene-image].vn-zoom-in,
  [data-vn-scene-image][data-vn-zoom="in"],
  [data-vn-scene].vn-zoom-in [data-vn-scene-image],
  [data-vn-scene][data-vn-zoom="in"] [data-vn-scene-image],
  [data-vn-root].vn-zoom-in [data-vn-scene-image],
  [data-vn-root][data-vn-zoom="in"] [data-vn-scene-image],
  [data-vn-root][data-vn-effect="zoom_in"] [data-vn-scene-image] {
    transform: none !important;
    transition: none !important;
  }

  [data-vn-flash] {
    animation: none !important;
    opacity: 0 !important;
  }
}

/*
 * In-stage dialogue navigation & controls: Previous, Backlog, Auto-play, Skip.
 * The four buttons share one plate (a segmented strip) that straddles the
 * dialogue box's top edge. Each button carries a small inline-SVG icon and a
 * word; aria-pressed / data-vn-active mark Auto and Skip while they run.
 */
[data-vn-controls] {
  position: absolute;
  top: calc(-0.5 * var(--vn-control-size) - 0.55rem);
  right: 1.5rem;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 0.15rem;
  padding: 0.2rem;
  border: 1px solid var(--vn-chrome-border);
  border-radius: calc(var(--vn-control-radius) + 0.2rem);
  background: var(--vn-chrome-bg);
  box-shadow: 0 0.35rem 1.1rem rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(0.9rem) saturate(1.1);
  user-select: none;
}

@media (max-width: 640px) {
  [data-vn-controls] {
    /* Sit above the nameplate: strip height plus the nameplate overhang and a gap.
       On phones the strip spans the box so each button gets an even share. */
    top: calc(-1 * (var(--vn-control-size) + 2.15rem));
    right: 0.5rem;
    left: 0.5rem;
    gap: 0.1rem;
  }

  [data-vn-controls] > [data-vn-control] {
    flex: 1 1 0;
    min-width: 0;
  }

  /* Tighter word spacing so four labelled buttons fit 360px in every preset. */
  [data-vn-control] [data-vn-control-label] {
    font-size: min(1em, 0.74rem);
    font-variant: normal;
    letter-spacing: 0.02em;
    text-transform: none;
  }

  [data-vn-controls] > [data-vn-control] {
    padding-right: 0.4rem;
    padding-left: 0.4rem;
  }
}

/*
 * Touch: every reading control is at least 44 x 44 CSS px. Narrow screens
 * get the same size even when pointer emulation is missing, because they are
 * almost always touched. 2.8rem (44.8px) keeps a margin above 44px so
 * device-pixel rounding on 2.x/3x screens never reports 43.99px.
 */
@media (pointer: coarse), (max-width: 640px) {
  :host {
    --vn-control-size: 2.8rem;
  }

  [data-vn-control] {
    min-width: 2.8rem;
    padding-right: 0.7rem;
    padding-left: 0.7rem;
  }

  [data-vn-continue] {
    width: 2.8rem;
    height: 2.8rem;
  }

  [data-vn-backlog-close] {
    width: 2.8rem;
    height: 2.8rem;
  }
}

@media (max-width: 380px) {
  /* Very narrow phones: icons carry the meaning; labels stay for assistive tech via aria-label. */
  [data-vn-control] [data-vn-control-label] {
    font-size: 0.7rem;
  }

  [data-vn-control] {
    padding-right: 0.5rem;
    padding-left: 0.5rem;
  }
}

[data-vn-control] {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.38rem;
  min-height: var(--vn-control-size);
  padding: 0.25rem 0.7rem;
  border: 1px solid transparent;
  border-radius: var(--vn-control-radius);
  background: transparent;
  color: var(--vn-chrome-text);
  font-size: 0.76rem;
  font-weight: 650;
  letter-spacing: 0.03em;
  line-height: 1;
  text-transform: none;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, box-shadow 140ms ease, transform 120ms ease;
}

[data-vn-control]:hover:not(:disabled) {
  background: var(--vn-chrome-hover);
  color: var(--vn-text);
}

[data-vn-control]:active:not(:disabled) {
  transform: scale(0.95);
}

[data-vn-control][data-vn-active="true"],
[data-vn-control][aria-pressed="true"] {
  border-color: color-mix(in srgb, var(--vn-accent), white 25%);
  background-color: var(--vn-accent);
  background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.25), rgba(255, 255, 255, 0) 60%);
  color: var(--vn-accent-contrast);
  font-weight: 750;
  box-shadow: 0 0 0.85rem color-mix(in srgb, var(--vn-accent) 50%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.3);
}

[data-vn-control][data-vn-active="true"]:hover:not(:disabled) {
  background-color: color-mix(in srgb, var(--vn-accent), white 12%);
  color: var(--vn-accent-contrast);
}

[data-vn-control]:focus-visible {
  outline: 2px solid var(--vn-focus-ring);
  outline-offset: 2px;
}

[data-vn-control]:disabled {
  cursor: default;
  opacity: 0.4;
}

[data-vn-control-icon] {
  display: inline-flex;
  flex: none;
  font-size: 0.95rem;
  line-height: 1;
  opacity: 0.9;
}

/* While Auto runs, the countdown ring takes the play icon's place. */
[data-vn-control="auto"][data-vn-active="true"] [data-vn-control-icon] {
  display: none;
}

[data-vn-skip-description] {
  display: none;
}

/*
 * Auto-play animated countdown ring
 */
[data-vn-auto-ring] {
  display: none;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

[data-vn-control="auto"][data-vn-active="true"] [data-vn-auto-ring] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

[data-vn-auto-ring] svg {
  display: block;
  width: 14px;
  height: 14px;
}

.vn-auto-track {
  stroke: currentColor;
  opacity: 0.28;
}

.vn-auto-bar {
  stroke: currentColor;
  stroke-linecap: round;
  transform-origin: center;
  transform: rotate(-90deg);
}

/*
 * Fullscreen / Modal Dialogue History Backlog
 */
[data-vn-backlog] {
  position: absolute;
  inset: max(76px, calc(env(safe-area-inset-top) + 64px)) 12px max(12px, env(safe-area-inset-bottom));
  z-index: 20;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(ellipse 80% 50% at 50% 0%, color-mix(in srgb, var(--vn-accent) 10%, transparent), transparent 70%),
    rgba(8, 9, 15, 0.93);
  backdrop-filter: blur(1.5rem);
  padding: clamp(1.2rem, 3 * var(--vn-vw, 1vw), 3rem);
  color: var(--vn-text);
  animation: vn-fade-in 180ms ease forwards;
}

[data-vn-backlog][hidden] {
  display: none !important;
}

[data-vn-backlog-header] {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-shrink: 0;
  width: min(52rem, 100%);
  margin: 0 auto 1rem;
  /* The outer "Back to chat" button owns the top-right corner; keep Close clear
     of it when the centred header reaches that corner. */
  padding: 0 0 0.9rem;
  border-bottom: 1px solid color-mix(in srgb, var(--vn-accent) 35%, transparent);
}

[data-vn-backlog-title] {
  margin: 0;
  color: var(--vn-accent);
  font-size: 1.1rem;
  font-weight: 750;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

[data-vn-backlog-close] {
  display: grid;
  flex: none;
  place-items: center;
  width: max(44px, 2.4rem);
  height: max(44px, 2.4rem);
  padding: 0;
  border: 1px solid var(--vn-chrome-border);
  border-radius: 999px;
  background: var(--vn-chrome-bg);
  color: var(--vn-text);
  font-size: 1rem;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, transform 140ms ease;
}

[data-vn-backlog-close]:hover {
  border-color: var(--vn-accent);
  background: var(--vn-chrome-hover);
}

[data-vn-backlog-close]:active {
  transform: scale(0.94);
}

[data-vn-backlog-close]:focus-visible {
  outline: 2px solid var(--vn-focus-ring);
  outline-offset: 2px;
}

[data-vn-backlog-content] {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  width: min(52rem, 100%);
  margin: 0 auto;
  padding-right: 0.75rem;
  overflow-y: auto;
  overscroll-behavior: contain;
}

[data-vn-backlog-footer] {
  flex-shrink: 0;
  display: flex;
  justify-content: flex-end;
  width: min(52rem, 100%);
  margin: 0.75rem auto 0;
  padding-top: 0.75rem;
  border-top: 1px solid color-mix(in srgb, var(--vn-accent) 35%, transparent);
}
[data-vn-backlog-return] {
  min-height: 44px;
  padding: 0.5rem 1rem;
  border: 1px solid var(--vn-chrome-border);
  border-radius: 0.6rem;
  background: var(--vn-chrome-bg);
  color: var(--vn-text);
  font: inherit;
  cursor: pointer;
}
[data-vn-backlog-return]:focus-visible {
  outline: 2px solid var(--vn-focus-ring);
  outline-offset: 2px;
}

[data-vn-backlog-content]:focus-visible {
  outline: 2px solid var(--vn-focus-ring);
  outline-offset: 4px;
  border-radius: 0.5rem;
}

[data-vn-backlog-content]::-webkit-scrollbar {
  width: 6px;
}

[data-vn-backlog-content]::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--vn-accent) 45%, transparent);
  border-radius: 3px;
}

[data-vn-backlog-item] {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.85rem 1.1rem 0.9rem 1.2rem;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 0.75rem;
  background: rgba(255, 255, 255, 0.04);
  box-shadow: inset 3px 0 0 var(--vn-accent);
}

/* The newest entry (closest to the current line) reads a little brighter. */
[data-vn-backlog-item]:last-child {
  border-color: color-mix(in srgb, var(--vn-accent) 30%, transparent);
  background: color-mix(in srgb, var(--vn-accent) 7%, rgba(255, 255, 255, 0.03));
}

[data-vn-backlog-speaker] {
  color: var(--vn-accent);
  font-size: 0.78rem;
  font-weight: 750;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

[data-vn-backlog-text] {
  margin: 0;
  color: var(--vn-text);
  font-size: 1.02rem;
  line-height: 1.6;
}

@keyframes vn-fade-in {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  [data-vn-backlog] {
    animation: none;
  }

  [data-vn-choice],
  [data-vn-game-choice],
  [data-vn-control],
  [data-vn-submit],
  [data-vn-continue],
  [data-vn-badge] {
    transition-property: background-color, border-color, color, box-shadow, opacity;
  }

  [data-vn-choice]:hover:not(:disabled),
  [data-vn-choice]:focus-visible,
  [data-vn-choice]:active:not(:disabled),
  [data-vn-game-choice]:hover:not(:disabled),
  [data-vn-submit]:hover:not(:disabled) {
    transform: none;
  }
}

${VN_EFFECTS_CSS}

${VN_TEXT_EFFECTS_CSS}

/* Compact reading controls and opt-in reader sheet. */
[data-vn-root][data-vn-preset] [data-vn-controls] > [data-vn-control] {
  min-height: 44px; min-width: 44px; padding: .2rem .45rem; font-size: .7rem; gap: .25rem;
}
[data-vn-root][data-vn-letterbox="true"] [data-vn-scene]::before,
[data-vn-root][data-vn-letterbox="true"] [data-vn-scene]::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  height: 7.5%;
  min-height: 28px;
  max-height: 72px;
  background: #040507;
  pointer-events: none;
  z-index: 2;
}
[data-vn-root][data-vn-letterbox="true"] [data-vn-scene]::before { top: 0; border-bottom: 1px solid rgba(255,255,255,0.06); }
[data-vn-root][data-vn-letterbox="true"] [data-vn-scene]::after { bottom: 0; border-top: 1px solid rgba(255,255,255,0.06); }
[data-vn-sheet-tools][hidden], [data-vn-show-text][hidden] { display: none !important; }
[data-vn-resume-notice] { position: absolute; z-index: 8; top: calc(max(0.75rem, env(safe-area-inset-top)) + 3.35rem); left: max(0.75rem, env(safe-area-inset-left)); right: auto; max-width: calc(100% - 10.5rem); display: inline-flex; align-items: center; flex-wrap: wrap; gap: 0.45rem; padding: 0.35rem 0.7rem; border-radius: 999px; border: 1px solid var(--vn-chrome-border); background: var(--vn-chrome-bg); backdrop-filter: blur(0.8rem); box-shadow: 0 0.25rem 0.9rem rgba(0,0,0,0.35); color: var(--vn-text); font-size: 0.78rem; }
[data-vn-resume-notice] button { min-height: 34px; padding: 0.2rem 0.65rem; background: color-mix(in srgb, var(--vn-accent) 22%, var(--vn-chrome-bg)); color: var(--vn-text); border: 1px solid color-mix(in srgb, var(--vn-accent) 55%, var(--vn-chrome-border)); border-radius: 999px; font: 600 0.75rem/1.2 var(--vn-font-family); cursor: pointer; }
[data-vn-sheet-tools] { display: flex; align-items: center; justify-content: center; gap: .4rem; flex-shrink: 0; position: relative; }
[data-vn-sheet-tools] button, [data-vn-show-text] {
  min-height: 44px; min-width: 44px; border: 1px solid var(--vn-chrome-border); border-radius: .5rem;
  background: var(--vn-panel-solid); color: var(--vn-text); font: inherit; padding: .35rem .5rem;
}
[data-vn-sheet-handle] { touch-action: none; cursor: ns-resize; }
[data-vn-sheet-tools] svg, [data-vn-show-text] svg, [data-vn-hide-text] svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
[data-vn-hide-text] { position: absolute; right: 0; }
[data-vn-show-text] { position: absolute; z-index: 8; bottom: max(1rem, env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%); }
[data-vn-root][data-vn-adjustable-sheet="true"] { --vn-interaction-clearance: calc(var(--vn-sheet-height) + 3rem); }
[data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-narrative],
[data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-interaction] { bottom: max(var(--vn-sheet-keyboard-inset, 0px), var(--reader-keyboard-inset, 0px)); }
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-narrative] {
  height: calc(var(--vn-sheet-height) + 3rem); box-sizing: border-box; grid-template-rows: minmax(0, 1fr);
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-dialogue] {
  height: var(--vn-sheet-height); min-height: 0; display: flex; flex-direction: column; gap: .4rem;
  padding: .6rem .75rem; background: transparent; overflow: visible; isolation: isolate; container-type: inline-size;
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-dialogue]::before {
  content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit;
  display: block; width: 100%; height: 100%; margin: 0; border: 0; transform: none; animation: none; box-shadow: none;
  background: var(--vn-dialogue-bg); opacity: var(--caption-opacity, var(--vn-sheet-opacity, 0.9)); pointer-events: none;
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-dialogue]::after { display: none; }
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-controls] {
  position: static; flex-shrink: 0; width: 100%; min-height: 40px; box-sizing: border-box; justify-content: space-between; padding: .15rem .3rem; gap: .15rem; border-radius: .7rem;
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-controls] > [data-vn-control] {
  flex: 1 1 0; min-width: 40px; min-height: 40px; width: auto; padding: .2rem; font-size: .7rem; gap: .25rem; border-radius: .5rem;
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-sheet-tools] button {
  min-width: 44px; min-height: 44px; max-width: 100%; font-size: .8rem; padding: .3rem; line-height: 1.2; display: grid; place-items: center; border: 0; background: transparent; box-shadow: none;
}
@container (max-width: 350px) {
  [data-vn-controls] [data-vn-control-label] { display: none; }
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-speaker] {
  top: -1.25rem; left: .75rem; max-width: calc(100% - 1.5rem); min-height: 1.8rem;
  padding: .25rem .65rem; font-size: .78rem; font-weight: 650; letter-spacing: .02em;
  text-transform: none; color: var(--vn-text); background: var(--vn-panel-solid);
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis; display: block;
  border: 1px solid var(--vn-dialogue-border); border-radius: .5rem; box-shadow: none;
}
[data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-dialogue-text] {
  min-height: 0; flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; user-select: text;
}
[data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-dialogue-footer] { flex-shrink: 0; min-height: 44px; padding-right: 54px; margin-top: 0; align-items: center; }
[data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-continue] { bottom: .6rem; right: .75rem; width: 44px; height: 44px; }
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout="image-first"] [data-vn-scene] { bottom: calc(var(--vn-caption-content-limit, var(--vn-sheet-height)) + var(--vn-scene-clearance, 3.5rem) + max(var(--vn-sheet-keyboard-inset, 0px), var(--reader-keyboard-inset, 0px))); }
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-text-hidden="true"] [data-vn-narrative] { visibility: hidden; pointer-events: none; }
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-text-hidden="true"] [data-vn-scene] { bottom: 0; }
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-text-hidden="true"] { --vn-interaction-clearance: 5rem; }
[data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-show-text] { bottom: calc(max(1rem, env(safe-area-inset-bottom)) + max(var(--vn-sheet-keyboard-inset, 0px), var(--reader-keyboard-inset, 0px))); }
/* Icon toolbar and a readable speaker badge, independent of navigation width. */
[data-vn-root][data-vn-preset] [data-vn-controls] [data-vn-control-label] { display: none; }
[data-vn-root][data-vn-preset] [data-vn-controls] [data-vn-control-icon] { display: inline-flex; }
[data-vn-sheet-header] { display: contents; }
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-sheet-header] {
  display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px; align-items: center;
  flex-shrink: 0; gap: .1rem; min-height: 44px; padding-bottom: .25rem;
  border-bottom: 1px solid color-mix(in srgb, var(--vn-accent) 35%, var(--vn-dialogue-border));
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-sheet-tools] { width: 44px; grid-column: 1; grid-row: 1; }
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-speaker] {
  position: absolute; top: -1.58rem; left: .9rem; max-width: min(13rem, calc(100% - 1.8rem)); min-height: 1.52rem;
  padding: .18rem .68rem; box-sizing: border-box; border: 1px solid var(--vn-dialogue-border);
  background: var(--vn-panel-solid); border-radius: .5rem; box-shadow: 0 2px 8px #0002;
  font-size: .8rem; line-height: 1.3; letter-spacing: .025em; font-variant: normal;
  color: var(--vn-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-speaker]::before,
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-speaker]::after { display: none; }
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-sheet-header] [data-vn-controls] {
  grid-column: 2; grid-row: 1; position: static; width: 100%; min-width: 0; min-height: 44px;
  padding: 0; gap: 0; justify-content: center; border: 0; transform: none; inset: auto;
  background: transparent; box-shadow: none; backdrop-filter: none;
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-sheet-header] [data-vn-control] {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 44px;
  width: 44px; min-width: 44px; min-height: 44px; height: 44px; padding: 0;
  border-radius: .5rem; font-size: .85rem; transition: background-color .15s ease;
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-control-icon] { width: 20px; height: 20px; }
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-control-icon] svg { width: 20px; height: 20px; }
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-hide-text] {
  grid-column: 3; grid-row: 1; position: static; display: grid; place-items: center; width: 44px; height: 44px;
  padding: 0; border: 0; border-radius: .5rem; background: transparent; color: var(--vn-chrome-text); box-shadow: none;
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-dialogue] {
  border: 1px solid var(--vn-dialogue-border); border-radius: .7rem;
  box-shadow: 0 .6rem 2rem rgba(0,0,0,.22), inset 0 0 0 3px color-mix(in srgb, var(--vn-dialogue-border) 35%, transparent);
}
[data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-dialogue-text] { padding: .4rem .25rem; scrollbar-width: thin; scrollbar-color: var(--vn-accent) transparent; }
/* Tiny phones keep full touch targets: speaker/resize/hide above navigation. */
@container (max-width: 310px) {
  [data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-sheet-header]:has([data-vn-references]:not([hidden])) [data-vn-controls] { grid-column: 1 / -1; grid-row: 2; }
  [data-vn-root][data-vn-adjustable-sheet="true"][data-vn-reader-layout] [data-vn-sheet-header]:has([data-vn-references]:not([hidden])) [data-vn-speaker] {
    position: static; grid-column: 2; grid-row: 1; min-width: 0; max-width: 100%; justify-self: start; margin: 0 .25rem;
  }
}
@container (min-width: 500px) {
  [data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-continue] { width: 120px; border-radius: .5rem; }
  [data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-continue]::before { content: "Continue ›"; width: auto; height: auto; border: 0; transform: none; margin: 0; font: inherit; }
  [data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-dialogue-footer] { padding-right: 130px; }
}
@media (max-height: 420px) {
  [data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-dialogue] { overflow-y: auto; }
  [data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-dialogue-text] { flex: 1 1 0; min-height: 3.2em; }
}

/* Complete pages keep every panel, even when ordinary pictures fill the stage. */
[data-vn-root][data-vn-page="true"] [data-vn-scrim] { display: none; }
[data-vn-page-backdrop] { position: absolute; inset: -5%; width: 110%; height: 110%; object-fit: cover; filter: blur(24px) brightness(.35); pointer-events: none; opacity: .7; }
[data-vn-root][data-vn-page="true"] [data-vn-scene] { top: 4.5rem; bottom: calc(var(--vn-caption-content-limit, var(--vn-sheet-height, 11.5rem)) + var(--vn-scene-clearance, 3.5rem) + max(var(--vn-sheet-keyboard-inset, 0px), var(--reader-keyboard-inset, 0px))); }
[data-vn-root][data-vn-page="true"] [data-vn-scene-image] { object-fit: contain !important; transform: none !important; }
[data-vn-page-view] { position: absolute; z-index: 8; top: 4.7rem; left: .65rem; width: 44px; height: 44px; padding: 0; border: 1px solid var(--vn-panel-border); border-radius: var(--vn-button-radius, .65rem); background: var(--vn-panel-bg); color: var(--vn-text); font-size: 1.4rem; cursor: pointer; }
[data-vn-page-view]:focus-visible { outline: 2px solid var(--vn-accent); outline-offset: 3px; }
[data-vn-root][data-vn-page="true"][data-vn-text-hidden="true"] [data-vn-scene],
[data-vn-root][data-vn-page="true"][data-vn-page-focus="true"] [data-vn-scene] { bottom: 0; }
[data-vn-root][data-vn-page-focus="true"] [data-vn-narrative],
[data-vn-root][data-vn-page-focus="true"] [data-vn-interaction],
[data-vn-root][data-vn-page-focus="true"] [data-vn-composer] { visibility: hidden; pointer-events: none; }

/* Clip the reply area's scrolling above the reader toolbar, including short
   landscape screens. Padding alone lets scrollable controls cover the toolbar. */
[data-vn-root][data-vn-adjustable-sheet="true"]:not([data-vn-text-hidden="true"]):has([data-vn-interaction]:not([hidden])) {
  --vn-reply-sheet-height: min(var(--vn-sheet-height), max(9rem, calc(100 * var(--vn-dvh, 1dvh) - 20rem)));
  --vn-interaction-clearance: calc(var(--vn-reply-sheet-height) + 3rem);
}
[data-vn-root][data-vn-adjustable-sheet="true"]:not([data-vn-text-hidden="true"]):has([data-vn-interaction]:not([hidden])) [data-vn-narrative] { height: calc(var(--vn-reply-sheet-height) + 3rem); }
[data-vn-root][data-vn-adjustable-sheet="true"]:not([data-vn-text-hidden="true"]):has([data-vn-interaction]:not([hidden])) [data-vn-dialogue] { height: var(--vn-reply-sheet-height); }
[data-vn-root][data-vn-preset] [data-vn-interaction] {
  top: max(4.5rem, env(safe-area-inset-top));
  bottom: calc(var(--vn-interaction-clearance) + max(var(--vn-sheet-keyboard-inset, 0px), var(--reader-keyboard-inset, 0px)));
  padding-top: .5rem;
  padding-bottom: 1rem;
  min-height: 0;
}
[data-vn-game-moves] { width: var(--vn-composer-width); max-width: 100%; }
[data-vn-game-moves] > summary { min-height:44px; cursor:pointer; padding:.65rem .85rem; border:1px solid var(--vn-panel-border); border-radius:.8rem; background:var(--vn-panel-bg); color:var(--vn-text); box-sizing:border-box; }
[data-vn-game-move-row] { display:flex; align-items:stretch; gap:.4rem; }
[data-vn-game-move-row] [data-vn-game-choice] { flex:1; min-width:0; }
[data-vn-game-provider] { display:block; margin-top:.25rem; font-size:.75em; opacity:.75; }
[data-vn-edit-game-move], [data-vn-game-detail-toggle] { flex:none; width:44px; min-height:44px; padding:0; color:var(--vn-text); background:var(--vn-button-bg); border:1px solid var(--vn-panel-border); border-radius:.65rem; font-size:1.15rem; cursor:pointer; }
[data-vn-game-detail] { margin:.25rem 0 .45rem; padding:.5rem .75rem; border-radius:.6rem; border:1px solid var(--vn-panel-border); background:var(--vn-panel-bg); color:var(--vn-text); font-size:.84rem; line-height:1.45; }
[data-vn-game-detail][hidden] { display:none; }
[data-vn-game-cancel] { width:100%; min-height:44px; padding:.55rem .85rem; margin-bottom:.45rem; border-radius:.65rem; border:1px solid var(--vn-accent); background:color-mix(in srgb, var(--vn-accent) 16%, var(--vn-panel-bg)); color:var(--vn-text); font:inherit; font-weight:600; cursor:pointer; }
[data-vn-move-draft] { width:var(--vn-composer-width); max-width:100%; padding:.85rem; box-sizing:border-box; border:1px solid var(--vn-panel-border); border-radius:.8rem; color:var(--vn-text); background:var(--vn-panel-bg); }
[data-vn-move-draft] p { font-size:.85rem; line-height:1.5; }
[data-vn-move-draft] label { display:block; }
[data-vn-move-draft] textarea { box-sizing:border-box; width:100%; min-height:90px; margin:.5rem 0; padding:.6rem; font:16px/1.5 var(--vn-font-family,system-ui); color:inherit; background:var(--vn-dialogue-bg); border:1px solid var(--vn-panel-border); border-radius:.5rem; }
[data-vn-root]:not([data-vn-adjustable-sheet="true"]) [data-vn-dialogue-text] { max-height:min(22rem,max(3.2em,calc(100 * var(--vn-dvh,1dvh) - 16rem))); overflow-y:auto; overscroll-behavior:contain; }
[data-vn-move-draft] button { min-height:44px; margin:3px; padding:.5rem .75rem; font:inherit; color:inherit; background:var(--vn-button-bg); border:1px solid var(--vn-panel-border); border-radius:.5rem; cursor:pointer; }
[data-vn-game-moves] summary:focus-visible,[data-vn-edit-game-move]:focus-visible,[data-vn-move-draft] :focus-visible { outline:2px solid var(--vn-accent); outline-offset:2px; }
[data-vn-ambient] { transition: opacity 600ms ease; }
[data-vn-scene-hud] {
  position: absolute; z-index: 4; top: max(0.85rem, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%);
  display: flex; flex-wrap: nowrap; align-items: center; justify-content: flex-end; gap: 0.38rem;
  max-width: min(42rem, calc(100 * var(--vn-vw, 1vw) - 16rem)); overflow-x: auto; scrollbar-width: none; pointer-events: none;
}
[data-vn-scene-hud]::-webkit-scrollbar { display: none; }
[data-vn-root][data-vn-adjustable-sheet="true"] [data-vn-scene-hud] {
  top: auto; left: auto; transform: none;
  bottom: calc(var(--vn-sheet-height, 11.5rem) + 0.55rem + max(var(--vn-sheet-keyboard-inset, 0px), var(--reader-keyboard-inset, 0px)));
  right: max(0.85rem, env(safe-area-inset-right));
  max-width: calc(100% - 9.5rem);
}
[data-vn-root][data-vn-text-hidden="true"] [data-vn-scene-hud],
[data-vn-root][data-vn-page="true"] [data-vn-scene-hud],
[data-vn-root]:has([data-vn-interaction]:not([hidden])) [data-vn-scene-hud],
[data-vn-root]:has([data-vn-backlog]:not([hidden])) [data-vn-scene-hud],
[data-vn-root]:has([data-vn-dossier]:not([hidden])) [data-vn-scene-hud] {
  display: none !important;
}
[data-vn-hud-pill] {
  pointer-events: auto; flex: none; display: inline-flex; align-items: center; gap: 0.32rem; min-height: 1.75rem; padding: 0.2rem 0.62rem;
  border: 1px solid var(--vn-chrome-border); border-radius: 999px; background: var(--vn-chrome-bg); color: var(--vn-text);
  font: 600 0.73rem/1.2 var(--vn-font-family); cursor: pointer; box-shadow: 0 0.2rem 0.7rem rgba(0,0,0,0.32);
  backdrop-filter: blur(0.8rem); transition: transform 150ms ease, border-color 150ms ease, background-color 150ms ease;
}
[data-vn-hud-pill]:hover { border-color: var(--vn-accent); background: var(--vn-chrome-hover); transform: translateY(-1px); }
[data-vn-hud-pill][data-pinned="true"] { border-color: color-mix(in srgb, var(--vn-accent) 65%, transparent); }
[data-vn-hud-pill] [data-vn-hud-icon] { color: var(--vn-accent); font-size: 0.78rem; }
@media (max-width: 640px) {
  [data-vn-root]:not([data-vn-adjustable-sheet="true"]) [data-vn-scene-hud] { top: calc(max(0.75rem, env(safe-area-inset-top)) + 3.4rem); max-width: calc(100% - 1.5rem); }
  [data-vn-hud-pill] { min-height: 1.7rem; font-size: 0.71rem; padding: 0.18rem 0.54rem; }
}
[data-vn-root][data-vn-sheet-detent="compact"] [data-vn-dialogue-body] {
  max-height: 22px;
  overflow: hidden;
}
[data-vn-root][data-vn-sheet-detent="compact"] [data-vn-dialogue-text] {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
@media (max-width: 760px) {
  [data-vn-controls] {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: calc(env(safe-area-inset-bottom, 0px) + var(--reader-keyboard-inset, 0px));
  }
  [data-vn-controls] button {
    min-width: 44px;
    min-height: 44px;
    flex: 1 1 0;
  }
  [data-vn-controls] [data-vn-control-secondary-label] {
    display: none;
  }
}
[data-vn-clean-toggle] {
  margin-left: auto; display: inline-grid; place-items: center; width: 2rem; height: 2rem; min-width: 2rem; min-height: 2rem; padding: 0;
  border: 1px solid var(--vn-chrome-border); border-radius: 999px; background: rgba(255,255,255,0.06); color: var(--vn-muted-text);
  cursor: pointer; transition: color 140ms ease, border-color 140ms ease, background-color 140ms ease, transform 140ms ease;
}
[data-vn-clean-toggle]:hover { color: var(--vn-text); border-color: var(--vn-accent); background: var(--vn-chrome-hover); transform: scale(1.06); }
[data-vn-clean-restore] {
  position: absolute; z-index: 15; bottom: max(1.1rem, env(safe-area-inset-bottom)); right: max(1.1rem, env(safe-area-inset-right));
  display: inline-flex; align-items: center; gap: 0.45rem; min-height: 2.6rem; padding: 0.45rem 0.95rem;
  border: 1px solid var(--vn-chrome-border); border-radius: 999px; background: var(--vn-chrome-bg); color: var(--vn-text);
  font: 650 0.8rem/1 var(--vn-font-family); cursor: pointer; box-shadow: 0 0.35rem 1.1rem rgba(0,0,0,0.42); backdrop-filter: blur(0.8rem);
}
[data-vn-clean-restore]:hover { border-color: var(--vn-accent); }
[data-vn-backlog-item] { position: relative; border-left: 2px solid color-mix(in srgb, var(--vn-accent) 42%, transparent); padding-left: 0.85rem; }
[data-vn-backlog-item][data-vn-step]::after {
  content: "#" attr(data-vn-step); position: absolute; top: 0.75rem; right: 0.85rem;
  font: 600 0.7rem/1 var(--vn-font-family); color: var(--vn-muted-text); opacity: 0.65;
}
[data-vn-root][data-vn-clean-view="true"] [data-vn-narrative],
[data-vn-root][data-vn-clean-view="true"] [data-vn-interaction],
[data-vn-root][data-vn-clean-view="true"] [data-vn-status-stack],
[data-vn-root][data-vn-clean-view="true"] [data-vn-scene-hud],
[data-vn-root][data-vn-clean-view="true"] [data-vn-resume-notice] {
  visibility: hidden !important; pointer-events: none !important;
}

[data-vn-compose-toggle] {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  min-width: 30px;
  min-height: 30px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid var(--vn-shell-border, rgba(255,255,255,0.18));
  background: var(--vn-shell-button, rgba(255,255,255,0.08));
  color: var(--vn-shell-text, inherit);
  cursor: pointer;
  flex: none;
  margin-left: auto;
  transition: border-color 140ms ease, background-color 140ms ease, transform 120ms ease;
}
[data-vn-compose-toggle]:hover {
  border-color: var(--vn-shell-accent, #86dbb2);
  color: var(--vn-shell-accent, #86dbb2);
}
[data-vn-compose-badge] {
  position: absolute;
  top: -2px;
  right: -2px;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--vn-shell-accent, #86dbb2);
  box-shadow: 0 0 8px var(--vn-shell-accent, #86dbb2);
}
[data-vn-quick-reply] {
  display: grid;
  gap: 8px;
  padding: 12px 14px;
  margin-bottom: 8px;
  border-radius: min(var(--vn-shell-radius, 14px), 16px);
  border: 1px solid var(--vn-shell-border, rgba(255,255,255,0.22));
  background: color-mix(in srgb, var(--vn-shell-panel, #0e181c) 92%, transparent);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  color: var(--vn-shell-text, #f4f6fb);
  box-shadow: 0 12px 32px rgba(0,0,0,0.45);
  pointer-events: auto;
}
[data-vn-quick-reply][hidden] { display: none !important; }
[data-vn-quick-reply-head] {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--vn-shell-accent, #86dbb2);
}
[data-vn-quick-reply-close] {
  min-width: 30px;
  min-height: 30px;
  border-radius: 999px;
  border: 1px solid var(--vn-shell-border, rgba(255,255,255,0.16));
  background: transparent;
  color: inherit;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}
[data-vn-quick-reply-input] {
  width: 100%;
  box-sizing: border-box;
  min-height: 74px;
  resize: vertical;
  border-radius: 10px;
  border: 1px solid var(--vn-shell-border, rgba(255,255,255,0.2));
  background: var(--vn-shell-field, rgba(0,0,0,0.28));
  color: inherit;
  font: inherit;
  font-size: 14px;
  padding: 9px 11px;
}
[data-vn-quick-reply-actions] {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
[data-vn-quick-reply-actions] button {
  min-height: 36px;
  padding: 6px 13px;
  border-radius: 9px;
  border: 1px solid var(--vn-shell-border, rgba(255,255,255,0.2));
  background: var(--vn-shell-button, rgba(255,255,255,0.08));
  color: inherit;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
[data-vn-quick-reply-send] {
  background: var(--vn-shell-accent, #86dbb2) !important;
  color: var(--vn-shell-accent-contrast, #041624) !important;
  border-color: transparent !important;
}
.vn-commute-bar {
  position: relative;
  z-index: 25;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  margin: 0 auto 8px;
  width: min(560px, calc(100% - 20px));
  border-radius: 14px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.2));
  background: var(--vn-shell-panel, rgba(12, 18, 26, 0.92));
  color: var(--vn-shell-text, #f4f7ee);
  box-shadow: var(--vn-shell-shadow, 0 8px 24px rgba(0, 0, 0, 0.35));
}
.vn-commute-bar[hidden] {
  display: none;
}
.vn-commute-status {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: var(--vn-shell-accent, #dcebad);
}
.vn-commute-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.vn-commute-btn {
  min-width: 44px;
  min-height: 44px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.18));
  background: var(--vn-shell-button, rgba(255, 255, 255, 0.08));
  color: var(--vn-shell-text, #f4f7ee);
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}
.vn-commute-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.vn-commute-play[aria-pressed="true"] {
  background: var(--vn-shell-accent, #86dbb2);
  color: var(--vn-shell-accent-contrast, #041624);
  border-color: transparent;
}
[data-vn-beat-pills] {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0 0 8px;
  align-items: center;
}
[data-vn-beat-pills][hidden] {
  display: none !important;
}
.vn-beat-prop-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  max-width: 100%;
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 48%, transparent);
  background: color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 14%, var(--vn-shell-panel, rgba(16, 22, 32, 0.85)));
  color: var(--vn-shell-text, #f4f7ee);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.25;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: border-color 0.14s ease, background-color 0.14s ease, transform 0.12s ease;
}
.vn-beat-prop-pill::after {
  content: "";
  position: absolute;
  inset: -7px -2px;
}
.vn-beat-prop-pill:hover {
  border-color: var(--vn-shell-accent, #86dbb2);
  background: color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 22%, var(--vn-shell-panel, rgba(16, 22, 32, 0.9)));
}
.vn-beat-prop-pill:active {
  transform: scale(0.97);
}
.vn-beat-prop-pill:focus-visible {
  outline: 2px solid var(--vn-shell-accent, #86dbb2);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .vn-beat-prop-pill { transition: none; }
  .vn-beat-prop-pill:active { transform: none; }
}
.vn-beat-fate-pill {
  cursor: pointer;
  font-weight: 600;
}
.vn-beat-fate-pill[data-vn-fate-pill="passed"] {
  border-color: color-mix(in srgb, #4ade80 50%, transparent);
  background: color-mix(in srgb, #4ade80 14%, var(--vn-shell-panel, rgba(16, 22, 32, 0.85)));
}
.vn-beat-fate-pill[data-vn-fate-pill="failed"] {
  border-color: color-mix(in srgb, #f87171 50%, transparent);
  background: color-mix(in srgb, #f87171 14%, var(--vn-shell-panel, rgba(16, 22, 32, 0.85)));
}
.vn-beat-fate-pill.vn-fate-tier-crit_success {
  border-color: color-mix(in srgb, #fbbf24 72%, transparent);
  background: color-mix(in srgb, #fbbf24 20%, var(--vn-shell-panel, rgba(16, 22, 32, 0.88)));
}
.vn-beat-fate-pill.vn-fate-tier-near_miss {
  border-color: color-mix(in srgb, #f59e0b 58%, transparent);
  background: color-mix(in srgb, #f59e0b 16%, var(--vn-shell-panel, rgba(16, 22, 32, 0.85)));
}
.vn-beat-fate-pill.vn-fate-tier-crit_failure {
  border-color: color-mix(in srgb, #ef4444 75%, transparent);
  background: color-mix(in srgb, #ef4444 22%, var(--vn-shell-panel, rgba(16, 22, 32, 0.9)));
}
@keyframes vn-die-roll {
  0% { transform: scale(0.76) rotate(-140deg); filter: brightness(1.1); }
  55% { transform: scale(1.08) rotate(22deg); filter: brightness(1.25); }
  80% { transform: scale(0.96) rotate(-8deg); }
  100% { transform: scale(1) rotate(0deg); filter: brightness(1); }
}
@keyframes vn-dice-pop-in {
  0% { opacity: 0; transform: translateY(6px) scale(0.97); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
[data-vn-dice-stage] {
  --vn-dice-accent: #4ade80;
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 10px;
  padding: 9px 12px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--vn-dice-accent) 48%, var(--vn-shell-border, rgba(255, 255, 255, 0.14)));
  background: linear-gradient(135deg, color-mix(in srgb, var(--vn-dice-accent) 12%, var(--vn-shell-panel, rgba(14, 19, 30, 0.94))) 0%, var(--vn-shell-panel, rgba(14, 19, 30, 0.96)) 100%);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.34), inset 0 0 16px color-mix(in srgb, var(--vn-dice-accent) 10%, transparent);
  color: var(--vn-shell-text, #f4f7ee);
  cursor: pointer;
  animation: vn-dice-pop-in 0.2s ease-out both;
}
[data-vn-dice-stage].vn-dice-tier-crit_success { --vn-dice-accent: #fbbf24; }
[data-vn-dice-stage].vn-dice-tier-success { --vn-dice-accent: #4ade80; }
[data-vn-dice-stage].vn-dice-tier-near_miss { --vn-dice-accent: #f59e0b; }
[data-vn-dice-stage].vn-dice-tier-failure { --vn-dice-accent: #f87171; }
[data-vn-dice-stage].vn-dice-tier-crit_failure { --vn-dice-accent: #ef4444; }
.vn-die-wrap {
  position: relative;
  flex-shrink: 0;
  width: 50px;
  height: 50px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.vn-die-svg {
  width: 50px;
  height: 50px;
  filter: drop-shadow(0 2px 8px color-mix(in srgb, var(--vn-dice-accent) 42%, transparent));
}
[data-vn-dice-stage].is-rolling .vn-die-svg {
  animation: vn-die-roll 0.56s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.vn-die-shell {
  fill: color-mix(in srgb, var(--vn-dice-accent) 20%, #101622);
  stroke: var(--vn-dice-accent);
  stroke-width: 2.2;
  stroke-linejoin: round;
}
.vn-die-facet {
  fill: color-mix(in srgb, var(--vn-dice-accent) 10%, transparent);
  stroke: color-mix(in srgb, var(--vn-dice-accent) 48%, #ffffff);
  stroke-width: 1;
  stroke-linejoin: round;
  opacity: 0.72;
}
.vn-die-number {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  color: #ffffff;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.65);
  pointer-events: none;
}
.vn-dice-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.vn-dice-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.vn-dice-badge {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--vn-dice-accent);
}
.vn-dice-close {
  border: none;
  background: transparent;
  color: var(--vn-shell-muted, #94a3b8);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  min-width: 24px;
  min-height: 24px;
  padding: 0;
}
.vn-dice-title {
  font-size: 13px;
  font-weight: 700;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.vn-dice-breakdown {
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  opacity: 0.85;
}
.vn-dice-note {
  font-size: 11.5px;
  opacity: 0.78;
  line-height: 1.3;
  margin-top: 1px;
}
@media (prefers-reduced-motion: reduce) {
  [data-vn-dice-stage],
  [data-vn-dice-stage].is-rolling .vn-die-svg {
    animation: none;
  }
}
[data-vn-thought-popover] {
  margin: 0 0 10px;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.14));
  border-left: 3px solid var(--vn-shell-accent, #86dbb2);
  background: color-mix(in srgb, var(--vn-shell-panel, rgba(16, 22, 32, 0.92)) 94%, transparent);
  color: var(--vn-shell-text, #f4f7ee);
  font-size: 12.5px;
  line-height: 1.45;
}
.vn-thought-popover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
  font-size: 11.5px;
}
.vn-thought-popover-head button {
  border: none;
  background: transparent;
  color: var(--vn-shell-muted, #94a3b8);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  min-width: 28px;
  min-height: 28px;
}
.vn-thought-popover-body {
  margin: 0;
  opacity: 0.94;
}
.vn-sage-term {
  text-decoration: underline dotted color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 75%, transparent);
  text-underline-offset: 3px;
}
[data-vn-caption-scene][data-vn-blueprint-trigger="true"] {
  cursor: pointer;
  border-radius: 6px;
  padding: 1px 6px;
  margin: -1px -4px;
  text-decoration: underline dotted color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 65%, transparent);
  text-underline-offset: 3px;
  transition: background-color 0.14s ease, color 0.14s ease;
}
[data-vn-caption-scene][data-vn-blueprint-trigger="true"]:hover {
  background: color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 16%, transparent);
}
[data-vn-caption-scene][data-vn-blueprint-trigger="true"]:focus-visible {
  outline: 2px solid var(--vn-shell-accent, #86dbb2);
  outline-offset: 2px;
}
.vn-blueprint-backdrop,
.vn-meanwhile-backdrop {
  position: fixed;
  inset: 0;
  z-index: 250;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
  background: var(--vn-shell-scrim, rgba(6, 10, 18, 0.72));
  backdrop-filter: blur(6px);
}
.vn-blueprint-panel,
.vn-meanwhile-sheet {
  width: min(520px, 100%);
  max-height: min(82vh, 660px);
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 14px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.16));
  background: var(--vn-shell-panel, rgba(13, 19, 30, 0.96));
  color: var(--vn-shell-text, #f4f7ee);
  overflow-y: auto;
}
.vn-blueprint-head,
.vn-meanwhile-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.vn-blueprint-title-wrap,
.vn-meanwhile-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.vn-blueprint-icon,
.vn-meanwhile-icon {
  display: inline-flex;
  color: var(--vn-shell-accent, #86dbb2);
  flex-shrink: 0;
}
.vn-blueprint-title,
.vn-meanwhile-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.01em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.vn-blueprint-close,
.vn-meanwhile-close {
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.14));
  background: transparent;
  color: var(--vn-shell-text, #f4f7ee);
  border-radius: 8px;
  min-width: 44px;
  min-height: 44px;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}
.vn-blueprint-floors {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.vn-blueprint-floor-pill {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--vn-shell-text, #f4f7ee);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}
.vn-blueprint-floor-pill.is-active {
  border-color: var(--vn-shell-accent, #86dbb2);
  background: color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 18%, transparent);
}
.vn-blueprint-canvas {
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 26%, rgba(255, 255, 255, 0.08));
  background:
    linear-gradient(to right, rgba(134, 219, 178, 0.06) 1px, transparent 1px) 0 0 / 18px 18px,
    linear-gradient(to bottom, rgba(134, 219, 178, 0.06) 1px, transparent 1px) 0 0 / 18px 18px,
    rgba(8, 13, 22, 0.92);
  padding: 8px;
}
.vn-blueprint-svg {
  display: block;
  width: 100%;
  height: auto;
  max-height: 250px;
}
.vn-bp-corridor-link {
  stroke: rgba(148, 163, 184, 0.35);
  stroke-width: 0.45;
  stroke-dasharray: 1 1;
}
.vn-bp-room {
  cursor: pointer;
}
.vn-bp-room-rect {
  fill: rgba(20, 30, 48, 0.85);
  stroke: rgba(148, 163, 184, 0.55);
  stroke-width: 0.45;
  transition: fill 0.14s ease, stroke 0.14s ease;
}
.vn-bp-room.is-current .vn-bp-room-rect {
  fill: color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 18%, rgba(16, 28, 44, 0.92));
  stroke: var(--vn-shell-accent, #86dbb2);
  stroke-width: 0.7;
}
.vn-bp-room.is-selected .vn-bp-room-rect {
  stroke: #fbbf24;
  stroke-width: 0.75;
}
.vn-bp-door {
  fill: #0b111d;
  stroke: #fbbf24;
  stroke-width: 0.35;
}
.vn-bp-room-label {
  fill: #e2e8f0;
  font-size: 2px;
  font-weight: 600;
  pointer-events: none;
}
.vn-bp-user-dot {
  fill: #38bdf8;
  stroke: #ffffff;
  stroke-width: 0.35;
}
.vn-bp-npc-dot {
  fill: #f472b6;
  stroke: #0f172a;
  stroke-width: 0.25;
}
.vn-blueprint-inspector {
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.12));
  background: var(--vn-shell-field, rgba(15, 23, 38, 0.65));
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.vn-blueprint-insp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}
.vn-blueprint-dim {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
}
.vn-blueprint-meta {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  opacity: 0.9;
}
.vn-blueprint-actions {
  margin-top: 4px;
  display: flex;
  justify-content: flex-end;
}
.vn-blueprint-lens-btn {
  padding: 6px 12px;
  min-height: 44px;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 55%, transparent);
  background: color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 16%, transparent);
  color: var(--vn-shell-text, #f4f7ee);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.vn-beat-meanwhile-pill {
  border-color: color-mix(in srgb, #c084fc 52%, transparent);
  background: color-mix(in srgb, #c084fc 14%, var(--vn-shell-panel, rgba(16, 22, 32, 0.85)));
}
.vn-meanwhile-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.vn-meanwhile-postcard {
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.14));
  background: var(--vn-shell-field, rgba(18, 25, 40, 0.72));
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.vn-meanwhile-post-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
}
.vn-meanwhile-kind {
  font-size: 11px;
  opacity: 0.76;
}
.vn-meanwhile-post-text {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.48;
  opacity: 0.94;
}
.vn-inv-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.vn-inv-label {
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  opacity: 0.72;
}
.vn-inv-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.vn-inv-chip {
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 12px;
  line-height: 1.3;
  border: 1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.16));
  background: var(--vn-shell-field, rgba(18, 25, 40, 0.72));
}
.vn-inv-chip.is-wealth {
  border-color: color-mix(in srgb, var(--vn-shell-accent, #86dbb2) 55%, transparent);
  font-weight: 650;
}
.vn-inv-chip.is-status {
  border-color: rgba(251, 191, 36, 0.45);
}
`;

export const VN_BASE_CSS = LEGACY_BASE_CSS + READER_STAGE_CSS + APERTURE_STAGE_CSS;
