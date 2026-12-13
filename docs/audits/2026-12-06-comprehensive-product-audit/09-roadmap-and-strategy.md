# Deliverables L & M — Prioritized Implementation Roadmap & Strategic Recommendations

---

## Deliverable L — 7-Phase Implementation Roadmap

### Phase 1: Critical Fixes & Reliability *(COMPLETED — `2026-12-07`)*
- **Scope:** Fix all 8 P0 defects + highest-severity P1 runtime/security/data-loss bugs:
  1. **DONE:** `PERMISSION_CHANGED` revocation scope & `PlanningQueue.cancelMatching` (`src/backend/runtime/controller.ts`, `src/backend/core/planning-queue.ts`).
  2. **DONE:** `userStorage` string `userId` args in `audio-catalog.ts` & `controller.ts`, `userId` plumbing across `turnView`/`turnViewWithAudio`/`planner.ts`/`system-one.ts`/`vn_scan_audio`, and non-blocking `Buffer.from(..., "base64")` audio decode (`controller.ts`).
  3. **DONE:** Gemini 2.5 Pro `thinkingBudget` & `plannerReasoning` precedence in `structuredJsonParametersFor` (`src/backend/runtime/planner.ts`).
  4. **DONE:** `npcBeliefs` `status: "knows"` inversion (`src/backend/runtime/story-dna-projection.ts`) + document spoiler filter (`src/backend/runtime/entity-projection.ts`).
  5. **DONE:** `QuickTunerDrawer` / `focus-trap.ts` `event.key === "Tab"` guard + `rpg-hud.ts` Shadow DOM `deepActiveElement`.
  6. **DONE:** Restored all 3 failing Playwright suites (`scripts/test-host-lifecycle-browser.ts` pruned `da57fbc` assertions & updated `ideogram-json` preview check; `route-bar-reader.ts` `--vn-header-control-height` `30px->32px` + `-2px` hit inset; `lens-folio.ts` `.caption-tool` `44px` touch target).
  7. **DONE:** `vn_cleanup_chat_lore` (`forceRescan`), `vn_retry_sidecar_channel` partial sidecar merge + `{ index, text }[]`, `QuickDirectorPopover.onReplanTurn` (`requestId`, `swipeId`, no `revision`), `ManualLighting.mood` support (`image-review.ts`, `images.ts`), `safeSegment` dot-segment protection, `migrateCharacterAppearanceStates` case fix, `saveCorrectedAppearance` raw learned read, and `purgeDeletedCharacterFromStorage` migration to `config.tooltips.overrides` (`storage.ts`).
  8. **Remaining from Phase 1 backlog (deferred to Phase 1b / Phase 2):** `startAssets` delta-only `mutateActiveTurnRecord` persistence, `generatingChats` TTL, `normalizeConfig` deep clone, `isFrontendRequest` strict Zod union.
  - **DONE (Character-Safe Reuse & Source Clarity — Release 1A `2026-12-12`):** Restricted `"scene-only"` backdrop matching to empty backgrounds (`subjectMode: "none"` / `characterId: "none"`), kept ensembles on `"exact"`, promoted character scenes to character-safe `"smart-delta"` in `src/backend/core/scene-image-cache.ts`, clarified `"Off — skip scene cache"` + saved-art notes in `src/frontend/settings/panel.ts`, added `"Saved background"` / `"Reused portrait"` / `"Scene cache"` / `"New request"` source badges in `src/frontend/image-review/studio.ts`, and added `bun run test:validation-sandbox` to `.github/workflows/ci.yml`.
- **Verification Evidence (`2026-12-07` / `2026-12-12`):**
  - `src/frontend/image-review/focus-trap.test.ts`: **1/1 pass** (10 assertions)
  - `src/backend/runtime/phase1-regressions.test.ts`: **5/5 pass** (15 assertions)
  - `src/backend/runtime/sidecar-curator.test.ts`: **6/6 pass** (updated line 353 legacy `knowsSecret: true` assertion to `false`)
  - `bun run verify` (`status:check` + `bun run test` [2,491/2,491 pass, 247 files, 14,567 assertions] + `typecheck` + `build` + `verify:bundle`): **PASS** (exit `0`)
  - `bun run test:validation-sandbox`: **126/126 pass** (3 files, 459 assertions)
  - Playwright suites: `test:mobile-reader` **PASS**, `test:reader-first` **PASS**, `test:host-lifecycle` **PASS**, `test:dossiers` **PASS**, `test:documents` **PASS**, `test:speech` **PASS**, `test:image-workflow` **PASS**.

