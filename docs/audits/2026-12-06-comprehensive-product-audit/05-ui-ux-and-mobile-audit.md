# Deliverable F — Professional UI/UX, Mobile-First & Accessibility Audit

## 1. Impeccable 5-Dimension Audit Health Score

| # | Dimension | Score | Key Finding |
|---|---|---:|---|
| 1 | Accessibility | **2 / 4** | P0 `QuickTunerDrawer` non-Tab focus trap; Shadow DOM traps broken in `rpg-hud`/`aperture-overlay`; `aria-hidden-focus` on speaker avatar; dead `aria-live` reading state |
| 2 | Performance | **2 / 4** | 1.29 MB eager `<style>` across 16 shadow roots (10× duplicated 37 KB shell tokens); 4,813 initial DOM nodes; scrubber/HUD `replaceChildren()` churn; unthrottled `pointermove` layout reads |
| 3 | Theming | **2 / 4** | Default `"lumiverse"` preset breaks on light hosts (~1.2:1); `min="0"` opacity sliders drop contrast to 1.67–3.87:1; hardcoded dark hexes on 4 light themes; 1,399 `!important` rules |
| 4 | Responsive Design | **2 / 4** | Portrait mobile `390×844` is clean, but topbar `.round-ghost::after` overlaps 8px; bottom send `::after` overlaps input; landscape `844×390` loses 66–77% height; `world-lens` (+63px) & `art-studio` (+53px) overflow |
| 5 | Implementation Integrity | **3 / 4** | Strong APERTURE reader identity, undermined by workspace fragmentation (emoji vs crisp line icons, dark cards on parchment themes, 3 theme registries) |
| **Total** | | **11 / 20** | **Acceptable (significant structural, a11y, and mobile polish needed)** |

---

## 2. Visual Critique & Live Screenshot Evidence (`evidence/`)

| Portrait Reader (`390×844`) | Landscape Reader (`844×390`) | Vaporwave Plaza (`390×844`) | APERTURE Nav (`390×844`) |
|---|---|---|---|
| ![Portrait Reader](evidence/rf-iphone-390x844-read.png) | ![Landscape Reader](evidence/rf-landscape-844x390-read.png) | ![Vaporwave](evidence/demo-390-vaporwave-plaza.png) | ![APERTURE](evidence/ws-390-aperture.png) |

| Cast Folio (`390×844`) | Art Studio (`390×844`) | World Lens (`390×844`) | Scene & Look (`390×844`) |
|---|---|---|---|
| ![Cast Folio](evidence/ws-390-cast-folio.png) | ![Art Studio](evidence/ws-390-art-studio.png) | ![World Lens](evidence/ws-390-world-lens.png) | ![Quick Tuner](evidence/ws-390-quick-tuner.png) |

### Key Visual & Product-Craft Findings Observed Directly
1. **APERTURE Editorial Reader vs Workspace Fragmentation:** The Reader (`rf-iphone-390x844-read.png`) and APERTURE menu (`ws-390-aperture.png`) exhibit high-craft editorial typography and clean monochrome iconography. In contrast, `World Lens`, `Cast Folio`, and `Art Studio` mix raw emoji (`🌐`, `✨`, `📌`, `✏️`, `🗑️`, `🏠`, `🎨`, `📐`, `⚡`) with dark-slate gradients (`#0f172a` Scenery DNA card inside parchment `World Lens`!) and faint pastel pills (`VOICE` button in Cast Folio, `Text tokens`/`Image request` in Art Studio).
2. **Duplicate Chrome & Floating Clutter (`rf-iphone-390x844-read.png`):** Speaker `"Mira"` and progress `"1 / 3"` appear in **both** the top bar and the dialogue card header/footer. The floating `"1 picture · 1 needs review"` pill obscures the top-left artwork and duplicates the red `1` badge already sitting over (and covering) the Art Studio icon in the top bar.
3. **Landscape Chrome Starvation (`rf-landscape-844x390-read.png`):** Topbar + dialogue sheet + bottom dock consume **66–77%** of the `390px` viewport height, leaving a narrow horizontal slit of artwork. `route-bar-reader.ts` lacks `@media (max-height)` rules and its `!important` blocks override `base-css.ts:2138`.
4. **Vaporwave Theme Overlay & Text Clipping (`demo-390-vaporwave-plaza.png`):** The retro wireframe sun watermark renders directly over the character's eye; `"The recruits crosse"` is clipped mid-word (`crosse`) with an invisible `>` continue chevron on the right.

