import {orderedChanges,spanEnd,updateLayers} from "./visual-changes.js";
import type { CharacterContinuityPatch, ContinuityState, IndexedContinuityDelta } from "../../shared/contracts.js";
import {
  appearanceMapKeyFor,
  canonicalCharacterName,
  characterAppearanceKey,
  characterIdFor,
  distillVisualTags,
  resolveCharacterReference,
  subjectCategoryFromTags,
  type CharacterAppearanceMap,
  type CharacterRegistry,
  type SubjectCategory
} from "../../shared/identity.js";

type Reference = { character?: string | null | undefined; characterId?: string | null | undefined };
type Proposal = Reference & { startParagraph: number; cast: string[]; attire?: string | null | undefined };
type Cue = Reference & { depictedThrough?: string | undefined; paragraphIndex: number; attire?: string | null | undefined };
export type CueSnapshot = {
  character: string;
  /** Stable registry id of `character` (derived from the canonical name when unregistered). */
  characterId: string;
  /** Durable subject class, persisted separately from anatomy. */
  subjectCategory: SubjectCategory;
  identity: string;
  attire: string | null;
};

/**
 * Resolve subjects and wardrobe in reading order, independently of image limits and scene boundaries.
 *
 * Every planner reference (scene character, cast member, cue character) is
 * resolved to its canonical registry name BEFORE the timeline is walked:
 * an explicit `characterId` wins, then the canonical name, then an explicit
 * alias. "Fox girl" therefore continues Kitsune's body and wardrobe only when
 * the registry declares that alias; an unknown name stays a new subject.
 */
