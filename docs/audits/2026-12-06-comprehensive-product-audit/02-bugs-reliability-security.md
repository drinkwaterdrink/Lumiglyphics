# Deliverable C — Confirmed Bugs, Reliability & Security Findings

All findings below are grounded in direct source inspection, unit/browser test execution, and `node_modules/lumiverse-spindle-types@0.6.23`.

---

## 1. P0 — Critical Correctness, Security & CI-Breaking Defects

### [P0-01 | Confirmed Defect | Spindle Contract & Security] Live `PERMISSION_CHANGED` Revocation Misses Real Users & In-Flight First Turns
- **Location:** `src/backend/runtime/controller.ts:3814-3838` (`registerVisualNovelBackend` → `spindle.on("PERMISSION_CHANGED", ...)`) vs `node_modules/lumiverse-spindle-types/dist/spindle-api.d.ts:150`
- **Root Cause:** Spindle's `PERMISSION_CHANGED` handler signature passes **no `userId`** (`(payload: PermissionChangedDetail) => void`). `controller.ts:3816` computes `scopePrefix = runtimeKey(userId, "")` → `"owner:"`, whereas all turns started from `onFrontendMessage` are keyed in `activeTurnKeys` as `"<userId>:<chatId>"`. Thus `key.startsWith("owner:")` is always `false`. Additionally:
  1. `planningQueue.cancelChat(userId, chatId)` (`3827`) compares `operation.userId !== undefined` (`planning-queue.ts:130`), skipping operations owned by a real `userId`.
  2. In-flight first-turn planning jobs are not yet in `activeTurnKeys`, so iterating `activeTurnKeys.keys()` misses them.
  3. Revoking `chats`, `chat_mutation`, `images`, `cors_proxy`, `characters`, `personas`, or `world_books` performs zero backend cancellation.
- **Impact:** Revoking `image_gen` or `generation` at runtime leaves paid LLM planning, split-horizon sidecar calls, and image generation batches running unchecked.
- **Recommended Fix:** On revocation, cancel across all matching `assetControllers.keys()`, `planningQueue.active()`, and `pendingLoreJobs.keys()` (matching `userId` when present, or all active scopes when omitted), and cancel `externalImages(spindle)` on `image_gen`/`generation` revocation.

### [P0-02 | Confirmed Defect | Spindle Contract Violation] Wrong `userStorage` Binary Argument Type & Missing `userId` Break User-Scoped Audio
- **Location:** `src/backend/runtime/controller.ts:3613-3620, 884, 995-996, 3577, 3585-3586`, `src/backend/runtime/audio-catalog.ts:157-179` (`audioStorageFor`), `src/backend/runtime/system-one.ts:154`; contract `spindle-api.d.ts:385-395`
- **Root Cause:** `spindle.userStorage.list(prefix?, userId?)`, `readBinary(path, userId?)`, `writeBinary(path, data, userId?)`, and `mkdir(path, userId?)` take `userId?: string` (not `{ userId }`). `controller.ts:3613-3620` and `audio-catalog.ts:162-172` cast `spindle.userStorage as unknown as ...` and pass `{ userId }` as the string parameter. Furthermore, `vn_import_audio_done` (`3642-3643`) scans under `userId` (`scopedCatalogs.get(userId)`), while `turnViewWithAudio` (`884`), `turnView` (`995-996`), `vn_set_config` (`3577`), `vn_scan_audio` (`3585-3586`), `planner.ts:203,207`, and `system-one.ts:154` omit `userId` (reading `"owner"`), and `vn_scan_audio` calls `clearAudioCatalogCache()` globally.
- **Impact:** Binary audio writes/reads fail or mis-scope on strict/operator-scoped hosts; imported audio is invisible to `turnView`, `Planner`, and `System One`; scanning audio in one user wipes all users' caches.
- **Recommended Fix:** Remove unsafe `as unknown as` casts, pass `userId` string directly, and thread `userId` through `turnView`, `turnViewWithAudio`, `vn_set_config`, `vn_scan_audio`, `clearAudioCatalogCache(userId)`, `planner.ts`, and `system-one.ts:154`.