---

## 3. Mobile-First Ergonomics & Touch Interaction Audit

- **[P1] Topbar Hit-Area Overlap (`route-bar-reader.ts:381, 768-787`):** `.round-ghost` buttons are `32×30px` at `gap: 4px` (36px centers), while `::after` expands to `44×44px` (`inset: -7px -6px`), causing **8px horizontal overlap** where adjacent buttons steal edge taps.
- **[P1] Bottom Bar Crowding & Send Overlap (`route-bar-reader.ts:862, 920-970, 1004-1074`):** `.reader-actions` (`height: 44px !important`) packs 4 `44px` touch icons (>54% of 360px inner width) beside a `32px` composer; `[data-vn-inline-send]::after` (`inset: -9px`) overlaps the text input by 9px.
- **[P1] Workspace Horizontal Overflow (`ws-390-world-lens.png`, `ws-390-art-studio.png`):** Measured `maxR = 453px` (+63px overflow) in `world-lens` and `maxR = 443px` (+53px overflow) in `art-studio` on `390px` viewport.
- **[P1] `DialogueSheet` Touch/Scroll & Shadow Bug (`dialogue-sheet.ts:122-154, 288`):** Missing `touchcancel` handler leaves drags stuck on interrupted touch; permanent non-passive `window` `touchmove`/`pointermove` listeners degrade scroll compositing; `this.root.closest("[data-vn-shell]")` always returns `null` across Shadow DOM boundary.
- **[P1] Mobile-Unreachable Controls:** **Skip (`S`)** is hidden via `display: none !important` (`route-bar-reader.ts:951-957`); **Bookmarks (`B`)** are keyboard-only (`vn-stage.ts:2808-2822`).
- **[P2] Static `vh` Overlays:** `fullscreen-lightbox.ts:158`, `reference-cropper.ts:119`, `rpg-hud.ts:166`, and `settings/panel.ts:186` use `vh` instead of `dvh`, risking clipped action buttons behind mobile browser bars/keyboards.

---

## 4. WCAG 2.2 AA Accessibility & CSS Cascade Audit

- **Focus Traps & Modals:**
  - **P1 (P0-a11y):** `QuickTunerDrawer` (`quick-tuner.ts:282`, `focus-trap.ts:43`) calls `trapFocusWithin` on every `keydown` (missing `if (event.key !== "Tab") return;`), breaking `Enter`/`Space`/Arrows on the last control (`memoryCheckbox`). Fix inside `focus-trap.ts:43` to guard all callers.
  - **P1:** `rpg-hud.ts:544` & `reader-workspace.ts:310` pass `document.activeElement` instead of `shadowRoot.activeElement`; `backlogModal` (`stage-markup.ts:201`) and `DossierCard` (`dossier-card.ts:1109`) set `aria-modal="true"` with **no** `Tab` focus trap. (`fullscreen-lightbox` & `reference-cropper` mount in light DOM and are safe.)
- **ARIA & Screen Readers:**
  - **P1 `aria-hidden-focus`:** `[data-vn-speaker-avatar]` (`stage-markup.ts:110`, `vn-stage.ts:3365`) retains `aria-hidden="true"` when given `role="button" tabIndex=0`.
  - **P1 Dead `aria-live`:** `[data-vn-reading-state]` (`stage-markup.ts:120-124`) sits inside `[data-vn-dialogue-footer]` (`display:none !important`), silencing Auto-play/Skip announcements.
  - **P1 Invalid `role="separator"` Range:** `dialogue-sheet.ts:27-29, 81` sets `aria-valuemax="100"` but writes raw pixel heights to `aria-valuenow`.
  - **P2:** Missing `tablist`/`tab` semantics in `character-folio.ts:1527-1574`; unlabeled `systemPromptProfileName` & emoji-only `🗑️` delete button (`settings/panel.ts:688-690`); generic `"Jump to passage"` labels in `stage-backlog.ts:25`; per-letter `[data-vn-text-fx-ch]` spans fragmenting screen-reader speech (`text-effects.ts:230-235`).
