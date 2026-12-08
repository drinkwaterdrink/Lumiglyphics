# Deliverables J & K — Competitive Research, Innovation Portfolio & Major Overhaul Candidates

---

## 1. Competitive Research & Transferable Patterns

| Reference Ecosystem | Pattern Observed | Adaptation for Lumiglyphics |
|---|---|---|
| **SillyTavern (Prome VN, Monarch, Kokoro.js)** | Chronological per-beat sprite/lighting shifts mid-reply, speaker focus dimming, letterbox framing, local WebGPU TTS profiles | Lumiglyphics already has per-paragraph cues & Cinema letterbox; missing piece is cross-modal beat synchronization (visual × TTS × SFX × text-FX) and persistent multi-layer cast compositing |
| ***Disco Elysium*** | Psyche/skills interrupting dialogue inline; Thought Cabinet as an active ideological grid | Connect `thoughtCabinet` + `npcBeliefs` + `WorldClocks` into active CYOA choices and an opt-in pre-gen Narrative Director |
| ***Citizen Sleeper*** | Diegetic clock rings, cycle/condition tension, calculated friction before rolls | Wire `WorldClocks` into choice stakes, stage ambient tension, and `[SKILL CHECK: ...]` resolution |
| ***80 Days* (Inkle)** | Mobile-first bite-sized scrolling blocks, contextual inline links, ambient palette shifts, one-thumb bottom choices | Compact mobile landscape reading, inline tap-to-reveal lore without blocking artwork, thumb-zone choice ergonomics |
| **Generative Cinematography Loops** | Actor Profiles decoupled from Scene State + Structured Director JSON (`camera`, `lighting`, `states`, `choices`) | Already partially built (`CharacterRegistry` + `ShotDirector`), ready to close the loop with an Episode Continuity Ledger |

---

## Deliverable J — Curated Innovation Portfolio (16 Proposals)

### Top 5 Most Promising Concepts (Full 12-Point Specification)

#### 1. Opt-In Narrative Director & Transparent Spindle Pre-Generation Context Bridge
1. **Core Concept:** An opt-in, token-budgeted `spindle.registerInterceptor` that feeds verified RPG state, active `WorldClocks`, open `ThoughtCabinet` threads, public `npcBeliefs`, and `[SKILL CHECK: ...]` honor rules to the **main RP LLM** before prose generation—replacing the current broken placement inside the post-hoc visual planner.
2. **Value:** Fixes the core architectural inversion where narrative pacing/RPG directives arrive too late to influence story prose.
3. **User Experience:** Toggleable in Reading/RPG settings (`Off` by default) with a live token-budget pill (`≤500 tokens`) and full visibility in Lumiverse's Prompt Breakdown (`InterceptorBreakdownEntryDTO`).
4. **System Integration:** Consumes `storyDNASet` (`worldClocks`, `thoughtCabinet`, `npcBeliefs`), `rpgState`, and `LumiBooks`/`LumiScript` public facts; removes duplicate RPG/Dramatic Brief rules from `planner.ts`.
5. **Architecture:** `src/backend/runtime/narrative-interceptor.ts` registering `spindle.registerInterceptor` (skipping `quiet` / `impersonate` generations), assembling a bounded `<lumiglyphics_director>` block with deterministic priority truncation.
6. **Host APIs:** `spindle.registerInterceptor` (`lumiverse-spindle-types@0.6.23`), `generation` permission, **PLUS new `"interceptor"` permission** (`permissions.d.ts:8` — not currently in `spindle.json`, requiring explicit user disclosure and approval per `AGENTS.md §5`).
7. **Extra Model Calls:** **0** (piggybacks on main RP turn; actually *reduces* tokens on `planner.ts`).
8. **Performance:** < 5 ms deterministic string assembly per RP generation; bounded ≤ 500 tokens.
9. **Configuration:** Opt-in toggle + budget slider (`200–800` tokens) + per-source checkboxes (RPG, Clocks, Public Beliefs).
10. **Failure Modes:** Prompt bloat or instruction leakage into non-RP tasks → mitigated by skipping `quiet`/`impersonate`, strict char cap, and data-only framing.
11. **Complexity:** **Low–Medium** (3–4 days).
12. **Impact:** **Transformative** for RPG/long-arc narrative coherence.

