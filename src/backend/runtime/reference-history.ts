import type {SpindleAPI} from 'lumiverse-spindle-types';
import type {TurnPlan} from '../../shared/contracts.js';
import {ReferenceLineageSchema,ReferenceHistorySchema,retainableReferenceField,type ReferenceLineage,type ReferenceHistory,type HistoricalReference} from '../../shared/reference-history.js';
import {samePresentationTurn} from '../../shared/presentation-entities.js';
import {normalizeStoryReferences} from '../../shared/story-references.js';
import {normalizeForGroundMatch} from '../../shared/grounding.js';
import {stripTextEffectTags} from '../../shared/text-effects.js';
import {loadTurnRecord,turnPath,type StoredTurnRecord} from './storage.js';
import {fingerprintForMessage} from './planner.js';
import {needsResolution} from './message-text.js';
import {cyrb53} from '../core/scene-image-cache.js';

type Message={id:string;content:string;name:string;role:string;is_user:boolean;swipe_id:number;parent_message_id:string|null;branch_id:string|null};
type Frame={message:Message;prefixDigest:string;messageCount:number;replyNumber:number};
const MAX_PREFIX=1024,MAX_TEXT=4_000_000,MAX_RECORDS=16;
export function preserveReferenceLineage(previous:unknown,next:ReferenceLineage|undefined):unknown{return previous!==undefined&&(previous as {version?:unknown}|null)?.version!==1?previous:next;}
export type AncestryUnavailableReason =
  | "over_limit"
  | "malformed"
  | "unsupported_version"
  | "missing_host"
  | "legacy"
  | "swipe_mismatch"
  | "target_missing";

export type AncestryFreshnessResult =
  | { status: "matching" }
  | { status: "changed"; reason: string }
  | { status: "unavailable"; reason: AncestryUnavailableReason };

