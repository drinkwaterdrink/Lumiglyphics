# Visual direction implementation checkpoint

Development branch `Testing-(Codex)`. The recording is represented by synthetic reproduction tests. The real provider payload from the recording is unknown.

## 1. Merge and recovery

The starting Testing checkout at 31c82ba had unrelated untracked attachments, audits, implementation notes and plans. The original Codex worktree at 12e4e69 was clean and seven behind. Work proceeded in an isolated checkout of the fetched destination under .cache/blueprint. Recovery branches in that checkout are recovery/blueprint-codex (2a24ae8fdedc40587e459d5cf54f10c3c4149251) and recovery/blueprint-antigravity (02a02fa78aa2894b31de249ccedaa3370bf78785). Base aa0d9a5972f176c1d3a016da8f1c32cfa2504c6d. The path inventories cover 60 and 170 paths respectively, 36 overlapping, 8 and 39 distinct commits.

Merge 80ef8922089dd655e45197af49af32f108e39618 has these two parents in that order. Both git merge-base --is-ancestor checks returned 0. Resolved 29 conflicts including session cleanup with fork and interceptor registration, storage locking, scoped cache use, verified partial cast, reader actions, settings indicators, build plugins and CI. Retained script checks. Regenerated bundles and evidence. Removed unused YAML dependency from the lock after confirming the local tracker parser. Bun 1.3.14 rejects lock format 2. A clean copy of package.json and bun.lock passed bun install --frozen-lockfile with signed Bun 1.4.0.

Rollback on the destination only. Revert later first-parent implementation commits newest first, then run `git revert -m 1 80ef892`. Compare with the recorded Codex tip. Keep both histories. No destructive migration. Old document art remains stored but the version 3 content key can cause cache misses. Fork copies leave existing destination files alone.

[Audit coverage](AUDIT-COVERAGE.md) maps the original findings to the earlier delivery inventory and this blueprint.

## Implementation checklist

- [x] 1. Merge, branch ancestry and clean dependency installation.
- [x] 2. The four-picture synthetic passage reaches the mock Klein adapter through planning, serialization, correction, held review, invalid edits, fresh approval and regeneration. Independent browser tests cover the completed-picture route. The recording cannot establish the provider's historical input.
- [x] 3. Existing planner, continuity, Character DNA, style, review and correction contracts were extended.
- [ ] 4. Ordered evidence, held items, temporary appearance, time jumps, locks, transfer, reopening and alternate swipes have coverage. Multiple marks, legacy ancestry baselines and raw macro edits have regression coverage. Historical changes without saved evidence, hidden macro state and reconstruction of missing intermediate continuity remain limited.
- [ ] 5. Recent framing, Director AI off, reset, style placement and style budgeting have coverage. Legacy and structured JSON style provenance remains incomplete.
- [ ] 6. Cast changes now include comparison, undo and fresh reference binding. Klein shoulder shots and bounded cast references have regression coverage. Unstructured descriptions and other camera occlusions remain limited.
- [x] 7. Guided and automatic rewrite, cancel, retry, restore, local comparison and mobile checks are implemented. Cancelling an already submitted request cannot guarantee a remote refund.
- [ ] 8. Fork, swipe, chat ownership, document, adapter, speech and effect checks are included. Long-running real host behavior still needs observation.
- [ ] 9. Local verification results and limitations follow. No paid requests or physical device runs.

## Evidence

A configured Klein prefix ending in a period appeared twice before the fix and once afterward. Deliberately identical prefix and suffix still appear twice. Two overlapping mock document requests caused two image calls before the change and one afterward. The new wardrobe path adds no planner call and clones a map only when attire changes. See the measured preview and review timings below. Production cache rates remain unknown.

The merged baseline passed 2,640 unit tests. The initial 50-suite Playwright run had six failures. Targeted reruns passed cast-preparation, folio-reveal, music-policies, prepared-brief, reader-picture-status and reading. The ten named blueprint suites passed including the retry queue rerun. The separate Artwork contracts fixture exercises touch emulation and validates frontend correction and rewrite messages. The screenshots use synthetic placeholders. Prompt verification cannot guarantee rendered likeness.

Checkpoint rerun on Bun 1.4.0 passed all 2,645 tests across 282 files in 99.86 seconds. Typecheck, script and build typechecks, release and demo builds, bundle verification and regenerated status check passed. Validation sandbox baseline passed 124 checks.

## Second checkpoint

