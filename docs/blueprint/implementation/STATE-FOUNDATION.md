# PR 03 scene state foundation

Beta.253 starts the offline foundation. The live reader continues using its existing planner, store and presentation path.

| Area | Implemented | Acceptance remaining |
| --- | --- | --- |
| Internal scene records | Strict version 1 Zod schemas with the existing TurnKey, bounded event count, validated order and an audience allowlist | Derive evidence from the parser and existing planner with trusted scopes and verified source spans. Handle excess changes for review. |
| Replay | Follow parent IDs on the selected revision, reject loops and missing or cross-chat ancestry, reduce confirmed present-tense changes at the requested cursor | Add adjudication of conflicting evidence, reusable checkpoints, legacy read-through and edit invalidation across runtime assets. |
| Reveal and audience | Apply eligible evidence only at its beat and audience. Check an optional separate reveal marker against the selected ancestry. Rewind recomputes the projection | Consumer-specific serialization and offstage-actor filtering before media dispatch. Validate real payloads before routing output downstream. |
| Storage | Serialize writes per scope with the existing StorageMutex. Stage immutable records before pointer replacement, recheck intake after writing, and refuse stale revisions | Confirm atomic pointer replacement with the live storage driver. Connect epoch ownership, choose the host path encoding and scopes, and verify actual quota failure and export behavior. |

## Evidence

- The offline library fixture covers a blazer removal, letter transfer on one branch, a return to the broken pane, ignored flashback evidence, and a separate reader-only reveal. The sibling preserves its own letter placement. Facts in these tests are supplied as typed events. This checkpoint does not extract those facts from prose.
- The in-memory storage driver simulates failures before the record write and during pointer replacement. Both preserve the old pointer. A later attempt reuses the staged record. Another test rejects a stale intake after write and permits only one concurrent update at the same expected revision.
- Run **bun test --isolate scene-intelligence scene-storage blueprint-library**. The two existing parser tests still exercise the plain and ThreadBear fixture on the legacy path.

## Runtime integration boundary

Only use records parsed at the evidence/restore boundary. The replay input is a typed map of validated records. Trusted code must set occurrence IDs, scope, trust level, and visibility before accepting evidence. An audience allowlist does not by itself make a projection suitable for direct transmission. Complete the media and story serializers before consuming their projections. Keep the existing Spindle path during the first shadow runs and verify a real atomic pointer replacement before enabling writes.

### Candidate integration points

- Source and intake ownership live in src/backend/runtime/controller.ts. It already checks intake epochs, the open view, and the active TurnKey. Use that ownership check when preparing a shadow record. Keep the legacy turn view authoritative during comparison.
- src/backend/runtime/storage.ts owns loadTurnRecord, saveTurnRecord and saveTurnRecordIfCurrent. Its retained-history merge preserves late sidecar completion. An additive evidence field needs explicit restore and merge handling so an image or sidecar save cannot erase it.
- saveTurnRecordIfCurrent rechecks before and after its awaited file write. A post-write freshness result does not undo an already-written record. Measure the host's pointer replacement behavior and serialize it with chat branch selection before making the experimental scene pointer authoritative.

Final beta.253 bun run verify passed status, 2,821 tests across 305 files, typecheck, build and bundle validation.

## Beta.254 saved-turn comparison

The [expanded specification](Lumiglyphics_Blueprint_v2.md) and [feature tracker](FEATURE-TRACKER.md) now govern roadmap acceptance. The saved-turn probe supports the F06 visible cast, F12 scene revisit and F20 no-leak foundations. It loads via loadTurnRecord with a user scope and intake check, builds a bounded single-turn comparison from existing scene starts and explicit presence deltas, and compares against the legacy reader at the requested paragraph. The only output is match, different or unavailable per the result contract. It performs no writes, automatic runtime invocation, logging or provider calls.

The synthetic library tests exercise the arrival, courtyard, rewind, visible cast versus an offstage speaker, missing and version 1/2 saved presentation, an unsupported future version, a stale swipe, an intake change during the read, and a cursor beyond the event cap. They inject location and cast mismatches without returning private names. Broader branch integration and the full ten-beat journey remain open.

Final beta.254 bun run verify passed status, 2,827 tests across 306 files, typecheck, build and bundle validation.

## Beta.255 saved-turn read-through

The reader-side adapter starts with the existing ready saved turn. It checks the exact TurnKey, paragraph count and intake guard, then loads only the published scene head requested by the caller. It follows validated parents, refuses incomplete or cyclic chains, rechecks the published pointer after I/O, and projects only evidence allowed for the selected audience and paragraph. Broken or unsupported records, stale scopes and storage read errors return no experimental view. Chains over 256 records fall back until checkpoint reads are implemented.

Fixture evidence covers a published sibling swipe, an old sibling request, a reader-only location suppressed from the visual projection, a revision change during the read even when the head ID is unchanged, a missing ancestor, a read error, and stale, unready or differently sized legacy turns. No saved-turn schema changed. This adapter is callable by offline and shadow code. Wiring a scoped host adapter, proving pointer replacement behavior, adding checkpoints and validating explicit provider and reader serializers remain open.

The installed Spindle type declarations expose scoped getJson, setJson and move operations. They do not specify compare-and-swap or rollback semantics for a failed replacement. Validate that guarantee against the actual host before wiring publication.

Final beta.255 bun run verify passed status, 2,830 tests across 306 files, typecheck, build and bundle validation.

## Beta.256 scoped archive reads

The existing saved-turn read-through now defaults to a Spindle reader for an isolated scene-intelligence archive. Paths contain fixed-length digests of chat and record IDs, and each read carries the same explicit user scope as the legacy turn. Missing files fall back with no migration. The archive reader exposes no write API and has no automatic reader or provider invocation.

The Spindle fixture checks separate users, legacy path aliases such as slash versus underscore-encoded names, absent or unsupported manifests, and a reader-only synthetic canary that appears after its beat and remains excluded from the visual view. The fixture exercises the installed SDK interface through a mock, while actual host path acceptance and atomic manifest publication still need host verification.

Final beta.256 bun run verify passed status, 2,834 tests across 307 files, typecheck, build and bundle validation.

## Beta.257 visual wardrobe payload

The saved-turn adapter can now produce a bounded local visual wardrobe payload. It selects the visual audience at read time, requires explicit visible presence and an approved shot roster, and returns only wardrobe layers for eligible subjects. IDs, inventory, arbitrary conditions and source metadata stay outside the payload. The focused fixture exercises a reader-only locket, a future jacket, an offstage guard and a visible actor outside the approved shot. The mocked Spindle fixture exercises the explicit saved-turn entry and cross-user denial.

This is a local serializer for F05, F06 and F20. Its ordinal slots describe the compact filtered list. A future provider integration must validate the mapping to trusted shot actors, sanitize wardrobe descriptions at the existing prompt boundary, apply final camera/occlusion eligibility, and test actual outbound payloads. There is no automatic invocation or provider dispatch.

Final beta.257 bun run verify passed status, 2,835 tests across 308 files, typecheck, build and bundle validation.