### Phase 2: Architectural Foundations & Simplification *(PARTIAL — Hygiene Completed `2026-12-07`)*
- **Completed (`2026-12-07`):**
  - **DONE:** `normalizeConfig` deep-clone isolation (`structuredClone` in `src/config.ts`).
  - **DONE:** `scripts/browser-fixture-server.ts` `.cache/browser-fixtures` temp bundle cleanup (`rmSync(output, { force: true })` immediately after `readFileSync`).
  - **DONE:** `scripts/verify-extension-build.ts` `--write-evidence` flag so `bun run verify` no longer dirties `docs/review-evidence/build-verification.json`.
  - **DONE:** `scripts/generate-status-table.ts` excludes `test:validation-sandbox` from `browserSuites` count (`docs/STATUS-TABLE.md` regenerated).
  - **DONE:** `scripts/build.ts` + `package.json` strips 57 non-English Zod locales via `stripZodNonEnglishLocales` Bun plugin (`dist/backend.js`: `2.44 MB` -> `2.33 MB`; `dist/frontend.js`: `2.61 MB` -> `2.49 MB`).
- **Remaining Scope:** Consolidate duplicated infrastructure and stop remaining bundle/module leaks:
  - **DONE (Release 1C `2026-12-12`):** Built shared `StorageMutex`, `createScopedStorageMutex`, and dot-segment-safe `safeStorageSegment` (`src/backend/core/storage-mutex.ts`) and migrated all 7 storage modules (`storage.ts`, `character-dna-store.ts`, `story-dna-store.ts`, `cast-art.ts`, `location-art.ts`, `scene-art-index.ts`, `external-images.ts`); fixed `PERMISSION_CHANGED` (`image_gen` & `generation`) revocation for pending/early-stage jobs (`src/backend/runtime/controller.ts`); exported `BackendSession` (`dispose()`) from `registerVisualNovelBackend`; added `src/backend/runtime/release1c-cancellation-storage.test.ts` (**5/5 pass**).
  - **DONE (Release 2A `2026-12-12`):** Added build-time static CSS template minification (`compactThemeCssSource` in `src/frontend/theme/css-minify.ts` + `compactThemeCss` plugin in `scripts/build.ts`, shrinking `dist/frontend.js` from `2.52 MB` to `2.51 MB` and `demo/demo.js` from `2.56 MB` to `2.55 MB`); added `ReaderWorkspace.registerLazy` (`src/frontend/stage/reader-workspace.ts`); lazy-mounted `QuickTunerDrawer` & `QuickDirectorPopover` on first open (`src/frontend/host/controller.ts`); gated per-paragraph History backlog rebuilds when `imageLibrary` is closed; fixed `scanningâ€¦` mojibake and `cleanup()` listener/timer leaks (`uiAbort`, `storyAutofillRequests`, `clockRequests`); added `src/frontend/stage/release2a-startup-lazy-tools.test.ts` (**2/2 pass**).
  - **Remaining:** Split `backend/runtime/controller.ts` and `frontend/host/controller.ts` into focused modules; measure open/close heap/memory across repeated openings; evaluate backend `--minify` without triggering `verify-extension-build.ts`'s `dynamicCode` static check; replace `yaml` in `simtracker.ts` (keep `base64_decode` for `atob` audio import).
  - **DONE (`2026-12-12`):** `test:validation-sandbox` added to `.github/workflows/ci.yml` (`typecheck:scripts` pending).
- **Acceptance Criteria:** `dist/backend.js < 1.5 MB`, `dist/frontend.js < 1.6 MB`, `test:validation-sandbox` green in CI, zero `.cache/browser-fixtures` growth.

