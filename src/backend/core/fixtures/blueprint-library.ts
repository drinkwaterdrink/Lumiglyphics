export const libraryArrival = [
  "Rain taps the library's broken window. Aleister enters in his damp school uniform.",
  "Aleister takes off his blazer. He hands the sealed letter to Mira without opening it.",
  "The guard calls from the far side of the closed library door. Mira opens the market app on her phone.",
  "Outside in the courtyard, rain pools on the flagstones.",
] as const;

export const libraryReturn = "Back in the library, Aleister's shirt is still damp. The pane is still broken. Mira holds the unopened letter.";
export const libraryReturnThreadBear = libraryReturn + `

<scenecard>
<sc-scene><location>Library</location><mood>quiet</mood></sc-scene>
<sc-cast><sc-char><name>Aleister</name><attire>damp school shirt</attire><place>by the shelves</place></sc-char><sc-char><name>Mira</name><attire>school uniform</attire><doing>holding the sealed letter</doing></sc-char></sc-cast>
</scenecard>`;

export const arrivalSwipe = libraryArrival.map((paragraph, index) =>
  index === 1 ? "Aleister takes off his blazer and keeps the sealed letter in his bag." : paragraph,
);

export const expectedLibraryState = {
  transfer: {
    worn: "damp school shirt",
    letterHolder: "Mira",
    pane: "broken",
    offstage: ["guard"],
    letterRevealed: false,
  },
  swipe: {
    letterHolder: "Aleister",
    letterRevealed: false,
  },
} as const;