### [P0-03 | Confirmed Defect | AI Provider Breakage] Gemini 2.5 Pro HTTP 400 (`thinkingBudget: 0`) & `plannerReasoning` Clobbered on All Gemini Models
- **Location:** `src/backend/runtime/planner.ts:985-1000` (`structuredJsonParametersFor`); contract `node_modules/lumiverse-spindle-types/dist/api.d.ts:421-425, 599-612`
- **Root Cause:** Line `997-999` checks `else if (/gemini-2\.5/i.test(model))` and injects `defaultParameters.thinkingConfig = { thinkingBudget: 0 }`. Google rejects `thinkingBudget: 0` on **Gemini 2.5 Pro** (`gemini-2.5-pro*` requires thinking ≥ 128; only `2.5-flash`/`flash-lite` allow `0`). Additionally, `structuredJsonParametersFor` injects `thinkingConfig` unconditionally on `provider === "google"` even when `config.plannerReasoning` is `"inherit" | "auto" | "low" | "medium" | "high"`; per Spindle `api.d.ts:609`, raw `parameters` win over `reasoning`, silently clamping user reasoning effort to `minimal`/`0`.
- **Impact:** Hard-breaks Planner, Sidecar, DNA autofill, and Text Filter Suggest on Gemini 2.5 Pro; silently disables user-configured `plannerReasoning` on all Gemini models.
- **Recommended Fix:** Never set `thinkingBudget: 0` on `gemini-2.5-pro*` (only `2.5-flash*`); only pin minimal/0 thinking when `plannerReasoning === "off"`, and let Spindle's `reasoning` parameter govern non-off modes.

### [P0-04 | Confirmed Defect | Context Intelligence] Sidecar `npcBeliefs` with `status: "knows"` Systematically Dropped (Logic Inversion)
- **Location:** `src/backend/runtime/story-dna-projection.ts:124`, `src/backend/runtime/planner.ts:958, 1067`, `src/shared/rpg-state.ts:627`
- **Root Cause:** `filterStoryDnaForActiveBranch` (`story-dna-projection.ts:124`) sets `knowsSecret: status === 'knows'`. Downstream, `buildOutboundDramaticBrief` (`planner.ts:958`) filters `!e.knowsSecret && e.knowledgeStatus !== "unaware"`, and `buildRpgTurnSnapshot` (`rpg-state.ts:627`) skips `if (entry.knowsSecret) continue` and `knowledgeStatus === "unaware"`.
- **Impact:** `status: "knows"` is dropped (`knowsSecret === true`), `status: "unaware"` is dropped, and **only `"suspects"` ever survives** into Planner/RPG context.
- **Recommended Fix:** Separate `isSecret` from `knowledgeStatus` (`"knows" | "suspects" | "unaware"`) in `story-dna-projection.ts:124` instead of setting `knowsSecret: status === 'knows'`.

