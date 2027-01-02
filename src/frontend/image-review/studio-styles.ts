import { VN_SHELL_PRESET_TOKENS_CSS } from "../theme/palette-tokens.js";

export const STUDIO_REDESIGN_CSS = `
${VN_SHELL_PRESET_TOKENS_CSS}
:host {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 9;
  container-type: inline-size;
  --panel: var(--vn-shell-panel, #0e1522);
  --surface: var(--vn-shell-field, #141e30);
  --surface-subtle: color-mix(in srgb, var(--vn-shell-text, #eef3fa) 4.5%, transparent);
  --edge: var(--vn-shell-border, rgba(186, 212, 245, 0.16));
  --edge-strong: color-mix(in srgb, var(--vn-shell-text, #eef3fa) 24%, var(--vn-shell-border, rgba(186, 212, 245, 0.2)));
  --text: var(--vn-shell-text, #eef3fa);
  --muted: var(--vn-shell-muted, #9eb3ce);
  --accent: var(--vn-shell-accent, #9ec6f0);
  --accent-ink: var(--vn-shell-accent-contrast, #071322);
  --good: var(--vn-shell-good, #86dbb2);
  --good-bg: var(--vn-shell-good-bg, color-mix(in srgb, var(--good) 16%, transparent));
  --warn: var(--vn-shell-warn, #f5c462);
  --danger: var(--vn-shell-danger, #f28b82);
  --danger-bg: var(--vn-shell-danger-bg, color-mix(in srgb, var(--danger) 12%, transparent));
  font: 14px/1.45 var(--vn-shell-family, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);
  color: var(--text);
}
* { box-sizing: border-box; }
::selection { background: color-mix(in srgb, var(--accent) 32%, transparent); color: var(--text); }
select option { background: var(--panel); color: var(--text); }
[hidden] { display: none !important; }
button, input, textarea, select { font: inherit; color: inherit; caret-color: var(--accent); }
button { cursor: pointer; }
button:disabled { opacity: 0.45; cursor: default; }
button:focus-visible, select:focus-visible, textarea:focus-visible, input:focus-visible, summary:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.ico {
  width: 16px;
  height: 16px;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
  fill: none;
  flex: none;
}

/* Floating launcher (non-docked mode) */
[data-launch] {
  max-width: 140px;
  min-height: 44px;
  padding: 0 12px;
  position: absolute;
  top: 70px;
  right: max(12px, env(safe-area-inset-right));
  pointer-events: auto;
  background: var(--panel);
  border: 1px solid var(--edge-strong);
  border-radius: 10px;
  font-weight: 650;
}
[data-launch][data-waiting]:not([data-waiting="0"])::after {
  content: attr(data-waiting);
  position: absolute;
  top: -7px;
  right: -4px;
  min-width: 20px;
  height: 20px;
  padding: 0 4px;
  display: grid;
  place-items: center;
  border-radius: 999px;
  background: var(--accent);
  color: var(--accent-ink);
  font: 700 11px/1 system-ui;
  border: 1px solid var(--edge);
}

/* Studio Shell */
section {
  pointer-events: auto;
  position: absolute;
  right: 12px;
  top: 124px;
  width: min(860px, calc(100% - 24px));
  max-height: calc(100% - 144px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  overscroll-behavior: contain;
  border: 1px solid var(--edge-strong);
  border-radius: var(--vn-shell-radius, 16px);
  background: var(--vn-shell-surface-gradient, var(--panel));
  color: var(--text);
  box-shadow: var(--vn-shell-shadow, 0 24px 64px rgba(0, 0, 0, 0.35));
}
section small, section p { color: var(--muted); overflow-wrap: anywhere; }
@container (max-width: 600px) {
  section {
    inset: max(76px, calc(env(safe-area-inset-top) + 64px)) 8px calc(max(12px, env(safe-area-inset-bottom)) + var(--reader-keyboard-inset,0px));
    width: auto;
    max-height: none;
    border-radius: 14px;
  }
}

/* Header (Always visible including when docked!) */
[data-studio-header] {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: var(--panel);
  border-bottom: 1px solid var(--edge);
}
.studio-header-pager {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.studio-icon-btn {
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  border-radius: 10px;
  border: 1px solid var(--edge);
  background: var(--surface-subtle);
  display: grid;
  place-items: center;
  transition: background-color 140ms ease, border-color 140ms ease, transform 120ms ease;
}
.studio-icon-btn:hover:not(:disabled) {
  background: color-mix(in srgb, var(--accent) 14%, var(--surface-subtle));
  border-color: var(--edge-strong);
}
.studio-icon-btn:active:not(:disabled) { transform: scale(0.97); }
[data-header-pager-label] {
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding: 0 6px;
  white-space: nowrap;
}
[data-studio-title-wrap] {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}
[data-studio-title-wrap] h2 {
  margin: 0;
  font-family: var(--vn-shell-display-font, inherit);
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
[data-build] { font-size: 10.5px; opacity: 0.72; white-space: nowrap; }
.studio-header-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}
[data-header-replan] {
  min-height: 44px;
  padding: 0 11px;
  border-radius: 10px;
  border: 1px solid var(--edge-strong);
  background: var(--surface-subtle);
  color: var(--accent);
  font-size: 12.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  transition: border-color 140ms ease, background-color 140ms ease, transform 120ms ease;
}
[data-header-replan]:hover:not(:disabled) {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 10%, var(--surface-subtle));
}
[data-header-replan]:active:not(:disabled) { transform: scale(0.97); }

/* Pinned 3-Column Segmented Tab Bar */
[data-studio-tabs] {
  flex: none;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 6px 12px;
  background: var(--surface-subtle);
  border-bottom: 1px solid var(--edge);
}
.studio-tab-btn {
  min-height: 44px;
  padding: 0 8px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  font-size: 12.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}
.studio-tab-btn:hover { color: var(--text); }
.studio-tab-btn[aria-selected="true"] {
  background: var(--surface);
  color: var(--text);
  border-color: color-mix(in srgb, var(--accent) 55%, var(--edge-strong));
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.16);
}

/* Scroll Body */
[data-studio-body] {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  scrollbar-color: var(--edge-strong) transparent;
  scrollbar-width: thin;
}
.studio-tab-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.studio-tab-panel[hidden] { display: none !important; }

.picture-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
@container (min-width: 720px) {
  .picture-grid {
    display: grid;
    grid-template-columns: 340px minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }
}
.picture-left-col, .picture-right-col {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.studio-section-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--edge);
}
.studio-section-block:first-child {
  padding-top: 0;
  border-top: 0;
}

/* Hero Preview Stage (16:10) */
.hero-stage {
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--edge);
  background: #090d16;
}
[data-thumbnail] {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  position: relative;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  cursor: zoom-in;
}
[data-thumbnail]:disabled { opacity: 1; cursor: default; }
[data-thumbnail] img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
section[data-state="preparing"] [data-thumbnail]::after,
section[data-state="generating"] [data-thumbnail]::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent) 24%, transparent), transparent);
  animation: studioShimmer 1s infinite;
  pointer-events: none;
}
@keyframes studioShimmer {
  from { transform: translateX(-100%); }
  to { transform: translateX(100%); }
}
.hero-placeholder {
  width: 100%;
  height: 100%;
  background: linear-gradient(145deg, color-mix(in srgb, var(--accent) 16%, #0b111c), color-mix(in srgb, var(--accent) 30%, #17263a));
  display: grid;
  place-items: center;
  padding: 16px;
  text-align: center;
}
.hero-placeholder-title { font-size: 13.5px; font-weight: 700; color: #eef3fa; }
.hero-placeholder-sub { font-size: 11px; color: #b7cae2; margin-top: 4px; letter-spacing: 0.03em; }
.hero-top-badges {
  position: absolute;
  top: 8px;
  left: 8px;
  right: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  pointer-events: none;
  gap: 6px;
  z-index: 3;
}
.status-pill {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(8, 12, 20, 0.86);
  color: #eef3fa;
  border: 1px solid rgba(255, 255, 255, 0.28);
  backdrop-filter: blur(6px);
}
.status-pill[data-tone="good"] { color: #86dbb2; border-color: rgba(134, 219, 178, 0.52); }
.status-pill[data-tone="warn"] { color: #f5c462; border-color: rgba(245, 196, 98, 0.52); }
.status-pill[data-tone="danger"] { color: #f28b82; border-color: rgba(242, 139, 130, 0.52); }
.zoom-hint {
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: rgba(8, 12, 20, 0.86);
  border: 1px solid rgba(255, 255, 255, 0.24);
  color: #eef3fa;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  backdrop-filter: blur(6px);
}
.hero-caption-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--muted);
}
[data-paragraph] {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--muted);
}
[data-scene] {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* Compact 4-Column Thumbnail Filmstrip */
[data-picture-strip] {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}
.film-thumb {
  position: relative;
  padding: 0;
  border-radius: 8px;
  border: 2px solid transparent;
  background: var(--surface);
  aspect-ratio: 16 / 10;
  overflow: hidden;
  min-height: 44px;
  transition: border-color 140ms ease, transform 120ms ease;
}
.film-thumb:hover { border-color: var(--edge-strong); }
.film-thumb:active { transform: scale(0.97); }
.film-thumb[aria-pressed="true"] { border-color: var(--accent); }
.film-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.film-thumb-num {
  width: 100%;
  height: 100%;
  background: linear-gradient(145deg, color-mix(in srgb, var(--accent) 12%, #0e1726), color-mix(in srgb, var(--accent) 26%, #182a42));
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 700;
  color: #eef3fa;
}
.film-dot {
  position: absolute;
  bottom: 4px;
  right: 4px;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  border: 1px solid #080c14;
}
.film-dot[data-tone="good"] { background: #86dbb2; }
.film-dot[data-tone="warn"] { background: #f5c462; }
.film-dot[data-tone="danger"] { background: #f28b82; }

/* Inline Recovery & Prerequisite Banners */
[data-inline-recovery-card] {
  border-radius: 12px;
  border: 1px solid var(--danger);
  background: var(--danger-bg);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
[data-inline-recovery-card] strong { color: var(--danger); font-size: 13px; }
[data-image-prerequisite] {
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--accent) 40%, var(--edge));
  background: color-mix(in srgb, var(--accent) 8%, var(--surface-subtle));
  padding: 8px 10px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

/* Labels, Chips & 3-Select Compact Row */
.field-label {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 650;
  color: var(--muted);
  margin: 0;
}
.field-label-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.field-label-count {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-weight: 600;
}
.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.chip-btn {
  min-height: 36px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--edge);
  background: var(--surface-subtle);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: border-color 140ms ease, background-color 140ms ease, transform 120ms ease;
}
.chip-btn:hover:not(:disabled) { border-color: var(--edge-strong); }
.chip-btn:active:not(:disabled) { transform: scale(0.97); }
.chip-btn[aria-pressed="true"] {
  background: color-mix(in srgb, var(--accent) 18%, transparent);
  border-color: var(--accent);
  color: var(--accent);
}
.three-selects {
  display: grid;
  grid-template-columns: 2fr 1fr 0.78fr;
  gap: 8px;
}
.template-style-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  min-width: 0;
}
.template-style-pair > label { min-width: 0; }
@container (max-width: 440px) {
  .three-selects { grid-template-columns: 1fr 1fr; }
  .three-selects > :first-child { grid-column: 1 / -1; }
}
@container (max-width: 340px) {
  .three-selects { grid-template-columns: 1fr; }
  .template-style-pair { grid-template-columns: 1fr; }
}
.select-input, select {
  min-height: 44px;
  padding: 0 8px;
  border-radius: 10px;
  border: 1px solid var(--edge);
  background: var(--surface);
  color: var(--text);
  font-size: 12.5px;
  font-weight: 600;
  width: 100%;
}
[data-template-confirm] {
  padding: 10px;
  border-radius: 10px;
  border: 1px solid var(--warn);
  background: color-mix(in srgb, var(--warn) 10%, transparent);
  font-size: 12px;
}
[data-template-confirm] p { margin: 0 0 8px; color: var(--text); }

/* Inline AI Rewrite Bar */
[data-quick-rewrite-bar] {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  scroll-margin-block: 16px;
}
[data-quick-rewrite-bar] input {
  grid-column: 1 / -1;
  width: 100%;
  box-sizing: border-box;
}
[data-quick-rewrite-bar] button { min-height: 44px; }
[data-quick-rewrite-bar] {
  gap: 6px;
  align-items: center;
  margin-top: 2px;
}
[data-quick-rewrite-bar] input {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid var(--edge);
  background: var(--surface);
  font-size: 13px;
}

/* Live Prompt Diff Strip & Expandable Editor */
[data-live-prompt-strip] {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
[data-live-prompt-head] {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}
.prompt-strip-title {
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
[data-live-diff-badge] {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--good-bg);
  border: 1px solid var(--good);
  color: var(--good);
}
[data-live-prompt-preview] {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--surface);
  border: 1px solid var(--edge);
  font-size: 13px;
  line-height: 1.5;
  max-height: 120px;
  overflow-y: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
[data-live-prompt-preview] ins {
  text-decoration: none;
  background: var(--good-bg);
  color: var(--good);
  padding: 1px 4px;
  border-radius: 4px;
  font-weight: 600;
}
[data-live-prompt-preview] del {
  color: var(--muted);
  opacity: 0.75;
  padding: 0 2px;
}
[data-live-editor-wrap] {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 4px;
}
textarea {
  width: 100%;
  min-height: 88px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--edge);
  background: var(--surface);
  color: var(--text);
  resize: vertical;
  font-size: 13px;
  line-height: 1.45;
}
textarea[readonly] { opacity: 0.85; }
[data-positive] { min-height: 104px; transition: min-height 0.2s ease; }
[data-positive][data-expanded="true"] { min-height: 220px; }
[data-negative] { min-height: 58px; }
[data-budget-meter] {
  height: 5px;
  border-radius: 999px;
  background: var(--surface-subtle);
  overflow: hidden;
}
[data-budget-fill] {
  height: 100%;
  width: 0%;
  background: var(--accent);
  border-radius: 999px;
  transition: width 0.2s ease, background-color 0.2s ease;
}
[data-budget-fill][data-tone="warn"] { background: var(--warn); }
[data-budget-fill][data-tone="over"] { background: var(--danger); }
[data-validation] { display: block; color: var(--danger); font-size: 12px; }
[aria-invalid="true"] { border-color: var(--danger); }
[data-prompt-lint] { font-size: 11.5px; color: var(--warn); display: block; }
[data-prompt-lint]:empty { display: none; }

/* Scene Tab Grid */
.scene-head-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.scene-head-title { font-size: 13.5px; font-weight: 700; }
[data-picture-overview] { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
[data-studio-scene-grid] {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
@container (min-width: 620px) {
  [data-studio-scene-grid] { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.studio-scene-tile {
  text-align: left;
  padding: 8px;
  border-radius: 12px;
  border: 1px solid var(--edge);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: border-color 140ms ease, transform 120ms ease;
}
.studio-scene-tile:hover { border-color: var(--edge-strong); }
.studio-scene-tile:active { transform: scale(0.98); }
.studio-scene-tile[aria-current="true"] {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}
.studio-scene-tile-thumb {
  width: 100%;
  aspect-ratio: 16 / 10;
  border-radius: 8px;
  overflow: hidden;
  background: #0a101b;
}
.studio-scene-tile-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.studio-scene-tile-title { font-size: 12px; font-weight: 700; }
.studio-scene-tile-sub {
  font-size: 11px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Batch Triage Row (Scene Tab) */
[data-picture-triage] {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
[data-filter-attention][aria-pressed="true"] {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 18%, var(--surface-subtle));
  color: var(--accent);
}
[data-batch-call-bound] { flex: 1 1 100%; font-size: 11.5px; color: var(--muted); }
[data-retry-queue] {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
[data-queue-status] { flex: 1 1 100%; font-size: 11.5px; color: var(--muted); }

/* Advanced Tab Accordion Cards */
details.adv-box, [data-tab-panel="advanced"] details {
  border-radius: 12px;
  border: 1px solid var(--edge);
  background: var(--surface);
  padding: 0 12px;
  margin: 0;
}
details.adv-box summary, [data-tab-panel="advanced"] details > summary {
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: 650;
  font-size: 13px;
  cursor: pointer;
  list-style: none;
}
details.adv-box summary::-webkit-details-marker,
[data-tab-panel="advanced"] details > summary::-webkit-details-marker { display: none; }
details.adv-box summary::after,
[data-tab-panel="advanced"] details > summary::after {
  content: "▸";
  font-size: 12px;
  color: var(--muted);
  transition: transform 140ms ease;
}
details.adv-box[open] > summary::after,
[data-tab-panel="advanced"] details[open] > summary::after { transform: rotate(90deg); }
details.adv-box[open], [data-tab-panel="advanced"] details[open] { padding-bottom: 12px; }
.adv-stack { display: flex; flex-direction: column; gap: 10px; padding-top: 4px; }
.adv-stack label { display: block; margin: 6px 0; font-size: 12px; font-weight: 600; color: var(--muted); }
.adv-stack label small { float: right; font-weight: 400; }
.toggle { display: flex !important; align-items: center; gap: 8px; min-height: 36px; color: var(--text) !important; }
.toggle input { width: 18px; height: 18px; accent-color: var(--accent); }
.row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
[data-provenance], [data-diagnostic] { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12px; }

/* Viewfinder & Clause Pills (inside Advanced / Expanded Editor) */
.studio-camera-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 8px; }
@container (max-width: 310px) { .studio-camera-grid { grid-template-columns: 1fr; } }
.studio-viewfinder { border: 1px solid var(--edge); border-radius: 12px; padding: 10px; background: rgba(0, 0, 0, 0.2); display: flex; flex-direction: column; gap: 8px; }
.studio-vf-stage { position: relative; width: 100%; max-height: 165px; margin: 0 auto; border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--edge)); border-radius: 8px; background: radial-gradient(circle at 50% 38%, color-mix(in srgb, var(--accent) 18%, transparent), rgba(0, 0, 0, 0.46)); overflow: hidden; aspect-ratio: 16/9; touch-action: none; cursor: crosshair; }
.studio-vf-grid { position: absolute; inset: 0; pointer-events: none; background-image: linear-gradient(to right, transparent 33%, rgba(255, 255, 255, 0.12) 33%, rgba(255, 255, 255, 0.12) 33.5%, transparent 33.5%, transparent 66.5%, rgba(255, 255, 255, 0.12) 66.5%, rgba(255, 255, 255, 0.12) 67%, transparent 67%), linear-gradient(to bottom, transparent 33%, rgba(255, 255, 255, 0.12) 33%, rgba(255, 255, 255, 0.12) 33.5%, transparent 33.5%, transparent 66.5%, rgba(255, 255, 255, 0.12) 66.5%, rgba(255, 255, 255, 0.12) 67%, transparent 67%); }
.studio-vf-safe-curtain { position: absolute; left: 0; right: 0; bottom: 0; height: 25%; background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--accent) 14%, transparent), color-mix(in srgb, var(--accent) 14%, transparent) 6px, rgba(0, 0, 0, 0.35) 6px, rgba(0, 0, 0, 0.35) 12px); border-top: 1px dashed var(--accent); display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; color: var(--accent); letter-spacing: 0.03em; pointer-events: none; }
.studio-vf-subjects { position: absolute; inset: 8px 8px 26% 8px; pointer-events: none; display: flex; align-items: center; justify-content: center; gap: 6px; flex-wrap: wrap; }
.studio-vf-subject-chip { pointer-events: auto; min-height: 36px; padding: 4px 10px; border-radius: 999px; background: var(--panel); border: 1px solid var(--accent); color: var(--text); font-size: 11px; font-weight: 700; }
.studio-vf-reticle { position: absolute; width: 22px; height: 22px; border-radius: 999px; border: 2px solid var(--accent); box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.55); transform: translate(-50%, -50%); pointer-events: none; z-index: 4; }
.studio-vf-reticle::after { content: ""; position: absolute; inset: 6px; border-radius: 999px; background: var(--accent); }
.studio-vf-pill-row { display: flex; gap: 5px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; }
.studio-vf-pill-row::-webkit-scrollbar { display: none; }
.studio-vf-pill { flex: 0 0 auto; min-height: 36px; padding: 0 11px; border-radius: 999px; font-size: 11px; font-weight: 600; border: 1px solid var(--edge); background: var(--surface-subtle); }
.studio-vf-pill[aria-pressed="true"] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); font-weight: 700; }
.studio-clause-bar { display: flex; gap: 6px; overflow-x: auto; padding: 2px 0 6px; scrollbar-width: none; }
.studio-clause-bar::-webkit-scrollbar { display: none; }
.studio-clause-pill { flex: 0 0 auto; min-height: 36px; padding: 0 10px; border-radius: 999px; font-size: 11px; font-weight: 650; border: 1px solid var(--edge); background: var(--surface-subtle); }
.studio-clause-pill[aria-expanded="true"] { border-color: var(--accent); color: var(--accent); }
.studio-clause-inspector { padding: 8px 10px; border-radius: 10px; background: var(--surface); border: 1px solid var(--edge-strong); font-size: 12px; display: flex; flex-direction: column; gap: 6px; }
.studio-clause-inspector-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-family: ui-monospace, monospace; font-size: 11.5px; max-height: 110px; overflow: auto; }
.studio-quickbar { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; }
.studio-quickbar::-webkit-scrollbar { display: none; }
.studio-quickbar button { flex: 0 0 auto; min-height: 36px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--edge); background: var(--surface-subtle); font-size: 11.5px; font-weight: 600; }

/* Sticky Thumb-Zone Bottom Dock */
[data-studio-footer] {
  flex: none;
  padding: 10px 12px calc(10px + env(safe-area-inset-bottom, 0px));
  background: var(--panel);
  border-top: 1px solid var(--edge);
}
[data-studio-footer] > .row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
}
[data-studio-footer] button {
  min-height: 48px;
  min-width: 44px;
  padding: 0 14px;
  border-radius: 11px;
  border: 1px solid var(--edge-strong);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-weight: 650;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: opacity 140ms ease, transform 120ms ease, border-color 140ms ease;
}
[data-studio-footer] button:active:not(:disabled) { transform: scale(0.98); }
[data-picture-quick-actions] { display: none; }
[data-picture-quick-actions]:has(button:not([hidden])) { display: grid; gap: .4rem; margin-top: .5rem; }
[data-picture-quick-actions] button { min-height: 44px; justify-self: start; }
[data-picture-corrections] button,
[data-recovery] button,
[data-picture-quick-actions] button {
  min-height: 44px;
  padding: 8px 10px;
  border: 1px solid var(--edge);
  border-radius: 8px;
  background: var(--surface-subtle);
  color: var(--text);
  white-space: normal;
}
[data-picture-corrections] button:disabled,
[data-recovery] button:disabled,
[data-picture-quick-actions] button:disabled { opacity: .6; }
[data-recovery] label:not(.toggle) {
  display: grid;
  gap: .35rem;
  margin: .55rem 0;
}
[data-recovery] small { display: block; }
[data-recovery] input:not([type="checkbox"]),
[data-recovery] select,
[data-recovery] textarea { width: 100%; min-height: 44px; box-sizing: border-box; }
[data-studio-footer] button[data-generate],
[data-studio-footer] button[data-prepare],
[data-studio-footer] button[data-retry-image],
[data-studio-footer] button[data-primary-repair] {
  flex: 1 1 170px;
  border: 0;
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 13.5px;
  font-weight: 750;
}
[data-studio-footer] button[data-skip],
[data-studio-footer] button[data-reset],
[data-studio-footer] button[data-copy] {
  background: var(--surface);
  border-color: var(--edge-strong);
}
[data-action-help] {
  display: block;
  font-size: 11px;
  text-align: center;
  margin-top: 6px;
  color: var(--muted);
}
[data-notice-row] {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--accent);
  background: var(--surface);
}
[data-notice-row] [data-notice] {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 12px;
  color: var(--text);
  white-space: pre-wrap;
  max-height: 16dvh;
  overflow: auto;
}
[data-dismiss-notice] {
  flex: none;
  min-width: 44px !important;
  min-height: 44px !important;
  padding: 0 !important;
  font-size: 18px;
}

/* Docked Mode Inside ReaderWorkspace */
:host([data-vn-workspace-tool]:not([data-open="true"])),
:host([data-vn-workspace-tool][hidden]),
:host([data-vn-workspace-tool]) section[hidden] {
  display: none !important;
}
:host([data-vn-workspace-tool][data-open="true"]:not([hidden])) {
  position: relative;
  inset: auto;
  display: block;
  width: 100%;
  height: 100%;
  z-index: auto;
  pointer-events: auto;
}
:host([data-vn-workspace-tool]) [data-launch] { display: none; }
:host([data-vn-workspace-tool]) section,
:host([data-vn-workspace-tool]) section[data-state] {
  position: relative;
  inset: auto;
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  border: 0;
  border-radius: 0;
  box-shadow: none;
}
:host([data-vn-workspace-tool]) [data-studio-title-wrap],
:host([data-vn-workspace-tool]) [data-close] {
  display: none;
}
:host([data-vn-workspace-tool]) [data-studio-header] {
  padding: 4px 10px;
  gap: 6px;
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;