The planner accepts up to 64 evidence-backed changes in its existing response. The timeline uses a unique source phrase for the picture cutoff. Clothing summaries cannot overwrite an earlier instant for an actor with validated clothing events. Later events still update the terminal state. Tests cover a reopened plan, a key transfer, a removed jacket, a rolled sleeve and an unsupported color. The conservative English checks can miss pronouns and paraphrases. Exact original offsets, hair and mark histories, time jumps and full branch replay still need coverage.

| Synthetic check | Earlier behavior | Current observation |
| --- | --- | --- |
| Rainy window with a configured iPhone prefix | Opening could repeat | One mock Klein dispatch, one iPhone opening, muted teal suffix, Valentina with curly black hair and burgundy wrap dress, Aleister Crowley with strawberry blond hair and damp jacket. No negative prompt or internal cast field. |
| Guided lighting edit | Writer could discard the jacket | Incomplete output rejected. Valid direction sent once, both outfits retained, input unchanged. |
| Positioned captions | Missing or misassigned facts could pass | Swapped eye colors rejected. |

The dispatch fixture supplies the two subjects. It does not establish automatic selection throughout the recording. Advanced comparison uses bounded local text, filters sensitive fields and displays unknowns for missing history. Chat-scoped frontend requests verify the host user before proceeding. On legacy hosts without direct lookup, the fallback checks the active chat or first 100 entries. That can exclude older chats. A lookup adds host latency, with no new model request.

A local Bun 1.4.0 timing probe ran 50 warmups and 500 measured calls to resolveCueTimeline per condition, with 100 identical paragraphs, one actor and no picture cues. Median and p95 times were 6.82 and 10.67 ms with no events, 10.41 and 15.60 ms with 64 repeated coat additions. Tests were running concurrently. This measures incremental timeline cost only. First readable text, preview latency and cache performance still need paired measurements.

Rechecked typecheck, typecheck:scripts, typecheck:build, build, build:demo, verify:bundle --write-evidence, status:generate and status:check via bun run. Validation sandbox passed 124 checks. The artwork contracts browser script passed with touch emulation at [360](direction-360.png), [390](direction-390.png) and [412](direction-412.png) pixels. The lifecycle soak took 31.9 seconds in a targeted rerun. Its timeout is now 75 seconds with all 30 frontend and 25 backend cycles retained.

An intermediate bun run test reported 2,651 passes and one failure in 183.60 seconds. The greeting edit test inspected the old saved text before the new revision arrived. After changing the test to await that revision, bun test review-macro-view-regressions.test --rerun-each 3 passed all 90 checks. The 31 prompt rewrite checks also passed separately. The next full run passed 2,652 tests across 282 files in 127.96 seconds.

A subsequent planner regression fixture reproduced a missing partner when the generated summary omitted contact. The planner now examines the original paragraph up to the depicted instant. A unique first name can resolve during direct contact without writing a folio alias. The fixture finds only Valentina before contact and Valentina plus Aleister Crowley during contact. All 180 targeted tests across eight files passed after this change, as did typecheck, both builds, bundle verification, status and 124 validation checks.

## Four-picture replay

A synthetic planner replay in identity-registry.test.ts covers contact, an unillustrated transfer, an alternate swipe, a serialized plan, out-of-order dispatch and early regeneration. Cast removal previously lost the dry coat on re-addition. The optional removedSubjects history stores at most 16 slots on the corrected cue and never supplies visible cast. Mock Klein dispatch verifies solo exclusion and restoration. The replay passed 103 assertions and 144 focused tests passed across seven files. Type checks, both builds, bundle, status and validation passed. This fixture uses supplied planner JSON and mock generation with references off. It does not prove rendered likeness or live model selection.

## Provider and document cancellation

Host capabilities are read once per image batch when needed. Advertised streams now receive the job signal. A stalled iterator is closed without waiting for another preview. Once progress starts, an unsupported preview error no longer triggers a second billable attempt. Non-streaming generation exposes no remote stop in the installed host API. Cancellation releases the local job while recording a late receipt without applying the result. A provider may still finish and charge. Document calls check message, revision and swipe, and shared work only updates storage for a current consumer. Mock cancellation previously blocked for over 500 ms awaiting the remote. The updated test completes before releasing the remote result. All 268 focused tests and the build gates passed.

## Text effects and background scheduling

