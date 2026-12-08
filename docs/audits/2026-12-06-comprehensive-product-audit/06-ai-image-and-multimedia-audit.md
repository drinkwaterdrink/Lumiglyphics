# Deliverable G — AI, Prompt Engineering, Image Continuity & Multimedia Audit

## 1. Complete LLM & Classifier Call Inventory

| # | Call Site & Symbol | Cadence | Budget & Timeout | Key Defects / Cost Notes |
|---|---|---|---|---|
| 1 | `planner.ts:1016` `requestPlannerOutput` | Every turn / swipe / edit / replan | `max_tokens`: 16K–32K; input **unbounded**; 2 attempts | Sends target reply **twice** (raw in `RECENT CHAT` + cleaned in `TARGET`); `RECENT CHAT` leaks `<think>`/`<true_thoughts>`/`<tracker>`; Gemini 2.5 Pro HTTP 400; `plannerReasoning` clobbered |
| 2 | `system-one.ts:141` `decidePresentation` | Per turn (`systemOneMode: on/compare`) | 2 parallel batches × 64 KB; 15s deadline | Skips #1 only under narrow conditions; otherwise duplicates classification alongside #1 |
| 3 | `planner.ts:3079` `extractTurnLoreAsync` | Per turn async (1.5s delay) — **ON BY DEFAULT** (`textEffects: "animated"`) | `min(12K, 4K+300*p)`; Unified = 1 call, Multi-pass = **3 parallel calls**; 20s; 0 retries | Default config fires 1 untracked LLM call/turn **solely** for `textEffectAnnotations` with conflicting `MASTER_SIDECAR_CURATOR_PROMPT`; `speechDirections` sends full prose **2×** (multi-pass **3–4×**) |
| 4 | `controller.ts:3052` `vn_retry_sidecar_channel` | On-demand retry | Same as #3; 20s | Wrong `paragraphTexts` shape (`string[]`); wipes `npcBeliefs` on partial merge; omits context hints |
| 5 | `character-dna-autofill.ts:113` `proposeCharacterDna` | On-demand DNA autofill | `3,500` tokens; 24 KB evidence; 45s; 2 attempts | Cleanest evidence-scoping & LumiBooks/LumiScript wiring in repo |
| 6–7 | `story-dna-harvester.ts:739, 879` `autofillLocationDNA` / `ItemDNA` | On-demand Location/Item autofill | `1,500` / `1,200` tokens; 12 evidence items | **No `AbortSignal`, no timeout, 0 retries**; ignores `parserParameters` |
| 8–9 | `prompt-rewrite.ts:153, 297` `rewriteImagePrompt` / `enrichImagePrompt` | On-demand Reroll / Fit / Enrich | up to 24K tokens; 60s; 2 attempts | Bypasses `structuredJsonParametersFor` & `jsonObject()` (breaks Gemini thinking); `enrichImagePrompt` retries without error feedback |
| 10 | `controller.ts:3214` `vn_suggest_text_filter` | On-demand Text Filter suggest | `800` tokens; 6 KB input; 25s | Raw RP prose sent as entire `user` message with no delimiter; unvalidated regex ReDoS risk |

**Per-Turn Multiplier:** **2 LLM calls/turn on default config**; **5–11 LLM calls/turn** with System One + Multi-Pass Sidecar (plus up to 3 document images + `maxImagesPerTurn` scene images).

---

## 2. Prompt Engineering & Parsing Defects

