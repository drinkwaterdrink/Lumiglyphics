# Independent Adversarial Review Changelog

**Review Method:** Three fresh-context adversarial reviewers (`Backend/Spindle/Security`, `AI/Image/Multimedia`, `UI/Mobile/Testing`) challenged every major claim, severity, root cause, and proposal in the first-pass audit directly against `src/`, `scripts/`, `spindle.json`, and `node_modules/lumiverse-spindle-types@0.6.23`.

---

## 1. Critical Corrections Applied

| Item | First-Pass Claim | Adversarial Correction |
|---|---|---|
| **Proposal `J-1` (`spindle.registerInterceptor`)** | Claimed J-1 uses only existing `generation` permission | **False.** `permissions.d.ts:8` gates pre-generation modification behind **`"interceptor"`**, which `spindle.json:9-20` does **not** declare. Shipping `J-1` expands `spindle.json` permissions and requires explicit user disclosure/approval (`AGENTS.md §5`). |
| **Overhaul `K-5` (`yaml` & `base64_decode`)** | Claimed replacing `yaml` in `simtracker.ts` allows dropping `base64_decode` from `spindle.json` | **Contradicted by code.** `controller.ts:3611` uses `atob(dataBase64)` for audio import and `verify-extension-build.ts:32-35` requires `base64_decode` whenever `atob` or `Buffer.from(..., "base64")` is present. Keep `base64_decode` declared. |
| **Overhaul `K-5` (Zod on frontend)** | Proposed splitting shared schemas to remove Zod entirely from `dist/frontend.js` | **Disproportionate.** `src/frontend/` actively imports 15+ Zod schemas from `src/shared/`. Use a tiny Bun build plugin to strip Zod's 57 non-English locales instead (~200–273 KB saved per bundle with zero `src/` churn). |
| **Overhaul `K-2` (`@layer` CSS cascade)** | Proposed `@layer base, preset, user;` | **CSS Cascade Spec Trap.** Unlayered `LEGACY_BASE_CSS` / `RPG_HUD_CSS` would beat every `@layer`, and `!important` reverses layer order. Corrected to `@layer base, aperture, preset;` (wrapping `LEGACY_BASE_CSS` + `RPG_HUD_CSS` in `@layer base`, stripping `!important`), while keeping user `customCss` **unlayered** so simple user rules naturally win. |
| **Opacity Slider UX (`min >= 0.55`)** | Proposed hard-clamping `toolbarOpacity` / `backgroundOpacity` to `>= 0.55` | **Hurts translucent glass users.** Instead, unify slider bounds between `settings/panel.ts:880-881` (`min="0"`) and `quick-tuner.ts:365,377` (`0.25`/`0.15`), add dynamic adaptive `text-shadow` contrast halos below `0.60`, and show a non-blocking contrast warning in Settings. |

---

## 2. Proposal Reframes (Eliminating Duplication)

- **`J-3` (Living Stage Cast Composition) → Reframed as Extension:** Lumiglyphics already implements layered cast compositing end-to-end (`cast-allocation.ts:12-50`, `cast-composition.ts`, `cast-stage.ts:10-164` with speaker lift, focus dimming, and off-scene strip). Extend `CastStage` + `cast-allocation.ts` (tap-to-open Folio, `rAF` parallax, relax strict all-or-nothing bailout at `cast-allocation.ts:33`) instead of building a parallel `StageCompositor`.
- **`J-5` (Episode-Aware Visual Continuity Ledger) → Reframed as Extension:** `SceneImageCache` (`scene-image-cache.ts:1-88`) already tracks episode-aware `SceneImageIdentity`. Extend `sceneImageIdentityFor` + `SceneImageCache` with configurable reuse granularity (`exact` vs `smart-delta` vs `scene-only`) and fix Anima cache-busting instead of building a parallel ledger.

---

## 3. Severity & Triage Adjustments

