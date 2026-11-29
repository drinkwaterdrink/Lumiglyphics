import type {SpindleAPI} from 'lumiverse-spindle-types';
import {AssetJobSchema,TurnPlanSchema,type TurnKey} from '../../shared/contracts.js';
import {ImageLibraryArchiveSchema,ImageLibraryPageSchema,ImageLibraryRequestSchema,SavedLibraryImageSchema,type SavedLibraryImage,type ImageLibraryRequest,type ImageLibraryPage,type LibraryImageView} from '../../shared/image-library.js';
import type {StoredTurnRecord} from './storage.js';
import {fingerprintForMessage} from './planner.js';
import {safeImageHistory} from './image-review.js';
import {normalizeImageVersionHistory} from '../../shared/image-version-history.js';
import {dnaNameKey} from '../../shared/character-dna.js';
import {sanitizeDisplayCharacterName} from '../../shared/card-role.js';

export const imageLibrarySegment=(value:string)=>encodeURIComponent(value).replaceAll('%','_');
const occurrence=(e:SavedLibraryImage)=>JSON.stringify([e.key,e.jobId,e.imageId]);
const sameKey=(a:TurnKey,b:TurnKey)=>a.chatId===b.chatId&&a.assistantMessageId===b.assistantMessageId&&String(a.swipeId??0)===String(b.swipeId??0)&&a.sourceFingerprint===b.sourceFingerprint&&a.revision===b.revision;
function cueCharacters(
 cue:StoredTurnRecord['plan']['visualCues'][number]|undefined,
 scene?:StoredTurnRecord['plan']['scenes'][number],
):string[]{
 const names:string[]=[];
 if(cue?.character?.trim())names.push(cue.character.trim());
 if(Array.isArray(cue?.ensembleSubjects))for(const subject of cue.ensembleSubjects)if(subject?.name?.trim()&&!names.includes(subject.name.trim()))names.push(subject.name.trim());
 if(names.length===0&&cue?.kind!=='background'&&Array.isArray(scene?.cast))for(const member of scene.cast)if(member?.trim()&&!names.includes(member.trim()))names.push(member.trim());
 return names.slice(0,24);
}
function collect(record:StoredTurnRecord):SavedLibraryImage[]{
 const entries:SavedLibraryImage[]=[];
 for(const job of record.jobs){
  if(!job.imageId||!['generated','browser_ready'].includes(job.status)||!sameKey(job.ownerTurnKey,record.plan.key))continue;
  const cue=[...record.plan.visualCues,...(record.plan.cacheCues??[])].find(c=>c.assetJobId===job.jobId);
  const scene=cue?record.plan.scenes.find(s=>s.sceneId===cue.sceneId):undefined;
  const request=job.provider==='cache'?undefined:(record.imageRequests??[]).filter(r=>r.jobId===job.jobId&&r.state==='approved'&&r.createdAt<=(job.generatedAt??record.updatedAt)).at(-1);
  const template=request?.imagePromptMetadata?.template??cue?.imageTemplate;
  const characters=cueCharacters(cue,scene);
  const caption=(cue?.resolvedAttire||cue?.attire||template?.name||'').trim().slice(0,300);
  const sceneForParagraph = record.plan.scenes.filter((s) => job.paragraphIndex >= s.startParagraph).at(-1) ?? record.plan.scenes[0];
  const locationName = sceneForParagraph?.environment?.location?.trim().slice(0, 200);
  const parsed=SavedLibraryImageSchema.safeParse({key:record.plan.key,imageId:job.imageId,jobId:job.jobId,paragraphIndex:job.paragraphIndex,createdAt:job.generatedAt??record.updatedAt,excerpt:(record.plan.paragraphs[job.paragraphIndex]?.text??'').slice(0,600),
   ...(locationName?{location:locationName}:{}),
   ...(record.source?{rawFingerprint:record.source.rawFingerprint}:{}),role:template?.category==='portrait'?'portrait':template?.category==='environment'?'background':'scene',...(template?{template:template.name}:{}),
   ...(characters.length?{characters}:{}),...(caption?{caption}:{}),
   ...(request?{prompt:request.prompt,negativePrompt:request.negativePrompt,model:request.model,provider:request.provider}:{})});
  if(parsed.success)entries.push(parsed.data);
 }
 for(const [jobId,versions] of Object.entries(normalizeImageVersionHistory(record.previousVersions))){
  const job=record.jobs.find(j=>j.jobId===jobId);if(!job)continue;
  const cue=[...record.plan.visualCues,...(record.plan.cacheCues??[])].find(c=>c.assetJobId===jobId);
  const scene=cue?record.plan.scenes.find(s=>s.sceneId===cue.sceneId):undefined;
  const characters=cueCharacters(cue,scene);
  for(const version of versions){
   if(entries.some(e=>e.imageId===version.imageId&&e.jobId===jobId))continue;
   const req=record.imageRequests?.find(r=>r.jobId===jobId&&r.state==='approved'&&r.requestId===version.provenance?.requestId);
   const template=req?.imagePromptMetadata?.template??cue?.imageTemplate;
   const parsed=SavedLibraryImageSchema.safeParse({key:record.plan.key,imageId:version.imageId,jobId,versionId:version.versionId,paragraphIndex:job.paragraphIndex,createdAt:version.timestamp,excerpt:(record.plan.paragraphs[job.paragraphIndex]?.text??'').slice(0,600),
    ...(record.source?{rawFingerprint:record.source.rawFingerprint}:{}),role:template?.category==='portrait'?'portrait':template?.category==='environment'?'background':'scene',...(template?{template:template.name}:{}),
    ...(characters.length?{characters}:{}),
    ...(version.prompt?{prompt:version.prompt}:{}),...(version.negativePrompt?{negativePrompt:version.negativePrompt}:{}),
    ...(req?{model:req.model,provider:req.provider}:version.summary?.model||version.summary?.provider?{...(version.summary.model?{model:version.summary.model}:{}),...(version.summary.provider?{provider:version.summary.provider}:{})}:{})});
   if(parsed.success)entries.push(parsed.data);
  }
 }
 for(const [jobId,image] of Object.entries(record.previousImages??{})){
  if(entries.some(e=>e.imageId===image.imageId))continue;
  const job=record.jobs.find(j=>j.jobId===jobId);if(!job)continue;
  const parsed=SavedLibraryImageSchema.safeParse({key:record.plan.key,imageId:image.imageId,jobId,paragraphIndex:job.paragraphIndex,createdAt:record.updatedAt,excerpt:(record.plan.paragraphs[job.paragraphIndex]?.text??'').slice(0,600),role:'scene',legacyPrevious:true,...(record.source?{rawFingerprint:record.source.rawFingerprint}:{})});
  if(parsed.success)entries.push(parsed.data);
 }
 return entries;
}
/** Preserve unknown archives and original prompt attribution; never persist URLs/parameters/credentials. */
export function mergeImageLibrary(previous:StoredTurnRecord|undefined,next:StoredTurnRecord):unknown{
 const existing=previous?.imageLibrary??next.imageLibrary;
 const parsed=ImageLibraryArchiveSchema.safeParse(existing);
 if(existing!==undefined&&!parsed.success)return existing;
 const entries=parsed.success?[...parsed.data.entries]:[];let full=parsed.success&&parsed.data.full;
 // Serialize the existing archive once, not again for every candidate on every save.
 let serializedLength=JSON.stringify(entries).length;
 const seen=new Set(entries.map(occurrence));
 const prior=parseRecord(previous),current=parseRecord(next);
 for(const candidate of [...(prior?collect(prior):[]),...(current?collect(current):[])]){
  const identity=occurrence(candidate);if(seen.has(identity))continue;
  // A legacy fallback may have lacked prompt attribution; keep the first known real completion.
  if(candidate.legacyPrevious&&entries.some(e=>e.imageId===candidate.imageId&&e.jobId===candidate.jobId))continue;
  const addedLength=JSON.stringify(candidate).length+(entries.length?1:0);
  if(entries.length>=128||serializedLength+addedLength>480000){full=true;continue;}
  entries.push(candidate);serializedLength+=addedLength;seen.add(identity);
 }
 return {version:1,entries,full,...(parsed.success&&parsed.data.incomplete?{incomplete:true}:{})};
}
function parseRecord(raw:unknown):StoredTurnRecord|null{
 if(!raw||typeof raw!=='object')return null;
 const r=raw as StoredTurnRecord,plan=TurnPlanSchema.safeParse(r.plan);if(!plan.success||!Array.isArray(r.jobs))return null;
 const previousImages:NonNullable<StoredTurnRecord['previousImages']>={};
 if(r.previousImages&&typeof r.previousImages==='object')for(const [id,value] of Object.entries(r.previousImages))if(value&&typeof value.imageId==='string'&&value.imageId.length<=256)previousImages[id]={imageId:value.imageId,imageUrl:''};
 const source=r.source?.version===2&&typeof r.source.rawFingerprint==='string'?r.source:undefined;
 const result={...r,speaker:typeof r.speaker==='string'?r.speaker:'',previousImages,updatedAt:typeof r.updatedAt==='string'?r.updatedAt:plan.data.createdAt,plan:plan.data,jobs:r.jobs.flatMap(j=>{const parsed=AssetJobSchema.safeParse(j);return parsed.success?[parsed.data]:[];}),imageRequests:safeImageHistory(r.imageRequests??[])};
 delete result.source;if(source)result.source=source;return result;
}
/** Read-only pagination: bounded turn files and verified images per request (default 24, max 120). */
export async function readImageLibraryPage(api:SpindleAPI,input:ImageLibraryRequest,user:string):Promise<ImageLibraryPage>{
 const request=ImageLibraryRequestSchema.parse(input);
 const limit=request.limit??24;
 if(!await api.chats.get(request.chatId,user))throw new Error('This chat is unavailable.');
 const readMessages=async()=> (await api.chat.getMessages(request.chatId)).filter(m=>!m.is_user&&m.role!=='system');
 const messages=await readMessages();
 const signature=JSON.stringify(messages.map(m=>[m.id,m.swipe_id??0,fingerprintForMessage(m)]));
 const anchorIndex=messages.findIndex(m=>m.id===request.anchor.messageId);
 if(anchorIndex<0||Number(messages[anchorIndex]!.swipe_id??0)!==request.anchor.swipeId)throw new Error('The reading position changed. Refresh the library.');
 const prefix=`turns/${imageLibrarySegment(request.chatId)}/`;
 const anchorPath=`${prefix}${imageLibrarySegment(request.anchor.messageId)}/${imageLibrarySegment(String(request.anchor.swipeId))}.json`;
 const anchor=parseRecord(await api.userStorage.getJson(anchorPath,{fallback:null,userId:user}));
 const matchesMessage=(record:StoredTurnRecord,message:typeof messages[number])=>String(record.plan.key.swipeId??0)===String(message.swipe_id??0)&&(record.source?.rawFingerprint??record.plan.key.sourceFingerprint)===fingerprintForMessage(message);
 if(!anchor||anchor.plan.key.chatId!==request.chatId||anchor.plan.key.assistantMessageId!==request.anchor.messageId||anchor.plan.key.sourceFingerprint!==request.anchor.sourceFingerprint||!matchesMessage(anchor,messages[anchorIndex]!))throw new Error('The reading source changed. Refresh the library.');
 // The host lists paths relative to the requested directory (including native
 // separators on Windows). Older adapters may return storage-root-relative paths.
 const listed=(await api.userStorage.list(prefix,user)).flatMap(entry=>{
  if(typeof entry!=='string')return [];
  const relative=entry.replaceAll('\\','/');
  const path=relative.startsWith(prefix)?relative:relative.startsWith('turns/')?'':prefix+relative;
  const tail=path.slice(prefix.length);
  if(!path.startsWith(prefix)||path.length>1200||! /^[^/]+\/[^/]+\.json$/.test(tail)||tail.split('/').some(part=>part==='.'||part==='..')||/[\r\n\0:]/.test(tail))return [];
  return [path];
 });
 const listedSet=new Set(listed),byDirectory=new Map<string,string[]>();
 for(const path of listed){if(!path.startsWith(prefix)||path.length>1200)continue;const slash=path.lastIndexOf('/'),directory=path.slice(0,slash+1);if(!/^[^/]+\.json$/.test(path.slice(slash+1)))continue;const paths=byDirectory.get(directory)??[];paths.push(path);byDirectory.set(directory,paths);}
 const eligible=request.range==='read'?messages.slice(0,anchorIndex+1):messages;
 const sources=eligible.flatMap((message,index)=>{
  const messagePrefix=`${prefix}${imageLibrarySegment(message.id)}/`;
  const active=`${messagePrefix}${imageLibrarySegment(String(message.swipe_id??0))}.json`;
  const paths=request.versions==='active'?(listedSet.has(active)?[active]:[]):byDirectory.get(messagePrefix)??[];
  return paths.map(path=>({path,message,index}));
 }).sort((a,b)=>(request.order==='newest'?b.index-a.index:a.index-b.index)||a.path.localeCompare(b.path)).slice(0,10000);
 const [start,skip]=(request.cursor??'0:0').split(':').map(Number);let file=start!,entrySkip=skip!,scanned=0;
 const replies:ImageLibraryPage['replies']=[];
 const entries:LibraryImageView[]=[];const notices=new Set<string>();
 if(listed.length>10000)notices.add('The scan is limited to 10,000 saved turn files.');
 while(file<sources.length&&entries.length<limit&&scanned<limit){
  const source=sources[file]!;scanned++;
  let record:StoredTurnRecord|null=null;
  try{record=parseRecord(await api.userStorage.getJson(source.path,{fallback:null,userId:user}));}catch{notices.add('Some saved replies could not be read.');}
  if(!record||record.plan.key.chatId!==request.chatId||record.plan.key.assistantMessageId!==source.message.id||source.path!==`${prefix}${imageLibrarySegment(record.plan.key.assistantMessageId)}/${imageLibrarySegment(String(record.plan.key.swipeId??0))}.json`){file++;entrySkip=0;continue;}
  const rawFingerprint=fingerprintForMessage(source.message);
  const active=String(record.plan.key.swipeId??0)===String(source.message.swipe_id??0)&&(record.source?.rawFingerprint??record.plan.key.sourceFingerprint)===rawFingerprint;
  const archive=ImageLibraryArchiveSchema.safeParse(record.imageLibrary);
  if(record.imageLibrary!==undefined&&!archive.success)notices.add('An unsupported saved history was preserved; only recoverable current pictures are shown.');
  if(archive.success&&archive.data.full)notices.add('A reply reached its saved-history limit; some older replacements may be unavailable.');
  if(archive.success&&archive.data.incomplete)notices.add('An earlier saved record could not be recovered; its missing image references are unavailable.');
  const candidates=[...(archive.success?archive.data.entries:[]),...collect(record)];
  const first=new Map<string,SavedLibraryImage>();for(const candidate of candidates)if(!first.has(occurrence(candidate)))first.set(occurrence(candidate),candidate);
  const unique=[...first.values()].filter(e=>e.key.chatId===request.chatId&&e.key.assistantMessageId===source.message.id);
  const queryLower=request.templateQuery?.trim().toLocaleLowerCase()??'';
  const cleanSpeaker=sanitizeDisplayCharacterName(record.speaker);
  const replyLocations=record.plan.scenes.map(s=>s.environment?.location).filter(Boolean);
  const matchesQuery=(entry?:typeof unique[number])=>{
   if(!queryLower)return true;
   if(entry){
    if(entry.template?.toLocaleLowerCase().includes(queryLower))return true;
    if(entry.caption?.toLocaleLowerCase().includes(queryLower))return true;
    if((entry.characters??[]).some(c=>c.toLocaleLowerCase().includes(queryLower)))return true;
   }
   if(cleanSpeaker.toLocaleLowerCase().includes(queryLower))return true;
   if(record.plan.paragraphSpeakers.some(s=>s?.toLocaleLowerCase().includes(queryLower)))return true;
   if(replyLocations.some(loc=>loc.toLocaleLowerCase().includes(queryLower)))return true;
   return false;
  };
  const rows=unique.flatMap(e=>{
   if(request.role!=='all'&&e.role!==request.role)return [];
   if(request.templateQuery&&!matchesQuery(e))return [];
   const sameVersion=active&&e.key.sourceFingerprint===record.plan.key.sourceFingerprint&&e.key.revision===record.plan.key.revision;
   const current=sameVersion&&record.jobs.some(j=>j.jobId===e.jobId&&(j.imageId===e.imageId||(!['generated','browser_ready'].includes(j.status)&&record.previousImages?.[j.jobId]?.imageId===e.imageId)));
   if(request.versions==='active'&&!sameVersion){notices.add('Some earlier replies or edited messages have saved images on alternate versions. Switch Message versions in Filters to include them.');return [];}
   if(sameVersion&&!current&&!request.includeReplaced){notices.add('Some regenerated/replaced pictures are hidden. Check "Include replaced pictures" in Filters to view them.');return [];}
   if(request.range==='read'&&source.message.id===request.anchor.messageId&&(e.paragraphIndex>request.anchor.paragraphIndex|| (sameVersion&&e.key.sourceFingerprint!==request.anchor.sourceFingerprint)))return [];
   return [{...e,messageNumber:source.index+1,versionLabel:(sameVersion?(current?'current':'replaced'):'alternate') as LibraryImageView['versionLabel']}];
  }).sort((a,b)=>request.order==='newest'?b.createdAt.localeCompare(a.createdAt):a.createdAt.localeCompare(b.createdAt));
  if(request.mode==='story'&&(active||request.versions==='all')&&(!request.templateQuery&&request.role==='all'||rows.length||(request.role==='all'&&matchesQuery()))){
   const visible=record.plan.paragraphs.filter(p=>request.range!=='read'||source.message.id!==request.anchor.messageId||p.index<=request.anchor.paragraphIndex);
   let budget=12000;const paragraphs:ImageLibraryPage['replies'][number]['paragraphs']=[];let truncated=false;
   for(const paragraph of visible){if(paragraphs.length>=256||budget<=0){truncated=true;break;}const text=paragraph.text.slice(0,budget);if(text.length<paragraph.text.length)truncated=true;budget-=text.length;const pSpeaker=sanitizeDisplayCharacterName(record.plan.paragraphSpeakers[paragraph.index])||cleanSpeaker;paragraphs.push({index:paragraph.index,text,speaker:pSpeaker.slice(0,256)});}
   replies.push({versionLabel:active?'current':'alternate',key:record.plan.key,messageNumber:source.index+1,speaker:cleanSpeaker.slice(0,256),paragraphs,truncated});
  }
  let i=entrySkip;
  for(;i<rows.length&&entries.length<limit;i++){
   const row=rows[i]!;let thumbnailUrl:string|undefined;
   try{const image=await api.images.get(row.imageId,{userId:user,specificity:'sm'});if(image&&['image/png','image/jpeg','image/webp','image/avif','image/gif'].includes(image.mime_type)&&image.url.startsWith('/api/v1/images/')&&!image.url.includes('\\'))thumbnailUrl=image.url;}catch{/* unavailable stays visible */}
   entries.push({...row,available:!!thumbnailUrl,...(thumbnailUrl?{thumbnailUrl,imageUrl:`/api/v1/images/${encodeURIComponent(row.imageId)}`}:{})});
  }
  if(i<rows.length){entrySkip=i;break;}
  file++;entrySkip=0;
 }
 const currentMessages=await readMessages();
 const currentAnchor=parseRecord(await api.userStorage.getJson(anchorPath,{fallback:null,userId:user}));
 if(signature!==JSON.stringify(currentMessages.map(m=>[m.id,m.swipe_id??0,fingerprintForMessage(m)]))||!currentAnchor||!sameKey(anchor.plan.key,currentAnchor.plan.key))throw new Error('The story changed while loading. Refresh the library.');
 return ImageLibraryPageSchema.parse({entries,replies,nextCursor:file<sources.length?`${file}:${entrySkip}`:null,notice:[...notices].join(' ')});
}