export function resolveCueTimeline(input: {
  source?: readonly string[]; changes?: readonly unknown[] | undefined;
  personaName?: string | undefined;
  paragraphs: number; proposals: Proposal[]; cues: Cue[];
  roster: Array<{ name: string; description: string }>;
  appearances: CharacterAppearanceMap;
  registry?: CharacterRegistry;
  baseline: { name: string; identity: string };
  previousCharacter: string; previousAttire: string | null;
  continuity: ContinuityState;
  isPersona: (name: string | null | undefined) => boolean;
  isReset: (value: string) => boolean;
}): { snapshots: CueSnapshot[]; deltas: IndexedContinuityDelta[]; appearanceAt(name:string,p:number):readonly string[]; heldAt(name:string,p:number):readonly string[]; terminalAttire(name:string):string|null; attireAt(name: string, paragraph: number): string | null } {
  const registry = input.registry ?? {};
  const canon = (reference: Reference | string | null | undefined): string => {
    if (reference === null || reference === undefined) return "";
    const ref = typeof reference === "string" ? { character: reference } : reference;
    const name = ref.character ?? "";
    if (!ref.characterId && input.personaName && input.isPersona(name)) return input.personaName;
    if (!name && !ref.characterId) return "";
    return canonicalCharacterName(registry, { name, characterId: ref.characterId }) || name.trim();
  };
  // Share unchanged wardrobe maps across adjacent frames.
  let wardrobe = new Map<string, string | null>();
  const frames: ReadonlyMap<string, string | null>[] = [];
  type Condition = {hair?:string;mark?:string};
  let conditions=new Map<string,Condition>();
  const conditionFrames:ReadonlyMap<string,Condition>[]=[];
  let held = new Map<string,string[]>();
  const heldFrames: ReadonlyMap<string,string[]>[] = [];
  const names = new Map<string, string>();
  for (const [name, state] of Object.entries(input.continuity.characters)) {
    // Fold wardrobe recorded under an alias into the canonical entry so a
    // renamed reference keeps its outfit; the first recorded outfit wins.
    const canonical = canon(name) || name;
    const key = characterAppearanceKey(canonical);
    if (!names.has(key)) names.set(key, canonical);
    held.set(key,state.props);
    const {hairCondition,visibleMark}=state.appearance;
    if(hairCondition||visibleMark)conditions.set(key,{...(hairCondition?{hair:hairCondition}:{}),...(visibleMark?{mark:visibleMark}:{})});
    const attire = state.wardrobe.attire ?? null;
    if (!wardrobe.has(key) || (wardrobe.get(key) === null && attire !== null)) wardrobe.set(key, attire);
  }
  const previousCharacter = canon(input.previousCharacter);
  const previousKey = characterAppearanceKey(previousCharacter);
  if (previousKey && !wardrobe.has(previousKey)) wardrobe.set(previousKey, input.previousAttire);
  const baselineName = canon(input.baseline.name);
  let character = previousCharacter || baselineName;
  const snapshots: CueSnapshot[] = [];
  const deltas: IndexedContinuityDelta[] = [];
  const available = input.roster
    .map((c) => ({ ...c, name: canon(c.name) || c.name }))
    .filter((c) => !input.isPersona(c.name));
  const identityFor = (name: string): string => {
    // The chat registry's stable baseline outranks any appearance-map entry,
    // so a global or relearned description cannot redefine a known body.
    const entry = resolveCharacterReference(registry, { name });
    if (entry?.tags.trim()) return entry.tags;
    const key = appearanceMapKeyFor(input.appearances, name);
    if (key) return input.appearances[key] ?? "";
    const extracted = available.find((c) => characterAppearanceKey(c.name) === characterAppearanceKey(name));
    if (extracted) {
      const tags = distillVisualTags(extracted.description);
      if (tags.length) return tags.join(", ");
    }
    // The fallback belongs to exactly one entity, never to the whole scene.
    return characterAppearanceKey(name) === characterAppearanceKey(baselineName) ? input.baseline.identity : "";
  };
  const describe = (name: string, identity: string): Pick<CueSnapshot, "characterId" | "subjectCategory"> => {
    const entry = resolveCharacterReference(registry, { name });
    const characterId = entry?.id ?? characterIdFor(name);
    const subjectCategory: SubjectCategory = entry && entry.subjectCategory !== "unknown"
      ? entry.subjectCategory
      : subjectCategoryFromTags(identity);
    return { characterId, subjectCategory };
  };
  const valid = (reference: Reference | string | null | undefined) => {
    const name = canon(reference);
    return name && !input.isPersona(name) ? name : "";
  };
  const known=[...new Set([...Object.values(registry).map(r=>r.name),...available.map(r=>r.name),...names.values(),baselineName,input.personaName].filter((n):n is string=>!!n))];
  const changes=orderedChanges(input.changes??[],input.source??[],(label,before,id)=>{
    const explicit=id&&Object.hasOwn(registry,id)?registry[id]:undefined;
    if(id&&!explicit)return;
    if(/^(?:he|she|they|it)$/i.test(label)){
      // Require one named antecedent in local narration. Never use a picture's
      // primary subject as evidence for an ambiguous pronoun.
      const recent=before.slice(-400).replace(/“[^”]*”|"[^"]*"/g,'');
      const tokens=' '+recent.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
      const candidates=known.filter(name=>tokens.includes(' '+name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' '));
      return candidates.length===1 && (!explicit||explicit.name===candidates[0]) ? candidates[0] : undefined;
    }
    if(/^you$/i.test(label)&&input.personaName&&!id)return input.personaName;
    if(explicit){
      const aliases=[explicit.name,...explicit.aliases??[]];
      return aliases.some(n=>characterAppearanceKey(n)===characterAppearanceKey(label))?explicit.name:undefined;
    }
    if(input.personaName && input.isPersona(label))return input.personaName;
    const person=resolveCharacterReference(registry,{name:label});
    if(person)return person.name;
    const key=characterAppearanceKey(label);
    const matches=available.filter(c=>characterAppearanceKey(c.name)===key);
    const shorter=known.filter(n=>characterAppearanceKey(n.split(/\s+/)[0]!)===key);
    if(!matches.length&&!names.has(key)&&shorter.length===1)return shorter[0];
    return matches.length===1 ? matches[0]?.name : names.get(key) ?? (key===characterAppearanceKey(baselineName)?baselineName:undefined);
  });
  let cursor=0;
  for (let p = 0; p < input.paragraphs; p++) {
    const updates: Record<string, CharacterContinuityPatch> = Object.create(null);
    const condition=(name:string,slot:"hair"|"mark",value:string|null)=>{
      const key=characterAppearanceKey(name);
      if(conditionFrames.at(-1)===conditions)conditions=new Map(conditions);
      const next={...conditions.get(key)};
      if(value)next[slot]=value;
      else delete next[slot];
      if(next.hair||next.mark)conditions.set(key,next);
      else conditions.delete(key);
      names.set(key,name);
      const patch=(updates[name]??={});
      (patch.appearance??={})[slot==="hair"?"hairCondition":"visibleMark"]=value;
    };
    if(/^\s*(?:(?:\d+|one|two|three|four|five|several|many|a few)\s+(?:days?|weeks?|months?|years?)\s+later|the next (?:morning|day|week))\b/i.test(input.source?.[p]??"")){
      for(const key of [...conditions.keys()]){
        const name=names.get(key)!;
        condition(name,"hair",null);condition(name,"mark",null);
      }
      for(const [key,items] of held)if(items.length)(updates[names.get(key)??key]??={}).props=[];
      held=new Map();
    }
    const dress = (name: string, attire: string | null | undefined) => {
      if (attire==null || !name) return;
      const key = characterAppearanceKey(name);
      const next = input.isReset(attire) ? null : attire.trim();
      if (wardrobe.has(key) && wardrobe.get(key) === next) return;
      if (frames.at(-1) === wardrobe) wardrobe = new Map(wardrobe);
      (updates[names.get(key) ?? name] ??= {}).wardrobe = { attire: next };
      wardrobe.set(key, next); names.set(key, names.get(key) ?? name);
    };
    // A paragraph summary may describe the final outfit even for an earlier cue.
    const tracked=new Set<string>();
    for(let i=cursor;i<changes.length && changes[i]!.paragraphIndex===p;i++){
      const change=changes[i]!;
      if((!change.slot||change.slot==='wardrobe')&&!['hold','drop','transfer'].includes(change.operation))tracked.add(characterAppearanceKey(change.subject));
    }
    const summaryDress=(name:string,attire:string|null|undefined)=>{
      if(!tracked.has(characterAppearanceKey(name)))dress(name,attire);
    };
    for (const proposal of input.proposals.filter((s) => s.startParagraph === p)) {
      const openingCue = input.cues.find((c) => c.paragraphIndex === p && valid(c));
      character = valid(proposal) || proposal.cast.map((n) => valid(n)).find(Boolean) || valid(openingCue)
        || (p === 0 && available.length === 1 ? available[0]!.name : "") || character;
      summaryDress(canon(proposal) || character, proposal.attire);
    }
    // Match the planner's first-cue-wins deduplication policy.
    const cue = input.cues.find((c) => c.paragraphIndex === p);
    if (cue) {
      character = valid(cue) || character;
      summaryDress(canon(cue) || character, cue.attire);
    }
    const move=(name:string,item:string,add:boolean)=>{
      const key=characterAppearanceKey(name);
      const props=(held.get(key)??[]).filter(v=>v.toLowerCase()!==item.toLowerCase());
      if(add)props.push(item);
      if(heldFrames.at(-1)===held)held=new Map(held);
      names.set(key,name);
      held.set(key,props);
      (updates[names.get(key)??name]??={}).props=props;
    };
    const applyThrough=(end:number)=>{
      while(cursor<changes.length){
        const change=changes[cursor]!;
        if(change.paragraphIndex!==p||change.end>end)break;
        cursor++;
        const {subject,operation,item,recipient}=change;
        if(change.slot==="hair"||change.slot==="mark"){
          if (change.slot === "hair") {
            condition(subject, "hair", operation === "remove" ? null : change.value ?? item);
          } else {
            const key = characterAppearanceKey(subject);
            const marks = (conditions.get(key)?.mark ?? "").split("; ").filter(Boolean);
            const remaining = marks.filter(mark => mark.toLowerCase() !== item.toLowerCase() &&
              mark.toLowerCase() !== change.value?.toLowerCase());
            if (operation !== "remove") remaining.push(change.value ?? item);
            condition(subject, "mark", remaining.join("; ") || null);
          }
        }else if(operation==='hold'||operation==='drop'||operation==='transfer'){
          move(subject,item,operation==='hold');
          if(operation==='transfer'&&recipient)move(recipient,item,true);
        }else{
          dress(subject,updateLayers(wardrobe.get(characterAppearanceKey(subject)),change));
        }
      }
    };
    const cutoff=spanEnd(input.source?.[p]??'',cue?.depictedThrough);
    applyThrough(cutoff??(cue?.depictedThrough?0:Infinity));
    const identity = identityFor(character);
    frames.push(wardrobe);
    heldFrames.push(held);
    conditionFrames.push(conditions);
    snapshots.push({ character, ...describe(character, identity), identity, attire: wardrobe.get(characterAppearanceKey(character)) ?? null });
    applyThrough(Infinity);
    if (Object.keys(updates).length) deltas.push({ paragraphIndex: p, delta: { characterUpdates: updates, forgetCharacters: [], factUpdates: {} } });
  }
  return { snapshots, deltas,
    appearanceAt:(name,p)=>Object.values(conditionFrames[p]?.get(characterAppearanceKey(canon(name)))??{}).flatMap(part=>part.split("; ")),
    heldAt:(name,p)=>heldFrames[p]?.get(characterAppearanceKey(canon(name)))??[],
    terminalAttire:name=>wardrobe.get(characterAppearanceKey(canon(name)))??null,
    attireAt(name, paragraph) {
    return frames[paragraph]?.get(characterAppearanceKey(canon(name))) ?? null;
  } };
}