| Finding | First Pass | Revised | Reason |
|---|---|---|---|
| **P0-07 (3 failing Playwright suites)** | Grouped as uniform P0 failures | **Triaged by cause** | `test:host-lifecycle` = outdated test asserting pruned `da57fbc` `[data-scene-rehearsal]`; `test:reader-first` = `39de576` mockup compaction (`32×30` vs `>=32`, fixable by bumping `--vn-header-control-height` to `32px`); `test:mobile-reader` = **confirmed real CSS clobber** (`lens-folio.ts:530-540` shrinks `.caption-tool` to `26×22`). |
| **P0-06 (`QuickTunerDrawer` trap)** | P0 | **P1 (P0-a11y)** | Severe keyboard a11y bug; fix belongs in `focus-trap.ts:43` (`if (event.key !== "Tab") return;`). Also `rpg-hud.ts:544` Shadow DOM trap is dead, while `fullscreen-lightbox` & `reference-cropper` (light DOM) are safe. |
| **P1-13 (`isFrontendRequest` wildcard)** | P1 Security | **P2** | `vn_location_art` example was wrong (`controller.ts:3448` runs `LocationArtRequestSchema.parse`); still worth closing with strict Zod union. |
| **P1-14 (`safeSegment` dots)** | P1 Security | **P2** | Intra-user `userStorage` path confusion (`chats/../presentation-rules.json`), not cross-user host traversal. |
| **P1-10 (`normalizeConfig` shallow clone)** | P1 | **P3** | Latent hazard — zero callers mutate nested config properties today. |
| **P1-11 (`AssetScheduler.promptOwners`)** | P1 | **P3** | Latent hazard — `images.ts:1415` creates a fresh scheduler per batch (<16 cues, never hits 256). |

---

## 4. Newly Discovered Findings Added to the Blueprint

1. **[P1 | Worker Freeze] Synchronous 30M-Iteration `atob` in Audio Import (`controller.ts:3611`, `audio-import.ts:24`):** `Uint8Array.from(atob(dataBase64), c => c.charCodeAt(0))` runs synchronously on up to 40 MB base64 (~30 MB audio), freezing the Spindle worker thread. Fix: `Buffer.from(dataBase64, "base64")`.
2. **[P1 | Wider Blast Radius] Gemini 2.5 Pro 400 Affects 6 Call Sites:** `structuredJsonParametersFor` is called at `planner.ts:1031`, `planner.ts:3215`, `character-dna-autofill.ts:121`, `story-dna-harvester.ts:841, 973`, and `controller.ts:3244`.
3. **[P1 | Cache Busting] Anima V2 Rewrite Nulls `cacheKey` & Skips `saveLocationArt` (`images.ts:1938, 2202`):** `promptWasRewritten = true` disables scene/location caching for every Anima V2 generation.
4. **[P1 | Reverse Budget Bug] Qwen-Image-3 800-vs-3,000 Ceiling (`image-prompt-profile-v2.ts:537` vs `image-prompt-profile.ts:79`):** 801–3,000 char Qwen edits pass V1 `assertEffectivePromptBudget` and fail at the provider.
5. **[P1 | Silent Truncation] `images.ts:1930-1937` Overwrites Drafts on `adaptImagePrompt` Failure:** When `!config.reviewImages`, `fitPromptToBudget` silently truncates `frozen` despite `promptAdaptationError` claiming the complete draft was retained.
6. **[P1 | Eager Production Boot] 16 ShadowRoots / 1.29 MB `<style>` Mount Even While `app.setVisible(false)` (`host/controller.ts:506-1285`):** Production `setupVisualNovelFrontend` eagerly builds all hidden workspaces before the user ever opens Lumiglyphics.
7. **[P2] False-Security Touch-Target Regex Test (`wave4-regressions.test.ts:145-154`):** Regex only catches `!important` pixel literals, missing `var(--vn-..., 26px)` and non-`!important` rules.
8. **[P2] Dead Duplicate CSS & Opacity Desync:** `.reader-topbar` duplicated at `route-bar-reader.ts:696-707`; `[data-vn-dialogue-footer]` duplicated at `:656` & `:885`; `settings/panel.ts:880` (`min="0"`) vs `quick-tuner.ts:365,377` (`0.25`/`0.15`).
9. **[P2] `pendingAudioImports` Leak & `spindle.chat` Single-User Scope:** `controller.ts:3627-3632` leaks pending import arrays if tab closes before `done`; `spindle.chat.getMessages` / `appendMessage` (`spindle-api.d.ts:463`) accept no `userId`.
10. **[P2] Redundant `playCurrent()` Branch (`host/controller.ts:709-712`):** Re-invokes `playCurrent()` immediately after `syncSpeechCursor` already did so.
