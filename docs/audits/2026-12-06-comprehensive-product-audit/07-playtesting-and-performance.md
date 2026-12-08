# Deliverables H & I — Active Playtesting, Verification & Performance Report

---

## Deliverable H — Active Playtesting & Verification Report

### 1. Environment & Scope Disclosure
- **Verified directly in this session:** Bun unit test runner (`Bun v1.3.14` on Windows), TypeScript `tsc` (`strict: true`), extension build & static verifier, and **headless Chromium Playwright** running against the repository's mock host fixtures (`scripts/reader-first-browser-fixture.ts`, `src/demo.ts`, and official `scripts/test-*-browser.ts` suites) across 5 emulated viewports (`360×800`, `390×844`, `430×932`, `844×390` landscape, `1440×900` desktop) with synthesized touch.
- **Not verified in this session (explicit environmental boundaries):** Physical Android/iOS hardware (virtual keyboard IME resize, safe-area hardware notches, real WebAudio autoplay/interruption), live Lumiverse host instance (`1.1.6+`), and live paid LLM / image / TTS providers.

### 2. Verification Ledger

| Check / Suite | Scope | Result | Timing / Notes |
|---|---|---|---|
| `bun run status:check` | `docs/STATUS-TABLE.md` freshness | **PASS** (exit 0) | Up to date |
| `bun run typecheck` | `src/**/*.ts` (`tsconfig.json`) | **PASS** (exit 0) | Excludes `scripts/` |
| `bun run verify:bundle` | Manifest, version, `dist/` & `demo/demo.js` | **PASS** (exit 0) | Side effect: dirtied `build-verification.json` (restored) |
| `bun run test` | Full unit suite (`bun test --isolate`) | **2,489 / 2,489 PASS** | 246 files, 14,551 assertions, `103.50s` |
| `bun run test:validation-sandbox` | `eval`/`Function` prohibition sandbox | **126 / 126 PASS** | 3 files, 459 assertions, `11.72s` |
| `lumiverse-quality-auditor` script | `spindle.json` & bundle scan | **2 Medium** | Flags `chat_mutation` & `app_manipulation` justification |
| **10 Sampled Playwright Suites** | `history-races`, `speech`, `documents`, `dossiers`, `settings-resilience`, `image-workflow`, `scene-interactions`, `mobile-reader`, `reader-first`, `host-lifecycle` | **7 PASS / 3 FAIL** | **FAIL (triaged):** `test:mobile-reader` (real CSS clobber `lens-folio.ts:530-540`), `test:reader-first` (intentional `39de576` Exit `32×30` vs `>=32`), `test:host-lifecycle` (outdated test asserting `da57fbc` pruned `[data-scene-rehearsal]`) |

### 3. Multi-Persona & Edge-Case Experiential Playtest Findings
Exercised on `360×800`, `390×844`, `430×932`, `844×390`, and `1440×900` across Reader, APERTURE, Tooltip, Scene & Look, Steer Scene, Settings, World Lens, Cast Folio, Art Studio, and Demo presets (`lumiverse`, `paper-novel`, `midnight-noir`, `vaporwave-plaza`, `choices`):
- **First-Time User:** Empty stage shows no onboarding card (setup wizard is buried inside Settings); default `"lumiverse"` preset breaks contrast on light host themes (~1.2:1).
- **Mobile-Only User:** Portrait `390×844` reading is crisp, but topbar hit-boxes overlap 8px, bottom send `::after` steals input taps, Skip/Bookmarks are unreachable without a keyboard, `world-lens` (+63px) & `art-studio` (+53px) overflow horizontally, and landscape `844×390` leaves only a thin strip of artwork.
- **Visual Immersion User:** Floating `"1 picture · 1 needs review"` pill overlaps artwork while duplicating the top-bar badge; `vaporwave-plaza` sun sits over the character's eye; `"The recruits crosse"` clips mid-word.
- **Power / Multi-Character / Unreliable Provider User:** `QuickDirector` `Replan Turn` hangs silently (`vn_replan_turn` schema rejection); `Rescan lore` no-ops on settled turns; `QuickTuner` traps `Enter`/`Space` on last control; zero console/page errors observed in fixture boot/navigation/10× open-close stress.

---

