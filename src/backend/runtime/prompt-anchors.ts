import type {PromptProtection} from './prompt-protection.js';

export type PromptAnchors={
  entries:Array<{token:string;text:string}>;
  pinnedEntries?:Array<{token:string;text:string}>;
  expandedCharacters:number;
  maskedPrompt:string;
};

/**
 * Sanitize a user-pinned Prompt Studio clause before embedding it into a target
 * diffusion dialect (strips leading negative directives for positive-only models
 * and rewrites `"photorealistic"` to `"lifelike natural"` for FLUX.3 Klein).
 */
export function sanitizePinnedClauseForDialect(clause:string,dialect?:string):string {
  let clean=clause.replace(/\s+/g,' ').trim();
  if(!clean)return '';
  const positiveOnly=dialect==='flux3-klein'||dialect==='ideogram-v4';
  if(positiveOnly){
    clean=clean.replace(/^--no\s+/i,'').replace(/^(?:without|avoid|no)\s+/i,'').trim();
  }
  if(dialect==='flux3-klein'){
    clean=clean.replace(/\bphotorealistic\b/gi,'lifelike natural');
  }
  return clean;
}

/** The writer controls visual direction, not the spelling/ownership of identity
 * or user-pinned clauses. Expand opaque markers locally before budget checks. */
