# Remaining Lumiglyphics roadmap

## Testing-(Codex) delivery

The [reader, artwork, and AI roadmap](implementation/2026-11-28-reader-artwork-ai-roadmap.md) tracks the next seven phases. The `0.2.22-beta.185` maintenance checkpoint adds status-table verification, direct character reference details, and Artwork Studio navigation and recovery fixes while browser CI triage continues.

The `0.2.23-beta.185` Phase 1 checkpoint adds direct Voice settings search and scene-aware resume location, along with an Art Studio output-parameter navigation fix.

The `0.2.24-beta.185` checkpoint adds Voice setup cues, Settings save-impact summaries, and an optional disclosure for earlier passages on the resume card.

The `0.2.25-beta.185` checkpoint consolidates the Settings navigation around Folio and World Lens, retaining artwork records under Advanced. Image Settings now explains review and Data Saver behavior.

The `0.2.27-beta.185` Phase 2 checkpoint adds reader-side review and individual approval.

The `0.2.28-beta.185` checkpoint (on `Testing-(Antigravity)`) completes Phase 1 contextual Settings links and image/voice prerequisite guidance, consolidates reader navigation onto the visible header and APERTURE menu (retiring the hidden rail and fixing Focus Reading), and completes Phase 2 **Approve & show next** and Art Studio **Needs attention** + **Approve selected** batch review.

The `0.2.34-beta.185` device-polish & model-upgrade checkpoint (`Testing-(Antigravity)`) fixes live scene-preparation progress/reasoning updates so tapping **Preparing the scene…** opens **Under the hood** immediately, fixes mobile top-right APERTURE/workspace close-button clipping, surfaces a direct **Fix one person in group shot** button in Art Studio, fixes **Show speech tags** & Sidecar/opt-in TTS tag delivery + persistence, and adds verified prompt budgets and V2 serializers for Recraft v4.1 Flash v2, FLUX Klein, Ideogram v4, Grok Imagine, Qwen, Muse, MiniMax-H3, Krea 2 Turbo, Seedream v5 Flash, and Z-Image Turbo.

The `0.2.35-beta.185` Wave 1 Council checkpoint (`Testing-(Antigravity)`) adds a selectable `plannerReasoning` effort setting (`off` | `inherit` | `auto` | `low` | `medium` | `high`), allows stage tapping/skipping behind the open Voice dock, warms TTS profile metadata so **Show speech tags** renders immediately, persists occurrence reference corrections and World Lens checkpoints (plus `relationship`/`thread` events) without clearing on re-render, hardens `vn_retry_sidecar_channel`, tightens `Echoed here`, adds `paragraphIndex` to Sidecar beliefs/threads/wardrobe, upgrades mobile `<44px` touch targets, fixes `test-reader-first-browser.ts`, and lands external prompt-compiler fixes (Otis/Aleister grammatical-subject placement disambiguation, omitting default `"human"` noise, compile-time empty-room skin-suffix filtering, positive-only wording, camera-native safe-area wording, and front-loaded Recraft v4 headcount/isolation).

The `0.2.36-beta.185` Wave 2 Council & Swipe Isolation checkpoint (`Testing-(Antigravity)`) adds swipe-branch isolation to `loadCharacterAppearance`, adds **Rescan & clean up dangling lore** (`vn_cleanup_chat_lore`) in Settings → Advanced → Reset and setup (preserving manual/locked entries), and delivers Wave 2 (`#7` TTS `deliveryTagSyntax` selector, `#10` live Sidecar prompt preview & conflict warning, `#12`/`#16` Art Studio 4-picture budget breakdown & per-dialect hints, `#14` Image Library → portrait maintenance link, `#19` verified outfit lock, `#20` 24h hiatus auto-expand catch-up, `#21` Quick Review Solo/Group shot toggle, and `A4` non-visual audio clause stripping in `formatSceneProse`).

The `0.2.37-beta.185` Wave 3 Council checkpoint (`Testing-(Antigravity)`) completes the Review Council menu (`#15` opt-in `Suggest classification` in Text Filtering via `vn_suggest_text_filter`, `#13` unified `09 Scene & Look` sheet with `Look & Audio` / `Steer Scene` tabs, `#22` `demo/demo.js` freshness check in `verify-extension-build.ts`, and `#5` migrating 17 browser test scripts to `node --experimental-strip-types` with `src/shared/theme-preset-ids.ts`).