## Deliverable I — Performance & Resource Efficiency Report

### 1. Measured Bundle Composition (`bun build --metafile`)

| Artifact | Total Size | Largest Contributors | Key Optimization Opportunity |
|---|---:|---|---|
| `dist/backend.js` | **2,379.5 KB** (`--minify-whitespace`) | `src/backend/runtime` (**1,017.2 KB**), `zod` (**566.8 KB**, incl. **57 locales = 273 KB** + `jsonSchema`), `yaml` (**160.6 KB**, 1 caller), `inlay-prompt` (**67.1 KB**, ~63 KB dead) | Strip unused Zod locales/jsonSchema, enable `--minify`, replace `yaml` (`-162 KB` + drops `base64_decode`), prune dead `inlay-prompt` → **~1.1–1.4 MB (-40–50%)** |
| `dist/frontend.js` | **2,550.3 KB** (`--minify`) | `src/frontend/stage` (**670.8 KB**), `src/frontend/theme` (**463.4 KB**), `zod` (**367.4 KB** transitive, 0 direct frontend imports!), `settings` (**346.8 KB**), `image-review` (**227.0 KB**); **575.8 KB** raw CSS in 158 template literals (15,844 newlines) | Build-time CSS minification + remove transitive Zod from frontend + share `CSSStyleSheet` → **~1.3–1.6 MB (-35–45%)** |

### 2. Measured Browser DOM, CSS & Stress Baselines (`rf` Fixture @ `390×844`)

| Metric | Measured Baseline | Root Cause | Target |
|---|---:|---|---|
| Initial load (`domcontentloaded + settle`) | **1,102 ms** | Eager mounting of all workspaces (`Settings`, `Folio`, `World Lens`, `Studio`, `History`) | **< 450 ms** (lazy-mount workspaces on first open) |
| Initial ShadowRoots / DOM nodes | **16 roots / 4,813 nodes** | Production `setupVisualNovelFrontend` (`host/controller.ts:506-1285`) eagerly mounts all hidden workspaces even while `app.setVisible(false)` | **≤ 4 roots / < 1,200 nodes** at reader boot (defer mount until activation) |
| Eager `<style>` text parsed in DOM | **1,288,321 chars (1.29 MB)** | `VN_SHELL_PRESET_TOKENS_CSS` (37 KB) × 10 roots + `APERTURE` CSS in both `outerRoot` & `themeRoot` + triple-parsed preset palettes | **< 250 KB** via `@layer` + shared `adoptedStyleSheets` |
| 10× rapid open/close cycle | **760 ms** (`4,813 → 4,831` nodes, `0` shadowRoot/style leak) | Stable root reuse, minor +18 node drift across 10 cycles | `0` net node drift |

### 3. Verified Code-Level Performance Bottlenecks
- **DOM Churn:** `vn-stage.ts:3005` (`renderScrubber` recreates up to 40 buttons + listeners per advance); `vn-stage.ts:3083` (`renderSceneHud` rebuilds pills up to 3× per advance); `character-folio.ts:1132,1295` & `dossier-card.ts:1081` (`replaceChildren()` full-pane wipes).
- **Layout Thrashing:** `vn-stage.ts:2723` (`getBoundingClientRect()` on unthrottled `pointermove`); `read-along.ts:329` (`void this.auraEl.offsetWidth` inside `rAF`).
- **Backlog Open Stall (`stage-backlog.ts:19-61`):** Synchronous 200-paragraph HTML + up to 2,400 per-letter `<span>` decorations + unthrottled `textContent` search on every keystroke.
- **Backend CPU & Serialization:** `controller.ts:3611` runs synchronous `Uint8Array.from(atob(dataBase64), c => c.charCodeAt(0))` (up to 30M JS callbacks, freezing the worker thread on 40 MB base64 audio imports); `storage.ts:1389-1395` runs triple `JSON.stringify` on every asset status write; `images.ts:1625` calls `compileTemplateCue` 3–5× per image; `audio-catalog.ts:119` loops JS `bytesToBase64` over up to 30 MB instead of `Buffer.from(bytes).toString("base64")`.
- **Disk Cache Leak:** `scripts/browser-fixture-server.ts` has leaked **891.71 MB** across **390** orphaned `.cache/browser-fixtures/*.js` files.