export function createPromptAnchors(
  prompt:string,
  protection:PromptProtection,
  pinnedClauses?:readonly string[],
  options?:{dialect?:string;maxPinnedCharacters?:number;style?:{prefix?:string|undefined;suffix?:string|undefined}|undefined}
):PromptAnchors{
 const blocks=protection.exact?[protection.exact]:protection.subjects.length?
  protection.subjects.map(subject=>`${subject.name}: ${subject.facts.join(', ')}`):protection.facts.length?[protection.facts.join('; ')]:[];
 let namespace=0;while(prompt.includes(`[[LG_CAST_${namespace}_`)||prompt.includes(`[[LG_PIN_${namespace}_`))namespace++;
 const entries=blocks.map((text,index)=>({token:`[[LG_CAST_${namespace}_${index}]]`,text}));
 let maskedPrompt=prompt;
 for(const entry of [...entries].sort((a,b)=>b.text.length-a.text.length)){
  if(maskedPrompt.includes(entry.text)){
   maskedPrompt=maskedPrompt.split(entry.text).join(entry.token);
   continue;
  }
  const commaVariant=entry.text.replace(/;\s+/g,', ');
  if(maskedPrompt.includes(commaVariant)){
   maskedPrompt=maskedPrompt.split(commaVariant).join(entry.token);
   continue;
  }
  const semiVariant=entry.text.replace(/,\s+/g,'; ');
  if(maskedPrompt.includes(semiVariant)){
   maskedPrompt=maskedPrompt.split(semiVariant).join(entry.token);
  }
 }

 const pinnedEntries:Array<{token:string;text:string}>=[];
 const maxPinnedBudget=options?.maxPinnedCharacters??750;
 let usedPinnedChars=0;
 const seenPinned=new Set<string>();
 for(const rawClause of pinnedClauses??[]){
  const text=sanitizePinnedClauseForDialect(rawClause,options?.dialect);
  if(!text)continue;
  const key=text.toLowerCase();
  if(seenPinned.has(key))continue;
  if(entries.some(e=>e.text.toLowerCase().includes(key)))continue;
  if(usedPinnedChars>0&&usedPinnedChars+text.length>maxPinnedBudget)continue;
  seenPinned.add(key);
  const token=`[[LG_PIN_${namespace}_${pinnedEntries.length}]]`;
  if(maskedPrompt.includes(text)){
   maskedPrompt=maskedPrompt.split(text).join(token);
  }else if(rawClause.trim()&&maskedPrompt.includes(rawClause.trim())){
   maskedPrompt=maskedPrompt.split(rawClause.trim()).join(token);
  }else{
   maskedPrompt=maskedPrompt.trim()?`${maskedPrompt.trim()}, ${token}`:token;
  }
  pinnedEntries.push({token,text});
  usedPinnedChars+=text.length;
 }

 // Bind each literal placement independently. Never reconstruct a slot that
 // the user removed, or replace a substring of a longer word.
 const styleFields=[...new Set([options?.style?.prefix,options?.style?.suffix]
   .map(value=>value?.trim()??'').filter(Boolean))].sort((a,b)=>b.length-a.length);
 for(const text of styleFields){
  if(text.includes('[[LG_'))continue;
  const escaped=text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  maskedPrompt=maskedPrompt.split(/(\[\[LG_(?:CAST|PIN)_\d+_\d+\]\])/g).map((part,index)=>index%2?part:part.replace(new RegExp('(?<![\\p{L}\\p{N}])'+escaped+'(?![\\p{L}\\p{N}])','gu'),()=>{
   if(pinnedEntries.length>=40)throw new Error('Too many repeated style placements to rewrite safely. Your draft is retained.');
   const token=`[[LG_PIN_${namespace}_${pinnedEntries.length}]]`;
   pinnedEntries.push({token,text});
   return token;
  })).join('');
 }
 const allEntries=[...entries,...pinnedEntries];
 return {
  entries,
  ...(pinnedEntries.length?{pinnedEntries}:{}),
  expandedCharacters:allEntries.reduce((sum,entry)=>sum+entry.text.length+1,0)-(allEntries.length?1:0),
  maskedPrompt
 };
}
export function expandPromptAnchors(prompt:string,anchors:PromptAnchors,negative=''):{prompt:string;usedAnchors:boolean}{
 const castMarker=/\[\[LG_CAST_\d+_\d+\]\]/g;
 const pinMarker=/\[\[LG_PIN_\d+_\d+\]\]/g;
 if(negative.includes('[[LG_CAST_'))throw new Error('Identity anchors belong in the positive prompt, never the negative prompt.');
 if(negative.includes('[[LG_PIN_'))throw new Error('Pinned clauses belong in the positive prompt, never the negative prompt.');
 if(prompt.replace(castMarker,'').includes('[[LG_CAST_'))throw new Error('Malformed identity anchor in the rewritten prompt. Copy the supplied tokens exactly.');
 if(prompt.replace(pinMarker,'').includes('[[LG_PIN_'))throw new Error('Malformed pinned clause token in the rewritten prompt. Copy the supplied tokens exactly.');
 const suppliedCast=[...prompt.matchAll(castMarker)].map(match=>match[0]);
 const suppliedPins=[...prompt.matchAll(pinMarker)].map(match=>match[0]);
 const pinned=anchors.pinnedEntries??[];
 if(!suppliedCast.length&&!suppliedPins.length){
  const required=new Map<string,number>();
  for(const p of pinned){
   const key=p.text.toLowerCase();
   const count=(required.get(key)??0)+1;
   required.set(key,count);
   if(prompt.toLowerCase().split(key).length-1<count){
    throw new Error(`Required pinned clause "${p.text}" was omitted from the rewritten prompt.`);
   }
  }
  return {prompt,usedAnchors:false};
 }
 for(const token of suppliedCast)if(!anchors.entries.some(entry=>entry.token===token))throw new Error('Unknown identity anchor in the rewritten prompt.');
 for(const token of suppliedPins)if(!pinned.some(entry=>entry.token===token))throw new Error('Unknown pinned clause anchor in the rewritten prompt.');
 // Repair deterministically instead of failing: a retry costs a whole extra model
 // call, and the application owns these blocks anyway. Drop repeated tokens after
 // the first and append any omitted token so every identity/pin block is injected
 // exactly once.
 for(const entry of [...anchors.entries,...pinned]){
  const first=prompt.indexOf(entry.token);
  if(first<0){prompt=`${prompt.trimEnd()}${prompt.trim()?', ':''}${entry.token}`;continue;}
  const head=prompt.slice(0,first+entry.token.length);
  const tail=prompt.slice(first+entry.token.length).split(entry.token).join('').replace(/\s+,/g,',').replace(/,\s*,/g,',');
  prompt=head+tail;
 }
 for(const entry of [...anchors.entries,...pinned])prompt=prompt.replace(entry.token,()=>entry.text);
 return {prompt,usedAnchors:suppliedCast.length>0};
}
