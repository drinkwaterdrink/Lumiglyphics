# Lumiglyphics blueprint implementation

The [expanded v2 blueprint](Lumiglyphics_Blueprint_v2.md) is the source of product requirements. Its embedded settings index matches the [companion CSV](Lumiglyphics_Settings_Map.csv). The [feature tracker](FEATURE-TRACKER.md) maps F01–F21 to delivery phases and acceptance evidence. The [original blueprint](Lumiglyphics_Blueprint.md) is retained as baseline history. PR numbers below identify roadmap slices. Implementation starts from Testing-(Codex) beta.249 at 60f71699923dd027957113907e90bd1a616c005e. See [baseline evidence](BASELINE.md) and the [navigation inventory](NAVIGATION.md).

| PR | State | Depends on | Acceptance checkpoint |
| --- | --- | --- | --- |
| 00 Baseline | Local baseline recorded | None | Reproduce the offline fixture and baseline suite. Record browser failures and host evidence gaps. |
| 01 Navigation | beta.252 checkpoint, device gate open | 00 | Resolve old links and exact controls. Account for non-config actions. Verify search, Back, focus and fallback. |
| 02 Reader shell | Queued | 01 | Four destinations. Five phone and keyboard tasks pass without hidden gestures. |
| 03 State foundation | beta.255 saved-turn read-through checkpoint | 00 | Versioned reducer, visibility projections, ancestry replay and quota rollback pass offline. |
| 04 Compatibility | Queued | 01, 03 | Plain fallback and preset swaps, multi-scene macro selection and two-chat isolation pass. |
| 05 Automation | Queued | 02, 03 | Separate consent and usage caps. Two concurrent jobs under a one-job cap dispatch once. |
| 06 Continuity | Queued | 03–05 | Preserve blazer removal, letter ownership and unseen guard across prose and structured replies. |
| 07 Visual inspector | Queued | 02, 06 | Keep persona in required shots. Scoped edits, Undo and swipe preserve sibling state. |
| 08 Scene memory | Queued | 06, 07 | Location revisions survive return visits. Reverse shots and flashbacks use correct state. |
| 09 Director | Queued | 05, 07, 08 | Reproducible cue sheet and composition decisions obey reveal, approval and cost rules. |
| 10 Atmosphere | Queued | 05, 09 | Audition original offline core. Verify seek, device interruptions, TTS ducking and motion fallback. |
| 11 Objects | Queued | 03–05 | Persistent phone and market. Confirm only validated intents. Reopen offline and test duplicate actions. |
| 12 Knowledge | Queued | 03, 06, 11 | Tracking Off yields zero harvest writes and collection calls. Test reveal filtering and retention. |
| 13 Feedback | Queued | 04, 08, 11, 12 | Scoped confirmed grounding, no plot advancement, and full reading when hooks are unavailable. |
| 14 Enrichment | Queued | 09–12 | Optional sprites, packs and themes with no mandatory sprite calls. |
| 15 Release | Queued | 01–14 | Restore, migration, staged rollout, accessibility and device performance gates green. |
| 16 Future GM | Separate signoff | 15 | Reversible migration and campaign parity before retiring any legacy path. |

The launch milestones are 00–02 navigation, 03–07 continuity and costs, 08–10 cinematic presentation, 11–13 interactive world, and 14–15 stabilization. PR 11 can run after its listed dependencies. Each runtime slice must build and work independently. Add schemas before consumers, shadow with local fixtures, and verify the older read path before enabling a new one.

## Roadmap progress

17 parts total. PR 00 is recorded. PR 01 and PR 03 are in progress. 14 parts are queued, including the separately approved future GM in PR 16. That leaves 16 parts open.

PR 03 can proceed from PR 00 while the PR 01 device gate stays open. PR 02 remains queued behind navigation. See [PR 03 state foundation](STATE-FOUNDATION.md) for the offline checks and host integration work.

## Decision log

| Slice | Owner and route | Storage and consent | Failure fallback and rollback |
| --- | --- | --- | --- |
| 00 | Existing narrative parser, golden library fixture | Synthetic data only. No provider or live chat. | Compare against pinned beta.249, rerun isolated tests and use the baseline failure list to separate regressions. |
| 01 | Settings panel and route registry | Preserve existing save handlers, config keys, scopes and independent stores. Navigation has no paid actions. | Retain legacy pages and shortcuts. Revert additive navigation independently of saved data. |

Record each subsequent slice here with its owners, schema, permission and consent, fallback, tests and rollback. Include commands, actual results and phone/desktop screenshots for UI changes. Leave incomplete or unverified checks open. Live host checks must cover permission allow/deny, macro isolation, save restore and audio unlock. Keep paid generation opt-in and obtain the owner's authorization for paid live verification.
