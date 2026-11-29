import { describe, expect, test } from "bun:test";
import type { ChatMessageDTO, SpindleAPI } from "lumiverse-spindle-types";
import { DEFAULT_CONFIG } from "../../config.js";
import { emptySingleCharacter } from "../core/visual-state.js";
import { compileImagePrompt,createAssetJobs,generateAssets } from "./images.js";
import { planTurn } from "./planner.js";

const message: ChatMessageDTO & { role: "assistant" } = {
  id: "assistant-fallback",
  chat_id: "chat-1",
  index_in_chat: 2,
  is_user: false,
  name: "Mira",
  content: "Mira raises the lantern.",
  send_date: 1,
  swipe_id: 0,
  swipes: ["Mira raises the lantern."],
  swipe_dates: [1],
  extra: {},
  parent_message_id: "user-1",
  branch_id: null,
  created_at: 1,
  role: "assistant"
};

type PlannerBehaviour = "success" | "fail" | "emptyCharacters";

function spindleFor(
  behaviour: PlannerBehaviour,
  captured: { systemMessage: string; userMessage?: string },
  options: { plannerCharacterName?: string; plannerCharacterDescription?: string; noCard?: boolean; cardName?: string; cardDescription?: string; sceneCharacter?: string } = {}
): SpindleAPI {
  return {
    chats: { get: async () => ({ character_id: options.noCard ? null : "character-1" }) },
    characters: {
      get: async () => ({
        id: "character-1",
        name: options.cardName ?? "Mira",
        description: options.cardDescription ?? "silver hair, green eyes, red wool coat",
        personality: "careful",
        scenario: "old observatory",
        creator_notes: "keep the red coat",
        tags: options.cardDescription ? [] : ["silver hair", "red coat"],
        world_book_ids: [],
        extensions: {}
      })
    },
    personas: { getActive: async () => null },
    connections: {
      get: async () => null,
      list: async () => []
    },
    generate: {
      raw: async (request: { messages: Array<{ role: string; content: string }> }) => {
        captured.systemMessage = request.messages[0]?.content ?? "";
        captured.userMessage = request.messages[1]?.content ?? "";
        if (behaviour === "fail") throw new Error("planner unavailable");
        return { content: JSON.stringify({
          scenes: [{
            startParagraph: 0,
            boundary: {
              claimedNewScene: true,
              reason: "initial",
              location: "Observatory",
              timeOfDay: "night",
              majorTimeJump: false,
              environmentReplacement: false,
              forced: false
            },
            environment: {
              location: "Observatory",
              timeOfDay: "night",
              weather: null,
              lighting: "lantern light",
              description: "An old observatory",
              persistentElements: ["brass telescope"]
            },
            cast: options.sceneCharacter ? [options.sceneCharacter, options.plannerCharacterName ?? "Mira"] : ["Mira"],
            character: options.sceneCharacter,
            basePrompt: "old observatory, brass telescope, lantern light",
            compositionLock: "Mira centered"
          }],
          cues: [{ paragraphIndex: 0, character: options.sceneCharacter, action: "raises a lantern", expression: "alert", promptDelta: "lantern held high" }],
          speakers: options.sceneCharacter ? [{ paragraphIndex: 0, name: options.sceneCharacter }] : [],
          choices: [],
          characters: behaviour === "emptyCharacters"
            ? []
            : [{ name: options.plannerCharacterName ?? "Mira", description: options.plannerCharacterDescription ?? "silver hair, green eyes, red wool coat" }]
        }) };
      }
    },
    log: { warn() {} }
  } as unknown as SpindleAPI;
}

function plan(
  spindle: SpindleAPI,
  singleCharacter: ReturnType<typeof emptySingleCharacter>,
  messageOverride: typeof message = message
) {
  return planTurn(spindle, {
    chatId: "chat-1",
    message: messageOverride,
    content: message.content,
    previousScene: null,
    previousContinuity: null,
    recentMessages: [],
    config: DEFAULT_CONFIG,
    singleCharacter,
    characterAppearance: {}
  });
}

