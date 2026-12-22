import { describe, expect, test } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { DEFAULT_CONFIG } from "../../config.js";
import { prepareNarrative } from "../core/paragraphs.js";
import { planTurn } from "./planner.js";
import { emptySingleCharacter } from "../core/visual-state.js";
import {
  PRESET_MACRO_NAMES,
  PRESET_SYNERGY_AUTHOR_GUIDE,
  formatCastDnaMacro,
  formatSceneWardrobeMacro,
  registerPresetSynergyMacros,
  syncPresetSynergyMacros,
} from "./preset-macros.js";

describe("Phase 4: Bidirectional Preset Macros, Authoring Kit & <director_cue>", () => {
  test("registers, updates, and disposes Lumiglyphics preset macros safely", () => {
    const registered: string[] = [];
    const unregistered: string[] = [];
    const values = new Map<string, string>();
    const spindle = {
      registerMacro(def: { name: string }) {
        registered.push(def.name);
      },
      unregisterMacro(name: string) {
        unregistered.push(name);
      },
      updateMacroValue(name: string, value: string) {
        values.set(name, value);
      },
    } as unknown as SpindleAPI;

    const dispose = registerPresetSynergyMacros(spindle);
    expect(registered).toEqual([
      PRESET_MACRO_NAMES.castDna,
      PRESET_MACRO_NAMES.sceneWardrobe,
      PRESET_MACRO_NAMES.authorGuide,
    ]);
    expect(values.get(PRESET_MACRO_NAMES.authorGuide)).toBe(PRESET_SYNERGY_AUTHOR_GUIDE);

    syncPresetSynergyMacros(spindle, {
      dnaLibrary: {
        version: 1,
        characters: {
          valentina: {
            id: "valentina",
            name: "Valentina Vasconcelos",
            aliases: [],
            locked: true,
            hair: "espresso brown waves",
            eyes: "gold-flecked amber",
            activeOutfit: "burgundy-and-cream wrap dress",
            lastUpdated: Date.now(),
          } as any,
        },
      },
    });
    expect(values.get(PRESET_MACRO_NAMES.castDna)).toContain("Valentina Vasconcelos [Locked]");
    expect(values.get(PRESET_MACRO_NAMES.castDna)).toContain("burgundy-and-cream wrap dress");

    dispose();
    expect(unregistered).toEqual(registered);
  });

  test("formatCastDnaMacro and formatSceneWardrobeMacro emit compact prompt summaries", () => {
    expect(formatCastDnaMacro(null)).toBe("");
    const wardrobe = formatSceneWardrobeMacro({
      sceneId: "s1",
      revision: 1,
      startParagraph: 0,
      location: "Suite 4",
      environment: {
        location: "Suite 4",
        description: "Rainy stone window sill",
        lighting: "overcast",
        persistentElements: [],
      },
      cast: ["Valentina Vasconcelos"],
      character: "Valentina Vasconcelos",
      attire: "wrap dress",
      attireStates: {
        "Valentina Vasconcelos": { summary: "burgundy-and-cream wrap dress", mode: "dressed", updatedAtParagraph: 0 },
      },
      stagingState: {
        anchorFurniture: "west window sill",
        proximity: "close",
        postures: { "Valentina Vasconcelos": "seated sideways" },
      },
      continuity: [],
      basePrompt: "",
      identityPrompt: null,
      cameraLock: "fixed",
      compositionLock: "medium",
      activeAssetId: null,
      priorSceneId: null,
    } as any);
    expect(wardrobe).toContain("Stage anchor: west window sill (close)");
    expect(wardrobe).toContain("Valentina Vasconcelos: burgundy-and-cream wrap dress (seated sideways)");
  });

  test("<director_cue> is stripped from prose and honored for shot template & sfx at zero extra LLM cost", async () => {
    const raw = `<prose>
<director_cue shot="dramatic-closeup" mood="warm_amber" sfx="door_creak" />
Valentina lowers her gaze to the brass disc in your palm.
</prose>`;
    const prepared = prepareNarrative(raw);
    expect(prepared.paragraphs.map((p) => p.text)).toEqual([
      "Valentina lowers her gaze to the brass disc in your palm.",
    ]);
    expect(prepared.directorCues).toEqual([
      { paragraphIndex: 0, shot: "dramatic-closeup", mood: "warm_amber", sfx: "door_creak" },
    ]);

    const spindle = {
      log: { info() {}, warn() {}, error() {}, debug() {} },
      chat: { getMessages: async () => [] },
    } as unknown as SpindleAPI;
    const result = await planTurn(spindle, {
      chatId: "c-cue",
      content: raw,
      message: { id: "m1", name: "Valentina Vasconcelos", content: raw, is_user: false, swipe_id: 0 } as any,
      recentMessages: [],
      previousScene: null,
      previousContinuity: null,
      singleCharacter: {
        ...emptySingleCharacter(),
        protagonist: { name: "Valentina Vasconcelos", tags: ["espresso brown hair"] },
        environment: "Suite 4",
      },
      characterAppearance: { "Valentina Vasconcelos": "espresso brown hair" },
      config: {
        ...DEFAULT_CONFIG,
        generateImages: true,
        parserConnectionId: null,
        narrativeDirectorEnabled: false,
        imageFramingDirector: false,
        dynamicImageTemplates: true,
      },
    });
    expect(result.plan.visualCues[0]?.imageTemplate?.id).toBe("dramatic-closeup");
    expect(result.plan.visualCues[0]?.sfx).toBe("door_creak");
  });
});