The `0.2.38-beta.185` Live-Test Polish checkpoint (`Testing-(Antigravity)`) fixes `vn_suggest_text_filter` provider/model forwarding for OpenRouter/NanoGPT, upgrades Gemini 3.8 TTS to all 40 official `<angle>` inline tags (with expressive Sidecar prompting and `<angle>` pose fallback), styles `09 Scene & Look` tabs as a distinct segmented control, removes the Art Studio `Focus Sheets / All in One` toggle while surfacing the budget breakdown + model dialect tip directly on the Hub tab, and promotes **Rescan & clean up dangling lore** onto Settings Home.

The `0.2.39-beta.185` Summit Wave A checkpoint (`Testing-(Antigravity)`) fixes the reduced-motion rainbow text CSS wildcard bug (`sheets-stage-palettes.ts`), fixes `PanelDock` follow-pin swipe isolation on new swipes, repairs `test-panels-browser.ts` & `test-reader-first-browser.ts`, ships the Cinema & Narrative Framing Pack (`dutch-angle`, `worms-eye`, `birds-eye`, `first-person-pov`, `back-view`, `anamorphic` & `35mm-street` lenses, 4 new framing templates, and exposes `frame-within-frame` & `foreground-obstruction` in Art Studio), adds 3 new built-in styles (`Visual Novel — prestige painterly CG`, `90s Disposable Camera — 35mm flash`, `Anime — kinetic expressive ink`), and adds Stage Cinema Polish (`Cinema letterbox (2.39:1)` in `09 Scene & Look` + `Swipe N` indicator on alternate swipes).

The `0.2.40-beta.185` Summit Wave B checkpoint (`Testing-(Antigravity)`) fixes the root-cause Shadow DOM CSS bug that kept inline `[data-vn-speech-tag]` pills invisible inside the dialogue box (`READER_STAGE_CSS` in `reader-shell-css.ts`), adds 1-tap Guided Story-Steering Chips (`Slow down`, `Escalate`, `Sensory`, `Advance`) to the VN reply composer that toggle editable `[Director note: ...]` lines without auto-submitting, and adds automatic Gemini 3.x `<breath>` speaker-handoff resets in `SpeechController` when speakers switch between passages in the same turn.

The `0.2.41-beta.185` Summit Wave C checkpoint (`Testing-(Antigravity)`) adds Auto-Framing Rhythm anti-repetition in `ShotDirector` (`recentShots` / `cross-beat` shot-size & angle cycling that still honors explicit hints and overrides), deepens the generic built-in Visual Styles (`Anime`, `35mm Film`, `Watercolor`, `Painterly`) and adds category filter tabs (`All`, `Anime & VN`, `Painterly & Print`, `Photo & Film`, `Cinema & Noir`) to the Settings Style Library, and upgrades Stage Palette Accent Polish so the dialogue box border, header divider, speaker avatar ring, and speaker nameplate harmonize smoothly with each crossfaded scene's `--vn-scene-rim-tint`.

The `0.2.42-beta.185` Summit Wave D full 50-suite Chromium Playtest & Cleanup checkpoint (`Testing-(Antigravity)`) brings all 50 official Chromium browser suites in `package.json` to 50/50 green while fixing 8 real UX/accessibility bugs: mobile keyboard inset clearance for full-screen workspaces (`sheets-stage-palettes.ts`), Focus Reading **Show navigation** exit visibility (`route-bar-reader.ts`), keeping `[data-vn-dialogue]` and `Previous paragraph` clickable while typing in `[data-vn-input]` and on `844×390` landscape phones (`lens-folio.ts`), Document Reader focus retention & step-back `Escape` (`dossier-card.ts`), unsaved `Local display note` draft persistence across workspace switches (`dossier-card.ts`), opaque standalone Settings backing surface (`controls-css.ts`), nested Speech Settings live theme preset propagation (`vn-stage.ts`), `literature-club` WCAG AA primary button contrast (`palette-tokens.ts`), and migrating `test:story-css` to `node --experimental-strip-types`.

The `0.2.43-beta.185` Summit Wave E checkpoint (`Testing-(Antigravity)`) adds targeted Settings Home quick-jump shortcuts without changing layout, polishes all 10 themes with signature micro-flourishes and reduced-motion-safe ambient accents (`sheets-stage-palettes.ts`), expands Reading Typography to 14 presets (`editorial`, `calligraphy`, `noir-slab`, `humanist`, `rounded`, `manuscript` added) with a live typeface preview gallery in Settings, and expands built-in offline Web Audio procedural soundscapes (`library`, `train`, `wind_chimes`, `cathedral`, `crickets`, `spaceship`) and foley SFX (`door_creak`, `sword_draw`, `heartbeat`, `chime_discovery`, `glass_clink`, `footstep`) with 1-tap Settings audition controls.

