# Deliverable E — Feature Improvements, Cross-System Synergy & Settings/Onboarding Audit

## 1. Feature-by-Feature Improvement Matrix

| Feature | Current Fulfillment | Key Friction / Missed Opportunity | High-Value Improvement |
|---|---|---|---|
| **VN Reader & Timeline** | High on portrait; cramped on landscape | Unreachable Skip/Bookmarks on mobile; 3 competing "Hide UI" modes (`[`, `H`, eye icon); full DOM rebuilds on scrubber/HUD | Unify into 1 "Artwork View" toggle; expose touch Skip & Bookmark filter; compact landscape mode; incremental DOM updates |
| **Scene Planner & Sidecar** | Capable, but over-eager & noisy | Fires default Sidecar LLM call every turn just for `textEffectAnnotations`; sends current reply twice; `npcBeliefs: "knows"` inverted | Gate default auto-text-effects; fix `knowsSecret` & `RECENT CHAT` cap; feed Planner output to Sidecar performance pass |
| **Image Generation & V2 Engine** | Broad 17-dialect support | Anima forced LLM rewrites; Ideogram V4 JSON breakage; V1/V2 budget split; `compileTemplateCue` runs 3–5× per image | Unify onto V2 budgets/policies; fix Anima/Ideogram; cache `buildVisualBrief` per `(scene, cue)` |
| **Artwork Studio & Quick Director** | Deep control, high complexity | Studio is 3,500 lines; Quick Director buried 3 taps deep; `Replan Turn` broken (`requestId`); `manualLighting.mood` dropped | Surface Quick Director in 1 tap; fix `Replan Turn` & lighting schema; decompose Studio into 4 sub-views |
| **World Lens & Documents** | Solid reveal-scoped foundation | Multi-paragraph document spoiler leak; `Delete` tooltip works, but `storyReferences` drops 2-char names (`Li`, `Ai`) and `says,` captures dialogue | Fix spoiler filter, 2-char names, and `says,` heuristic; merge `companionProposals` from LumiBooks/LumiScript |
| **Character Folio & Cast Art** | Rich DNA + gallery | 654-line inline CSS + full `replaceChildren()` wipes scroll/focus; `saveCorrectedAppearance` bakes reversible setups | Incremental tab/detail rendering, ARIA `tablist`, preserve raw learned storage on corrections |
| **Audio Engine & AmbientSynth** | Rich procedural beds + foley | `userStorage` binary bug breaks user audio; foleys silent/un-ducked; autoplay lock stays silent; chat switch leaks BGM | Fix `userStorage` & `userId` plumbing; shared `foleyBus`; gesture unlock recovery; stop audio on chat switch |
| **Speech / TTS** | Expressive Gemini tags + read-along | `syncSpeechCursor` unpauses/bypasses gesture lock; `extraUrls` Blob leak; 2nd speech tag dropped; cross-chat voice leak | Fix `syncSpeechCursor`, `extraUrls` cleanup, `anchorBounds` + multi-marker rendering, `chat::` delimiter |
| **CYOA, Steering Chips & RPG** | Good UI foundation | RPG rules & pacing cues sent to post-hoc Planner instead of RP LLM; Steering Chips absent from always-visible inline composer | Opt-in pre-generation Spindle interceptor for RPG/Clocks; add chips to inline composer |

---

## 2. Cross-System Disconnected Islands & Synergy Opportunities

Lumiglyphics has built powerful subsystems that operate in isolation instead of reinforcing one another:

1. **LumiBooks & LumiScript (`context-providers/`) → Unused in Runtime & Reader:**
   - `collectContextSources` is wired **only** into `character-dna-autofill.ts:108`.
   - `projectTurnPresentation` (`entity-projection.ts:140`) already implements a `companionProposals` merger, **but zero production callers ever pass it** (`storage.ts:1412`, `entity-projection.ts:191`).
   - *Synergy:* Feed bounded, public-only LumiBooks/LumiScript codex facts into `loadVisualContext` and `projectTurnPresentation` so character/place lore enriches both Planner visuals and World Lens tooltips automatically.
2. **World Clocks (`world-clocks.ts`) & Thought Cabinet → Zero Narrative Agency:**
   - Persisted in `storyDNASet.worldClocks` with zero wiring into `planner.ts`, CYOA choices, or RP generation.
   - *Synergy:* Surface active urgent clocks and open Thought Cabinet threads in CYOA choice generation and an opt-in pre-gen interceptor so story beats naturally advance or resolve active tensions.
