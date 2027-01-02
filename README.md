# Lumiglyphics

Lumiglyphics is a Lumiverse Spindle extension for reading chat stories as a visual novel. Start with a text-only reader, then enable optional artwork, narration, or CYOA as your story needs them.

## Blueprint development checkpoint 0.2.82-beta.257

- Added a local visual wardrobe payload containing only revealed clothing for approved on-screen subjects.
- Tested the payload against offstage actors, private and unrevealed wardrobe, and cross-user archive access. No provider or reader path was switched over.

## Blueprint development checkpoint 0.2.82-beta.256

- Connected the experimental read-through path to Spindle user storage.
- Tested user and chat isolation, missing archives, and delayed reveal of reader-only facts. The live reader continues using its existing presentation.

## Blueprint development checkpoint 0.2.82-beta.255

- Added a read-through path that checks experimental scene evidence against the ready saved turn.
- Tested branch changes during a read, storage errors, incomplete history and audience filtering. The live reader continues using its current presentation.

## Blueprint development checkpoint 0.2.82-beta.254

- Adopted the expanded v2 blueprint and added the F01–F21 feature tracker.
- Added a read-only comparison of saved reader location and visible cast against the experimental scene replay. It reports differences without changing saved turns or exposing their contents.

## Blueprint development checkpoint 0.2.82-beta.253

- Added offline scene evidence schemas and branch replay with audience, reveal and revision checks.
- Added a scene publication prototype that preserves the last readable pointer on storage failures. The live reader still uses its existing path.

## Blueprint development checkpoint 0.2.82-beta.252

- Restored the Artwork Studio's picture-specific correction menu and subject editor, and made the existing quick retry action reachable from Picture.
- Updated browser coverage to follow the current Studio and story-document entry points.

## Blueprint development checkpoint 0.2.82-beta.251

- Settings search identifies the destination page and opens existing controls, including setup, import, backup and preset-guide actions.
- Back returns to the search box with its query. For settings that depend on a toggle, search can explain the prerequisite and focus it.

## Blueprint development checkpoint 0.2.82-beta.250

- Pinned the beta.249 baseline and added offline library and preset regression fixtures.
- Added Settings workspaces that link to existing editors, with a return path to the invoking shortcut and the previous layout still available.
- Added a phase tracker, baseline report and migration inventory in [docs/blueprint/implementation](docs/blueprint/implementation/README.md).

## Testing release 0.2.82-beta.249

- Merged Antigravity through beta.248 into Testing-(Codex), retaining the Codex fixes, UI refinements, Preset Synergy settings, and native ThreadBear v15.1 XML support.
- Render Character Folio tab labels as plain text and update regression checks for Story DNA, gallery actions, settings, and the Send button.

## Testing release 0.2.82-beta.248

Added native **ThreadBear v15.1** XML support across the reader, telemetry, and choices pipeline:
- **Inline `<font>` dialogue styling preserved**: Added `"font"` to `PROSE_FORMATTING_TAGS` so styled dialogue (`color`, `style`) survives backend filtering and reaches `rich-text.ts` sanitization.
- **`<gloss>term|definition</gloss>` tooltips**: Unwraps cleanly to the visible surface term in prose and registers a clickable codex popover (`sageInsights`) instead of leaking raw `|definition` text.
- **`<scenecard>` telemetry & scene HUD**: Hidden from VN prose while feeding `detectedSceneMetadata` (`location`, `time`, `atmosphere`) and `presetTelemetry` (on-scene cast, user/NPC attire, posture, anchor furniture).
- **`<adventurecard>` / `<dndcard>` CYOA choices**: Hidden from VN prose and parsed into clickable Lumiglyphics choices (with `[Align]` or `[Skill DC X]` labels); `<loadoutcard>` is hidden cleanly.
- **`🐻 Stella` commentary pill**: Surfaces `<sc-stella>` and `<stellaooc>` notes as an optional `🐻 Stella` pill on the final beat (`ThoughtPeek.icon`).

## Testing release 0.2.82-beta.245

Fixed Character Folio **Auto-Fill All** failing with a raw `ZodError` (`too_big` > 100 characters on `build.bodyType` / `build.age`):
- Raised `CharacterBuildDNASchema`, `CharacterHairDNASchema`, and `CharacterEyesDNASchema` field ceilings from `100` to `300` characters (`faceFeatures` and `demeanor` from `200` to `400`).
- Added boundary-aware clamping (`DNA_FIELD_MAX_LENGTH` + `clampAtBoundary`) in `character-dna-autofill.ts` before validation so verbose model descriptions never abort an entire proposal.
- Formatted `ZodError` messages in `character-dna-workflow.ts` into readable `field: message` feedback instead of raw JSON arrays.

## Testing release 0.2.82-beta.244

Completed **4 waves of UI/UX, accessibility, performance, and visual-effects polish** (`beta.241` → `beta.244`):
- **Wave 1 (`beta.241`) — Foundation, Crossfades, Lightbox & Reader Ergonomics**: Moved parallax onto `[data-vn-scene]` to restore smooth opacity crossfades & `.vn-zoom-in`; gated `blur(28px)` backdrop to letterboxed modes; fixed Lightbox preset token regex, viewport padding, Info Drawer overlap, initial zoom label, and `window` listener leak; disabled auto-dismiss on interactive RPG `Push Effort` rolls; capped desktop dialogue measure to `760px`, collapsed empty sheet headers to `28px`, reconnected `--vn-text-scale` + `line-height: 1.5`, added landscape safe-area insets, fixed topbar hitbox overlap, and eliminated the docked Settings double header.
- **Wave 2 (`beta.242`) — Tokens, Light-Theme Parity, Accessibility & Icons**: Added semantic `--vn-shell-good/warn/danger/scrim` tokens for light & dark presets; themed `<select> option` & `::selection`; fixed rain-mode `backdrop-filter` bypass on alternate dialogue styles; replaced nuclear reduced-motion overrides and fixed inline-`top` particle collapse; added `:focus-visible` across Quick Director, RPG HUD, Aperture nav, Library, and Folio; wired SVG icons + `role="tablist"` Arrow-key navigation on Folio tabs and keyboard support on Constellation SVG nodes; fixed `.btn-field-autofill` input overlap.
- **Wave 3 (`beta.243`) — De-Cluttering & Hierarchy**: Single primary accent CTA in Character Folio hero; compact `Face Ref` + `More actions ▾` disclosure on gallery cards; removed duplicate Studio CSS injection & Scene `Replan` button; pinned Quick Director's live status + `Prepare revised prompt` in a sticky footer; moved `Inspect handwriting` to Document Reader footer; grouped Reading's 13 checkboxes into 3 disclosures; indexed all `SETTINGS_FIELD_PAGES` keys in the `/` Command Palette.
- **Wave 4 (`beta.244`) — Signature Visual Effects & Motion**: Gentle compositor-only Ken Burns drift (auto-paused in menus & reduced motion), `--vn-scene-rim-tint` dialogue edge hairline, 4-stop theme-tinted `[data-vn-scrim]`, GPU opacity-only `vapor-glow`/`neon-pulse`/`voice-pulse`, soft radial-gradient particles (zero per-particle `box-shadow`), and crisp `160ms` beat-advance + tactile `:active` micro-interactions.

## Testing release 0.2.82-beta.240

Completed the **LumiSwarm-inspired reliability, accessibility, export, and scalability upgrades** (`beta.237` → `beta.240`):
- **Mobile Foreground / Tab-Wake Recovery (`beta.237`)**: Read-only `vn_get_state` (`prepare: false`) recovery controller syncs in-flight generation state cleanly after locking a phone screen, switching apps, or returning online.
- **WCAG >= 4.5:1 Chrome Contrast Guard, Procedural SVG Fallback Backdrops & What's New Notice (`beta.238`)**: Guarantees readable reader chrome across custom/built-in themes, adds zero-network theme-matched SVG stage backdrops when artwork is empty or paused, and shows a dismissible per-user update notice in Settings.
- **Lumiverse Square Avatar Cropper & Native Gallery Export (`beta.239`)**: One-click `Set as character avatar` (with 512×512 1:1 drag/zoom crop dialog uploading both cropped and original image) and idempotent `Save to Lumiverse gallery` actions in Artwork Studio and Character Folio.
- **Optional WebP Storage Optimization & Lean Chat Reads (`beta.240`)**: Opt-in PNG-to-WebP conversion (`optimizeSavedImagesWebp`, off by default, quality `70–100`) and feature-detected paginated `chat-lean-messages-v1` reads across Character DNA and Story DNA workflows.

## Testing release 0.2.82-beta.228

Added **5 toggleable Vexa-inspired reader & director systems** (working across Vexa v1.5, Deus Ex v5, and regular presets):
- **Interactive Blueprint Mini-Map & Spatial Room Consistency (`atlasMiniMapEnabled`)**: Parses Vexa `[[state:locations]]` floorplans (with topological graph fallback from `StoryDNASet.locations` on other presets), turns the reader `[data-vn-caption-scene]` location pin into an interactive multi-floor SVG Blueprint Mini-Map drawer showing rooms, doorways, landmarks, occupants, and `YOU [X,Y]`, and feeds saved room dimensions & exits into `visual-brief.ts` for consistent architecture across shots.
- **"Poker Face vs. Inner Feeling" Subtext Micro-Expressions & Vocal Masks (`subtextDirectionEnabled`)**: Synthesizes restrained camera-visible facial composure paired with subtle eye/jaw micro-tells from Vexa Inner Weather (`IW`) + `TFDY`/`Parrott`, Deus Ex `<psych>`, or masked-emotion prose (preventing overacted stock grins/panic in portraits), and derives zero-LLM Gemini TTS `speechDirections` from inline tone tags and vocal masks.
- **Live Relationship Matrix, Emotional Dams & Two-Shot Spacing (`liveRelationshipMatrixEnabled`)**: Syncs Vexa `[[state:pair]]` (12 Greek axes, expectations, boundaries) + `[[state:dam]]` (`sealed`/`straining`/`cracking`/`open` sluices) and Deus Ex `<relationships>` into Character Folio's Relationships tab (with editable Unspoken/Obstacle fields, Dam badges, and active axes summary), and guides body-language spacing in multi-character shots.
- **Temporary Physical Conditions Layer (`transientConditionsEnabled`)**: Tracks temporary visual tells (rain-soaked hair, alcohol/emotional flush, wrapped bandages, bruises, fatigue) across turns—clearing weather tells on room shifts and durable tells on recovery or via Character Folio's interactive add/remove condition strip.
- **Chekhov Visual Foreshadowing & "Meanwhile…" Cutaway Postcards (`chekhovPropsEnabled`, `meanwhileCutawaysEnabled`)**: Quietly weaves concrete room-planted Chekhov props/seeds into background scene prompts while filtering out abstract plot spoilers, and surfaces public `<meanwhile>` / opt-in `[[vexa_meanwhile]]` vignettes as a final-beat **"Meanwhile…"** postcard modal (never exposing secret `[[state:offscreen_agendas]]`).

## Testing release 0.2.82-beta.227

Added native **`[Lumi] Vexa v1.5` Preset Synergy** and an **animated dice roll stage visual**:
- **Vexa Double-Bracket Expressive Tags & Lore**: `text-effects.ts` now converts Vexa's 16-color `[[color:tone]]` dialogue spans, legacy `[[font color="#HEX"]]`, and standalone kinetic tags (`[[heavy]]`, `[[stretch]]`, `[[echo]]`, `[[fracture]]`); `paragraphs.ts` extracts inline `[[vexa_lore term="..."]]` into clickable `@Sage` tooltips and Chapter Codex entries while keeping prose natural.
- **Vexa Readable Props & Mid-Prose GFX Cards**: `panels.ts` now parses `[[vexa_sms]]`, `[[vexa_discord]]`, `[[vexa_parchment]]`, `[[vexa_terminal]]`, `[[vexa_notification]]`, and mid-prose `<!-- GFX_START -->` visual cards (separate from trailing `[[internal_states]]`) as Beat Prop Chips and Stage Prop Overlay cards.
- **Vexa `[[internal_states]]` Telemetry, Peeks, Director Cues & Choices**: `preset-telemetry.ts` extracts live `[[clothes]]`/`[[pose]]`, `[[user_clothes]]`/`[[lighting]]`, off-screen cast, anti-spoiler `newFaces` (excluding `[[private]]`), `[[state:entityMem]]` beliefs, and `[[state:story_notes]]`/`[[state:chekhov]]` threads; `paragraphs.ts` bridges `[[state:thoughts]]` and optional `[[vexa_peek]]` to Mind-Peek pills, `[[director_cue]]` to camera/mood hints, and `[[vexa_choices]]` to reader buttons.
- **Animated Dice Roll Visual (`<fate>` & `[[vexa_roll]]`)**: Upgraded the beat roll pill in `vn-stage.ts` into a tappable button that triggers a faceted inline SVG `d20`/`d100` tumble animation with rolling number ticks, tier-colored impact glow, modifier/DC breakdown, optional note, and full `prefers-reduced-motion` support.