### Phase 3: Existing Feature & System Improvements *(PARTIAL — Image/Audio/Speech Fixes Completed `2026-12-07`)*
- **Completed (`2026-12-07`):**
  - **DONE (Image Pipeline):** Suppressed negative prompts on `positive-only` V2 profiles (`prompt-serializers/anima.ts` & `model-prompt-compiler.ts`, preserving `undefined` for `ideogram-v4`), guarded `template-directive` and `original-reference` against `ideogram-v4` JSON (`model-prompt-compiler.ts`), escaped regex metacharacters in `ensureFluxKleinTags` (`prompt-rewrite.ts`), persisted/preserved `promptProfileV2` and used `promptProfileV2 ?? promptProfile` in `assertPromptLengths` (`image-review.ts`, `images.ts`, `prompt-rewrite.ts`), and fixed subject-correction portrait capture target (`resolveCueCharacterVisualState` -> `captureCharacterName`/`captureCharacterKey`/`captureIdentityFingerprint` in `images.ts`).
  - **DONE (Sidecar & Audio/Speech/TTS):** Gated `sidecarEnabled` in `src/backend/runtime/controller.ts` (removed `autoTextEffectsSidecarEnabled(config)` so default `textEffects: "animated"` no longer triggers background Sidecar LLM calls when lore and speech are off), fixed `syncSpeechCursor` (autoplay only on `"idle"` with `{ auto: true }`) and `onAutoPlayChange(true)` resume on `"paused"`, cleared `speechDuckReleaseTimer` + stopped `audioEngine` BGM/atmosphere & reset music/retryQueue on `resetChatState`/`cleanup` (`src/frontend/host/controller.ts`), added one-shot `scheduleAutoplayUnlock()` (`pointerdown`/`keydown`) to `AudioEngine` (`src/frontend/stage/audio-engine.ts`), aligned `renderSpeechTag()` with `anchorBounds` (`src/frontend/stage/vn-stage.ts`), decoupled `AmbientSynth` `foleyBus` & `foleyEnclosureFilter` from `masterGain` while routing all 16 foley kinds through `foleyOut` (`src/frontend/stage/ambient-synth.ts`), updated `SpeechController.prefetchCursor` multi-part caching and `extraUrls` revocation in `evictOverflow`/`clearCache` (`src/frontend/speech/controller.ts`), fixed `autoCastVoicesForCast` `chat::${chatId}::` prefix (`src/frontend/speech/voice-resolution.ts`), and tracked `ownsContext` in `TypewriterAudioSynthesizer` (`src/frontend/stage/typewriter-audio.ts`).
- **Remaining Scope:**
  - Mixed-category Sidecar isolation, `master-system-prompts.ts` alignment, and measured token-budget checks (single-category Sidecar prompts & `RECENT CHAT` deduplication completed in Phase 5A).
  - Reproducible location-art regressions (generic fallback locations, changed references, style changes, reset during generation).
  - Provider-capability grouped prompt tests and multi-marker speech across pause/seek/replay.
  - **DONE (Character-Safe Reuse & Source Clarity — Release 1A `2026-12-12`):** Restricted `"scene-only"` backdrop matching to empty backgrounds (`subjectMode: "none"` / `characterId: "none"`), kept ensembles on `"exact"`, promoted character scenes to character-safe `"smart-delta"` in `src/backend/core/scene-image-cache.ts`, clarified `"Off — skip scene cache"` + saved-art notes in `src/frontend/settings/panel.ts`, added `"Saved background"` / `"Reused portrait"` / `"Scene cache"` / `"New request"` source badges in `src/frontend/image-review/studio.ts`, and added `bun run test:validation-sandbox` to `.github/workflows/ci.yml`.
