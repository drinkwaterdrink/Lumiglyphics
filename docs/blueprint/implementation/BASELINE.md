# Beta.249 baseline

- Blueprint pin 8a89a01191d5b5bc48132276dff251192e7e49bf, beta.248 on Testing-(Antigravity).
- Baseline 60f71699923dd027957113907e90bd1a616c005e, beta.249 on Testing-(Codex). Local and GitHub SHA matched. The dedicated worktree was clean before the audit.
- Git diff from the blueprint pin contains 12 files. The sole runtime source change is Character Folio tab captions rendered via textContent. The rest is version metadata, regenerated frontend bundle and status table, and bootstrap, speech, gallery, settings and reader test changes. Config shape, settings pages, protocol, storage, planner and parser have no source diff.
- Bun 1.3.14, Node 22.19.0. Declared TypeScript 7.0.2, Playwright 1.63.0, Zod 4.5.4, Spindle types 0.6.23. Manifest minimum Lumiverse 1.1.6.
- Manifest permissions are app_manipulation, generation, interceptor, cors_proxy, chat_mutation, image_gen, images, chats, characters, personas and world_books. Requested capability is base64_decode. Entries are dist/backend.js (2.22 MB) and dist/frontend.js (2.60 MB) as reported by build.
- The CSV covers all 143 entries in the current typed field map. 142 preserve key, value, type and scope. rpgMode requires retaining legacy read and export. This is top-level parity only.

## Existing owners

| Data or behavior | Code/storage |
| --- | --- |
| Settings and imports | config.ts and backend/runtime/storage.ts. Per-user config.json. Settings panel and transfer.ts own editing and export. |
| Saved turn and reading progress | storage.ts. turns/{chat}/{message}/{swipe}.json, chats/{chat}/state.json and reading-position.json. Controller owns active ancestry and intake epochs. |
| Character state | storage.ts. character-appearance.json, character-appearance-migrated.json, per-chat visual-state.json, characters.json and character-registry.json. |
| Presentation rules | storage.ts. presentation-rules.json at user and chat scope. Legacy fallback remains in place. |
| Document art | document-art.ts. Per-chat document-art.json. |
| Generation | planner.ts, narrative-director.ts, framing-director.ts, presentation-rules.ts and images.ts. Keep image dispatch authority with existing handlers. |
| Tracking and presets | story-dna-harvester.ts, preset-telemetry.ts, preset-macros.ts. ThreadBear, Vexa and plain prose can enter through the existing parser. Presence on a preset card is evidence, not proof of host hook ordering. |
| Audio and games | audio-engine.ts and ambient-synth.ts own reader playback. RPG data and authored choices have separate runtime paths. |

## Verification

- bun run verify exited 0 on beta.249. Status table, 2,814 tests across 302 files, typecheck, build and bundle verification all passed.
- Browser tests passed for settings, settings-workspace, embedded-settings, settings-resilience, mobile-reader, host-lifecycle, reader-timeline, history-races, cast-workspace, dossiers, game-moves, scene-interactions, music-policies, effect-policies, speech and text-effects. Run each with bun run test:<name>.
- Existing failures: image-inspector and image-retry-queue could not locate the prompt actions disclosure. artwork-corrections could not locate “Subject & Cast Repair”. documents could not locate “About sealed letter”. These failures need reproduction and triage before relying on those suites as phase gates. A missing locator alone does not establish a product regression.
- Settings screenshots from Chromium are preserved locally under .cache/blueprint-baseline. Reproduce with bun run test:settings-workspace. The suite generates mobile home, mobile and desktop image settings, and light theme captures. Browser and verification logs are in the same cache folder.
- bun test --isolate blueprint-library passed 2 tests offline. The fixture plays plain prose, a sibling swipe and an XML return through the current parser. Persisted cross-branch transfer, wardrobe and reveal semantics are future reducer acceptance checks.
- Paid calls made during this audit: zero. Cost baseline covers local and mocked execution. Actual usage, permissions and runtime quotas on Lumiverse, real preset import, device accessibility and network failure are open. The supplied preset exports are reference inputs. Synthetic compatibility samples deliberately carry no preset prompt instructions.

## Follow-ups from the specification

Recheck active cast selection before the macro cap and distinguish the revealed reader scene from the confirmed story scene before replacing first-scene lookups. Inventory harvest call sites and prove idempotence against a replayed turn. Establish the installed host's hook ordering, permission denial and quotas before adding automatic context injection. Keep saved artwork, Scene rehearsal, legacy games and campaign exports accessible during navigation changes.

## Beta.252 follow-up

The four failures above describe the original beta.249 run. The beta.252 navigation checkpoint restores the masked Artwork Studio controls and updates older fixture paths. The document suite now enters through beat document chips. See the [navigation verification](NAVIGATION.md) for the latest result. This follow-up does not change the pinned baseline evidence.