## Testing release 0.2.82-beta.226

Fixed stale Character DNA on held picture rebuilds, persona DNA grounding, and the `In Scene` indicator for the active user persona:
- **Live Character DNA Reload on Picture Review/Rebuild**: `images.ts` now reloads fresh `characterDNALibrary` and `storyDNASet` on **Prepare replacement** (and before final dispatch if an ensemble member's appearance was empty) and passes the rebuilt brief into `metadataFor`, so saving a character's DNA in Character Folio resolves `"No usable appearance was resolved"` without replanning the whole turn.
- **Consistent User Persona Detection & First-Name Grounding**: `planner.ts` now matches first-name persona references (e.g., `"Aleister"` → `"Aleister Crowley"`) and auto-includes the persona in `ensembleSubjects` when over-the-shoulder or camera-relative framing puts them in frame; `visual-brief.ts` grounds aliases and unique first-name mentions inside solo/OTS visual descriptions.
- **Persona `In Scene` Glowing Dot**: `character-folio.ts` now resolves `loreMap` across canonical IDs/aliases and marks the active `userSpeaker` persona as `inScene` when referenced by name, first name, alias, or 2nd-person (`"you"`/`"your"`).

## Testing release 0.2.82-beta.225

Made Character DNA **Auto-fill All** faster and resilient to minor LLM formatting quirks:
- **Resilient Proposal Normalization**: Added `normalizeRawDnaChanges` in `character-dna-autofill.ts` so valid Character DNA proposals succeed on the first attempt instead of failing/retrying on harmless LLM JSON quirks (case differences like `"GENERATED"`, extra metadata keys, comma-separated array fields, blank/null empty fields, source names instead of `source:0` IDs, or missing `sourceRefs` on inferred fields), while still failing closed if zero valid fields are returned.
- **Faster Evidence Collection & Prompting**: Parallelized `chat.getMessages`/`loadReadingPosition` and `loadVisualContext`/`collectContextSources`, tightened the evidence character budget (`24k` → `14k`) and passage window, and reduced the output token budget (`3500` → `2400`) to cut Auto-fill All latency.

## Testing release 0.2.82-beta.224

Fixed `@Sage` inline lore highlights and popovers:
- **Visible Fixed Popovers**: Updated `showSagePopover` in `dossiers.ts` to use `.vn-inline-tooltip-popover.vn-sage-popover` (`position: fixed; z-index: 260;`) and `.vn-inline-tooltip-body`, plus toggle-on-reclick so tapping `@Sage` terms opens the insight card cleanly on-screen.
- **Clean Inline Highlight Styling**: Added `[data-vn-root] [data-vn-sage-term]` and `.vn-inline-tooltip-badge` styling in `dossier-css.ts` so `@Sage` terms render as crisp dotted-underline inline lore links instead of browser-default grey buttons.
- **Chromium Viewport Assertion**: Tightened `scripts/test-preset-synergy-browser.ts` to assert `position === "fixed"`, `borderTopWidth === "0px"`, and full vertical/horizontal bounds inside `360×800`.

## Testing release 0.2.82-beta.223

Implemented **Preset-Agnostic Diegetic Story Documents & Maps**:
- **Clean Document Sensing**: Stripped inline HTML style attributes (`color:#CC79A7`) and masked spoken dialogue metaphors (`"stamps files"`, `"whole file cabinets"`, `"slides a pen or a ledger"`) so only real narrative documents, explicit quoted text, maps, and `<visuals>` props are surfaced.
- **Beat Prop Chips (No Noisy Prose Boxes)**: Replaced inline `[data-vn-entity]` word boxes on document terms in prose with clean clickable Beat Prop Chips (`🗺️`, `✉️`, `📱`, `💻`, `📖`, `📜`) in the beat header bar that open the Document Reader directly.
- **AI Document Composer & Main Story AI Canon Sync**: Added `✨ Compose Contents (AI)` (with optional steering hint + inline edit/save) for unwritten readable props, `🗺️ Generate Map / Close-Up` for maps, and automatic branch-scoped injection of composed document canon into Main Story AI context via `narrative-director.ts` even when Narrative Director is off.

## Testing release 0.2.82-beta.222

Polished **Preset Synergy** readability, persistence, and mobile visual QA:
- **Automatic `@Dialogue Color` Contrast Clamping**: Added `clampDialogueColorForContrast` in `rich-text.ts` (wired to each preset's light/dark dialogue surface in `vn-stage.ts`) so dark speaker colors lift cleanly on dark themes and pale colors darken cleanly on light/paper themes while preserving hue.
- **`@Sage` → Chapter Codex Persistence**: `harvestTurnStoryDNA` now upserts `<sage>` `[World]` and `[Character]` insights into branch-scoped `chapterCodex` entries so lore notes persist across turns and clean up on swipes/deletions.
- **Live Chromium Mobile Visual QA**: Added `scripts/preset-synergy-browser-fixture.ts` and `scripts/test-preset-synergy-browser.ts`, verifying `StagePropOverlay`, `Quote in Reply →`, Mind-Peek pill/popover, `@Sage` inline tooltips, and contrast-clamped dialogue at `360×800` and `320×568` viewports.

## Testing release 0.2.82-beta.221

Implemented **Preset Synergy Phase 4 (Bidirectional Spindle Macros, `<director_cue>` Hints & Preset Authoring Kit)**:
- **Bidirectional Spindle Macros (`preset-macros.ts`)**: Registered `{{lumiglyphics_cast_dna}}`, `{{lumiglyphics_scene_wardrobe}}`, and `{{lumiglyphics_author_guide}}` on Spindle's macro registry (`updateMacroValue` cached for instant zero-RPC prompt assembly) so roleplay presets can pull live Character Folio DNA, active outfits, spatial anchors, and postures straight into their prompt blocks.
- **Optional `<director_cue>` Beat Hints**: Presets can emit `<director_cue shot="..." mood="..." sfx="..." />` to hint shot templates and SFX cues directly to the planner at zero extra LLM cost (automatically stripped from reader prose).
- **In-App Authoring Kit**: Added a collapsible *Preset Synergy & HTML Prop Authoring Guide* card with a one-click Copy button in Settings → Text filtering.

## Testing release 0.2.82-beta.220

Implemented **Preset Synergy Phase 3 (Native VN Stage Interactive Preset Mechanics)**:
- **`@True Thoughts` Mind-Peek Pill**: Private `<true_thoughts>` blocks stay 100% excluded from visible prose, hints, and planner prompts while surfacing an optional character-tinted `💭 <Character>` beat pill and inline popover (controlled by Reading → *Character private thoughts*: `peek` or `hidden`).
- **`@Sage` Inline Lore Tooltips**: Extracts `- [World|Character] Phrase | Title | Insight` entries from hidden `<sage>` blocks and highlights matching phrases directly in stage dialogue with tappable lore popovers.
- **`@Expressive Dialogue` & `@Dialogue Color`**: Maps preset expressive tags (`<whispering>`, `<trembling>`, `<angry>`, `<excited>`, `<dizzy>`, `<crying>`, `<anxious>`, `<hurt>`, `<intoxicated>`, `<deadpan>`, `<shout>`) onto Lumiglyphics's per-letter/style text-effect engine and preserves safe color-only `<span style="color:...">` / `<font color="...">` dialogue styling.
- **`@CYOA` & `@Fate` Resolution**: Parses numbered `<cyoa>` choices into native stage choice buttons and deterministically resolves `<fate odds="..." roll="..."><pass>...</pass><fail>...</fail></fate>` branches onto the winning outcome with a compact `[🎲 Fate · <odds>% — Passed/Failed]` beat badge.

## Testing release 0.2.82-beta.219

Implemented **Preset Synergy Phase 2 (Zero-Call Preset Telemetry Sync & 3-Layer Hybrid Continuity)**:
- **Zero-Call Preset Telemetry Parser (`preset-telemetry.ts`)**: Deterministically extracts `<status>` (Clothes, Physical, Inventory, and `(Off-scene)`/`(Departed)` exclusions), `<continuity>` (`Stage:` furniture anchors, proximity, postures), `<truths>`/`<hidden_truths>` (`Knows:`/`Suspects:`/`Misled:` epistemic beliefs), `<threads>`/`<story_threads>`, and `@New Faces` (`<face>`/`<extra>` with `(secret)` stripping and unrevealed true-name spoiler guards) at zero extra LLM cost.
- **3-Layer Hybrid Continuity**: Merged `reusedScene` → `presetTelemetry` → `proposal`/`inferAttireStateFromNarrative` in `planner.ts` and hydrated unlocked Character DNA fields in `controller.ts` so clothing, physical state, and spatial posture tracking seamlessly persist even when switching mid-chat from a tracker-rich preset to a plain-prose preset.

## Testing release 0.2.82-beta.218

Implemented **Preset Synergy Phase 1 (On-Stage Diegetic HTML Visual Props & Built-In Prop Skin Kit)**:
- **On-Stage Diegetic Prop Overlay (`StagePropOverlay`) & Beat Pills**: In-story HTML `<visuals>` props now surface automatically on the exact story beat where they appear (configurable in Reading settings as `auto_open`, `pill`, or `off`), with a compact `📜 <Title>` inspect pill, timeline scrub pip, one-tap `"Quote in Reply →"` draft insertion, and automatic `StoryDocument` clue projection into CYOA/RPG choice gates—no manual Panels drawer hunting needed.
- **6 Built-In Responsive Prop Skins**: Added `parchment`, `terminal`, `phone`, `dossier`, `relic`, and `clipping` skins via `<visuals preset="..." title="...">` inside the strict `script-src 'none'` sandbox, with smart heading title extraction and plain-text excerpting.

## Testing release 0.2.82-beta.217

Fixed **Deux Ex Machina 5** (and similar multi-section XML roleplay presets) narrative parsing so `<prose>` is never dropped when it embeds `<visuals><style>...</style><div>...</div></visuals>` HTML/CSS cards, standalone `<sage>` lore blocks and preset sidecar sections (`<scene_plan>`, `<relationships>`, `<threads>`, `<plotlines>`, `<meanwhile>`, `<truths>`, `<foreshadow>`, `<psych>`, `<undercurrents>`, `<continuity>`) never leak into reader dialogue, and pipe-delimited `<tracker>` HUD headers populate scene time, date, location, weather, and temperature.

## Testing release 0.2.82-beta.216

Added 6 new built-in cinematic framing templates (`Intimate closeness`, `Low-angle power`, `High-angle vulnerability`, `Hands & gesture insert`, `Doorway / Window frame`, and `Mirror / Reflection beat`), migrated them automatically into existing saved configs via `upgradeImageTemplates`, and wired all 6 into the Framing Director, anti-`two-shot` shot-reverse-shot rotation, and Planner dynamic selection heuristics.

## Testing release 0.2.82-beta.215

Implemented **Audit Roadmap Release 3** experimental mechanics:
1. **Epistemic Leverage (`playerKnows`-Gated Dramatic Irony)**: `buildPlayerEpistemicLeverageOptions` surfaces optional `Reveal <topic> to <NPC>` / `Probe <NPC> on <topic>` chips directly in the stage reply bar—strictly gated on secrets the player/persona actually knows in-story or unlocked in a revealed `StoryDocument` (zero fourth-wall leaks, works 100% in pure text with media/RPG disabled).
2. **Tension-Synced Rim Lighting**: `computeRpgTensionLevel` feeds critical RPG urgency (`due_now`/`overdue` quest deadlines, `stress >= 80`, or `<= 25%` HP) into stage atmospheric rim lighting (`danger_crimson`) when no stronger explicit living-atmosphere or text-mood override is active.

## Testing release 0.2.82-beta.214

Implemented **Audit Roadmap Release 2** cross-feature upgrades:
1. **Clue-Chain Synthesis (Simplified)**: Revealed `StoryDocument` titles and `doc:<slug>` flags in `StoryDNASet` now project cleanly into `evaluateChoiceGate` without mutating canonical `RpgState` or resurrecting items removed by `rpgDeltas.itemsRemoved`.
2. **Cross-Turn `ResumeCard` on Opening Beat & Deduplicated Notice**: Returning to paragraph 1 (`index === 0`) after a >24-hour hiatus now shows a compact cross-turn `ResumeCard` recap, and `suppressResumeNotice` prevents the duplicate `"Resumed at paragraph X"` toast from stacking underneath `ResumeCard`.
3. **Forward-Seek SFX & Timeline Audio Markers**: Seeking forward to an already-revealed beat now triggers `onSeekForward` so its SFX cues play (while backward seeks stay quiet), and timeline scrub dots display spoiler-safe `BGM` / `SFX` cue markers for revealed beats.
4. **Read-Only `[Scene: ...]` Outfit Chip in Quick Director**: Quick Director now surfaces scene-inferred `wardrobeStates` deltas (`Scene: <Name>`) for the current picture without mutating Character Folio.

## Testing release 0.2.82-beta.213

Implemented **Audit Roadmap Release 1 (Quick Wins)** from the comprehensive playtest and engineering audit: eliminated the simultaneous dual reply composers by hiding the bottom `Message…` bar whenever `YOUR TURN` is active (keeping mid-turn drafting intact), gave `Send →` a full `44px` unclipped touch target and wrapped steering/context chips cleanly, fixed `320px` narrow-mobile nameplate truncation and dialogue height clamping so speaker names and `>= 2.5` lines stay readable without scrub-dot hit interception, added Clean-View (`h`) focus capture and restoration, expanded speaker avatar touch targets to `44×44px` and fixed `1 / 4` badge overflow, prioritized unfinished Artwork Studio retry queues around the reader's current paragraph, and repaired `scripts/character-dna-browser-fixture.ts`.

## Testing release 0.2.82-beta.212

Audited and upgraded the **Picture Direction / Framing Director** to eliminate repetitive `Two-shot dialogue` overuse and deliver genuine scene-aware shot variety: migrated the four newer built-in templates (`Over-the-shoulder dialogue`, `First-person POV`, `Back-view / Silhouette reveal`, and `Dutch-angle tension`) into existing saved configs, fed full whole-scene context (location, scene transitions, cast, staging postures, and attire state) plus multi-turn 4-shot history (with template ID + shot scale/angle) into the Framing Director, replaced `two-shot`-biased prompt instructions with shot-reverse-shot cinematic grammar, added an anti-loop guard against consecutive `two-shot` runs, and reordered the deterministic fallback so emotional close-ups, POV moments, tension, action, and departures are no longer hijacked by 2-character cast counts.

## Testing release 0.2.82-beta.211

Scoped the Artwork Studio cast selector (`[data-cast-chips]`, roster dropdown, and subject suggestions) strictly to active, non-deleted, active-branch **Character DNA** profiles so deleted characters, swiped-away NPCs, and stale chat-roster ghosts no longer appear when picking cast members for prompts. Deleting, merging, or adding a character in Character Folio now updates Artwork Studio immediately.

## Testing release 0.2.82-beta.210

Added stateful scene continuity (`attireStates` and `stagingState` persisted across turns, swipes, and rewinds), a 3-tier **Content & attire fidelity** setting (`Standard`, `Edge-Safe` cinematic editorial, and `Unfiltered` literal), reference outfit decoupling so `@Image1` face references stop overriding scene wardrobe changes, posture-locked dynamic cuts so seated characters stay seated on solo close-ups, and an on-demand **Soften wording & retry** button in Artwork Studio when a conservative provider refuses an image for safety/content filtering.

## Testing release 0.2.82-beta.209

Added first-class **Meta Muse Image 2** prompting support: a new **Muse Image 2 prompting style** setting (`Auto`, `Muse 2 Native Brief`, `Off`), published `meta/muse-image-2/...` catalogue sizes (including `auto`, `1:1`, `16:9`, `9:16`, `21:9`, etc.), and an upgraded 5-part connected-paragraph Muse prompt engine with `@Image1`–`@Image10` reference tags, positive-only framing, typography locks (`"..."` or `No lettering.`), diffusion buzzword stripping, and fashion false-positive sanitization (`nude` → `warm beige`, `sheer` → `translucent gauzy`).

## Testing release 0.2.82-beta.208

Unlocked **High (2K)** (`2048x2048`) and **Ultra (4K)** (`4096x4096`) resolution options for **FLUX.3 Image Klein** (`blackforestlabs/flux-3/klein/...`) in Settings and the output planner while keeping **Standard (1K)** (`1024x1024`) as the recommended default, preserving square-only enforcement, and keeping older FLUX.2 Klein models locked to Standard.

## Testing release 0.2.82-beta.207

Fixed the Character DNA appearance prompt compiler so rich multi-word hair, eye, and build descriptions anchor their noun first (for example, `deep espresso brown hair, long, falling past the shoulder blades...` instead of trailing behind `elegant oval face`), and added an optional **Polish with AI** + **Lock appearance prompt** workflow in Character Folio so users can synthesize a clean, locked base appearance prompt while keeping scene outfits dynamic.

## Testing release 0.2.82-beta.206

Hardened Library-to-Studio routing so missing or expired live jobs keep History open with an explicit status message instead of silently opening Studio on an unrelated picture, and added Phase 6 consolidation parity tests covering Quick Director draft preservation, non-local prompt fit cost disclosure, Quick Tuner preference normalization, and unified Director routing.

## Testing release 0.2.82-beta.205

Hidden the unimplemented Relationship & presence history toggle from the Reading settings page and search index while preserving its configuration key, saved preferences, and compatibility modules for future development. Also clarified documentation authority in `docs/README.md`, added historical banners to `STATUS.md` and `ARCHITECTURE.md`, and added an automated documentation-authority and version-sync test.

## Testing release 0.2.82-beta.204

Slimmed the visual novel dialogue reader chrome in Aperture by removing bulky capsule borders and dividers around the Play/Hide and Previous/Next controls, enlarging their optical glyphs to 18px while preserving 44×44px touch targets and visible keyboard focus rings, tightening header spacing to recover story space, and expanding the inline composer Send button hit box to 44×44px.

## Testing release 0.2.82-beta.203

Custom style prefixes are no longer duplicated as synthetic style mediums across Ideogram, NovelAI/Anima, Grok Imagine 2, and Qwen serializers, while independently configured mediums continue to emit normally. FLUX.3 Klein also now resolves depth of field once per shot so over-the-shoulder and explicit deep-focus prompts never emit conflicting focus clauses.

## Testing release 0.2.82-beta.202

Settings now features a unified Director destination separating Story Direction (pre-reply continuity and pacing) and Picture Direction (Off, Standard, or Enhanced AI framing), with dedicated Narrative and Framing prompt slots in Brain Profiles. Enhanced AI framing is now enabled by default for clean installs while preserving saved opt-outs and skipping automatically when image generation is off, Native-only, or Data Saver is active. Standard picture planning also now receives recent shot labels independent of RPG mode.

## Testing release 0.2.82-beta.201

Story ancestry checks now distinguish matching, changed, and unavailable history (such as conversations beyond 1,024 messages or 4M characters) without automatically spending on unverified history. When an earlier message is edited or deleted on a long branch, a durable branch-scoped invalidation marker ensures affected turns replan and hold replacement artwork for review while earlier unaffected turns and sibling branches stay intact.

## Testing release 0.2.82-beta.200

Settings export now defaults to a share-safe file that omits provider parameters, connection IDs, custom prompts, CSS, regex rules, and story-specific overrides, with a separate Private backup option for full local recovery. Imports merge partial shared settings without resetting unspecified preferences, and export, file picker, and parser now enforce the same 256 KiB UTF-8 byte limit. Also stabilized intermittent macro and scene-interaction test timing using observable readiness checks.

## Testing release 0.2.82-beta.199

Saved turns now detect earlier edits even when the story includes macro syntax. Older saves gain a baseline without replacing their artwork when no change can be verified.

## Testing release 0.2.82-beta.198

Earlier story edits now invalidate certified later picture plans. Replacement artwork waits for review.

## Testing release 0.2.82-beta.197

Ideogram keeps each configured style slot once and checks it during rewrites. Stories can carry several visible marks and remove them individually.

## Testing release 0.2.82-beta.196

FLUX.3 Klein over-the-shoulder pictures keep the facing character in focus and omit hidden facial details from the near silhouette. Changing the angle restores the full description. Cast edits also exclude removed people and conflicting saved outfits from automatic ensemble references.

## Testing release 0.2.82-beta.195

The director now tracks temporary hair changes, visible marks and held items separately from outfits. Clear time jumps release uncertain details. The standard planner can consider the four most recent shots without another call.

## Testing release 0.2.82-beta.194

After a cast change, open Compare cast changes to review the previous draft, the new wording and any earlier pins. You can restore your wording and undo the restore. Same-model numeric camera and sampling edits carry forward. The replacement uses fresh character tags and references.

## Testing release 0.2.82-beta.193

Artwork preserves literal style placements during rewriting, including intentionally identical openings and endings. When required wording exceeds the model limit, the complete draft stays available for review. A character library read error also requires review so you can check the portrait and outfit.

## Testing release 0.2.82-beta.192

In Artwork, Close-up and Wide now replace each other, as do Golden Hour and Noir. Reset to Director clears those quick choices and restores automatic framing for the current draft. The reader also stops scanning older World Lens entries once it confirms the 128-entry history is full. See the [implementation and test notes](docs/blueprint/README.md).

## Quick start

1. Use a Lumiverse build with Spindle extension support and Bun 1.4.0 or newer. [Install and enable the extension](#test-in-lumiverse).
2. In Lumiglyphics settings, select a story-reader connection. Configure an image connection only if you want generated artwork. Speech has its own settings and voice selection.
3. Open a chat with an assistant reply and choose **Visual novel** in the chat header, or **Composer Extras → Open visual novel**. Use Previous and Continue to read the reply, then write your next message in the usual reply area.
4. Start in Standard mode. Choose CYOA in settings if you want generated choices. Use **World Lens** for available story references and **History** for earlier replies.

| I want to… | Start here |
|---|---|
| Read a story without pictures | Leave generated pictures disabled and open **Visual novel** after the first assistant reply. |
| Review a new picture before generating it | Enable picture review and tap the reader’s **needs review** picture badge. [Image prompting guide](docs/image-prompting.md) |
| View artwork I already have | Choose **Browse saved artwork** in Artwork, or open **History** to browse by reply. |
| Listen to a passage | Configure a voice and enable speech. Gemini profiles can use optional scene-aware pauses and vocal cues. [Speech setup and troubleshooting](SPEECH.md) |
| Diagnose installation or build issues | [Local staging installation](#install-into-a-local-lumiverse-staging-checkout) · [Development checks](#development) |

### Reader controls and presentation

- **Read replies from HTML-heavy presets.** The reader keeps narrative and dialogue, pulls recognized date and time headers into the stage HUD, and puts supported inline HTML cards in **Panels**. Recognized preset deliberation blocks stay out of the reader and reference analysis. Supported Oracle path footers become authored choices when **CYOA** is enabled. Newly prepared replies get this treatment, and the original reply remains available in Lumiverse chat.

- **Revisit a passage.** Tap or drag the dots along the caption timeline, or select the passage counter to jump to any paragraph you’ve already revealed in that reply. With the timeline focused, Left and Right seek one passage at a time. Home and End go to the first and last revealed passages. Ready and generating markers describe artwork for that passage.
- **Adjust the stage.** In **Settings → Reading → Cinematic presentation**, choose Cinematic camera movement, Gentle drift, or turn off the virtual camera. Global effects and system reduced-motion settings can further limit motion.
- **Apply a presentation preset.** Open **Presentation presets** to see what Cinematic, Reading, and Quiet change. Choose **Apply preset** to save the listed camera, lighting, and bond-banner preferences. **Undo preset** is available in the same Settings session and preserves later edits to those controls. Changing the preset selection alone makes no save or generation request.
- **Rehearse the current scene.** Open **Quick Director → Scene rehearsal** to preview camera movement, atmospheric lighting, and caption opacity with the current prose and any displayed saved artwork or cast. **Save preset** records your named look. **Apply selected preset** is the separate action that applies it to the reader. Closing the preview discards unsaved changes. The preview follows reduced-motion and effects settings and leaves your current artwork, reply draft, and audio playback in place.
- **Find a Settings section.** When Settings is open inside the reader, use the category picker. Standalone Settings also shows a section rail on wide screens. **Escape** closes the category picker or artwork lightbox and returns focus to its opener when that control is still visible.

- **Inspect live scene preparation & mobile menu.** Tap the **Preparing the scene…** badge (with live elapsed timer) at any time during preparation to open **Under the hood · Progress & reasoning** and inspect live stage checklists and model reasoning when available. The APERTURE pyramid navigation menu and workspace headers keep their close/back buttons clear of mobile safe areas.
- **Fix one person in a group shot & speech tags.** When an ensemble/group picture is selected in Art Studio, **Fix one person in group shot** appears directly in the Picture tab to jump straight to per-slot ensemble repair. In **Voice**, enabling **Show speech tags** persists across reloads and displays Sidecar/pose delivery tags on the current passage for Gemini TTS and opt-in all-provider routes.
- **Upgraded image model prompt budgets & serializers.** Dedicated V2 dialects and verified character ceilings now cover **Recraft v4.1 Flash v2 / V4** (`10,000`), **FLUX.3 / FLUX.2 Klein** (`10,000` / `6,000`), **Ideogram v4** (`10,000`), **Grok Imagine** (`8,000`), **MiniMax-H3** (`6,000`), **Muse** (`10,000`), **Seedream v5 Flash / Pro** (`5,000`), **Krea 2 Turbo** (`5,000`), **Qwen Image 3** (`800`), and **Z-Image Turbo** (`1,200`, positive-only).

- **Planner reasoning & speech controls.** Choose **Planner reasoning** effort (`Off`, `Inherit`, `Auto`, `Low`, `Medium`, `High`) under **Settings → Connections → Story reader**, and choose **Delivery tag syntax** (`Auto`, `[brackets]`, `<angle>`) under **Voice → Delivery**. While the floating Voice dock is open, tapping behind it still advances or skips passages, turning on **Show speech tags** renders visible inline tag pills directly inside the dialogue box (including inside the stage Shadow DOM), and Gemini 3.x TTS automatically prepends a `<breath>` acoustic reset when speakers switch between passages in the same turn.
- **Guided Story-Steering Chips & Cinema Stage.** In the VN reply composer, 1-tap Director chips (**Slow down**, **Escalate**, **Sensory**, **Advance**) toggle visible `[Director note: ...]` cues inside your editable draft without auto-sending. **09 Scene & Look** adds a **Cinema letterbox (2.39:1 matte)** toggle, alternate swipes display a `Swipe N` indicator in the passage counter, adaptive chromatic rim tinting subtly harmonizes the dialogue box border, speaker avatar ring, and speaker nameplate with each crossfaded scene's palette, Shot Director applies Auto-Framing Rhythm across consecutive turns so portraits vary naturally, and the Style Library adds category filter tabs (`All`, `Anime & VN`, `Painterly & Print`, `Photo & Film`, `Cinema & Noir`) alongside deepened art-direction wording on built-in styles.
- **Themes, Live Font Previews & Built-in Procedural Audio.** Settings Home includes quick-jump shortcuts to **Styles**, **Templates**, **Voice & Speech**, **Themes & Fonts**, **Soundscapes**, and **Text Filtering** alongside **Rescan & clean up dangling lore**. **Appearance** now offers **14 reading typography presets** with a live typeface preview gallery (each card renders a story line in its actual font), all 10 themes carry signature micro-flourishes (respecting reduced motion), and **Sound** expands built-in offline Web Audio soundscapes (adding **Library**, **Night Train**, **Wind Chimes**, **Cathedral**, **Summer Night**, and **Starship**) and foley SFX (**Steel Draw**, **Door Creak**, **Heartbeat**, **Discovery**, **Glass Clink**, and **Footstep**) with 1-tap audition buttons.
- **Swipe-isolated lore & dangling-lore cleanup.** Character DNA, World Lens, and portrait references are never injected into Lumiverse's main roleplay prompt—they only guide Lumiglyphics' own planner, compiler, Character Folio, and World Lens, and are filtered to the active swipe branch so discarded swipes do not bleed into new ones. Use **Rescan & clean up dangling lore** in **Settings → Advanced → Reset and setup** to prune unreferenced auto-discovered lore after deleting or swiping messages while preserving manual or locked entries.
- **Durable World Lens & cleaner prompt compilation.** Occurrence-level reference corrections (`Hide this mention`, `Wrong entity`) and World Lens `Changes since last visit` checkpoints persist per chat across reloads, `Changes since last visit` includes relationship and thread updates, `Echoed here` links require stronger phrase/entity grounding, empty establishing shots strip skin/hair suffix clauses and negative-only phrasing, and `formatSceneProse` removes non-visual audio clauses. Art Studio shows per-model budget breakdowns and dialect hints, Quick Review adds a **Switch to Solo / Group shot** toggle, Image Library links to portrait maintenance, the Resume Card auto-expands **Earlier in this reply** after a 24h hiatus, APERTURE merges **Quick Look & Audio** and **Quick Director** into **09 Scene & Look**, and **Settings → Advanced → Text filtering** offers an opt-in **Suggest classification** button that drafts `ignoredTags` and `displayRegexRules` from the latest reply.

### Direct artwork and update your world

- **Direct a saved picture.** Open **Quick Director** from the Stage menu. When the current passage has one saved picture, the Director shows it and lets you choose framing, lighting, or an available outfit for that picture. **Prepare revised prompt** may use text tokens. Open the result in Artwork Studio and review it before choosing **Generate**. If multiple pictures or an existing draft are available, the Director routes you to Artwork Studio.
- **Compare prompt formats.** In Artwork Studio, open **Words → Prompt format preview**. The current draft preview shows the wording, parameter edits, and character count. Alternate formats are local examples based on saved scene metadata. Legacy pictures with no recorded scene metadata can still show their current draft.
- **Find a saved picture.** Use **Browse saved artwork** for an image-first view, or **History** for pictures grouped with their source replies. Use **Read so far** to limit browsing to your reading position. If full-size art can no longer load, saved prompts and excerpts remain readable.
- **Compare saved story passages.** While reading a passage, open **History → Branch Chronicle** and choose **Bookmark current passage**. Bookmark another passage or reply version, then pick two bookmarks to compare their prose, visible scene facts, and saved picture details. Choices appear at a bookmarked reply ending when CYOA is enabled. Bookmarks are private to your account and chat. Edited or deleted sources are marked unavailable, and comparison keeps your current reading position and draft.
- **Track a deadline, relationship, or faction objective.** Open **World Lens → Story Atlas & Threads → Living World clocks** and create a goal with 2–12 steps. Use **Record one step** and a short note to count a story beat once on the current reply version. Pause recording or use **Correct progress** to enter an exact value. The evidence trail follows the current version and the passages you've reached.
- **Review Location or Item suggestions.** Inspect an entry in World Lens, open its DNA Studio, then choose **Review autofill suggestions**. The review shows current and suggested values with excerpts from up to 33 reached passages in the active reply. Choose **Apply selected fields** to save them. If the source changes or someone edits a selected field first, reopen the entry and review the latest values before applying.
- **Navigate Atlas and Perspectives.** Atlas uses a list on narrow screens and when several places are shown. Open **Perspectives** to see revealed knowledge states. Questions, sharing, and travel add text to your editable reply draft for you to send.

### Optional choices and background collection

- **Use CYOA when you want choices.** Open **Settings → Reading → How you reply** and choose **Choose from suggestions**. Turn off **Suggest choices** to keep authored choices while skipping generated ones. If no selectable choice is available, the reply composer remains available. Locked options explain the unmet requirement when the reply has already shown it. Optional RPG checks show estimated odds.
- **Choose what the Sidecar collects.** Under **Settings → Connections → Sidecar curator → Background collection profile**, **Essentials** collects references and documents. **Worldbuilding** also collects perspectives, threads, and wardrobe changes. **Custom** lets you select individual outputs. Background collection runs when story reference collection or tooltips are enabled. Clear every Custom output to skip the background model call and retain recognized document quotations. Manual autofill keeps its own connection setting. If the latest background response was unavailable or incomplete, the profile panel shows a status.

### How the reader keeps story context

- **Sidecar Curator** collects optional story details after the reply is readable. If the provider is unavailable or returns partial data, you can keep reading and verified document quotes remain available. Reopening a newly prepared reply resumes a scan interrupted by leaving it. Completed scans stay attached to their original reply version.
- **World Lens** follows the current swipe and reading position. Document excerpts appear when you reach their source paragraph. Turn-level discoveries, such as inferred beliefs, thread changes, and outfits, appear at the last paragraph of their source reply.
- **Character Folio** keeps your saved outfit selections and locks. An inferred scene outfit can inform the reader and future scene planning without changing what you saved in the Folio.
- Old inferred transcripts without a reliable source may be hidden from the reader. The saved data and any authored notes remain available for recovery.

**Downgrading to Phase 1:** Stop the extension before restoring Story DNA. Preserve the current `story-dna.json` with its scoped lore. The companion `story-dna.phase1-backup.json` contains a compatible copy without the new inferred lore. Confirm that its revision matches the primary file before using it in place of the primary. If the revisions differ, preserve both files and resolve the interrupted save first.

### If something is missing

- **The reader has nothing to show.** Open a chat with an assistant reply and verify that the story-reader connection is available. A new chat needs its first assistant reply before the reader can open a passage.
- **A picture is waiting.** Open **Image prompts** and check whether the draft is waiting for approval. Browse Saved Artwork and History only show pictures that already have saved records.
- **Narration stays silent.** Check that speech is enabled, a voice is selected, and the selected voice connection is available. Reader Auto may advance silently. Use the speech controls for manual playback.
- **A Story DNA save reports a conflict.** Refresh the current data before retrying autofill. If the saved library cannot be read, preserve the file for recovery before attempting any repair.

Lumiglyphics extends [Cue — Living Novel by japolino](https://github.com/japolino/cue-living-novel) with image prompt inspection and optional approval before generation. The current release version is tracked in [spindle.json](spindle.json); upstream base commit `842d397d34bbb2952153f33739c8b13e70d5177b`. See [UPSTREAM.md](UPSTREAM.md) for provenance and [STATUS.md](STATUS.md) for the current delivered/pending matrix.

**Reader and image review:** When supported by the current view session, parsed reply prose is readable while the story reader prepares pictures and references. The temporary preview keeps its position when the exact final reply arrives; it does not save read progress, submit replies, or start extra generation. Image prompts separates planning, review, generation, failure, reuse and older-picture states, with one main action and advanced controls in disclosures. **Rewrite prompt** uses text tokens; **Generate picture** starts the image request. Editing keeps the combined 3,000-character guard and offers previous wording after a rewrite.

**Reference cards:** Reading → References keeps NPC/location/item toggles and detail levels, with optional information groups. Populated cards group established roles, connections, appearance, behavior, places, item use and revealed contents. Sources and current state stay distinct; conflicting tracked state and observed text are both shown with labels. Richer observations are collected during normal new-reply planning, without another model call. Existing replies retain their saved information. Facts must be supported by visible source text; secrets and unread contents are excluded.

**Earlier references:** Optional **Remember earlier references** adds verified descriptions from eligible earlier replies to cards under **Earlier in this story**, with source reply/paragraph labels and exact quotes. The reference menu can include previously observed subjects or show only this reply. Earlier-only subjects have no scene-action or document-reading controls, and descriptions are not injected into image prompts or current state. New plans capture ancestry; older saved replies are not silently backfilled. Edits, swipes, branch/parent changes and intervening user-message changes invalidate captured history. Dynamic/conditional macro histories and very long histories are conservatively omitted. This first increment checks up to 16 prior saved replies and returns up to 128 descriptive observations. Opening/filtering cards is local; enabling retention refreshes state without generation.

In Images → Scene templates, **Full scene / ensemble** depicts the physically present cast, including the persona when present. It starts unchecked for dynamic mode. Choose it as your default or enable it in the dynamic list.

For ensembles and two-shots, Lumiglyphics checks the planned cast against explicit staging in the shot. A known character can be recovered by their name or saved alias when the shot places them on screen. A mention alone does not add them to the cast. Each person gets their own appearance from Character Folio, saved appearance guidance, or established scene evidence. The prompt budget reserves room for distinguishing features before trimming wardrobe detail. NovelAI's positioned character captions use the same resolved appearances.

If a cast member is missing usable appearance details, open **Character Folio**, add concrete details such as hair, eyes, species, or facial features, and prepare that picture again. If the details are in the Folio but missing from an edited prompt, restore them under the correct character in the picture's preview. Lumiglyphics holds the preview for review before sending an incomplete cast to the image provider. Scenes with over 16 named subjects need a smaller group or a different template.

Settings open on a compact category index. **Images** contains generation, templates, shared style, rules, and reuse. **Character Folio** is the main place for character DNA and wardrobe. **World Lens** covers locations, items, and documents. For saved portrait assignments, preferred variants, and location artwork records, open **Settings → Advanced → Saved cast & location artwork**. **Audio** contains Speech and Music. Search opens focused pages, and technical editors save only their own changes. Saved cast subpages share one draft, with explicit Save, Discard, and Stay and story-scoped draft recovery.

Warp illustrations now respect **Review before generating**, including with the reader closed. Their separate approval dialog supports prompt/parameter edits and cancellation; zero removes the image limit consistently. Native card artwork uses existing pictures without a new image request.

**Qwen Turbo compatibility and recovery:** NanoGPT's Qwen Image 2.1 Turbo now prepares supported 1K/2K resolution with separate framing, including 9:16. Existing custom raw overrides remain authoritative. Image errors offer **Review picture** to reach the current picture's prompt and individual retry controls without starting generation. Image review holds Auto advancement and stops Skip while open. Update, open Review picture, then use Retry this picture to prepare a fresh approval preview for an old failed request.

**Presentation preferences:** In **Pictures → Presentation rules**, preview and save rules such as Environment on a confirmed location change or Character portrait during attributed dialogue. Choose This chat or All my chats; each scope supports 12 preferences with edit, on/off and removal controls. Chat preferences win, then priority and save order within a scope. Only enabled templates are eligible, and character templates need usable appearance guidance. Empty collections are off. **Remember a template preference** in Image prompts turns your selected template into an editable draft without generating anything. New reply preparations record applied/skipped reasons in Prompt sources. Existing pictures, held prompts, appearance facts, review settings and image budgets stay intact. Named-subject conditions also support the selected picture subject, current location, or a verified item description in the picture paragraph. Enter the full story name; matching ignores case but does not infer aliases or partial names. NPC rules match the assigned picture subject, not physical presence or every cast member. Item conditions need a literal verified story reference in that paragraph; a past mention or inventory entry alone does not qualify. The preview explains the condition, and Prompt sources names the winning preference. Choose **Limit stage effects** to save Gentle or No one-shot effects for matching paragraphs. Template and effect rules resolve separately; chat scope, priority and saved order still apply. Dialogue, current-location and verified item conditions can limit effects without image slots. NPC and template conditions require an assigned picture cue. Global effects and OS reduced-motion settings can only reduce the result further. The rule covers planned and automatic one-shot effects; text animation, weather overlays and audio retain their own controls. Flashing danger pulses become static vignettes. Applies to future preparations; old replies are unchanged. Choose **Quiet background music** for Quiet (35% of saved music volume) or Mute during matching paragraphs. Volume changes preserve the playing track and stay within the global music volume; speech and sound effects are unchanged. Leaving a matching paragraph restores the normal music level. Normal backward navigation retains its existing prior-track reconstruction behavior. Background hold remains pending. See the [remaining roadmap](docs/ROADMAP.md).

**Image library:** Open the picture icon below Image prompts to browse saved pictures from earlier replies in this chat. The default shows active story versions through your reading position. Choose All story images, alternate versions or replaced pictures explicitly; optional filters select picture type or template name. Pages contain up to 24 lazy thumbnails grouped by reply. Open a picture for whole-image fit, zoom/scroll, a source excerpt and available read-only prompt/model details. Browsing makes no generation calls and pauses auto/skip. Missing images and legacy metadata are labelled. Future replacement/replan references are retained in bounded per-turn history; overwritten legacy references cannot always be recovered. Reused images can appear under each source reply. Native/card pictures and supplied portrait display overrides without saved jobs are not indexed in this first release.

With **Review before generating** enabled (the default), tap the reader’s **needs review** picture badge. The review sheet starts with the held picture for your passage when available. Inspect or edit the prepared prompt, then choose **Preview edits** to validate any changes and **Approve & generate** (or **Approve & show next** when multiple pictures are waiting) to request the picture. **Skip picture** only skips the selected picture. **Close** leaves it waiting and keeps your draft for the current reply. Choose **Open in Art Studio** to continue with the same draft and inspect the model, reference summary, or advanced JSON parameters. In Art Studio, use **Needs attention** to filter held or failed pictures, select unedited held pictures, and open **Approve selected** to review each prompt and the upper bound on new image calls before confirming. Both **Approve selected** and Art Studio’s bulk approval leave edited drafts waiting for individual review.

Contextual setup links in **Voice Reader**, **Art Studio**, and **Character Folio** jump straight to the relevant Settings control while preserving unsaved Advanced drafts and returning focus when you go back.

The review toggle is also in the existing Pictures settings. It applies to the next image batch; changing it does not release waiting drafts. Automatic mode keeps recording newly generated requests. Reused pictures and older turns may have no original request available. Preparation follows the existing concurrency and portrait dependencies, so later pictures can appear after earlier ones finish.

**Regenerate prompt** asks your story-reader text connection for fresh wording for one picture, then opens a new approval preview. It uses text tokens; it does not generate an image. Failed rerolls and template changes retain the held preview; completed pictures keep their art while preparing a replacement. Automatic planning targets useful detail up to the established 2,750–2,900 range, lower for small endpoints, rather than filling a huge provider context. Large identity blocks can raise the rewrite target; manual budgets remain available. Final positive plus negative text must fit the **frozen model-specific combined ceiling**. See [image prompting](docs/image-prompting.md), the [pipeline audit](docs/image-pipeline-audit.md) and the [potential feature catalog](docs/2026-10-13-feature-catalog.md).

Automatic NanoGPT Z-Image Turbo preparation uses its published 1,200-character ceiling, focused natural-language direction and positive-only guidance. Essential exclusions are rewritten as visual intent, and supported output dimensions are selected before review. Single-character fitting can reorder appearance facts and remove repeated outfit wording while retaining every protected fact. If adaptation cannot finish, review retains the complete draft and explains why; **Fit to budget** retries using the story-reader connection. Existing held requests retain their prepared model/settings. Hosted sampler controls remain connection-managed unless a verified provider contract supports them.

Fitting and rewriting now preserve protected character descriptions through local identity anchors, so the writer can refine scene/style wording without copying every appearance clause. Expanded text is measured before generation; markers never replace the real character descriptions in the image request. For a blocked draft, **Fit to budget** is visible in the footer. If locked appearances alone leave too little room, it explains the counts and the available corrections before spending writer tokens.

After waiting pictures finish or are skipped, **Prepare editable preview** creates a new draft when the original request is unavailable for the selected picture, including pictures reused within the generation budget. It always asks for review. If the replacement fails, the previous usable picture remains displayed. Generated pictures must be enabled in settings.

**Correct this picture’s subject** is available for completed, failed or cancelled generated pictures in Image prompts after the batch settles. Enter a character name and concrete appearance details, or choose Environment / no people. It prepares a new held preview even when normal review is off; generation starts only after **Generate this**. Old subject-specific directions are cleared, so add any desired action in the preview. Appearance is picture-only unless **Save appearance for this character in this chat** is checked. Explicit saves update this chat’s baseline, not other chats or global memory. Extra reuse-only pictures beyond the budget cannot be regenerated here.

**Card role for this chat** offers Auto, Character, and Scenario / world / narrator. Use Scenario for a narrator/world card whose title is being mistaken for a person. The setting belongs to this chat and attached card and affects future planning; existing artwork and held prompts are unchanged. Actual named cast members remain eligible. Auto preserves the current evidence-based behavior, without guessing from title words.

In **Pictures**, expand **Templates** to edit Character portrait, Environment, Story action, Detail / object, or Custom. Enable **Choose templates from story context** to let the existing story reader choose from enabled templates using your “When to use” guidance. Turn it off to start from your selected default; explicitly saved template preferences may override that choice. This does not add another planning call or change the built-in budget: default **4**, range **0–12**, with **0 unlimited**. Prompt review is a separate toggle.

You can edit each template's wording, negative prompt, framing, visible subject mode and reference policy, duplicate templates, and disable categories you do not want. The catalog supports 32 templates. **Save templates** and **Discard template changes** affect the catalog only. Shared prefix, suffix, negative, appearance/series controls and legacy presets remain in **Shared style and consistency**; fields marked Apply use the existing Apply bar. Clear the inherited anime prefix there if you want photographs or another style. Choose natural-language descriptions or comma-separated tags to suit your image model. This version supports one character or no people; multi-character composition is deferred.

The local expanded preview is labeled as sample or latest-scene context and never generates an image. **Image prompts** shows the actual prepared extension request, with its selected template, reason, safe source information and SimTracker detection status. Changing a held picture's template rebuilds a new review draft; **Keep edits** retains your text, while **Replace with template** replaces prompt/parameter edits. Held pictures retain their prepared settings when you save the catalog. No-people templates omit character references and first-portrait capture. Portrait/action templates can retain character continuity.

Outgoing positive and negative prompts share a **3,000-character combined limit**. Over-budget preparation removes exact duplicate negative exclusions first. The Manga default uses shorter instructions and exclusions; unchanged older defaults migrate, while custom templates and already-held requests stay intact. Overlong automatic prompts pause for editing rather than losing unique details or reaching the provider. Failed/completed request fields support a local replacement draft: edit directly, choose **Prepare edited preview**, then approve the new prompt. Counters show the limit; saved request history stays unchanged.

**Reply recovery** inside Image prompts offers **Replan this reply**. It calls the story reader again (which may use tokens), reuses exact verified cached pictures and holds every new image prompt for approval even when normal review is off. Existing art for the same paragraph and person remains a previous-picture fallback while a replacement waits or fails. **Picture diagnostics** distinguishes missing subjects, missing appearance, no-people templates and other failures; its copy button excludes chat text, appearance bodies, prompts and raw provider errors.

**Context sources** now also offers optional LumiBooks reference-status reads and an explicitly selected LumiScript context endpoint. Both start disabled. After saving, **Refresh source status** reads the current chat's published data once, reports available/disabled/unavailable/cleared/invalid/timed-out status and labels snapshot age. Reads wait for source settings to finish saving and have a 1.5-second provider deadline. No added generation, companion writes, or imported facts in image prompts or historical paragraphs. LumiBooks disabled/frozen files and disabled records are excluded; codex facts remain unclassified reference evidence. LumiScript requires the [versioned context contract](integrations/context-sources.md); ordinary scripts work without it. Sources stay optional, and an older host without the shared RPC pool reports unavailable. This is the next context foundation increment; importing revealed facts into dossiers and planner context remains pending.

**Context sources** includes a SimTracker toggle. Supported tracker JSON in this chat can supply appearance, attire and environment evidence through the current reply; later snapshots cannot change an older picture's frozen context. This is not a direct SimTracker integration and unrecognized payloads are reported. Saved appearance overrides take priority over tracker/planner identity. The story reader still makes the visual choice; inspect it when accuracy matters.

For NanoGPT Anima text-to-image, new preparations use supported `1k` resolution instead of pixel dimensions such as `864x1536`. To request the higher tier, set `"size": "1.5k"` in Parameters (JSON). Anima's generated `aspectRatio` is editable independently (for example `"9:16"` for a portrait page). Custom raw overrides in your image connection stay authoritative and must be corrected in that connection. Invalid resolution edits are caught locally; there is no automatic paid retry. See [NanoGPT's Anima model documentation](https://nano-gpt.com/models/image/wavespeed-ai/anima/text-to-image). Anima image-to-image keeps the reference image's aspect ratio; choose text-to-image for independent 9:16 framing. Current short and full Anima model IDs are recognized.

**Generated image shape is a preference within a known model's limits.** NanoGPT FLUX.3 Klein Base accepts only square outputs, so 9:16 uses a supported saved square size, or 1024×1024 when none is valid. Its preview explains the limit before generation; this does not crop or stretch the saved image. See [NanoGPT's Klein Base sizes](https://cake.nano-gpt.com/models/image/blackforestlabs/flux-3/klein/base/text-to-image). Other Flux models and other providers retain their own behavior. Unknown models still depend on their provider's requirements; Lumiverse's current model list exposes IDs and labels rather than per-model dimension schemas. Custom raw overrides remain authoritative, and unsupported edits fail locally for these known models.

After updating, prepare a new preview (or use **Retry this picture**) to apply these rules to a failed older request; held previews retain their recorded settings.

The Image prompts header shows the loaded build version. After updating from Testing, reload Lumiverse and check for **0.2.0-beta.46**. Tapping an editable textarea explicitly focuses native text input; records that cannot be edited explain which preparation action is needed. The mobile close icon sits below Back to chat.

On mobile, choose a settings section from the selector. Pictures uses expandable groups. The reviewer has an opaque background, scrollable fields and fixed Close/generation controls.

Existing model connections, image settings, prompt presets, style and reference controls remain available. Provider requests go through Lumiverse's image API, including NanoGPT or OpenRouter profiles when your host exposes them. The panel shows the extension request prepared for Lumiverse; the host may translate it into another provider payload. This build has not yet been tested inside a live Lumiverse installation or against either provider.

For a first comparison, use one picture per reply, concurrency one, and review on. Check the inherited anime style/prefix and frozen character appearance against your chosen model. Change those existing settings if they conflict with the intended style. Prompt edits affect one picture; they do not rewrite the character's saved identity.

Build with Bun 1.4.0 or newer:

```sh
bun install --frozen-lockfile --ignore-scripts
bun run verify
bun run test:image-review
bun run test:image-templates
```

After changing source, tests, or the version, run `bun run status:generate` and commit the generated table with your changes. Both `bun run verify` and GitHub Actions check that the table is current.

In `0.2.22-beta.185`, character summaries offer **View reference details** for story evidence and a separate link to Character Folio. Art Studio keeps correction guidance visible when it opens another tab and takes you to the relevant controls when a picture is missing usable character appearance.

In `0.2.23-beta.185`, search Settings for **Delivery style** or **Scene-aware delivery** to jump to that Voice control. The reader's resume card shows the location of the passage it quotes. In Art Studio, **Output settings** opens the JSON editor if the current parameters contain invalid JSON.

In `0.2.24-beta.185`, Voice settings identify the next step for Sidecar-directed speech, including when a manual tag takes priority. The Settings save bar shows when staged changes will take effect. **Earlier passages** on the resume card expands up to two additional excerpts from the reply you were reading.

In `0.2.26-beta.185`, open **Settings → Images → Pictures per reply** and turn on **Aim for this picture count** with **Every visual beat** selected. Lumiglyphics uses additional distinct passages when the image planner returns fewer cues than your target. Short replies can offer fewer eligible passages. **Scene change only** still favors location changes. Reuse, approval, and Data Saver can reduce or delay new provider requests.

In the TTS menu, turn on **Show speech tags** and play a passage. The reader shows the exact tag used for the current request or cached take. The Sidecar can choose a cue after the reply appears. Voice Reader uses plain speech if you press Play before the cue is available and can use the cue when you play again. The displayed word highlight estimates position from media time.

In `0.2.29-beta.185`, Art Studio adds per-person ensemble slot repair (preserving other slots and drafts, with roster disambiguation and in-place held-gate repair), structured image-version differences (`Model`, `Route`, `Output`, `References`, `Camera`, `Cast`, `Wardrobe`), and **Open in Studio** from History without triggering generation or restore calls.

In `0.2.30-beta.185`, Smart Framing (`Settings → Images → Generated image shape`) selects scene-aware output ratios while honoring explicit overrides and model capabilities, Scene Rehearsal adds Phone (`9:16`) / Wide (`16:9`) caption previews and per-image display crop focal points (`stageCrops`) with zero image calls, Image Library adds **Use as the look for this place** (**Reuse this image** / **Reference for a new shot**), the **Auto-read & TTS** stage button now triggers speech playback directly when speech is enabled, and scene preparation displays a live elapsed timer with an expandable **Under the hood · Progress & reasoning** panel.

In `0.2.31-beta.185`, the Sidecar prompt builder eliminates the references-only `storyDocuments` contract conflict and scopes reference overrides strictly to `storyReferences`, **Connections → Sidecar** displays per-reply channel receipts (`Applied`, `Checked (no findings)`, `Partially accepted`, `Invalid`, `Unavailable`) with a targeted **Retry speech directions** action that preserves other channels, and **Advanced → Text filtering** adds **Try on this reply** to dry-run `ignoredTags` and `displayRegexRules` against the latest reply without mutating chat history or calling any model.

In `0.2.32-beta.185`, the Voice player adds **Play plain** and **Play directed** audition buttons with distinct cache keys and an outgoing script readout, inline reference popovers add **Show source**, **Hide this mention**, and **Wrong entity** occurrence-anchored actions, and **World Lens** adds a branch-scoped **Changes since last visit** list that jumps directly to supporting passages.

In `0.2.33-beta.185`, opt-in CYOA mode records confirmed choice selections and displays deterministic **Echoed here · Choice: …** badges when a later reached passage echoes an earlier choice (abstaining when uncertain, and hidden when CYOA is off).

The build writes `dist/backend.js` and `dist/frontend.js`, referenced by `spindle.json`. Lumiglyphics has a separate installation identifier and storage from Cue. Run one visual novel extension at a time during host testing.

## Test in Lumiverse

Install from `https://github.com/drinkwaterdrink/Lumiglyphics` in Lumiverse's extension installer. Use `Testing-(Codex)` to test this phase roadmap. Grant the requested permissions, enable Lumiglyphics, and disable Cue if you are testing Lumiglyphics as its replacement. For a first artwork test, select an image connection, enable generated pictures, and start with one picture per reply and review enabled.

The host builds the repository's TypeScript source during installation; Bun 1.4.0 or newer is required by the pinned dependencies. If installation fails, keep the build/error log so the failing host step can be diagnosed. The local build checks do not replace testing inside your Lumiverse installation.

## Upstream functionality

Cue is a Lumiverse extension that turns a chat into a living visual novel. It replaces the native message and input surfaces only while VN mode is active. Canonical chat messages remain the source of truth.

> The sections below describe inherited Cue functionality. Lumiglyphics uses its own `lumiglyphics` identifier.

The preview includes:

NovelAI profiles automatically use model-aware prompt formatting. V4+ receives separate scene and character captions and numerical emphasis; V3 keeps a combined prompt with bracket emphasis. The saved profile model is used unless Cue overrides it. Negative numerical emphasis requires V4.5 or newer.

Under Advanced, NovelAI has toggles for model-specific quality tags and default negative tags. Custom positive prefixes and edited or empty negatives are preserved. Automatic quality tags are written into the request so they can be inspected; V4.5 Curated includes `rating:general` and reduced feet emphasis. These options do not affect other providers. The Lumiverse NovelAI adapter must also include the accompanying change that honors `qualityToggle: false` and empty negatives.

- paragraph-by-paragraph reveal with a final acknowledgement gate
- Previous button and Left Arrow to reread earlier paragraphs in the current reply. Going back pauses Auto and Skip, keeps your response draft, and does not rewind the chat. Skip still uses your selected mode.
- Standard typed-response and CYOA choice modes
- a single native image pipeline — planner → asset scheduler — with per-provider bounded concurrency and progressive delivery
- previous-image retention and decode-before-swap so a late image never blanks the stage
- exactly one centered protagonist per frame: no second character, crowd, or bystander
- a frozen per-chat character-identity/tag block, migrated automatically from the legacy visual-profile record
- a closed pose/expression catalogue, with deterministic selection by default
- editable one-character and no-people framing, with explicit scene-boundary checks
- swipe, edit, delete, duplicate-submit, and stale-image reconciliation
- view-gated generation: Cue only plans turns and generates images for chats whose Cue view is open; closing the view (or leaving the chat) aborts the in-flight image batch and marks it cancelled, opening the view plans the latest reply only when nothing current is stored, and cancelled images wait for a manual Retry instead of resuming on their own
- per-user and per-chat persisted continuity
- a settings tab, a user-selectable scene-image fit (Cover / Contain / Stretch / Original size / Scale down), ten built-in theme presets (Lumiverse, Golden hour, Boxed console, Paper novel, Midnight noir, Yamaku classic, Literature club, Astral glass, Neon rain, Obsidian reliquary), and a shadow-DOM custom CSS contract that is always the final styling layer
- an always-accessible **Back to chat** control that restores native Lumiverse

It targets Lumiverse staging `1.1.6`, audited at commit `33dfa9ee62999fa3e2567066ed5cdadf61635323`, and `lumiverse-spindle-types` `0.6.23`.

## Optional System One decisions

The **Connections** settings section configures Cue's own System One URL and model (applied with **Apply**). Save the API key there; Lumiverse encrypts it in Cue's private enclave. Cue sends Jev's typed `state` and `questions` request through the Spindle HTTP proxy. This requires the `cors_proxy` permission. If no key is saved or the request fails, Cue uses its existing story reader.

**Compare** logs decision latency, input tokens, and speaker/expression agreement without changing the turn. **Use for presentation and familiar scenes** applies confident speaker, expression, and audio decisions. For replies of up to seven short paragraphs, Cue can reuse a known scene without calling the prose planner when Jev finds no scene or visual change. Longer replies use the story reader and split Jev's presentation questions into requests that fit the API limits. This setting is off by default.

## Image pipeline and identity

When System One is On and returns confident expression decisions, the picture limit applies to new renders after cache lookup. Cue checks expressions across the classified paragraphs, reuses compatible images without spending generation slots, and generates distinct missing images in paragraph order up to the limit. Repeated requests for the same missing image share its render. Other misses keep the current image; uncertain continuation paragraphs and repeated expressions do not force a swap. Jev currently classifies the first 24 paragraphs. Off, Compare, unavailable classifiers, and native card art retain their existing image-budget behavior.

Generated scene images come from the one built-in path: `src/backend/runtime/planner.ts`, then `src/backend/runtime/images.ts`, then the per-provider `AssetScheduler`. The sidecar planner proposes scene boundaries, environments, paragraph cues and bounded visual focus. When dynamic selection is enabled it chooses an enabled template and explains the choice. The template compiler assembles the visual brief with saved appearance, current attire/action, scene facts and your shared style. Pose/expression selection still uses the finite catalogue.

Templates choose one visible character or no people and portrait, upper-body, full-body, wide or close-up framing. Durable character identity is preserved separately from current attire and action. By default, pose is selected deterministically; optional System One decisions can choose another pose from the same catalogue. System One continuation shortcuts are used only with the fixed portrait default; dynamic or non-portrait selections go through the story reader. Existing provider dimensions remain controlled by image settings, independently of composition wording. Old cues without template metadata retain the legacy compiler.

The pipeline never mutates canonical chat messages. It writes only extension-owned projections: per-turn records, per-chat state, and the single-character visual-state identity record.

As with any generative system, image-provider speed and visual identity quality depend on the selected model, provider, and prompt settings. Cue does not promise a specific provider result.

RisuAI card greetings that pack several alternative scenes into one message are macro-resolved before planning, so only the selected scene is shown. Limitation: no host event fires when a scene picker in the chat is clicked, so a changed selection is picked up only when Cue is reopened, when state is requested again, through the Try again control on the waiting card (`vn_refresh`), or through Try again on a visible turn (`vn_retry_turn` re-resolves first and replans when the selection changed). Volatile macros such as `{{random}}`, `{{roll}}` or `{{time}}` in a message re-resolve on every check without counting as a new scene; a message whose host resolution fails keeps its stored turn.

## Scene image reuse (temporary cache)

Cue keeps a small, in-memory cache of the scene images it generated so an
exact-compatible cue can reuse an image instead of sending a new provider
request. The cache is reuse-first and generate-on-miss; it never generates
ahead of time and never relaxes a match.

**What "exact compatible" means.** A cached image is reused only when all of
these are identical: the durable character id and subject class (never just
the display name), the resolved appearance tags and wardrobe, the effective
environment (location, time and weather, lighting, description, persistent
elements), the closed-catalogue pose/expression, the bounded action/prop, the
camera framing, and the exact provider request (positive and negative prompt,
connection and workflow, provider, model, your image parameters, prompt
syntax, and the reference-anchoring toggle). Scene ids, cue ids, paragraph
numbers, the turn key and free-form
`promptDelta` are not part of the match, so alternating speakers (Mira, Alex,
Mira) in the same room still reuse. Composition and camera locks are not
rendered into prompts and are ignored. Character cues whose planner run did not persist
a character id, resolved appearance and subject class never use the cache. No-people cues use scene and template identity instead. Template content, prompt format and structured visual focus also participate in matching.

**Lifetime.**

- Memory only, per backend worker. A Lumiverse restart starts empty. Nothing
  is written to storage and no image bytes are held: entries are pointers
  (image id, URL, provenance). Bounded to 256 entries / 1 MiB of metadata,
  least-recently-used first.
- Scoped to one user and one chat. Switching chats releases the previous
  chat's entries. The backend learns the active chat from the host
  `CHAT_SWITCHED` event and from the frontend's `vn_get_state` request (sent
  on every chat switch); a chat that only ever produced generation events
  without either signal is released when its message is deleted or the
  worker restarts.
- Scoped to one physical scene episode. The planner keeps `priorSceneId`
  across speaker switches and changes it only on a real boundary (location
  change, major time jump, environment replacement, forced). Entries from an
  earlier episode are retired, so leaving a room and returning to an identical
  room does not reuse the earlier visit. Deleting the active message (chat
  scene lineage restarts) releases the whole chat scope.
- Late results are never admitted. Every new generation, swipe, edit,
  regeneration, cancel and asset batch start advances the chat's admission
  epoch; a provider result that arrives afterwards is kept for its own turn
  record but not cached.
- Forced regeneration ("Regenerate reply" / "Try again"): unfinished jobs are
  re-made without a lookup and any image they showed is dropped from the
  cache. Finished images are kept, as before.
- Missing assets: before a reuse the extension checks `images.get`; a deleted
  or unverifiable image is dropped and normal generation runs. `IMAGE_DELETED`
  host events drop entries too.
- Eviction or invalidation never deletes an image and never rewrites a stored
  turn; historical turns keep their image ids.

**Extra swaps beyond the image cap.** The planner still generates at most
`maxImagesPerTurn` images. Cues beyond the cap are kept as reuse-only
candidates (`cacheCues`, up to 16). A candidate becomes an extra image only
when an exact-compatible image is already cached: at planning time (it then
appears in the first turn view) or later in the same turn when a budgeted image
lands (it then arrives as a normal asset update). A candidate with no cached
match produces nothing: no job, no request, no error, no retry. Such assets
are marked `source: "cache"` and are excluded from generation progress and
from the "Try again" wording.

**Concurrent requests.** If two compatible cues are in flight at once (for
example a superseded batch still running), only one owns the provider
request; the other waits and shares the result. An aborted owner releases the
waiter immediately; a failed owner fails the waiter once (no retry cascade).

**Reference anchoring first.** The portrait decision runs before any reuse.
A render that must capture a character's portrait (anchoring on, no
compatible portrait yet) is always generated, never served from the cache; it
is still stored for later cues. Toggling reference anchoring on or off changes
compatibility, so images made under the other setting are not reused.

**Limitations.** Exact match only. The captured portrait itself is not part
of the match (only the toggle is), so once a portrait exists, renders anchored
to it and the capture render of the same appearance count as compatible; your
own reference or source settings in image parameters do count. A swipe that re-enters a room
starts a new episode. The cache does not survive a restart. Reuse means the
same Lumiverse image id is shown in several turns; deleting it from the
gallery affects all of them, exactly as today.

**Debugging.** With **Debug logging** on, `[VN] scene-cache ...` lines report
each hit (with the source message and an estimate of the generation time
avoided), each miss with its reason (`absent`, `evicted`, `invalidated`,
`episode_retired`, `bypass`, `portrait_capture`, `asset_missing`,
`asset_unverifiable`, `identity_unresolved`), each store and rejection (`stale_admission`,
`aborted`, `no_image_id`), waits for in-flight owners, candidate resolutions,
scope releases, and a per-batch summary (hits, shared, avoided, stores,
misses, rejects, waits, evictions, entries, bytes).

## Text effects

Dialogue can style a few words with an inline tag. Wrap the words and close the tag:

| Markup | Effect | Looks like / use for | Moves |
| --- | --- | --- | --- |
| `<shake>Get down!</shake>` | Shake | Letters jolt hard and fast. Shouts, impacts, fear. | letters |
| `<tremble>I-I'm fine.</tremble>` | Tremble | A small nervous quiver. Cold, nerves, holding back tears. | letters |
| `<wave>La la la~</wave>` | Wave | Letters ripple up and down in turn. Sing-song, teasing, dreamy. | letters |
| `<bounce>We won!</bounce>` | Bounce | Letters hop one after another. Excited, cheerful. | letters |
| `<rainbow>Magic!</rainbow>` | Rainbow | Colours flow through the letters. Magic, wonder, silliness. | letters |
| `<glow>The seal breaks.</glow>` | Glow | A soft, breathing light around the words. Spells, revelations. | whole words |
| `<pulse>Ba-dump.</pulse>` | Pulse | Words swell like a heartbeat. Emphasis, longing. | whole words |
| `<glitch>SYSTEM ERROR</glitch>` | Glitch | Colour split with sudden digital tearing. Machines, corruption. | letters |
| `<whisper>don't tell anyone</whisper>` | Whisper | Small, faint, slightly italic. Secrets, asides. | none |
| `<shout>STOP!</shout>` | Shout | Large and bold; each letter punches in. Yelling. | letters |
| `<fade>Remember me...</fade>` | Fade | Letters drift in slowly, then flicker like a ghost. Memories, the uncanny. | letters |
| `<float>Drifting away...</float>` | Float | Letters drift weightlessly up and down. Zero-gravity, spirits, serenity. | letters |
| `<burn>Burn it all.</burn>` | Burn | Smoldering ember glow with heat-shimmer flicker. Fire, fury, curses. | letters |
| `<frost>Frozen solid.</frost>` | Frost | Crystalline icy tint with a brittle shimmer. Winter, cold resolve. | letters |
| `<sway>Sleep now...</sway>` | Sway | Letters tilt gently side to side like a pendulum. Hypnosis, lullabies. | letters |
| `<slam>GUILTY.</slam>` | Slam | Heavy letters drop in with forceful weight. Impacts, revelations. | letters |
| `<dread>Don't look behind you.</dread>` | Dread | Slow ominous breathing shadow and unsettling tension. Horror, foreboding. | whole words |

- Tags are case-insensitive and nest: `<rainbow><wave>la la</wave></rainbow>` gives rainbow letters that also ripple. Markdown works inside (`<shout>**NO**</shout>`).
- A tag that is never closed, or a stray closing tag, is dropped; it never swallows the rest of the paragraph. Unknown tags (`<sparkle>`) and tags with attributes stay visible as plain text, like other unsupported HTML. Tags inside backticks stay literal.
- The output form `<span data-vn-text-fx="wave">…</span>` is also accepted. Only catalogue ids pass the sanitizer; any other value is removed.
- The tags are display markup only. Cue removes them from planner and image prompts and from text sent to speech (TTS), so they are never read aloud.
- The **Text effects** setting (config `textEffects`) has three modes: **Animated** (default), **Still** (config value `static`: colours, glow, and sizes stay; nothing moves), and **Off** (plain text). The OS "reduce motion" setting always behaves as Still. Effect intensity **Gentle** makes text motion smaller and slower. History always shows effects Still.
- **Display regex rules** run before the tags are read, so a rule can add effects. For example, to make every "magic" shimmer: `/\b(magic)\b/gi => <rainbow>$1</rainbow>`.
- **Teaching the model.** Paste this into a character card, lorebook entry, or preset (Settings also shows it with a Copy button):

  ```text
  Text effects: in dialogue you may wrap a few words in one of these tags to style them in the visual novel:
  <shake> <tremble> <wave> <bounce> <rainbow> <glow> <pulse> <glitch> <whisper> <shout> <fade> <float> <burn> <frost> <sway> <slam> <dread>
  Examples: "<shake>Get down!</shake>", "<whisper>don't tell anyone</whisper>", "<rainbow><wave>la la la</wave></rainbow>".
  Use them rarely (at most one or two per reply), only for strong moments, wrap only the words that need it, and always close every tag.
  ```

Custom CSS can restyle effects through `[data-vn-text-fx="<id>"]`, the per-letter `[data-vn-text-fx-ch]` spans (index in `--vn-ch`), and the tuning properties `--vn-text-fx-amp`, `--vn-text-fx-speed`, `--vn-text-fx-glow`, `--vn-text-fx-rainbow-mix`, `--vn-text-fx-rainbow-1` … `-7`, and `--vn-text-fx-split-a` / `-b`.

## Run the standalone preview

```powershell
bun install --frozen-lockfile
bun run serve:demo
```

Open `http://localhost:4173` for CYOA mode or `http://localhost:4173/?mode=standard` for typed input.

## Install into a local Lumiverse staging checkout

Build the bundles:

```powershell
bun run verify
```

Copy this directory, including `dist`, into:

```text
data\extensions\visual_novel_preview\repo
```

Enable the extension and grant its requested permissions in Lumiverse. Enter from **Visual novel** in the chat header, or **Composer Extras → Open visual novel**. The settings tab controls connections, generation limits, planning context, prompts, scene-image fit, the visual-novel theme preset, and the custom CSS layer.

Opening an existing chat bootstraps its latest assistant reply automatically. A new empty chat needs its first normal assistant reply before there is anything to present.

The overlay feature-detects the staging component override API. If that API is absent, it leaves native chat intact and reports that the build is unsupported.

## Development

### Pinned status cards and inline HTML

Open **Panels** at the top left of VN. Newly planned replies expose complete HTML/SVG blocks when their paragraph is reached. Choose **Pin this card** for a saved snapshot, or **Keep it updated** for a uniquely identified status source. Drag the title, drag the lower-right resize handle, or use arrow keys on the title; Shift + arrows resizes. Positions and pins are stored per chat in this browser. **Reset positions** recovers misplaced cards; **Unpin all** removes saved cards.

SimTracker is optional. Panels shows available cards from the current reply first; **Advanced tools** holds SimTracker capture, pasted HTML, and status template rules. Opening or closing advanced tools does not disable saved rules or pinned updates.

Settings are split into sections — **Reading**, **Look**, **Pictures**, **Sound**, **Voice**, **Connections** and **Advanced** — shown as a side rail on wide screens and a tab strip on narrow ones; the search box at the top jumps to any setting, and the last open section is remembered. Everyday settings save as you change them. **Advanced** (prompts, story-reader context, model overrides, JSON parameters, text filtering, custom CSS) and the System One fields wait for **Apply**: a bar shows how many changes are not applied yet, with **Apply** and **Discard**, and drafts survive switching sections.

For a regex status template, expand **Add status template rule**, enter the pattern without slash delimiters, flags, and the multiline HTML replacement. Captures through `$36` and named captures are supported and escaped. Host macros in replacements are resolved through Lumiverse without committing variable changes. Use **Refresh live sources** after changing language variables. Rules operate on the first 200,000 source characters and reveal at the end of the turn. Multiple matches offer snapshots only, to avoid following the wrong character.

Rules do not change filtering. **Ignored tags** hides whole blocks from dialogue and image planning; **Display regex rules** affects dialogue only. Recognized ignored status tags remain available as plain-text cards. Complete HTML blocks are extracted separately before narrative planning. Previously cached plans may not contain panel sources.

Frames allow CSS layouts, SVG drawings, and CSS-only checkbox/radio interactions, but no scripts or navigation. Remote images/fonts are blocked unless explicitly enabled for that frame. A content update rebuilds that card's frame; other cards retain their state. Followed values from previous turns are hidden until the source appears in the current turn. Snapshot pins deliberately remain visible.

For stock SimTracker, let its card render in normal chat, open VN, then choose **Capture SimTracker snapshot**. This captures markup and checkbox state, not JavaScript behavior. Live updates require the companion adapter in [integrations/simtracker-vn-bridge.ts](./integrations/simtracker-vn-bridge.ts), wired to SimTracker's own template output. It is not installed into SimTracker automatically. The adapter must return only the requested chat/message/swipe's cards, call `refresh()` after updates, and `destroy()` on teardown. No DOM nodes are moved between extensions.

### Game engine extensions

A rules engine such as Warp can play alongside VN mode:

- **Moves on the stage.** Its choices (with success odds) appear as chips at **Your turn**, above your own reply options, in both standard and CYOA mode. Picking one shows it as your line and hands it back to the engine, which rolls and sends the message. The contract lives in [src/frontend/host/game-bridge.ts](./src/frontend/host/game-bridge.ts): the engine sends `vn-game-state-v1` (`{ version: 1, provider, chatId, choices: [{ id, label, group?, detail?, odds? }], busy? }`), VN answers picks with `vn-game-pick-v1` and asks for a fresh state with `vn-game-request-v1`. Up to 12 moves are shown.
- **Live status cards.** Providers named `warp` (as well as `simtracker`) may publish **Keep it updated** cards over the panel bridge above.
- **Moods for expressions.** An engine may leave `metadata.vn_hints = { moods: { Name: "flustered" }, notes: [...] }` on a reply or on the player message it answers. The planner reads it as data and prefers expressions that match.

Browser regression checks:

```powershell
bunx playwright install chromium
bun run test:panels
```

```powershell
bun run test
bun run typecheck
bun run build
bun run build:demo
```

See [SPEECH.md](./SPEECH.md) for the default-off paragraph speech (TTS) feature, its contracts, and its truthful limitations.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the viability decision, staging host contract, image pipeline, deterministic single-character identity, data ownership, state machines, and remaining preview limits.

Shared image styles and suffix behavior are documented in [Image prompting](docs/image-prompting.md). Built-in looks are in Pictures → Image prompts → Shared style and exclusions; all wording remains editable.

The first paragraph-timed presentation foundation derives sourced location, cast, drawable subject and speaker snapshots from the existing validated reader plan. Snapshots restore earlier outfit and presence state on backward reading, omit private/unclassified facts, and remain scoped to one turn. This is the foundation for upcoming context-source adapters and configurable tooltips; those controls are not yet shipped. No extra model call or image generation is added. Unsupported or oversized optional metadata leaves ordinary reading available.

Cast management (beta.39): open **Pictures > Cast setup and portraits**. Refresh the cast, select a character, and inspect **Saved appearance** to see the baseline used when that character is pictured. **Scan this character** checks recognized story, tooltip and enabled tracker evidence for that name/aliases; **Scan all characters** discovers others. Results are grouped by character and description source. **Open this character** starts a draft for a new discovery; fill or replace appearance, review, then **Save cast setup**. Unsaved changes never become active until saved. Scene clothing and explicit picture corrections can override guidance; Image prompts shows the final prepared wording.

History now combines saved reply text and images. Story shows expandable reply previews with matching thumbnails; Images is the gallery-only view. Filters include read-so-far/all, active/alternate versions and replaced images. Old images without the exact text snapshot appear separately with their original excerpts. Full-size viewing, zoom and saved prompts share the same window; Back to reader remains visible. History browses saved extension plans; unplanned replies and missing image references are not reconstructed. Very long reply previews are labelled when shortened.

Outfits, aliases, display artwork/voice and historical generated portraits have separate areas. Artwork is display-only and is not an image-model reference. Character removal and advanced cleanup explain their scope before confirmation: they remove saved cast guidance or portrait links, not chat/tracker facts or gallery images. Context can rediscover a removed character. Unsaved edits are protected when switching, refreshing, or changing artwork. Cast management does not generate images or require another extension.

Quiet references: enable Tooltips under Reading and choose Reference display → Menu only to keep story text plain. The book icon opens a searchable NPC/location/item sheet. Names and aliases are searchable; pins and current-scene entries sort first. Known references remain gated by category, suppression and reveal timing. Back to references preserves search/category; browsing does not call a model or generate images.

Cast scanning includes NPCs from recognized tracker snapshots within the last30 chat messages, with support for JSON/YAML, scalar appearance and character-name-keyed records. Newest usable tracker descriptions win per exact name. The active reader's revealed tooltip NPCs are also offered; name-only entries are marked appearance needed and cannot replace a populated appearance with blank text. Older tracked outfits may need updating. Live scene presence still uses the latest tracker snapshot.


In-world documents: with **Reading → Tooltips → Items** enabled, known letters, notes, journals, notices, phones and terminals can offer **Read revealed text** in their item card. Open the card from a highlighted name or the reference menu. The viewer shows exact story passages revealed through your reading position, with selection, Copy text, Back to item and Close. It never invents missing contents or unlocks an item. Newly prepared replies can identify documents in the existing reader-model call; older replies without that metadata are not retroactively reconstructed. Model omissions leave ordinary story text available. No model/image call is made when browsing.


Picture recovery: in **Image prompts**, select the picture and choose **Retry this picture** (or **Regenerate this picture** for completed art). This rebuilds that slot from the saved scene/current settings and holds a new preview for approval; it does not apply unsaved prompt edits. Use **Prepare edited preview** for edits. If other pictures are waiting/running, finish them or use **Stop pending pictures** first. **Reply recovery → Retry unfinished pictures** prepares all unfinished slots again while keeping completed images. It always requires fresh approval, even with automatic review off. Stopping cannot retract a request already sent to the provider, but late results cannot replace the new attempt. Replan this reply remains the separate story-reader operation.


Runtime notices: general reader errors now have a dismiss button as well as image errors. Dismissal hides the notice without retrying or clearing the underlying failure. Technical details include the operation name for general backend errors. Unreadable optional scene/continuity caches no longer block loading a valid saved reply or preparing a new one; cache reads preserve the saved data. Runtime validation is pinned to the version checked by the release suite.


**Cast view portraits:** Appearance → Cast view arranges existing compatible environment and character-portrait artwork separately. Up to two portrait cards can appear, with a name and speaker highlight. They appear only when the current scene has suitable artwork; action/Manga scenes keep their normal view. The portrait is displayed as supplied, not automatically cut out from its own background. Showing it makes no extra image request. Use **×** in the portrait caption to hide the overlays; a small **Cast** button above the dialogue restores them. Dismissal stays local across reply refreshes until restored or Cast view is toggled off/on. It does not advance reading, discard a draft or delete artwork. Turn off **Appearance → Cast view** to disable the feature persistently.


### Automatic image prompting

In **Images → Image prompting**, Automatic model settings uses the selected image connection
and model override to resolve a prompt profile. Family guidance covers FLUX, Qwen, Anima,
Z Image, Grok Imagine, GPT Image, Nano Banana, Seedream, MiniMax and Muse; an unknown endpoint
limit remains explicitly unknown. NanoGPT public discovery is cached, bounded by a two-second
wait and backed by a bundled catalogue snapshot. No story text or credentials are sent to discovery.

Enable **Set a manual prompt budget** for a combined positive/negative character ceiling from
256 to 50,000. Verified provider ceilings still apply. Unknown limits default to 3,000;
a larger manual value is not proof that the provider accepts it. Counts conservatively use
UTF-16 characters, not model tokens. Native token limits may impose additional constraints.

The prepared profile is shown in Image prompts and stays frozen while reviewing. Settings
changes apply to new preparations. Oversized drafts are visibly blocked; Regenerate prompt
uses the story-reader connection to repair wording without automatically buying an image.
For identified positive-only endpoints, essential exclusions are rewritten as positive visual
intent or the draft remains blocked. Templates, shared style and image-size controls remain editable.


### Model-compatible image sizes

With Automatic model settings enabled, NanoGPT public resolution metadata also guides output
sizes. The extension selects a published size closest to your requested shape before review,
keeps a valid existing resolution tier where possible, and explains when the endpoint offers
only a different shape or controls the shape itself. A dated bundled catalogue is available
when discovery is unavailable. Unknown formats remain unchanged rather than guessed.

In the reader's Image prompts panel, open **Image size & framing** to choose a published
size or ratio for that picture without editing JSON. The advanced JSON editor remains available.
These controls never generate an image by themselves. Raw connection overrides are preserved,
but known incompatible outgoing values block locally before generation. Supported sizes vary
by exact route: some FLUX 3 Klein routes are square-only, while other Flux routes offer portrait.


### Repairing oversized image drafts

An oversized prepared draft is blocked, not sent to the image provider. In Prompt actions,
**Fit to budget** compresses the current edited wording using the story-reader text model.
Ensemble repair protects each named subject and appearance clause while allowing the block
layout to change. A valid result anywhere within the actual ceiling can be reviewed; the
shorter target remains guidance rather than a second hard limit.

Repairs keep image approval separate, preserve the selected picture's parameters/references,
and leave other pictures alone. If two writer attempts fail, the notice explains the latest
reason and retains your draft. You can edit it and retry, including on a cancelled picture.
Automatic preparation now reserves more space for the ensemble roster before requesting
scene detail. Saved templates and shared styles are not modified by a repair.

### Stable style selection and backgrounds

In Shared style, choose a style and press **Apply**. The selected style and all three editable wording fields survive settings reopen and extension updates. Older saved settings with no selected ID recover an exact matching library style; unmatched custom wording stays custom. Saving a preset adds it to your library; Apply still controls which wording is used.

In Images → Presentation rules, create a preference, choose **Keep the current background**, then preview and save. When its condition matches, compatible background artwork stays for the rest of that scene within the prepared reply. A scene/revision change, manual replacement, full-scene illustration or manga page takes priority. This does not reduce or increase image requests; prompt review and failed-picture recovery remain available. The rule is off until you save an enabled preference, and affects future preparations.

### Queue image retries

In the reader's Image prompts panel, select a failed or cancelled picture and use **Retry picture**, or use **Regenerate picture** on a completed image. You can queue several pictures while another is running. **Retry unfinished** selects the unfinished generated-image slots together; completed pictures are kept.

Quick retries use the saved scene and current image settings and start without prompt review, even when normal image review is on. Local prompt edits are not applied by quick retry. To edit first, open Prompt actions and prepare a replacement preview; that flow still requires approval. An existing held request selected by Retry unfinished is approved as prepared, subject to the same prompt length and model checks.

Each queued picture gets one attempt, in order, after existing image work finishes. A failed attempt does not stop the remaining queue. **Clear queued retries** removes waiting retries; an already running provider request can finish. Closing the reader, changing chats or starting a new reply clears the queue and cancels active reader work under the existing cancellation rules. Requests already sent may still be billed by the provider. Queues are session-only and never resume paid work after an extension restart.

### Cast view shares the picture budget

Enable **Appearance → Cast view** before preparing a new reply. For eligible portrait scenes, the reader reserves a compatible Environment background, then portraits for up to two characters already selected in the picture plan and established as present at those paragraphs. It does not generate a portrait for every cast entry or turn an off-screen speaker into a visible character.

All new artwork shares Maximum pictures per reply. A limit of one allows one new picture, so a fresh background may consume that slot; with two, an eligible scene can receive a background and one portrait. Compatible saved place/cast art and exact verified temporary-cache hits use no new slot. Persistent reuse still follows its own settings and compatibility checks. The existing value of 0 continues to mean no limit; the per-scene cast selection remains bounded.

Manga, ensemble, action and manually selected compositions keep their existing flow, as do uncertain subjects or unavailable background templates. Existing saved replies are not automatically regenerated. Backgrounds and portraits have separate prompt-review entries, even on the same paragraph; their labels and failures identify the separate artwork. User-supplied display overrides retain their existing display-only behavior. Expression variants and richer placement remain on the roadmap.
