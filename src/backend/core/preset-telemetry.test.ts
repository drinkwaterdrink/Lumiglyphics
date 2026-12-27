import { describe, expect, test } from "bun:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { DEFAULT_CONFIG } from "../../config.js";
import { buildPlayerEpistemicLeverageOptions } from "../../shared/dramatic-irony.js";
import { StoryDNASetSchema } from "../../shared/story-dna.js";
import { swipeTurnTag } from "../../shared/character-dna.js";
import { prepareNarrative } from "./paragraphs.js";
import { extractPresetTelemetry } from "./preset-telemetry.js";
import { ContinuityStateSchema } from "../../shared/contracts.js";
import { emptySingleCharacter } from "./visual-state.js";
import { planTurn } from "../runtime/planner.js";
import { filterStoryDnaForActiveBranch, harvestTurnStoryDNA } from "../runtime/story-dna-harvester.js";

const DEM_V5_SAMPLE = `
<prose>
Valentina Vasconcelos sits sideways on the west window sill, her silk trousers tucked neatly beneath her burgundy-and-cream wrap dress. Aleister Crowley holds the brass-and-obsidian disc. Ossian Thorne steps to the threshold as a hooded courier slips away down the corridor.
</prose>

<status>
<summary>Status
Aleister Crowley | Physical: cold hands and wrists, seated on west window sill | Clothes: damp jacket over everyday clothes and jeans | Location: Freecss Tower, Suite 4 | Inventory: brass suite key, obsidian claim disc (V-03)
Valentina Vasconcelos | Physical: seated sideways on sill, alert and rigid | Clothes: burgundy-and-cream wrap dress, silk trousers, house slippers | Location: Freecss Tower, Suite 4 | Inventory: folded DEFERRED slip, brass lighter
Zoya Kovacs (Off-scene) | Physical: healthy | Clothes: cropped black tank | Location: Sparring Hall
</summary>
<details>
Jax the Broker (Off-scene) | Physical: healthy | Clothes: black butler tailcoat | Location: Vault #03
</details>
</status>

<truths>
<summary>Hidden Truths</summary>
<details>
- [Secret] Valentina's Archive Knowledge | Valentina recognizes the dead-black water from sealed Deep-Water archive reports | Knows: Valentina Vasconcelos | Suspects: none | Misled: Aleister Crowley (unaware)
- [Fact] Crowley Returner Bloodline | Aleister is the sole surviving heir with a claim at Vault #03 | Knows: Aleister Crowley, Valentina Vasconcelos | Suspects: Ossian Thorne (anomalous read) | Misled: Zoya Kovacs (believes Aleister is a normal freshman)
</details>
</truths>

<threads>
<summary>Story Threads</summary>
<details>
- [Unresolved] Present the V-03 disc at Vault #03 on Trade Row.
- [Seed] Unknown courier slid the notice under Suite 4's deadbolt.
- [Resolved] Break the black wax seal on the envelope.
</details>
</threads>

<face>
Name: Ossian Thorne
Seen as: the scarred instructor
Gender: Male
Age: Late thirties
Appearance: Silver-streaked dark hair and taped knuckles.
Personality: Watchful and severe. Works undercover for the Association (secret).
</face>

<face>
Name: Secret HiddenCourier
Seen as: hooded courier
Gender: Male
Age: Twenties
Appearance: Pale and gaunt.
Personality: Nervous.
</face>

<continuity>
<summary>Continuity</summary>
<details>
- Stage: Aleister and Valentina sit facing each other on Suite 4's west window sill, north oak door deadbolted.
- Active: V-03 disc in Aleister's hands.
</details>
</continuity>
`;

