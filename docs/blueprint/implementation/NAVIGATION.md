# Navigation inventory and migration

The [config crosswalk](config-route-crosswalk.csv) matches the 143 current fields in src/frontend/settings/routes.ts to the specification's proposed field routes. The current page is the implemented route. The proposed route identifies eventual ownership. PR 01 adds a shortcut layer using existing destinations, including exact field focus for selected high-frequency tasks. Page IDs, legacy aliases, existing setting scopes, and save handlers remain authoritative.

## Task walkthrough

| Task | Beta.249 entry | PR 01 entry | Later target |
| --- | --- | --- | --- |
| Find saved artwork | Settings, Advanced, Saved cast & location artwork, then Cast or Places | Settings, Cast, Saved cast artwork. Places tab still available. | Cast Gallery and World Places inspect the original records. |
| Change clothing | Character Folio Visual DNA or existing picture correction | Same editors. Cast workspace links to artwork and cast display. | World Cast wardrobe and Direct correction link to one record. |
| Choose a camera | Director settings for defaults. Quick Director or Image Studio for current art. | Director, Story and camera for defaults. Scene, Staging and framing opens the framing control. | Direct current shot and Director defaults. |
| Inspect a missing actor | Open current image or review from reader. Use existing inspector and correction tools. | Same entry. | Direct and the picture inspector share evidence and corrections. |
| Control audio | Look & sound, Audio, Music or Speech | Atmosphere, Music and sound or Narration and voices | Keep separate music/ambience/foley/narration controls in one mixer workspace. |
| Set an image cap | Artwork, Images, image cap | Director, Image cap focuses the existing input | Director decision defaults link to Intelligence limits as needed. |
| Disable tracking | Separate entity references, Chapter Codex, Atlas and tracker options | Current controls remain. World shortcuts reach references, Atlas and Codex. | One World Tracking Off, independent of minimal visual continuity. |
| Switch presets | Lumiverse preset picker. Extension preset settings explain integration. | Lumiverse picker remains authoritative. Intelligence, Preset compatibility links to Preset Synergy. | Compatibility inspector explains observed capabilities and fallback. |

## Controls outside the top-level map

| Surface | Existing entry and action owner | Proposed ownership and migration boundary |
| --- | --- | --- |
| Speech profiles, voices, cast overrides, load, preview, delivery and volume | Speech mount, speech field IDs in routes.ts and provider profiles. Cast artwork can deep-link to voice. | Atmosphere Voice. Host still owns available profiles. Keep delivery and reset actions. |
| Per-chat presentation rules, templates, styles, and nested provider options | Rules and image panels. Existing draft guards, selectors and scope handler. | Director. Keep rule IDs, scopes and template references. |
| Cast galleries, crops, character library, pose and appearance edits | Saved cast & location artwork, Character Folio and reader art controls. Some reference and crop data live outside config. | Cast Gallery or World Cast. One saved reference store. |
| Place artwork and selection | Places tab of saved artwork and reader workspace. | World Places. Preserve location record IDs and asset paths. |
| Document reading, inspectable props, drafts and document art | Reader document controls and current document renderer. | World Objects; separate permissions for consequential actions. |
| Preset integrations and macro guide | Preset Synergy, context and connector settings. Host preset picker. | Intelligence Preset compatibility. No automatic rewrite of presets. |
| Prompt editors, advanced JSON, filters and profile operations | Story context, Story-reader parameters, Text filtering and existing Apply/Discard handling. | Intelligence editor groups. Preserve dirty drafts and existing validation. |
| Export, import, reset, reopen setup | Reset & setup plus existing dialogs and confirmation handlers. | Intelligence data management. Preserve the legacy setup and export flow. |
| Reader playback, chapters, reply, choices, music mute and effects | Reader chrome, overflow and host composer; reader and chat history are separate. | PR 02 Read. Maintain existing overflow options until mapped individually. |
| Quick Director, image versions, reframe, correction, retry | Reader picture actions and Image Studio. Separate workspaces and review queue. | Direct. Keep per-picture identity and explicit approval for generation. |
| Scene rehearsal | Existing reader tooling. | Keep reachable during shell migration without expanding the tool. |
| World Lens, connections, Codex, map and discoveries | Existing reader panels and visibility gates. | World. Reuse the same underlying entities. |
| Adventure Time, legacy RPG and campaigns | Reading settings and existing reader/game controls. | Reader legacy settings. Preserve campaign saves and export; plain choices independent. |

## Open gates

The [independent-control inventory](INDEPENDENT-CONTROLS.md) records selectors, contextual exclusions and the implemented action destinations. Dynamic rows, overflow and condition-dependent controls still need a state-by-state walkthrough. Search uses the currently implemented page routes and page breadcrumbs. The proposed route names in the crosswalk remain migration targets. Known prerequisites for prompt budget, WebP quality and story-director mode are linked. Verify Android host Back, assistive navigation in portrait and landscape, and the complete first-run flow before closing PR 01. Keep the previous layout during this work.

## Beta.250 checkpoint evidence

