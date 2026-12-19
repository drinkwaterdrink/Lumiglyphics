import { compactImageRequest } from './image-review.js';
import {resolveImagePromptProfile} from '../../shared/image-prompt-profile.js';
import { describe, expect, test } from "bun:test";
import { ImageReviewGate, applyImageEdits, safeImageParameters, safeImageHistory } from "./image-review.js";
import {normalizeConfig} from '../../config.js';
import {templateSnapshot} from '../../shared/image-templates.js';
import {sharedStyleSnapshot} from '../../shared/shared-style-snapshot.js';

const request = { connection_id: "nano", prompt: "original", negativePrompt: "blurry", model: "model-a", parameters: { seed: 12, width: 1024 }, owner_chat_id: "chat", userId: "alice" };
const meta = { provider: "nanogpt", connectionRevision: 3 };

test("missing or swapped ensemble DNA holds the selected draft for correction", async () => {
  const records: any[] = [];
  const gate = new ImageReviewGate(async record => { records.push(record); });
  const pending = gate.prepare("ensemble", 0, {
    ...request, prompt: "Mira: silver hair\nDarby",
    ensembleCast: [{ name: "Mira", appearance: "silver hair" }, { name: "Darby", appearance: "purple hair" }],
  }, meta, false, new AbortController().signal);
  const preview = records[0];
  expect(preview.state).toBe("review");
  expect(() => gate.decide(preview.requestId, "generate", { prompt: "Mira: purple hair\nDarby: silver hair" })).toThrow("missing");
  expect(records).toHaveLength(1);
  expect(gate.decide(preview.requestId, "generate", { prompt: "Darby: purple hair\nMira: silver hair" })).toBe(true);
  expect((await pending).prompt).toBe("Darby: purple hair\nMira: silver hair");
});

test('saved style snapshots survive history; invalid optional snapshots do not discard the valid request or brief',async()=>{
 const config=normalizeConfig({promptPrefix:'Saved ink style',promptSuffix:'Saved paper texture',negativePrompt:'logo'});
 const template=templateSnapshot(config.imageTemplates[0]!);
 const metadata={template,selectionReason:'Default template',format:'description' as const,trackerStatus:'disabled' as const,sharedStyle:sharedStyleSnapshot(config,template),brief:{scene:'Library',subjects:'Mira',action:'Reading',composition:'Portrait',lighting:'Daylight',subjectMode:'one' as const,framing:'portrait' as const,referencePolicy:'character' as const,sources:[],conflicts:[]}};
 const records:any[]=[];const gate=new ImageReviewGate(async record=>{records.push(record);});
 const pending=gate.prepare('style-job',0,request,{...meta,imagePromptMetadata:metadata,regeneratePrompt:async draft=>({...draft,prompt:'Rewritten saved style prompt'})},true,new AbortController().signal);
 await Promise.resolve();config.promptPrefix='A different current style';
 expect(await gate.regenerate(records[0].requestId)).toBe(true);
 expect(safeImageHistory(records)[0]?.imagePromptMetadata?.sharedStyle?.prefix.text).toBe('Saved ink style');
 expect(records.at(-1).imagePromptMetadata.sharedStyle.prefix.text).toBe('Saved ink style');
 const damaged={...records.at(-1),imagePromptMetadata:{...metadata,sharedStyle:{version:99}}};
 const recovered=safeImageHistory([damaged])[0]!;
 expect(recovered.prompt).toBe('Rewritten saved style prompt');expect(recovered.imagePromptMetadata?.brief.scene).toBe('Library');
 expect(recovered.imagePromptMetadata?.sharedStyle).toBeUndefined();
 gate.decide(records.at(-1).requestId,'generate',{});
 expect((await pending).prompt).toBe('Rewritten saved style prompt');
});

test('automatic adaptation failure survives history but clears after a successful fit',async()=>{
 const records:any[]=[];const gate=new ImageReviewGate(async record=>{records.push(record);});
 const pending=gate.prepare('job',0,request,{...meta,promptAdaptationError:'Automatic adaptation failed: identity facts need more space.',regeneratePrompt:async draft=>({...draft,prompt:'A silver-haired traveller.',negativePrompt:''})},true,new AbortController().signal);
 await Promise.resolve();
 expect(safeImageHistory(records)[0]?.promptAdaptationError).toContain('identity facts');
 expect(await gate.regenerate(records[0].requestId)).toBe(true);
 expect(records.at(-1).promptAdaptationError).toBeUndefined();
 gate.decide(records.at(-1).requestId,'generate',{});await pending;
});