describe("Phase 2: Zero-Call Preset Telemetry Sync", () => {
  test("extracts status, off-scene exclusions, staging postures, truths, threads, and spoiler-safe new faces", () => {
    const prepared = prepareNarrative(DEM_V5_SAMPLE);
    const t = prepared.presetTelemetry;
    expect(t).toBeDefined();

    // On-scene vs Off-scene
    expect(t!.onSceneCharacters.map((c) => c.name)).toEqual(["Aleister Crowley", "Valentina Vasconcelos"]);
    expect(t!.offSceneCharacters).toEqual(["Zoya Kovacs", "Jax the Broker"]);
    expect(prepared.structuredHints?.presentNpcs).toContain("Valentina Vasconcelos");
    expect(prepared.structuredHints?.presentNpcs).not.toContain("Zoya Kovacs");
    expect(prepared.structuredHints?.presentNpcs).not.toContain("Jax the Broker");
    expect(prepared.structuredHints?.inventoryItems).toContain("obsidian claim disc (V-03)");

    // Attire & staging continuity
    expect(t!.attireStates["Valentina Vasconcelos"]?.summary).toContain("burgundy-and-cream wrap dress");
    expect(t!.wardrobeDeltas.some((d) => d.character === "Aleister Crowley" && d.activeOutfit.includes("damp jacket"))).toBe(true);
    expect(t!.stagingHint?.anchorFurniture?.toLowerCase()).toContain("window sill");
    expect(t!.stagingHint?.proximity).toBe("close");
    expect(t!.stagingHint?.postures?.["Valentina Vasconcelos"]).toContain("seated sideways");

    // Threads
    expect(t!.threadUpdates).toEqual([
      { title: "Present the V-03 disc at Vault #03 on Trade Row.", action: "open" },
      { title: "Unknown courier slid the notice under Suite 4's deadbolt.", action: "open" },
      { title: "Break the black wax seal on the envelope.", action: "resolve" },
    ]);

    // New faces: strips (secret) clauses & blocks unrevealed true names absent from prose
    expect(t!.newFaces).toHaveLength(1);
    expect(t!.newFaces[0]!.name).toBe("Ossian Thorne");
    expect(t!.newFaces[0]!.personality).toBe("Watchful and severe.");
    expect(t!.newFaces[0]!.personality).not.toContain("undercover");

    // Epistemic Leverage respects playerKnows & hides secrets Aleister is Misled on
    const set = StoryDNASetSchema.parse({});
    harvestTurnStoryDNA(
      {
        schemaVersion: 1,
        key: { chatId: "c1", assistantMessageId: "m1", swipeId: 0, sourceFingerprint: "fingerprint-1", revision: 1 },
        paragraphs: prepared.paragraphs,
        panels: [],
        paragraphSpeakers: [],
        scenes: [],
        visualCues: [],
        audioCues: [],
        effectCues: [],
        choices: [],
        initialContinuity: ContinuityStateSchema.parse({ revision: 0 }),
        continuityDeltas: [],
        terminalContinuity: ContinuityStateSchema.parse({ revision: 0 }),
        planningStatus: "planned",
        createdAt: new Date().toISOString(),
      },
      set,
      swipeTurnTag("m1", 0),
      null,
      { mindLedgerEnabled: true, sidecar: { npcBeliefs: t!.npcBeliefs, threadUpdates: t!.threadUpdates, wardrobeDeltas: t!.wardrobeDeltas } },
    );
    const projected = filterStoryDnaForActiveBranch(set, new Set([swipeTurnTag("m1", 0)]));
    const leverage = buildPlayerEpistemicLeverageOptions(projected, {
      personaName: "Aleister Crowley",
      activeSpeaker: "Ossian Thorne",
      maxOptions: 4,
    });
    expect(leverage.some((opt) => opt.topic === "Crowley Returner Bloodline" && opt.targetNpc === "Ossian Thorne" && opt.mode === "probe")).toBe(true);
    expect(leverage.some((opt) => opt.topic === "Valentina's Archive Knowledge")).toBe(false);
  });

  test("3-Layer Hybrid Continuity: DEM v5 outfit & window-sill posture survive switching to a plain-prose preset without trackers", async () => {
    const spindle = {
      log: { info() {}, warn() {}, error() {}, debug() {} },
      chat: { getMessages: async () => [] },
    } as unknown as SpindleAPI;
    const baseConfig = {
      ...DEFAULT_CONFIG,
      generateImages: false,
      plannerConnectionId: null,
      narrativeDirectorEnabled: false,
      imageFramingDirector: false,
    };

    // Turn 1: Rich DEM v5 preset with <status> + <continuity>
    const singleCharacter = {
      ...emptySingleCharacter(),
      protagonist: { name: "Valentina Vasconcelos", tags: ["espresso brown hair", "amber eyes"] },
      environment: "Suite 4",
    };
    const characterAppearance = {
      "Valentina Vasconcelos": "espresso brown hair, amber eyes",
    };
    const turn1 = await planTurn(spindle, {
      chatId: "c-hybrid",
      content: DEM_V5_SAMPLE,
      message: { id: "m1", name: "Valentina Vasconcelos", content: DEM_V5_SAMPLE, is_user: false, swipe_id: 0 } as any,
      recentMessages: [],
      singleCharacter,
      config: baseConfig,
      characterAppearance,
      previousScene: null,
      previousContinuity: null,
    });
    const scene1 = turn1.plan.scenes[0]!;
    expect(scene1.attireStates?.["Valentina Vasconcelos"]?.summary).toContain("burgundy-and-cream wrap dress");
    expect(scene1.stagingState?.anchorFurniture?.toLowerCase()).toContain("window sill");

    // Turn 2: Switched to a plain-prose preset (zero tracker tags) -> SceneState retains Turn 1 wardrobe & window sill
    const turn2Content = 'Valentina glances toward the rain-streaked pane and taps the glass. "We leave at noon."';
    const turn2 = await planTurn(spindle, {
      chatId: "c-hybrid",
      content: turn2Content,
      message: { id: "m2", name: "Valentina Vasconcelos", content: turn2Content, is_user: false, swipe_id: 0 } as any,
      recentMessages: [],
      singleCharacter,
      config: baseConfig,
      previousScene: scene1,
      previousContinuity: null,
      characterAppearance,
    });
    const scene2 = turn2.plan.scenes[0]!;
    expect(scene2.attireStates?.["Valentina Vasconcelos"]?.summary).toContain("burgundy-and-cream wrap dress");
    expect(scene2.stagingState?.anchorFurniture?.toLowerCase()).toContain("window sill");

    // Turn 3: Plain-prose wardrobe change ("takes off her wrap dress") updates attireStates via prose inference
    const turn3Content = 'Valentina takes off her dress and drapes it over the chair, standing in a silk slip.';
    const turn3 = await planTurn(spindle, {
      chatId: "c-hybrid",
      content: turn3Content,
      message: { id: "m3", name: "Valentina Vasconcelos", content: turn3Content, is_user: false, swipe_id: 0 } as any,
      recentMessages: [],
      singleCharacter,
      config: baseConfig,
      previousScene: { ...scene2, attireStates: undefined },
      previousContinuity: null,
      characterAppearance,
    });
    const scene3 = turn3.plan.scenes[0]!;
    expect(scene3.attireStates?.["Valentina Vasconcelos"]?.mode).toBe("partially_undressed");
  });

  test("extractPresetTelemetry returns undefined on plain prose with no telemetry tags", () => {
    expect(extractPresetTelemetry("Just regular story text with no XML blocks.")).toBeUndefined();
  });

  test("persists @Sage insights into Chapter Codex and filters them cleanly by active branch", () => {
    const raw = `<prose>You look across Lake Mobius toward the distant mist.</prose>
<sage>
- [World] Lake Mobius | The Known Edge | Humanity inhabits continents within Lake Mobius.
</sage>`;
    const prepared = prepareNarrative(raw);
    const set = StoryDNASetSchema.parse({});
    harvestTurnStoryDNA(
      {
        schemaVersion: 1,
        key: { chatId: "c1", assistantMessageId: "m1", swipeId: 0, sourceFingerprint: "fingerprint-1", revision: 1 },
        paragraphs: prepared.paragraphs,
        panels: [],
        paragraphSpeakers: [],
        scenes: [],
        visualCues: [],
        audioCues: [],
        effectCues: [],
        choices: [],
        sageInsights: prepared.sageInsights,
        initialContinuity: ContinuityStateSchema.parse({ revision: 0 }),
        continuityDeltas: [],
        terminalContinuity: ContinuityStateSchema.parse({ revision: 0 }),
        planningStatus: "planned",
        createdAt: new Date().toISOString(),
      },
      set,
      swipeTurnTag("m1", 0),
      null,
      { chapterCodexEnabled: true },
    );
    const active = filterStoryDnaForActiveBranch(set, new Set([swipeTurnTag("m1", 0)]));
    expect(active.chapterCodex?.some((c) => c.title.includes("The Known Edge") && c.summary.includes("Lake Mobius"))).toBe(true);
    const otherSwipe = filterStoryDnaForActiveBranch(set, new Set([swipeTurnTag("m1", 1)]));
    expect(otherSwipe.chapterCodex?.some((c) => c.title.includes("The Known Edge"))).toBe(false);
  });

  test("extractPresetTelemetry parses Vexa [[internal_states]] attire, staging, user_clothes, beliefs, threads, and anti-spoiler newFaces", () => {
    const raw = `<!-- GFX_START -->
[[internal_states]]
[[state:world]]
  [[loc]]Dock 4[[/loc]]
  [[room]]Stone pier with wooden bench[[/room]]
  [[lighting]]Cool moonlight from north[[/lighting]]
  [[user_clothes]]Unbuttoned dark jacket over wet t-shirt[[/user_clothes]]
[[/state:world]]
[[state:onscreen]]
  [[ent_on]]
    [[name]]Mara[[/name]]
    [[clothes]]Damp navy slicker pulled off shoulders[[/clothes]]
    [[pose]]Seated on the wooden bench leaning toward user[[/pose]]
    [[parrott]]Wary→Evaluating | Med[[/parrott]]
  [[/ent_on]]
[[/state:onscreen]]
[[state:offscreen_agendas]]
  [[ent_off]]
    [[name]]Captain Vance[[/name]]
  [[/ent_off]]
[[/state:offscreen_agendas]]
[[state:entity_state]]
  [[ent_col]]
    [[name]]Mara[[/name]]
    [[look]]sharp jaw | wet black hair[[/look]]
    [[persona]]guarded[[/persona]]
    [[private]]Secret agent[[/private]]
  [[/ent_col]]
  [[ent_col]]
    [[name]]Unseen Stranger[[/name]]
    [[look]]hooded figure[[/look]]
  [[/ent_col]]
[[/state:entity_state]]
[[state:entityMem]]
  [[ent_mem]]
    [[name]]Mara[[/name]]
    [[mem]]Key is under the mat | T:8:00 PM | V:WITNESSED | C:CERTAIN[[/mem]]
    [[mem]]Courier is armed | T:8:05 PM | V:INFERRED | C:UNCERTAIN[[/mem]]
  [[/ent_mem]]
[[/state:entityMem]]
[[state:story_notes]]
  [[threads]]Meet contact before midnight[[/threads]]
  [[seeds]]Cracked lantern glass[[/seeds]]
[[/state:story_notes]]
[[/internal_states]]
<!-- GFX_END -->`;

    const telemetry = extractPresetTelemetry(raw, "Mara adjusts her coat beside the bench.");
    expect(telemetry).toBeDefined();
    expect(telemetry!.onSceneCharacters.map((c) => c.name)).toEqual(["Mara"]);
    expect(telemetry!.offSceneCharacters).toEqual(["Captain Vance"]);
    expect(telemetry!.attireStates["Mara"]?.summary).toContain("Damp navy slicker");
    expect(telemetry!.attireStates["__user__"]?.summary).toContain("Unbuttoned dark jacket");
    expect(telemetry!.stagingHint?.anchorFurniture).toContain("Lighting: Cool moonlight from north");
    expect(telemetry!.stagingHint?.postures?.["Mara"]).toContain("Seated on the wooden bench");
    expect(telemetry!.npcBeliefs).toHaveLength(2);
    expect(telemetry!.npcBeliefs[0]!.status).toBe("knows");
    expect(telemetry!.npcBeliefs[1]!.status).toBe("suspects");
    expect(telemetry!.threadUpdates).toHaveLength(2);
    // Anti-spoiler: Unseen Stranger omitted because not in prose; private field never copied
    expect(telemetry!.newFaces).toHaveLength(1);
    expect(telemetry!.newFaces[0]!.name).toBe("Mara");
    expect(JSON.stringify(telemetry!.newFaces)).not.toContain("Secret agent");
  });
});
