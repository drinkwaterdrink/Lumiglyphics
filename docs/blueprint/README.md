# Visual direction implementation checkpoint

Development branch `Testing-(Codex)`. This is an intermediate checkpoint. The recorded scene remains a release gate.

## 1. Merge and recovery

The starting Testing checkout at 31c82ba had unrelated untracked attachments, audits, implementation notes and plans. The original Codex worktree at 12e4e69 was clean and seven behind. Work proceeded in an isolated checkout of the fetched destination under .cache/blueprint. Recovery branches in that checkout are recovery/blueprint-codex (2a24ae8fdedc40587e459d5cf54f10c3c4149251) and recovery/blueprint-antigravity (02a02fa78aa2894b31de249ccedaa3370bf78785). Base aa0d9a5972f176c1d3a016da8f1c32cfa2504c6d. The path inventories cover 60 and 170 paths respectively, 36 overlapping, 8 and 39 distinct commits.

Merge 80ef8922089dd655e45197af49af32f108e39618 has these two parents in that order. Both git merge-base --is-ancestor checks returned 0. Resolved 29 conflicts including session cleanup with fork and interceptor registration, storage locking, scoped cache use, verified partial cast, reader actions, settings indicators, build plugins and CI. Retained script checks. Regenerated bundles and evidence. Removed unused YAML dependency from the lock after confirming the local tracker parser. Bun 1.3.14 rejects lock format 2. A clean copy of package.json and bun.lock passed bun install --frozen-lockfile with signed Bun 1.4.0.

Rollback on the destination only. Revert later first-parent implementation commits newest first, then run `git revert -m 1 80ef892`. Compare with the recorded Codex tip. Keep both histories. No destructive migration. Old document art remains stored but the version 3 content key can cause cache misses. Fork copies leave existing destination files alone.

## Implementation checklist

- [x] 1. Merge, branch ancestry and clean dependency installation.
- [ ] 2. Synthetic rainy window tests cover punctuation duplication, named contact, split aliases and cast operations. The recording does not prove a provider failure. Full passage-to-dispatch replay remains open.
- [x] 3. Separate identity and wardrobe preferences in planner hints and report wardrobe conflicts. Use existing correction, compiler, continuity and review mechanisms.
- [ ] 4. Share paragraph wardrobe maps and freeze secondary and persona outfits at the cue. Ordered evidence, held items and transfers now use distinct snapshots. Explicit absence across all fallbacks and edit invalidation remain open.
- [ ] 5. Feed recent framing to the director, preserve Director AI off and distinguish independent Klein prefix and suffix. Expand manual resets, budget guarantees and model coverage.
- [ ] 6. Structured cast addition/removal, duplicate-tap guard, search, scoped validation and reframe. Edited or pinned drafts are protected by blocking the rebuild. A diff-based merge, stronger role and reference verification and complete final dispatch checks remain open.
- [ ] 7. Stable guidance submission, Enter, IME guard, shared busy control, mobile layout and recognized orchid delimiters. Two-picture inspection is available in Advanced. Full rewrite cancellation and recovery remain open.
- [ ] 8. Rebase active fork selection, copy registry, restore cached scene and continuity together, suppress read-only restoration writes and coalesce document requests. Complete host access, adapter cancellation and sidecar audit remain open.
- [ ] 9. Run release checks again after remaining implementation. No live provider calls or physical Android verification.

## Evidence

A configured Klein prefix ending in a period appeared twice before the fix and once afterward. Deliberately identical prefix and suffix still appear twice. Two overlapping mock document requests caused two image calls before the change and one afterward. The new wardrobe path adds no planner call and clones a map only when attire changes. The full latency and cache benchmark is pending.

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
