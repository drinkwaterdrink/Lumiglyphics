import { expect, test } from "bun:test";
import { prepareNarrative } from "./paragraphs.js";
import {
  arrivalSwipe,
  expectedLibraryState,
  libraryArrival,
  libraryReturn,
  libraryReturnThreadBear,
} from "./fixtures/blueprint-library.js";

test("library baseline keeps plain prose readable across a cut and on a sibling swipe", () => {
  const original = prepareNarrative(libraryArrival.join("\n\n"));
  const swipe = prepareNarrative(arrivalSwipe.join("\n\n"));

  expect(original.paragraphs.map(({ text }) => text)).toEqual([...libraryArrival]);
  expect(swipe.paragraphs.map(({ text }) => text)).toEqual(arrivalSwipe);
  expect(original.paragraphs[1]?.text).toContain("hands the sealed letter to " + expectedLibraryState.transfer.letterHolder);
  expect(swipe.paragraphs[1]?.text).toContain(expectedLibraryState.swipe.letterHolder + " takes off his blazer and keeps the sealed letter");
  expect(original.presetTelemetry).toBeUndefined();
});

test("ThreadBear return leaves reader prose intact and reports only the visible cast", () => {
  const plain = prepareNarrative(libraryReturn);
  const structured = prepareNarrative(libraryReturnThreadBear);
  expect(structured.paragraphs).toEqual(plain.paragraphs);
  expect(structured.detectedSceneMetadata?.location).toBe("Library");
  expect(structured.presetTelemetry?.onSceneCharacters.map(({ name }) => name)).toEqual(["Aleister", "Mira"]);
  expect(structured.presetTelemetry?.attireStates.Aleister?.summary).toBe(expectedLibraryState.transfer.worn);
});