export interface CharacterGalleryEntry {
 imageUrl:string;
 imageId?:string;
 caption?:string;
 messageId?:string;
}

/** Collect persisted character gallery photos across all active-branch saved turns (newest first). */
export async function collectActiveCharacterGalleries(
 api:SpindleAPI,
 chatId:string,
 userId:string|undefined,
 messages:ReadonlyArray<{id?:string;message_id?:string;swipe_id?:number|string|null;is_user?:boolean;role?:string}>,
):Promise<Record<string,CharacterGalleryEntry[]>>{
 const galleries:Record<string,CharacterGalleryEntry[]>={};
 if(!api.userStorage?.getJson)return galleries;
 const prefix=`turns/${imageLibrarySegment(chatId)}/`;
 const assistantMsgs=messages.filter(m=>!m.is_user&&m.role!=='system'&&(m.id||m.message_id));
 if(assistantMsgs.length===0)return galleries;
 let listedSet:Set<string>|null=null;
 if(typeof api.userStorage.list==='function'){
  try{
   const listed=(await api.userStorage.list(prefix,userId)).flatMap(entry=>{
    if(typeof entry!=='string')return [];
    const relative=entry.replaceAll('\\','/');
    const path=relative.startsWith(prefix)?relative:relative.startsWith('turns/')?'':prefix+relative;
    const tail=path.slice(prefix.length);
    if(!path.startsWith(prefix)||path.length>1200||!/^[^/]+\/[^/]+\.json$/.test(tail)||tail.split('/').some(p=>p==='.'||p==='..')||/[\r\n\0:]/.test(tail))return [];
    return [path];
   });
   listedSet=new Set(listed);
  }catch{listedSet=null;}
 }
 const candidatePaths:string[]=[];
 for(let i=assistantMsgs.length-1;i>=0&&candidatePaths.length<120;i--){
  const m=assistantMsgs[i]!;
  const msgId=String(m.id??m.message_id);
  const swipe=String(m.swipe_id??0);
  const path=`${prefix}${imageLibrarySegment(msgId)}/${imageLibrarySegment(swipe)}.json`;
  if(listedSet&&!listedSet.has(path))continue;
  candidatePaths.push(path);
  if(!listedSet&&candidatePaths.length>=40)break;
 }
 const seenUrls=new Map<string,Set<string>>();
 const pushPhoto=(rawName:string,entry:CharacterGalleryEntry)=>{
  const key=dnaNameKey(rawName);
  if(!key)return;
  const list=galleries[key]??(galleries[key]=[]);
  if(list.length>=48)return;
  const seen=seenUrls.get(key)??(()=>{const s=new Set<string>();seenUrls.set(key,s);return s;})();
  if(seen.has(entry.imageUrl))return;
  seen.add(entry.imageUrl);
  list.push(entry);
 };
 for(const path of candidatePaths){
  let record:StoredTurnRecord|null=null;
  try{record=parseRecord(await api.userStorage.getJson(path,{fallback:null,...(userId?{userId}:{})}));}catch{record=null;}
  if(!record||record.plan.key.chatId!==chatId)continue;
  const cues=[...record.plan.visualCues,...(record.plan.cacheCues??[])];
  const jobsNewest=[...record.jobs].sort((a,b)=>(b.paragraphIndex-a.paragraphIndex)||String(b.generatedAt??'').localeCompare(String(a.generatedAt??'')));
  for(const job of jobsNewest){
   const imageId=job.imageId||(!['generated','browser_ready'].includes(job.status)?record.previousImages?.[job.jobId]?.imageId:undefined);
   if(!imageId)continue;
   const cue=cues.find(c=>c.assetJobId===job.jobId);
   const scene=cue?record.plan.scenes.find(s=>s.sceneId===cue.sceneId):undefined;
   const names=cueCharacters(cue,scene);
   if(names.length===0)continue;
   const request=job.provider==='cache'?undefined:(record.imageRequests??[]).filter(r=>r.jobId===job.jobId&&r.state==='approved').at(-1);
   const template=request?.imagePromptMetadata?.template??cue?.imageTemplate;
   const caption=(cue?.resolvedAttire||cue?.attire||template?.name||'Scene portrait').trim().slice(0,300);
   const imageUrl=`/api/v1/images/${encodeURIComponent(imageId)}`;
   for(const name of names)pushPhoto(name,{imageUrl,imageId,caption,messageId:record.plan.key.assistantMessageId});
  }
  const archive=ImageLibraryArchiveSchema.safeParse(record.imageLibrary);
  if(archive.success){
   for(const saved of [...archive.data.entries].reverse()){
    if(!saved.characters?.length)continue;
    if(saved.key.sourceFingerprint!==record.plan.key.sourceFingerprint||saved.key.revision!==record.plan.key.revision)continue;
    if(!record.jobs.some(j=>j.jobId===saved.jobId&&j.imageId===saved.imageId))continue;
    const imageUrl=`/api/v1/images/${encodeURIComponent(saved.imageId)}`;
    const caption=(saved.caption||saved.template||'Scene portrait').trim().slice(0,300);
    for(const name of saved.characters)pushPhoto(name,{imageUrl,imageId:saved.imageId,caption,messageId:saved.key.assistantMessageId});
   }
  }
 }
 return galleries;
}
