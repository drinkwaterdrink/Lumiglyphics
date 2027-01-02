import assert from "node:assert/strict";
import test from "node:test";
import { normalizeConfig } from "../../config";
import { SceneStateSchema, VisualCueSchema } from "../../shared/contracts";
import { resolveImageTemplate, ImagePromptMetadataSchema, templateSnapshot } from "../../shared/image-templates";
import { DEFAULT_CONFIG } from "../../config";
import { buildVisualBrief } from "./visual-brief";
import {sceneImageIdentityFor} from './images.js';
import { createEmptyCharacterDNA } from "../../shared/character-dna";

const scene = SceneStateSchema.parse({ sceneId: "s", revision: 0, startParagraph: 0, environment: { location: "garden", description: "A fountain beneath tall trees", timeOfDay: "night", weather: null, lighting: "moonlight", persistentElements: ["fountain"] }, cast: ["Mira"], character: "Mira", identityPrompt: "silver hair, green eyes", attire: "raincoat", basePrompt: "garden", compositionLock: "wide", continuity: { revision: 0, characters: {}, facts: {} }, cameraLock: { framing: "wide", angle: "eye level", perspective: "straight-on", lens: null, subjectAnchor: "center", horizon: "stable", safeDialogueRegion: "lower quarter", aspectRatio: "16:9" } });
const cue = VisualCueSchema.parse({ cueId: "c", paragraphIndex: 0, sceneId: "s", sceneRevision: 0, kind: "flattened_scene", assetJobId: "j", character: "Mira", resolvedIdentity: "old red hair", resolvedAttire: "raincoat", visualDescription: "Mira opens the garden gate" });

test('single-subject brief includes the resolved outfit once',()=>{
 const brief=buildVisualBrief(normalizeConfig({}),scene,cue);
 assert.equal(brief.subjects.match(/raincoat/g)?.length,1);
});

test('appearance preparation records saved identity precedence separately from outfit and template usage',()=>{
 const config=normalizeConfig({}),template=resolveImageTemplate(config).template;
 const brief=buildVisualBrief(config,scene,{...cue,imageTemplate:template},{mira:'silver hair, green eyes'});
 assert.equal(brief.subjectPreparation?.name,'Mira');
 assert.equal(brief.subjectPreparation?.identitySource,'saved appearance');
 assert.equal(brief.subjectPreparation?.identity,'silver hair, green eyes');
 assert.equal(brief.subjectPreparation?.attire,'raincoat');
 assert.equal(brief.subjectPreparation?.attireSource,'picture cue');
 assert.equal(brief.subjectPreparation?.subjectsInPositive,true);
 const manual=buildVisualBrief(config,scene,{...cue,imageTemplate:template,visualSources:['manual subject correction']},{mira:'silver hair, green eyes'});
 assert.equal(manual.subjectPreparation?.identitySource,'manual correction');
 assert.equal(manual.subjectPreparation?.identity,'old red hair');
 const omitted=buildVisualBrief(config,scene,{...cue,imageTemplate:{...template,positive:'A landscape',negative:''}});
 assert.equal(omitted.subjectPreparation?.subjectsInPositive,false);
 assert.equal(omitted.subjectPreparation?.subjectsInNegative,false);
});

test('display-only appearance provenance does not become part of image cache identity',()=>{
 const config=normalizeConfig({}),template=resolveImageTemplate(config).template;
 const result=sceneImageIdentityFor(config,scene,{...cue,imageTemplate:template},undefined,'nanogpt');
 assert.equal('subjectPreparation' in (result.visualBrief as object),false);
});

test('source labels follow null outfit fallback and bounded identity previews disclose shortening',()=>{
 const config=normalizeConfig({}),fallback={...cue,attire:null};delete fallback.resolvedAttire;
 const brief=buildVisualBrief(config,scene,fallback);
 assert.equal(brief.subjectPreparation?.attireSource,'scene');
 assert.equal(brief.subjectPreparation?.attire,'raincoat');
 const long=buildVisualBrief(config,scene,{...cue,resolvedIdentity:'x'.repeat(4100)});
 assert.equal(long.subjectPreparation?.identity.length,4000);assert.equal(long.subjectPreparation?.shortened,true);
});

test("durable_and_temporary_precedence_in_visual_brief", () => {
  const config = normalizeConfig({});
  const brief = buildVisualBrief(config, scene, cue, { mira: "silver hair, green eyes" });
  assert.match(brief.subjects, /silver hair/);
  assert.doesNotMatch(brief.subjects, /red hair/);
  assert.match(brief.subjects, /raincoat/);
  assert.match(brief.action, /opens the garden gate/);
  assert.ok(brief.conflicts.length);
});