- **P0 Gemini 2.5 Pro 400 & `plannerReasoning` Clobber (`planner.ts:985-1000`):** Injecting `thinkingBudget: 0` fails across **all 6 call sites** (`planner.ts:1031, 3215`, `character-dna-autofill.ts:121`, `story-dna-harvester.ts:841, 973`, `controller.ts:3244`) on `gemini-2.5-pro*`; unconditional `thinkingConfig` overrides user `plannerReasoning` under Spindle's precedence rule (`api.d.ts:609`).
- **P0 `npcBeliefs` `knows` Inversion (`story-dna-projection.ts:124`, `planner.ts:958`, `rpg-state.ts:627`):** `knowsSecret: status === 'knows'` causes both Dramatic Brief and RPG Snapshot to drop all `"knows"` beliefs.
- **P1 `audioCues` Steal Image Slots (`planner.ts:817-834, 2531-2543`):** Audio-only top-level `audioCues` push stub entries into `normalizedCues`, consuming `maxImagesPerTurn` budget.
- **P1 `says,` Dialogue Capture Bug (`story-documents.ts:444, 472`):** `says?` in `READING_CUE_RE` sets `hasReadingVerb = true`, defeating the spoken-dialogue exclusion guard and capturing character speech as document text.
- **P1 RPG Rules Sent to Post-Hoc Visual Planner (`rpg-state.ts:514`, `planner.ts:922-973, 1060-1095`):** No `spindle.registerInterceptor` is registered, so `[SKILL CHECK: ...]` and pacing cues go to the post-hoc visual planner (which cannot change already-written prose) and are duplicated twice when `rpgMode === "full"`.
- **P2 `json-repair.ts` String-Unsafe Regexes (`planner/json-repair.ts:44-57, 152, 172`):** Trailing-comma strip runs inside quoted prose strings; key-quoting runs before inner-quote repair; misses `[THINK]`/`<|thought|>` blocks and Anthropic/OpenAI array content blocks in `extractResponseContent`.
- **P2 `story-references.ts:113`:** `cand.length < 3` permanently drops 2-letter character names (`Li`, `Ai`, `Jo`, `Bo`, `Vi`, `Yu`, `Ed`); lacks snake_case field synonyms (`stated_goals`, etc.) and string `paragraphIndex` coercion.
- **P2 `speech-direction.ts:44, 92-111`:** Exact-lowercase check drops `"whisper"` vs `"whispers"`; `anchorBounds` requires unique occurrence, dropping repeated short exclamations (`"No!"`, `"Wait,"`).
- **P2 Settings Master Prompt Drift (`shared/master-system-prompts.ts` vs `planner.ts` / `prompt-rewrite.ts`):** Settings previews are never sent to any LLM and diverge from actual runtime prompts.
- **P3 Minor:** `blizzard` maps to `"snow"` instead of `"snowstorm"` (`planner-effects.ts:143`); `text-effects.ts` uses ASCII `\w` instead of Unicode `\p{L}`; `loadVisualContext` (`planner.ts:2123`) reads raw `input.content` instead of `resolvedContent`; `custom` provider `response_format` causes 400s on wrapped Anthropic/local servers.

---

## 3. Image Pipeline, 16-Serializer Matrix & Visual Continuity

### Critical Image Pipeline Bugs
1. **[P1] Subject Correction Portrait Corruption (`images.ts:1983-2006, 2170-2195`):** `rebuildTemplate` hashes `effectiveCharacterName` as `identity` (always misses) and mutates `portrait`/`wantsCapture` without updating `characterName`, `characterKey`, or `identityFingerprint`—persisting Bob's portrait under **Alice's** key whenever Alice lacks a compatible portrait.
2. **[P1] Anima V2 Forced Paid LLM Rewrite + Cache Busting (`anima.ts:184`, `model-prompt-compiler.ts:338`, `prompt-adaptation.ts:13`, `images.ts:1938, 2202`):** `serializeAnima` emits a default `negativePrompt` on a `positive-only` V2 profile, triggering `rewriteImagePrompt(..., 'fit')` on **every** Anima cue (and setting `promptWasRewritten = true`, which nulls `cacheKey` and skips `saveLocationArt`—disabling caching for Anima V2).
3. **[P1] V1 vs V2 Budget & Policy Split (`image-prompt-profile.ts` vs `image-prompt-profile-v2.ts`, `images.ts:2133`, `image-review.ts:170`):** V1 defaults `gpt-image-2.5`/`nano-banana-2.1`/`flux3` to `3000` chars (throwing on valid V2 prompts), omits `promptProfileV2` from `ImageRequestRecord` (exposing negative-prompt fields for positive-only models), and has a **reverse Qwen-Image-3 bug** (V1 `3000` vs V2 `800`, letting 801–3000 char Qwen edits pass local validation and fail at the provider).
4. **[P1] Silent Truncation on `adaptImagePrompt` Failure (`images.ts:1930-1937`, `prompt-adaptation.ts:20`):** When `!config.reviewImages`, `fitPromptToBudget` silently overwrites `frozen` even though `promptAdaptationError` claims *"Your complete draft is retained"*.
4. **[P1] Ideogram V4 JSON Corruption (`model-prompt-compiler.ts:269, 288`):** `template-directive` and `original-reference` lack `!isIdeogramJson` guards, injecting plain English outside minified JSON payloads.
5. **[P1] Persistent Location Art & `saveBackdropArt` Poisoning (`images.ts:1066-1140, 2219`, `scene-art-index.ts:138-141`):** Early return at `1103` makes `findBackdropArt`/`findApprovedLocationArt` unreachable when `persistentLocationArt` is on; `saveBackdropArt` uses `||` and omits `subjectMode` from `backdropDigestOf`, indexing portraits as backdrops; `approvedMode: "reference"` in `ImageLibrary` (`library.ts:431`) is never consumed.
6. **[P2] Cache Identity & Hydration Bugs (`images.ts:575-602, 832, 1170, 1380, 1680`):** `prepareAssetJobs` omits `characterDNALibrary`/`storyDNASet`/`portraits` from `sceneImageIdentityFor`; `resolveCacheCues`/`generateAssets` omit `portraits`; `hydrateDnaReferenceImages` mutates DNA objects in place mid-batch.
7. **[P2] Other:** `ensureFluxKleinTags` (`prompt-rewrite.ts:120`) crashes on unescaped regex metacharacters (`"Kira (Clone)"`); `images.ts:1780` never passes `compressDataUrl` so >1.5 MB refs drop silently; `stripDanglingImageReferences` (`image-payload-sanitizer.ts:91`) only guards `nanogpt`; `compileTemplateCue` runs 3–5× per image.

