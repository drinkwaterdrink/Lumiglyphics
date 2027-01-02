import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { normalizeConfig } from "../../config.js";
import { prepareNarrative } from "../core/paragraphs.js";
import { extractPresetTelemetry } from "../core/preset-telemetry.js";
import { buildVisualBrief } from "./visual-brief.js";
import { ContinuityStateSchema, SceneStateSchema, VisualCueSchema } from "../../shared/contracts.js";
import { BUILTIN_IMAGE_TEMPLATES } from "../../shared/image-templates.js";
import { createEmptyCharacterDNA } from "../../shared/character-dna.js";
import { StoryDNASetSchema } from "../../shared/story-dna.js";
import { FakeDocument, FakeEvent, FakeNode, installFakeDocument } from "../../frontend/stage/stage-test-dom.js";
import { VnStage } from "../../frontend/stage/vn-stage.js";

describe("Vexa-Inspired Feature Suite (#1 Atlas, #2 Subtext, #3 Matrix/Dam, #4 Conditions, #5 Chekhov & Meanwhile)", () => {
  test("config normalizes all 6 new feature toggles and defaults them to true while keeping legacy relationshipTrackerEnabled false", () => {
    const def = normalizeConfig({});
    expect(def.atlasMiniMapEnabled).toBe(true);
    expect(def.subtextDirectionEnabled).toBe(true);
    expect(def.liveRelationshipMatrixEnabled).toBe(true);
    expect(def.transientConditionsEnabled).toBe(true);
    expect(def.chekhovPropsEnabled).toBe(true);
    expect(def.meanwhileCutawaysEnabled).toBe(true);
    expect(def.relationshipTrackerEnabled).toBe(false);

    const off = normalizeConfig({
      atlasMiniMapEnabled: false,
      subtextDirectionEnabled: false,
      liveRelationshipMatrixEnabled: false,
      transientConditionsEnabled: false,
      chekhovPropsEnabled: false,
      meanwhileCutawaysEnabled: false,
    });
    expect(off.atlasMiniMapEnabled).toBe(false);
    expect(off.subtextDirectionEnabled).toBe(false);
    expect(off.liveRelationshipMatrixEnabled).toBe(false);
    expect(off.transientConditionsEnabled).toBe(false);
    expect(off.chekhovPropsEnabled).toBe(false);
    expect(off.meanwhileCutawaysEnabled).toBe(false);
  });

  test("extracts Atlas floorplan, Poker-Face vs TFDY micro-expressions, Aether Matrix + Dam, physical conditions, and visual-only Chekhov props", () => {
    const raw = `Mara steps beside the wooden table, rain dripping from her wet black hair. [[periwinkle:bite]]"Don't touch that brass key."[[/periwinkle:bite]]

[[vexa_meanwhile]]
[[vexa_cutaway kind="Character" subject="Zoya" location="Sparring Hall"]]Zoya wraps fresh tape around her wrists as the noon bell echoes.[[/vexa_cutaway]]
[[/vexa_meanwhile]]

<!-- GFX_START -->
[[internal_states]]
[[state:world]]
  [[ct]]4[[/ct]]
  [[loc]]Harbor Safe House - Study[[/loc]]
  [[time]]9:10 PM[[/time]]
  [[weather]]Rain, 50°F[[/weather]]
  [[room]]Wood-paneled study 15x10x4m[[/room]]
  [[user_pos]][4,5][[/user_pos]]
  [[pacing]]SLOW[[/pacing]]
[[/state:world]]
[[state:onscreen]]
  [[ent_on]]
    [[name]]Mara[[/name]]
    [[parrott]]ParrotEmotion:Love→Lust→Desire | High[[/parrott]]
    [[residualMood]]res:guarded | user | 2[[/residualMood]]
    [[tfdy]]T4↑ F0 D1 Y3↑ | IW0[[/tfdy]]
    [[salience]]sal:9[[/salience]]
    [[clothes]]Damp navy coat over black sweater[[/clothes]]
    [[pose]]Standing beside wooden table[[/pose]]
  [[/ent_on]]
[[/state:onscreen]]
[[state:offscreen_agendas]]
  [[ent_off]]
    [[name]]Secret Assassin[[/name]]
    [[agenda]]Planting a trap in the cellar[[/agenda]]
  [[/ent_off]]
[[/state:offscreen_agendas]]
[[state:locations]]
  [[map_index]]
    [[active_map_id]]safehouse[[/active_map_id]]
    [[active_level]]0[[/active_level]]
    [[map]]
      [[id]]safehouse[[/id]]
      [[name]]Harbor Safe House[[/name]]
      [[level]][[z]]0[[/z]][[name]]Ground Floor[[/name]][[/level]]
      [[level]][[z]]1[[/z]][[name]]Upper Loft[[/name]][[/level]]
    [[/map]]
  [[/map_index]]
  [[loc_rend]]
    [[id]]study[[/id]]
    [[map_id]]safehouse[[/map_id]]
    [[name]]Study[[/name]]
    [[dim]]15x10x4m[[/dim]]
    [[bbox]][0,0,15,10][[/bbox]]
    [[grid]][0,0,0][[/grid]]
    [[features]]oak desk [3,4], fireplace [0,5][[/features]]
    [[adj]]E:hall[[/adj]]
    [[occupants]]Mara [6,5][[/occupants]]
    [[exits]]E:hall [15,5][[/exits]]
  [[/loc_rend]]
  [[loc_rend]]
    [[id]]hall[[/id]]
    [[map_id]]safehouse[[/map_id]]
    [[name]]Entry Hall[[/name]]
    [[dim]]10x10x4m[[/dim]]
    [[bbox]][15,0,25,10][[/bbox]]
    [[grid]][15,0,0][[/grid]]
    [[features]]coat rack [17,2][[/features]]
    [[adj]]W:study[[/adj]]
    [[occupants]]∅[[/occupants]]
    [[exits]]W:study [15,5][[/exits]]
  [[/loc_rend]]
[[/state:locations]]
[[state:pair]]
  [[pair]]
    [[names]]Mara↔Aleister[[/names]]
    [[mode]]mode:slow-burn[[/mode]]
    [[dam]]E:s L:s Gate:longing[[/dam]]
    [[matrix]]🌶️[12,2] 🎲[0,1] 🤝[14,2] 🛠️[8,1] 🏠[0,1] 🕊️[0,1] 😠[0,1] 🥊[6,1] ❄️[0,1] 🪨[0,1] 🌫️[0,1] 🐍[0,1][[/matrix]]
    [[wall]]wall:🌶️-❄️[[/wall]]
    [[expect]]Expects him to keep her sister's secret[[/expect]]
    [[bound]]Never lie about the syndicate[[/bound]]
  [[/pair]]
[[/state:pair]]
[[state:dam]]
  [[ent_dam]]
    [[pair]]Mara→Aleister[[/pair]]
    [[sluice]]E:sealed L:sealed[[/sluice]]
    [[filters]]Soc:c(crack) Val:h Comp:r Rel:c(strain)[[/filters]]
    [[misc]]clash:y | T:no[[/misc]]
    [[intent]]intent:Hide how much his arrival relieved her[[/intent]]
  [[/ent_dam]]
[[/state:dam]]
[[state:chekhov]]
  [[chamber]]
    [[bullet]]Tarnished brass key resting on the oak mantelpiece | w2 age1[[/bullet]]
    [[bullet]]Syndicate forged the 1984 archive manifest before midnight | w3 age2[[/bullet]]
  [[/chamber]]
[[/state:chekhov]]
[[state:inv]]
  [[inv]]Pocket lighter[[/inv]]
  [[status]]Stage 2 (Drunk), slurred speech, bandaged wrist[[/status]]
[[/state:inv]]
[[/internal_states]]
<!-- GFX_END -->`;

    const prepared = prepareNarrative(raw);
    const t = prepared.presetTelemetry!;
    expect(t).toBeDefined();

    // #1 Atlas Floorplan
    expect(t.atlasMap).toBeDefined();
    expect(t.atlasMap!.id).toBe("safehouse");
    expect(t.atlasMap!.activeRoomId).toBe("study");
    expect(t.atlasMap!.userPos).toEqual([4, 5]);
    expect(t.atlasMap!.rooms).toHaveLength(2);
    expect(t.atlasMap!.rooms[0]!.exits[0]).toMatchObject({ direction: "E", targetId: "hall", x: 15, y: 5 });

    // #2 Subtext Micro-Expression (T4 + IW0 = warm inside, frostbound poker-face outside!) & Zero-LLM SpeechDirection
    expect(t.microExpressions?.["Mara"]).toContain("frostbound poker-face");
    expect(prepared.presetSpeechDirections).toEqual([
      { paragraphIndex: 1, anchor: "Don't touch that brass key.", event: "bitterly", position: "before" },
    ]);

    // #3 Live Relationship Matrix + Emotional Dam
    const maraRel = t.relationshipUpdates?.find((r) => r.fromCharacter === "Mara" && r.targetCharacter === "Aleister");
    expect(maraRel).toBeDefined();
    expect(maraRel!.sluiceState).toBe("cracking");
    expect(maraRel!.axesSummary).toContain("Philia Lv2");
    expect(maraRel!.axesSummary).toContain("Eros Lv2");
    expect(maraRel!.unspoken).toContain("keep her sister's secret");
    expect(maraRel!.obstacle).toContain("Never lie about the syndicate");
    expect(t.relationshipSpacingHint).toContain("charged close proximity");

    // #4 Physical Conditions (NPC wet hair + User drunk flush & bandage)
    expect(t.transientConditions?.["Mara"]).toContain("rain-soaked hair and damp glistening skin");
    expect(t.transientConditions?.["__user__"]).toContain("warm alcohol-flushed cheeks and heavy-lidded glassy eyes");
    expect(t.transientConditions?.["__user__"]).toContain("visible white bandage dressing");

    // #5a Chekhov Props (keeps physical brass key, drops abstract 1984 manifest conspiracy!)
    expect(t.chekhovProps).toEqual(["Tarnished brass key resting on the oak mantelpiece"]);

    // #5b Meanwhile Cutaways (captures public vexa_meanwhile, NEVER leaks Secret Assassin from offscreen_agendas!)
    expect(prepared.meanwhileCutaways).toEqual([
      {
        kind: "Character",
        subject: "Zoya",
        location: "Sparring Hall",
        text: "Zoya wraps fresh tape around her wrists as the noon bell echoes.",
      },
    ]);
    expect(JSON.stringify(prepared.meanwhileCutaways)).not.toContain("Secret Assassin");
  });

  test("extractPresetTelemetry syncs Vexa Chekhov chamber, locked, and fired bullets into threadUpdates", () => {
    const raw = `She unlocks the drawer.
<!-- GFX_START -->
[[internal_states]]
[[state:chekhov]]
  [[chamber]]
    [[bullet]]Tarnished brass key on the oak sill | w2 age1[[/bullet]]
  [[/chamber]]
  [[locked]]
    [[bullet]]Sealed red wax envelope | w3 age2 [C:Valentina][[/bullet]]
  [[/locked]]
  [[fired]]
    [[bullet]]Broken window latch | w1 age4[[/bullet]]
  [[/fired]]
[[/state:chekhov]]
[[/internal_states]]
<!-- GFX_END -->`;

    const prepared = prepareNarrative(raw);
    expect(prepared.presetTelemetry?.threadUpdates).toEqual([
      { title: "Tarnished brass key on the oak sill", action: "open" },
      { title: "Sealed red wax envelope", action: "open" },
      { title: "Broken window latch", action: "resolve" },
    ]);
  });

  test("config normalizes the 4 new synergy toggles and extractPresetTelemetry parses arc, weather/lighting, acoustics, and inventory", () => {
    const def = normalizeConfig({});
    expect(def.arcPacingSynergyEnabled).toBe(true);
    expect(def.worldWeatherLightingSynergyEnabled).toBe(true);
    expect(def.spatialAcousticsSynergyEnabled).toBe(true);
    expect(def.stageInventoryPillEnabled).toBe(true);

    const off = normalizeConfig({
      arcPacingSynergyEnabled: false,
      worldWeatherLightingSynergyEnabled: false,
      spatialAcousticsSynergyEnabled: false,
      stageInventoryPillEnabled: false,
    });
    expect(off.arcPacingSynergyEnabled).toBe(false);
    expect(off.worldWeatherLightingSynergyEnabled).toBe(false);
    expect(off.spatialAcousticsSynergyEnabled).toBe(false);
    expect(off.stageInventoryPillEnabled).toBe(false);

    const raw = `Rain hammers the glass.
<!-- GFX_START -->
[[internal_states]]
[[state:world]]
  [[weather]]Heavy Rain, 54°F[[/weather]]
  [[lighting]]Warm amber lantern glow from the left[[/lighting]]
  [[audio]]Muffled behind the deadbolted oak door[[/audio]]
  [[pacing]]PUSH[[/pacing]]
[[/state:world]]
[[state:arc]]
  [[info]]The Returner Legacy | Ten | Noir Thriller | focus:Aleister | user role:focus[[/info]]
[[/state:arc]]
[[state:inv]]
  [[inv]]Brass key, Sealed vellum notice, Lighter[[/inv]]
  [[titles]]Returner Heir, Deferred Initiate[[/titles]]
  [[status]]Cold hands, Slightly buzzed[[/status]]
  [[wealth]]Struggling[[/wealth]]
[[/state:inv]]
[[/internal_states]]
<!-- GFX_END -->`;

    const prepared = prepareNarrative(raw);
    const t = prepared.presetTelemetry!;
    expect(t.arcPacing).toEqual({
      arc: "The Returner Legacy",
      act: "Ten",
      genre: "Noir Thriller",
      pacing: "PUSH",
    });
    expect(t.atmosphereHint).toMatchObject({
      weather: "Heavy Rain, 54°F",
      ambientEffect: "rain",
      rimTint: "#f5b971",
      acousticMode: "muffled",
    });
    expect(t.inventorySnapshot).toEqual({
      items: ["Brass key", "Sealed vellum notice", "Lighter"],
      titles: ["Returner Heir", "Deferred Initiate"],
      status: ["Cold hands", "Slightly buzzed"],
      wealth: "Struggling",
    });
  });

  test("buildVisualBrief weaves Atlas geometry, subtext micro-expressions, two-shot spacing, physical conditions, and Chekhov props — and cleanly omits each when toggled off", () => {
    const maraDna = createEmptyCharacterDNA("Mara");
    maraDna.hair = { color: "black", length: "shoulder-length", style: "wavy" };
    maraDna.eyes = { color: "gray" };
    maraDna.build = { gender: "woman", age: "late twenties" };
    maraDna.transientConditions = ["rain-soaked hair and damp glistening skin"];

    const aleisterDna = createEmptyCharacterDNA("Aleister");
    aleisterDna.hair = { color: "blonde", length: "short" };
    aleisterDna.build = { gender: "man", age: "mid twenties" };
    aleisterDna.transientConditions = ["wrapped bandaged knuckles"];

    const storyDna = StoryDNASetSchema.parse({
      atlasMaps: {
        safehouse: {
          id: "safehouse",
          name: "Harbor Safe House",
          activeRoomId: "study",
          rooms: [
            {
              id: "study",
              name: "Study",
              dim: "15x10x4m",
              bbox: [0, 0, 15, 10],
              level: 0,
              features: ["oak desk"],
              adj: ["E:hall"],
              occupants: [],
              exits: [{ direction: "E", targetId: "hall" }],
            },
          ],
        },
      },
    });

    const scene = SceneStateSchema.parse({
      sceneId: "scene_1",
      revision: 1,
      startParagraph: 0,
      environment: {
        location: "Harbor Safe House - Study",
        description: "A dark paneled study.",
        timeOfDay: "night",
        weather: "rain",
        lighting: "amber desk lamp",
        persistentElements: [],
      },
      cast: ["Mara", "Aleister"],
      character: "Mara",
      continuity: ContinuityStateSchema.parse({ revision: 0 }),
      basePrompt: "study",
      cameraLock: {
        framing: "medium shot",
        angle: "eye-level",
        perspective: "third-person",
        lens: null,
        subjectAnchor: "center",
        horizon: "mid",
        safeDialogueRegion: "bottom-quarter",
        aspectRatio: "16:9",
      },
      compositionLock: "balanced",
      microExpressions: {
        Mara: "composed frostbound poker-face expression, subtle warmth guarded behind the eyes",
      },
      relationshipSpacingHint: "charged close proximity with restrained body language",
      chekhovProps: ["Tarnished brass key resting on the oak mantelpiece"],
    });

    const portraitTemplate = { ...(BUILTIN_IMAGE_TEMPLATES.find((t) => t.subjectMode === "one") ?? BUILTIN_IMAGE_TEMPLATES[0]!), revision: "a1b2c3d4" };
    const ensembleTemplate = { ...BUILTIN_IMAGE_TEMPLATES.find((t) => t.subjectMode === "ensemble")!, revision: "a1b2c3d4" };

    const soloCue = VisualCueSchema.parse({
      cueId: "cue_solo",
      sceneId: "scene_1",
      sceneRevision: 1,
      kind: "flattened_scene",
      assetJobId: "job_solo",
      paragraphIndex: 0,
      character: "Mara",
      poseExpressionId: "warm_smile",
      visualDescription: "Mara stands by the oak desk.",
      imageTemplate: portraitTemplate,
    });

    const onConfig = normalizeConfig({});
    const briefOn = buildVisualBrief(
      onConfig,
      scene,
      soloCue,
      undefined,
      { version: 2, characters: { [maraDna.id]: maraDna, [aleisterDna.id]: aleisterDna } },
      storyDna,
    );
    expect(briefOn.subjects).toContain("rain-soaked hair and damp glistening skin");
    expect(briefOn.action).toContain("composed frostbound poker-face expression");
    expect(briefOn.scene).toContain("consistent room proportions (15x10x4m, E doorway)");
    expect(briefOn.scene).toContain("subtle background detail: Tarnished brass key resting on the oak mantelpiece");

    // Ensemble two-shot checks relationship spacing
    const ensCue = VisualCueSchema.parse({
      cueId: "cue_ens",
      sceneId: "scene_1",
      sceneRevision: 1,
      kind: "flattened_scene",
      assetJobId: "job_ens",
      paragraphIndex: 0,
      ensembleSubjects: [
        { name: "Mara", appearance: "" },
        { name: "Aleister", appearance: "" },
      ],
      visualDescription: "Mara and Aleister face the desk.",
      imageTemplate: ensembleTemplate,
    });
    const ensOn = buildVisualBrief(
      onConfig,
      scene,
      ensCue,
      undefined,
      { version: 2, characters: { [maraDna.id]: maraDna, [aleisterDna.id]: aleisterDna } },
      storyDna,
    );
    expect(ensOn.composition).toContain("charged close proximity with restrained body language");
    expect(ensOn.subjects).toContain("composed frostbound poker-face");

    // Toggle ALL OFF -> none of the 4 prompt additions appear
    const offConfig = normalizeConfig({
      atlasMiniMapEnabled: false,
      subtextDirectionEnabled: false,
      liveRelationshipMatrixEnabled: false,
      transientConditionsEnabled: false,
      chekhovPropsEnabled: false,
    });
    const briefOff = buildVisualBrief(
      offConfig,
      scene,
      soloCue,
      undefined,
      { version: 2, characters: { [maraDna.id]: maraDna, [aleisterDna.id]: aleisterDna } },
      storyDna,
    );
    expect(briefOff.subjects).not.toContain("rain-soaked hair");
    expect(briefOff.action).not.toContain("frostbound poker-face");
    expect(briefOff.scene).not.toContain("consistent room proportions");
    expect(briefOff.scene).not.toContain("Tarnished brass key");

    const ensOff = buildVisualBrief(
      offConfig,
      scene,
      ensCue,
      undefined,
      { version: 2, characters: { [maraDna.id]: maraDna, [aleisterDna.id]: aleisterDna } },
      storyDna,
    );
    expect(ensOff.composition).not.toContain("charged close proximity");
  });

  describe("VN Stage UI: Blueprint Mini-Map Drawer & Meanwhile Cutaway Postcards", () => {
    let restore: () => void;
    let originalCustomEvent: typeof globalThis.CustomEvent | undefined;
    let originalDomParser: unknown;

    beforeEach(() => {
      restore = installFakeDocument();
      if (!(document as unknown as { body?: unknown }).body) {
        (document as unknown as { body: FakeNode }).body = new FakeNode("body");
      }
      originalCustomEvent = globalThis.CustomEvent;
      (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = class FakeCustomEvent extends FakeEvent {
        detail: unknown;
        constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean; detail?: unknown }) {
          super(type);
          this.detail = init?.detail;
        }
      };
      originalDomParser = (globalThis as Record<string, unknown>).DOMParser;
      (globalThis as Record<string, unknown>).DOMParser = class {
        parseFromString(html: string) {
          return { head: { innerHTML: "" }, body: { innerHTML: html }, querySelectorAll: () => [] };
        }
      };
      (FakeDocument as unknown as { createTreeWalker: () => { nextNode: () => null } }).createTreeWalker = () => ({
        nextNode: () => null,
      });
    });

    afterEach(() => {
      if (originalCustomEvent) (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = originalCustomEvent;
      (globalThis as Record<string, unknown>).DOMParser = originalDomParser;
      delete (FakeDocument as unknown as { createTreeWalker?: unknown }).createTreeWalker;
      restore();
    });

    test("activates location blueprint trigger, opens interactive SVG floorplan, renders Meanwhile postcard on final beat, and respects UI toggles", () => {
      const mount = new FakeNode("div");
      document.body.append(mount as unknown as Node);
      const stage = new VnStage({
        mount: mount as unknown as HTMLElement,
        textSpeed: 0,
        onSubmit: () => {},
        onChoice: () => {},
      });
      try {
        stage.setStoryDna(StoryDNASetSchema.parse({
          atlasMaps: {
            safehouse: {
              id: "safehouse",
              name: "Harbor Safe House",
              activeRoomId: "study",
              userPos: [4, 5],
              levels: [{ z: 0, name: "Ground Floor" }],
              rooms: [
                {
                  id: "study",
                  name: "Study",
                  dim: "15x10x4m",
                  bbox: [0, 0, 15, 10],
                  level: 0,
                  features: ["oak desk"],
                  adj: ["E:hall"],
                  occupants: [{ name: "Mara", x: 6, y: 5 }],
                  exits: [{ direction: "E", targetId: "hall", x: 15, y: 5 }],
                },
              ],
            },
          },
        }));
        stage.loadTurn({
          mode: "standard",
          paragraphs: [
            { id: "p0", text: "She taps the oak desk.", speaker: "Mara" },
          ],
          choices: [],
          initialParagraphIndex: 0,
        });
        stage.setTurnPanels([], "chat1:m3:0:fp3");
        stage.setPresetMechanics({
          meanwhileCutaways: [
            { kind: "Character", subject: "Zoya", location: "Sparring Hall", text: "Zoya steps onto the mat." },
          ],
        });

        const root = (stage as unknown as { themeRoot: FakeNode }).themeRoot;
        const captionScene = root.querySelector("[data-vn-caption-scene]") as FakeNode | null;
        expect(captionScene).not.toBeNull();
        expect(captionScene!.getAttribute("data-vn-blueprint-trigger")).toBe("true");

        // Click location pin to open Blueprint Mini-Map
        captionScene!.dispatchEvent(new FakeEvent("click"));
        const drawer = root.querySelector("[data-vn-blueprint-drawer]") as FakeNode | null;
        expect(drawer).not.toBeNull();
        expect(drawer!.textContent).toContain("Harbor Safe House");
        expect(drawer!.textContent).toContain("15x10x4m");
        expect(drawer!.textContent).toContain("Present: Mara");

        // Toggling atlasMiniMapEnabled off closes the drawer & clears trigger
        stage.setAtlasMiniMapEnabled(false);
        expect(root.querySelector("[data-vn-blueprint-drawer]")).toBeNull();
        expect(captionScene!.getAttribute("data-vn-blueprint-trigger")).toBeNull();

        // Meanwhile pill renders on final beat & opens cutaway sheet
        const mwPill = root.querySelector("[data-vn-meanwhile-pill]") as FakeNode | null;
        expect(mwPill).not.toBeNull();
        mwPill!.dispatchEvent(new FakeEvent("click"));
        const mwOverlay = root.querySelector("[data-vn-meanwhile-overlay]") as FakeNode | null;
        expect(mwOverlay).not.toBeNull();
        expect(mwOverlay!.textContent).toContain("Zoya");
        expect(mwOverlay!.textContent).toContain("Sparring Hall");

        // Toggling meanwhileCutawaysEnabled off removes pill and closes overlay
        stage.setMeanwhileCutawaysEnabled(false);
        expect(root.querySelector("[data-vn-meanwhile-overlay]")).toBeNull();
        expect(root.querySelector("[data-vn-meanwhile-pill]")).toBeNull();
      } finally {
        stage.destroy();
      }
    });
  });
});