Standalone automatic text effects formerly had no scheduled extractor. The main plan can now supply four bounded exact-quote annotations when no speech or lore pass is planned. The source text is preserved. Speech and lore share the background pass with effects when enabled. An eight-combination mocked matrix verified request count and disabled channels. The targeted 122 tests across eight files passed, alongside builds and validation. This adds a short planner instruction and optional output without an extra model call.

## Rewrite recovery

Held rewrites have a child cancellation signal and keep the original approval gate. A completed-picture rewrite uses its own job signal and writer. Cancel applies to the active writer only. The host now routes guided errors to the selected request, ignoring obsolete errors. Chromium verified cancellation messages, guidance preservation and retry equality at 360, 390 and 412 CSS pixels. All 18 review gate tests passed. An integrated run passed 2,658 with two timing failures in history and studio camera tests. The camera suite passed on its own. History optimization and integrated rerun follow.

## 0.2.82-beta.192

Quick camera and lighting controls replace conflicting choices by group. Reset restores automatic camera fields and removes only the inserted modifiers while the original draft remains identifiable. Manually edited text takes precedence. World Lens processing exits once the 129th distinct eligible observation confirms truncation. The 750 ms deadline remains unchanged. The two-instance camera integration test now allows 15 seconds on a loaded runner. Its assertions are unchanged.

The full isolated run passed 2,660 tests in 69.94 seconds. The three type checks, build and demo build, bundle, status and validation checks passed. Touch checks at 360, 390 and 412 pixels exercise exclusive choices, reset, cancellation, retry and draft preservation.

## 0.2.82-beta.193

Non-JSON rewrites reserve literal style occurrences from the current draft alongside identity and pins. The mock writer formerly discarded both identical placements. The corrected request preserves both and respects deliberate removal. A 70-repeat Z-Image prefix cannot fit 1,200 characters. This now retains the full preview without a writer or provider call. The companion feasible-budget test moves length pressure to the scene description and checks the entire shorter prefix. Library errors and recovery warnings require character review without disclosing storage errors. Plain empty libraries remain compatible. The full suite passed 2,663 tests in 64.41 seconds, plus all types, builds, bundle, status and 124 validation checks. Legacy requests without structured style provenance and structured JSON styles still need separate inspection.

## 0.2.82-beta.194

Compare cast changes shows the differing span for each prompt and earlier pins. Restoring wording is undoable. Only selected numeric sampling and dimensions edits transfer for matching providers and models. New references and positioned tags come from the replacement. Eight comparisons are retained locally per active turn. Freeform text is available for review rather than being merged into a different cast automatically.

The ten requested browser suites passed. The first speech-stage run caught the expanding dock crossing Exit at 375 px. Removing the upward slide and adding clearance fixed it. Added touch coverage for portrait-to-landscape rotation, restoring and undoing a draft, preserving seed 42 and excluding stale character tags at 360, 390 and 412 px. The 18 focused UI tests, type checks, builds, bundle, status and validation passed.

## 0.2.82-beta.195

The standard planner receives the last four framing labels when Director AI is enabled and the separate framing pass is off. One mocked planner call verified the bounded context and its absence with direction disabled. Visual events map plain evidence back to the tagged paragraph and require a unique span. Local pronouns require a single named antecedent. Explicit character IDs must agree with the supplied name or alias. A hair condition and a visible mark use existing continuity appearance fields. Visible details are frozen per cue member. Recognized time jumps clear these temporary fields and held props while retaining wardrobe. A newly introduced condition does not change identity DNA. These rules deliberately leave uncertain cases unresolved. Detection is English-centric and does not infer every time jump.

The replay now checks 145 assertions. In each paired dispatch it rejects a hair swap with zero calls, approves an edited lighting phrase and verifies the sanitized image request. The out-of-order test verifies dry coat, rolled sleeve, handoff, tied hair, style and early regeneration. A separate matrix covers four outfit snapshots under all four combinations of identity and wardrobe locks, including explicit empty attire.

### Offline performance comparison

The same generation fixture in the backend controller tests ran with one picture, review enabled and mocked storage and text generation. Each batch discarded three warmups and collected twelve samples. Two batches per revision ran in alternating order. The values below are the seventh sorted samples, measured from opening the reader to its first preview message and first stored review draft. They exclude screen painting, network and image rendering.

| Revision | First reading preview, ms | Artwork review draft, ms | Planner calls | Positive characters |
| --- | --- | --- | --- | --- |
| Merged 80ef892 | 25.1 / 23.7 | 115.6 / 110.9 | 1 | 692 |
| Beta 195 candidate | 10.1 / 24.7 | 42.1 / 92.2 | 1 | 692 |