test("per-beat mode fills an underspecified planner result up to the picture target", async () => {
  const content = ["Mira raises the lantern.", "The stairs curve below the observatory.", "A brass telescope catches the moonlight.", "The door clicks shut."].join("\n\n");
  const input = {
    chatId: "chat-1", message: {...message, content}, content, previousScene:null, previousContinuity:null,
    recentMessages:[], singleCharacter:emptySingleCharacter(), characterAppearance:{},
  };
  for (const imageGenerationTrigger of ["per-beat", "scene-change"] as const) {
    const config = {...DEFAULT_CONFIG, generateImages:true, useNativeCardImages:false, fillImageTarget:true, maxImagesPerTurn:4, imageGenerationTrigger};
    const planned = await planTurn(spindleFor("success", {systemMessage:""}), {...input, config});
    expect(planned.plan.visualCues.map(cue=>cue.paragraphIndex)).toEqual(imageGenerationTrigger==="per-beat"?[0,1,2,3]:[0]);
  }
  const config={...DEFAULT_CONFIG,generateImages:true,useNativeCardImages:false,maxImagesPerTurn:4};
  const capped=await planTurn(spindleFor("success",{systemMessage:""}),{...input,config});
  expect(capped.plan.visualCues.map(cue=>cue.paragraphIndex)).toEqual([0]);
});

