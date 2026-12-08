# Deliverable B — System & Feature Inventory

## 1. End-to-End Runtime Architecture

Lumiglyphics runs as a two-context Spindle extension (`spindle.json`, `minimum_lumiverse_version: "1.1.6"`):

```text
Lumiverse Host
 ├── Frontend Context (src/frontend.ts -> src/frontend/host/controller.ts)
 │    ├── Component Overrides: BubbleMessage, MinimalMessage, InputArea -> null (staging ctx.ui.registerComponentOverride)
 │    ├── Outer Safety ShadowRoot (this.outerRoot): Back-to-Chat Exit control, APERTURE nav, docked Workspace shell
 │    ├── Nested Theme ShadowRoot (this.themeRoot): VnStage (scene, ambient/burst FX, dialogue sheet, scrubber, composers, dossiers)
 │    ├── Standalone ShadowRoots: SettingsPanel, ImageStudio, ImageLibrary, QuickTuner, QuickDirector, SpeechDock, PanelDock, Folio
 │    └── Typed IPC Bridge (src/protocol.ts) <---> Backend Spindle Worker
 └── Backend Spindle Worker (src/backend.ts -> src/backend/runtime/controller.ts)
      ├── Intake & Macro Engine (message-text.ts: dry-resolve, pure-subtree masking, structural waiting-card check)
      ├── Per-Chat Serialized PlanningQueue (core/planning-queue.ts) + ViewRegistry (view-registry.ts)
      ├── Narrative & Lore Intelligence (planner.ts, system-one.ts, story-dna-harvester.ts, context-providers/)
      ├── Image Pipeline (images.ts, model-prompt-compiler.ts, prompt-serializers/*, inlay-prompt/, image-review.ts, AssetScheduler, SceneImageCache)
      ├── Audio & Speech Metadata (audio-catalog.ts, audio-import.ts, speech-direction.ts)
      └── Per-User Serialized Storage (storage.ts, *-store.ts, cast-art.ts, location-art.ts, scene-art-index.ts)
```

### Source Footprint by Subsystem (`src/`, non-test)

| Subsystem | Prod Files | Test Files | Prod Size (KB) | Primary Responsibilities & Largest Modules |
|---|---:|---:|---:|---|
| `src/backend/runtime` | 69 | 100 | 1,311.1 | `controller.ts` (226 KB), `planner.ts` (191.8 KB), `images.ts` (133 KB), `storage.ts` (64.6 KB), `story-dna-harvester.ts` (46.5 KB) |
| `src/frontend/stage` | 45 | 31 | 1,103.0 | `vn-stage.ts` (188.8 KB), `character-folio.ts` (151.8 KB), `dossier-card.ts` (148.9 KB), `dossiers.ts` (60.5 KB) |
| `src/shared` | 80 | 53 | 655.2 | `story-documents.ts` (41.9 KB), `story-dna.ts` (33.3 KB), `style-dna.ts` (28.8 KB), `contracts.ts` |
| `src/frontend/theme` | 21 | 6 | 687.5 | `aperture-assets.ts` (192.2 KB, demo-only), `effects-css.ts` (79 KB), `base-css.ts` (78.2 KB), `presets.ts` (66.6 KB), `aperture/` (162.5 KB) |
| `src/frontend/settings` | 14 | 6 | 471.2 | `panel.ts` (254.6 KB), `cast-art.ts` (53.6 KB), `presentation-rules.ts` (48.6 KB) |
| `src/frontend/image-review` | 16 | 11 | 324.2 | `studio.ts` (245.7 KB), `batch-review-sheet.ts`, `reader-picture-review.ts` |
| `src/frontend/host` | 9 | 8 | 150.2 | `controller.ts` (125.9 KB), `staging-context.ts`, `game-bridge.ts`, `image-bridge.ts` |
| `src/frontend/speech` | 7 | 7 | 144.1 | `controller.ts`, `ui.ts`, `settings-ui.ts`, `read-along.ts`, `voice-resolution.ts` |
| `src/backend/inlay-prompt` | 9 | 1 | 134.9 | Legacy vendored Inlay compiler (`prompt.ts` 45.3 KB, `domain.ts`, `shot-resolution.ts`, `creative.ts`, `camera-diversity.ts`) |
| `src/backend/core` | 11 | 8 | 127.3 | `paragraphs.ts` (54.5 KB), `asset-scheduler.ts`, `scene-image-cache.ts`, `planning-queue.ts`, `visual-state.ts` |
| `src/frontend/image-library` | 2 | 1 | 66.4 | `library.ts` (56.2 KB) |