describe("image request review", () => {
  test("preview validates an edit without dispatch and only the replacement can be approved", async () => {
    const records: Array<{id: string; replaces: string | undefined; state: string}> = [];
    let dispatched = false;
    const gate = new ImageReviewGate(async (record, replaces) => {
      records.push({id: record.requestId, replaces, state: record.state});
    });
    const pending = gate.prepare("job", 0, request, meta, true, new AbortController().signal)
      .then(approved => { dispatched = true; return approved; });
    const original = records[0]!.id;
    await expect(gate.revise(original, {prompt: " "})).rejects.toThrow("nonempty");
    expect(records).toHaveLength(1);
    const preview = gate.revise(original, {prompt: "Edited", parameters: {seed: 42}});
    expect(gate.decide(original, "generate", {})).toBe(false);
    expect(await preview).toBe(true);
    const revised = records[1]!;
    expect(revised).toMatchObject({replaces: original, state: "review"});
    expect(revised.id).not.toBe(original);
    expect(dispatched).toBe(false);
    expect(gate.decide(revised.id, "generate", {})).toBe(true);
    expect(gate.decide(revised.id, "generate", {})).toBe(false);
    expect(await pending).toMatchObject({prompt: "Edited", negativePrompt: "blurry", parameters: {seed: 42, width: 1024}});
  });

  test("holds without dispatch and claims exactly the edited request once", async () => {
    const records: any[] = [];
    const gate = new ImageReviewGate(async (record) => { records.push(record); });
    const pending = gate.prepare("job", 0, request, meta, true, new AbortController().signal);
    await Promise.resolve();
    expect(records.at(-1).state).toBe("review");
    const id = records.at(-1).requestId;
    expect(gate.decide(id, "generate", { prompt: "edited", negativePrompt: "text", parameters: { seed: 99 } })).toBe(true);
    expect(gate.decide(id, "generate", { prompt: "duplicate" })).toBe(false);
    const approved = await pending;
    expect(approved.prompt).toBe("edited");
    expect(approved.parameters).toEqual({ seed: 99, width: 1024 });
    expect(request.prompt).toBe("original");
    expect(records.at(-1).state).toBe("approved");
    expect(records.at(-1).prompt).toBe("edited");
  });

  test("automatic mode records the final request without waiting", async () => {
    const records: any[] = [];
    const gate = new ImageReviewGate(async (record) => { records.push(record); });
    expect((await gate.prepare("job", 0, request, meta, false, new AbortController().signal)).prompt).toBe("original");
    expect(records.at(-1).state).toBe("prepared");
  });

  test("skip and cancellation release pending approvals without a usable request", async () => {
    const records: any[] = [];
    const gate = new ImageReviewGate(async (record) => { records.push(record); });
    const controller = new AbortController();
    const pending = gate.prepare("job", 0, request, meta, true, controller.signal);
    const observed = pending.catch((error) => error);
    await Promise.resolve();
    controller.abort();
    expect((await observed).name).toBe("AbortError");
    expect(gate.decide(records[0].requestId, "generate", {})).toBe(false);
    const skipped = gate.prepare("job2", 1, request, meta, true, new AbortController().signal);
    const skipError = skipped.catch((error) => error);
    await Promise.resolve();
    gate.decide(records.at(-1).requestId, "skip", {});
    expect((await skipError).name).toBe("AbortError");
    expect(records.at(-1).state).toBe("skipped");
  });

  test("redacts credentials and binary references and forbids reserved overrides", () => {
    expect(safeImageParameters({ seed: 1, api_key: "secret", referenceImages: ["data:image/png;base64,abc"], nested: { authorization: "secret", quality: "high" } })).toEqual({ seed: 1, nested: { quality: "high" } });
    expect(() => applyImageEdits(request, { parameters: { referenceImages: ["evil"] } })).toThrow();
    expect(() => applyImageEdits(request, { prompt: " " })).toThrow();
    expect(() => applyImageEdits(request, { parameters: JSON.parse('{"__proto__":{"x":1}}') })).toThrow();
    expect(safeImageParameters({ resolvedSourceImages: [{ data: "small-base64", mimeType: "image/png" }], image_size: "2K" })).toEqual({ image_size: "2K" });
    expect(() => applyImageEdits(request, { parameters: { resolvedSourceImages: [{ data: "injected" }] } })).toThrow();
  });

  test("structured captions remain consistent with edited positive and negative text", () => {
    const edited = applyImageEdits({ ...request, parameters: { v4_prompt: { caption: { base_caption: "old", char_captions: [] } }, v4_negative_prompt: { caption: { base_caption: "old negative", char_captions: [] } } } }, { prompt: "new", negativePrompt: "new negative" });
    expect((edited.parameters as any).v4_prompt.caption.base_caption).toBe("new");
    expect((edited.parameters as any).v4_negative_prompt.caption.base_caption).toBe("new negative");
  });
  test("omitted values never become replacement parameters", () => {
    const input = { ...request, parameters: { note: "x".repeat(5000), seed: 4 } };
    const visible = safeImageParameters(input.parameters);
    expect(visible).toEqual({ seed: 4 });
    expect(applyImageEdits(input, { parameters: visible }).parameters?.note).toBe(input.parameters.note);
    const nested = { ...request, parameters: { imageConfig: { image_size: "2K" }, options: { referenceImages: ["opaque-reference"], seed: 4 } } };
    const safe = safeImageParameters(nested.parameters);
    expect(safe.imageConfig).toEqual({ image_size: "2K" });
    expect((applyImageEdits(nested, { parameters: safe }).parameters as any).options.referenceImages).toEqual(["opaque-reference"]);
  });
  test("history is bounded and retains active drafts before large older attempts", () => {
    const base = { requestId: "waiting", jobId: "job", paragraphIndex: 0, state: "review", prompt: "x".repeat(32000), negativePrompt: "y".repeat(32000), model: "model", provider: "nanogpt", connectionId: "nano", parameters: { api_key: "secret", seed: 4 }, referenceSummary: "none", createdAt: "now" };
    const history = safeImageHistory([base, ...Array.from({ length: 20 }, (_, index) => ({ ...base, state: "approved", requestId: String(index) })), { state: "review", parameters: null }]);
    expect(history.some((record) => record.requestId === "waiting")).toBe(true);
    expect(JSON.stringify(history).length).toBeLessThan(512100);
    expect(history[0]?.parameters).toEqual({ seed: 4 });
    expect(safeImageHistory(Array.from({ length: 50 }, (_, index) => ({ ...base, prompt: "short", negativePrompt: "short", requestId: String(index) })))).toHaveLength(32);
  });
});