1. Shipped in `0.2.12-beta.185`: Story DNA, autofill saves, speech consent, host lifecycle, and Director artwork targeting.
2. Shipped in `0.2.13-beta.185`: source-grounded Sidecar and branch-aware story data.
3. Shipped in `0.2.14-beta.185`: embedded Settings navigation, artwork lightbox focus, passage timeline and picker, camera intensity, presentation presets, and branch-aware bond banners.
4. Shipped in `0.2.15-beta.185`: exact-picture Director review, prompt format preview, accessible artwork viewing, responsive Atlas, and scoped field-by-field Location and Item autofill.
5. Shipped in `0.2.16-beta.185`: optional CYOA with scoped submission and a free-text fallback, and configurable background Sidecar collection.
6. Add Branch Chronicle, Living World clocks, and Scene Rehearsal.
7. Verify integration, compatibility, and release readiness.

After each completed phase, increment the patch version in `package.json`, `spindle.json`, and `src/shared/build-info.ts`. Update the [README](../README.md) with the installed behavior, setup, permissions, and troubleshooting guidance for that phase. Run the build, bundle verification, and unit suite before committing and pushing to `Testing-(Codex)`.

## Earlier Testing roadmap

The notes below reflect the beta.74 Testing scope. See [STATUS.md](../STATUS.md) for the delivered-feature matrix.

beta.58 refines image prompting and recovery: protected identity anchors, shared adaptation for new/replacement templates, useful-detail targets separate from provider limits, and primary repair controls. The [pipeline audit](image-pipeline-audit.md) records verified behavior and remaining runtime/quality limits. This maintenance increment does not complete the physical-device/provider benchmark work below.

## Next delivery sequence

| Order | Work | Existing foundation | Remaining outcome |
|---|---|---|---|
| 1 | E2/E3 complete scene and cast | Cast scanning/editing, outfits, supplied/saved portraits, place art and compatible reuse | Independent base background/portrait allocation shipped in beta.56. Add expression/outfit artwork variant management, broader supplied-art allocation and richer placement without generating a portrait for every roster entry or confusing speakers with physically present characters. |
| 2 | C/D reference and source reconciliation | Reveal-scoped current cards, inline links, quiet reference menu and verified earlier descriptions | Explicit identity/alias reconciliation, clearer conflicting-source precedence, and additional eligible cross-reply/companion evidence. Dynamic macro histories remain excluded until historical choices can be verified. Private or unclassified data must not become revealed knowledge. |
| 3 | H expanded world documents | Literal current-reply document viewer and item links | Combine legitimately revealed document fragments across replies, preserve earlier access states, and admit explicitly classified public companion sources. Missing or sealed contents remain unavailable. |
| 4 | G capability-based item actions | Local Ask/Examine/Approach drafts and supported provider moves | Offer meaningful Use actions only when a verified source describes the capability. Keep the user's editable intention and existing draft; clicking never declares success or silently submits a turn. |
| 5 | I deeper unified History | Saved prose/images together, source/version navigation, filters and prompt inspection | Bounded indexing/backfill beyond recoverable saved turns, deduplicate images while retaining their source uses, include additional supplied/display-art provenance, and improve missing/deleted-art and storage-limit recovery. Do not promise recovery of images whose host metadata no longer exists. |
| 6 | Release quality and compatibility | Automated unit/browser/build checks and existing themed mobile layouts | Continue polish throughout each increment. Complete physical Android keyboard, resizing, focus, navigation and theme acceptance; exercise supported host versions, representative image providers and optional companion combinations. Fixture success does not certify a real provider or device. |

The ordering is the current implementation sequence, not a delivery-date estimate. Source/reveal contracts take precedence over downstream document or item-action work. Each increment remains useful with companion extensions absent and ships separately to Testing after verification.

beta.54 delivers opt-in background hold within a prepared reply. It uses compatible available background art, releases at scene/revision boundaries, respects manual replacements and full-scene/page compositions, and leaves generation jobs and failure reporting intact. Cross-reply artwork allocation remains part of the scene/cast work below.

## Boundaries of the current presentation rules

- Template, effect and music actions resolve separately. Scopes, priority, previews and editable saved rules already exist.
- Conditional Gentle/Off covers one-shot effects, including automatic shakes. Text animation and weather retain their existing controls; OS reduced motion stays authoritative.
- Quiet/Mute reduces background music relative to its saved volume. It does not select new tracks, change speech/SFX volume, or generate audio. Extra music-selection policies are possible follow-ups rather than required for this quieting increment.
- Dialogue, current-place and verified paragraph-item conditions can match without an image. Selected-NPC and original-template conditions require retained assigned picture metadata and do not infer discarded planner candidates or physical presence.
- Wider automatic presence tracking is unfinished and must not be advertised as already reliable.

## Image generation follow-ups