---

## 2. Feature & Mechanics Inventory

| Feature / System | Status | Primary Owners | Dependencies / Assumptions | Verification Coverage |
|---|---|---|---|---|
| **VN Reader Stage & Timeline** | Complete (desktop & portrait mobile bugs) | `vn-stage.ts`, `dialogue-sheet.ts`, `stage/store` | `ctx.ui.registerComponentOverride` (staging); `app-overlay` mount | Unit + Playwright (`test:reading`, `test:mobile-reader` failing on HEAD) |
| **APERTURE Workspace Shell & Command Search** | Complete | `reader-workspace.ts`, `theme/aperture/*` | Nested `outerRoot` / `themeRoot` Shadow DOM | Playwright (`test:reader-first` failing on Exit size) |
| **Macro Intake & RisuAI/CBS Greeting Wait** | Complete | `backend/runtime/message-text.ts` | `spindle.macros.resolve({ commit: false })` | Strong unit coverage |
| **Scene Planner & Split-Horizon Sidecar** | Complete (P0 Gemini/beliefs/budget bugs) | `backend/runtime/planner.ts`, `planner/*` | `spindle.generate` + sidecar/planner connection | Strong unit coverage (mocked LLM); 0 live evals |
| **System One Fast Classifier** | Complete (optional) | `backend/runtime/system-one.ts` | `cors_proxy` + external `/v1/systemone` HTTPS endpoint | Unit tests (mocked fetch) |
| **V2 Model-Aware Image Engine (17 Dialects)** | Complete (Anima/Ideogram/V1-split bugs) | `images.ts`, `model-prompt-compiler.ts`, `prompt-serializers/*` | `spindle.imageGen`, provider capabilities | Strong golden serializer fixtures; no live provider CI |
| **Artwork Studio, Quick Review & Retry Queue** | Complete (subject-correction & lighting bugs) | `studio.ts`, `image-review.ts`, `image-retry-queue.ts` | `spindle.images`, `vn_prepare_image` / `vn_image_review` | Unit + Playwright (`test:image-review`, `test:image-workflow`) |
| **Persistent Cast Art, Portraits & Location Art** | Partial (location poisoning & dead `reference` mode) | `cast-art.ts`, `location-art.ts`, `scene-art-index.ts` | `spindle.images`, `chats/<id>/portraits.json` | Unit + Playwright (`test:cast-preparation`, `test:image-library`) |
| **Warp External Illustrations** | Complete (isolated cache) | `external-images.ts`, `external-image-review.ts` | `app-overlay`, `image_gen` | Unit tests |
| **Character Folio & Character DNA** | Complete (DOM churn & a11y gaps) | `character-folio.ts`, `character-dna-autofill.ts` | `characters`, `LumiBooks`/`LumiScript` (autofill only) | Playwright (`test:dossiers`, `test:cast-workspace`) |
| **World Lens, Story DNA, Documents & Clocks** | Complete (document spoiler leak) | `dossier-card.ts`, `story-dna-harvester.ts`, `story-documents.ts` | Sidecar + deterministic extractors | Unit + Playwright (`test:documents`, `test:dossiers`) |
| **Audio Engine, AmbientSynth & Catalog** | Complete (P0 `userStorage` & foley bus bugs) | `audio-engine.ts`, `ambient-synth.ts`, `audio-catalog.ts` | Web Audio API, `userStorage` binary APIs | Unit tests (no unit test for `ambient-synth.ts`) |
| **Speech / TTS & Gemini Delivery Tags** | Complete (`syncSpeechCursor` & blob leak bugs) | `frontend/speech/*`, `shared/speech-direction.ts` | Host `/api/v1/tts-connections` & `/api/v1/tts/synthesize` | Playwright (`test:speech`, `test:speech:stage`) |
| **Stage Ambient, One-Shot & Inline Text FX** | Complete (reduced-motion burst gap, SR split) | `effects-css.ts`, `procedural-particles.ts`, `text-effects.ts` | CSS animations + inline SVG | Unit + Playwright (`test:text-effects`, `test:effect-policies`) |
| **CYOA Choices, Steering Chips, RPG & Game Moves** | Partial (RPG sent to wrong LLM; chips split) | `rpg-state.ts`, `game-moves.ts`, `game-bridge.ts` | Companion `vn_hints` metadata | Unit + Playwright (`test:game-moves`, `test:scene-interactions`) |
| **Settings Workspace (22 pages, 140+ keys)** | Complete (save-mode mix, no export/import) | `frontend/settings/*`, `src/config.ts` | `userStorage` `config.json` | Playwright (`test:settings*`) |
| **Branch Chronicle, WorldClockPanel, SceneRehearsal, RelationshipTracker** | **Pruned / Orphaned** (removed in `da57fbc`, files left in `src/`, asserted by `test:host-lifecycle`) | `branch-chronicle.ts`, `world-clock-panel.ts`, `scene-rehearsal.ts`, `relationship-tracker.ts`, `constellation-view.ts` | N/A — broken in `test:host-lifecycle` | Failing CI suite `test:host-lifecycle` |