/** Copy primitive values before planning/storage awaits; never retain mutable host objects. */
export function referenceMessages(messages:readonly unknown[],targetId:string):Message[]|undefined {
 return snapshotMessages(messages, targetId, false);
}
export function sourceAncestryMessages(messages:readonly unknown[], targetId:string):Message[]|undefined {
 return snapshotMessages(messages, targetId, true);
}
function snapshotMessages(messages:readonly unknown[], targetId:string, allowDynamicMacros:boolean):Message[]|undefined {
 const result = snapshotMessagesDetailed(messages, targetId, allowDynamicMacros);
 return result.ok ? result.messages : undefined;
}
function snapshotMessagesDetailed(
 messages:readonly unknown[] | null | undefined,
 targetId:string,
 allowDynamicMacros:boolean,
): { ok: true; messages: Message[] } | { ok: false; reason: AncestryUnavailableReason } {
 if (!Array.isArray(messages)) return { ok: false, reason: "missing_host" };
 const output:Message[]=[];let size=0;const ids=new Set<string>();
 for(const raw of messages){
  if(!raw||typeof raw!=='object')return { ok: false, reason: "malformed" };const m=raw as Record<string,unknown>;
  if(typeof m.id!=='string'||!m.id||m.id.length>256||ids.has(m.id)||typeof m.content!=='string'||m.content.length>1_000_000)return { ok: false, reason: "malformed" };
  const role=typeof m.role==='string'?m.role:m.is_user?'user':'assistant';
  if(!['assistant','user','system'].includes(role)||m.is_user!==undefined&&typeof m.is_user!=='boolean'||role==='assistant'&&m.is_user===true||role==='user'&&m.is_user===false)return { ok: false, reason: "malformed" };
  const swipe=m.swipe_id??0;if(typeof swipe!=='number'||!Number.isSafeInteger(swipe)||swipe<0)return { ok: false, reason: "malformed" };
  for(const field of ['name','parent_message_id','branch_id'])if(m[field]!==undefined&&m[field]!==null&&(typeof m[field]!=='string'||String(m[field]).length>256))return { ok: false, reason: "malformed" };
  // Name/image display macros cannot choose branches. Everything else is unproven ancestry.
  const macros=m.content.replace(/\{\{\s*(?:user|persona|char|character)\s*\}\}|\{\{\s*img\s*::[^{}]*\}\}/gi,'');
  if(!allowDynamicMacros&&(macros.includes('{{')||macros.includes('}}')))return { ok: false, reason: "malformed" };
  size+=m.content.length;if(size>MAX_TEXT||output.length>=MAX_PREFIX)return { ok: false, reason: "over_limit" };ids.add(m.id);
  output.push({id:m.id,content:m.content,name:typeof m.name==='string'?m.name:'',role,is_user:role==='user'||m.is_user===true,swipe_id:swipe,parent_message_id:typeof m.parent_message_id==='string'?m.parent_message_id:null,branch_id:typeof m.branch_id==='string'?m.branch_id:null});
  if(m.id===targetId)return { ok: true, messages: output };
 }return { ok: false, reason: "target_missing" };
}
async function hash(text:string):Promise<string>{const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');}

/**
 * F7: prefix-chain memoization. A turn reads its ancestry up to three times
 * (capture, collect, freshness), and each `frames()` walk otherwise issues one
 * SHA-256 per message, up to MAX_PREFIX hashes per walk. A frame digest only
 * depends on the previous frame digest plus this one message, so the memo key
 * includes both: a hit under this key can only occur on a byte-identical chain.
 * The sync cyrb53 content fingerprint costs a fraction of one subtle digest.
 */
const PREFIX_MEMO_LIMIT=4096,PARAGRAPH_MEMO_LIMIT=512;
const prefixMemo=new Map<string,string>();
const paragraphMemo=new Map<string,Promise<string>>();
function memoGet(map:Map<string,unknown>,key:string):unknown{
 const value=map.get(key);
 if(value!==undefined){map.delete(key);map.set(key,value);} // LRU touch
 return value;
}
function memoSet<V>(map:Map<string,V>,key:string,value:V,limit:number):void{
 if(map.size>=limit)map.delete(map.keys().next().value!);
 map.set(key,value);
}
/** Test/teardown helper; production correctness never depends on memo retention. */
export function clearReferenceMemos():void{prefixMemo.clear();paragraphMemo.clear();}
export function referenceMemoStats():{prefixEntries:number;paragraphEntries:number}{
 return {prefixEntries:prefixMemo.size,paragraphEntries:paragraphMemo.size};
}
/** SHA-256 over the paragraph-text array, computed once per distinct content. */
function paragraphDigest(paragraphs:ReadonlyArray<{text:string}>):Promise<string>{
 const serialized=JSON.stringify(paragraphs.map(p=>p.text));
 const key=`${serialized.length}:${cyrb53(serialized)}`;
 const cached=memoGet(paragraphMemo,key) as Promise<string>|undefined;
 if(cached)return cached;
 const promise=hash(serialized).catch(error=>{paragraphMemo.delete(key);throw error;});
 memoSet(paragraphMemo,key,promise,PARAGRAPH_MEMO_LIMIT);
 return promise;
}
/** The prefix chain is byte-identical to the old one; only the deadline is new.
 *  `null` means the reader gave up and is treated like every other early return. */
async function frames(messages:readonly Message[],chatId:string,deadline=Number.POSITIVE_INFINITY):Promise<Frame[]|null> {
 let prefix=await hash(JSON.stringify([1,chatId])),replyNumber=0;const result:Frame[]=[];
 for(const [index,message] of messages.entries()){
  if(Date.now()>=deadline)return null;
  // The previous prefix digest authenticates the whole ancestry: a memo hit on
  // this key is impossible unless every earlier frame was byte-identical.
  const memoKey=`${chatId}\u0000${index}\u0000${message.id}\u0000${message.swipe_id}\u0000${cyrb53(JSON.stringify(message))}\u0000${prefix}`;
  const cached=memoGet(prefixMemo,memoKey) as string|undefined;
  if(cached!==undefined)prefix=cached;
  else{prefix=await hash(JSON.stringify([prefix,message]));memoSet(prefixMemo,memoKey,prefix,PREFIX_MEMO_LIMIT);}
  if(!message.is_user&&message.role!=='system')replyNumber++;  result.push({message,prefixDigest:prefix,messageCount:index+1,replyNumber});
 }if(Date.now()>=deadline)return null;return result;
}
async function matches(record:StoredTurnRecord,frame:Frame):Promise<boolean>{
 const parsed=ReferenceLineageSchema.safeParse(record.referenceLineage);if(!parsed.success)return false;const certificate=parsed.data;
 if(!needsResolution(frame.message.content)&&record.plan.key.sourceFingerprint!==fingerprintForMessage(frame.message))return false;
 return samePresentationTurn(certificate.key,record.plan.key)&&record.plan.key.assistantMessageId===frame.message.id&&String(record.plan.key.swipeId??0)===String(frame.message.swipe_id)&&certificate.prefixDigest===frame.prefixDigest&&certificate.messageCount===frame.messageCount&&certificate.paragraphDigest===await paragraphDigest(record.plan.paragraphs);
}
export async function captureReferenceLineage(messages:readonly unknown[],plan:TurnPlan,expectedRawContent?:string):Promise<ReferenceLineage|undefined>{
 try{const snapshot=referenceMessages(messages,plan.key.assistantMessageId);if(!snapshot)return undefined;const frame=(await frames(snapshot,plan.key.chatId))?.at(-1);if(!frame)return undefined;
  if(frame.message.is_user||frame.message.role==='system'||String(frame.message.swipe_id)!==String(plan.key.swipeId??0))return undefined;
  if(expectedRawContent!==undefined&&frame.message.content!==expectedRawContent)return undefined;
  if(needsResolution(frame.message.content)){if(expectedRawContent===undefined)return undefined;}
  else if(plan.key.sourceFingerprint!==fingerprintForMessage(frame.message))return undefined;
  return ReferenceLineageSchema.parse({version:1,key:plan.key,messageCount:frame.messageCount,prefixDigest:frame.prefixDigest,paragraphDigest:await paragraphDigest(plan.paragraphs)});
 }catch{return undefined;}
}
// Raw source ancestry detects edits without running historical macros or granting
// access to reference history. The two certificates serve different purposes.
export async function captureSourceAncestry(messages: readonly unknown[], plan: TurnPlan, rawContent: string): Promise<ReferenceLineage | undefined> {
 const snapshot = snapshotMessages(messages, plan.key.assistantMessageId, true);
 const target = snapshot?.at(-1);
 if (!snapshot || !target || target.role !== 'assistant' || target.content !== rawContent || target.swipe_id !== (plan.key.swipeId ?? 0)) return undefined;
 const frame = (await frames(snapshot, plan.key.chatId))?.at(-1);
 if (!frame) return undefined;
 return ReferenceLineageSchema.parse({
  version: 1, key: plan.key, messageCount: frame.messageCount,
  prefixDigest: frame.prefixDigest, paragraphDigest: await paragraphDigest(plan.paragraphs),
 });
}

export function hasAncestryCertificate(record: StoredTurnRecord): boolean {
 return [record.sourceAncestry, record.referenceLineage].some(value => {
  const parsed = ReferenceLineageSchema.safeParse(value);
  return parsed.success && samePresentationTurn(parsed.data.key, record.plan.key);
 });
}

function hasUnsupportedCertificateVersion(value: unknown): boolean {
 return Boolean(value && typeof value === 'object' && !Array.isArray(value) && 'version' in value && (value as { version?: unknown }).version !== 1);
}

/** Three-state ancestry check: distinguishes matching, changed, and unavailable (with reason). */
export async function checkReferenceAncestry(
 messages: readonly unknown[] | null | undefined,
 record: StoredTurnRecord,
): Promise<AncestryFreshnessResult> {
 if (!Array.isArray(messages)) return { status: "unavailable", reason: "missing_host" };
 const raw = ReferenceLineageSchema.safeParse(record.sourceAncestry);
 const fromRaw = raw.success && samePresentationTurn(raw.data.key, record.plan.key);
 const lineage = ReferenceLineageSchema.safeParse(record.referenceLineage);
 const fromLineage = lineage.success && samePresentationTurn(lineage.data.key, record.plan.key);
 if (!fromRaw && !fromLineage) {
  if (hasUnsupportedCertificateVersion(record.sourceAncestry) || hasUnsupportedCertificateVersion(record.referenceLineage)) {
   return { status: "unavailable", reason: "unsupported_version" };
  }
  const snapCheck = snapshotMessagesDetailed(messages, record.plan.key.assistantMessageId, true);
  if (!snapCheck.ok && snapCheck.reason === "over_limit") {
   return { status: "unavailable", reason: "over_limit" };
  }
  return { status: "unavailable", reason: "legacy" };
 }
 const parsed = fromRaw ? raw : lineage;
 const snap = snapshotMessagesDetailed(messages, record.plan.key.assistantMessageId, true);
 if (!snap.ok) return { status: "unavailable", reason: snap.reason };
 if ((snap.messages.at(-1)?.swipe_id ?? 0) !== (record.plan.key.swipeId ?? 0)) {
  return { status: "unavailable", reason: "swipe_mismatch" };
 }
 const frame = (await frames(snap.messages, record.plan.key.chatId))?.at(-1);
 if (!frame) return { status: "unavailable", reason: "malformed" };
 if (frame.prefixDigest !== parsed.data!.prefixDigest || frame.messageCount !== parsed.data!.messageCount) {
  return { status: "changed", reason: "prefix_mismatch" };
 }
 return { status: "matching" };
}

// An unavailable certificate is unknown, rather than evidence of a change.
export async function hasChangedReferenceAncestry(messages: readonly unknown[], record: StoredTurnRecord): Promise<boolean> {
 return (await checkReferenceAncestry(messages, record)).status === "changed";
}

// Older saves cannot prove the original full prefix. Check independently saved
// assistant sources for positive edit evidence before adopting an observed baseline.
export async function hasChangedLegacyPredecessor(api: SpindleAPI, messages: readonly unknown[], record: StoredTurnRecord, userId?: string): Promise<boolean> {
 const snapshot = snapshotMessages(messages, record.plan.key.assistantMessageId, true);
 if (!snapshot) return false;
 const predecessors = snapshot.slice(0, -1).filter(message => message.role === 'assistant').slice(-MAX_RECORDS).reverse();
 for (const message of predecessors) {
  const prior = await loadTurnRecord(api, turnPath(record.plan.key.chatId, message.id, message.swipe_id), userId).catch(() => null);
  if (!prior || prior.plan.key.chatId !== record.plan.key.chatId ||
      prior.plan.key.assistantMessageId !== message.id || (prior.plan.key.swipeId ?? 0) !== message.swipe_id) continue;
  const fingerprint = prior.source?.rawFingerprint ?? (!needsResolution(message.content) ? prior.plan.key.sourceFingerprint : undefined);
  if (fingerprint && fingerprint !== fingerprintForMessage(message)) return true;
  if (await hasChangedReferenceAncestry(messages, prior)) return true;
 }
 return false;
}

async function collect(api:SpindleAPI,target:StoredTurnRecord,userId:string|undefined,deadline:number):Promise<ReferenceHistory|undefined>{
 if(!ReferenceLineageSchema.safeParse(target.referenceLineage).success)return undefined;
 const key=target.plan.key,isCurrent=()=>Date.now()<deadline;
 const snapshot=referenceMessages(await api.chat.getMessages(key.chatId),key.assistantMessageId);if(!snapshot||!isCurrent())return undefined;
 const lineage=await frames(snapshot,key.chatId,deadline);if(!lineage)return undefined;const last=lineage.at(-1)!;if(Date.now()>=deadline||!await matches(target,last))return undefined;
 const eligible=lineage.slice(0,-1).filter(frame=>!frame.message.is_user&&frame.message.role!=='system');
 const selected=eligible.slice(-MAX_RECORDS),entries:HistoricalReference[]=[];let truncated=eligible.length>MAX_RECORDS;
 if(Date.now()>=deadline)return undefined;
 // Bound in-flight host reads. Host storage has no cancellation API, so an
 // already-started read may finish remotely; its record is never parsed late.
 const loaded=new Map<number,StoredTurnRecord>();let cursor=selected.length-1;
 await Promise.all(Array.from({length:Math.min(2,selected.length)},async()=>{
  while(isCurrent()){
   const index=cursor--;if(index<0)return;
   try{const record=await loadTurnRecord(api,turnPath(key.chatId,selected[index]!.message.id,selected[index]!.message.swipe_id),userId,isCurrent);if(record&&isCurrent())loaded.set(index,record);}catch{/* Optional reads fail independently. */}
  }
 }));
 if(!isCurrent())return undefined;
 // Newest compatible description per exact kind/name/field. No alias/casing inference.
 const seen=new Set<string>();
 history: for(let index=selected.length-1;index>=0;index--){
  if(!isCurrent())return undefined;
  const record=loaded.get(index),frame=selected[index]!;if(!record)continue;
  if(record.plan.key.chatId!==key.chatId||needsResolution(frame.message.content)||record.plan.key.sourceFingerprint!==fingerprintForMessage(frame.message)||!await matches(record,frame))continue;
  const plainMessage=normalizeForGroundMatch(stripTextEffectTags(frame.message.content));
  const strippedParagraphs=record.plan.paragraphs.map(p=>({text:stripTextEffectTags(p.text)}));
  for(const reference of normalizeStoryReferences(record.plan.storyReferences,strippedParagraphs,{
    paragraphSpeakers:record.plan.paragraphSpeakers,
    detectedLocation:record.plan.scenes[0]?.environment.location??null,
    sourceIndexes:record.plan.paragraphs.map(p=>p.sourceIndex),
  }).reverse()){
   if(!retainableReferenceField(reference.field)||!plainMessage.includes(normalizeForGroundMatch(reference.evidence)))continue;
   const identity=JSON.stringify([reference.kind,reference.name,reference.field]);if(seen.has(identity))continue;seen.add(identity);
   if(entries.length>=128){truncated=true;break history;}
   entries.push({sourceKey:record.plan.key,replyNumber:frame.replyNumber,reference});
  }
 }
 // Freshness: compare the SAME prefix chain instead of two multi-MB strings.
 // Equal chains mean equal normalised snapshots, and a chain can be stopped.
 const fresh=referenceMessages(await api.chat.getMessages(key.chatId),key.assistantMessageId);if(!fresh||Date.now()>=deadline)return undefined;
 const freshLineage=await frames(fresh,key.chatId,deadline);if(!freshLineage)return undefined;
 if(freshLineage[freshLineage.length-1]!.prefixDigest!==last.prefixDigest)return undefined; const parsed=ReferenceHistorySchema.safeParse({version:1,target:key,targetReplyNumber:last.replyNumber,entries,truncated});
 return isCurrent()&&parsed.success&&JSON.stringify(parsed.data).length<=256000?parsed.data:undefined;
}
/** Optional reads are bounded and fail closed without touching primary turn state. */
export async function readReferenceHistory(api:SpindleAPI,target:StoredTurnRecord,userId?:string,deadlineMs=750):Promise<ReferenceHistory|undefined>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 const duration=Math.max(1,Math.min(750,deadlineMs));
 try{return await Promise.race([collect(api,target,userId,Date.now()+duration).catch(()=>undefined),new Promise<undefined>(resolve=>{timer=setTimeout(()=>resolve(undefined),duration);})]);}finally{clearTimeout(timer);}
}
