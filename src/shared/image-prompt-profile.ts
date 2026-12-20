import {z} from 'zod';
import {NANOGPT_PROMPT_CAPABILITIES} from './image-prompt-capabilities.js';
import {ModelOutputCapabilitiesSchema,type ModelOutputCapabilities} from './model-output-capabilities.js';
import {NANOGPT_OUTPUT_CAPABILITIES} from './model-output-catalogue.js';

export const PROMPT_STORAGE_MAX = 65000;
export const ImagePromptProfileSchema = z.object({
 version:z.literal(1), family:z.enum(['flux','qwen','anima','z-image','grok','gpt-image','nano-banana','seedream','minimax','muse','recraft','krea','novelai','generic']),
 maxCharacters:z.number().int().min(256).max(50000),
 source:z.enum(['live','catalogue','fallback','manual']),
 providerLimit:z.number().int().min(256).max(50000).optional(),
 format:z.enum(['description','tags','hybrid']), negativeMode:z.enum(['supported-or-unknown','positive-only']),
 guidance:z.string().max(2400), manualBudget:z.number().int().min(256).max(50000).optional(),
 output:ModelOutputCapabilitiesSchema.optional(),outputSource:z.enum(['live','catalogue']).optional(),outputSummary:z.string().max(1024).optional(),outputManaged:z.boolean().optional(),
}).strict();
export type ImagePromptProfile=z.infer<typeof ImagePromptProfileSchema>;
/** A provider ceiling is not a useful-detail quota. Explicit manual budgets keep
 * their chosen target; automatic large-context routes do not demand pages of padding. */