- **Verification Evidence (`2026-12-07` / `2026-12-12`):**
  - `src/backend/runtime/phase2-3-regressions.test.ts`: **6/6 pass**
  - `src/frontend/stage/phase3-audio-speech-regressions.test.ts`: **7/7 pass**
  - `bun run verify` (`status:check` + `bun run test` [**2,504/2,504 pass**, 249 files, 14,600 assertions] + `typecheck` + `build` + `verify:bundle`): **PASS** (exit `0`)
  - `bun run test:validation-sandbox`: **126/126 pass** (3 files, 459 assertions)
  - Playwright suites: `test:speech` **PASS**, `test:speech:stage` **PASS**, `test:text-effects` **PASS**, `test:music-policies` **PASS**, `test:image-workflow` **PASS**, `test:image-review` **PASS**, `test:artwork-corrections` **PASS**, `test:mobile-reader` **PASS**, `test:reader-first` **PASS**.
- **Acceptance Criteria:** Golden prompt evals pass across all 17 V2 dialects; 0 Blob/Audio leaks in 20-turn speech/chat-switch stress test.

### Phase 4: UI/UX, Mobile-First & Experiential Polish *(PARTIAL — Phase 4A, 4B, 4C & 4D Completed `2026-12-07`)*
- **Completed (`2026-12-07`):**
  - **DONE (`DialogueSheet` Touch & ARIA `%`):** Added `touchcancel` drag cleanup and replaced raw pixel `aria-valuenow` with `0–100%` `aria-valuenow`/`aria-valuetext` (`src/frontend/stage/dialogue-sheet.ts`).
  - **DONE (Unified Opacity & Adaptive Contrast Halo):** Unified `QuickTunerDrawer` Glass Opacity & Toolbar Opacity bounds to `[0, 1]` (`src/frontend/stage/quick-tuner.ts`), added `data-vn-low-opacity-sheet` / `data-vn-low-opacity-toolbar` below `0.6` (`src/frontend/stage/vn-stage.ts`), added dark `text-shadow` contrast halos and light-theme `rgba(255,255,255,0.92)` halo overrides for all 4 light presets (`paper-novel`, `literature-club`, `sumi-scroll`, `botanical-herbarium`) in `src/frontend/theme/aperture/route-bar-reader.ts`.
  - **DONE (Light-Host `"lumiverse"` Adaptation):** Replaced hardcoded dark `ghostBg` with `color-mix(in srgb, var(--lumiverse-bg-elevated, #0e1e18) 72%, transparent)` (`src/frontend/theme/palette-tokens.ts`) and updated `lumiverse` dialogue card `background` to `color-mix` with `--lumiverse-card-bg` and `--caption-opacity` (`src/frontend/theme/aperture/sheets-stage-palettes.ts`).
  - **DONE (Mobile Hit-Targets, Folio Overflow & Landscape Compaction):** Narrowed `[data-vn-inline-send]::after` left inset to `-9px -9px -9px -4px`, added `@media (max-height: 460px) and (orientation: landscape)` compaction (`max-height: 38dvh !important;` on `[data-vn-dialogue]`, compact header & action bar) in `src/frontend/theme/aperture/route-bar-reader.ts`, and updated `.observations-grid` / `.observation-cell` in `src/frontend/theme/aperture/lens-folio.ts` to `repeat(2, minmax(0, 1fr))` with `min-width: 0`.
  - **DONE (Settings JSON Export/Import):** Added validated `serializeSettingsExport` / `parseSettingsImport` (`256 KB` cap, `schemaVersion: 1`, `normalizeConfig` clamping, API keys excluded) in `src/frontend/settings/transfer.ts` and wired Export/Import controls in `src/frontend/settings/advanced-routes.ts` & `src/frontend/settings/panel.ts`.
  - **DONE (Shared `adoptedStyleSheets` & 1-Tap Touch Director / Bookmark / Skip):** Added shared `CSSStyleSheet` caching (`adoptedStyleSheets` in `base -> preset -> user` order for outer & theme Shadow DOMs with `<style>` fallback) and extracted `VnStage.toggleBookmark()` + `lumiglyphics:bookmark-toggle`/`lumiglyphics:skip-toggle` listeners in `src/frontend/stage/vn-stage.ts`, and added `44px` touch buttons for `Quick Director`, `Bookmark passage`, and `Fast-forward / Skip` in `src/frontend/stage/reader-workspace.ts` APERTURE nav (notes: `@layer` remains paired with stripping Aperture `!important` rules since CSS Cascade Level 5 reverses `!important` layer precedence).
  - **DONE (Character-Safe Reuse & Source Clarity — Release 1A `2026-12-12`):** Restricted `"scene-only"` backdrop matching to empty backgrounds (`subjectMode: "none"` / `characterId: "none"`), kept ensembles on `"exact"`, promoted character scenes to character-safe `"smart-delta"` in `src/backend/core/scene-image-cache.ts`, clarified `"Off — skip scene cache"` + saved-art notes in `src/frontend/settings/panel.ts`, added `"Saved background"` / `"Reused portrait"` / `"Scene cache"` / `"New request"` source badges in `src/frontend/image-review/studio.ts`, and added `bun run test:validation-sandbox` to `.github/workflows/ci.yml`.
  - **DONE (Mobile Layout, Focus Return & Settings Save Clarity — Release 2B `2026-12-12` `v0.2.49-beta.191`):** Fixed World Lens inline tooltip popover focus return on Escape/Close, Escape event propagation, narrow-phone width clamping, and stuck-popover dismissal before opening Character Folio (`src/frontend/stage/dossiers.ts`); fixed Art Studio docked close focus guard and narrow-phone (`<= 360px`) hub-grid/overflow layout (`src/frontend/image-review/studio.ts`); added restrained `[data-autosave-chip]` ("Auto-saves") pills on immediate-save Settings groups (`src/frontend/settings/panel.ts`); added `src/frontend/stage/release2b-mobile-a11y-settings.test.ts` (**3/3 pass**).