test("no_people_visual_brief_keeps_environment_and_omits_character_state", () => {
  const config = normalizeConfig({});
  const template = resolveImageTemplate(config, "environment").template;
  const brief = buildVisualBrief(config, scene, { ...cue, imageTemplate: template });
  assert.equal(brief.subjects, "");
  assert.equal(brief.action, "");
  assert.equal(brief.referencePolicy, "none");
  assert.equal(brief.framing, "wide");
  assert.match(brief.scene, /fountain/);
  assert.doesNotMatch(JSON.stringify(brief), /Mira|raincoat|red hair/);
  assert.equal(scene.character, "Mira");
});

test("detail_visual_brief_uses_prop_focus_and_custom_framing", () => {
  const config = normalizeConfig({});
  const template = resolveImageTemplate(config, "detail").template;
  const brief = buildVisualBrief(config, scene, { ...cue, imageTemplate: template, visualFocus: "an engraved brass key" });
  assert.match(brief.action, /engraved brass key/);
  assert.match(brief.composition, /close-up/);
  assert.equal(brief.subjectMode, "none");
});

test("ensemble brief includes named present subjects and persona without borrowing portrait identity", () => {
  const config = normalizeConfig({ defaultImageTemplateId: "ensemble" });
  const template = resolveImageTemplate(config).template;
  assert.equal(template.id, "ensemble");
  const members = [{ name: "Mira", appearance: "silver hair, green eyes", attire: "red coat" }, { name: "Josh", appearance: "brown hair, glasses", persona: true }];
  const group = VisualCueSchema.parse({ ...cue, imageTemplate: template, ensembleSubjects: members });
  const brief = buildVisualBrief(config, scene, group);
  assert.match(brief.subjects, /Mira.*silver hair.*red coat/);
  assert.match(brief.subjects, /Josh.*brown hair.*glasses/);
  assert.doesNotMatch(brief.subjects, /One visible|old red hair/);
  assert.equal(brief.referencePolicy, "none");
  assert.match(brief.composition, /2 visible characters/);
});

test("long ensemble appearances retain every named subject and disclose condensation", () => {
  const config=normalizeConfig({defaultImageTemplateId:"ensemble"});
  const brief=buildVisualBrief(config,scene,{...cue,imageTemplate:resolveImageTemplate(config).template,ensembleSubjects:Array.from({length:6},(_,i)=>({name:i===5?'Josh':`Cast ${i}`,appearance:'silver hair, green eyes, '.repeat(50).slice(0,1200),persona:i===5}))});
  for(const name of ['Cast 0','Cast 1','Cast 2','Cast 3','Cast 4','Josh'])assert.ok(brief.subjects.includes(name));
  assert.ok(brief.subjects.length<=1800);
  assert.ok(brief.conflicts.some(note=>note.includes('condensed')));
});

test("ensemble staging recovers an omitted roster member and reserves identity ahead of wardrobe", () => {
  const config = normalizeConfig({ defaultImageTemplateId: "ensemble", imagePromptBudgetOverride: true, imagePromptBudget: 400 });
  const robert = createEmptyCharacterDNA("Robert Vance");
  robert.aliases = ["Bob"];
  robert.hair.color = "copper";
  const elena = createEmptyCharacterDNA("Elena");
  elena.hair.color = "blue";
  const brief = buildVisualBrief(config, scene, {
    ...cue, imageTemplate: resolveImageTemplate(config).template,
    visualDescription: "Mira talks about Elena.",
    ensembleSubjects: [{ name: "Mira", appearance: "silver hair, green eyes", attire: "embroidered raincoat, ".repeat(40) }],
    shotHint: { spatialRelationships: ["Mira and Bob stand in the midground doorway", "Elena is offscreen"] },
  }, undefined, { [robert.id]: robert, [elena.id]: elena });
  assert.match(brief.subjects, /Mira:.*silver hair/);
  assert.match(brief.subjects, /Robert Vance:.*copper/);
  assert.doesNotMatch(brief.subjects, /Elena/);
  assert.ok(brief.subjects.length <= 400);
});

