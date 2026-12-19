import {z} from 'zod';

const label = z.string().trim().min(1).max(100).regex(/^[\p{L}\p{N} .’'-]+$/u);
const schema = z.object({
  paragraphIndex:z.number().int().nonnegative(), subject:label,
  operation:z.enum(['add','remove','replace','modify','hold','drop','transfer']),
  item:label, value:label.optional(), recipient:label.optional(),
  evidence:z.string().trim().min(3).max(220)
}).strict();

const verbs = {
  add:/\b(?:puts? on|wears?|dons?|slips? on|adds?)\b/i,
  remove:/\b(?:removes?|removed|takes? off|took off|sheds?|discarded|shrugs? off)\b/i,
  replace:/\b(?:changes? into|changed into|replaces?|swaps? for)\b/i,
  modify:/\b(?:rolls?|rolled|ties?|tied|soaks?|soaked|wets?|wet|stained|bloodied|muddy|unzips?|unzipped)\b/i,
  hold:/\b(?:picks? up|picked up|holds?|held|takes?|took|grabs?)\b/i,
  drop:/\b(?:drops?|dropped|releases?|sets? down|puts? down)\b/i,
  transfer:/\b(?:hands?|handed|gives?|gave|passes?|passed)\b/i
};

/** Evidence and cue anchors use the same paragraph string; ambiguous spans never select an instant. */
export function spanEnd(source:string, anchor?:string):number|undefined {
  if (!anchor) return;
  const start=source.indexOf(anchor);
  return start>=0 && source.lastIndexOf(anchor)===start ? start+anchor.length : undefined;
}
export function orderedChanges(raw:readonly unknown[], source:readonly string[], resolve:(label:string)=>string|undefined) {
  return raw.slice(0,64).flatMap(input=>{
    const parsed=schema.safeParse(input);
    if(!parsed.success)return [];
    const change=parsed.data;
    const text=source[change.paragraphIndex];
    if(!text)return [];
    const end=spanEnd(text,change.evidence);
    if(!end)return [];
    const start=end-change.evidence.length;
    const before=text.slice(0,start);
    if((before.match(/"/g)?.length??0)%2 || before.lastIndexOf('“')>before.lastIndexOf('”'))return [];
    const clause=(before.split(/[.!?\n]/).at(-1)??'')+change.evidence;
    if(/["“”]|\b(?:not|never|no|would|could|might|will|if|should|plans?|intends?|remembers?|imagines?|recalled|like|wishes?|asks?|reaches?)\b|n['’]t\b/i.test(clause))return [];
    const subject=resolve(change.subject);
    const recipient=change.recipient && resolve(change.recipient);
    const lower=change.evidence.toLowerCase();
    if(!subject || !verbs[change.operation].test(change.evidence) ||
       !lower.includes(change.item.toLowerCase()) ||
       !lower.includes(change.subject.toLowerCase()))return [];
    if(change.operation==='transfer' && (!recipient||recipient===subject||!lower.includes(change.recipient!.toLowerCase())))return [];
    if(change.operation==='modify' && !change.value)return [];
    return [{...change,subject,recipient,end}];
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