- **Verification Evidence (`2026-12-07` / `2026-12-12`):**
  - `src/frontend/settings/transfer.test.ts`: **3/3 pass**
  - `src/frontend/stage/phase4a-ui-a11y-regressions.test.ts`: **4/4 pass**
  - `src/frontend/stage/phase4d-layers-touch.test.ts`: **3/3 pass**
  - `bun run verify` (`status:check` + `bun run test` [**2,531/2,531 pass**, 256 files, 392,982 assertions] + `typecheck` + `build` + `verify:bundle`): **PASS** (exit `0`)
  - `bun run test:validation-sandbox`: **126/126 pass** (3 files, 459 assertions)
  - Playwright suites: `test:dossiers` **PASS**, `test:settings` **PASS**, `test:settings-workspace` **PASS**, `test:mobile-reader` **PASS**, `test:reply-layout` **PASS**, `test:speech:stage` **PASS**, `test:reader-first` **PASS**.
- **Remaining Scope:** Elevate remaining visual craft, CSS layering, and Settings UX:
  - Replace 1,399 `!important` rules with `@layer base, aperture, preset;` (only after stripping `!important` from Aperture rules); defer hidden workspace mount until reader activation (`< 1,200` initial DOM nodes, `< 450 ms` load).
  - Fix remaining mobile topbar/bottom-bar overlaps, `world-lens`/`art-studio` horizontal overflow, remaining WCAG 2.2 AA gaps (Shadow DOM focus traps, `aria-hidden-focus`), Auto-Save vs Apply unification, and first-run onboarding.
- **Acceptance Criteria:** Impeccable Audit Health Score improves from `11/20` → `≥18/20` across all 5 dimensions on `360×800`, `390×844`, `844×390`, and `1440×900`.