test("pulls Character DNA for non-primary characters and resolves diminutives like Bob for Robert", () => {
  const config = normalizeConfig({ defaultImageTemplateId: "ensemble" });
  const robertDna = {
    id: "robert-vance",
    name: "Robert Vance",
    aliases: ["Vance"],
    hair: { color: "auburn", length: "short", style: "slicked back" },
    eyes: { color: "steel grey" },
    build: { gender: "man", height: "tall" },
    signatureOutfit: "tailored grey suit",
    locked: false,
    lastUpdated: 1000
  };
  const marselineDna = {
    id: "marseline",
    name: "Marseline",
    aliases: ["Vane"],
    hair: { color: "raven black", length: "long", style: "wavy" },
    eyes: { color: "emerald green" },
    build: { gender: "woman" },
    signatureOutfit: "crimson trenchcoat",
    locked: false,
    lastUpdated: 1000
  };
  const dnaLibrary = {
    version: 1 as const,
    characters: {
      "robert-vance": robertDna as any,
      "marseline": marselineDna as any
    }
  };

  // Cue addresses Robert as "Bob" and Marseline as "Detective Vane"
  const brief = buildVisualBrief(
    config,
    scene,
    {
      ...cue,
      imageTemplate: resolveImageTemplate(config).template,
      ensembleSubjects: [
        { name: "Bob", appearance: "" },
        { name: "Detective Vane", appearance: "" }
      ]
    },
    undefined,
    dnaLibrary
  );

  // Both should have their visual traits pulled from Character DNA instead of empty or bare names!
  assert.match(brief.subjects, /Bob:.*auburn.*grey/);
  assert.match(brief.subjects, /Detective Vane:.*raven black.*emerald/);
  assert.equal(brief.ensemblePreparation?.length, 2);
  assert.equal(brief.ensemblePreparation?.[0]?.rosterId, "robert-vance");
  assert.equal(brief.ensemblePreparation?.[0]?.appearanceSource, "curated DNA");
  assert.equal(brief.ensemblePreparation?.[0]?.sourceScope, "character folio");
  assert.equal(brief.ensemblePreparation?.[1]?.rosterId, "marseline");
});

test("ensemblePreparation prioritizes manual slot correction only for the repaired slot", () => {
  const config = normalizeConfig({ defaultImageTemplateId: "ensemble" });
  const brief = buildVisualBrief(
    config,
    scene,
    {
      ...cue,
      imageTemplate: resolveImageTemplate(config).template,
      ensembleSubjects: [
        { slotId: "slot-0", name: "Marseline", appearance: "blonde hair, blue eyes" },
        { slotId: "slot-1", name: "Mira", appearance: "silver hair, green eyes", attire: "velvet cloak", appearanceSource: "manual slot correction", attireSource: "manual slot correction", sourceScope: "this picture" }
      ]
    },
    { Mira: "old black hair, brown eyes" }
  );
  assert.equal(brief.ensemblePreparation?.[0]?.appearanceSource, "picture cue");
  assert.equal(brief.ensemblePreparation?.[1]?.appearanceSource, "manual slot correction");
  assert.equal(brief.ensemblePreparation?.[1]?.attireSource, "manual slot correction");
  assert.equal(brief.ensemblePreparation?.[1]?.sourceScope, "this picture");
  assert.match(brief.subjects, /Mira: silver hair, green eyes; wearing velvet cloak/);
});

test('character with locked DNA generates locked DNA identitySource and passes ImagePromptMetadataSchema', () => {
  const marselineDna = createEmptyCharacterDNA("Marseline Vane");
  marselineDna.locked = true;
  marselineDna.hair.style = "raven curls";
  marselineDna.eyes.color = "hazel";
  marselineDna.signatureOutfit = "black velvet coat";

  const dnaLibrary = {
    version: 2,
    characters: {
      "marseline": marselineDna
    }
  };

  const brief = buildVisualBrief(
    DEFAULT_CONFIG,
    scene,
    {
      ...cue,
      character: "Marseline Vane",
      resolvedAttire: undefined,
      attire: undefined,
      imageTemplate: resolveImageTemplate(DEFAULT_CONFIG).template
    },
    undefined,
    dnaLibrary as any
  );

  assert.equal(brief.subjectPreparation?.identitySource, 'locked DNA');
  assert.equal(brief.subjectPreparation?.attireSource, 'locked DNA');
  const metadata = {
    template: templateSnapshot(DEFAULT_CONFIG.imageTemplates[0]!),
    selectionReason: 'scene',
    format: 'description',
    trackerStatus: 'not_found',
    brief
  };
  const parsed = ImagePromptMetadataSchema.safeParse(metadata);
  assert.equal(parsed.success, true);
});

