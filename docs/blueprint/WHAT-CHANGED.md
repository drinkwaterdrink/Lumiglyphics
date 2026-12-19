# What changed in Lumiglyphics

## What you will notice

- **The extension directs the picture.** It reads the current story beat, picks a shot, and uses recent shots to avoid repeating the same framing. It can focus on one person, show several people interacting, zoom in on an object, or show a room with nobody in it. Turning Director AI off keeps the existing manual controls available.
- **Characters carry their history into the picture.** A familiar person keeps their hair and other recognizable traits. Their coat, sleeves, held objects, and temporary marks can change as the story changes. A picture can show what was true halfway through a paragraph, even if something else happens at the end. Identity and outfit locks are separate.
- **Characters have jobs inside a shot.** In a Klein shoulder shot, the nearby person can be an out-of-focus silhouette. The person being looked at gets the sharp face. Before sending the request, the extension checks that the required visible people still have their own details and outfits. A letter mentioning someone does not automatically make that person appear.
- **You can adjust the cast from Artwork.** Pick people by name, including from the searchable list. The draft updates, with a comparison and undo. The selected people get their own descriptions and references. Removing the original lead frees their reference slot. A different outfit can stop the old clothing reference from being attached.
- **Your style follows the pictures.** A style has an opening and an ending. Both can intentionally contain the same words. The compiler tracks a prefix already inserted by Klein and avoids inserting it again. Ideogram keeps a structured request and gets one automatic placement for each configured slot. Rewrites protect existing literal style, pinned details and the identity details that can be validated.
- **Artwork has separate editing and generation steps.** Enter a direction such as “cool light, preserve both people” and prepare a draft. Automatic Rewrite and local Fit have their own jobs. Reset to Director clears quick adjustments for the current draft. You can compare the new text with the original, restore a saved version, cancel a rewrite, or retry it. Image approval is a separate action.
- **You can see what happened.** The inspector compares two picture records using bounded fields and hides private payload data. Missing or unreadable character material, warnings, held previews and provider errors have distinct messages.
- **The controls work better on a small screen.** Mobile Artwork actions, keyboard entry, scrolling, repeated taps, closing and reopening the panel, and rotation got browser coverage. The speech dock was adjusted to avoid overlapping controls.

## Reliability and behind-the-scenes changes

- Merged both testing histories into Testing-(Codex). Conflict resolutions kept session cleanup, fork and interceptor handling, storage locking, scoped caches, cast recovery, reader actions, settings indicators, build integration and CI coverage.
- Kept picture drafts and async work tied to the right chat, swipe, message, picture and revision. A late response cannot take over another view. Forks rebase selections and restore known swipe state. When a saved story history identifies an earlier edit, the reader replans the latest reply, keeps image history, and holds replacement artwork for review. This includes edits to macro text. An older save can still keep its pictures when the extension finds no evidence of a change. Concurrent identical document pictures use one image job and stale requests cannot write to a newer turn.
- Added capability-based cancellation for streaming image adapters, with local handling for late nonstreaming responses. An external provider can still finish a request it already accepted.
- Routed standalone reader effects through the ordinary planner. Speech and lore can share background scheduling. Inline effect tags stay out of visual text and do not shift a matched evidence span.
- Bounded history work for World Lens and prompt work for large casts. The benchmark used one planner call with 692 positive characters both before and after. Local timing samples varied. Production latency and cache rates remain unmeasured.
- Updated build version, manifests, root README, bundles and evidence at versioned checkpoints. No destructive storage migration. The document cache key changed, so a previously generated image can miss the newer cache.

The first-parent Git history and [implementation evidence](README.md) provide the per-commit inventory, rollback instructions, test results, open limits, and screenshots.

## Features carried in from the two testing histories

- **Reader and storytelling** — illustrated Previously On recap, revealed clue summaries, location-aware choices, document actions such as Show to character, partial cast placeholders, portrait status and alias matching.
- **Director and information controls** — opt-in pre-turn narrative direction and its sticky note, limited information by viewpoint, dramatic irony, toggleable AI framing, dedicated planner prompts, NovelAI prompt support and model-specific composition fixes.
- **Sound and presentation** — commute mode with hands-free speech, separate alias voices, saved TTS speed, scoped sound, generated foley fallback, ambient sound under music, unified atmosphere and camera parallax.
- **Artwork and settings** — rebuilt Studio and lightbox, desktop split view, mobile safe areas, touch targets, focus return, landscape keyboard behavior, reduced motion, clearer autosave and History search. Removed unused World Clocks, Branch Chronicle, Scene Rehearsal and the old Workspace hub as part of the imported cleanup.
- **Performance and stability** — smaller CSS, lazy drawer mounting, canceled timers, session disposal, shared storage locking, narrower cache reuse, Generate fresh, source and fallback badges, a smaller tracker parser, reduced relay image size and more lifecycle and browser coverage.

These bullets summarize the merged changes by feature. Git retains both parent histories for the exact implementation inventory.