#### 2. Cross-Modal Dramatic Beat Synchronizer (Visual × Voice × Audio × Text-FX)
1. **Core Concept:** Synchronize Planner's per-paragraph `poseExpressionId`, `effectCues`, `ambient`, and `bgm` with Sidecar's `speechDirections`, `textEffectAnnotations`, and `AmbientSynth` foley into a unified dramatic beat timeline.
2. **Value:** Eliminates jarring contradictions (e.g., `<whisper>` text effect on `enraged` + `shake_hard` beats) and makes paragraphs feel hand-directed.
3. **User Experience:** As the reader advances or uses Auto-Read/TTS, the visual expression, camera pulse, word-level text effect, foley accent, and voice delivery land on the **same narrative beat**.
4. **System Integration:** `planner.ts` passes decided `cues`/`effectCues`/`bgm` into `extractTurnLoreAsync`; `vn-stage.ts` triggers `SpeechController`, `AmbientSynth.playFoley`, and `triggerEffect` from one beat clock.
5. **Architecture:** Unified `TurnBeatTimeline` projection in `src/shared/beat-timeline.ts` + deterministic conflict resolver (e.g., Planner `enraged` overrides incompatible calm speech tags).
6. **Host APIs:** None beyond existing Spindle APIs.
7. **Extra Model Calls:** **0** (reuses existing Planner + optional Sidecar calls).
8. **Performance:** Negligible CPU; eliminates contradictory effect animations.
9. **Configuration:** Master "Beat Sync" toggle (default On when Audio/TTS/FX enabled) + intensity cap respecting `prefers-reduced-motion`.
10. **Failure Modes:** Over-stimulating multi-effect bursts → mitigated by per-turn cooldowns and `effectIntensity` cap.
11. **Complexity:** **Medium** (5–7 days).
12. **Impact:** **High** — elevates Lumiglyphics from layered widgets to cohesive cinema.

#### 3. Extending `CastStage` & Cast Allocation (`cast-stage.ts` + `cast-allocation.ts`) *(Mid-Term)*
1. **Core Concept:** Extend Lumiglyphics's **existing** layered cast compositor (`src/backend/runtime/cast-allocation.ts:12-50`, `src/shared/cast-composition.ts`, `src/frontend/stage/cast-stage.ts:10-164`—which already renders `[data-vn-cast-portraits]`, active-speaker lift `translateY(-6px)`, speaker-focus dimming, and off-scene strip) rather than building a parallel compositor.
2. **Value:** Unlocks multi-character visual continuity without regenerating expensive 16-subject full scenes on every beat.
3. **User Experience:** Tapping any cast card on stage opens Character Folio directly; subtle `rAF`-throttled parallax adds depth (static under `prefers-reduced-motion`).
4. **System Integration:** Relaxes `cast-allocation.ts:33`'s strict all-or-nothing bailout so partial cast/background matches still render cleanly; reuses `CastStage` & `scene-art-index.ts`.
5. **Architecture:** Incremental extension of `CastStage` + `cast-allocation.ts` (no duplicate `StageCompositor` or mode toggle).
6. **Host APIs:** Existing `images` / `image_gen`.
7. **Extra Model Calls:** **Fewer** image calls (reuses persistent place + character art).
8. **Performance:** GPU-composited `transform`/`opacity` only; throttled to 1 `rAF` per frame.
9. **Configuration:** Uses existing `castMode` setting.
10. **Failure Modes:** Unmasked opaque backgrounds on portraits → mitigated by soft radial/vignette portrait framing or optional background-free portrait prompt presets.
11. **Complexity:** **Low–Medium** (3–5 days — builds on existing `CastStage`).
12. **Impact:** **High** — drastically lowers image cost while improving multi-character continuity.

#### 4. Diegetic Story Artifacts & Context-Grounded World Interactions
1. **Core Concept:** Upgrade World Lens documents, items, and `scene-interactions.ts` into tactile diegetic artifacts (wax-sealed letters, ledger entries, field notes) with progressive paragraph-locked reveals and context-grounded actions (e.g., *"Ask Mira about the eastern lantern"*).
2. **Value:** Turns World Lens from a passive inspection tray into an active *80 Days* / *Disco Elysium* investigative mechanic.
3. **User Experience:** Inline underlined items/documents open stylized artifact cards (never leaking future paragraphs); action pills pre-fill the composer (never auto-submit) with grounded context from `StoryDNASet` + `LumiBooks`.
4. **System Integration:** Fixes `entity-projection.ts:127` spoiler bug, consumes `storyDNASet.items`/`documents`/`npcBeliefs` + `LumiBooks` `companionProposals`, feeds `VnStage` composer.
5. **Architecture:** Deterministic action generator in `src/shared/scene-interactions.ts` + diegetic artifact templates in `dossier-card.ts`.
6. **Host APIs:** `world_books` (optional `LumiBooks` adapter).
7. **Extra Model Calls:** **0** (deterministic from already-extracted `StoryDNASet`).
8. **Performance:** Lazy-rendered only when artifact card is opened.
9. **Configuration:** Controlled by existing `tooltips.actionsEnabled` + reveal-safe gating.
10. **Failure Modes:** Hallucinated item capabilities → prevented by strictly grounding actions in verified `observed` facts.
11. **Complexity:** **Medium** (1 week).
12. **Impact:** **High** — deepens player agency and immersion.

