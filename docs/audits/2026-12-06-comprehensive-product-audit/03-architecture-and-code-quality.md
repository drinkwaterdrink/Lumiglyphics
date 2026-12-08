# Deliverable D — Architecture, Code Quality & Testing Infrastructure

## 1. Monolithic Files & Decomposition Analysis

Nine production files exceed 1,400 lines (totaling **29,061 lines / ~1.58 MB** of raw TypeScript):

| File | Size / Lines | Conflated Responsibilities | Recommended Structure |
|---|---:|---|---|
| `src/backend/runtime/controller.ts` | 226 KB / 3,921 L | Event bus, ~25 module-level Maps, turn intake/reconcile, split-horizon lore, image batch runner, view projection, audio import, 880-line `switch (request.type)` RPC router | Instantiate `BackendSession` (with `dispose()`); split into `session-state.ts`, `turn-pipeline.ts`, `asset-batch-runner.ts`, `turn-projector.ts`, domain RPC handlers |
| `src/frontend/stage/vn-stage.ts` | 188.8 KB / 4,318 L | Shadow DOM host, scene/FX/rim, 13+ timers, typewriter/read-along/autoplay/skip, scrubber, 3 reply composers, dossiers, cast, RPG HUD, bond cut-ins, postcards | Extract `SceneMediaLayer`, `PlaybackController`, `ScrubberAndHud`, `StageOverlayManager`; keep `VnStage` as thin coordinator |
| `src/frontend/settings/panel.ts` | 254.6 KB / 3,365 L | 22 settings pages, search, onboarding wizard, 4 eager 1.5K-word `<pre>` prompt blocks, mixed auto-save/Apply state | Extract per-category page renderers, lazy-render prompt `<pre>`s on `<details>` toggle, unify save-mode semantics |
| `src/frontend/image-review/studio.ts` | 245.7 KB / 3,500 L | 26 KB inline CSS, Director viewfinder, clause/pin/lint/budget editor, template/style/camera rebuilds, subject form, triage strip, version history | Decompose into `DirectorViewfinder`, `PromptEditorSurface`, `SubjectCorrectionForm`, `PictureTriageStrip` |
| `src/backend/runtime/planner.ts` | 191.8 KB / 3,397 L | Sidecar vs main planner prompts, `structuredJsonParametersFor`, RPG brief, normalization, fallback heuristics, split-horizon lore | Separate `llm-client.ts`, `main-planner.ts`, `sidecar-curator.ts`, `plan-normalizer.ts`, `fallback-planner.ts` |
| `src/frontend/stage/character-folio.ts` | 151.8 KB / 3,100 L | 654-line inline `<style>` with 21 `!important` rules, full-DOM `replaceChildren()` roster/detail rebuilds, DNA/relationships/lore/gallery tabs | Extract stylesheet, split 4 tab views into sub-modules, patch incrementally to preserve focus/scroll |
| `src/frontend/stage/dossier-card.ts` | 148.9 KB / 3,019 L | 1,385-line `openTray()` closure handling Scene Hub, Atlas, Documents, and Entity Inspector | Split into `SceneHubView`, `StoryAtlasView`, `DocumentReaderView`, `EntityInspectorView` |
| `src/backend/runtime/images.ts` | 133.0 KB / 2,345 L | Prompt compilation, cast/location allocation, portrait capture, `AssetScheduler` runner, review rebuilds, backdrop caching | Separate `cue-allocation.ts`, `prompt-pipeline.ts`, `portrait-manager.ts`, `asset-execution.ts` |
| `src/frontend/host/controller.ts` | 125.9 KB / 2,324 L | 1,818-line closure, host overrides, 14 UI subsystems, 455-line `routeBackend` router | Extract `HostLifecycleManager`, `BackendMessageRouter`, typed `FrontendHostSession` state |

---

## 2. Duplicated Infrastructure & Technical Debt

1. **7 Copy-Pasted Serialized Storage Queues & Flawed Path Builders:** `storage.ts:105`, `character-dna-store.ts:5`, `story-dna-store.ts:19`, `cast-art.ts:8`, `location-art.ts:6`, `scene-art-index.ts:26`, and `external-images.ts:26` each re-implement promise-tail mutexes and `encodeURIComponent(id).replaceAll("%", "_")` (vulnerable to `.` / `..` segments). **Consolidate into one `StorageMutex` + `safeStorageSegment` utility.**
2. **10× Duplicated `VN_SHELL_PRESET_TOKENS_CSS` (~37 KB each):** Inlined into 10 separate Shadow DOM `<style>` elements instead of inherited custom properties / a shared constructable `CSSStyleSheet` (`adoptedStyleSheets`).
3. **3 Fragmented Theme Registries:** `presets.ts` (68 KB), `palette-tokens.ts` (37 KB), and `sheets-stage-palettes.ts` (63 KB), plus 1,399 `!important` rules in `theme/aperture/*` overriding `base → preset → user` cascade.
4. **65 Inline Backend `SpindleAPI` Mocks vs 1 Consumer of `fake-spindle.ts`:** Out of 246 unit test files, only `planner-usage.test.ts` uses `src/backend/testing/fake-spindle.ts` (which lacks 11 APIs `controller.ts` calls), while 65 tests hand-roll partial `as unknown as SpindleAPI` stubs.
5. **Duplicated Style Definitions:** `src/shared/style-dna.ts:268-350` duplicates `BUILTIN_SHARED_STYLES` from `src/shared/image-styles.ts`.