test("protects attire clause from being truncated in ensemble and scales with high-capacity model", () => {
  const highCapConfig = normalizeConfig({
    defaultImageTemplateId: "ensemble",
    imageModel: "ideogram/v4/instant"
  });
  const longAppearance = "striking features, piercing eyes, ".repeat(30);
  const brief = buildVisualBrief(
    highCapConfig,
    scene,
    {
      ...cue,
      imageTemplate: resolveImageTemplate(highCapConfig).template,
      ensembleSubjects: [
        { name: "CharacterA", appearance: longAppearance, attire: "distinguished velvet evening gown" },
        { name: "CharacterB", appearance: longAppearance, attire: "black tailored tuxedo" }
      ]
    }
  );

  // Both characters must retain their full attire clause
  assert.ok(brief.subjects.includes("wearing distinguished velvet evening gown"));
  assert.ok(brief.subjects.includes("wearing black tailored tuxedo"));
  assert.ok(brief.subjects.includes("CharacterA"));
  assert.ok(brief.subjects.includes("CharacterB"));
});

test("injects Location DNA and active Item DNA into visual brief", () => {
  const config = normalizeConfig({});
  const brief = buildVisualBrief(
    config,
    {
      ...scene,
      environment: {
        ...scene.environment,
        location: "Flat 3"
      }
    },
    {
      ...cue,
      visualDescription: "Marseline raises the carved yew staff defensively."
    },
    undefined,
    undefined,
    {
      locations: {
        "flat-3": {
          id: "flat-3",
          name: "Flat 3",
          aliases: [],
          environmentDescription: "An open-plan cedar loft with shattered packing debris and lead-lined crate.",
          lighting: "gray noon window light through high panes",
          architecture: "industrial dockside cedar loft",
          persistentElements: ["lead-lined crate"],
          lastUpdated: 0
        }
      },
      items: {
        "carved-yew-staff": {
          id: "carved-yew-staff",
          name: "carved yew staff",
          aliases: ["yew staff"],
          itemType: "staff",
          description: "carved yew staff encrusted in diamonds wrapped in vines",
          materials: "aged dark yew wood, rough diamonds",
          distinctiveFeatures: ["living coiled vines"],
          colors: ["#2D1B00", "#15803D"],
          lastUpdated: 0
        }
      },
      revision: 0
    }
  );

  // Verifies Location DNA is injected into scene and lighting
  assert.ok(brief.scene.includes("open-plan cedar loft"));
  assert.ok(brief.scene.includes("industrial dockside cedar loft"));
  assert.ok(brief.lighting.includes("gray noon window light"));
  assert.ok(brief.sources.includes("location DNA"));

  // Verifies Item DNA is injected into action
  assert.ok(brief.action.includes("carved yew staff encrusted in diamonds wrapped in vines"));
  assert.ok(brief.action.includes("aged dark yew wood, rough diamonds"));
  assert.ok(brief.sources.includes("item DNA"));
});