export function promptBudgetTargets(profile:ImagePromptProfile):{low:number;high:number}{
 const target=profile.manualBudget!==undefined?profile.maxCharacters:Math.min(3000,profile.maxCharacters);
 return {low:target-Math.min(250,Math.floor(target*.15)),high:target-Math.min(100,Math.floor(target*.05))};
}
export type PromptProfileSettings={automaticImagePromptSettings?:boolean;imagePromptBudgetOverride?:boolean;imagePromptBudget?:number;imagePromptFormat?:'description'|'tags';ideogramPromptMode?:'auto'|'json'|'structured-prose'|'off';flux3KleinPromptMode?:'auto'|'pup-caption'|'off';musePromptMode?:'auto'|'muse-2-brief'|'off'};
export function parsePromptCapabilities(value:unknown):Map<string,number>{
 const result=new Map<string,number>();
 const data=(value as {data?:unknown})?.data;
 if(!Array.isArray(data)||data.length>2000)return result;
 for(const item of data){
  const id=item?.id,p=item?.supported_parameters,n=p?.max_prompt_characters;
  if(typeof id==='string'&&id.length<=256&&Number.isInteger(n)&&n>=256&&n<=50000&&p?.prompt_length?.status==='known'&&['utf16_code_units','unicode_code_points'].includes(p.prompt_length.unit))result.set(id,n);
 }
 return result;
}
function family(model:string,provider:string):ImagePromptProfile['family']{
 if(provider==='novelai')return 'novelai';
 if(/(?:^|[\s/_.-])flux(?:[\s/_.-]|\d|$)/.test(model))return 'flux';
 if(/qwen/.test(model))return 'qwen';if(/anima(?:[\s/_.-]|$)/.test(model))return 'anima';
 if(/z[\s_-]?image/.test(model))return 'z-image';if(/grok/.test(model))return 'grok';
 if(/gpt[\s_-]?image|chat[\s_-]?gpt|dall[\s_-]?e/.test(model))return 'gpt-image';
 if(/nano[\s_-]?banana|gemini.*image/.test(model))return 'nano-banana';
 if(/see[\s_-]?dream/.test(model))return 'seedream';if(/minimax/.test(model))return 'minimax';
 if(/recraft/.test(model))return 'recraft';if(/krea/.test(model))return 'krea';
 if(/muse/.test(model))return 'muse';return 'generic';
}
const guidance:Record<ImagePromptProfile['family'],string>={
 flux:'Use direct natural-language visual descriptions (sweet spot 40-120 words; front-load priority): medium, named subjects and action first, then style, spatial relationships, setting, lighting and framing. Wrap exact text in double quotes. Avoid repetitive quality tags and contradictory instructions; adapt negative constraints into positive visual intent.',
 qwen:'Use clear descriptive language (English or Chinese). Associate each named subject with its own appearance and position. State count, spatial relationships, action and any approved exact lettering explicitly; use @Image1/@Image2 when referencing multiple inputs.',
 anima:'Use a hybrid of concise lowercase visual tags with spaces and descriptive English captions. Keep character/series name capitalization. Name each character then describe their own appearance, clothes and action; separate people spatially. Natural-language prompts should use at least two informative sentences when evidence permits. Do not invent score tags or add quality tags without knowing the exact variant; Aesthetic variants differ. This family favors illustration, not reliable photographic realism or long lettering. Preserve requested style intent without promising unsupported fidelity.',
 'z-image':'Use focused, rich natural-language visual direction (optimal 80-250 words): shot framing first, then subject appearance, clothing/materials, environment, lighting, mood and medium. This S3-DiT endpoint ignores negative prompts; weave exclusions positively (e.g. "clean background, free of text"). Avoid quality-tag spam and arbitrary step overrides.',
 grok:'Use a single cohesive, tightly-packed paragraph with semicolons separating subjects and sub-descriptions: primary character/pose/clothing first, then immediate setting, lighting and medium/style anchor. Wrap exact lettering in quotes. Express exclusions as positive visual intent; keep details coherent to prevent attribute bleeding.',
 'gpt-image':'Describe the desired image clearly, with subject identity, action, composition and rendering style separated conceptually. For ensemble or manga, explicitly associate appearances and actions and preserve only supplied exact lettering.',
 'nano-banana':'Describe a coherent scene in natural sentences rather than a keyword list. Include subject/action, shot framing, spatial relationships, light and surface texture. Name what each attached reference controls: identity, composition or style. Preserve each subject identity and wardrobe separately. For edits, state the intended change and what stays fixed. Use exact quoted text only when supplied. Express important exclusions as desired visual properties when possible; never claim an unattached reference exists.',
 seedream:'Write a clear creative brief in natural language (medium & primary focal point first, then spatial relationships, lighting and textures) rather than keyword soup. Keep each character appearance attached to that character, wrap exact typography in double quotes, and name each reference image role if attached.',
 minimax:'Write a director-style scene blueprint: global scene and medium first, explicit spatial layout/positions ("on the left", "in the foreground") next, then subject details, lighting and any verbatim double-quoted text. State exclusions positively.',
 muse:'Write a connected 5-part natural-language brief (shot/medium, subject & single action, physical anchoring, lighting/exposure consequences, layout & text lock). Reference attached inputs as @Image1-@Image10 with shared lighting, avoid negative prompt stacking, and wrap exact lettering in quotes or close with "No lettering.".',
 recraft:'Use structured architectural design direction (up to 10,000 chars on V4/V4.1): state format/medium first, main subject and visual hierarchy second, spatial placement next, and color palette/surface textures last. Wrap exact rendered text in double quotes and keep prompts cohesive without contradicting style cues.',
 krea:'Write clean, flowing natural-language prose starting with the explicit medium/style (e.g. 35mm film photo, digital painting) followed by subject, setting, composition, lighting and texture detail.',
 novelai:'Use version-aware tag syntax and existing native weighting. Keep subject identities distinct. Native tokenizer limits are separate from this character ceiling; do not label character counts as tokens.',
 generic:'Use clear visual descriptions with principal subject and action first. Preserve identity, wardrobe, scene and composition. Model-specific syntax and tokenizer limits are unverified.',
};
export function resolveImagePromptProfile(provider:string|null|undefined,model:string|null|undefined,settings:PromptProfileSettings={},live?:ReadonlyMap<string,number>,liveOutputs?:ReadonlyMap<string,ModelOutputCapabilities>):ImagePromptProfile{
 const p=provider?.trim().toLowerCase()??'',id=model?.trim()??'',f=family(id.toLowerCase(),p),auto=settings.automaticImagePromptSettings!==false;
 const isIdeogram=/ideogram/i.test(id)||/ideogram/i.test(model??'');
 const lowerId=id.toLowerCase();
 const liveLimit=p==='nanogpt'?live?.get(id):undefined;
 const catalogueLimit=p==='nanogpt'?(Object.hasOwn(NANOGPT_PROMPT_CAPABILITIES,id)?NANOGPT_PROMPT_CAPABILITIES[id]:(isIdeogram?10000:undefined)):undefined;
 const providerLimit=liveLimit??catalogueLimit;
 const budget=typeof settings.imagePromptBudget==='number'&&Number.isFinite(settings.imagePromptBudget)?settings.imagePromptBudget:3000;
 const manual=settings.imagePromptBudgetOverride?Math.min(50000,Math.max(256,Math.trunc(budget))):undefined;
 const fallbackTarget=isIdeogram?10000
  :f==='recraft'?(/v3/i.test(lowerId)?1000:10000)
  :f==='muse'?10000
  :f==='grok'?8000
  :f==='minimax'?6000
  :f==='flux'&&/klein/i.test(lowerId)?(/flux[-_./]?3/.test(lowerId)?10000:6000)
  :f==='seedream'?(/lite/i.test(lowerId)?3000:5000)
  :f==='krea'?5000
  :f==='z-image'?1200
  :3000;
 const maximum=Math.min(manual??(auto?providerLimit??fallbackTarget:fallbackTarget),providerLimit??50000);
 const liveOutput=p==='nanogpt'?liveOutputs?.get(id):undefined;
 const output=auto&&p==='nanogpt'?(liveOutput??(Object.hasOwn(NANOGPT_OUTPUT_CAPABILITIES,id)?NANOGPT_OUTPUT_CAPABILITIES[id]:undefined)):undefined;
 const isKnownPositiveOnly=isIdeogram
  ||(f==='recraft'&&!/v3/i.test(lowerId))
  ||f==='krea'||f==='minimax'||f==='muse'||f==='seedream'||f==='grok'
  ||(p==='nanogpt'&&(/^z-image-turbo(?:-lora|-image-to-image)?$/.test(id)||(Boolean(output)&&/^flux-2-/.test(id))||/^blackforestlabs\/flux-3\/(?:klein|pro|dev)(?:\/|$)/.test(id)||/^black-forest-labs\/flux-3\/(?:text-to-image|edit)$/.test(id)));
 return {version:1,family:f,maxCharacters:maximum,source:manual!==undefined?'manual':auto&&providerLimit!==undefined?liveLimit!==undefined?'live':'catalogue':'fallback',
  ...(providerLimit!==undefined?{providerLimit}:{}),...(manual!==undefined?{manualBudget:manual}:{}),
  format:!auto?settings.imagePromptFormat??'description':f==='novelai'?'tags':f==='anima'?'hybrid':'description',
  ...(output?{output,outputSource:liveOutput?'live' as const:'catalogue' as const}:{}),
  negativeMode:auto&&isKnownPositiveOnly?'positive-only':'supported-or-unknown',
  guidance:auto?guidance[f]:`Keep the user's ${settings.imagePromptFormat??'description'} prompt format and weighting syntax.`,};
}
export function promptProfileSummary(profile:ImagePromptProfile):string{
 const source=profile.source==='manual'?'Manual budget':profile.source==='fallback'?profile.providerLimit!==undefined?`Conservative ceiling; published limit ${profile.providerLimit.toLocaleString()}`:'Conservative fallback; endpoint limit unknown':profile.source==='live'?'Live provider metadata':'Verified catalogue snapshot';
 return `${profile.family} · ${profile.format} · ${profile.maxCharacters.toLocaleString()} combined characters · ${source}${profile.manualBudget&&profile.manualBudget>profile.maxCharacters?`; requested ${profile.manualBudget.toLocaleString()}, capped by provider`:''}${profile.negativeMode==='positive-only'?' · positive-only endpoint':''}.`;
}