Model-aware character budgets, family guidance and manual budget controls shipped in beta.51.
Catalogue-driven NanoGPT sizes, Flux route compatibility and per-picture size/ratio controls
shipped in beta.52. Current public NanoGPT adapter forwarding was inspected; that does not verify
the host version running on a user device.
Remaining: exact native tokenizer counters where public tokenizers are available, additional
provider-specific capability adapters, current-host parameter-forwarding verification, and
opt-in same-scene prompt comparisons. Metadata proves supported fields and limits, not an
artistic optimum. No automatic paid comparison generations are enabled.

beta.53 repairs ensemble prompt rejection, preserves edited repair drafts and adds measured
retry feedback plus a dedicated Fit to budget action. Native tokenizer counters and controlled
prompt comparisons remain unfinished; this repair increment does not add automatic image spending.

## Deferred ideas

Storyboard editing, a bookmark timeline, reusable presentation packs, autonomous simulation and a parallel memory/RPG engine remain deferred. They are not prerequisites for finishing the selected roadmap and will not silently expand the current implementation scope.

Image recovery polish in beta.55 adds a bounded session retry queue, one attempt per selected picture, a Retry unfinished action, completed-picture regeneration, and explicit clear/close cancellation. Quick retries skip review; edited previews retain approval. No autonomous retry loops or persisted paid jobs are introduced. Independent base background/cast allocation follows in beta.56; expression/variant management remains next.

beta.56 completes the first E2 allocation increment for opt-in Cast view: one compatible environment and up to two subjects already selected by the planner and marked present at their cue. Existing saved art and verified temporary-cache hits cost no new slot. Uncertain presence, manually selected pictures and mixed manga/action/ensemble compositions keep their prior flow. This does not finish E3 expression variants, broader supplied-art allocation or cross-reply cast presence reconciliation.

Beta.59 maintenance audit fixes History filter races and archive sizing, avoids redundant refresh rendering, and stabilizes three browser test runners. See [cross-system polish audit](extension-polish-audit.md) for findings and prioritized follow-ups; roadmap feature completion is unchanged.

Beta.60 refines selected-picture operation feedback and edited-preview recovery. Broader unified operation feedback, display-regex resilience, settings decomposition and device/provider acceptance remain follow-ups.

Beta.61 delivers display-rule syntax diagnostics and settings heading cleanup. Execution-time isolation of potentially slow regular expressions is still pending; valid syntax does not establish execution safety.

## Approved cohesive-experience improvements

The [phased plan](superpowers/plans/2026-10-23-cohesive-experience.md) tracks all ten user-approved suggestions: consistent picture workflow, prepared visual brief, cast injection transparency, prompt priorities, capability explanation, stable reader layout, overlay navigation, History moments, settings scope and measured quality acceptance. Beta.62 starts Phase 1 with shared selector/thumbnail states and reply totals. Cross-surface reader status integration and later phases remain unfinished. These increments continue on Testing; main was promoted to the beta.61 snapshot before this work.

Beta.63 extends picture status into reader progress. Cross-overlay recovery controls and local-operation mirroring remain follow-ups; prepared visual brief work is next.

Beta.64 delivers the metadata-backed prepared brief and model explanation slice of the cohesive-experience plan. Shared-style snapshot attribution and remaining reader operation/recovery integration remain pending. Cast injection transparency is the next major phase.

Beta.65 starts cast injection transparency in the reader: bounded preparation ingredient snapshots, source/conflict inspection and explicit correction-save scope. Per-person ensemble provenance and cast-workspace field-level reconciliation remain unfinished.

Beta.66 fixes the reported `vn_asset_ready` cache-cue overlap error. This maintenance release does not advance the remaining cast-workspace reconciliation features.

Beta.67 extends Phase 3 into cast-workspace source selection: saved/draft comparison and explicit field imports. Per-trait reconciliation inside free-text appearance, durable per-field origin tracking, ensemble provenance and final prompt mapping remain pending.

Beta.68 repairs writer field-format brittleness in Fit to budget and retains optional exact-wording appearance-source annotations. Wider field provenance and measured prompt-quality comparisons remain pending.

Beta.74 applies the verified cancellation, retry, queued-save, edit-reconcile, projection-reuse and reference-deadline audit findings. The [follow-up plan](superpowers/plans/2026-10-24-verified-audit-followup.md) tracks remaining compact long-reply presentation and measured storage/typewriter optimization. The older audit branch is not merged wholesale; unsupported or disproven recommendations remain excluded.


## 0.2.29-beta.185

Per-person ensemble repair (one cast slot, held previews repaired in place), structured image-version differences with **Unrecorded** legacy fields, and History **Open in Studio**. See the detailed roadmap for scope and open items.