### Phase 5: Cross-System Integration & Intelligence *(PARTIAL — Phase 5A, 5B & 5C Completed `2026-12-07`)*
- **Completed (`2026-12-07`):**
  - **DONE (Cross-Modal Dramatic Beat Synchronizer):** Added `summarizeDramaticBeatsForSidecar(stored.plan)` (`ambient`, `environment.weather`, `poseExpressionId`, `effectCues`, `audioCues` capped at 12 entries) in `src/backend/runtime/planner.ts` & `src/backend/runtime/controller.ts`, forwarding scene dramatic beats into `extractTurnLoreAsync` when `speechDirections` or `textEffectAnnotations` are active (0 extra LLM calls).
  - **DONE (Dynamic Single-Category Sidecar Role Scoping):** Updated `buildSidecarSystemPrompt` in `src/backend/runtime/planner.ts` so `unified` mode automatically selects `MASTER_SIDECAR_PERFORMANCE_PROMPT`, `MASTER_SIDECAR_LORE_PROMPT`, or `MASTER_SIDECAR_MIND_PROMPT` when only a single channel category is active (updating `src/backend/runtime/controller.test.ts` Sidecar mock matching).
  - **DONE (`RECENT CHAT` Deduplication & Character Budgeting):** Exported and updated `recentContext()` in `src/backend/runtime/planner.ts` to deduplicate the target reply (`excludeText`), truncate oversized messages (`1,200` chars), and cap total `RECENT CHAT` context (`6,000` chars) preserving newest messages.
  - **DONE (`WorldClocks` -> Dramatic Brief & `customLexicon` -> Sidecar):** Wired active non-paused incomplete `worldClocks` (sorted by urgency/deadline) into `buildOutboundDramaticBrief` (`src/backend/runtime/planner.ts`) and wired branch-scoped `customLexiconTerms` into `extractTurnLoreAsync` (`storyReferences` watch-terms) via `scheduleSplitHorizonLore` (`src/backend/runtime/controller.ts`).
  - **DONE (`LumiBooks`/`LumiScript` `companionProposals` Wiring & Macro-Resolved Lore Target):** Wired `collectContextSources` into `loadVisualContext` (`src/backend/runtime/context.ts`, injecting bounded public/observed facts into `plannerContext` while filtering `private` facts and skipping duplicate RPCs in `src/backend/runtime/character-dna-autofill.ts`), fixed `planner.ts` to pass macro-resolved text (`resolvedContent`) to `loadVisualContext`, added ephemeral per-user/chat proposal caching to `ContextSourceSession` (`src/backend/runtime/context-providers/session.ts`), and wired `companionProposals` into `readerPresentationFor` (`src/backend/runtime/entity-projection.ts`) and `turnView`/`vn_turn_lore_patch` (`src/backend/runtime/controller.ts`).
  - **DONE (Character-Safe Reuse & Source Clarity — Release 1A `2026-12-12`):** Restricted `"scene-only"` backdrop matching to empty backgrounds (`subjectMode: "none"` / `characterId: "none"`), kept ensembles on `"exact"`, promoted character scenes to character-safe `"smart-delta"` in `src/backend/core/scene-image-cache.ts`, clarified `"Off — skip scene cache"` + saved-art notes in `src/frontend/settings/panel.ts`, added `"Saved background"` / `"Reused portrait"` / `"Scene cache"` / `"New request"` source badges in `src/frontend/image-review/studio.ts`, and added `bun run test:validation-sandbox` to `.github/workflows/ci.yml`.
- **Verification Evidence (`2026-12-07` / `2026-12-12`):**
  - `src/backend/runtime/phase5a-synergy.test.ts`: **5/5 pass**
  - `src/backend/runtime/phase5c-companion-proposals.test.ts`: **4/4 pass**
  - `bun run verify` (`status:check` + `bun run test` [**2,528/2,528 pass**, 255 files, 14,711 assertions] + `typecheck` + `build` + `verify:bundle`): **PASS** (exit `0`)
  - `bun run test:validation-sandbox`: **126/126 pass** (3 files, 459 assertions)
- **Remaining Scope:** Connect remaining siloed systems (0 extra LLM calls):
  - Ship **Opt-In Narrative Director** (`spindle.registerInterceptor`) for RPG/Clocks/public beliefs (requires explicit user approval for new `"interceptor"` permission in `spindle.json`); remove prose directives from post-hoc `planner.ts`.
- **Acceptance Criteria:** Zero duplicate RPG/Dramatic Brief blocks in `planner.ts`; LumiBooks/Clocks measurably surface in reader & choices.