describe("fresh single-character fallback", () => {
  test("repairs a scenario title selected instead of its described NPC", async () => {
    const result = await plan(spindleFor("success", { systemMessage: "" }, {
      cardName: "Rookhaven Academy", cardDescription: "A narrator for an academy scenario. Follow the students' daily lives.",
      plannerCharacterName: "Aleister", plannerCharacterDescription: "brown hair, green eyes, tall man",
      sceneCharacter: "Rookhaven Academy"
    }), emptySingleCharacter(), { ...message, name: "Rookhaven Academy" });
    expect(result.plan.visualCues[0]!.character).toBe("Aleister");
    expect(result.plan.visualCues[0]!.resolvedIdentity).toContain("brown hair");
    expect(result.plan.paragraphSpeakers[0]).toBe("");
  });
  test("seeds exactly one stable protagonist from the character card when the sidecar fails", async () => {
    const captured = { systemMessage: "" };
    const result = await plan(spindleFor("fail", captured), emptySingleCharacter());
    expect(result.usedFallback).toBe(true);
    // Card identity (full description + stable tags) wins over the speaker name
    // fallback: not just "Mira".
    expect(result.singleCharacter.protagonist.name).toBe("Mira");
    expect(result.singleCharacter.protagonist.tags).toEqual(["silver hair", "green eyes", "red wool coat"]);
    const scene = result.plan.scenes[0]!;
    expect(scene.identityPrompt).toBe("silver hair, green eyes, red wool coat");
    expect(scene.identityPrompt).not.toBe("");
    expect(scene.cast).toEqual(["Mira"]);
    // The prompt is not a bare "solo": it carries a nonempty identity/tag block.
    const cue = result.plan.visualCues[0]!;
    const prompt = compileImagePrompt(DEFAULT_CONFIG, scene, cue);
    expect(prompt).toMatch(/One visible (?:woman|character)/);
    expect(prompt).toContain("silver hair, green eyes, red wool coat");
    expect(prompt).not.toContain("identity:");
    expect(prompt).not.toContain("Mira");
    expect(prompt).not.toBe("solo");
  });


  test("uses a valid planner visual extraction before the raw-card fallback", async () => {
    const captured = { systemMessage: "" };
    const result = await plan(spindleFor("success", captured, {
      plannerCharacterDescription: "18-year-old petite girl, golden blonde short hair, brilliant red eyes, black sailor uniform, red sailor ribbon"
    }), emptySingleCharacter());
    expect(result.singleCharacter.protagonist.tags).toEqual([
      "18-year-old petite girl",
      "golden blonde short hair",
      "brilliant red eyes",
      "black sailor uniform",
      "red sailor ribbon"
    ]);
  });

  test("rejects a degraded planner identity and falls back to distilled card visuals", async () => {
    const captured = { systemMessage: "" };
    const result = await plan(spindleFor("success", captured, {
      plannerCharacterDescription: "Mira"
    }), emptySingleCharacter());
    expect(result.singleCharacter.protagonist.tags).toEqual(["silver hair", "green eyes", "red wool coat"]);
  });

  test("seeds the card identity when the planner returns characters: []", async () => {
    const captured = { systemMessage: "" };
    const result = await plan(spindleFor("emptyCharacters", captured), emptySingleCharacter());
    expect(result.usedFallback).toBe(false);
    expect(result.singleCharacter.protagonist.name).toBe("Mira");
    expect(result.singleCharacter.protagonist.tags).toEqual(["silver hair", "green eyes", "red wool coat"]);
    const scene = result.plan.scenes[0]!;
    expect(scene.identityPrompt).toBe("silver hair, green eyes, red wool coat");
    expect(scene.cast).toEqual(["Mira"]);
  });

  test("repeats a stable fallback and never re-seeds once frozen", async () => {
    const capturedA = { systemMessage: "" };
    const capturedB = { systemMessage: "" };
    const capturedC = { systemMessage: "" };
    const runA = await plan(spindleFor("fail", capturedA), emptySingleCharacter());
    const runB = await plan(spindleFor("fail", capturedB), emptySingleCharacter());
    // Two identical fresh fails produce the identical seeded protagonist.
    expect(runB.singleCharacter.protagonist).toEqual(runA.singleCharacter.protagonist);
    // Passing the frozen result back in must leave it untouched (frozen).
    const runC = await plan(spindleFor("fail", capturedC), runA.singleCharacter);
    expect(runC.singleCharacter.protagonist).toEqual(runA.singleCharacter.protagonist);
  });

  test("later planner success never overwrites the frozen fallback-seeded protagonist", async () => {
    const capturedFail = { systemMessage: "", userMessage: "" };
    const capturedSuccess = { systemMessage: "", userMessage: "" };
    const fallback = await plan(spindleFor("fail", capturedFail), emptySingleCharacter());
    expect(fallback.singleCharacter.protagonist.name).toBe("Mira");

    // The next turn the planner succeeds but names a DIFFERENT protagonist.
    const success = await plan(
      spindleFor("success", capturedSuccess, { plannerCharacterName: "Nova", plannerCharacterDescription: "black hair, blue eyes" }),
      fallback.singleCharacter
    );
    expect(success.usedFallback).toBe(false);
    // The frozen card-identity protagonist must win over the planner's new character.
    expect(success.singleCharacter.protagonist.name).toBe("Mira");
    expect(success.singleCharacter.protagonist.tags).toEqual(["silver hair", "green eyes", "red wool coat"]);
    const scene = success.plan.scenes[0]!;
    expect(scene.identityPrompt).toBe("silver hair, green eyes, red wool coat");
    expect(scene.cast).toEqual(["Mira"]);
    // The frozen identity is fed back to the planner in the user turn envelope (keeping system KV-static).
    expect(capturedSuccess.userMessage).toContain("Mira: silver hair, green eyes, red wool coat");
    expect(capturedSuccess.systemMessage).not.toContain("Mira: silver hair, green eyes, red wool coat");
  });

  test("never injects the speaker name as an appearance tag when there is no card", async () => {
    const captured = { systemMessage: "" };
    const result = await plan(spindleFor("fail", captured, { noCard: true }), emptySingleCharacter());
    expect(result.usedFallback).toBe(true);
    // The name is a memory key only; it never becomes an appearance tag.
    expect(result.singleCharacter.protagonist.name).toBe("Mira");
    expect(result.singleCharacter.protagonist.tags).toEqual([]);
    const scene = result.plan.scenes[0]!;
    expect(scene.identityPrompt).toBeNull();
    expect(scene.cast).toEqual(["Mira"]);
    const cue = result.plan.visualCues[0]!;
    const prompt = compileImagePrompt(DEFAULT_CONFIG, scene, cue);
    expect(prompt).not.toContain("identity:");
    expect(prompt).toContain("one visible character");
  });

  test("uses the literal Protagonist when there is no card and no speaker name", async () => {
    const captured = { systemMessage: "" };
    const unnamed = { ...message, name: "" };
    const result = await plan(spindleFor("fail", captured, { noCard: true }), emptySingleCharacter(), unnamed);
    expect(result.usedFallback).toBe(true);
    expect(result.singleCharacter.protagonist.name).toBe("Protagonist");
    // No card and no speaker name: the durable fallback is a name-keyed, tag-free
    // identity, never a name-only appearance tag.
    expect(result.singleCharacter.protagonist.tags).toEqual([]);
    const scene = result.plan.scenes[0]!;
    expect(scene.identityPrompt).toBeNull();
    expect(scene.cast).toEqual(["Protagonist"]);
  });

});


