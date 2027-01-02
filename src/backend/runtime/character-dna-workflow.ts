import {isScenarioTitle} from '../../shared/card-role.js';
import {readChatMessages} from './chat-messages.js';
import {scanTrackerCastHistory,type TrackerCharacter} from './simtracker.js';
import type {SpindleAPI} from 'lumiverse-spindle-types';
import {createEmptyCharacterDNA,findCharacterDNA,extractDNAPartsFromText,isCharacterActiveOnBranch,scrubCharacterDNASwipes,swipeTurnTag,type CharacterDNA,type CharacterDNALibrary} from '../../shared/character-dna.js';
import {applyDnaChanges,dnaFieldValue,DNA_FIELDS,type DnaRequest,type DnaProposal} from '../../shared/character-dna-workflow.js';
import {loadCharacterDNALibrary,saveCharacterDNA,mutateCharacterDnaLibrary} from './character-dna-store.js';
import {collectCharacterDnaEvidence,compileCharacterDnaPromptWithAi,proposeCharacterDna} from './character-dna-autofill.js';
import {collectActiveCharacterGalleries} from './image-library.js';
import {loadConfig,loadReadingPosition,purgeDeletedCharacterFromStorage} from './storage.js';
type Session={abort?:AbortController;proposal?:DnaProposal;target?:CharacterDNA;created?:number;contextKey?:string};
const sessions=new WeakMap<object,Map<string,Session>>();
export function activeBranchSwipeTags(
  messages: ReadonlyArray<{ id?: string; message_id?: string; swipe_id?: number | string | null }> | null | undefined
): Set<string> {
  const tags = new Set<string>();
  if (!Array.isArray(messages)) return tags;
  for (const m of messages) {
    const id = m?.id ?? m?.message_id;
    if (!id) continue;
    const rawSwipe = m?.swipe_id;
    const swipeId = typeof rawSwipe === 'number' && Number.isFinite(rawSwipe)
      ? rawSwipe
      : typeof rawSwipe === 'string' && /^\d+$/.test(rawSwipe)
        ? Number(rawSwipe)
        : 0;
    tags.add(swipeTurnTag(String(id), swipeId));
  }
  return tags;
}

export function activeMessageSwipeMap(
  tags: ReadonlySet<string>,
  activeSwipeId?: string
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const tag of tags) {
    const sep = tag.indexOf('::');
    if (sep > 0) map[tag.slice(0, sep)] = tag;
  }
  if (Object.keys(map).length === 0 && activeSwipeId?.includes('::')) {
    const sep = activeSwipeId.indexOf('::');
    if (sep > 0) map[activeSwipeId.slice(0, sep)] = activeSwipeId;
  }
  return map;
}

export function filterLibraryForActiveBranch(
  library: CharacterDNALibrary,
  activeTags: ReadonlySet<string>
): CharacterDNALibrary {
  if (!activeTags || activeTags.size === 0) return library;
  const filtered: Record<string, CharacterDNA> = Object.create(null);
  for (const [id, dna] of Object.entries(library.characters)) {
    if (isCharacterActiveOnBranch(dna, activeTags)) filtered[id] = dna;
  }
  return { ...library, characters: filtered };
}

export function upsertTrackerRelationship(
  dna: CharacterDNA,
  item: { character: TrackerCharacter; messageId: string }
): boolean {
  const { character, messageId } = item;
  if (!character.relationship && character.affection === undefined && character.trust === undefined && !character.dynamicLabel) {
    return false;
  }
  const targetName = 'Protagonist / User';
  const rels = Array.isArray(dna.relationships) ? [...dna.relationships] : [];
  const idx = rels.findIndex((r) => r.targetName.trim().toLowerCase() === targetName.toLowerCase());
  const existing = idx >= 0 ? rels[idx]! : undefined;
  const nextAff = character.affection !== undefined ? Math.max(-100, Math.min(100, Math.round(character.affection))) : (existing?.affinity ?? 0);
  const nextTrust = character.trust !== undefined ? Math.max(-100, Math.min(100, Math.round(character.trust))) : (existing?.trust ?? 0);
  const nextDynamic = (character.dynamicLabel || existing?.dynamicLabel || '').slice(0, 160);
  const nextStatus = (character.relationship || existing?.status || '').slice(0, 300);
  const prevBeats = existing?.recentBeats ?? [];
  const beatText = character.relationship ? character.relationship.slice(0, 500) : '';
  const hasSameLatestBeat = prevBeats.length > 0 && prevBeats[0]?.text === beatText && prevBeats[0]?.messageId === messageId;
  const recentBeats = beatText && !hasSameLatestBeat
    ? [{ text: beatText, messageId, timestamp: Date.now() }, ...prevBeats].slice(0, 12)
    : prevBeats;
  const changed = !existing
    || existing.affinity !== nextAff
    || existing.trust !== nextTrust
    || existing.dynamicLabel !== nextDynamic
    || existing.status !== nextStatus
    || recentBeats.length !== prevBeats.length;
  if (!changed) return false;
  const updated = {
    targetName,
    affinity: nextAff,
    trust: nextTrust,
    dynamicLabel: nextDynamic,
    status: nextStatus,
    recentBeats,
    lastUpdated: Date.now(),
  };
  if (idx >= 0) rels[idx] = updated;
  else rels.push(updated);
  dna.relationships = rels.slice(0, 40);
  return true;
}