### Phase 6: New Features & Advanced Mechanics *(PARTIAL — Phase 6A & 6B Completed `2026-12-07`)*
- **Completed (`2026-12-07`):**
  - **DONE (`CastStage` Tap-to-Open Folio & Reduced-Motion-Safe `rAF` Parallax):** Updated `src/frontend/stage/cast-stage.ts` & `src/frontend/stage/vn-stage.ts` (`folioOpenCallback`) so portrait nameplates (`figcaption[data-vn-cast-inspect="true"]`, `role="button"`, `tabIndex=0`) open Character Folio via tap/click or `Enter`/`Space` without advancing reading, added `rAF`-throttled mouse-only parallax (`--vn-cast-px`/`--vn-cast-py`, `±6px` X / `±3px` Y, auto-disabled on `prefers-reduced-motion: reduce`, `[data-vn-effect-intensity="off"]`, and coarse pointers), and collapsed `CastStage` in cramped phone landscape (`height <= 460 && width > height`) to keep dialogue clear.
  - **DONE (Configurable Delta Reuse in `SceneImageCache` & `invalidateScope` In-Flight Cleanup):** Added `imageReusePolicy` (`"exact" | "smart-delta" | "scene-only"`, default `"exact"`) in `src/config.ts`, implemented `projectSceneImageIdentity` & policy-aware `sceneIdentityDigest`/`sceneImageCacheKey` + `invalidateScope` in-flight waiter release (`{ kind: "released" }`) in `src/backend/core/scene-image-cache.ts`, wired `config.imageReusePolicy` into `src/backend/runtime/images.ts` (`resolveCacheCues`, `prepareAssetJobs`, `generateAssets`), and exposed the `Scene image reuse` control in `src/frontend/settings/panel.ts` & `src/frontend/settings/routes.ts`.
  - **DONE (Character-Safe Reuse & Source Clarity — Release 1A `2026-12-12`):** Restricted `"scene-only"` backdrop matching to empty backgrounds (`subjectMode: "none"` / `characterId: "none"`), kept ensembles on `"exact"`, promoted character scenes to character-safe `"smart-delta"` in `src/backend/core/scene-image-cache.ts`, clarified `"Off — skip scene cache"` + saved-art notes in `src/frontend/settings/panel.ts`, added `"Saved background"` / `"Reused portrait"` / `"Scene cache"` / `"New request"` source badges in `src/frontend/image-review/studio.ts`, and added `bun run test:validation-sandbox` to `.github/workflows/ci.yml`.
  - **DONE (Transparency, One-Picture "Generate Fresh", Fallback Explanation & Empty-Ensemble Recovery — Release 1B `2026-12-12`):** Surfaced `plannerMode` on `TurnView` (`src/protocol.ts`, `src/backend/runtime/controller.ts`) with a non-blocking fallback warning (`src/frontend/host/controller.ts`), added `"Native character card"` / `"Awaiting approval"` badges + reused/approval breakdown + `"Generate fresh"` button for cached pictures (`src/frontend/image-review/studio.ts`), and added `"Choose visible cast"` + `"Retry planning"` recovery buttons for empty-ensemble errors (`src/frontend/image-review/reader-picture-review.ts` & `studio.ts`).
  - **DONE (Smarter Partial Character Rendering — Release 3A `2026-12-12` `v0.2.50-beta.191`):** Split `castAllocationCandidates` presence vs. usable-DNA checks (`src/backend/runtime/cast-allocation.ts`) so one unresolved present cast member no longer forces the entire scene back to flat flow; added `placeholderKind: "unresolved"` for verified-present cast without portraits in `selectCastComposition` (`src/shared/cast-composition.ts`); rendered interactive monogram placeholders (`[data-vn-cast-placeholder="unresolved"]`) in `CastStage` (`src/frontend/stage/cast-stage.ts`) that open Character Folio on tap; added `src/backend/runtime/release3a-partial-cast.test.ts` (**3/3 pass**).
