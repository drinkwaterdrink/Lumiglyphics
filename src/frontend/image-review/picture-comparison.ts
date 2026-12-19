import type {ImageRequestRecord} from '../../shared/image-review.js';
import {visualExcerpt} from '../../shared/visual-excerpt.js';

const safe = (value:string) => visualExcerpt(value)
  .replace(/data:[^,\s]*,[^\s]+|https?:\/\/\S+|(?:bearer\s+|(?:api[_-]?key|token|password)\s*[:=]\s*|sk-)[^\s,]+/gi,'[redacted]')
  .slice(0,1800);

export function comparisonRows(request:ImageRequestRecord|undefined, passage:string, draft?:string) {
  const meta=request?.imagePromptMetadata;
  const brief=meta?.brief;
  const style=request?.styleSnapshot??meta?.styleSnapshot;
  const solo=brief?.subjectPreparation;
  const cast=brief?.ensemblePreparation?.map(m=>[
    m.name,m.rosterId??'ID unknown',m.persona?'Player':'Slot '+(m.slotIndex+1),
    m.appearanceSource,m.appearance,m.attireSource,m.attire
  ].filter(Boolean).join(' · ')).join('\n') ??
    (solo ? [solo.name,solo.identitySource,solo.identity,solo.attireSource,solo.attire].filter(Boolean).join(' · ') : undefined);
  const budget=meta?.budgetSummary;
  const fields=['width','height','steps','seed','aspectRatio','size'].flatMap(key=>{
    const value=request?.parameters?.[key];
    return typeof value==='number'||(typeof value==='string'&&/^[0-9x:.-]{1,24}$/.test(value))?[key+' '+value]:[];
  });
  const rows: Record<string,string|undefined> = {
    Passage:passage, Beat:brief?.action, Direction:meta?.selectionReason,
    Template:meta?.template.name, Composition:brief?.composition, Lighting:brief?.lighting,
    'Cast and outfit sources':cast, References:request?.referenceSummary||meta?.referenceSummary,
    'User prefix':style?.prefix,'User suffix':style?.suffix,
    'Recorded model':[request?.provider,request?.model,...fields].filter(Boolean).join(' · ')||undefined,
    Budget:budget?budget.finalCharacters+' of '+budget.hardLimit+' characters':undefined,
    'Shortened subjects':brief?.ensemblePreparation?.filter(m=>m.shortened).map(m=>m.name).join(', ')||(solo?.shortened?solo.name:undefined),
    Warnings:[...brief?.conflicts??[],...meta?.promptLintWarnings??[],request?.promptAdaptationError].filter(Boolean).join('\n')||undefined,
    Status:request?.state,'Recorded wording':request?.prompt,'Local draft':draft??'No local edit'
  };
  return Object.entries(rows).map(([label,value])=>[label,value===undefined?'Unknown':safe(value)||'Empty'] as const);
}