- PR 00 fixture and baseline evidence are in commit 0b84cc0. This code baseline is reproducible in a local Chromium fixture and Bun without a model connection.
- PR 01 workspace cards and shortcuts are additive. The Pictures per reply shortcut focuses the visible preset group or the custom number input as appropriate. Back returns to the originating shortcut. The previous layout and existing search paths are available. Config, character and campaign storage schemas are unchanged.
- bun run verify passed with 2,816 tests across 303 test files. After final workspace styling, status:check, typecheck, build, verify:bundle, test:settings-workspace, test:settings, test:embedded-settings and test:settings-resilience were rerun. The workspace browser test checks 320, 360, 412 and 768 CSS-pixel widths, exact focus, Back and absence of settings writes during navigation.
- Phone and desktop captures are generated at .cache/settings-workspace/blueprint-home-mobile.png and blueprint-home-desktop.png. Browser tests are fixture evidence. The four original artwork/document failures and live-host checks remain open.
- PR 02 and later phases remain queued. Finish PR 01's independent-control inventory, route-backed search and device checks before moving the reader shell.

## Beta.251 checkpoint evidence

- Settings search routes to the live owner page and shows page breadcrumbs. The Back action returns to the originating query. Search for an independent action only navigates and focuses the existing button.
- Verified in Chromium: find and focus Import without saving, return to the query, navigate from the hidden Character budget to the manual override without enabling it, and return from Theme CSS via the embedded Back handler at 740 × 360. Existing speech deep links and failed-save protection passed.
- bun run verify passed with 2,816 tests across 303 files, typecheck, both bundles rebuilt, and bundle verification. Browser commands included bun run test:settings-workspace, test:settings, test:embedded-settings and test:settings-resilience.
- Search captures are generated by test:settings-workspace at .cache/settings-workspace/blueprint-search-mobile.png and blueprint-search-desktop.png. They show the enabled and prerequisite result layout at 390 and 1440 CSS pixels.
- The blueprint branch is the review branch for Testing-(Codex). Device navigation and screen-reader checks, dynamic action coverage and the four baseline artwork/document failures remain open. The browser checks use local fixtures without paid requests.
- The mobile reader browser suite and the final generated status-table check also passed.

## Beta.252 checkpoint

- Beta.231 replaced the old Studio prompt-action disclosure and mounted the correction tools and quick retry beneath hidden containers. The correction tools and subject editor are reachable in Advanced again. For a replacement, the shortcut opens Picture and focuses its existing action. The existing quick request is reachable in Picture with a visible review and draft warning.
- Beta.223 switched document navigation from inline object links to beat document chips. The browser suite now uses the chip for current-beat reading and World Lens for directory navigation. It still checks that unrevealed text and stale document actions stay unavailable.
- The browser evidence covers the held-picture draft, existing reader draft, retry targeting across multiple pictures, queue ownership, mobile bounds, literal document text, reveal gates, Back and focus. Physical Android Back, TalkBack and remaining provider-dependent dynamic controls still require validation.

### Device handoff for PR 01

Use a test chat with an existing reply and saved settings. Keep generation idle. Capture device model, Android version, Lumiverse version and extension commit with the results.

1. From the reader, open Settings and search for Theme CSS. Verify Android Back follows the settings history where the host supports it, returns to the still-populated search, then exits cleanly to the invoking reader control. Confirm the reading position and unsent reply are intact.
2. With TalkBack in portrait and landscape, move through workspace summaries, search results and the previous settings layout. Check that result names include the destination, collapsed entries stay out of focus, and Return lands on the control that opened the page.
3. In an existing held-picture draft, open Advanced and each correction entry. Verify the expected editor or explicit action gains focus. Close and reopen the Studio to verify the draft, parameters and selected picture survive. Leave image buttons unpressed for this navigation test.
4. Read a visible document from its beat chip, go Back to World Lens, and close to the originating beat. Rewind before the reveal and verify that later text stays out of the reader and copy action.
5. Run fresh setup with a test account, including skipping the guide and using it again from Settings. Confirm existing-user upgrade keeps prior preferences and does not start generation merely by opening setup.

### Browser verification at beta.252

- bun run test:artwork-corrections passed at 320, 390 and 1280 pixels. Correction navigation opens the existing editor or focuses the explicit picture action. Switching tabs and closing the Studio preserves both drafts.
- bun run test:image-inspector passed. The browser exercises Auto Polish against a mocked request, then compares and restores wording while preserving edited parameters.
- bun run test:image-retry-queue passed. The existing quick retry button meets 44 pixels, has a visible explanation, and targets only the selected picture. A pending queue from another reply does not lock the current one.
- bun run test:documents passed in portrait and landscape. Beat-chip navigation, literal text, reveal limits, theme contrast, keyboard focus and stale-link checks were exercised without external requests.
- The correction screenshots are generated under .cache/corrections-320.png, corrections-390.png and corrections-1280.png. The queue and document suites also produce local screenshots under .cache/image-retry-queue and .cache/documents.
- Final bun run verify passed status, 2,816 unit tests across 303 files, typecheck, build and bundle validation.