3. **Custom Lexicon (`storyDNASet.customLexicon`) → Write-Only:**
   - Stored via `add_custom_lexicon` (`story-dna-store.ts:444`) and never read by `extractTurnLoreAsync` or `senseDocumentsDeterministically`.
   - *Synergy:* Inject user-curated lexicon terms into sidecar extraction hints and deterministic document/reference matching.
4. **Planner Visuals ↔ Sidecar Performance (`speechDirections` + `textEffectAnnotations`) Blindness:**
   - Sidecar's performance pass has **no visibility** into the Planner's chosen `poseExpressionId`, `effectCues`, `ambient`, or `bgm`, allowing calm `<whisper>` text effects on `enraged` + `shake_hard` beats.
   - *Synergy:* Pass Planner's per-paragraph expression/FX/audio decisions into the Sidecar performance pass for zero-extra-call cross-modal alignment.
5. **Story DNA Items & Locations vs Planner (`planner.ts:2155-2195`):**
   - `storyDNASet.items` (curated Item DNA), `storyDNASet.documents`, and `LocationDNA.connectedLocations` / `spatialAnchors` never reach `planTurn`.
6. **Main RP Narrator LLM (No `spindle.registerInterceptor`):**
   - RPG `[SKILL CHECK: ...]` honor rules and `DramaticBrief` pacing cues (`buildRpgStaticRules`, `buildOutboundDramaticBrief`) are currently sent to the **post-hoc visual planner** (`planner.ts:922-973, 1060-1095`), which cannot alter already-written prose. Moving them to an optional, token-budgeted `spindle.registerInterceptor` (tagged with `InterceptorBreakdownEntryDTO`) fixes the architectural inversion.

---

## 3. Settings, Customization & Onboarding Audit

### Cognitive Load & Navigation
- **Scale:** **103 top-level keys** (`src/config.ts:78-195`) + **40+ nested keys** = **140+ settings across 22 pages** (`settings/routes.ts:4-27`).
- **Missing Portability (P2):** Zero JSON Export / Import for settings, presets, display regex rules, or custom CSS (only `Reset defaults`).
- **Eager DOM Weight:** `panel.ts:694-728` renders 4 full ~1,500-word master system prompts inside closed `<details>` on every mount, and those previews (`master-system-prompts.ts`) **diverge from actual runtime prompts**.

### Inconsistent Save Semantics & Overlapping Controls
- **Mixed Auto-Save vs Explicit Apply (`settings/panel.ts:150-156`):** `ADVANCED_KEYS` leaks onto non-Advanced pages (`images → style`, `images → generation`, `connections → context`, `connections → system-one`), mixing instant auto-save controls with Apply-required controls on the **exact same page** (e.g., `Save preset` auto-saves while `promptPrefix`/`negativePrompt` require `Apply`; `maxImagesPerTurn` auto-saves while `imageModel`/`imageConcurrency` require `Apply`).
  - *Fix:* Auto-save all simple toggles/selects/numbers everywhere; reserve explicit `Apply` strictly for raw code/text editors (JSON params, Display Regex, Custom CSS, System Prompts) with one consistent sticky dirty bar.
- **Dead / Overlapping / Dependent Controls:**
  - Dead `readerPreferences.theme: "light" | "dark"` (`reader-preferences.ts:56`).
  - Overlapping `directorAi`, `imageFramingDirector`, `imageOutputAspectRatio: "smart"`, and `imagePromptEngineVersion: 2`.
  - `sentimentLighting` silently depends on `atmosphericLighting` (`vn-stage.ts:3775`) without UI disabling/nesting.
  - Preset label mismatches in `settings/model.ts:196-211`: `paper-novel` (`#8a2f23` crimson) is labeled `"Sage Editorial"`, while `yamaku-classic` (`#ff7095` rose-pink) is labeled `"Cyber Amethyst"`.

### Discoverability & First-Time Onboarding
- **Hidden Onboarding:** `[data-setup]` (`settings/panel.ts:751-782`) only lives inside Settings (`home`/`reset`), never on an empty VN Stage first run.
- **Buried Quick Director:** Requires 3 taps (APERTURE → `08 Scene & Look` → `Steer Scene` tab) instead of a 1-tap reader/studio trigger.
- **Panels Menu (`showPanelsMenu`):** Off by default and buried in `Reading → Starting` despite `PresentationRulesPanel` treating it as a core pillar.