test('oversize automatic requests are held for editing, and cannot be approved over 3000',async()=>{
 const records:any[]=[];const gate=new ImageReviewGate(async r=>{records.push(r);});
 const controller=new AbortController();const pending=gate.prepare('limit-job',0,{prompt:'x'.repeat(3111)},{provider:'nanogpt'},false,controller.signal);
 await Promise.resolve();expect(records[0]?.state).toBe('review');
 expect(()=>gate.decide(records[0]!.requestId,'generate',{prompt:'x'.repeat(3001)})).toThrow('3,000');
 expect(gate.decide(records[0]!.requestId,'generate',{prompt:'Detailed silver-haired character in an observatory.'})).toBe(true);
 expect((await pending).prompt).toContain('silver-haired');
});

test('combined oversize automatic requests hold even when each field fits',async()=>{
 const records:any[]=[]; const gate=new ImageReviewGate(async r=>{records.push(r);});
 const pending=gate.prepare('combined',0,{prompt:'x'.repeat(2800),negativePrompt:'y'.repeat(201)},{provider:'nanogpt'},false,new AbortController().signal);
 await Promise.resolve();expect(records[0]?.state).toBe('review');
 expect(()=>gate.decide(records[0]!.requestId,'generate',{})).toThrow('Combined');
 expect(gate.decide(records[0]!.requestId,'generate',{negativePrompt:'y'.repeat(200)})).toBe(true);
 expect((await pending).negativePrompt?.length).toBe(200);
});

test('negative dedupe alone preserves repeated positive emphasis verbatim',()=>{
 const prompt='Important identity.\n'.repeat(140);const request={prompt,negativePrompt:'blur, '.repeat(100)};
 const compact=compactImageRequest(request);
 expect(compact.prompt).toBe(prompt);expect(compact.negativePrompt).toBe('blur');
});