describe("explicit scenario card role", () => {
 test('a present named persona can be pictured when a new scenario has no drawable NPC',async()=>{
  for(const cardRole of ['auto','scenario'] as const){
   const spindle=spindleFor('emptyCharacters',{systemMessage:''},{cardName:'Made in Abyss RPG',cardDescription:'A narrator for an academy scenario.',sceneCharacter:'Made in Abyss RPG',plannerCharacterName:'Aleister Crowley'});
   (spindle.personas as any).getActive=async()=>({id:'persona',name:'Aleister Crowley',description:'black hair, brown eyes'});
   const planningConfig={...DEFAULT_CONFIG,includeCharacterContext:cardRole!=='scenario'};
   const result=await planTurn(spindle,{chatId:'chat-1',message:{...message,name:'Made in Abyss RPG'},content:'Aleister Crowley lands in the courtyard.',previousScene:null,previousContinuity:null,recentMessages:[],config:planningConfig,singleCharacter:emptySingleCharacter(),characterAppearance:{},cardRole});
   const cue=result.plan.visualCues[0]!;
   expect(cue.character).toBe('Aleister Crowley');
   expect(cue.resolvedIdentity).toContain('black hair');
   expect(cue.imageTemplate?.subjectMode).toBe('one');
   expect(cue.imageTemplate?.referencePolicy).toBe('none');
   expect(Object.values(result.characterRegistry).some(entry=>entry.name==='Aleister Crowley')).toBe(false);
   const sent:any[]=[];
   Object.assign(spindle,{userStorage:{getJson:async(_path:string,options:any)=>options.fallback},imageGen:{generate:async(request:any)=>{sent.push(request);return {imageId:'fixture-image'};}}});
   const config={...DEFAULT_CONFIG,referenceAnchoring:false};
   const jobs=await generateAssets(spindle,result.plan,createAssetJobs(result.plan,config),config,new AbortController().signal,()=>{},'fixture-user');
   expect(jobs[0]?.status).toBe('generated');
   expect(sent).toHaveLength(1);
   expect(sent[0].prompt).toContain('black hair');
   expect(sent[0].prompt).not.toContain('Made in Abyss RPG');
  }
 });
 test('opening world-card fallback prepares the established setting instead of an impossible portrait',async()=>{
  const result=await planTurn(spindleFor('emptyCharacters',{systemMessage:''},{cardName:'Made in Abyss RPG',cardDescription:'A narrator for an academy scenario.'}),{chatId:'chat-1',message:{...message,name:'Made in Abyss RPG'},content:'The old observatory contains a brass telescope.',previousScene:null,previousContinuity:null,recentMessages:[],config:DEFAULT_CONFIG,singleCharacter:emptySingleCharacter(),characterAppearance:{},cardRole:'scenario'});
  const cue=result.plan.visualCues[0]!;
  expect(cue.imageTemplate?.subjectMode).toBe('none');
  expect(cue.imageTemplateReason).toContain('No drawable character');
  expect(compileImagePrompt(DEFAULT_CONFIG,result.plan.scenes[0]!,cue)).not.toContain('Made in Abyss RPG');
  expect(cue.resolvedIdentity).toBe('');
  expect(compileImagePrompt(DEFAULT_CONFIG,result.plan.scenes[0]!,cue)).toContain('Observatory');
 });
 test('setting fallback respects disabled environment templates and does not invent scenery after planner failure',async()=>{
  for(const behaviour of ['emptyCharacters','fail'] as const){
   const config=behaviour==='fail'?DEFAULT_CONFIG:{...DEFAULT_CONFIG,imageTemplates:DEFAULT_CONFIG.imageTemplates.map(template=>template.category==='environment'?{...template,enabled:false}:template)};
   const result=await planTurn(spindleFor(behaviour,{systemMessage:''},{cardName:'World narrator',cardDescription:'A narrator for a scenario.'}),{chatId:'chat-1',message:{...message,name:'World narrator'},content:'The courtyard is empty.',previousScene:null,previousContinuity:null,recentMessages:[],config,singleCharacter:emptySingleCharacter(),characterAppearance:{},cardRole:'scenario'});
   expect(result.plan.visualCues[0]?.imageTemplate?.subjectMode).toBe('one');
  }
 });
 test("world-card fallback never draws the wrapper even when it has appearance-like fields", async () => {
  const captured={systemMessage:""};
  const spindle=spindleFor("fail",captured,{cardName:"Rookhaven Academy",cardDescription:"silver hair, green eyes",sceneCharacter:"Rookhaven Academy"});
  const result=await planTurn(spindle,{chatId:"chat-1",message:{...message,name:"Rookhaven Academy"},content:"The courtyard is empty.",previousScene:null,previousContinuity:null,recentMessages:[],config:DEFAULT_CONFIG,singleCharacter:emptySingleCharacter(),characterAppearance:{},cardRole:"scenario"});
  expect(result.singleCharacter.protagonist.name).not.toBe("Rookhaven Academy");
  expect(result.plan.visualCues.some(c=>c.character==="Rookhaven Academy")).toBe(false);
 });
 test("scenario keeps an explicitly described real NPC", async () => {
  const captured={systemMessage:""};
  const result=await planTurn(spindleFor("success",captured,{cardName:"Rookhaven Academy",plannerCharacterName:"Aleister",plannerCharacterDescription:"black hair, brown eyes",sceneCharacter:"Rookhaven Academy"}),{chatId:"chat-1",message:{...message,name:"Rookhaven Academy"},content:"Aleister enters the courtyard.",previousScene:null,previousContinuity:null,recentMessages:[],config:DEFAULT_CONFIG,singleCharacter:emptySingleCharacter(),characterAppearance:{},cardRole:"scenario"});
  expect(result.singleCharacter.protagonist.name).toBe("Aleister");
  expect(result.plan.visualCues[0]?.imageTemplate?.subjectMode).toBe('one');
  expect(result.plan.visualCues.some(c=>c.character==="Rookhaven Academy")).toBe(false);
 });
});


