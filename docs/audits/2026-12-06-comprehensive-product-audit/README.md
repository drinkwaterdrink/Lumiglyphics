# Lumiglyphics — Comprehensive Product Audit, Playtest, Optimization & Evolution

**Version:** `0.2.47-beta.191` | **Branch:** `Testing-(Antigravity)` & `origin/main` @ `edf4a6a` | **Audit Date:** 2026-12-06 (Independently Reviewed)  
**Scope:** Full-product multidisciplinary audit (architecture, Spindle contracts, security, AI/prompt systems, image continuity, audio/TTS, UI/UX, mobile ergonomics, accessibility, live Playwright playtesting, performance/bundle profiling, competitive research, and 7-phase evolution roadmap).

---

## Master Index (Deliverables A–M)

| Deliverable | Document | Primary Focus |
|---|---|---|
| **A. Executive Summary** | [README.md](README.md) *(this file)* | Product state, strengths, top P0/P1 findings, highest-return evolution directions |
| **B. System & Feature Inventory** | [01-system-and-feature-inventory.md](01-system-and-feature-inventory.md) | Subsystem map, feature status matrix, doc-vs-code drift ledger |
| **C. Bugs, Reliability & Security** | [02-bugs-reliability-security.md](02-bugs-reliability-security.md) | Prioritized P0–P3 defect catalogue, race conditions, Spindle permissions & trust boundaries |
| **D. Architecture, Code Quality & Testing** | [03-architecture-and-code-quality.md](03-architecture-and-code-quality.md) | Monolith decomposition, duplicated infrastructure, dead/orphaned code, test/CI/mock-host audit |
| **E. Feature Improvements, Synergy & Settings** | [04-features-and-cross-system-synergy.md](04-features-and-cross-system-synergy.md) | Feature-by-feature upgrades, cross-system disconnected islands, 140+ settings & onboarding audit |
| **F. UI/UX, Mobile-First & Accessibility** | [05-ui-ux-and-mobile-audit.md](05-ui-ux-and-mobile-audit.md) | Impeccable 5-axis score (`11/20`), visual critique, mobile touch/landscape audit, WCAG 2.2 AA |
| **G. AI, Image Pipeline & Multimedia** | [06-ai-image-and-multimedia-audit.md](06-ai-image-and-multimedia-audit.md) | 10-call LLM inventory, 16-serializer consistency matrix, visual continuity, Audio/AmbientSynth/TTS |
| **H & I. Playtesting, Verification & Performance** | [07-playtesting-and-performance.md](07-playtesting-and-performance.md) | Multi-persona/5-viewport Playwright playtest, stress test, bundle & DOM/CSS/runtime baselines |
| **J & K. Innovation Portfolio & Overhauls** | [08-innovation-portfolio-and-overhauls.md](08-innovation-portfolio-and-overhauls.md) | Competitive research, 16 novel storytelling mechanics (top 5 in depth), 6 major overhaul candidates |
| **L & M. Roadmap & Strategic Recommendations** | [09-roadmap-and-strategy.md](09-roadmap-and-strategy.md) | 7-phase implementation roadmap, highest-ROI sequence, what to keep unchanged, what to defer/reject |
| **Independent Review Changelog** | [10-independent-review-changelog.md](10-independent-review-changelog.md) | Adversarial 3-reviewer challenge ledger: severity adjustments, reframes, permission/CSS corrections, new finds |
| **Visual Evidence** | [evidence/](evidence/) | 8 diagnostic Playwright screenshots (`390×844` & `844×390` across Reader, APERTURE, Workspaces, Themes) |

---

## Deliverable A — Executive Summary

### 1. Baseline Snapshot (`0.2.47-beta.191`)

| Metric | Verified Measurement |
|---|---|
| **Source footprint (`src/`)** | 320 non-test files, 102,687 lines (`tsconfig.json` `strict: true`, `typecheck` exit `0`) |
| **Unit & sandbox suites** | `bun run test`: **2,489/2,489 pass** (246 files, 103.50s); `test:validation-sandbox`: **126/126 pass** (3 files, 11.72s) |
| **Playwright browser suites** | 50 wired in `package.json` (+17 orphaned scripts). **7/10 sampled suites pass**; **3 fail on HEAD** (`test:host-lifecycle`, `test:reader-first`, `test:mobile-reader`) |
| **Bundle sizes (`dist/`)** | `dist/backend.js`: **2,379.5 KB** (2.32 MiB); `dist/frontend.js`: **2,550.3 KB** (2.49 MiB); `demo/demo.js`: **2,652.9 KB** |
| **Themes & Prompt dialects** | **14** theme presets (`THEME_PRESET_IDS`), **17** V2 image prompt dialects (`image-prompt-profile-v2.ts`), **17** inline text effects |
| **Spindle permissions** | 10 declared (`spindle.json`) + `base64_decode` capability; `lumiverse-spindle-types@0.6.23` |

### 2. Strongest Qualities

1. **Disciplined Host & Trust Boundaries:** Lumiglyphics never patches Lumiverse core source, isolates user CSS inside a nested `themeRoot` away from the `outerRoot` Exit control (`user-css.ts`), escapes rich text before formatting (`rich-text.ts`), and handles RisuAI/CBS macro intake (`message-text.ts`) with dry-resolve (`commit: false`), bounded pure-subtree masking, and structural unselected-greeting detection.
2. **Sophisticated Domain Modeling:** Closed pose/expression catalogue (`92` entries), bounded action/prop grammar (`src/shared/action-prop.ts`), durable `CharacterRegistry` with explicit alias resolution, environment patch operations with stale-contradiction neutralization, and an episode-aware `SceneImageCache` (`256` entries / `1 MiB`) prevent common AI roleplay drift.
3. **Cohesive APERTURE Editorial Reader Identity:** On mobile portrait (`390×844`), the APERTURE reader shell delivers genuinely refined editorial typography, crisp hierarchy, and high artwork visibility (`rf-iphone-390x844-read.png`), backed by offline procedural Web Audio (`AmbientSynth`) and expressive TTS direction (`speech-direction.ts`).