### [P0-05 | Confirmed Defect | Narrative Integrity] Multi-Paragraph Document Spoiler Leak in Entity Presentation Tooltips
- **Location:** `src/backend/runtime/entity-projection.ts:118-130` (`projectTurnPresentation`)
- **Root Cause:** At `document.paragraphIndex` (`at`), line `127` builds `preview = document.sections.map(s => s.text.trim()).filter(Boolean).join(' ').slice(0, 320)` **without** filtering `s.paragraphIndex <= at`, attaching it as a `significance` fact with `revealedAt: anchor(at)`.
- **Impact:** Hovering a document entity at paragraph 0 (e.g., sealed letter handed over) leaks text only read aloud at paragraph 5.
- **Recommended Fix:** Filter `document.sections.filter(s => s.paragraphIndex <= at)` (or emit progressive reveal facts anchored to each section's `paragraphIndex`).

### [P0-06 | Confirmed Defect | A11y / Keyboard] `QuickTunerDrawer` Traps Focus on Every `keydown` (Breaking Enter/Space/Arrows)
- **Location:** `src/frontend/stage/quick-tuner.ts:282`, `src/frontend/image-review/focus-trap.ts:39-59` (`trapFocusWithin`)
- **Root Cause:** `QuickTunerDrawer` calls `trapFocusWithin(sheet, event, this.shadow.activeElement)` unconditionally on every non-Escape `keydown`, and `trapFocusWithin` never checks `event.key === "Tab"`.
- **Impact:** Pressing `Enter`, `Space`, or `Arrow` keys while focused on the last control in `08 Scene & Look` calls `event.preventDefault()` and jumps focus back to `this.closeBtn`.
- **Recommended Fix:** Guard `if (event.key !== "Tab") return;` inside `focus-trap.ts` (and at call sites).

### [P0-07 | P0 / Triage | CI / Browser Tests] 3 Official Playwright Suites Fail on HEAD (`edf4a6a`)
- **Location & Exact Observed Failures (Triaged):**
  1. `test:host-lifecycle` (`scripts/test-host-lifecycle-browser.ts:128`): **Outdated test (not runtime regression)** — `TimeoutError` waiting for `[data-scene-rehearsal]` after `da57fbc` intentionally pruned `SceneRehearsal`, `WorldClockPanel` (`L249`), and `BranchChronicle` (`L410`).
  2. `test:reader-first` (`scripts/test-reader-first-browser.ts:94`): **Intentional mockup compaction vs test threshold** — `39de576` shrank `[data-vn-reader-header] .round-ghost` to `32×30px` (`route-bar-reader.ts:770-773`) with `44×44` `::after` hit-box, failing `boundingBox()` `>= 32`. Bumping `--vn-header-control-height` default `30px -> 32px` preserves the mockup and passes.
  3. `test:mobile-reader` (`scripts/test-mobile-reader-browser.ts:185`): **Confirmed real CSS regression** — `lens-folio.ts:530-540` clobbers `route-bar-reader.ts:597-601`'s `44×44` `.caption-tool` down to `26×22` (`39×33 < 35` at `uiScale=1.5`, and `< 44px` even with `::after` at `1.0×`).
- **Impact:** Official CI browser job is red on HEAD; `bun run verify` misses this because it skips all browser suites.
- **Recommended Fix:** Update `test:host-lifecycle` to match `da57fbc` (or restore pruned panels if unintended), and restore `>=32px` / `>=35px` touch-target sizing on the Exit and scaled reader controls.

### [P0-08 | Confirmed Defect | Sidecar Retry] `vn_retry_sidecar_channel` Sends Invalid `paragraphTexts` Shape & Wipes Prior `npcBeliefs`
- **Location:** `src/backend/runtime/controller.ts:3070-3142`, `src/protocol.ts:64, 338`, `src/backend/runtime/story-dna-harvester.ts:691-693`
- **Root Cause:** (a) Line `3140` sends `paragraphTexts: refreshed.plan.paragraphs.map(p => p.text)` (`string[]`), violating `protocol.ts:338` (`ReadonlyArray<{ index: number; text: string }>`); (b) lines `3114-3118` pass empty `[]` arrays for non-retried sidecar channels, causing `sidecar?.npcBeliefs ?? existing?.npcBeliefs` (`story-dna-harvester.ts:692`) to **wipe all turn `npcBeliefs`** whenever another channel is retried; (c) omits `knownCast`/`previousLocation`/`structuredHints`/`openDocumentTitles` and skips `vn_turn_lore_patch` for lore channels. (Currently partially masked because `RetrySidecarChannelRequestSchema` restricts `channel` to `"speechDirections"`.)
- **Recommended Fix:** Emit `{ index, text }[]`, pass `undefined` for non-retried channels in partial sidecar merges, add `intakeEpoch`/`isCurrent`/`AbortController`, and emit `vn_turn_lore_patch` for lore channels.

---

## 2. P1 — High-Impact Bugs, Races, Security & Data-Integrity Defects

| ID | Category | Location & Symbol | Root Cause & Practical Impact | Minimal Fix |
|---|---|---|---|---|
| **P1-01** | Broken Feature | `src/frontend/host/controller.ts:862-874` (`QuickDirectorPopover.onReplanTurn`) vs `src/protocol.ts:30,33,404` | Sends `vn_replan_turn` **without required `requestId`** and **with forbidden `revision`**. Strict Zod rejects it silently; UI hangs on `"Replanning reply…"`. | Add `requestId: createUiId()`, require `swipeId ?? 0`, drop `revision`. |
| **P1-02** | Broken Feature | `src/backend/runtime/controller.ts:3018-3049` (`vn_cleanup_chat_lore`) vs `:229` | Calls `scheduleSplitHorizonLore` without resetting `sidecarState` to `'pending'` or ensuring `activeTurnKeys` ownership; line `229` bails immediately on settled turns. | Add `forceRescan: true` or reset `sidecarState: 'pending'` atomically. |
| **P1-03** | Schema Mismatch | `src/protocol.ts:40-45` (`ManualLightingSchema`) vs `image-review.ts:125-129` & `images.ts:1954-1959` | Protocol defines `.strict()` `mood`, while backend reads `lightingMood`. Any `manualLighting.mood` is silently dropped. | Export one shared `ManualLightingSchema` from `src/shared/`. |
| **P1-04** | Broken Migration | `src/backend/runtime/storage.ts:704-711` (`migrateCharacterAppearanceStates`) | Populates `next[candidate.name]` (mixed case) then checks `if (!next[key])` (lowercased), overwriting promoted tags for any capitalized character name; unserialized. | Check `if (!appearanceMapKeyFor(next, name))` inside `serializedWrite`. |
| **P1-05** | Data Corruption | `src/backend/runtime/storage.ts:1119-1144` (`saveCorrectedAppearance`) | Reads merged `loadCharacterAppearance` / `loadCharacterRegistry` (including reversible `CastArt` setups & `CharacterDNA`) and persists the merge back to learned storage. | Read raw `chats/<id>/characters.json` and `loadLearnedCharacterRegistry`. |
| **P1-06** | Dead Persistence | `src/backend/runtime/storage.ts:1222-1230` (`purgeDeletedCharacterFromStorage`) | Reads/writes non-existent `"settings/tooltips.json"` unserialized instead of `config.tooltips` in `config.json`; deleting a character never suppresses reader tooltips. | Update `config.tooltips` via `updateConfig`. |
| **P1-07** | Race / Clobber | `src/backend/runtime/controller.ts:1344-1469` (`startAssets`) vs `:2318, 2241, 3082` | Holds stale `current: StoredTurnRecord` and overwrites full turn JSON on every job update, clobbering concurrent `browser_ready`, `rpgState`, and sidecar patches. | Persist job/request deltas via `mutateActiveTurnRecord`. |
| **P1-08** | Race / Deadlock | `src/backend/runtime/controller.ts:73, 2169, 2610, 3842, 3869` (`generatingChats`) | Added on `GENERATION_STARTED`, only cleared on `GENERATION_ENDED`/`STOPPED`. Dropped events or `userId` mismatches deadlock recovery/replan forever. | Store `{ startedAt }` with bounded TTL + clear on `vn_cancel`/`closeView`. |
| **P1-09** | Concurrency | `src/backend/runtime/images.ts:2160` vs `asset-scheduler.ts:248-253` | `spindle.imageGen.generate()` has no `AbortSignal`; cancelled jobs hang until remote completion, holding `runningByProvider` slots. | Race `spindle.imageGen.generate()` against `jobSignal` + timeout. |
| **P1-10** | Worker Freeze | `src/backend/runtime/controller.ts:3611` (`vn_import_audio_file`), `audio-import.ts:24` | **Newly Discovered:** Synchronous `Uint8Array.from(atob(dataBase64), c => c.charCodeAt(0))` executes up to 30M JS callbacks on 40 MB base64 audio imports, freezing the Spindle worker thread. | Decode via `Buffer.from(dataBase64, "base64")` (or chunked decode). |
| **P1-12** | Host Compat | `src/frontend/host/staging-context.ts:7-25` vs `lumiverse-spindle-types/dist/dom.d.ts:878-884, 1029-1096, 1237` | Requires legacy staging `ctx.ui.registerComponentOverride({ host, mode, priority, component })` (absent from public `dom.d.ts`). Public V2 `ctx.registerComponentOverride({ componentId, render })` has an incompatible option shape. | Feature-detect V2 `ctx.registerComponentOverride` with verified `componentId`/hide semantics + staging fallback. |
| **P1-15** | User-ID Mismatch | `controller.ts:523-525` vs `spindle.on(...)` (`userId?: string`) | `onFrontendMessage` provides `userId: string` while core `spindle.on(...)` events omit `userId` (`"owner:"`), splitting `views`, `activeTurnKeys`, `PlanningQueue`, and `serializedWrite`. | Normalize canonical user scope when host runs single-user or omit `userId`. |

*(Additional P1 UI, AI, Image, Audio & TTS defects—including `images.ts` subject-correction portrait corruption, Anima V2 forced LLM rewrite, Ideogram V4 JSON corruption, `syncSpeechCursor` unpause/autoplay bug, `AmbientSynth` foley bus, `extraUrls` Blob leak, and contrast/a11y/cascade defects—are catalogued in detail in [05-ui-ux-and-mobile-audit.md](05-ui-ux-and-mobile-audit.md) and [06-ai-image-and-multimedia-audit.md](06-ai-image-and-multimedia-audit.md).)*

---

## 3. P2 & P3 — Medium/Low Reliability, Security & Lifecycle Findings

- **[P2 | Audio/State Leak] `resetChatState` (`frontend/host/controller.ts:2215-2247`):** Switching chats leaves previous chat's `audioEngine` BGM/ambience playing and leaves `currentBgm`, `manualMusicTrack`, `musicScope`, `retryQueue`, `invalidatedReferenceTurn`, and `panelRequests` active.
- **[P2 | Read-Only Violation] `sendState` swipe recovery (`backend/runtime/controller.ts:1184-1193`):** Compares raw `latest.content` instead of macro-resolved intake on swipe lookup (triggering extra replans) and mutates `activeTurnKeys`/`saveChatState` even when `options.readOnly === true`.
- **[P2 | Security] Untrusted Audio URLs (`audio-catalog.ts:371-380`):** `resolveAudioUrl` passes raw `http(s):`/`data:`/`blob:` strings from LLM planner cues directly to `<audio>`, enabling external tracking/SSRF fetches.
- **[P2 | Security] Unvalidated Config Fields (`src/config.ts:543, 545`):** `systemPromptProfiles` passes arbitrary objects without Zod depth/size/prototype validation, and `customCss` has no length cap. (Note: `sanitizeVnUserCss` in `user-css.ts:13-20` properly strips `@import`/`url()`/`http(s):` and isolates inside `themeRoot`.)
- **[P2 | Security] Missing Chat Ownership Checks & Uncaught `decodeURIComponent` (`controller.ts:2447-2455`):** `vn_delete_image`, `vn_cleanup_chat_lore`, `vn_get_turn_snapshot`, `vn_reading_position`, and `vn_generate_document_image` skip `spindle.chats.get(chatId, userId)`; `handleDeleteImage` calls `decodeURIComponent` unguarded.
- **[P2 | Concurrency] `SceneImageCache.invalidateScope` (`scene-image-cache.ts:636-654`):** Leaves doomed `inFlight` entries intact for new waiters; `external-images.ts:100-107` omits `signal` to `planTurn` and never invalidates on `IMAGE_DELETED`.
- **[P2 | Lifecycle] Backend & Frontend Leaks:** `registerVisualNovelBackend` returns `void` and discards all 11 disposers; ~25 module-level Maps (`pendingAudioImports`, `debugFlags`, `preparationSessions`, `cast-art.ts`/`location-art.ts` `epochs`) grow unbounded; `vn_suggest_text_filter` leaks a 25s `setTimeout` (`controller.ts:3253`). Frontend leaks `speechDuckReleaseTimer` (`host/controller.ts:1001`) on `cleanup()`, never prunes `acknowledgedAssets`, double-handles `PERMISSION_CHANGED` (`ctx.events.on` + `vn_permission`), and leaves `app`/`visibilitychange` leaked if setup throws before line `2322`.
- **[P2 | UI/Encoding] Mojibake & Miswired Callback (`host/controller.ts:1341, 1372, 790-799`):** `â€¦` rendered in audio import status; `onSwipe` sends `vn_retry_turn`.

---

## 4. Spindle Permissions & Capabilities Audit (`spindle.json` vs `lumiverse-spindle-types@0.6.23`)

| Declaration | Actual Usage | Verdict & Notes |
|---|---|---|
| `generation`, `chat_mutation`, `image_gen`, `images`, `chats`, `characters`, `personas`, `world_books` | Actively used across `controller.ts`, `images.ts`, `context.ts` | **Justified.** Note: `lumiverse-quality-auditor` flags `chat_mutation` & `app_manipulation` as high-scrutiny permissions requiring clear docs. |
| `app_manipulation` | Frontend only (`registerComponentOverride`, `mountApp`); 0 calls to `spindle.theme.*` / `setStyleMode` | **Justified if host-gated;** verify against Lumiverse 1.1.6+ contract. |
| `cors_proxy` (privileged) | Optional `system-one.ts:128` + optional NanoGPT live model fetch (`image-prompt-profile.ts:19`) | **Over-requested for typical users** when both optional features are off; graceful fallback exists if denied. |
| `base64_decode` (capability) | `controller.ts:3611` (`atob`) + `yaml@2.9.1` binary tag helper (`verify-extension-build.ts:29-35`) | **Removable if `yaml` is replaced** in `simtracker.ts` (and `atob` replaced if needed). |
| `spindle.uuid` (undocumented) | Feature-detected safely (`core/uuid.ts:9-11`) with `crypto.getRandomValues` fallback | Safe; absent from `lumiverse-spindle-types`. |