#### 5. Extending `SceneImageCache` with Configurable Delta Reuse (`scene-image-cache.ts` + `sceneImageIdentityFor`)
1. **Core Concept:** Extend `SceneImageCache` (`src/backend/core/scene-image-cache.ts:1-88`, which already tracks episode-aware `SceneImageIdentity` and in-flight waiter deduplication) with a configurable reuse-granularity policy (`exact` vs `smart-delta` ignoring minor pose/`shotSpecDigest` jitter vs `scene-only`), rather than adding a parallel continuity ledger.
2. **Value:** Cuts redundant image generations by 30–50% in long conversations while preventing prop/wardrobe amnesia (and fixing Anima V2's `promptWasRewritten` cache-busting).
3. **User Experience:** Instantaneous scene transitions on dialogue beats with fewer loading spinners, plus an optional "Why this picture reused/regenerated" pill in Art Studio.
4. **System Integration:** Extends `sceneImageIdentityFor` (`images.ts:575`) and `SceneImageCache` (`core/scene-image-cache.ts`).
5. **Architecture:** Granularity mode parameter in `sceneImageIdentityFor` (no parallel ledger).
6. **Host APIs:** Existing `images` / `image_gen`.
7. **Extra Model Calls:** **0** (pure deterministic key projection).
8. **Performance:** Saves seconds of remote GPU latency and API spend per turn.
9. **Configuration:** "Visual Continuity Mode": `Every Beat (Exact)` | `Smart Delta (Recommended)` | `Scene Changes Only`.
10. **Failure Modes:** Over-aggressive reuse hiding dramatic shifts → mitigated by always generating on `startsNewScene`, `attire` change, `actionProp` change, or extreme expression shift.
11. **Complexity:** **Low–Medium** (3–4 days).
12. **Impact:** **Very High** — direct cost, latency, and continuity win.

### Proposals #6–#16 (Near-Term, Mid-Term & Research)

| # | Horizon | Proposal | Core Value & Mechanism |
|---|---|---|---|
| 6 | Near-Term | **Adaptive Pacing & Inkle-Style Mobile Reading** | Auto-chunk wall-of-text paragraphs, inline collapsible lore whispers, and one-thumb choice ergonomics |
| 7 | Near-Term | **Zero-Cost Deterministic Fast Mode** | Run Lumiglyphics with 0 Sidecar/Planner LLM calls using `paragraphs.ts`, deterministic pose/document/speech rules, and card/cached art |
| 8 | Near-Term | **Context-Aware Dynamic Steering Chips** | Generate 1-tap steering chips dynamically from active `WorldClocks`, `ThoughtCabinet` threads, and `npcBeliefs` (e.g. *"Press Mira on the lantern"*) |
| 9 | Near-Term | **Deterministic Emotional Arc & Dynamic Music Tension** | Track turn-over-turn sentiment/danger valence to crossfade BGM stems/filters (`AmbientSynth` tension layer) without extra LLM calls |
| 10 | Mid-Term | **Epistemic Fog-of-War & Dramatic Irony Lens** | Show in World Lens what the *player* knows vs what *each NPC* believes (`knows`/`suspects`/`unaware`), highlighting dramatic irony |
| 11 | Mid-Term | **Hands-Free Audio Drama / Commute Mode** | Lock-screen/pocket-friendly continuous TTS + `AmbientSynth` + auto-advance with large tap-anywhere pause/skip gesture |
| 12 | Mid-Term | **Illustrated "Previously On..." Chapter Recaps & Keepsakes** | Synthesize a 3-panel visual recap card when reopening a chat after >24h hiatus using saved History art + `chapterCodex` |
| 13 | Mid-Term | **Branch-Aware Continuity Graph & Swipe Diff Inspector** | Lightweight visual diff of what changed between Swipe 1 and Swipe 2 (wardrobe, location, beliefs, cast) without reviving full pruned Chronicle |
| 14 | Mid-Term | **Reference Portrait Studio & Multi-Angle Anchor Sheets** | Guided 1-click neutral portrait capture + `approvedMode: "reference"` wiring so character/location anchors stay locked across styles |
| 15 | Research | **Unified Living Atmosphere Engine (Prose × Art × Acoustic Coupling)** | Couple `weather` + `indoor` + `timeOfDay` + `sentiment` to automatically tune CSS color-grading, `AmbientSynth` enclosure, and image lighting deltas |
| 16 | Research | **Micro-Motion Living CGs & Choice Consequence Previews** | Subtle CSS/WebGL depth-map breathing on hero portraits + optional risk/clock-impact badges on CYOA choices |

---

## Deliverable K — Major Overhaul Candidates

| # | Candidate | Fundamental Limitations of Current System | Proposed Restructuring | Reuse & Migration Strategy | Risk |
|---|---|---|---|---|---|
| **K-1** | **Backend `BackendSession` + Unified `StorageMutex`** | `backend/runtime/controller.ts` (3,921 L) uses 25+ global Maps with no `dispose()`, `PERMISSION_CHANGED` misses real users, 7 files copy-paste flawed storage queues | Extract `StorageMutex`/`safeStorageSegment` first, wrap Maps + 11 disposers in `BackendSession` (`dispose()`), then split `controller.ts` incrementally after Phase 1 bug fixes | Reuse all pure logic in `core/`, `planner/`, `images.ts`; keep `protocol.ts` unchanged; phased extraction | Low–Med |
| **K-2** | **CSS `@layer base, aperture, preset;` + `adoptedStyleSheets` + Deferred Workspace Mount** | 1,399 `!important` rules break `base → preset → user`; 1.29 MB `<style>` & 16 ShadowRoots mount eagerly even while `app.setVisible(false)` | Wrap `LEGACY_BASE_CSS` + `RPG_HUD_CSS` in `@layer base`, layer APERTURE/presets, strip `!important`, keep user `customCss` **unlayered**; share `VN_SHELL_PRESET_TOKENS_CSS` via `adoptedStyleSheets`; defer workspace mount until reader activation | Keep `THEME_PRESET_IDS` & `data-vn-*` selectors intact; incremental per-stylesheet migration | Med |
| **K-3** | **Unified V2-Only Image Prompt & Budget Pipeline** | V1 vs V2 profile split causes 3,000-char false rejections (and reverse 800-vs-3,000 Qwen failures); `inlay-prompt` retains 63+ KB dead code | Retire V1 `resolveImagePromptProfile` limits in favor of `PromptProfileV2`; route legacy non-template cues through `anima`/`generic-tags` V2 serializer; extract 8 KB tag-syntax helpers | Keep `ImagePromptProfileV2` & all 17 V2 serializers; preserve legacy saved config fields via normalizer | Med |
| **K-4** | **Cohesive APERTURE Workspace Design System & Single Theme Registry** | 3 theme registries (`presets.ts`, `palette-tokens.ts`, `sheets-stage-palettes.ts`); emoji/dark-card leaks on light themes | Merge into 1 typed token definition per preset; replace workspace emojis with APERTURE SVGs; enforce semantic shell tokens everywhere | Keep all 14 preset IDs; update `settings/model.ts` preview generator to read canonical tokens | Low–Med |
| **K-5** | **Bundle Optimization (Zod Locale Strip + Build-Time CSS Minify + Backend `--minify`)** | `backend.js` (2.38 MB) & `frontend.js` (2.55 MB) bundle 57 Zod locales (`273 KB`) + `jsonSchema`, `yaml`, and 575.8 KB unminified CSS | Keep Zod on both sides (used by 15+ frontend schemas), strip 57 non-English Zod locales via Bun build plugin; minify CSS template strings at build time; enable `--minify` on `backend.js`; replace `yaml` in `simtracker.ts` (keep `base64_decode` for `atob` audio import) | Zero `src/shared/` churn; preserves runtime Zod validation on both boundaries | Low |
| **K-6** | **Contract-Verified Mock Spindle Host & Visual/Prompt Eval Harness** | 65 inline `SpindleAPI` mocks; 0 frontend↔backend browser integration tests; 17 orphaned browser tests; 892 MB `.cache` leak | Build one `MockSpindleHost` matching `lumiverse-spindle-types@0.6.23` with real override mount/unmount + IPC loop; fix `.cache` leak; add deterministic 17-dialect prompt evals | Incremental migration of existing tests; zero production code impact | Low |
