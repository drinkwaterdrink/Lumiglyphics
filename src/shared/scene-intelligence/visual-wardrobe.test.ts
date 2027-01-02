import { expect, test } from "bun:test";
import { projectScene } from "./replay.js";
import { SceneTurnSchema, type SceneChange, type SceneAudience } from "./schema.js";
import { selectVisualWardrobe } from "./visual-wardrobe.js";

const turn = { chatId: "library", assistantMessageId: "arrival", sourceFingerprint: "library-arrival", swipeId: 0, revision: 0 };
const beat = (paragraphIndex: number) => ({
  ancestryId: "library-arrival", turn, sceneId: "library", beatId: "beat-" + paragraphIndex, paragraphIndex,
});

function event(id: string, change: SceneChange, audience: SceneAudience[] = ["visual"], reveal = false) {
  return {
    id, change,
    evidence: {
      id, at: beat(0), source: "prose", certainty: "confirmed", time: "present", audience,
      ...(reveal ? { revealAt: beat(1) } : {}),
    },
  };
}

test("only approved visible actors and revealed wardrobe reach the visual payload", () => {
  const record = SceneTurnSchema.parse({
    version: 1, id: "library-arrival", parentId: null, paragraphCount: 2, turn,
    events: [
      event("person", { op: "presence", actor: "Aleister", status: "visible" }),
      event("offstage", { op: "presence", actor: "guard", status: "nearby" }),
      event("other", { op: "presence", actor: "unframed", status: "visible" }),
      event("shirt", { op: "wear", actor: "Aleister", layer: "shirt", garment: "white shirt" }),
      event("later", { op: "wear", actor: "Aleister", layer: "jacket", garment: "FUTURE_BLUE_JACKET" }, ["visual"], true),
      event("private", { op: "wear", actor: "Aleister", layer: "neck", garment: "READER_ONLY_LOCKET" }, ["reader"]),
      event("guard-coat", { op: "wear", actor: "guard", layer: "jacket", garment: "OFFSTAGE_GUARD_COAT" }),
      event("unframed-coat", { op: "wear", actor: "unframed", layer: "jacket", garment: "OUTSIDE_SHOT_COAT" }),
      event("condition", { op: "condition", entity: "Aleister", key: "identity", value: "NON_WARDROBE_CANARY" }),
    ],
  });
  const records = new Map([[record.id, record]]);
  const approved = ["guard", "Aleister", "Aleister", "unknown"];
  const early = selectVisualWardrobe(projectScene(records, beat(0), "visual")!, approved);
  expect(early).toEqual({ subjects: [{ slot: 1, wardrobe: [{ layer: "shirt", garment: "white shirt" }] }] });
  const later = selectVisualWardrobe(projectScene(records, beat(1), "visual")!, approved);
  expect(later).toEqual({
    subjects: [{ slot: 1, wardrobe: [
      { layer: "shirt", garment: "white shirt" },
      { layer: "jacket", garment: "FUTURE_BLUE_JACKET" },
    ] }],
  });
  expect(selectVisualWardrobe(projectScene(records, beat(1), "reader")!, approved)).toBeNull();
});