test('explicit scenario rejects a planner inventing an appearance for the card title',async()=>{
 const result=await planTurn(spindleFor('success',{systemMessage:''},{cardName:'Rookhaven Academy',plannerCharacterName:'Rookhaven Academy',plannerCharacterDescription:'silver hair, green eyes',sceneCharacter:'Rookhaven Academy'}),{chatId:'chat-1',message:{...message,name:'Rookhaven Academy'},content:'The courtyard is empty.',previousScene:null,previousContinuity:null,recentMessages:[],config:DEFAULT_CONFIG,singleCharacter:emptySingleCharacter(),characterAppearance:{},cardRole:'scenario'});
 expect(result.plan.visualCues.some(c=>c.character==='Rookhaven Academy')).toBe(false);
 expect(Object.values(result.characterRegistry).some(e=>e.name==='Rookhaven Academy')).toBe(false);
 expect(result.plan.paragraphSpeakers?.some(s=>s==='Rookhaven Academy')).toBe(false);
});


test('explicit Character allows the card subject and does not apply wrapper repair',async()=>{
 const result=await planTurn(spindleFor('success',{systemMessage:''},{cardName:'Mira',cardDescription:'A person with no stated appearance.',plannerCharacterName:'Aleister',plannerCharacterDescription:'black hair, brown eyes',sceneCharacter:'Mira'}),{chatId:'chat-1',message,content:'Mira talks to Aleister.',previousScene:null,previousContinuity:null,recentMessages:[],config:DEFAULT_CONFIG,singleCharacter:emptySingleCharacter(),characterAppearance:{},cardRole:'character'});
 expect(result.plan.visualCues[0]?.character).toBe('Mira');
 expect(result.plan.visualCues[0]?.resolvedIdentity).toBe('');
});