### 16-Serializer Consistency Audit (`src/backend/runtime/prompt-serializers/`)
- **11 of 16 serializers** call `formatDialogueSafeArea(shotSpec)` without `brief.subjectMode`, hallucinating face/hand framing instructions onto **empty-room (`subjectMode: "none"`)** cues (only `anima`, `flux3-klein`, `recraft-v4` pass it).
- **6 serializers** (`flux3`, `gpt-image-25`, `grok-imagine-2`, `nano-banana-21`, `qwen-image-3`, `seedream-5`) call `formatCameraFraming(shotSpec)` without `styleDNA`, dropping custom lens/DOF/angle overrides.
- **`qwen-image-3.ts`:** Omits `s.attire` for ensemble cast when `expansionOn === true`; joins with `', '` while `fitPromptDocumentToBudget` (`prompt-fit-v2.ts:61-85`) re-joins with `' '`.
- **`z-image-turbo.ts:74` (`medium-style`) & `recraft-v4.ts:23` (`format-style`):** Missing from `STYLE_SECTION_IDS` (`model-prompt-compiler.ts:113`), losing `styleDNA.preserve` protection under budget pressure.

---

## 4. Audio Engine, AmbientSynth & Speech/TTS Audit

- **[P0/P1] User-Scoped Audio Broken (`audio-catalog.ts:157-179, 196-206, 315`, `controller.ts:3613`):** `{ userId }` object passed to `userStorage` string params; `userId` omitted in `turnView`, `planner.ts`, `system-one.ts`; `clearAudioUrlCache(undefined)` wipes all users' caches; empty directories fail to cache and bump `scanEpoch` repeatedly; `bytesToBase64` loops manually over up to 30 MB instead of `Buffer.from(bytes).toString("base64")`.
- **[P1] `AmbientSynth` Foley Bus & Filter Bugs (`ambient-synth.ts:240-536, 613, 745, 839, 858`):** `bond_chime` & `dice_roll` route through `duckGain -> masterGain` (silent when no ambient bed is active or user BGM plays); the other 14 foleys (including `thunder_crack`) bypass `duckGain` and `enclosureFilter` directly to `ctx.destination`; indoor `embers`/`library`/`train` transient timers hardcode 650 Hz `enclosureFilter` instead of `indoorBus`.
- **[P1] `syncSpeechCursor` Unpause, Autoplay Bypass & Redundant Call (`host/controller.ts:620-629, 709-712`):** Unconditionally calls `speech.playCurrent()` (without `{ auto: true }`) when `speech.autoplay` is on, bypassing `gestureUnlocked` on initial load and restarting paused/finished speech whenever background images arrive; lines `709-712` also redundantly re-invoke `playCurrent()`.
- **[P1] Chunked Non-MP3 TTS Blob Leak & Corruption (`speech/controller.ts:475-478, 550-556, 876-888`):** `evictOverflow` and `clearCache` never revoke `entry.extraUrls`; `prefetchCursor` concatenates non-MP3 blobs into a single invalid `Blob` instead of preserving `extraUrls`.
- **[P2] Chat Switch Audio Leak & Autoplay Recovery (`host/controller.ts:2215`, `audio-engine.ts:255-322`):** `resetChatState` never stops `audioEngine`; `AudioEngine`/`AmbientSynth` lack a one-shot gesture unlock listener after `NotAllowedError`; `stopBgm` re-enables ambient immediately instead of after the 1.5s fade.
- **[P2] Shared `AudioContext` Close & Clicks (`typewriter-audio.ts:42-44, 138, 199, 290, 315`):** `TypewriterAudioSynthesizer.destroy()` closes `AmbientSynth`'s shared context (`ownsContext` untracked); 4 oscillators lack 2.5ms attack ramps.
- **[P2] Speech Tag & Voice Resolution Bugs:** `autoCastVoicesForCast` (`voice-resolution.ts:113`) checks `\u0000` instead of `chat::${chatId}::`, leaking used voices across chats; `renderSpeechTag` (`vn-stage.ts:987`) drops the 2nd speech cue and uses `text.indexOf` instead of `anchorBounds` (missing smart quotes).
