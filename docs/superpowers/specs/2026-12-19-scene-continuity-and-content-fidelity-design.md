# Design: Stateful Scene Continuity, 3-Tier Content Fidelity & Filter Recovery

**Date:** 2026-12-19  
**Branch:** `Testing-(Antigravity)`  
**Target Version:** `0.2.82-beta.210`

## 1. Intent & Why
Generated images currently drift away from the story in two recurring ways:
1. Characters who remove clothing or enter semi-adult/intimate beats get snapped back into their full `signatureOutfit` or generic `"everyday clothing"`, or trip conservative provider safety filters and waste credits.
2. Multi-character scenes (e.g. two people sitting side-by-side on a couch) abruptly revert to a generic solo standing portrait on dialogue follow-ups.

The goal is faithful, dynamic visual storytelling that persists clothing and posture changes across turns while minimizing false-positive refusals on conservative models.

## 2. Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Persist per-character clothing state (`dressed`, `partially_undressed`, `undressed`, `sleepwear_towel`) and `removedItems` across turns, swipes, and rewinds.
  - Persist scene `stagingState` (`anchorFurniture`, `proximity`, per-character `postures`) so dynamic camera cuts (`two-shot` ↔ `over-the-shoulder` ↔ `dramatic-closeup`) preserve seated/reclining posture instead of snapping to standing portraits.
  - Provide a 3-tier **Content Fidelity** setting (`standard`, `edge-safe`, `unfiltered`) with a researched Edge-Safe editorial compiler.
  - Provide an on-demand **"Soften wording & retry"** recovery action in Artwork Studio when a provider refuses an image for content/safety reasons.
- **Non-Goals:**
  - No jailbreaking or bypassing provider terms of service; `edge-safe` uses legitimate editorial photography, chiaroscuro lighting, and textile drapery techniques to prevent false-positive refusals.
  - No extra LLM calls on normal turns (state tracking rides inside the existing single planner pass).
- **Anti-Goals:**
  - Never silently overwrite an explicit user lock (`lockActiveWardrobe`) or manual Studio prompt edit.
  - Never leak clothing or posture state across branches, swipes, or rewound turns.

## 3. Approaches Considered
1. **Prompt & Regex Patch Only:** Expand undressed keywords and add static wording swaps. Rejected because multi-turn dialogue drifts back without persistent state.
2. **Stateful Scene Continuity + 3-Tier Content Fidelity + On-Demand Filter Recovery (Chosen):** Structured `attireStates` & `stagingState` on `SceneState` (0 extra calls normally), posture-locked dynamic cuts, model-aware Edge-Safe compilation, and on-demand LLM softening only when a picture is actually filtered.
3. **Always-On Second LLM Rewriter Pass:** Extra LLM call on every intimate turn. Rejected due to latency and recurring token cost.
