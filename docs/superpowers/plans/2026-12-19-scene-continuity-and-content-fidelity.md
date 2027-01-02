# Scene Continuity, 3-Tier Content Fidelity & Filter Recovery Implementation Plan

> **For agentic workers:** Execute task-by-task with TDD tests and full verification before releasing `v0.2.82-beta.210`.

**Goal:** Persist per-character attire state and scene staging/posture across turns, add a 3-tier Content Fidelity setting (`standard` / `edge-safe` / `unfiltered`), and provide one-click on-demand **"Soften wording & retry"** recovery for content-filtered image generations.

**Architecture:** Optional `attireStates` and `stagingState` fields live on `SceneState` (branch/swipe/rewind-safe, zero extra calls on normal turns). A focused `src/shared/content-fidelity.ts` module handles narrative undress inference, editorial Edge-Safe prompt compilation, reference outfit decoupling, and filter-error classification, wired cleanly into `planner.ts`, `visual-brief.ts`, `helpers.ts`, `model-prompt-compiler.ts`, `prompt-rewrite.ts`, `images.ts`, `studio.ts`, and `panel.ts`.

**Tech Stack:** TypeScript, Bun, Zod, framework-free Shadow DOM frontend, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-19-scene-continuity-and-content-fidelity-design.md`

## Tasks
- [x] Task 1: Create `src/shared/content-fidelity.ts` and `src/shared/content-fidelity.test.ts`
- [ ] Task 2: Wire `contentFidelityMode` into `config.ts`, `routes.ts`, `transfer.ts`, `panel.ts`, `images.ts`, and `attireStates`/`stagingState` into `contracts.ts`
- [ ] Task 3: Wire persistent `attireStates` and `stagingState` into `planner.ts`, `visual-brief.ts`, `helpers.ts`, and `model-prompt-compiler.ts`
- [ ] Task 4: Wire on-demand **"Soften wording & retry"** filter recovery into `protocol.ts`, `prompt-rewrite.ts`, `images.ts`, and `studio.ts`
- [ ] Task 5: Add end-to-end continuity/fidelity/filter-recovery tests, bump to `v0.2.82-beta.210`, run full verification & browser suites, and push to `Testing-(Antigravity)`