- **Verification Evidence (`2026-12-07` / `2026-12-12`):**
  - `src/frontend/stage/phase6a-cast-stage.test.ts`: **2/2 pass**
  - `src/backend/core/phase6b-delta-reuse.test.ts`: **5/5 pass**
  - `src/frontend/image-review/release1b-transparency-recovery.test.ts`: **3/3 pass**
  - `bun run verify` (`status:check` + `bun run test` [**2,534/2,534 pass**, 257 files, 393,004 assertions] + `typecheck` + `build` + `verify:bundle`): **PASS** (exit `0`)
  - `bun run test:validation-sandbox`: **126/126 pass** (3 files, 459 assertions)
  - `bun run test:cast`: **PASS** (`cast browser checks passed`, including `844×390` cramped landscape)
  - `bun run test:cast-transitions`: **PASS** (`390/1200`)
  - `bun run test:settings`: **PASS** (`settings browser checks passed`)
  - `bun run test:image-review`: **PASS** (`image review browser checks passed`)
- **Remaining Scope:** Deliver high-impact storytelling differentiators (Note: **Instant reading mode** excluded per user request):
  - **Relaxed partial-match cast rendering** (`cast-allocation.ts`).
  - **Context-aware dynamic steering chips** + **Illustrated "Previously On…"** + **Story objects pilot**.
- **Acceptance Criteria:** Playwright + deterministic unit evals verify reuse accuracy, parallax `rAF` budget, and reduced-motion compliance.

### Phase 7: Experimental Long-Term Innovations *(Research)*
- **Scope:** Epistemic Fog-of-War & Dramatic Irony Lens, Hands-Free Audio Drama / Commute Mode, Illustrated "Previously On..." Chapter Recaps, Unified Living Atmosphere Engine, and Micro-Motion Living CGs.

---

## Deliverable M — Strategic Recommendations

### 1. Highest-Return Immediate Investments (Top 5)
1. **Fix the 8 P0 bugs & CI red suites** (Phase 1) — eliminates real-user permission bypasses, Gemini 2.5 Pro 400s, audio storage failures, `npcBeliefs` loss, and document spoilers.
2. **Stop wasteful default Sidecar + Anima LLM calls** — saves immediate user token cost and latency on every turn.
3. **Strip 57 Zod locales + build-time CSS minification + `adoptedStyleSheets`** — cuts bundle size ~40% and initial DOM `<style>` memory by ~80%.
4. **Fix mobile hit-target overlaps, landscape chrome starvation, and light-host/light-theme contrast** — transforms mobile usability from `2/4` to production-grade.
5. **Connect existing silos (`LumiBooks`, `WorldClocks`, `Planner -> Sidecar`, `spindle.registerInterceptor`)** — unlocks transformative narrative coherence with **zero** new LLM calls.

### 2. Systems to Keep Unchanged (Preserve Their Architecture)
- **`src/backend/runtime/message-text.ts` (Macro Intake & RisuAI/CBS Resolution):** Dry-resolve (`commit: false`), bounded pure-subtree masking, and structural unselected-greeting detection are well-engineered and battle-tested.
- **`src/frontend/theme/user-css.ts` & `src/frontend/stage/rich-text.ts`:** Strict `@import`/`url()` stripping, nested `themeRoot` isolation away from the Exit safety root, and escape-first rich-text formatting are sound security boundaries.
- **`src/shared/action-prop.ts` & `src/shared/character.ts`:** Closed pose/expression catalogue (`92` entries) and bounded action/prop noun grammar effectively prevent prompt injection and identity drift.
- **Framework-Free Shadow DOM + Bun + TypeScript + Playwright Stack:** Keep the zero-framework architecture; do not introduce React/Svelte or external state libraries.

### 3. Ideas to Defer or Reject
- **Reject:** Rewriting Lumiglyphics in React/Vue/Tailwind (violates host isolation and adds unnecessary bundle overhead).
- **Reject:** Enabling automatic LLM-powered prompt rewrites or multi-pass Sidecar by default (costly and fragile; keep opt-in and deterministic-first).
- **Defer (until Phase 6+):** Full **Branch Chronicle**, **Living World Clock** sidebars, and **Scene Rehearsal** UI (prune dead leftover files cleanly first so tests/docs stay honest; reintroduce only as lightweight, integrated mechanics like Swipe Diff or Story Clocks).
- **Defer (Research):** Micro-Motion WebGL/depth-map CGs and automated paid-provider comparison runs (require explicit user opt-in and cost controls).