---

## 3. Authoritative Documentation Drift Matrix

| Document | Documented Claims | Actual `0.2.47-beta.191` Reality | Drift Severity |
|---|---|---|---|
| `STATUS.md` | `beta.93` / `beta.74`, `10` theme presets, `bookmark timeline` deferred | `0.2.47-beta.191` (~100 betas ahead), **14** themes, bookmarks shipped (desktop) | **P1** |
| `ARCHITECTURE.md` | Titled `Cue — Living Novel`, **7** presets (`Golden hour` removed), **11** text effects, `maxCharacters: 1`, fixed upper-body framing, Inlay-only compiler | **14** presets (`THEME_PRESET_IDS` in `shared/theme-preset-ids.ts`), **17** text effects, **17** V2 prompt dialects, ensembles up to 16 subjects, Shot Director, TTS/RPG/Audio | **P1** |
| `README.md` | Advertises pruned **Scene Rehearsal**, **Branch Chronicle**, **Living World clocks**; cites `0.2.0-beta.46`, `10` themes, `Testing-(Codex)`, `visual_novel_preview`; contradicts self on single vs multi-character | Pruned features removed in `da57fbc`; `Testing-(Antigravity)`, `lumiglyphics`, 14 themes, ensembles shipped | **P1** |
| `docs/STATUS-TABLE.md` | Reports `51` browser suite scripts | `test:validation-sandbox` is a Bun unit test; actual wired browser suites = **50** (+17 orphaned scripts uncounted); counts 5 dead pruned files in 320 file total | **P2** |
| `docs/ROADMAP.md` | Narrative stops at `0.2.43-beta.185`; still lists Branch Chronicle / Clocks / Scene Rehearsal as Phase 6 future work; cites `Testing-(Codex)` | `0.2.44`–`0.2.47-beta.191` undocumented; Phase 6 items were built and pruned | **P2** |
| `SPEECH.md` | Title `Cue speech (TTS)`, `up to one` vocal cue, omits `deliveryTagSyntax` selector, 40 `<angle>` tags, `<breath>` handoff, inline `[data-vn-speech-tag]` pills | All shipped in `0.2.36`–`0.2.47-beta.191` (Limitation notes on host REST APIs remain accurate) | **P2** |
| `docs/README.md` | Designates stale `STATUS.md` & `2026-10-30` audit as current truth | ~100 betas behind HEAD | **P2** |
| `UPSTREAM.md` | Accurate provenance (`japolino/cue-living-novel`, missing upstream `LICENSE`) | Accurate (unresolved upstream license remains a pre-distribution item) | **P3** |
| `IMAGE_GENERATION_AUDIT.md`, `PINNED_PANELS_DESIGN.md` | Historical Sep/Oct 2026 docs sitting at repo root | Superseded by V2 prompt engine & APERTURE; should move to `docs/audits/` | **P3** |