export async function handleCharacterDnaRequest(spindle:SpindleAPI,request:DnaRequest,userId:string):Promise<void>{
 let map=sessions.get(spindle);if(!map){map=new Map();sessions.set(spindle,map);}const scope=JSON.stringify([userId,request.chatId]);for(const[key,state]of map)if(Date.now()-(state.created??0)>300000){state.abort?.abort();map.delete(key);}if(map.size>=64&&!map.has(scope)){const oldest=map.keys().next().value!;map.get(oldest)?.abort?.abort();map.delete(oldest);}const previous=map.get(scope);
 const reply=async(extra?: { proposal?: DnaProposal; compiledPrompt?: string; compiledForId?: string })=>{
  const msgs = typeof spindle.chat?.getMessages === 'function' ? await readChatMessages(spindle, request.chatId, { light: false }).catch(() => []) : [];
  const tags = activeBranchSwipeTags(msgs);
  const rawLib = await loadCharacterDNALibrary(spindle,request.chatId,userId);
  const characterGalleries = await collectActiveCharacterGalleries(spindle, request.chatId, userId, msgs).catch(() => ({}));
  spindle.sendToFrontend({type:'vn_character_dna',chatId:request.chatId,requestId:request.requestId,library:filterLibraryForActiveBranch(rawLib, tags),...(Object.keys(characterGalleries).length>0?{characterGalleries}:{}),...(extra?.proposal?{proposal:extra.proposal}:{}),...(extra?.compiledPrompt?{compiledPrompt:extra.compiledPrompt,compiledForId:extra.compiledForId}:{})},userId);
 };
 try{
  if(request.action==='list'){
    try {
      const config = await loadConfig(spindle, userId);
      if (config.includeSimTrackerContext) {
        const messages = typeof spindle.chat?.getMessages === 'function' ? await readChatMessages(spindle, request.chatId, { light: false }).catch(() => []) : [];
        if (messages && messages.length > 0) {
          const tracker = scanTrackerCastHistory(messages, undefined, config.simTrackerMappings);
          if (tracker && tracker.length > 0) {
            const library = await loadCharacterDNALibrary(spindle, request.chatId, userId);
            const toAdd: CharacterDNA[] = [];
            const updates: Array<{ id: string; tag: string; item: (typeof tracker)[number] }> = [];
            for (const item of tracker) {
              const charName = item.character.name.trim();
              if (!charName || isScenarioTitle(charName)) continue;
              if (library.deleted?.[charName] || findCharacterDNA(library.deleted ?? {}, charName)) continue;
              const tag = swipeTurnTag(item.messageId, item.swipeId);
              const existing = findCharacterDNA(library.characters, charName);
              if (!existing) {
                const dna = createEmptyCharacterDNA(charName);
                dna.aliases = item.character.aliases ?? [];
                dna.autoDiscovered = true;
                dna.seenInSwipes = [tag];
                if (item.character.attire) dna.activeOutfit = item.character.attire;
                if (item.character.identity) {
                  const parts = extractDNAPartsFromText(item.character.identity);
                  if (parts.hair?.color) dna.hair.color = parts.hair.color;
                  if (parts.hair?.length) dna.hair.length = parts.hair.length;
                  if (parts.hair?.style) dna.hair.style = parts.hair.style;
                  if (parts.eyes?.color) dna.eyes.color = parts.eyes.color;
                  if (parts.eyes?.shape) dna.eyes.shape = parts.eyes.shape;
                  if (parts.build?.gender) dna.build.gender = parts.build.gender;
                  if (parts.build?.species) dna.build.species = parts.build.species;
                  if (parts.build?.height) dna.build.height = parts.build.height;
                  if (parts.build?.bodyType) dna.build.bodyType = parts.build.bodyType;
                }
                upsertTrackerRelationship(dna, item);
                toAdd.push(dna);
              } else {
                updates.push({ id: existing.id, tag, item });
              }
            }
            const actualUpdates = updates.filter(u => {
              const current = library.characters[u.id];
              if (!current) return false;
              const swipes = current.seenInSwipes ?? [];
              const needsSwipe = current.autoDiscovered && !swipes.includes(u.tag);
              if (needsSwipe) return true;
              if (!current.locked) {
                const targetName = 'Protagonist / User';
                const existingRel = (current.relationships ?? []).find(r => r.targetName.toLowerCase() === targetName.toLowerCase());
                if (!existingRel && u.item.character.name) return true;
                if (u.item.character.attire && u.item.character.attire !== current.activeOutfit) return true;
              }
              return false;
            });
            if (toAdd.length > 0 || actualUpdates.length > 0) {
              await mutateCharacterDnaLibrary(spindle, request.chatId, userId, library.revision ?? 0, l => {
                for (const dna of toAdd) {
                  if (!l.characters[dna.id] && !l.deleted?.[dna.id] && !findCharacterDNA(l.deleted ?? {}, dna.name)) {
                    l.characters[dna.id] = dna;
                  }
                }
                for (const u of actualUpdates) {
                  const current = l.characters[u.id];
                  if (!current) continue;
                  const swipes = current.seenInSwipes ?? [];
                  if (current.autoDiscovered && !swipes.includes(u.tag)) {
                    current.seenInSwipes = [...swipes, u.tag].slice(-60);
                  }
                  if (!current.locked) {
                    upsertTrackerRelationship(current, u.item);
                    if (u.item.character.attire && u.item.character.attire !== current.activeOutfit) {
                      current.activeOutfit = u.item.character.attire;
                    }
                  }
                }
              });
            }
          }
        }
      }
    } catch {
      // Non-fatal if context scan fails
    }
    await reply();
    return;
  }
  if(request.action==='cancel'){previous?.abort?.abort();map.delete(scope);return;}
  if(['propose','autofill','harvest'].includes(request.action)&&'characterName'in request){
   previous?.abort?.abort();const state:Session={abort:new AbortController(),created:Date.now()};map.set(scope,state);
   const library=await loadCharacterDNALibrary(spindle,request.chatId,userId);
   const active=findCharacterDNA(library.characters,request.characterId??request.characterName);
   if(!active&&findCharacterDNA(library.deleted??{},request.characterId??request.characterName))throw new Error('This character was deleted. Restore it first.');
   const target=active??createEmptyCharacterDNA(request.characterName,request.characterId);
   if(target.locked)throw new Error('Unlock this character’s DNA before auto-filling.');
   const emitProgress=(event:{stage:string;detail?:string;reasoning?:string;completed?:number;total?:number})=>{
    if(map.get(scope)!==state||state.abort!.signal.aborted)return;
    spindle.sendToFrontend({type:'vn_character_dna_progress',chatId:request.chatId,requestId:request.requestId,characterId:target.id,...event},userId);
   };
   emitProgress({stage:'Gathering story, card & tracker evidence…',completed:0,total:1});
   const config=await loadConfig(spindle,userId);const input={chatId:request.chatId,userId,target,config,signal:state.abort!.signal,onProgress:emitProgress};
   const evidence=await collectCharacterDnaEvidence(spindle,input);state.contextKey=evidence.contextKey??'null';
   emitProgress({stage:'Evidence collected',detail:`${evidence.evidence.length} excerpt(s) ready.`,completed:0,total:1});
   const proposal=await proposeCharacterDna(spindle,{...input,evidence,revision:library.revision??0,...(request.fields?{fields:request.fields}:{})});
   if(map.get(scope)!==state||state.abort!.signal.aborted)return;
   state.proposal=proposal;state.target=target;await reply({proposal});return;
  }
  if(request.action==='compile_prompt'){
   previous?.abort?.abort();const state:Session={abort:new AbortController(),created:Date.now()};map.set(scope,state);
   const config=await loadConfig(spindle,userId);
   const emitProgress=(event:{stage:string;detail?:string;reasoning?:string;completed?:number;total?:number})=>{
    if(map.get(scope)!==state||state.abort!.signal.aborted)return;
    spindle.sendToFrontend({type:'vn_character_dna_progress',chatId:request.chatId,requestId:request.requestId,characterId:request.dna.id,...event},userId);
   };
   const compiledPrompt=await compileCharacterDnaPromptWithAi(spindle,{userId,dna:request.dna,config,signal:state.abort!.signal,onProgress:emitProgress});
   if(map.get(scope)!==state||state.abort!.signal.aborted)return;
   map.delete(scope);
   await reply({compiledPrompt,compiledForId:request.dna.id});return;
  }
  if(request.action==='apply'){
   const state=previous,p=state?.proposal;if(!p||p.id!==request.proposalId||!state?.target||Date.now()-(state.created??0)>300000)throw new Error('This proposal expired. Auto-fill again to review fresh suggestions.');
   const position=await loadReadingPosition(spindle,request.chatId,userId);if(state.contextKey!==JSON.stringify(position?{key:position.key,paragraphIndex:position.paragraphIndex}:null))throw new Error('The story context changed. Request fresh DNA suggestions.');
   const selected=p.changes.filter(c=>request.fields.includes(c.path));if(selected.length!==new Set(request.fields).size)throw new Error('Choose fields from this proposal only.');
   await mutateCharacterDnaLibrary(spindle,request.chatId,userId,p.baseRevision,l=>{
    if(l.deleted?.[p.characterId])throw new Error('This character was deleted.');
    const target=l.characters[p.characterId]??state.target!;if(target.locked)throw new Error('Unlock DNA before applying suggestions.');
    const next=applyDnaChanges(target,selected);next.fieldSources={...target.fieldSources};for(const c of selected)next.fieldSources[c.path]={classification:c.classification,sources:c.sourceRefs.map(id=>{const e=p.evidence.find(e=>e.id===id)!;return `${e.source}: ${e.text}`.slice(0,1000);})};if(target.autoDiscovered)next.autoDiscovered=false;next.lastUpdated=Date.now();l.characters[p.characterId]=next;
   });map.delete(scope);await reply();return;
  }
  previous?.abort?.abort();map.delete(scope);
  if(request.action==='save'){await saveCharacterDNA(spindle,request.chatId,request.dna,userId,request.revision);await reply();return;}
  if(request.action==='delete'||request.action==='restore'){
   let deletedRecord: CharacterDNA | undefined;
   await mutateCharacterDnaLibrary(spindle,request.chatId,userId,request.revision,l=>{l.deleted??={};if(request.action==='delete'){const record=l.characters[request.characterId]??request.dna;if(!record||record.id!==request.characterId)throw new Error('Character no longer exists.');l.deleted[record.id]=record;delete l.characters[record.id];deletedRecord=record;}else{const record=l.deleted[request.characterId];if(!record)throw new Error('Character is not deleted.');l.characters[record.id]=record;delete l.deleted[record.id];}});
   if(request.action==='delete'&&deletedRecord){await purgeDeletedCharacterFromStorage(spindle,request.chatId,deletedRecord.name,deletedRecord.aliases??[],userId);}
   await reply();return;
  }
  if(request.action==='merge'){
   await mutateCharacterDnaLibrary(spindle,request.chatId,userId,request.revision,l=>{
    const target=l.characters[request.characterId],other=l.characters[request.otherId];if(!target||!other||target.id===other.id)throw new Error('Select two saved characters to merge.');if(target.locked||other.locked)throw new Error('Unlock both characters before merging.');
    let next=target;for(const path of DNA_FIELDS){const current=dnaFieldValue(next,path),value=dnaFieldValue(other,path);if((!current||(Array.isArray(current)&&!current.length))&&value){next=applyDnaChanges(next,[{path,value,classification:'generated',sourceRefs:[]}]);next.fieldSources={...next.fieldSources,[path]:other.fieldSources?.[path]??{classification:'manual',sources:[`Merged from ${other.name}`]}};}}
    next.aliases=[...new Set([...target.aliases,other.name,...other.aliases])].filter(n=>n!==target.name).slice(0,16);
    if(!next.avatarUrl&&other.avatarUrl)next.avatarUrl=other.avatarUrl;
    if(!next.referenceImageUrl&&other.referenceImageUrl)next.referenceImageUrl=other.referenceImageUrl;
    if(!next.referenceImageId&&other.referenceImageId)next.referenceImageId=other.referenceImageId;
    if(!next.referenceCropMeta&&other.referenceCropMeta)next.referenceCropMeta=other.referenceCropMeta;
    if(!next.secondaryReferenceImageUrl&&other.secondaryReferenceImageUrl)next.secondaryReferenceImageUrl=other.secondaryReferenceImageUrl;
    if(!next.secondaryReferenceImageId&&other.secondaryReferenceImageId)next.secondaryReferenceImageId=other.secondaryReferenceImageId;
    if(!next.secondaryReferenceCropMeta&&other.secondaryReferenceCropMeta)next.secondaryReferenceCropMeta=other.secondaryReferenceCropMeta;
    if(other.wardrobeThumbnails)next.wardrobeThumbnails={...other.wardrobeThumbnails,...(next.wardrobeThumbnails??{})};
    if(other.wardrobeStates)next.wardrobeStates={...other.wardrobeStates,...(next.wardrobeStates??{})};
    if(!next.activeWardrobeKey&&other.activeWardrobeKey)next.activeWardrobeKey=other.activeWardrobeKey;
    if(!next.activeOutfit&&other.activeOutfit)next.activeOutfit=other.activeOutfit;
    if(!next.signatureOutfit&&other.signatureOutfit)next.signatureOutfit=other.signatureOutfit;
    if(other.distinguishingFeatures?.length)next.distinguishingFeatures=[...new Set([...(next.distinguishingFeatures??[]),...other.distinguishingFeatures])];
    if(other.relationships?.length){
     const existingRels=new Set((next.relationships??[]).map(r=>r.targetName.toLowerCase()));
     const mergedRels=[...(next.relationships??[])];
     for(const rel of other.relationships){
      if(!existingRels.has(rel.targetName.toLowerCase())){
       mergedRels.push(rel);
       existingRels.add(rel.targetName.toLowerCase());
      }
     }
     next.relationships=mergedRels;
    }
    if(other.seenInSwipes?.length){
     next.seenInSwipes=[...new Set([...(next.seenInSwipes??[]),...other.seenInSwipes])].slice(-60);
    }
    if(other.transientConditions?.length){
     next.transientConditions=[...new Set([...(next.transientConditions??[]),...other.transientConditions])].slice(-20);
    }
    if(other.mindLedger){
     next.mindLedger={
      knownFacts:[...new Set([...(next.mindLedger?.knownFacts??[]),...(other.mindLedger.knownFacts??[])])],
      falseBeliefs:[...new Set([...(next.mindLedger?.falseBeliefs??[]),...(other.mindLedger.falseBeliefs??[])])],
      secrets:[...new Set([...(next.mindLedger?.secrets??[]),...(other.mindLedger.secrets??[])])],
     };
    }
    next.lastUpdated=Math.max(Date.now(),(target.lastUpdated??0)+1);
    l.characters[target.id]=next;l.deleted??={};l.deleted[other.id]=other;delete l.characters[other.id];
   });await reply();
  }else if(request.action==='scrub_swipes'){
   const msgs=(await spindle.chat?.getMessages?.(request.chatId)??[]) as Parameters<typeof activeBranchSwipeTags>[0];
   const activeMap=activeMessageSwipeMap(activeBranchSwipeTags(msgs),request.activeSwipeId);
   if(Object.keys(activeMap).length>0){
    await mutateCharacterDnaLibrary(spindle,request.chatId,userId,undefined,l=>{
     const scrubbed=scrubCharacterDNASwipes(l,activeMap);
     l.characters=scrubbed.characters;
    });
   }
   await reply();
  }
 }catch(error){
  const issues = (error as { issues?: ReadonlyArray<{ path?: ReadonlyArray<string | number>; message?: string }> } | null)?.issues;
  const formatted = Array.isArray(issues) && issues.length > 0
   ? `Could not save Character DNA: ${issues.slice(0, 4).map(i => `${i.path?.join('.') || 'field'}: ${i.message || 'invalid value'}`).join('; ')}. Your saved profile is unchanged.`
   : error instanceof Error ? error.message : 'Character DNA could not be updated. Your saved profile is unchanged.';
  spindle.sendToFrontend({type:'vn_error',operation:'vn_character_dna',chatId:request.chatId,requestId:request.requestId,error:formatted},userId);
 }
}