---

## 3. Dead, Orphaned & Legacy Layers

- **Pruned in `da57fbc` but left on disk:** `src/frontend/image-library/branch-chronicle.ts` (10.1 KB), `src/frontend/stage/world-clock-panel.ts` (7.7 KB), `src/frontend/stage/relationship-tracker.ts` (6.7 KB) + `src/shared/relationship-observations.ts` (2.6 KB), `src/frontend/stage/scene-rehearsal.ts` (12.9 KB), `src/frontend/stage/constellation-view.ts` (2.3 KB — never imported anywhere), plus backend `branch-chronicle.ts`, `world-clock-workflow.ts`, `rehearsal-presets.ts` and dead `rehearsalWrite` in `frontend/host/controller.ts`.
- **Legacy `src/backend/inlay-prompt/` (134.9 KB / 9 files):** Imported by only 3 files (`images.ts`, `attire.ts`, `novelai-prompt.ts`); **63+ KB** (`domain.ts`, `shot-resolution.ts`, `creative.ts`, `camera-diversity.ts`) are dead barrel exports.
- **Dead CSS / Config / Stubs:** `.route-bar` (`route-bar-reader.ts:6-122`, 115 lines), `readerPreferences.theme`, `applySpeakerHandoff()` (`speech/controller.ts:626-648`), `settings/tooltips.json` write, unreachable `vn_retry_sidecar_channel` branches, pass-through shims (`prompt-lint.ts`, `image-output-plan.ts`), and `dist/demo.js` (2.24 MB stale artifact from `2026-10-28`).
- **Tracked 29.5 MiB Binary Asset:** `standard-vn-audio-pack.zip` (30,930,385 B) committed at repo root bloats every git clone/install.

---

## 4. Testing, Build & CI Infrastructure Audit

### Test Suite Coverage & Gaps
- **Unit (`bun test --isolate`):** 246 files, **2,489/2,489 pass** (103.5s). `test:validation-sandbox` (126/126 pass, 11.7s) verifies `eval`/`Function` prohibition on 3 files, **but is skipped by `bun run verify` and `.github/workflows/ci.yml`** (and miscounted as a 51st browser suite by `generate-status-table.ts:39`).
- **Browser Suites (`scripts/test-*.ts`):** **67 files total** → **50 wired** into `package.json`/CI, **17 orphaned** (9 still use `Bun.*` APIs incompatible with Node `--experimental-strip-types`). On HEAD, **3 of 10 sampled suites fail** (`test:host-lifecycle`, `test:reader-first`, `test:mobile-reader`).
- **Flakiness & Blind Spots:**
  - **891.71 MB Disk Leak:** `scripts/browser-fixture-server.ts` writes `.cache/browser-fixtures/<name>-<uuid>.js` (390 files) and never deletes them in `stop()`.
  - **Timing Sleeps:** 12/67 browser scripts contain **34 `page.waitForTimeout()` calls** (e.g. `test-speech-stage`: 10, `test-text-effects`: 7).
  - **Untrapped Errors:** 31/67 browser suites skip `page.on('pageerror')`; 63/67 skip `page.on('console')` errors.
  - **Zero Full-Loop Integration Test:** Every browser suite stubs IPC (`f.receive(...)`); **zero** browser tests connect `setupVisualNovelFrontend(ctx)` to real `registerVisualNovelBackend(spindle)`.
  - **Missing Unit Coverage on Core Modules:** `studio.ts` (246 KB), `vn-stage.ts` (189 KB), `story-dna-harvester.ts` (47 KB), `ambient-synth.ts` (38 KB), `procedural-particles.ts` (40 KB), `protocol.ts` (29 KB) lack unit tests.
  - **Mock Host Divergence:** `host-lifecycle-fixture.ts` omits `registerSettingsTab`, `ctx.host`, `ctx.locale`, `ctx.theme`, real override unmount/remount, Lumiverse CSS tokens, and monkey-patches `VnStage.prototype`.

### Build & CI Gaps
- **`verify-extension-build.ts`:** Mutates tracked `docs/review-evidence/build-verification.json` on every run (`checkedAt`), validates `demo/demo.js` even though `bun run build` doesn't rebuild it, skips scanning `dist/frontend.js` for `eval`/`Function`, and sets no bundle-size budgets.
- **`tsconfig.json`:** Excludes `scripts/**/*.ts` (100+ scripts receive zero `tsc` checks; `scripts/pack-audio.ts:37` has a latent type error and `:10` passes a `string` where `SpindleAPI` is expected).
- **Toolchain Drift:** `package.json` & CI require `bun@1.4.0`; local environment runs `Bun v1.3.14`.
- **CI (`.github/workflows/ci.yml`):** Never runs `test:validation-sandbox`, `build:demo`, or `git diff --exit-code dist/ demo/demo.js`.