test('frozen model budgets survive history and enforce small and large approvals',async()=>{
 const profile=resolveImagePromptProfile('nanogpt','unknown',{imagePromptBudgetOverride:true,imagePromptBudget:6000});
 const records:any[]=[];const gate=new ImageReviewGate(async r=>{records.push(r);});
 const prompt='Unique identity and material detail. '.repeat(130);
 const pending=gate.prepare('large',0,{prompt,promptProfile:profile},{provider:'nanogpt'},true,new AbortController().signal);
 await Promise.resolve();expect(records[0].prompt).toBe(prompt);
 expect(safeImageHistory(records)[0]?.promptProfile?.maxCharacters).toBe(6000);
 expect(()=>gate.decide(records[0].requestId,'generate',{negativePrompt:'y'.repeat(2000)})).toThrow('6,000');
 gate.decide(records[0].requestId,'generate',{});expect((await pending).prompt).toBe(prompt);
 const small=resolveImagePromptProfile('nanogpt','z-image-turbo');
 const next=gate.prepare('small',0,{prompt:'x'.repeat(1300),promptProfile:small,parameters:{size:'1024*1024'}},{provider:'nanogpt'},false,new AbortController().signal);
 await Promise.resolve();const record=records.at(-1);expect(record.state).toBe('review');
 expect(()=>gate.decide(record.requestId,'generate',{})).toThrow('1,200');
 gate.decide(record.requestId,'generate',{prompt:'A traveller.'});await next;
});

test('positive-only endpoints hold negative constraints for adaptation instead of discarding them',async()=>{
 const profile=resolveImagePromptProfile('nanogpt','blackforestlabs/flux-3/klein/text-to-image');
 const records:any[]=[];const gate=new ImageReviewGate(async r=>{records.push(r);});
 const pending=gate.prepare('positive',0,{prompt:'A quiet station.',negativePrompt:'crowds',promptProfile:profile},{provider:'nanogpt'},false,new AbortController().signal);
 await Promise.resolve();expect(records[0].negativePrompt).toBe('crowds');
 expect(()=>gate.decide(records[0].requestId,'generate',{})).toThrow('positive-only');
 gate.decide(records[0].requestId,'generate',{prompt:'An empty quiet station.',negativePrompt:''});await pending;
});


test('review size edits reject invalid native values before resolving the approval',async()=>{
 const profile=resolveImagePromptProfile('nanogpt','nano-banana-2');
 const records:any[]=[];const gate=new ImageReviewGate(async r=>{records.push(r);});
 const parameters={size:'1k',aspectRatio:'9:16',rawRequestOverride:{aspect_ratio:'9:16'},_lumiglyphicsCatalogOutput:true};
 const pending=gate.prepare('size',0,{prompt:'A quiet library.',negativePrompt:'blur',promptProfile:profile,parameters},{provider:'nanogpt'},true,new AbortController().signal);
 await Promise.resolve();const id=records[0].requestId;
 expect(()=>gate.decide(id,'generate',{parameters:{size:'8k'}})).toThrow('8k');
 expect(()=>gate.decide(id,'generate',{parameters:{aspectRatio:'6:1'}})).toThrow('ratio');
 expect(gate.decide(id,'generate',{parameters:{size:'2k',aspectRatio:'1:1'}})).toBe(true);
 expect((await pending).parameters?.rawRequestOverride).toEqual({aspect_ratio:'1:1'});
});

test("cancel a held rewrite without cancelling approval or accepting late wording",async()=>{
 const records:any[]=[];
 const gate=new ImageReviewGate(async r=>{records.push(r);});
 let finish!:()=>void;
 let signal:AbortSignal|undefined;
 const pending=gate.prepare("held",0,request,{...meta,enrichPrompt:async (draft,_g,_p,s)=>{
   signal=s;
   await new Promise<void>(resolve=>finish=resolve);
   return {...draft,prompt:"late"};
 }},true,new AbortController().signal);
 const id=records[0].requestId;
 const operation=gate.enrich(id,"cool light");
 expect(gate.cancelRewrite("held","other")).toBe(false);
 expect(gate.cancelRewrite("held",id)).toBe(true);
 expect(signal?.aborted).toBe(true);
 finish();
 await expect(operation).rejects.toThrow("cancelled");
 expect(records).toHaveLength(1);
 expect(gate.decide(id,"generate",{})).toBe(true);
 expect((await pending).prompt).toBe("original");
});
