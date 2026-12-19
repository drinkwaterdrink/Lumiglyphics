import {z} from 'zod';
import {TEXT_EFFECT_TAG_PATTERN} from '../../shared/text-effects.js';

const label = z.string().trim().min(1).max(100).regex(/^[\p{L}\p{N} .’'-]+$/u);
const schema = z.object({
  paragraphIndex:z.number().int().nonnegative(), subject:label,
  characterId:z.string().trim().min(1).max(160).optional(),
  slot:z.enum(['wardrobe','hair','mark']).optional(),
  operation:z.enum(['add','remove','replace','modify','hold','drop','transfer']),
  item:label, value:label.optional(), recipient:label.optional(),
  evidence:z.string().trim().min(3).max(220)
}).strict();

const verbs = {
  add:/\b(?:puts? on|wears?|dons?|slips? on|adds?)\b/i,
  remove:/\b(?:removes?|removed|takes? off|took off|sheds?|discarded|shrugs? off)\b/i,
  replace:/\b(?:changes? into|changed into|replaces?|swaps? for)\b/i,
  modify:/\b(?:rolls?|rolled|tie|ties|tied|braids?|braided|soaks?|soaked|wets?|wet|stained|bloodied|muddy|unzips?|unzipped)\b/i,
  hold:/\b(?:picks? up|picked up|holds?|held|takes?|took|grabs?)\b/i,
  drop:/\b(?:drops?|dropped|releases?|sets? down|puts? down)\b/i,
  transfer:/\b(?:hands?|handed|gives?|gave|passes?|passed)\b/i
};

/** Match the planner's plain paragraph but return offsets in the saved paragraph.
 * Repeated spans cannot identify a unique depicted instant. */
export function evidenceSpan(source:string, anchor?:string) {
  if (!anchor)return;
  const omitted:Array<{at:number;length:number}>=[];
  let skipped=0;
  const plain=source.replace(new RegExp(TEXT_EFFECT_TAG_PATTERN.source,'gi'),(tag,...args)=>{
    const offset=args[args.length-2] as number;
    omitted.push({at:offset-skipped,length:tag.length});
    skipped+=tag.length;
    return '';
  });
  const start=plain.indexOf(anchor);
  if(start<0||plain.lastIndexOf(anchor)!==start)return;
  const end=start+anchor.length;
  return {
    start:start+omitted.reduce((n,t)=>n+(t.at<=start?t.length:0),0),
    end:end+omitted.reduce((n,t)=>n+(t.at<end?t.length:0),0)
  };
}
export function spanEnd(source:string,anchor?:string){return evidenceSpan(source,anchor)?.end;}
export function orderedChanges(raw:readonly unknown[], source:readonly string[], resolve:(label:string,before:string,id?:string)=>string|undefined) {
  return raw.slice(0,64).flatMap(input=>{
    const parsed=schema.safeParse(input);
    if(!parsed.success)return [];
    const change=parsed.data;
    const text=source[change.paragraphIndex];
    if(!text)return [];
    const span=evidenceSpan(text,change.evidence);
    if(!span)return [];
    const {start,end}=span;
    const before=text.slice(0,start);
    if((before.match(/"/g)?.length??0)%2 || before.lastIndexOf('“')>before.lastIndexOf('”'))return [];
    const clause=(before.split(/[.!?\n]/).at(-1)??'')+change.evidence;
    if(/["“”]|\b(?:not|never|no|would|could|might|will|if|should|plans?|intends?|remembers?|imagines?|recalled|like|wishes?|asks?|reaches?)\b|n['’]t\b/i.test(clause))return [];
    const subject=resolve(change.subject,before,change.characterId);
    if(change.slot && change.slot!=="wardrobe" && !["modify","add","remove"].includes(change.operation))return [];
    const recipient=change.recipient && resolve(change.recipient,before);
    const tokens=(s:string)=>s.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
    const phrase=(s:string)=>' '+tokens(s).join(' ')+' ';
    const contains=(s:string,part:string)=>tokens(part).length>0 && phrase(s).includes(phrase(part));
    const verb=verbs[change.operation].exec(change.evidence);
    if(!subject || !verb || !phrase(change.evidence.slice(0,verb.index)).endsWith(phrase(change.subject))
      || !contains(change.evidence,change.item))return [];
    if(change.operation==='transfer' && (!recipient||recipient===subject||
      !contains(change.evidence.slice(verb.index),change.recipient!)))return [];
    if(change.operation==='modify'){
      if(!change.value || !contains(change.value,change.item))return [];
      const stem=(s:string)=>/^ti(?:e|es|ed)$/.test(s)?'tie':s.replace(/(?:ed|s)$/,'');
      const supported=new Set(tokens(change.evidence).map(stem));
      if(tokens(change.value).some(word=>!supported.has(stem(word))))return [];
    }
    return [{...change,subject,recipient,start,end}];
  }).sort((a,b)=>a.paragraphIndex-b.paragraphIndex||a.end-b.end);
}

export function updateLayers(current:string|null|undefined, change:ReturnType<typeof orderedChanges>[number]):string|null {
  const {operation,item,value}=change;
  if(operation==='replace')return item;
  const layers=current?.split(/\s*(?:,|;|\bover\b)\s*/i).filter(Boolean)??[];
  const part=item.toLowerCase();
  const matches=(layer:string)=>layer.toLowerCase()===part||layer.toLowerCase().endsWith(' '+part);
  if(operation==='remove' && layers.filter(matches).length!==1)return current??null;
  const retained=layers.filter(l=>!matches(l));
  if(operation==='add')retained.push(item);
  if(operation==='modify' && value)retained.push(value);
  return retained.join(', ').slice(0,600);
}