Runner load varied considerably. These samples do not establish a production speedup. There were no retries in the measured one-call case. Cache behavior is tested separately with a three-turn scenario requiring two provider calls and reuse on the third turn. No production cache hit rate is implied.

The full isolated suite passed 2,666 tests across 282 files in 162.87 seconds. The display rule test now waits for its observed worker result instead of assuming an 80 ms startup. Runtime deadlines are unchanged. All type checks, both builds, bundle verification, generated status and validation sandbox passed.

## 0.2.82-beta.196

Klein two-person shoulder framing now projects the foreground appearance into the positive prompt, layout and approval checks. Reverse angles swap the roles. Reframing from the source brief restores the face. A separate facial clause such as “blue eyes” disappears while “black curls” and “blue jacket” remain. Mixed clauses retain visible facts and may still include facial details. The full source brief remains available to the editor. Solo action enrichment respects explicit empty lists and skips indirect mentions.

Automatic references use the final ensemble list. With a one-reference limit and a removed speaker, only the first remaining identity is attached. An explicit outfit change suppresses the saved clothing reference. This is a local comparison without additional model calls or storage migration. The resolver cannot infer the clothing shown in an unlabeled portrait.

Bun run test passed 2,667 tests in 282 files in 180.28 seconds. The final reference edit landed during that run. A separate rerun of images, council-wave3, v2-request-builder and visual-brief passed all 81 tests afterward. All three type checks, both builds, bundle verification, generated status, validation sandbox and the ten desktop browser suites passed. Chromium touch checks passed at 360, 390 and 412 CSS pixels. The three direction screenshots show the input and actions clear of the footer. No live provider or physical Android test was performed.

## 0.2.82-beta.197

Ideogram places a configured prefix once during structured compilation. Its rewrite checks compare literal occurrences in decoded prompt fields, including deliberate repetition, before accepting a candidate. Prompts without saved style provenance retain their existing handling. Visible marks can coexist and be removed separately through the existing continuity slot. No planner call, storage migration or new setting was added.

The full suite passed 2,669 tests across 282 files in 169.18 seconds. Type checks, both builds, bundle verification, status checks and the validation sandbox passed. Chromium host lifecycle, preparation preview and Artwork correction browser suites passed. The host lifecycle suite loads the real controller through a test fixture. An installed Lumiverse host soak, physical Android run, paid provider output and full downstream continuity invalidation after historical edits remain open.

See [What changed](WHAT-CHANGED.md) for the feature inventory and [Gemini handoff](GEMINI-HANDOFF.md) for the continuation prompt.

## 0.2.82-beta.198

The reader checks saved ancestry before reusing a certified turn. An earlier edit can trigger replanning of the latest reply and prevent the planner from seeding from a known-stale predecessor. Completed picture versions are archived, and replacement jobs require review. Earlier stored records stay available. The controller regression verifies a changed certificate, unchanged earlier storage, a clean seed when no current predecessor exists, and reuse on the next unchanged refresh. The predecessor scan is bounded. It does not reconstruct unplanned intermediate turns or infer ancestry for legacy saves and unverified macro histories.

All 2,669 tests passed across 282 files in 146.43 seconds. Type checks, both builds, bundle verification, generated status, validation sandbox and the Chromium host lifecycle fixture passed. [Audit coverage](AUDIT-COVERAGE.md) traces the original findings and selected work. Installed Lumiverse, physical Android and live-provider acceptance remain unverified.

## 0.2.82-beta.199

Continuity now uses a separate raw-source certificate. Inserting or editing macro syntax can invalidate a turn without replaying historical macros or permitting historical facts to appear in the current view. Older turns check up to 16 saved assistant predecessors for positive edit evidence. An interactive refresh can establish an observed baseline without changing the pictures or planning again. Read-only refresh does not write the baseline. A refreshed turn advances its revision, and a new reply can avoid a known stale predecessor for its continuity seed.

Older history without evidence cannot be reconstructed retroactively. External macro values that change without a host-visible source change cannot be verified from saved messages. A replaced picture still follows the review and history rules introduced in beta.198.

All 2,672 tests passed across 282 files in 120.65 seconds. Type checks, builds, bundle verification, generated status and validation sandbox passed. Chromium host lifecycle, preparation preview and Artwork corrections passed, including 320, 390 and 1280 pixel layouts in the Artwork suite. The Gemini handoff explains installed-host, device and provider acceptance still outstanding.
