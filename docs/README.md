# Lumiglyphics documentation index

Start here. Each row says what a document is for and whether it is current.

## Current sources of truth

| Document | Purpose |
|---|---|
| [../README.md](../README.md) | Current user-facing overview, setup, and release notes. |
| [STATUS-TABLE.md](STATUS-TABLE.md) | Live counts generated from the code (version, presets, test files). Regenerate with `bun run status:generate`; CI checks it. |
| [../spindle.json](../spindle.json) | Authoritative extension manifest, version, and declared permissions. |
| [review-evidence/build-verification.json](review-evidence/build-verification.json) | Latest generated bundle and static-pattern verification evidence. |
| [ROADMAP.md](ROADMAP.md) | Unfinished work and forward direction. |
| [2026-10-30-audit-and-improvement-ideas.md](2026-10-30-audit-and-improvement-ideas.md) | Latest audit, with the suggestions and what has been done since. |
| [2026-10-24-exhaustive-architecture-audit.md](2026-10-24-exhaustive-architecture-audit.md) | Architecture audit (F1–F16). Still the reference for the open F-items. |

## Historical (kept for context; do not treat as current status)

- [../STATUS.md](../STATUS.md): beta.93 / beta.74 hand-written status snapshot. Kept for historical context; use `../README.md` and `STATUS-TABLE.md` instead.
- [../ARCHITECTURE.md](../ARCHITECTURE.md): early Cue — Living Novel architecture note from the original staging prototype. Kept for historical context and credit.
- `2026-10-13-*`: early audit and feature catalogue.
- `2026-10-24-beta72-deep-audit.md`, `2026-10-24-product-ux-roadmap.md`, `2026-10-24-reader-first-redesign.md`, `2026-10-24-roleplay-mechanics-and-polish.md`: plans and audits from that release line.
- `IMPLEMENTATION_STATUS.md`: a 2026-10-13 snapshot.
- `superpowers/`: planning notes.

When a dated document and a current source disagree, trust the current source and the code.
