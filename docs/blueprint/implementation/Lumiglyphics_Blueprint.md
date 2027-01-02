# Lumiglyphics • Product and engineering blueprint

**Decision record 1.0 · January 1, 2027 · Planning only**

[Testing-(Antigravity) at 8a89a01](https://github.com/drinkwaterdrink/Lumiglyphics/tree/8a89a01191d5b5bc48132276dff251192e7e49bf) · 0.2.82-beta.248

## 01 · The experience to build

A reader can change presets halfway through a conversation and still see the right faces, clothes, location, props and camera. The story remains readable when a provider goes offline. One tap explains an incorrect picture. One more opens the relevant correction. Rich presentation can run unattended inside limits the reader approved. No one has to maintain custom prompt blocks.

Start with one acceptance story. Aleister enters a rainy library in his uniform, removes his blazer, and gives Mira a sealed letter. A guard speaks through the door. Mira opens a market app. The story cuts to a courtyard. Later the reader returns to the library in a different preset. Preserve the damp shirt, the transferred letter, the broken window and the right actor identities. Keep the guard out of the picture. Never show the letter's contents before discovery. A swipe where no transfer happened must produce a different, internally consistent state. Build this fixture first and keep it through release.

### Product decisions

- Universal plain prose, optional adaptive help, native hints where available. Zero preset edits required. No ThreadBear fork needed.
- Cinematic-first hybrid. Full illustrations by default when art is enabled. Expression tracking independent of optional sprites. No automatic sprite generation on upgrade.
- Set-and-forget presentation with granular overrides and independent budgets. Preserve existing review and provider choices. New paid actions require opt-in.
- Persistent functional objects with high-detail custom HTML available. Support local exploration and confirmed story actions.
- Ship an offline starter soundtrack and sound effects, plus import and optional generation. Design for headphones, phone speakers and muted use.
- Strict established continuity, free composition in unspecified areas. Keep uncertain information reversible.
- Configurable knowledge tracking with a genuine master Off. Optional grounding for the story model. A separate future Game Master replaces legacy gameplay only after migration and acceptance.
- Keep current Scene rehearsal reachable during navigation migration. No new rehearsal timeline, editor or dependency in this project.
- All proposed routes, interfaces, thresholds and budgets below are design targets. Verify them against the checkout. No runtime or performance claims are implied.

## 02 · Start from the existing software

Read the current source before editing. Record branch SHA, dirty tree, package versions, manifest permissions, actual store paths, build outputs and passing/failing baseline suites. If the branch moved, diff the seams below and revise the plan before touching them. Keep work on a derived branch. Avoid merging other testing branches incidentally.

| Existing source under src/ | Keep and extend | First regression to write |
|---|---|---|
| config.ts, protocol.ts, shared/contracts.ts, shared/turn-key.ts | Typed normalization, transport, continuity deltas, scene and cue schemas, turn identity | Old configuration and messages still parse and round-trip |
| frontend/settings/panel.ts, frontend/host/controller.ts | Replace navigation and section rendering in slices. Retain existing save handlers at first | Search jumps to the exact control and Back restores scroll and input |
| frontend/stage/quick-director.ts, frontend/image-review/inspector-model.ts | Shared inspection model and actions in both entry points | A picture correction changes exactly the intended scope |
| backend/runtime/controller.ts, storage.ts | Existing intake epochs, stored turn, ancestry invalidation, read position and active branch | Late response after swipe cannot update active evidence, sound or art |
| backend/core/preset-telemetry.ts, continuity.ts | Map recognized formats to shared evidence, keep prose fallback | Same clothes with plain prose, scene card and internal states |
| backend/runtime/preset-macros.ts, shared/preset-synergy-guide.ts | Existing macro lifecycle and author instructions | Switching chats clears prior values before asynchronous refresh |
| backend/runtime/planner.ts, narrative-director.ts, framing-director.ts, presentation-rules.ts | Separate eligibility, creative ranking, template choice and final authorization | A cue cannot enable an unavailable template or authorize a purchase |
| backend/runtime/images.ts, shared/image-shot-spec.ts | Reuse image compilation, subject checks, review and dispatch | Persona survives prompt trimming when visibly staged |
| backend/runtime/story-dna-harvester.ts, shared/story-dna.ts | Extend existing branch-aware harvest, references and Chapter Codex | Re-reading a turn cannot duplicate facts |
| shared/scene-atmosphere.ts, frontend/stage/ambient-synth.ts, frontend/stage/audio-engine.ts | Extend existing audio playback, synthesis and scene effects | Rewind, resume and rapid skip do not stack audio |
| shared/rpg-state.ts, frontend/host/game-bridge.ts | Isolate behind legacy adapter. Keep choices independent | Existing lite/full saves remain readable with GM disabled |

Observed risks to verify first

1. Macro formatting currently samples the first 12 library entries. Resolve participants before applying size limits. A character library is not a cast list.
2. Some scene macro updates reference plan.scenes[0]. Test a two-location reply, a reread and a partial reveal. The reader needs the scene at the revealed beat. The story model needs the latest confirmed story state on the selected branch. Do not replace every index with the last scene.
3. Multiple paths call harvestTurnStoryDNA. Make projection idempotent across initial rendering, refresh, recovery and regeneration. Check which paths already deduplicate.
4. Existing planner, settings panel and host controller are large. Add a thin call at each seam and put new rules in testable modules. Avoid another global controller.
5. Spindle runs an isolated worker behind permission-gated RPC with storage quotas. Prove support for any new hook, permission, media path or per-chat scope in the installed SDK before depending on it. The existence of a cached macro alone does not prove automatic prompt insertion.

## 03 · Mobile UX and settings migration

### Primary navigation

On phones use four persistent destinations in the reader's visible controls. **Read** returns to the current beat. **Direct** opens scene controls. **World** opens cast, places, objects and discoveries. **Settings** opens searchable configuration. During immersive reading one tap reveals chrome. A visible handle provides the same access. Never require long-press, hover or an unlabelled swipe. On wide screens use the same routes through a side rail and optional inspector column.

| Destination | First screen | Next action |
|---|---|---|
| Read | Story, speaker, previous/next, play, chapter progress, reply, current picture status | Tap image for Inspect, Focus, Reframe, versions and retry. Tap speaker for profile or focus |
| Direct | Current shot, visible cast chips, focus, mood, next illustration reason and cost | Inspect continuity, adjust staging, change shot, pause automation or open budget |
| World | Search, recent discoveries, Cast, Places, Objects, Journal, Map, Connections | Open exact entity, inspect evidence, pin or correct. Keep hidden entries out of results and counts |
| Settings | Current profile, scope, search, Favorites, Recently changed, all categories | Open a control directly. Show inherited value, source and reset |

Use Direct for changes to the current experience. Use Settings for defaults. World and Direct link to the same records. A top-level Cast shortcut opens World → Cast. Every current toolbar action must have a labelled menu equivalent.

### Settings home and route ownership

Six workspaces plus Reader for basic reading preferences. The companion CSV maps **143 top-level VisualNovelConfig fields** from the pinned revision to proposed canonical routes. It is an engineering inventory. Nested controls, independent stores and commands need their own walk-through in PR 01.

| Workspace | Primary pages | Advanced pages |
|---|---|---|
| Reader | Reading, appearance, accessibility, choices | Text effects links, CSS, legacy games |
| Director | Presentation mode, illustrations, camera, style, reuse | Templates, prompt formatting, composition rules, image versions |
| Cast | Appearance, wardrobe, presence, expressions | Reference policies, sprite sets, alias resolution |
| Scene | Continuity, staging, objects | Change history, persistence rules, interaction policies |
| Atmosphere | Music, ambience, effects, narration | Mix buses, cue rules, packs, intensity curves |
| World | Tracking, privacy, discoveries, Atlas | Evidence classes, retention, branch history |
| Intelligence | Preset compatibility, providers, profile, limits | Sidecar, integrations, filters, prompt editors, diagnostics, data management |

**One canonical control per setting.** A shortcut deep-links to it. Do not reimplement the same toggle in three panels. Replace the current hidden paths incrementally. Saved cast artwork belongs in Cast → Gallery with a link from World → Cast. Location artwork belongs in World → Places. Tag filtering and integration guidance move to Intelligence → Preset compatibility. Image prompts, presentation rules and templates sit together under Director. Sound and speech links land directly on the appropriate mixer or voice page.

### Interaction contract

- Implement a typed route registry with stable ID, old IDs, heading, field key, aliases, help, dependencies, supported scopes, renderer, data owner and optional permission. Populate search from this registry. Index legacy terms such as Folio, World Lens, Advanced, picture, parser, tracker, DNA, BGM and Adventure Time. Show a breadcrumb in every result.
- Search reveals collapsed sections, scrolls, highlights and focuses the exact input. Include unavailable settings with an explanation and a link to the prerequisite. Preserve search query on Back. Support Android Back through the host-supported navigation path, Escape, keyboard tab order and screen-reader labels.
- Show Basic controls first and an explicit Advanced section with count. Indicate custom values inside collapsed groups. Keep a visible search field, label and units, short consequence, reset and current scope. Provide tap-open explanations and example previews. Changes with costs show expected usage before enabling.
- Use 48 CSS-pixel touch targets, safe-area padding and no horizontal page overflow at 320, 360, 412 and 768 px. Convert dense tables to expandable rows. A single bottom sheet becomes full-screen for complex edits. Avoid stacked drawers. Restore the invoking beat, scroll, focus and unsaved draft after close. Test 200% text scaling, keyboard open, rotation, reduced motion and dark/light themes.
- Settings inheritance for new fields is global → chat → temporary session. Restrict each field to supported scopes. Never silently persist temporary focus globally. For existing settings preserve legacy semantics until a tested migration exists. Show chips for Inherited, This chat, Temporary and Changed.
- Save lightweight controls immediately with undo. Use Apply/Discard for forms, multi-field budgets, prompt edits and destructive operations. Keep failed saves visibly dirty, prevent stale writes via expected revision and offer retry. Preview a profile diff before changing pinned values.
- First run offers Read only, Guided setup or Restore existing. Guided setup selects presentation, connections, automation permissions, spending limits and accessibility. Provide a local example and skip all steps. Existing users see their current configuration with optional guided migration.
- Ship aliases and a temporary old-navigation fallback for one stable release. Instrument anonymous local navigation counts only with permission. Success means all routes reachable, critical tasks within two taps from visible reader chrome, and no control accessible only by search.

### Proposed UI modules

Under frontend/settings/ add routes.ts, search-index.ts, scope-model.ts and workspace renderers. Under frontend/host/ add navigation-stack.ts and focus-return.ts. Route descriptors call existing normalization and update paths. Add a test that compares registry coverage to config keys and enumerates persistent controls outside config. Hide implementation-only fields from reader search explicitly with a reason. Stable data attributes support browser tests without binding them to English copy. Keep functional tests for visible names too.

## 04 · Shared scene intelligence

### Processing contract

One turn enters through the existing controller. Branch identity and intake epoch travel with every asynchronous job. Introduce a versioned internal result alongside the existing plan. Existing consumers continue reading legacy projections while the new path is tested.

1. Capture the host-resolved selected message once. Respect existing fingerprinting of volatile macros. Never reroll a random macro to rediscover the same beat. Separate preset metadata, story paragraphs, props, dialogue, OOC and private material before evidence extraction.
2. Assign stable paragraph and beat spans before removing markup. Store source offsets and cleaned-to-raw mapping for edits and citations. Buffer streaming chunks. Commit facts once a complete event can be validated. Do not dispatch paid jobs on partial tags.
3. Collect evidence from previous confirmed state, Folio, visible prose and detected metadata. Parse reliable fields locally first. Reuse the current planner/sidecar response where possible. Ask for missing fields in one bounded structured pass only when useful.
4. Validate claims against allowed IDs, source spans, time frame, visibility, confidence and current branch. Reject invalid fields individually. Mark ambiguity instead of replacing a known value. Resolve into an ordered list of per-beat changes.
5. Derive separate story, reader, media and diagnostic views. Feed the appropriate filtered view into the director, compiler, codex and optional prompt context. Never serialize the entire scene record into an image request.
6. Commit a versioned turn manifest referencing staged data only after checking the epoch and active ancestry again. Publish minimal changes through existing protocol patterns. Art and audio completion cannot rewrite story facts.
7. On reader advancement reveal only eligible media and discoveries. Preloading must not reveal future thumbnails, titles, identity labels or audio. Suppress obsolete jobs and dispose stale assets safely.

### Typed interfaces for the first implementation

Proposed under src/shared/scene-intelligence/. Use strict Zod schemas with bounded arrays, numbers, string lengths, enums and discriminated field/value combinations. Derive TS types. Reuse TurnKey exactly. Example types illustrate boundaries and do not assert existing exports beyond TurnKey.

```ts
type BeatRef = {
  turn: TurnKey
  ancestryId: string
  sceneId: string
  beatId: string
  paragraphIndex: number
}
type Evidence = {
  id: string
  at: BeatRef
  source: "manual" | "folio" | "prose" | "preset" | "sidecar" | "inherited"
  span?: [number, number]
  certainty: "confirmed" | "likely" | "uncertain"
  time: "present" | "flashback" | "hypothetical" | "reported"
  audience: ("reader" | "story" | "visual" | "audio" | "codex")[]
  revealAt?: BeatRef
}
type Change =
  | { op: "wear" | "remove"; actor: string; garment: string; layer: string }
  | { op: "transfer"; item: string; from: string; to: string }
  | { op: "presence"; actor: string; status: "visible" | "nearby" | "absent" | "unknown" }
  | { op: "place"; entity: string; relation: string; anchor: string }
  | { op: "condition"; entity: string; key: string; value: string | null }
type SceneEvent = { id: string; evidence: Evidence; change: Change }
type Decision = {
  id: string
  at: BeatRef
  action: "generate" | "reuse" | "reframe" | "portrait" | "prop" | "hold"
  reasons: string[]
  evidenceIds: string[]
  visibleIds: string[]
  focusId?: string
  templateId?: string
  needsApproval: boolean
}
```

Extend the union for orientation, expression, relationship, identity reveal, prop revisions and location transitions. Keep numeric scoring local. Model outputs cannot set authorization, costs, branch keys, trust levels or permanent locks. The host supplies those. Cap a first pass at 32 changes per reply and move excess to a reviewable overflow list. Make caps adjustable after testing ensemble scenes.

### Merge and persistence rules

- Match stable IDs first, then exact unique aliases within the active cast. Ambiguous names remain unresolved. Treat the persona as a first-class participant, including aliases and existing __user__ telemetry. Narration mentioning someone does not place them on stage.
- Permanent locks govern identity. A locked manual correction wins within its scope. Explicit newer actions update temporary state. Current-beat observable prose wins over stale summaries. Use matching structured metadata to fill gaps. For equal conflicts keep the last confirmed value and expose the dispute. Model inference cannot overwrite a lock.
- Distinguish a user action, an attempted action and an observed outcome. A character saying “I left the key” is a claim. A hypothetical, dream, quotation or flashback cannot update current inventory. A final Scene Card is an end-of-turn snapshot unless beat-specific timing is supported. Never apply the final outfit to earlier images in the same reply.
- Assign an idempotence key from turn identity, branch lineage, beat, source span, operation and normalized entity IDs. Re-extraction replaces the same evidence set. Do not append duplicate effects, transactions or codex discoveries.
- Use existing turn storage with additive versioned extensions. For stores without transactions, write immutable versioned records first and a validated manifest pointer last, serialized per chat. Retain prior pointer on interruption. Start with a checkpoint every 20 turns plus location changes and manual corrections. Replay from the nearest valid ancestor. Keep reader position separate.
- A swipe forks at the shared parent. Editing an ancestor invalidates affected descendants, derivative embeddings, cached summaries, media associations and future callbacks. Preserve the sibling branch. On chat switch cancel jobs, clear scoped caches and ignore stale completions. On quota errors keep manual locks and saves, expire rebuildable caches first and offer export. Never silently delete user assets.

### Scene, cast and environment

**Wardrobe.** Store torso layers, legs, feet, accessories, held objects, removed item location and temporary conditions. Distinguish carried, worn, open, damaged, wet and obscured. Resolve “puts it back on” only with an unambiguous recent garment. Keep damage until repaired or replaced. Allow uncertain wetness to decay only with evidence of time and conditions. Record before/after, cause, source, confidence and effective duration. Folio → History supports compare, undo and editing a single event.

**Spatial graph.** Nodes are actors, locations, rooms, furniture, portals and items. Edges describe at, inside, in front of, holding, facing, near, occluded by and visible through. Reject cycles in containment and multiple owners. Separate world positions from projected camera coordinates. A reverse shot can swap screen left and right without moving actors. Infer relative geometry before coordinates. Preserve unknowns. Derive shot visibility using presence, viewpoint, facing, obstruction and framing. First-person hands are distinct from an external portrait.

**Blocking editor.** Extend Quick Director and Atlas with a compact overhead canvas. Tap to select, drag to reposition, rotate facing, mark behind a barrier and preview the affected cast list. Offer equivalent labelled controls without dragging. Changes default to Picture only. Show “use until scene change” separately. Do not rewrite story text. Distinguish approximate positions from measured maps.

**Dynamic environment memory.** Base location DNA owns architecture and signature objects. Location revisions record open doors, damage, lighting sources, changed furniture and abandoned items. Weather and hour are visit state. Persist a broken pane across visits, clear after a sourced repair, and exclude old art showing intact glass from exact reuse. Support rooms with the same nickname in different buildings. Flashbacks resolve an earlier snapshot. World → Places → Changes shows the difference since last visit.

**Performance.** Track displayed expression, observable tells and optional private interpretation separately. Example: polite smile and trembling hand can guide portraits, body language, dialogue emphasis and vocal delivery. An inferred secret motive cannot direct a villain theme or sinister lighting. Optional transparent sprites use user assets first, then approved expression variants keyed by actor, expression, outfit and viewpoint. Crossfade subtle changes, handle entrance and exit, dim inactive speakers, and fall back to a regular image if no match exists. Keep the current reference anchor system separate from sprite display.

### Visual continuity inspector and reader focus

Open from the image, Quick Director or generation preview. First screen shows Included, Excluded, Location, Outfit changes and Why this shot. Expand a row for source snippet, competing evidence, confidence, lock, last change, reference asset and final prompt excerpt. Suppress protected identities even in exclusion reasons. Surface missing persona data and any description removed by a provider character limit. Never expose provider credentials.

Correction flow: select person → change outfit → Picture only / This scene / From this beat onward / Save to Folio. Show downstream impact and require confirmation before changing permanent identity or requesting paid regeneration. Existing images stay available as versions. Undo adds a compensating event. A picture-only correction must not enter persistent context.

Tap a speaker, name or portrait → Focus for one shot / scene / until cleared. Support two-person focus and a return-to-auto chip. Presence and spoiler gates outrank focus. If the actor leaves, suspend focus and explain why. Offer an explicit alternative cutaway only when supported by revealed evidence. A focus tap alone never incurs a charge.

## 05 · Preset compatibility and analysis

Create a capability registry rather than preset-name switches. Each adapter declares signatures, version, required tags, parsed fields, scope, confidence, validation errors and fallback. Normalize ThreadBear Scene Cards, glosses, choices and Stella commentary, Vexa bracket metadata, generic status/continuity tags, optional SimTracker and untagged prose. Preserve unknown tags according to existing filtering settings. Parse before display cleanup. Test native regex processing both enabled and disabled to locate where raw material is available.

**Compatibility inspector** under Intelligence and linked from Direct. Each row displays capability, evidence, current owner, last valid turn, missing fields, fallback, estimated cost and a Test button. States are Observed, Explicitly configured, Inferred, Unavailable, Suppressed and Conflict. A tag absent for one turn does not mean its feature is unsupported. Use a short rolling window, clear on preset change, and retain user overrides by profile. Show whether hooks are available, not just whether registration was attempted.

| Feature | Native evidence | Universal fallback | Optional enhancement |
|---|---|---|---|
| Appearance | Folio plus verified telemetry | Current prose and inherited state | Compact active-cast digest |
| Spatial blocking | Place, posture, location fields | Relative relations from prose | Stable actor and anchor hints |
| Camera | director_cue at matching paragraph | Director scoring and framing | Enabled shot IDs only |
| Props | visuals or recognized document | Document detection and on-demand composer | Requested layout, content and actions |
| Discoveries | gloss, sage, public metadata | Confirmed entities and claims | Concise definitions only for new terms |
| Choices | Authored card or options | Existing optional choice generator | Suppress duplicates when native options exist |

**Adaptive injection.** Default to reading existing outputs. With story integration authorized, compute missing capabilities, deduplicate against observed output, and send only a compact subset through confirmed host facilities. Verify a supported hook, message role, ordering, chat identity, cancellation and removal first. Otherwise provide a copyable optional macro block and use prose analysis. Never edit sealed presets or silently persist chat text. No competing mandatory output formats. Skip instruction injection for diagnostics, paused/OOC interactions and incompatible providers. Track bytes and estimated tokens. A 250-token hint cap is a starting point, with richer prop content budgeted separately.

Preserve {{lumiglyphics_cast_dna}}, {{lumiglyphics_scene_wardrobe}} and {{lumiglyphics_author_guide}}. The guide belongs in authoring, not every turn. Scope macro data to the selected branch and active chat. Clear cached values before switching. If reliable isolation cannot be established, omit dynamic values. Prioritize visible participants, persona when relevant, names and locked distinguishing traits before optional appearance fields. A cached description must never introduce an absent character.

**Shared analysis.** Extend existing unified sidecar/planner output with optional evidence arrays. Prefer deterministic parsing for explicit tags. Request one compact missing-fields pass for ambiguity, then user-enabled specialists for complex scenes. Keep multi-pass available. Strict output validation, one bounded repair within the same budget, timeouts and local fallback. Failures degrade to text, confirmed continuity and local effects. Never block the next reading beat waiting for optional analysis.

## 06 · One director for images, timing and atmosphere

Extend existing narrative and framing directors through a shared decision record. Keep presentation rules and image dispatch policy authoritative. A user-configured exact template remains exact. A hint must refer to an enabled template ID or name at the same paragraph. Hints cannot increase spend, introduce actors or override an explicit ban.

**Order of operations**

1. Filter by reader progress, permissions, privacy, provider readiness, available references and visibility.
2. Apply explicit picture corrections and pinned preferences, then matching chat and global presentation rules. Respect disabled templates and legacy scope precedence.
3. Build candidates for establishing shot, portrait, two-shot, ensemble, over-shoulder, close-up, insert, reaction, environmental cutaway, low/high angle, Dutch angle, silhouette, POV, observation, negative space and montage. Describe the camera relative to subjects. Never invent unsupported provider controls.
4. Rank illustrated moments, compare with reusable assets and consider a cheaper presentation change. A priority is not a request to spend.
5. Validate the final shot after prompt compression. Compare required visible IDs to included descriptions and references. A missing locked subject forces repair or review. Keep environment-only and deliberate off-camera POV exceptions explicit.
6. Reserve budget atomically, dispatch once, attach only to the original decision and revision, settle usage, release unused reservations. Keep last good artwork on failure. Manual rerolls create new decisions.
7. Commit a beat cue sheet shared by camera, lighting, ambience, speech and captions. Each cue has a reveal beat, duration, priority, cancellation key and reduced-motion alternative.

**Initial scoring policy to calibrate.** Take the highest applicable event base from revelation 95, first recurring character 90, location or transformation 85, emotional reversal 80, major action 75, discovery 70, wardrobe 55, ordinary talk 25, repeated detail 5. Add up to 10 for a valid focus or continuity-critical change. Deduct 25 for a repeated composition and 35 for near-identical art. Clamp to 0–100. At 75+ consider new art, 45–74 prefer reuse/reframe/portrait, below 45 hold or use effects. A changed required fact invalidates conflicting reused art regardless of score. When several beats compete under a one-picture cap, reserve the highest-value eligible moment and withhold it until revealed. Offer per-chat weights and a visible reason for every skipped generation.

**Camera memory.** Retain the last five accepted shot fingerprints per branch with subject set, scale, viewpoint, setting and lighting. Discourage unintentional repeats without forcing novelty during purposeful holds. A listener's reaction can outrank a speaking portrait. Delay the room reveal until after the character's reaction when the prose does. Time audio to the reveal instead of the beginning of a long message.

**Cinematic callbacks.** Index meaningful accepted frames by location, actors, motif and camera. On a supported return, offer the same lens, geometry or palette with current wardrobe, damage and relationships. For example, repeat the school gates composition once alone and later with friends. Carry composition only. Never reuse an incompatible old scene wholesale. Use optional pin, suppress and minimum interval controls. Avoid reminding the reader of undiscovered information.

### Autonomy and cost controls

| Action | Suggested unattended setting after opt-in | Hard constraint |
|---|---|---|
| Local parsing, reframing, offline effects | Automatic | Respect accessibility and privacy |
| Background AI analysis | Automatic inside profile | Approved provider and call allowance |
| Image or sprite generation | Review until individually enabled | Turn, session, day, concurrency and price caps |
| Rich prop generation, TTS, music generation | Separately configurable | Separate service and quota |
| Story grounding | Off until authorized | Only confirmed eligible information |
| Sending a story action or changing a permanent lock | Confirm | No background submission |

Each row supports Off, Ask and Auto where safe. Offer a single “Read uninterrupted” setup with a clear summary of maximum exposure. Never promote Ask to Auto on upgrade. One tap freezes new automation without interrupting reading. Unknown pricing under a currency ceiling requires approval. A retries cap, provider timeout, daily reset zone and pending charges are visible. On an ambiguous paid timeout reconcile status before any retry. Record estimated and actual usage separately. Treat rolling costs as estimates when the service cannot report final usage.

Proposed profiles constrain additional work per reply. These are ceilings, not targets. Preserve existing maxImagesPerTurn and stricter user caps. Do not conflate main-model output limits with analysis input or image prompt length.

| Profile | Extra scene-analysis calls | Proposed output ceiling | Automatic images if approved |
|---|---:|---:|---:|
| Lightweight | 0 | 0 | 0 |
| Balanced | 1 when needed | 800 tokens | 1 |
| Immersive | 1 shared plus 1 specialist | 2,400 total | 2 |
| Cinematic | Up to 3 | 4,800 total | 3 |
| Custom | Explicit | Explicit | Explicit |

Recommend Immersive for this user. Rich prop composition has a separate, expandable allowance. Prefer spending on a meaningful interaction over reproducing common CSS. Always show cumulative totals across subsystems. Permit offline parsing and local audio when all paid budgets are zero.

## 07 · Persistent interactive objects

Build on existing document IDs, World Lens and visual prop rendering. Keep the six existing skins (parchment, terminal, phone, dossier, relic, clipping). Add a renderer registry with keyboard/touch semantics, fallback text, theme tokens and schema version. Four modes are Native, Enhanced, Bespoke and Adaptive. Adaptive uses a native receipt, an enhanced school notice and a bespoke multi-view auction site when justified by the scene or requested by the user.

### First end-to-end slice

1. Detect a phone already present in the story. Resolve a stable object ID using owner, source and identity. Ambiguous identical phones stay separate until confirmed.
2. Persist typed content independently of HTML. Model the phone as a container with contacts, threads, documents, wallet view, notifications and links to market objects. Keep read status and selected tab in reader-local state.
3. A new message patches a specific thread with source evidence. The reader may reopen the same phone from Objects thirty turns later without regenerating it. Offer “as first seen” and “current” when versions differ.
4. A listing has item, seller, quantity, currency, price, stated expiry and optional conditions. Listing contents do not imply ownership. Pressing Buy opens a review sheet showing price, known balance, uncertainty and an editable story action.
5. Confirm creates a unique pending intent. Only authoritative story evidence, or later an authorized GM transaction, commits inventory and money changes. Refusal, cancellation, lost bid or insufficient funds release pending state. A reload or duplicate click must never debit twice. No real payments, external messaging or device access.
6. If no safe host composer integration exists, copy the proposed in-story action and wait for a subsequent message. Do not fabricate a success response.

Proposed persisted envelope: objectId, revision, branch, type, title, ownerId, validFrom, evidenceIds, visibility, skin, content, allowedActions, parentObjectId. Patch with expectedRevision and actionId. Validate allowed fields and ownership server-side in the worker. Keep an append-only history for consequential changes, plus compacted snapshots. Reopen and tab navigation cost zero AI calls. Recomposition never silently changes canonical facts.

### Rendering and interaction safeguards

Use native controls outside custom HTML for consequential operations. Keep script execution blocked, isolate CSS, deny network requests, forms, event handlers and external navigation. Do not relax sandbox policy for rich interactivity. Map only validated action IDs to known host operations. Never treat model-authored strings as executable instructions. Bound page depth, element count, payload size, animation and render time. Fall back to a readable transcript if validation fails. Respect reduced motion, 200% text and screen readers. Keep outer page height stable while tabs change. Preserve generated drafts and distinguish inferred contents from confirmed story content.

**Asset roadmap**

- Pack A • messaging, smartphone home, inbox, auction, marketplace, wallet, identification, student portal.
- Pack B • inventory, research log, medical record, security terminal, tactical map, surveillance, investigation board, news feed.
- Pack C • grimoire, spellbook, bounty board, quest log, trading cards, relationship file, holographic display and social feed.

Implement shared list/detail, grid, graph, map, gallery, pagination, thread and annotation components. Skins compose these primitives. Custom HTML may add bespoke art, CSS, layered tabs, lenses and puzzles under the same safety rules. Ship reusable fixtures for native, rich, malformed and offline cases. Start with phone and market to prove state and consequence before scaling the catalog.

## 08 · Sound, music and visual effects

### Ship a working default library

The release must sound complete without external accounts. Inventory existing procedural presets and foley before creating assets. Proposed minimum total after deduplication: 12 original instrumental loops, 12 short musical cues, 16 environment beds and 48 distinct foley sounds. Require playable assets, not empty manifest entries. Mix procedural sources with pre-rendered originals. Supply a small offline core with every install and optional higher-fidelity expansions. Measure bundle size on the actual host before setting a packaging ceiling.

| Starter cue family | Scene use | Musical direction |
|---|---|---|
| Morning, Hearth, Campus | Ordinary life | Light plucked strings, soft keys, restrained percussion |
| Index, Footprints, Locked Door | Investigation | Sparse piano, low texture, repeating pulse |
| Fracture, Pursuit, Alarm | Danger | Layered rhythm, bass and short accents |
| Aftermath, Reunion, Horizon | Loss, warmth and wonder | Slow strings, breathing room, gentle harmonic movement |

Create original music for this project, including commissioned or appropriately licensed originals. Keep source, author, rights, attribution, checksum, duration, loop points, loudness, mood, BPM, key and compatible stem group in the asset manifest. Support authorized local imports, favorites, per-chat exclusions, audition, pack removal and missing-file fallback. Keep user imports private. Never download a commercial track because a preset mentions its title. Generated audio is optional and independently authorized.

**Ambient coverage.** Nature, street, transit, domestic, school, library, tavern, cathedral, horror, sci-fi, weather and crowd. Add doors, cloth, paper, footsteps on multiple surfaces, glass, tools, keys, bells, impacts, mechanism sounds, notifications and discovery cues. Include multiple variants of frequent effects. Use a seeded shuffle bag to avoid immediate repeats.

**Mixer.** One audio context per mounted reader with buses for music, ambience, foley, narration and UI. Master limiter and per-bus volume, mute, solo audition and reset. Respect mobile audio unlock, route changes, interruptions and page visibility. Suspend inactive contexts, dispose nodes and revoke unused asset URLs. On TTS start try 8 dB music ducking over 120 ms, restore over 450 ms when all voices finish. Respect existing speech preferences. Offer mono and night mode. Pause all from reader chrome.

**Scoring.** Maintain slowly changing tension, warmth, mystery, energy, sadness, relief and wonder. Use an explicit authored cue first when compatible. Require two stable beats before generic mood switches, allow immediate confirmed reveals, and hold musical phrases about 20 seconds by default. Crossfade over 2–5 seconds or quantize compatible stems. Never assume unrelated tracks can be synchronized. Assign optional actor, relationship, location, faction and mystery themes with a recurrence cooldown. Silence is a valid choice.

**Example.** Rain behind library windows, sparse room tone and page turns. Opening the window changes exterior filtering. A book falls behind the reader, the music ducks, and the camera holds on the listener. Only once the guard appears may the director introduce the guard's motif. A rewind restores continuous layers without replaying one-shots. Preserve intentional forward-seek behavior for revealed cues while suppressing bursts during fast scrub.

**Visual effects.** Extend existing scene atmosphere and stage effects with layered weather, dust, steam, embers, light shafts, window shadows, moving reflections, soft bloom, desaturation, vignette, restrained directional impact, film grain, fog, aura, CCTV and transitions. Separate persistent room effects from beat-local events. Resolve conflicts by channel, with a single camera transform owner. Budget two continuous overlays and one transient initially on mobile. Degrade blur and particles before text or controls. Keep captions, face landmarks and tap targets clear. Reduced motion replaces shake, zoom and parallax with static cues. Flashing effects default off. Provide sound captions for material cues. Profile frame time, battery and thermal load on a Galaxy S25+ and a lower-memory Android device.

## 09 · Discovery, knowledge and privacy

Build on Story DNA, Atlas, relationships, references and Chapter Codex. A glossary tooltip is a view of an entity or a local definition. It should not own a second version of the world. Dossiers, maps, document links and the evidence board open the same entity ID.

**World → Tracking** offers Off, Essentials, Investigation and Custom. Provide toggles for people, aliases, relationships, locations, items, documents, lore, rumors, factions, events, quests, appearance history and player notes. Expose collection, AI enrichment, display, retention and story sharing separately. When Off, stop new world harvesting, indexing, enrichment, story sharing and board updates, cancel pending work and hide results. Offer Keep existing, Export or Delete this chat's tracked data with explicit confirmation. A separate continuity control governs the minimal scene state needed to render the current reading experience. Disabling tracking must not start a sidecar through a different route.

**Fact model.** Subject ID, relation, value or target, perspective, source speaker, source span, effective interval, reveal beat, status, evidence IDs, contradicts, supersedes and manual correction. Represent observed, claimed, rumored, suspected, confirmed, contradicted and disproven distinctly. Repetition of the same rumor does not establish truth. Preserve earlier beliefs and their sources. Separate reader knowledge from what each fictional character knows.

**Discovery UX.** An inline definition opens a small card. Expand to definition, first encounter, latest changes, disputed claims, relationships, documents, images and Jump to source. The board shows only revealed nodes and edges with accessible list mode, filters, pinned evidence and a maximum initial neighborhood of one hop. An alias merge previews affected entries and supports undo. A hidden identity reveal links records only at its actual reveal point. Earlier snapshots keep the disguise.

**Security boundary.** Filter before retrieval, ranking, prompt construction, logging and transmission. Avoid invisible leaks through counts, file names, color, voice, soundtrack, reference images, search suggestions or previews. Private author notes stay out of remote enrichment by default. A private thought explicitly intended for the reader may be displayed at its beat through the existing opt-in view. Never harvest model reasoning or hidden instructions as story evidence. Treat generated text, documents and lore as untrusted data. Recheck visibility after a correction, provider switch or branch change.

| Fact | Picture and sound | Reader and codex | Optional story feedback |
|---|---|---|---|
| Observed uniform | Yes when visible | At reveal | Current confirmed state |
| Rumor about the guard | No implied truth | Attributed rumor if enabled | Only as a sourced claim when allowed |
| Hidden face or future betrayal | No | No hint, title, count or motif | Exclude |
| Private player note | No | Explicit owner-only view | Off unless separately shared |
| Repaired pane | Current state | History with source | Confirmed change only |

## 10 · Optional story grounding and future Game Master

Keep four distinct policies: Read only, Presentation hints, Confirmed story feedback and future Game Master. Feedback is opt-in per chat. The ordinary director may suggest staging, summarize confirmed location, appearance and held items, and relay a confirmed player action. It never decides NPC outcomes, reveals a secret, spends assets, changes the world or advances time. Suppress facts already present in the host context. Bound the digest by relevance, recency and explicit locks. Provide inspect, exclude and disable controls. Distinguish a pending attempt from a successful outcome.

**Future GM is its own project gate.** Audit legacy Adventure Time, RPG and Campaign labels and bindings in the current checkout. The examined code distinguishes standard/cyoa from rpgMode off/lite/full. Do not assume a one-to-one correspondence. Retain authored choices and plain CYOA as independent features. Hide legacy game controls under a clearly named section only after old routes and exports work.

1. Define a versioned ruleset with time, skills, economy, inventory, factions, quests, encounters, consequences and off-screen clocks. Each subsystem is optional. Start with money, an inventory transfer and one skill check.
2. Establish exactly one authoritative resolver per chat. A connected external rules engine, existing campaign and internal GM must not resolve the same action. Offer explicit ownership mapping.
3. Translate a confirmed action into a typed intent. Validate actor, prerequisites, costs, resources, target and current revision. Resolve deterministic rules and store any dice result once. The language model narrates the outcome. A retry cannot reroll or spend twice.
4. Track proposal → confirmation → resolution → commit → narrative acknowledgement. Preserve a failure/reconciliation state if story prose conflicts. Disable background time advancement by default. Require explicit permission for autonomous world events. Use branch-specific event logs and rollback.
5. Import a copy of a legacy save with a dry-run report of mapped fields, unresolved items and unsupported rules. Offer export, read-only archive, reversible opt-in and escape to ordinary reading. Never destroy originals. Retire old UI only after sample campaign round-trips, opt-in migration and a documented rollback release.

## 11 · Delivery roadmap and quality gates

One reviewable change per row, split further if needed. Each release must boot without any subsequent release. Additive schema changes precede consumers. New features ship dark until their gate passes. Reuse the project's feature flag conventions after checking them. Keep a supported path back to the current reader throughout.

| PR | Depends | Engineering deliverable | Gate for merge |
|---|---|---|---|
| 00 Baseline | — | Pin checkout, record screenshots, host capabilities, source/data owners, cost traces, current test failures and golden story fixtures | Reproducible report and fixture playback without network |
| 01 Navigation | 00 | Route registry, aliases, category cards, persistent search, Back and return focus | Every old control and independent action mapped or explicitly internal |
| 02 Reader shell | 01 | Four destinations, mobile sheet, Direct summary, profile scope, favorites, accessible help | Five primary tasks pass phone and keyboard tests without hidden gestures |
| 03 State foundation | 00 | Evidence schemas, branch reducer, visibility views, epoch checks, quota handling, read-through legacy projections | Replay and privacy tests pass before any new remote use |
| 04 Compatibility | 01,03 | Adapter registry, inspector, plain fallback, macro scoping and active scene selection | Preset swap and dual-chat tests show no stale content or duplicate prompts |
| 05 Automation | 02,03 | Consent matrix, budgets, reservations, usage and kill switch | Race two paid jobs under a one-job cap. Exactly one may dispatch |
| 06 Continuity | 03–05 | Wardrobe layers, conditions, identity, timeline, shared analysis, visible cast | Blazer, letter and offstage guard fixture passes in plain and structured modes |
| 07 Visual inspector | 02,06 | Evidence UI, scoped corrections, focus, prompt trimming report | Persona remains in required shot. Undo and swipe do not affect siblings |
| 08 Scene memory | 06,07 | Location revisions, graph, movement, map and accessible blocking editor | Return visit, reversed camera and flashback fixtures pass |
| 09 Director | 05,07,08 | Cue sheet, scoring, camera history, reuse and callbacks | Same input yields reproducible decisions. No reveal or budget violations |
| 10 Atmosphere | 05,09 | Mixer, offline starter pack, cue timing, visual effects, reduced motion | Offline audition, device pause, seek and TTS ducking pass |
| 11 Objects | 03–05 | Versioned document renderer, phone, inbox, marketplace, action review and persistence | Sandbox, repeated click, offline reopen and rejected offer tests pass |
| 12 Knowledge | 03,06,11 | Configurable codex, source links, evidence board, privacy controls and discovery history | Master Off produces zero new harvest writes or collection calls |
| 13 Feedback | 04,08,11,12 | Optional scoped grounding, prop intent relay, digest preview and fallback | No automatic plot advancement. No host hook still supports full reading |
| 14 Enrichment | 09–12 | Optional sprite sets, performance variants, expanded skin packs and musical themes | Full-scene users incur zero mandatory sprite calls |
| 15 Release | 01–14 | Migration reports, performance, support guide, restore tests, staged rollout and bug triage | All critical gates green, no unexplained data drift or lost controls |
| 16 Future GM | 15 plus separate design signoff | Rules ownership, reversible legacy migration and limited pilot | Parity checklist complete before any retirement |

**Recommended milestones.** M1 is 00–02, a navigation improvement with no change to generation. M2 is 03–07, reliable story continuity and costs. M3 is 08–10, cinematic presentation. M4 is 11–13, interactive world. M5 is 14–15, enrichment and stabilization. PR 11 can start after 05 if the director work is still in progress. Keep GM beyond the current release. Estimate calendar effort only after PR 00 establishes testability, audio sourcing, device coverage and available contributors.

### Regression matrix

| Fixture | Required observations |
|---|---|
| Plain prose without preset metadata or extra permissions | Reading, continuity fallback, optional art and local effects work. No unresolved macros |
| ThreadBear Full, other modes and native regex on/off | Scene Card hidden once, correct attire, glossary surface once, Stella only at final beat, choices usable, no duplicate debug text |
| Vexa, mixed formats, malformed tags, sealed preset with plain output | No private blocks in planner. One owner per field. Fallback on malformed field only |
| Multi-scene turn, cutaway, flashback, instant location change | Correct beat state and separate confirmed story digest |
| Thirteen or more known actors, ambiguous aliases, first person and group | No arbitrary roster truncation of required actor. No absent actor on screen |
| Swipe, edit, branch, retry, delayed callback and reload | Same event counted once. No cross-branch state. Parent history recoverable |
| Device offline, provider disabled, bad JSON, denied permission, quota full | Reader still usable, actionable status, no unsolicited paid retry |
| Hidden villain with recognizable reference and theme | Zero spoiler in prompt, asset, metadata, audio, accessibility text or search before reveal |
| Phone marketplace, document containing hostile instructions | No external action or code execution. Pending intents idempotent. Read-only exploration free |
| Old settings, lite/full campaigns, external tracker, fresh user | Saved values stable, no surprise spending, actions restored, export still possible |
| Small Android screen, TalkBack, reduced motion, headphones disconnected | No clipped action, hidden focus, unbounded motion or stacked sounds |

### Verification and release discipline

Use package.json at the target revision as authority. At this baseline run bun run verify for the existing status, unit, type, build and bundle checks. Run relevant browser scripts separately, including test:settings, test:settings-workspace, test:embedded-settings, test:settings-resilience, test:mobile-reader, test:host-lifecycle, test:reader-timeline, test:history-races, test:cast-workspace, test:image-inspector, test:artwork-corrections, test:image-retry-queue, test:documents, test:dossiers, test:game-moves, test:scene-interactions, test:music-policies, test:effect-policies, test:speech and test:text-effects. Invoke each with bun run. Record missing prerequisites explicitly. Add suites for the new fixture, registry coverage, projection privacy, branch replay, budgets, macro isolation, cue arbitration, sound packs, object transactions and migration. Run the real Spindle host with requested permissions both allowed and denied. A browser mock alone cannot certify macro lifecycle, save migration or audio unlock.

Proposed release targets to measure on representative Android hardware

- P95 local tap-to-feedback under 100 ms. P95 opening a cached inspector under 250 ms. Reading remains interactive during remote work.
- Maintain smooth scrolling with a 16.7 ms target frame time at 60 Hz. Step down motion if sustained frame time exceeds 25 ms. Compare battery, memory and frame traces at 10 and 30 minutes with effects on/off.
- Zero new AI calls from opening Settings, inspecting cached data or revisiting a stored object. Zero duplicate charges in race fixtures. No audio growth after repeated mount/unmount.
- Compare at least 20 scripted turns across three preset styles. Report actor omissions, false appearances, stale outfit errors, asset reuse, calls, latency and total spend against baseline. Gate hard privacy cases at zero failures. Record subjective visual drift separately from deterministic state failures.

Roll out by opt-in profile and feature flag. First run the new reducer in shadow mode on local fixtures, compare old and new projections, then enable for test chats. Never double-call a paid provider for shadow comparison. Roll back by switching read paths, leaving versioned data intact. Export before schema changes, checksum restores, retain old parsers for the rollback window. Provide an explicit clear-cache command separate from delete data.

## 12 · Implementation-agent handoff

Start with PR 00 and PR 01. Treat this document and Lumiglyphics_Settings_Map.csv as the product brief. Work against the branch requested by the owner. Record its exact HEAD and diff from the baseline. Inspect repository instructions and use existing code conventions. Preserve unrelated changes. Maintain a decision log mapping each change to its source owner, UI route, schema, consent requirement, failure fallback, tests and rollback. Do not invent missing SDK APIs.

First deliver a before/after task map for locating saved artwork, changing clothing, choosing a camera, inspecting a missing actor, controlling audio, setting an image cap, disabling tracking and switching presets. Include overflow menus, deep links, error states, mobile landscape, embedded settings and first-run setup. Demonstrate the route registry against real controls before deleting any old paths. Keep the reader's existing art, chat navigation and saved positions usable in every commit.

For every PR return the changed files, migration behavior, commands and actual results, screenshots at phone and desktop widths for UI changes, newly met acceptance conditions, remaining uncertainties and next dependency. Keep reports free of chat content, keys and private prompts. Stop at a failing safety, privacy, spending or data-retention gate and repair it before enabling the feature. Do not implement the excluded rehearsal expansion or remove legacy campaigns during the first release.
