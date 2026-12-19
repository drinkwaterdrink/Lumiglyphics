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
- [ ] 4. Share paragraph wardrobe maps and freeze secondary and persona outfits at the cue. Ordered evidence within paragraphs, transfer ownership, explicit absence and edit invalidation remain open.
- [ ] 5. Feed recent framing to the director, preserve Director AI off and distinguish independent Klein prefix and suffix. Expand manual resets, budget guarantees and model coverage.
- [ ] 6. Structured cast addition/removal, duplicate-tap guard, search, scoped validation and reframe. Edited or pinned drafts are protected by blocking the rebuild. A diff-based merge, stronger role and reference verification and complete final dispatch checks remain open.
- [ ] 7. Stable guidance submission, Enter, IME guard, shared busy control, mobile layout and recognized orchid delimiters. Two-picture inspection, full rewrite cancellation and recovery remain open.
- [ ] 8. Rebase active fork selection, copy registry, restore cached scene and continuity together, suppress read-only restoration writes and coalesce document requests. Complete host access, adapter cancellation and sidecar audit remain open.
- [ ] 9. Run release checks again after remaining implementation. No live provider calls or physical Android verification.

## Evidence

A configured Klein prefix ending in a period appeared twice before the fix and once afterward. Deliberately identical prefix and suffix still appear twice. Two overlapping mock document requests caused two image calls before the change and one afterward. The new wardrobe path adds no planner call and clones a map only when attire changes. The full latency and cache benchmark is pending.

The merged baseline passed 2,640 unit tests. The initial 50-suite Playwright run had six failures. Targeted reruns passed cast-preparation, folio-reveal, music-policies, prepared-brief, reader-picture-status and reading. The ten named blueprint suites passed including the retry queue rerun. The separate Artwork contracts fixture exercises touch emulation and validates frontend correction and rewrite messages. The screenshots use synthetic placeholders. Prompt verification cannot guarantee rendered likeness.

Checkpoint rerun on Bun 1.4.0 passed all 2,645 tests across 282 files in 99.86 seconds. Typecheck, script and build typechecks, release and demo builds, bundle verification and regenerated status check passed. Validation sandbox baseline passed 124 checks.