### 3. Top Systemic Weaknesses & Critical Findings (P0 / P1 Headline)

| ID | Sev | Finding | Impact |
|---|---|---|---|
| **C-01** | **P0** | **`PERMISSION_CHANGED` revocation misses real users & in-flight first turns** (`controller.ts:3814-3838`) | Revoking `image_gen` or `generation` leaves paid LLM & image batches running unchecked |
| **C-02** | **P0** | **Wrong `userStorage` binary arg type (`{ userId }` vs `string`) + missing `userId` in audio paths** (`controller.ts:3613`, `audio-catalog.ts:157`) | Breaks user-scoped binary audio writes/reads and hides imported audio from Planner/System One |
| **C-03** | **P0** | **Gemini 2.5 Pro HTTP 400 (`thinkingBudget: 0`) across 6 call sites + `plannerReasoning` clobbered** (`planner.ts:985-1000`) | Hard-fails Planner, Sidecar, DNA autofill & Text Filter Suggest on Gemini 2.5 Pro; ignores user reasoning effort |
| **C-04** | **P0** | **Sidecar `npcBeliefs` with `status: "knows"` dropped by inverted filter** (`story-dna-projection.ts:124`, `planner.ts:958`) | Everything an NPC explicitly knows is discarded; only `"suspects"` survives into prompts |
| **C-05** | **P0** | **Multi-paragraph document spoiler leak in Entity Presentation tooltips** (`entity-projection.ts:118-130`) | Hovering a document at paragraph 0 leaks text revealed at paragraph 5 |
| **C-06** | **P1 (P0-a11y)** | **`QuickTunerDrawer` traps focus on every `keydown` (`focus-trap.ts:43` missing `Tab` check)** (`quick-tuner.ts:282`) | Breaks `Enter`/`Space`/Arrows on the last control inside `08 Scene & Look`; `rpg-hud.ts:544` trap is also dead |
| **C-07** | **P0 / Triage** | **3 CI Playwright suites failing on HEAD** (`test:host-lifecycle`, `test:reader-first`, `test:mobile-reader`) | `test:mobile-reader` is a real CSS clobber (`lens-folio.ts:530-540`); `host-lifecycle` & `reader-first` are outdated tests |
| **C-08** | **P0** | **`vn_retry_sidecar_channel` wrong `paragraphTexts` shape + `npcBeliefs` wipe** (`controller.ts:3070-3142`) | Retrying lore channels wipes turn `npcBeliefs`; `textEffectAnnotations` retry payload is invalid |
| **C-09** | **P1** | **Wasteful default Sidecar LLM call every turn + conflicting system prompt** (`config.ts:295`, `planner.ts:3063`) | Default config fires an untracked LLM call/turn solely for `textEffectAnnotations` |
| **C-10** | **P1** | **Anima V2 forced paid LLM rewrite + cache busting; Ideogram V4 JSON corruption** (`anima.ts:184`, `images.ts:1938`) | Spurious paid text-model calls & disabled caching on Anima; `JSON.parse` failures on Ideogram V4 |
| **C-11** | **P1** | **57 Zod v4 locales (`273 KB`) + 575.8 KB unminified CSS + 16 eager ShadowRoots (`1.29 MB` `<style>`) even when closed** | Production `setupVisualNovelFrontend` mounts all hidden workspaces while `app.setVisible(false)`; `atob` freezes worker on audio import |
| **C-12** | **P1** | **1,399 `!important` rules + light-host `"lumiverse"` `1.2:1` contrast + opacity desync + mobile hit-box overlaps** | Breaks CSS cascade, fails WCAG AA on light hosts/themes, steals edge taps |

### 4. Highest-Value Strategic Opportunities

1. **Stabilize & Slim First (Phases 1–2):** Fix the 8 P0 bugs, restore 50/50 CI browser green, stop the 892 MB `.cache/browser-fixtures` disk leak, strip 57 Zod locales + minify CSS at build time (~40–50% smaller bundles), and share `VN_SHELL_PRESET_TOKENS_CSS` via constructable `CSSStyleSheet`.
2. **Connect Disconnected Intelligence Islands (Phase 5):** Lumiglyphics already built `LumiBooks`/`LumiScript` (`companionProposals`), `customLexicon`, `WorldClocks`, `StoryDNA` items, and `Speech`/`TextFX` — yet most are siloed or write-only. Unifying context flow (including feeding Planner `poseExpressionId`/`effectCues`/`bgm` into Sidecar performance passes and providing an opt-in, token-budgeted Spindle pre-generation interceptor for RPG/Director rules) unlocks dramatic coherence gains with **fewer** total LLM calls.
3. **Elevate the Visual Novel Experience (Phases 4 & 6):** Fix mobile landscape/hit-target ergonomics, unify workspaces under APERTURE's editorial aesthetic, and invest in the highest-leverage mechanics: **Cross-Modal Dramatic Beat Synchronizer**, **Living Stage Cast Composition & Layered Depth Parallax**, **Diegetic Story Artifacts**, and an **Episode-Aware Visual Continuity Ledger**.