- **Color Contrast (Programmatically Verified across 14 Presets):**
  - Static opaque palette tokens pass ≥ 4.5:1 on all 14 presets.
  - **P1 Light-Host Failure (`"lumiverse"` default):** Inherits light `--lumiverse-text` onto hardcoded dark `dialogueBg` / `bottomBarBg` (`palette-tokens.ts:67-119`) → **~1.2:1 contrast**.
  - **P1 Opacity Desync & Low-Opacity Readability (`settings/panel.ts:880-881` vs `quick-tuner.ts:365,377`):** Settings allows `min="0"` while Quick Tuner clamps to `0.25`/`0.15` (causing slider snapping on open). Below `0.50`, contrast drops to `3.02–3.87:1` (`1.67–1.90:1` at `0.30`), and light themes set `--aperture-text-shadow: none`.
  - **P1 Hardcoded Dark Hexes on 4 Light Themes:** `#fca5a5` (`dossier-card.ts:1270`, `settings/panel.ts:690`), `#8ba198` (`reader-workspace.ts:298`), `rgba(0,0,0,0.3)` (`settings/panel.ts:698`), `rgba(15,23,42,0.96)` (`character-folio.ts:1590`), `#f87171` (`reference-cropper.ts:310`), `#818cf8` (`route-bar-reader.ts:1064`).
- **Reduced Motion:** `sheets-stage-palettes.ts:1553` exempts `[data-vn-burst] *`; `vn-stage.ts:2723` parallax ignores `prefers-reduced-motion`.
- **Cascade & Regression-Test Debt:** **1,399 `!important` rules** in `theme/aperture/*.ts` (`route-bar-reader.ts` 522, `lens-folio.ts` 437, `sheets-stage-palettes.ts` 427, `foundation.ts` 13) break the `base → preset → user` contract in `style-layers.ts` and block user `customCss`. Additionally, `.reader-topbar` is duplicated at `route-bar-reader.ts:696-707` (dead), `[data-vn-dialogue-footer]` is duplicated at `:656` & `:885`, and `wave4-regressions.test.ts:145-154` only regex-checks `!important` pixel literals—missing the real `.caption-tool` regression in `lens-folio.ts:530-540`.

---

## 5. Structural Redesign Recommendations

1. **Replace `!important` with `@layer base, aperture, preset;` + Unlayered User CSS + `adoptedStyleSheets`:** Consolidate the 3 theme registries (`presets.ts`, `palette-tokens.ts`, `sheets-stage-palettes.ts`) into one canonical token sheet per preset, wrap `LEGACY_BASE_CSS` + `RPG_HUD_CSS` inside `@layer base` (because unlayered base CSS would beat `@layer` rules, and `!important` reverses layer order), strip all 1,399 `!important` overrides, keep user `customCss` **unlayered** so user rules naturally win, and share `VN_SHELL_PRESET_TOKENS_CSS` via inheritance / `adoptedStyleSheets`.
2. **Mobile Reader & Landscape Compaction (Mockup-Preserving):** Bump topbar `--vn-header-control-height` `30px -> 32px` with `::after { inset: -6px -2px }` (`36×44px`, **0px overlap**); set coarse bottom tools to `36px` with `::after { inset: -4px -2px }` (`40×44px`, `+32px` composer width) and `[data-vn-inline-send]::after { inset: -9px -9px -9px -4px }` (**0px input overlap**); fix `.caption-tool` clobber in `lens-folio.ts:530-540`; add `@media (max-height: 460px)` landscape compaction (`≥55%` artwork); expose touch Skip & Bookmark filter; replace `vh` with `dvh`.
3. **Unify Workspace Visual Language:** Replace raw emojis in World Lens / Folio / Art Studio with APERTURE's monochrome SVG icon set and semantic shell tokens (`--vn-shell-danger-ink`, `--vn-shell-panel`), eliminating dark-card leaks on light themes.
4. **Adaptive Contrast Halo & Light-Host Derivation:** Keep low-opacity glass reading available while unifying Settings & Quick Tuner slider minimums (`settings/panel.ts:880` vs `quick-tuner.ts:365,377`), scaling an adaptive `text-shadow` readability halo when opacity `< 0.60` (plus a non-blocking Settings contrast warning), and deriving `"lumiverse"` dialogue/bar surfaces from `--lumiverse-bg-elevated`/`--lumiverse-card-bg`.