test("buildVisualBrief grounds secondary named cast in solo cues and preserves gender", () => {
  const config = { ...DEFAULT_CONFIG };
  const scene = SceneStateSchema.parse({
    sceneId: "s-solo-ground",
    revision: 0,
    startParagraph: 0,
    character: "Brida Kessel",
    subjectCategory: "female",
    attire: null,
    environment: {
      location: "Freecss Tower, Suite 4",
      timeOfDay: "afternoon",
      weather: "rain",
      lighting: "grey window daylight",
      description: "austere dorm room",
      persistentElements: [],
    },
    cast: ["Brida Kessel", "Aleister Crowley"],
    identityPrompt: "tall, powerful build, warm amber eyes",
    basePrompt: "dorm room",
    compositionLock: "medium",
    continuity: { revision: 0, characters: {}, facts: {} },
    cameraLock: { framing: "upper body", angle: "eye level", perspective: "straight-on", lens: null, subjectAnchor: "center", horizon: "stable", safeDialogueRegion: "lower quarter", aspectRatio: "1:1" },
  });
  const cue = {
    paragraphIndex: 2,
    imageTemplate: {
      id: "candid-moment",
      name: "Candid Moment",
      description: "Candid",
      category: "action" as const,
      subjectMode: "one" as const,
      framing: "upper body" as const,
      cameraPolicy: "auto" as const,
      referencePolicy: "auto" as const,
      safeAreaPolicy: "auto" as const,
      positive: "{{style}}\n{{subjects}}\n{{action}}",
      negative: "",
      enabled: true,
    },
    character: "Brida Kessel",
    subjectCategory: "female" as const,
    poseExpressionId: "smug",
    visualDescription: "Brida Kessel steering Aleister Crowley toward the wooden table by his shoulder.",
  };

  const brief = buildVisualBrief(
    config,
    scene,
    cue as any,
    {
      "Brida Kessel": "tall, powerful build, warm amber eyes",
      "Aleister Crowley": "Age 18, unruly strawberry-blonde hair, glacial-blue eyes, male",
    },
  );

  assert.ok(brief.subjects.includes("female"), "preserves gender in solo identity");
  for (const [visualDescription, ensembleSubjects] of [
    [cue.visualDescription, []],
    ["Brida reads a letter from Aleister Crowley.", [{name:"Aleister Crowley",appearance:"blue eyes"}]],
    ["Brida talks about Aleister Crowley.", undefined],
  ] as const) {
    const solo = buildVisualBrief(config, scene, {...cue, visualDescription, ensembleSubjects} as any,
      {"Aleister Crowley":"unruly strawberry-blonde hair, glacial-blue eyes"});
    assert.doesNotMatch(solo.action, /strawberry-blonde|glacial-blue/);
  }
  assert.ok(
    brief.action.includes("Aleister Crowley (Age 18, unruly strawberry-blonde hair, glacial-blue eyes, male)"),
    "grounds secondary named character inside solo cue action"
  );
  assert.ok(!brief.action.includes(":3") && !brief.action.includes("from side"));
});

test('a wardrobe lock is independent of identity across early, removed and replacement layers',()=>{
 const aleister=createEmptyCharacterDNA('Aleister Crowley');
 aleister.hair.color='strawberry blond';
 aleister.eyes.color='blue';
 aleister.activeOutfit='damp jacket';
 const pair=templateSnapshot(DEFAULT_CONFIG.imageTemplates.find(t=>t.id==='two-shot')!);
 for(const identity of [true,false])for(const wardrobe of [true,false]){
   aleister.locked=identity;
   aleister.lockActiveWardrobe=wardrobe;
   for(const attire of ['dry coat, ring','','gray shirt, one rolled sleeve, ring','damp jacket, gray shirt, ring']){
     const brief=buildVisualBrief(DEFAULT_CONFIG,scene,{...cue,character:'Valentina',imageTemplate:pair,
       ensembleSubjects:[{name:'Valentina',appearance:'black hair, brown eyes',attire:'burgundy wrap dress'},
         {name:aleister.name,appearance:'strawberry blond hair, blue eyes, damp jacket',attire}]},undefined,{[aleister.id]:aleister});
     const partner=brief.ensembleCast?.find(c=>c.name===aleister.name);
     assert.ok(partner);
     assert.match(partner.appearance,/strawberry blond/i);
     assert.equal(partner.attire??'',wardrobe?'damp jacket':attire);
     if(!wardrobe&&!attire.includes('jacket'))assert.doesNotMatch(brief.subjects,/jacket/i);
     assert.match(brief.subjects,/burgundy wrap dress/i);
   }
 }
});

test('grounds first-name persona mentions like Aleister in solo/OTS visual descriptions', () => {
  const aleister = createEmptyCharacterDNA('Aleister Crowley');
  aleister.hair.color = 'unruly strawberry-blonde';
  aleister.eyes.color = 'glacial-blue';
  const yaga = createEmptyCharacterDNA('Masamichi Yaga');
  yaga.hair.color = 'dark';
  const soloCue = {
    ...cue,
    character: 'Masamichi Yaga',
    subjectCategory: 'male' as const,
    poseExpressionId: 'idle',
    visualDescription: 'Over-the-shoulder view past Aleister toward Masamichi Yaga seated across the wooden desk.',
    ensembleSubjects: [
      { name: 'Masamichi Yaga', appearance: 'stocky man with dark hair' },
      { name: 'Aleister Crowley', appearance: 'unruly strawberry-blonde hair, glacial-blue eyes' },
    ],
  };
  const brief = buildVisualBrief(
    DEFAULT_CONFIG,
    { ...scene, cast: ['Masamichi Yaga', 'Aleister Crowley'] },
    soloCue as any,
    undefined,
    { [aleister.id]: aleister, [yaga.id]: yaga },
  );
  assert.match(brief.action, /Aleister \(.*strawberry-blonde/i);
});
