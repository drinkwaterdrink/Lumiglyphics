import { renderEntityStockIcon } from './entity-icons.js';
import { sceneImageUrlFor } from "./image-loader.js";
import type { ReaderWorkspace } from "./reader-workspace.js";
import {validateStoryDocuments,visibleStoryDocuments} from '../../shared/story-documents.js';
import {stripTextEffectTags} from '../../shared/text-effects.js';
import {sceneSuggestions, type SceneSuggestion, availableInteractionVerbs,buildInteractionDraft,buildSyntheticInteractionDraft,mergeInteractionDraft,type DraftMergeMode,type InteractionDraft} from '../../shared/scene-interactions.js';
import {referenceEntriesWithHistory,dossierWithHistory,selectEarlierDossier,normalizeTooltipPreferences,linkEntityMentions,createReferenceLinkBudget,eligibleEntities,selectReaderDossier,entityOverride,applyOverrideFactEdits,type TooltipPreferences} from '../../shared/dossiers.js';
import {referenceHistoryFor,type ReferenceHistory} from '../../shared/reference-history.js';
import {isOccurrenceSuppressed,occurrenceCorrectionKey,type ReferenceOccurrenceCorrection} from '../../shared/reference-corrections.js';
import {advanceWorldLensCheckpoint,computeWorldLensChanges,type WorldLensChangeEvent,type WorldLensCheckpoint} from '../../shared/world-lens-changes.js';
import {samePresentationTurn,type ReaderPresentation,type PresentationEntity,type PresentationSnapshot} from '../../shared/presentation-entities.js';
import {parseReaderPresentation,presentationTurnKey,createPresentationCursor} from '../../shared/presentation-selectors.js';
import {
  createItemId,
  createLocationId,
  deriveShortAliases,
  findMatchingItem,
  findMatchingLocation,
  formatItemDNAToPromptClause,
  formatLocationDNAToPromptClause,
  type StoryDnaRequester,
  type StoryDNASet,
} from '../../shared/story-dna.js';
import { findCharacterDNA, type CharacterDNA } from '../../shared/character-dna.js';
import type {AssetView,DocumentAssetView,TurnView} from '../../protocol.js';
import type { SageInsight } from '../../shared/contracts.js';
import type { StoryDocument } from '../../shared/story-documents.js';
import type { LocationArtAction, LocationArtLibrary } from '../../shared/stage-assets.js';
import {applyEntityAnchors,clearEntityAnchors,protectedEntityRanges} from './entity-anchors.js';
import {DossierCard,DOSSIER_CSS,DOCKED_DOSSIER_CSS,type DossierSceneHubContext,type DossierVisualContext} from './dossier-card.js';
export class StageDossiers {
 private prefs=normalizeTooltipPreferences({});private presentation:ReaderPresentation|undefined;private paragraphs:readonly string[]=[];private index=-1;
 private history:ReferenceHistory|undefined;
 private storyDna:StoryDNASet={locations:{},items:{},revision:0};
 private storyDnaRequester?:StoryDnaRequester;
 private rescanLoreRequester?:()=>void;
 private locationArtLibrary:LocationArtLibrary={version:1,locations:[]};
 private locationArtRequester?:(action:LocationArtAction)=>void;
 private characterDnaLibrary:Record<string,CharacterDNA>={};
 private characterDnaSaver?:(dna:CharacterDNA)=>void;
 private tooltipPopover:HTMLElement|null=null;
 private tooltipTrigger:HTMLElement|null=null;
 private tooltipDismissCleanup:(()=>void)|null=null;
 private tooltipHolding=false;
 private sageInsights: readonly SageInsight[] = [];
 private readonly occurrenceCorrections=new Map<string,ReferenceOccurrenceCorrection>();
 private readonly worldLensCheckpoints=new Map<string,WorldLensCheckpoint>();
 private readonly loadedPersistedChats=new Set<string>();
 private pendingWorldLensVisit:{chatId:string;checkpoint:WorldLensCheckpoint}|null=null;
 private loadPersistedForChat(chatId:string):void {
  if(!chatId || this.loadedPersistedChats.has(chatId)) return;
  this.loadedPersistedChats.add(chatId);
  try{
   const rawCorr=globalThis.localStorage?.getItem(`lumiglyphics.refCorrections.${chatId}`);
   if(rawCorr){
    const parsed=JSON.parse(rawCorr) as ReferenceOccurrenceCorrection[];
    if(Array.isArray(parsed)){
     for(const item of parsed){
      if(item?.anchor?.sourceFingerprint) this.occurrenceCorrections.set(occurrenceCorrectionKey(item.anchor),item);
     }
    }
   }
   const rawCp=globalThis.localStorage?.getItem(`lumiglyphics.worldLensCheckpoint.${chatId}`);
   if(rawCp){
    const cp=JSON.parse(rawCp) as WorldLensCheckpoint;
    if(cp&&typeof cp.branchKey==='string') this.worldLensCheckpoints.set(chatId,cp);
   }
  }catch{}
 }
 private saveOccurrenceCorrections(chatId:string):void {
  if(!chatId) return;
  try{
   const list=[...this.occurrenceCorrections.values()].slice(-200);
   globalThis.localStorage?.setItem(`lumiglyphics.refCorrections.${chatId}`,JSON.stringify(list));
  }catch{}
 }
 private commitPendingWorldLensVisit():void {
  if(!this.pendingWorldLensVisit) return;
  const {chatId,checkpoint}=this.pendingWorldLensVisit;
  this.pendingWorldLensVisit=null;
  this.worldLensCheckpoints.set(chatId,checkpoint);
  try{
   globalThis.localStorage?.setItem(`lumiglyphics.worldLensCheckpoint.${chatId}`,JSON.stringify(checkpoint));
  }catch{}
 }
 private jumpToParagraphHandler?:(paragraphIndex:number)=>void;
 private trackPill:HTMLElement|null=null;
 private trackCleanup:(()=>void)|null=null;
 private documentAssets:Record<string,DocumentAssetView>={};
 private documentArtBusy=new Set<string>();
 private documentArtErrors=new Map<string,string>();
 private documentComposeBusy=new Set<string>();
 private documentComposeErrors=new Map<string,string>();
 private documentArtRequester?:(documentId:string,throughParagraphIndex:number,forceRegenerate?:boolean)=>void;
 private lightboxOpener?:(imageUrl:string,alt:string)=>void;
 private snapshotAt:(index:number)=>PresentationSnapshot|undefined=()=>undefined;
 private priorLinks:(index:number)=>{used:number;priorIds:Set<string>}=()=>({used:0,priorIds:new Set()});
 private salientByParagraph=new Map<number,Set<string>>();
 private rebuildSalientIndex():void {
  this.salientByParagraph.clear();
  if(!this.presentation)return;
  const mark=(pIdx:number,entityId:string)=>{
   if(pIdx<0)return;
   let set=this.salientByParagraph.get(pIdx);
   if(!set){set=new Set();this.salientByParagraph.set(pIdx,set);}
   set.add(entityId);
  };
  const entities=this.presentation.version===2
   ? this.presentation.entities
   : (this.presentation.snapshots[this.presentation.snapshots.length-1]?.entities??[]);
  for(const e of entities){
   for(const f of e.facts){
    if(f.visibility==='observed'&&f.revealedAt&&f.revealedAt.paragraphIndex>e.firstParagraph){
     mark(f.revealedAt.paragraphIndex,e.id);
    }
   }
   if(e.kind==='object'){
    const doc=this.matchStoryDocument(e,this.presentation.documents??[]);
    if(doc){
     for(const sec of doc.sections){
      if(sec.paragraphIndex>e.firstParagraph)mark(sec.paragraphIndex,e.id);
     }
     for(const obs of doc.observations??[]){
      if(obs.paragraphIndex>e.firstParagraph)mark(obs.paragraphIndex,e.id);
     }
    }
   }
  }
 }
 private resetLinkBudget():void{
  this.rebuildSalientIndex();
  const normalizedParagraphs=this.paragraphs.map(p=>stripTextEffectTags(p));
  this.priorLinks=this.presentation?createReferenceLinkBudget(this.presentation,normalizedParagraphs,this.prefs,this.salientByParagraph):()=>({used:0,priorIds:new Set()});
 }
 private visibleCombinedDocuments():StoryDocument[] {
  const docs=[...visibleStoryDocuments(this.presentation?.documents??[],Math.max(0,this.index))];
  const seen=new Set(docs.map(d=>d.name.trim().toLowerCase()));
  for(const entry of Object.values(this.storyDna.documents??{})){
   const key=entry.name.trim().toLowerCase();
   if(seen.has(key))continue;
   seen.add(key);
   docs.push({
    id:entry.id,
    name:entry.name,
    kind:(entry.kind as StoryDocument['kind'])||'note',
    paragraphIndex:entry.observations?.[0]?.paragraphIndex??entry.sections?.[0]?.paragraphIndex??0,
    aliases:entry.aliases??[],
    ...(entry.visualDetails?{visualDetails:entry.visualDetails}:{}),
    ...(entry.observations?{observations:entry.observations}:{}),
    sections:(entry.sections??[]).map(s=>({paragraphIndex:s.paragraphIndex,start:0,end:s.text.length,text:s.text})),
   });
  }
  return docs;
 }
 private workspace:ReaderWorkspace|undefined;
 private workspaceMounted=false;
 private turnMedia:TurnView|null=null; private card:DossierCard;private tray=document.createElement('button');private ready=false;
 constructor(private root:HTMLElement,private text:HTMLElement,controls:HTMLElement,private hold:()=>void,private release:()=>void,private save:(prefs:TooltipPreferences)=>void,private draftTools?:{current:()=>string;apply:(text:string)=>boolean;focus:()=>void},documentOpen?:(open:boolean)=>void,private dossierOpen?:(open:boolean)=>void,private displayedImageUrl?:()=>string|null) {
  const style=document.createElement('style');style.textContent=DOSSIER_CSS;root.append(style);
  this.card=new DossierCard(root,()=>{this.commitPendingWorldLensVisit();this.dossierOpen?.(false);this.workspace?.toolClosed("story");this.release();},(entity,patch)=>this.updateOverride(entity,patch),documentOpen);
  this.card.setDocumentOptionsResolver((docId)=>({
   asset:this.documentAssets[docId]??null,
   busy:this.documentArtBusy.has(docId),
   ...(this.documentArtErrors.get(docId)?{error:this.documentArtErrors.get(docId)!}:{}),
   ...(this.storyDna.documents?.[docId]?.customNotes?{customNote:this.storyDna.documents[docId]!.customNotes}:{}),
   ...(this.storyDna.documents?.[docId]?.composedContent?{composedContent:this.storyDna.documents[docId]!.composedContent}:{}),
   composeBusy:this.documentComposeBusy.has(docId),
   ...(this.documentComposeErrors.get(docId)?{composeError:this.documentComposeErrors.get(docId)!}:{}),
   ...(this.storyDnaRequester?{
    onCompose:(hint?:string)=>{
     const doc=this.visibleCombinedDocuments().find(d=>d.id===docId);
     this.documentComposeBusy.add(docId);
     this.documentComposeErrors.delete(docId);
     this.card.refreshActiveDocument(docId);
     this.storyDnaRequester?.({
      action:'compose_document',
      documentId:docId,
      name:doc?.name??docId,
      ...(doc?.kind?{kind:doc.kind}:{}),
      ...(hint?{hint}:{}),
     });
    },
    onSaveComposed:(content:string)=>{
     const doc=this.visibleCombinedDocuments().find(d=>d.id===docId);
     this.storyDnaRequester?.({
      action:'save_document_content',
      documentId:docId,
      name:doc?.name??docId,
      ...(doc?.kind?{kind:doc.kind}:{}),
      content,
     });
    },
    onSaveNote:(note:string)=>{
     const doc=this.visibleCombinedDocuments().find(d=>d.id===docId);
     this.storyDnaRequester?.({
      action:'save_document_note',
      documentId:docId,
      name:doc?.name??docId,
      ...(doc?.kind?{kind:doc.kind}:{}),
      note,
     });
    },
   }:{}),
   ...(this.prefs.actionsEnabled&&this.draftTools?{
    onInspectHandwriting:()=>{
     if (!this.ready || !this.prefs.enabled || !this.prefs.actionsEnabled) return false;
     const letter = visibleStoryDocuments(this.presentation?.documents ?? [], this.index).find(doc => doc.id === docId && doc.kind === "letter");
     if (!letter) return false;
     const merged = mergeInteractionDraft(this.draftTools!.current(), "I look closely at the handwriting on " + letter.name + ".", "insert");
     if (merged === null || !this.draftTools!.apply(merged)) return false;
     this.card.close();
     this.workspace?.close();
     this.draftTools!.focus();
     return true;
    },
    onExamineCloser:()=>{
     const doc=this.visibleCombinedDocuments().find(d=>d.id===docId);
     const docName=doc?.name??'the document';
     const merged=mergeInteractionDraft(this.draftTools!.current(),`I carefully inspect and read ${docName} in full.`,'insert');
     if(merged!==null&&this.draftTools!.apply(merged)){
      this.card.close();
      this.workspace?.close();
      this.draftTools!.focus();
     }
    },
   }:{}),
   ...(this.documentArtRequester?{
    onGenerate:(regenerate:boolean)=>{
     this.documentArtBusy.add(docId);
     this.documentArtErrors.delete(docId);
     this.card.refreshDocumentStage(docId);
     this.documentArtRequester?.(docId,Math.max(0,this.index),regenerate);
    },
   }:{}),
   ...(this.lightboxOpener?{
    onLightbox:(asset)=>this.lightboxOpener?.(asset.imageUrl,'Document closeup'),
   }:{}),
  }));
  this.tray.type='button';this.tray.dataset.vnReferences='';this.tray.dataset.vnControl='references';this.tray.innerHTML='<span data-vn-control-icon aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M12 5.5c-3-2-6.5-2-9-1v14c2.5-1 6-1 9 1 3-2 6.5-2 9-1v-14c-2.5-1-6-1-9 1Z"/><path d="M12 5.5v14M6 8h3M6 11h3M15 8h3M15 11h3"/></svg></span>';this.tray.title='World Lens';this.tray.setAttribute('aria-label','World Lens');this.tray.hidden=true;
  this.tray.onclick=event=>{event.stopPropagation();this.dismissTooltipPopover();this.dismissTrackPill();if(this.workspace)this.workspace.open('story',this.tray);else this.openReferences();};controls.append(this.tray);
  this.bindHighlightTracker();
 }
 setDramaticIronyLens(enabled:boolean):void {
  this.card.setDramaticIronyLens(enabled);
 }
 setStoryDna(storyDna:StoryDNASet):void {
  this.storyDna=storyDna;
  const hadCompose=this.documentComposeBusy.size>0;
  for(const docId of [...this.documentComposeBusy]){
   if(storyDna.documents?.[docId]?.composedContent) this.documentComposeBusy.delete(docId);
  }
  this.card.setStoryDna(storyDna);
  if(this.card.isOpen()){
   this.card.setSceneHubContext(this.buildSceneHubContext(this.snapshot()));
   if(hadCompose) this.card.refreshActiveDocument();
  }
 }
 setStoryDnaRequester(fn:StoryDnaRequester):void {
  this.storyDnaRequester=fn;
  this.card.setStoryDnaRequester(fn);
 }
 setRescanLoreRequester(fn:()=>void):void {
  this.rescanLoreRequester=fn;
  if(this.card.isOpen())this.card.setSceneHubContext(this.buildSceneHubContext(this.snapshot()));
 }
 setStoryDnaError(error:string):void {
  const hadCompose=this.documentComposeBusy.size>0;
  for(const docId of this.documentComposeBusy){
   this.documentComposeErrors.set(docId,error);
  }
  this.documentComposeBusy.clear();
  this.card.setStoryDnaError(error);
  if(hadCompose) this.card.refreshActiveDocument();
 }
 setLocationArtLibrary(library:LocationArtLibrary):void {
  this.locationArtLibrary=library;
  this.card.setLocationArtLibrary(library);
 }
 setLocationArtRequester(fn:(action:LocationArtAction)=>void):void {
  this.locationArtRequester=fn;
  this.card.setLocationArtRequester(fn);
 }
 setDocumentArtRequester(fn:(documentId:string,throughParagraphIndex:number,forceRegenerate?:boolean)=>void):void {
  this.documentArtRequester=fn;
 }
 setLightboxOpener(fn:(imageUrl:string,alt:string)=>void):void {
  this.lightboxOpener=fn;
 }
 applyDocumentImageStatus(msg:{documentId:string;contentHash:string;status:'generating'|'ready'|'failed';imageId?:string;imageUrl?:string;error?:string}):void {
  if(msg.status==='generating'){
   this.documentArtBusy.add(msg.documentId);
   this.documentArtErrors.delete(msg.documentId);
  }else if(msg.status==='ready'&&msg.imageId&&msg.imageUrl){
   this.documentArtBusy.delete(msg.documentId);
   this.documentArtErrors.delete(msg.documentId);
   this.documentAssets={
    ...this.documentAssets,
    [msg.documentId]:{documentId:msg.documentId,contentHash:msg.contentHash,imageId:msg.imageId,imageUrl:msg.imageUrl},
   };
   if(this.tooltipPopover?.dataset.docId===msg.documentId){
    const thumb=this.tooltipPopover.querySelector<HTMLElement>('.vn-inline-tooltip-thumb');
    if(thumb){thumb.replaceChildren();const img=document.createElement('img');img.src=msg.imageUrl;img.alt='';thumb.append(img);}
   }
  }else if(msg.status==='failed'){
   this.documentArtBusy.delete(msg.documentId);
   if(msg.error)this.documentArtErrors.set(msg.documentId,msg.error);
  }
  this.card.refreshDocumentStage(msg.documentId);
 }
 setCharacterDnaLibrary(library:Record<string,CharacterDNA>):void {
  this.characterDnaLibrary={...library};
  if(this.card.isOpen())this.card.setSceneHubContext(this.buildSceneHubContext(this.snapshot()));
 }
 setCharacterDnaSaver(fn:(dna:CharacterDNA)=>void):void {
  this.characterDnaSaver=fn;
 }
 connectWorkspace(workspace:ReaderWorkspace,mount:HTMLElement):void {
  if(this.workspaceMounted&&this.workspace===workspace)return;
  this.workspace=workspace;this.workspaceMounted=true;
  const style=document.createElement('style');style.textContent=DOSSIER_CSS+DOCKED_DOSSIER_CSS;mount.append(style);
  this.card.setDocked();
  if(this.folioOpener)this.card.setFolioOpener((charName)=>{this.npcActionToolsHandler?.(this.buildNpcActionTools(charName),charName);this.workspace?.open('character');this.folioOpener?.(charName);});
  workspace.register('story',{element:this.card.host,hideAtHome:true,enter:()=>this.openReferences(),leave:()=>this.card.close(),back:()=>this.card.back()});
 }
 setParagraphJumper(handler:(paragraphIndex:number)=>void):void{this.jumpToParagraphHandler=handler;}
 private folioOpener?: (charName: string) => void;
 private npcActionToolsHandler?: (tools: { drafts: InteractionDraft[]; current: () => string; focus: () => void; apply: (draft: InteractionDraft, mode: DraftMergeMode) => boolean } | null, charName?: string) => void;
 setNpcActionToolsHandler(fn: (tools: { drafts: InteractionDraft[]; current: () => string; focus: () => void; apply: (draft: InteractionDraft, mode: DraftMergeMode) => boolean } | null, charName?: string) => void): void {
  this.npcActionToolsHandler = fn;
 }
 buildNpcActionTools(charName: string): { drafts: InteractionDraft[]; current: () => string; focus: () => void; apply: (draft: InteractionDraft, mode: DraftMergeMode) => boolean } | null {
  const snapshot = this.snapshot();
  if (!snapshot || !this.ready || !this.prefs.enabled || !this.prefs.actionsEnabled || !this.draftTools) return null;
  const targetKey = charName.trim().toLocaleLowerCase();
  if (!targetKey) return null;
  const entity = eligibleEntities(snapshot.entities, this.prefs, snapshot.at.key.chatId).find(
   (e) => e.kind === 'npc' && [e.name, ...e.aliases].some((alias) => alias.trim().toLocaleLowerCase() === targetKey),
  );
  if (!entity) return null;
  const drafts = availableInteractionVerbs(entity, snapshot).flatMap((verb) => {
   const draft = buildInteractionDraft(entity, verb, snapshot);
   return draft ? [draft] : [];
  });
  if (drafts.length === 0) return null;
  const tools = this.draftTools;
  return {
   drafts,
   current: tools.current,
   focus: tools.focus,
   apply: (draft, mode) => {
    const now = this.snapshot();
    if (!now || !this.ready || !this.prefs.enabled || !this.prefs.actionsEnabled || !samePresentationTurn(now.at.key, draft.key) || now.at.paragraphIndex !== draft.paragraphIndex) return false;
    const liveEntity = eligibleEntities(now.entities, this.prefs, now.at.key.chatId).find((e) => e.id === draft.entityId);
    if (!liveEntity || !buildInteractionDraft(liveEntity, draft.verb, now)) return false;
    const text = mergeInteractionDraft(tools.current(), draft.text, mode);
    return text !== null && tools.apply(text);
   },
  };
 }
 private matchStoryDocument(entity: PresentationEntity, docs: readonly StoryDocument[]): StoryDocument | undefined {
  const names = new Set([entity.name, ...entity.aliases].map((n) => n.trim().toLocaleLowerCase()).filter(Boolean));
  return docs.find((d) => {
   if (names.has(d.name.trim().toLocaleLowerCase())) return true;
   return (d.aliases ?? []).some((a) => names.has(a.trim().toLocaleLowerCase()));
  });
 }
 setFolioOpener(fn: (charName: string) => void): void {
  this.folioOpener = fn;
  this.card.setFolioOpener((charName) => {
    this.npcActionToolsHandler?.(this.buildNpcActionTools(charName), charName);
    fn(charName);
    this.workspace?.open('character');
  });
 }
  speakerAvatarUrl(speakerName: string): string | null {
   const needle = speakerName.trim().toLocaleLowerCase();
   if (!needle) return null;
   const matchedChar = findCharacterDNA(this.characterDnaLibrary, speakerName);
   if (matchedChar?.referenceImageUrl) return matchedChar.referenceImageUrl;
   const snapshot = this.snapshot();
   if (snapshot) {
    const npc = snapshot.entities.find((e) =>
     e.kind === 'npc' && (e.name.trim().toLocaleLowerCase() === needle || e.aliases.some((a) => a.trim().toLocaleLowerCase() === needle))
    );
    if (npc) {
     const resolved = this.resolveVisualContext(npc).imageUrl;
     if (resolved) return resolved;
    }
   }
   const urlOf = (a: AssetView) => a.stageAsset?.displayImageUrl ?? sceneImageUrlFor(a) ?? undefined;
   const portrait = [...(this.turnMedia?.assets ?? [])].reverse().find((a) =>
    (a.status === 'generated' || a.status === 'browser_ready') &&
    a.stageAsset?.role === 'portrait' &&
    a.stageAsset.character?.trim().toLocaleLowerCase() === needle &&
    Boolean(urlOf(a))
   );
   return portrait ? urlOf(portrait) ?? null : null;
  }
  private buildSceneHubContext(snapshot:PresentationSnapshot|undefined):DossierSceneHubContext {
  const eligible=snapshot?eligibleEntities(snapshot.entities,this.prefs,snapshot.at.key.chatId):[];
  const activePlace=snapshot?.locationId?eligible.find(e=>e.kind==='place'&&e.id===snapshot.locationId):eligible.find(e=>e.kind==='place');
  const firstStoredLoc=Object.values(this.storyDna.locations)[0];
  const activeLocationName=activePlace?.name??firstStoredLoc?.name;
  const locationDna=activeLocationName?findMatchingLocation(this.storyDna.locations,activeLocationName):undefined;
  const locationImageUrl=locationDna?.referenceImageUrl??(activePlace?this.resolveVisualContext(activePlace).imageUrl:this.displayedImageUrl?.()??undefined);
  const npcList=eligible.filter(e=>e.kind==='npc');
  const sortedCast=[...npcList].sort((a,b)=>Number(snapshot!.presentEntityIds.includes(b.id))-Number(snapshot!.presentEntityIds.includes(a.id)));
  const presentCast=sortedCast.map(e=>{
   const matchedChar=findCharacterDNA(this.characterDnaLibrary,e.name);
   const hasWardrobe=Boolean(matchedChar?.wardrobeStates&&Object.keys(matchedChar.wardrobeStates).length>0);
   return {
    id:e.id,
    name:e.name,
    imageUrl:this.resolveVisualContext(e).imageUrl,
    present:Boolean(snapshot?.presentEntityIds.includes(e.id)),
    ...(matchedChar?{dnaId:matchedChar.id}:{}),
    ...(hasWardrobe?{wardrobeStates:matchedChar!.wardrobeStates,activeWardrobeKey:matchedChar!.activeWardrobeKey,activeOutfit:matchedChar!.activeOutfit}:{}),
   };
  });
  const activeItems=eligible.filter(e=>e.kind==='object').map(e=>({id:e.id,name:e.name,imageUrl:this.resolveVisualContext(e).imageUrl}));
  const activeChatId=snapshot?.at.key.chatId??'';
  const hiddenOverrides=this.prefs.overrides
   .filter(o=>o.suppressed&&(!activeChatId||o.chatId===activeChatId||o.chatId==='local'))
   .map(o=>({kind:o.kind,name:o.name}));
  return {
   ...(activePlace?{activeLocationId:activePlace.id}:{}),
   ...(activeLocationName?{activeLocationName}:{}),
   ...(locationImageUrl?{locationImageUrl}:{}),
   ...(locationDna?{locationDna}:{}),
   presentCast,
   activeItems,
   sceneDocuments:visibleStoryDocuments(this.presentation?.documents??[],Math.max(0,this.index)),
   hiddenOverrides,
   onUnhideOverride:(kind,name)=>{
    this.updateOverride({id:`unhide:${kind}:${name}`,kind,name,aliases:[],firstParagraph:0,facts:[]},{suppressed:false});
    this.card.setSceneHubContext(this.buildSceneHubContext(this.snapshot()));
   },
   actionsEnabled:Boolean(this.prefs.enabled&&this.prefs.actionsEnabled&&this.draftTools),
   ...(this.rescanLoreRequester?{onRescanLore:this.rescanLoreRequester}:{}),
   ...(this.draftTools?{
    onDraftAction:(draftText:string)=>{
     const merged=mergeInteractionDraft(this.draftTools!.current(),draftText,'insert');
     if(merged!==null&&this.draftTools!.apply(merged)){
      this.card.close();
      this.workspace?.close();
      this.draftTools!.focus();
     }
    },
   }:{}),
   ...(this.characterDnaSaver?{onSelectWardrobe:(charIdOrName:string,key:string,outfit:string)=>{
     const target=this.characterDnaLibrary[charIdOrName]??findCharacterDNA(this.characterDnaLibrary,charIdOrName);
     if(!target)return;
     const nextDna:CharacterDNA={...target,activeWardrobeKey:key,activeOutfit:outfit,lastUpdated:Date.now()};
     this.characterDnaLibrary={...this.characterDnaLibrary,[target.id]:nextDna};
     this.characterDnaSaver?.(nextDna);
     if(this.card.isOpen())this.card.setSceneHubContext(this.buildSceneHubContext(this.snapshot()));
   }}:{}),
   ...(snapshot?(()=>{
    const chatId=snapshot.at.key.chatId;
    this.loadPersistedForChat(chatId);
    const branchKey=`${snapshot.at.key.sourceFingerprint}:${snapshot.at.key.revision}`;
    const currentIdx=Math.max(0,this.index);
    const events:WorldLensChangeEvent[]=[];
    if(activePlace){
     events.push({id:`loc:${activePlace.id}`,kind:'location',label:activePlace.name,detail:activePlace.facts[0]?.value??'',paragraphIndex:activePlace.firstParagraph??0,sourceFingerprint:snapshot.at.key.sourceFingerprint,revision:snapshot.at.key.revision});
    }
    for(const e of eligible){
     if(e.kind==='npc'){
      const outfitFact=e.facts.find(f=>f.field==='outfit');
      if(outfitFact){
       events.push({id:`outfit:${e.id}:${outfitFact.id}`,kind:'outfit',label:e.name,detail:outfitFact.value,paragraphIndex:outfitFact.revealedAt?.paragraphIndex??e.firstParagraph??0,sourceFingerprint:snapshot.at.key.sourceFingerprint,revision:snapshot.at.key.revision});
      }
      const relFact=e.facts.find(f=>f.field==='relationship');
      if(relFact){
       events.push({id:`rel:${e.id}:${relFact.id}`,kind:'relationship',label:e.name,detail:relFact.value,paragraphIndex:relFact.revealedAt?.paragraphIndex??e.firstParagraph??0,sourceFingerprint:snapshot.at.key.sourceFingerprint,revision:snapshot.at.key.revision});
      }
     }else if(e.kind==='object'){
      events.push({id:`item:${e.id}`,kind:'item',label:e.name,detail:e.facts[0]?.value??'',paragraphIndex:e.firstParagraph??0,sourceFingerprint:snapshot.at.key.sourceFingerprint,revision:snapshot.at.key.revision});
     }
    }
    const changesSinceLastVisit=computeWorldLensChanges(events,this.worldLensCheckpoints.get(chatId),currentIdx,branchKey);
    this.pendingWorldLensVisit={chatId,checkpoint:advanceWorldLensCheckpoint(chatId,branchKey,currentIdx,events)};
    return {
     changesSinceLastVisit,
     ...(this.jumpToParagraphHandler?{onJumpToParagraph:(paragraphIndex:number)=>{this.commitPendingWorldLensVisit();this.card.close();this.jumpToParagraphHandler?.(paragraphIndex);}}:{}),
    };
   })():{}),
  };
 }
 private mergedTrayEntries(snapshot:PresentationSnapshot|undefined) {
  const base=snapshot?referenceEntriesWithHistory(snapshot,this.prefs,this.history):[];
  const chatId=snapshot?.at.key.chatId??'';
  const merged=[...base];
  for (const loc of Object.values(this.storyDna.locations)) {
   if (base.some(e=>e.entity.kind==='place'&&Boolean(findMatchingLocation({[loc.id]:loc}, e.entity.name)))) continue;
   if (chatId && entityOverride(this.prefs, chatId, { kind: 'place', name: loc.name })?.suppressed) continue;
   const desc=formatLocationDNAToPromptClause(loc) || loc.notes || 'Saved location profile.';
   merged.push({
    entity:{id:`dna:loc:${loc.id}`,kind:'place',name:loc.name,aliases:loc.aliases,firstParagraph:0,facts:desc?[{id:`dna_loc_${loc.id}`,entityId:`dna:loc:${loc.id}`,field:'description',value:desc,visibility:'observed',source:{provider:'user' as any,recordId:loc.id,chatId:snapshot?.at.key.chatId??'local',messageId:'story-dna',sourceFingerprint:'dna',observedAt:loc.lastUpdated},revealedAt:{key:snapshot?.at.key??({chatId:'local',assistantMessageId:'0',swipeId:0,sourceFingerprint:'0'} as any),paragraphIndex:0}}]:[]},
    current:false,
    pinned:false,
    label:desc,
    overview:desc,
    earlier:false,
   } as any);
  }
  for (const item of Object.values(this.storyDna.items)) {
   if (base.some(e=>e.entity.kind==='object'&&Boolean(findMatchingItem({[item.id]:item}, e.entity.name)))) continue;
   if (chatId && entityOverride(this.prefs, chatId, { kind: 'object', name: item.name })?.suppressed) continue;
   const desc=formatItemDNAToPromptClause(item) || item.description || 'Saved item profile.';
   merged.push({
    entity:{id:`dna:item:${item.id}`,kind:'object',name:item.name,aliases:item.aliases,firstParagraph:0,facts:desc?[{id:`dna_item_${item.id}`,entityId:`dna:item:${item.id}`,field:'description',value:desc,visibility:'observed',source:{provider:'user' as any,recordId:item.id,chatId:snapshot?.at.key.chatId??'local',messageId:'story-dna',sourceFingerprint:'dna',observedAt:item.lastUpdated},revealedAt:{key:snapshot?.at.key??({chatId:'local',assistantMessageId:'0',swipeId:0,sourceFingerprint:'0'} as any),paragraphIndex:0}}]:[]},
    current:false,
    pinned:false,
    label:desc,
    overview:desc,
    earlier:false,
   } as any);
  }
  return merged;
 }
 private openReferences():void {
  const snapshot=this.snapshot();this.hold();this.dismissTooltipPopover();this.dismissTrackPill();
  this.card.setSceneHubContext(this.buildSceneHubContext(snapshot));
  this.card.openTray(this.mergedTrayEntries(snapshot),this.tray,(id,trigger)=>this.open(id,trigger),!this.prefs.enabled?'Story references are disabled. You can enable them in Reading settings.':this.limitationNote()??(!snapshot&&!Object.keys(this.storyDna.locations).length&&!Object.keys(this.storyDna.items).length?'No established references are available at this reading position.':this.prefs.rememberReferences&&this.history?.truncated?'Showing a limited recent selection of earlier descriptions.':undefined),entity=>this.resolveVisualContext(entity));
 }
 private limitationNote():string|undefined {
  if(this.presentation?.version!==2||!this.presentation.warnings?.length)return undefined;
  return this.presentation.availableThrough<this.presentation.paragraphCount-1?`Story references are available through paragraph ${this.presentation.availableThrough+1} of ${this.presentation.paragraphCount} for this long reply.`:'Some additional story references were omitted in this long reply.';
 }
 isOpen():boolean{return this.card.isOpen();}
 setTurnMedia(turn:TurnView|null):void{
  this.turnMedia=turn;
  this.setDocumentAssets(turn?.documentAssets);
 }
 setDocumentAssets(assets?:Record<string,DocumentAssetView>):void{
  this.documentAssets={...(assets??{})};
  for(const docId of Object.keys(this.documentAssets)){
   this.documentArtBusy.delete(docId);
   this.documentArtErrors.delete(docId);
  }
 }
 clearDocumentArtState():void{
  this.documentArtBusy.clear();
  this.documentArtErrors.clear();
 }
 recapImages(): Map<number, string> {
  const images = new Map<number, string>();
  for (const asset of this.turnMedia?.assets ?? []) {
   if (asset.status === "browser_ready" && asset.imageId && asset.paragraphIndex <= this.index) {
    images.set(asset.paragraphIndex, asset.imageId);
   }
  }
  return images;
 }
 sceneSuggestions(): SceneSuggestion[] {
  if (!this.ready || !this.prefs.enabled || !this.prefs.actionsEnabled) return [];
  const snapshot = this.snapshot();
  if (!snapshot) return [];
  const eligible = eligibleEntities(snapshot.entities, this.prefs, snapshot.at.key.chatId);
  const letter = visibleStoryDocuments(this.presentation?.documents ?? [], this.index).filter(doc => doc.kind === "letter").at(-1);
  return sceneSuggestions(snapshot, eligible, letter?.name);
 }
 scenePostcardSummary():{
  locationName?:string|undefined;
  locationImageUrl?:string|undefined;
  lighting?:string|undefined;
  presentCast:Array<{id:string;name:string}>;
  documents:Array<{id:string;name:string;kind:string}>;
 } {
  const snapshot=this.snapshot();
  const hub=this.buildSceneHubContext(snapshot);
  const docs=visibleStoryDocuments(this.presentation?.documents??[],Math.max(0,this.index));
  return {
   locationName:hub.activeLocationName,
   locationImageUrl:hub.locationImageUrl,
   lighting:hub.locationDna?.lighting,
   presentCast:hub.presentCast.filter(c=>c.present!==false).map(c=>({id:c.id,name:c.name})),
   documents:docs.map(d=>({id:d.id,name:d.name,kind:d.kind})),
  };
 }
 beatDocuments(index:number):StoryDocument[] {
  const docs=visibleStoryDocuments(this.presentation?.documents??[],Math.max(0,index));
  return docs.filter(d=>
   d.paragraphIndex===index
   || d.sections.some(s=>s.paragraphIndex===index)
   || Boolean(d.observations?.some(o=>o.paragraphIndex===index))
  );
 }
 openDocumentById(docId:string,trigger:HTMLElement):boolean {
  const docs=this.visibleCombinedDocuments();
  const target=docs.find(d=>d.id===docId);
  if(!target)return false;
  this.hold();this.dossierOpen?.(true);this.dismissTooltipPopover();this.dismissTrackPill();
  this.card.setSceneHubContext(this.buildSceneHubContext(this.snapshot()));
  if(this.workspace&&this.workspace.destination!=='story'){this.workspace.open('story',trigger);this.card.clearBack();}
  this.card.openDocument(target,()=>this.openReferences(),trigger);
  return true;
 }
 openTrayFromStage():boolean{
  const snapshot=this.snapshot();
  const entries=this.mergedTrayEntries(snapshot);
  const hasDocs=this.visibleCombinedDocuments().length>0;
  if(this.tray.hidden&&!entries.length&&!hasDocs)return false;
  if(!entries.length&&!hasDocs)return false;
  this.hold();this.dossierOpen?.(true);this.dismissTooltipPopover();this.dismissTrackPill();
  this.card.setSceneHubContext(this.buildSceneHubContext(snapshot));
  if(this.workspace){this.workspace.open('story',this.root.querySelector<HTMLElement>('[data-vn-control="lens"]')??this.tray);return true;}
  this.card.openTray(entries,this.tray,(id,trigger)=>this.open(id,trigger),this.prefs.rememberReferences&&this.history?.truncated?'Showing a limited recent selection of earlier descriptions.':undefined,entity=>this.resolveVisualContext(entity));
  return true;
 }
 openEntityFromStage(id:string,trigger:HTMLElement):void{this.open(id,trigger);}
 sceneHudEntries():Array<{id:string;name:string;kind:'npc'|'place'|'object';pinned:boolean}>{
  if(!this.ready||!this.prefs.enabled)return [];
  const snapshot=this.snapshot();if(!snapshot)return [];
  const entries=referenceEntriesWithHistory(snapshot,this.prefs,this.history).filter(e=>e.current);
  const places=entries.filter(e=>e.entity.kind==='place'&&snapshot.locationId&&e.entity.id===snapshot.locationId);
  const others=entries.filter(e=>!(e.entity.kind==='place'&&snapshot.locationId&&e.entity.id===snapshot.locationId));
  return [...places,...others].slice(0,6).map(e=>({id:e.entity.id,name:e.entity.name,kind:e.entity.kind,pinned:e.pinned}));
 }
 setContext(value:ReaderPresentation|undefined,paragraphs:readonly string[],history?:ReferenceHistory):void {
  this.dismissTooltipPopover();this.dismissTrackPill();
  this.card.close();this.card.resetForContext();this.index=-1;this.ready=false;this.paragraphs=paragraphs;
  this.presentation=parseReaderPresentation(value,undefined,paragraphs.length);
  this.snapshotAt=this.presentation?createPresentationCursor(this.presentation):()=>undefined;
  this.resetLinkBudget();
  if(this.presentation?.documents)this.presentation.documents=validateStoryDocuments(this.presentation.documents,paragraphs.map(text=>({text:stripTextEffectTags(text)})));
  const key=this.presentation?presentationTurnKey(this.presentation):undefined;this.history=key?referenceHistoryFor(history,key):undefined;
  clearEntityAnchors(this.text);this.tray.hidden=true;
 }
 patchLore(value:ReaderPresentation|undefined,paragraphs:readonly string[],history?:ReferenceHistory):void {
  this.paragraphs=paragraphs;
  this.presentation=parseReaderPresentation(value,undefined,paragraphs.length);
  this.snapshotAt=this.presentation?createPresentationCursor(this.presentation):()=>undefined;
  this.resetLinkBudget();
  if(this.presentation?.documents)this.presentation.documents=validateStoryDocuments(this.presentation.documents,paragraphs.map(text=>({text:stripTextEffectTags(text)})));
  const key=this.presentation?presentationTurnKey(this.presentation):undefined;
  this.history=key?referenceHistoryFor(history,key):undefined;
  if(this.ready&&this.index>=0)this.refresh(this.index);
 }
 setHistory(history:ReferenceHistory|undefined):void{const key=this.presentation?presentationTurnKey(this.presentation):undefined,next=key?referenceHistoryFor(history,key):undefined;if(JSON.stringify(next)===JSON.stringify(this.history))return;this.history=next;this.dismissTooltipPopover();this.dismissTrackPill();this.card.close();this.dossierOpen?.(false);if(this.ready)this.refresh(this.index);}
 setPreferences(value:TooltipPreferences):void{const next=normalizeTooltipPreferences(value);if(JSON.stringify(next)===JSON.stringify(this.prefs))return;this.prefs=next;this.resetLinkBudget();this.dismissTooltipPopover();this.dismissTrackPill();this.card.close();this.dossierOpen?.(false);if(this.ready)this.refresh(this.index);else{clearEntityAnchors(this.text);this.tray.hidden=true;}}
 cursor(index:number):void{if(index!==this.index){this.dismissTooltipPopover();this.dismissTrackPill();this.card.close();this.dossierOpen?.(false);this.npcActionToolsHandler?.(null);this.index=index;this.ready=false;this.tray.hidden=true;}}
 private snapshot(){return this.snapshotAt(this.index);}
 private dismissTooltipPopover(restoreFocus=false):void {
  const trigger=this.tooltipTrigger;
  this.tooltipTrigger=null;
  if(this.tooltipDismissCleanup){this.tooltipDismissCleanup();this.tooltipDismissCleanup=null;}
  if(this.tooltipPopover){this.tooltipPopover.remove();this.tooltipPopover=null;}
  if(this.tooltipHolding){
   this.tooltipHolding=false;
   if(!this.card.isOpen())this.release();
  }
  if(restoreFocus&&trigger?.isConnected&&typeof trigger.focus==='function'){
   trigger.focus({preventScroll:true});
  }
 }
 private dismissTrackPill():void {
  if(this.trackPill){this.trackPill.remove();this.trackPill=null;}
 }
 private bindHighlightTracker():void {
  const onPointerOrKeyUp=()=>{
   if(typeof window==='undefined'||typeof window.getSelection!=='function')return;
   const sel=window.getSelection();
   if(!sel||sel.isCollapsed)return;
   const phrase=sel.toString().replace(/\s+/g,' ').trim();
   if(phrase.length<2||phrase.length>80)return;
   const anchorNode=sel.anchorNode;
   const contains=typeof (this.text as unknown as {contains?:(n:Node|null)=>boolean}).contains==='function'
    ? (this.text as unknown as {contains:(n:Node|null)=>boolean}).contains(anchorNode)
    : false;
   if(!contains)return;
   let rect:{left:number;top:number;bottom:number}|null=null;
   try{rect=sel.rangeCount>0?sel.getRangeAt(0).getBoundingClientRect():null;}catch{rect=null;}
   this.showTrackSelectionPill(phrase,rect);
  };
  const onDocClick=(e:Event)=>{
   const path: (EventTarget | undefined)[]=typeof e.composedPath==='function'?e.composedPath():[];
   const inside=path.length>0?path.includes(this.trackPill!):Boolean(e.target&&typeof (this.trackPill as any)?.contains==='function'&&(this.trackPill as any).contains(e.target));
   if(this.trackPill&&!inside)this.dismissTrackPill();
  };
  this.text.addEventListener?.('pointerup',onPointerOrKeyUp);
  this.text.addEventListener?.('mouseup',onPointerOrKeyUp);
  this.text.addEventListener?.('keyup',onPointerOrKeyUp);
  const doc=this.root.ownerDocument;
  doc?.addEventListener?.('pointerdown',onDocClick);
  this.trackCleanup=()=>{
   this.text.removeEventListener?.('pointerup',onPointerOrKeyUp);
   this.text.removeEventListener?.('mouseup',onPointerOrKeyUp);
   this.text.removeEventListener?.('keyup',onPointerOrKeyUp);
   doc?.removeEventListener?.('pointerdown',onDocClick);
  };
 }
 showTrackSelectionPill(phrase:string,rect?:{left:number;top:number;bottom:number}|null):void {
  const clean=phrase.replace(/\s+/g,' ').trim();
  if(clean.length<2||clean.length>80||(!this.storyDnaRequester&&!this.folioOpener))return;
  this.dismissTrackPill();
  const bar=document.createElement('div');
  bar.dataset.vnTrackSelection='';
  bar.setAttribute('role','toolbar');
  bar.setAttribute('aria-label',`Track "${clean}" in World Lens`);
  bar.addEventListener('pointerdown',e=>e.stopPropagation());
  bar.addEventListener('click',e=>e.stopPropagation());
  const lbl=document.createElement('span');
  lbl.textContent=`＋ Track “${clean.length>24?`${clean.slice(0,22)}…`:clean}”:`;
  bar.append(lbl);
  const btns:Array<[string,'document'|'place'|'object'|'npc']>=[
   ['📄 Doc','document'],
   ['📍 Place','place'],
   ['💎 Item','object'],
   ['👤 NPC','npc'],
  ];
  for(const [label,kind] of btns){
   const b=document.createElement('button');
   b.type='button';
   b.dataset.trackKind=kind;
   b.textContent=label;
   b.onclick=()=>{
    this.trackSelectedPhrase(clean,kind);
    this.dismissTrackPill();
   };
   bar.append(b);
  }
  const closeBtn=document.createElement('button');
  closeBtn.type='button';
  closeBtn.textContent='×';
  closeBtn.setAttribute('aria-label','Dismiss selection tracker');
  closeBtn.onclick=()=>this.dismissTrackPill();
  bar.append(closeBtn);
  const stageRect=typeof this.root.getBoundingClientRect==='function'?this.root.getBoundingClientRect():null;
  const top=rect&&rect.top>54?rect.top-48:((stageRect?.top??0)+54);
  const maxLeft = Math.max(12, (typeof window !== 'undefined' ? window.innerWidth : 400) - 240);
  const left=rect?Math.min(maxLeft, Math.max(12,rect.left)):((stageRect?.left??0)+16);
  bar.style.top=`${top}px`;
  bar.style.left=`${left}px`;
  this.root.append(bar);
  this.trackPill=bar;
 }
 trackSelectedPhrase(phrase:string,kind:'document'|'place'|'object'|'npc',excerptOverride?:string):void {
  const clean=phrase.replace(/\s+/g,' ').trim();
  if(clean.length<2)return;
  const excerpt=(excerptOverride??stripTextEffectTags(this.paragraphs[this.index]??this.text.textContent??clean)).trim().slice(0,600)||clean;
  if(this.storyDnaRequester){
   this.storyDnaRequester({action:'add_custom_lexicon',term:clean,kind});
   if(kind==='place'){
    this.storyDnaRequester({
     action:'save_location',
     location:{id:createLocationId(clean),name:clean,aliases:deriveShortAliases(clean),environmentDescription:excerpt,persistentElements:[],connectedLocations:[],autoDiscovered:false,lastUpdated:Date.now()},
    });
   }else if(kind==='object'){
    this.storyDnaRequester({
     action:'save_item',
     item:{id:createItemId(clean),name:clean,aliases:deriveShortAliases(clean),description:excerpt,distinctiveFeatures:[],colors:[],autoDiscovered:false,lastUpdated:Date.now()},
    });
   }else if(kind==='document'){
    this.storyDnaRequester({
     action:'save_document_note',
     documentId:`doc-manual-${createItemId(clean)}`,
     name:clean,
     kind:'note',
     note:excerpt,
    });
   }
  }
  if(kind==='npc'&&this.folioOpener){
   this.folioOpener(clean);
   this.workspace?.open('character');
  }
  if(this.ready&&this.index>=0)this.refresh(this.index);
 }
 private showTooltipPopover(id:string,trigger:HTMLElement):void {
  const snapshot=this.snapshot();if(!snapshot){this.open(id,trigger);return;}
  if(this.tooltipPopover?.dataset.entityId===id){this.dismissTooltipPopover();return;}
  this.dismissTooltipPopover();
  this.tooltipTrigger=trigger;
  this.tooltipHolding=true;
  this.hold();
  const current=eligibleEntities(snapshot.entities,this.prefs,snapshot.at.key.chatId).some(e=>e.id===id);
  const rawSelected=current?selectReaderDossier(id,snapshot,this.prefs.detail,this.prefs.fieldGroups,this.prefs.maxFactsPerEntity):selectEarlierDossier(id,snapshot,this.prefs,this.history);
  if(!rawSelected){this.open(id,trigger);return;}
  const selected=applyOverrideFactEdits(rawSelected,entityOverride(this.prefs,snapshot.at.key.chatId,rawSelected.entity));
  const entity=selected.entity;
  const visual=this.resolveVisualContext(entity);
  const matchedDoc=current&&entity.kind==='object'
   ? this.matchStoryDocument(entity,visibleStoryDocuments(this.presentation?.documents??[],Math.max(0,this.index)))
   : undefined;
  const docAsset=matchedDoc?this.documentAssets[matchedDoc.id]:undefined;

  const pop=document.createElement('div');
  pop.className='vn-inline-tooltip-popover';
  pop.style.maxWidth='calc(100vw - 20px)';
  pop.dataset.entityId=id;
  if(matchedDoc)pop.dataset.docId=matchedDoc.id;
  pop.setAttribute('role','dialog');
  pop.setAttribute('aria-label',`${entity.name} quick summary`);
  pop.addEventListener('click',e=>e.stopPropagation());
  const head=document.createElement('div');head.className='vn-inline-tooltip-head';
  const thumb=document.createElement('div');thumb.className='vn-inline-tooltip-thumb';
  const thumbUrl=matchedDoc?docAsset?.imageUrl:visual.imageUrl;
  if(thumbUrl){const img=document.createElement('img');img.src=thumbUrl;img.alt='';thumb.append(img);}
  else thumb.innerHTML=renderEntityStockIcon(matchedDoc?'document':entity.kind,matchedDoc?matchedDoc.kind:entity.name);
  const title=document.createElement('div');title.className='vn-inline-tooltip-title';
  const strong=document.createElement('strong');strong.textContent=entity.name;
  const small=document.createElement('small');small.textContent=matchedDoc?`${matchedDoc.kind.charAt(0).toUpperCase()+matchedDoc.kind.slice(1)} · Document`:entity.kind==='npc'?'Character':entity.kind==='place'?'Location DNA':'Item / Artifact';
  title.append(strong,small);
  const closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.className='vn-inline-tooltip-close';closeBtn.textContent='×';closeBtn.setAttribute('aria-label','Close summary');closeBtn.onclick=()=>this.dismissTooltipPopover(true);
  head.append(thumb,title,closeBtn);
  const body=document.createElement('p');body.className='vn-inline-tooltip-body';
  const matchedLoc=entity.kind==='place'?findMatchingLocation(this.storyDna.locations,entity.name):undefined;
  const matchedItem=entity.kind==='object'?findMatchingItem(this.storyDna.items,entity.name):undefined;
  const dnaSummary=matchedLoc?formatLocationDNAToPromptClause(matchedLoc):matchedItem?formatItemDNAToPromptClause(matchedItem):'';
  const docObsSummary=matchedDoc?(matchedDoc.visualDetails||matchedDoc.observations?.find(o=>Boolean(o.summary))?.summary||''):'';
  const docQuote=matchedDoc?.sections[0]?.text?`“${matchedDoc.sections[0].text.slice(0,140)}”`:'';
  const factLines=selected.facts.slice(0,2).map(f=>f.value);
  body.textContent=(matchedDoc?[docObsSummary,docQuote,...factLines]:[dnaSummary,...factLines]).filter(Boolean).slice(0,2).join('\n')||(visual.summarySnippet??'Established story reference.');

  const microRow=document.createElement('div');
  microRow.className='vn-inline-tooltip-actions';
  if(this.prefs.actionsEnabled&&this.draftTools){
   const microOptions:Array<{label:string;text:string}>=[];
   if(matchedDoc){
    microOptions.push({label:'📖 Read closely',text:`I read ${entity.name} closely.`});
   }else if(entity.kind==='place'&&!visual.isActiveLocation){
    microOptions.push({label:`🚶 Head to ${entity.name}`,text:`I head to ${entity.name}.`});
   }else if(entity.kind==='object'){
    microOptions.push({label:'🔍 Inspect',text:`I examine ${entity.name} carefully.`});
   }else if(entity.kind==='npc'&&visual.isPresent){
    microOptions.push({label:`💬 Talk to ${entity.name}`,text:`I speak with ${entity.name}.`});
   }
   for(const opt of microOptions.slice(0,2)){
    const mb=document.createElement('button');
    mb.type='button';
    mb.className='vn-inline-tooltip-micro';
    mb.dataset.tooltipMicroDraft='';
    mb.textContent=opt.label;
    mb.onclick=()=>{
     const merged=mergeInteractionDraft(this.draftTools!.current(),opt.text,'insert');
     this.dismissTooltipPopover();
     if(merged!==null&&this.draftTools!.apply(merged))this.draftTools!.focus();
    };
    microRow.append(mb);
   }
  }

  const cta=document.createElement('button');cta.type='button';cta.className='vn-inline-tooltip-cta';
  cta.textContent=matchedDoc?'Inspect / Read Document →':entity.kind==='npc'?'View reference details':'Inspect & Edit DNA in World Lens →';
  cta.onclick=()=>{
   this.dismissTooltipPopover();
   if(matchedDoc){
    this.hold();this.dossierOpen?.(true);
    if(this.workspace&&this.workspace.destination!=='story'){this.workspace.open('story',trigger);this.card.clearBack();}
    this.card.openDocument(matchedDoc,()=>this.open(id,trigger),trigger);
    return;
   }
   this.open(id,trigger,true);
  };
  if(microRow.childElementCount>0)pop.append(head,body,microRow,cta);
  else pop.append(head,body,cta);
  const refActions=document.createElement('div');
  refActions.className='vn-inline-tooltip-actions';
  refActions.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;';
  const surfaceText=(trigger.textContent??entity.name).trim();
  const occurrenceIndex=Math.max(0,Number(trigger.dataset.refOccurrence??0)||0);
  const anchor={sourceFingerprint:snapshot.at.key.sourceFingerprint,paragraphIndex:Math.max(0,this.index),occurrenceIndex,surfaceText};
  const makeRefBtn=(label:string,attr:string,onClick:()=>void):HTMLButtonElement=>{
   const b=document.createElement('button');b.type='button';b.className='vn-inline-tooltip-micro';b.textContent=label;b.setAttribute(attr,'');b.onclick=e=>{e.stopPropagation();onClick();};return b;
  };
  const deleteBtn = makeRefBtn('Delete from World Lens','data-ref-delete-entity',()=>{
   deleteBtn.hidden=true;
   confirmWrap.hidden=false;
  });
  const confirmWrap=document.createElement('span');
  confirmWrap.hidden=true;
  confirmWrap.style.cssText='display:inline-flex;gap:4px;align-items:center;';
  const confirmDel=makeRefBtn('Confirm delete','data-ref-delete-confirm',()=>{
   this.updateOverride(entity,{suppressed:true});
   this.occurrenceCorrections.set(occurrenceCorrectionKey(anchor),{anchor,kind:'hide',source:'user',updatedAt:new Date().toISOString()});
   this.saveOccurrenceCorrections(snapshot.at.key.chatId);
   this.dismissTooltipPopover();
   this.refresh(this.index);
  });
  confirmDel.style.cssText='background:rgba(220,38,38,0.22);border-color:rgba(248,113,113,0.65);color:#fecaca;';
  const cancelDel=makeRefBtn('Cancel','data-ref-delete-cancel',()=>{
   confirmWrap.hidden=true;
   deleteBtn.hidden=false;
  });
  confirmWrap.append(confirmDel,cancelDel);
  refActions.append(
   makeRefBtn('Show source','data-ref-show-source',()=>{this.dismissTooltipPopover();this.open(id,trigger,true);}),
   makeRefBtn('Unhighlight once','data-ref-hide-mention',()=>{
    this.occurrenceCorrections.set(occurrenceCorrectionKey(anchor),{anchor,kind:'hide',source:'user',updatedAt:new Date().toISOString()});
    this.saveOccurrenceCorrections(snapshot.at.key.chatId);
    this.dismissTooltipPopover();
    this.refresh(this.index);
   }),
   deleteBtn,
   confirmWrap,
  );
  pop.append(refActions);
   if(entity.kind==='npc'&&this.folioOpener){
    const folio=document.createElement('button');
    folio.type='button';
    folio.className='vn-inline-tooltip-cta';
    folio.textContent='Open in Character Folio →';
    folio.onclick=()=>{this.dismissTooltipPopover();this.open(id,trigger);};
    pop.append(folio);
   }
  this.root.append(pop);
  const rect=typeof trigger.getBoundingClientRect==='function'?trigger.getBoundingClientRect():null;
  const stageRect=typeof this.root.getBoundingClientRect==='function'?this.root.getBoundingClientRect():null;
  const viewW=(stageRect&&stageRect.width>0)?stageRect.right:(typeof window!=='undefined'?window.innerWidth:1024);
  const viewLeft=(stageRect&&stageRect.width>0)?stageRect.left:0;
  const viewTop=(stageRect&&stageRect.height>0)?stageRect.top:0;
  const viewBottom=(stageRect&&stageRect.height>0)?stageRect.bottom:(typeof window!=='undefined'?window.innerHeight:720);
  const popW=pop.offsetWidth||310;
  const popH=pop.offsetHeight||168;
  if(rect&&(rect.width>0||rect.height>0)){
   const fitsAbove=(rect.top-viewTop)>=(popH+18);
   const top=fitsAbove
    ? Math.max(viewTop+10,rect.top-popH-10)
    : Math.min(viewBottom-popH-10,Math.max(viewTop+10,rect.bottom+8));
   const left=Math.max(viewLeft+10,Math.min(viewW-popW-10,rect.left));
   pop.style.top=`${top}px`;pop.style.left=`${left}px`;
  }else{
   pop.style.top=`${viewTop+56}px`;pop.style.left=`${viewLeft+16}px`;
  }
  this.tooltipPopover=pop;
  const doc=this.root.ownerDocument;
  const onDocClick=()=>{this.dismissTooltipPopover();};
  const onKeyDown=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();this.dismissTooltipPopover(true);}};
  doc?.addEventListener?.('click',onDocClick);
  doc?.addEventListener?.('keydown',onKeyDown);
  this.tooltipDismissCleanup=()=>{doc?.removeEventListener?.('click',onDocClick);doc?.removeEventListener?.('keydown',onKeyDown);};
 }
 setSageInsights(insights: readonly SageInsight[] | undefined): void {
  this.sageInsights = insights ? [...insights] : [];
  if (this.ready) this.refresh(this.index);
 }
 private showSagePopover(insight: SageInsight, trigger: HTMLElement): void {
  if (this.tooltipPopover && this.tooltipTrigger === trigger) {
   this.dismissTooltipPopover(true);
   return;
  }
  this.dismissTooltipPopover();
  const pop = document.createElement('div');
  pop.className = 'vn-inline-tooltip-popover vn-sage-popover';
  pop.style.maxWidth = 'calc(100vw - 20px)';
  pop.setAttribute('data-vn-sage-popover', '');
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', `${insight.tag}: ${insight.title}`);
  pop.onclick = (e) => e.stopPropagation();
  const head = document.createElement('div');
  head.className = 'vn-inline-tooltip-head';
  const badge = document.createElement('span');
  badge.className = 'vn-inline-tooltip-badge';
  badge.textContent = `Sage · ${insight.tag}`;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'vn-inline-tooltip-close';
  close.setAttribute('aria-label', 'Close insight');
  close.textContent = '×';
  close.onclick = () => this.dismissTooltipPopover(true);
  head.append(badge, close);
  const title = document.createElement('strong');
  title.className = 'vn-inline-tooltip-title';
  title.textContent = insight.title;
  const body = document.createElement('p');
  body.className = 'vn-inline-tooltip-body';
  body.textContent = insight.insight;
  pop.append(head, title, body);
  this.root.append(pop);
  this.tooltipPopover = pop;
  this.tooltipTrigger = trigger;
  this.tooltipHolding = true;
  this.hold();
  const rect = typeof trigger.getBoundingClientRect === 'function' ? trigger.getBoundingClientRect() : null;
  const stageRect = typeof this.root.getBoundingClientRect === 'function' ? this.root.getBoundingClientRect() : null;
  const viewW = (stageRect && stageRect.width > 0) ? stageRect.right : (typeof window !== 'undefined' ? window.innerWidth : 1024);
  const viewLeft = (stageRect && stageRect.width > 0) ? stageRect.left : 0;
  const viewTop = (stageRect && stageRect.height > 0) ? stageRect.top : 0;
  const viewBottom = (stageRect && stageRect.height > 0) ? stageRect.bottom : (typeof window !== 'undefined' ? window.innerHeight : 720);
  const popW = pop.offsetWidth || 300;
  const popH = pop.offsetHeight || 140;
  if (rect && (rect.width > 0 || rect.height > 0)) {
   const fitsAbove = (rect.top - viewTop) >= (popH + 18);
   const top = fitsAbove ? Math.max(viewTop + 10, rect.top - popH - 10) : Math.min(viewBottom - popH - 10, Math.max(viewTop + 10, rect.bottom + 8));
   const left = Math.max(viewLeft + 10, Math.min(viewW - popW - 10, rect.left));
   pop.style.top = `${top}px`; pop.style.left = `${left}px`;
  } else {
   pop.style.top = `${viewTop + 56}px`; pop.style.left = `${viewLeft + 16}px`;
  }
  const doc = this.root.ownerDocument;
  const onDocClick = () => { this.dismissTooltipPopover(); };
  const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.dismissTooltipPopover(true); } };
  doc?.addEventListener?.('click', onDocClick);
  doc?.addEventListener?.('keydown', onKeyDown);
  this.tooltipDismissCleanup = () => { doc?.removeEventListener?.('click', onDocClick); doc?.removeEventListener?.('keydown', onKeyDown); };
 }
 private applySageAnchors(): void {
  if (!this.sageInsights.length) return;
  const doc = this.text.ownerDocument;
  if (!doc) return;
  const collectTextNodes = (node: Node, out: Text[]) => {
   if (node.nodeType === 3) {
    out.push(node as Text);
    return;
   }
   if (node instanceof Element && (node.tagName === 'BUTTON' || node.hasAttribute('data-vn-entity') || node.hasAttribute('data-vn-sage-term'))) return;
   for (const child of Array.from(node.childNodes)) collectTextNodes(child, out);
  };
  for (const insight of this.sageInsights) {
   const needle = insight.phrase.trim().toLowerCase();
   if (needle.length < 2) continue;
   const nodes: Text[] = [];
   collectTextNodes(this.text, nodes);
   for (const tNode of nodes) {
    const val = tNode.nodeValue ?? '';
    const idx = val.toLowerCase().indexOf(needle);
    if (idx === -1) continue;
    const before = val.slice(0, idx);
    const exact = val.slice(idx, idx + needle.length);
    const after = val.slice(idx + needle.length);
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'vn-entity-ref vn-sage-term';
    btn.setAttribute('data-vn-sage-term', insight.tag);
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.title = `${insight.tag}: ${insight.title}`;
    btn.textContent = exact;
    btn.addEventListener('click', (e) => {
     e.stopPropagation();
     this.showSagePopover(insight, btn);
    });
    const frag = doc.createDocumentFragment();
    if (before) frag.append(doc.createTextNode(before));
    frag.append(btn);
    if (after) frag.append(doc.createTextNode(after));
    tNode.parentNode?.replaceChild(frag, tNode);
    break;
   }
  }
 }
 refresh(index:number):void {
  this.cursor(index);this.ready=true;clearEntityAnchors(this.text);
  const snapshot=this.snapshot();const eligible=snapshot?eligibleEntities(snapshot.entities,this.prefs,snapshot.at.key.chatId):[];
  if(snapshot) this.loadPersistedForChat(snapshot.at.key.chatId);
  this.tray.hidden=!snapshot||!this.mergedTrayEntries(snapshot).length;
  if(snapshot&&eligible.length&&this.prefs.linking!=='menu-only'){
   // Global deterministic 24-link reply cap, evaluated only through this cursor.
   const {used,priorIds}=this.priorLinks(index);
   const visibleDocs=visibleStoryDocuments(this.presentation?.documents??[],Math.max(0,index));
   const docEntityIds=new Set(eligible.filter(e=>e.kind==='object'&&Boolean(this.matchStoryDocument(e,visibleDocs))).map(e=>e.id));
   const salient=this.salientByParagraph.get(index)??new Set<string>();
   const rawText=this.text.textContent??'';
   const rawAnchors=linkEntityMentions(rawText,snapshot.entities,this.prefs,snapshot.at.key.chatId,Math.min(this.prefs.maxLinksPerParagraph,24-used),protectedEntityRanges(this.text),this.prefs.linking==='important'?priorIds:new Set(),salient);
   const surfaceCounts=new Map<string,number>();
   const keptOccurrences:number[]=[];
   const anchors=rawAnchors.filter(a=>{
    if(docEntityIds.has(a.entityId)) return false;
    const surface=rawText.slice(a.start,a.end).trim();
    const key=surface.toLowerCase();
    const occ=surfaceCounts.get(key)??0;
    surfaceCounts.set(key,occ+1);
    const suppressed=isOccurrenceSuppressed({sourceFingerprint:snapshot.at.key.sourceFingerprint,paragraphIndex:Math.max(0,index),occurrenceIndex:occ,surfaceText:surface},this.occurrenceCorrections);
    if(!suppressed)keptOccurrences.push(occ);
    return !suppressed;
   });
   applyEntityAnchors(this.text,anchors,(id,trigger)=>this.showTooltipPopover(id,trigger),id=>{
    const raw=selectReaderDossier(id,snapshot,'brief',this.prefs.fieldGroups);
    const edited=raw?applyOverrideFactEdits(raw,entityOverride(this.prefs,snapshot.at.key.chatId,raw.entity)):undefined;
    return edited?.facts[0]?.value??'View established story information';
   },id=>docEntityIds.has(id));
   const renderedButtons=this.text.querySelectorAll<HTMLElement>('[data-vn-entity]');
   renderedButtons.forEach((btn,i)=>{if(keptOccurrences[i]!==undefined)btn.dataset.refOccurrence=String(keptOccurrences[i]);});
  }
  this.applySageAnchors();
 }
 private resolveVisualContext(entity:PresentationEntity):DossierVisualContext {
  const snapshot=this.snapshot();
  const isPresent=Boolean(snapshot?.presentEntityIds.includes(entity.id));
  const isActiveLocation=Boolean(snapshot?.locationId&&snapshot.locationId===entity.id);
  const eligible=snapshot?eligibleEntities(snapshot.entities,this.prefs,snapshot.at.key.chatId):[];
  const activePlace=snapshot?.locationId?eligible.find(e=>e.kind==='place'&&e.id===snapshot.locationId):undefined;
  const locationName=entity.kind!=='place'?activePlace?.name:undefined;
  const presentCharacters=entity.kind==='place'&&isActiveLocation?eligible.filter(e=>e.kind==='npc'&&snapshot!.presentEntityIds.includes(e.id)).map(e=>({id:e.id,name:e.name})):[];
  const matchedLoc=entity.kind==='place'?findMatchingLocation(this.storyDna.locations,entity.name):undefined;
  const matchedItem=entity.kind==='object'?findMatchingItem(this.storyDna.items,entity.name):undefined;
  let imageUrl:string|undefined=matchedLoc?.referenceImageUrl??matchedItem?.referenceImageUrl;
  let imageCaption:string|undefined;
  const names=new Set([entity.name,...entity.aliases].map(n=>n.trim().toLocaleLowerCase()).filter(Boolean));
  const urlOf=(a:AssetView)=>a.stageAsset?.displayImageUrl??sceneImageUrlFor(a)??undefined;
  const readyAssets=(this.turnMedia?.assets??[]).filter(a=>(a.status==='generated'||a.status==='browser_ready')&&Boolean(urlOf(a))&&a.paragraphIndex<=Math.max(0,this.index));
  const pool=readyAssets;
  if(!imageUrl&&entity.kind==='npc'){
   const portrait=[...pool].reverse().find(a=>a.stageAsset?.role==='portrait'&&a.stageAsset.character&&names.has(a.stageAsset.character.trim().toLocaleLowerCase()));
   if(portrait&&urlOf(portrait)){imageUrl=urlOf(portrait);imageCaption=`${entity.name}${portrait.stageAsset?.attire?` · ${portrait.stageAsset.attire}`:''}`;}
   else{
    const beat=[...pool].reverse().find(a=>{const snap=this.snapshotAt(a.paragraphIndex);return snap&&(snap.drawableEntityId===entity.id||snap.presentEntityIds.includes(entity.id));});
    if(beat&&urlOf(beat)){imageUrl=urlOf(beat);imageCaption=`Scene view · ${entity.name}`;}
    else if(isPresent&&this.displayedImageUrl?.()){imageUrl=this.displayedImageUrl()!;imageCaption=`Current scene · ${entity.name}`;}
   }
  }else if(!imageUrl&&entity.kind==='place'){
   const bg=[...pool].reverse().find(a=>{const snap=this.snapshotAt(a.paragraphIndex);return (a.stageAsset?.role==='background'||a.stageAsset?.role==='scene'||!a.stageAsset)&&snap?.locationId===entity.id;});
   if(bg&&urlOf(bg)){imageUrl=urlOf(bg);imageCaption=`Location view · ${entity.name}`;}
   else if(isActiveLocation&&this.displayedImageUrl?.()){imageUrl=this.displayedImageUrl()!;imageCaption=`Current location · ${entity.name}`;}
  }else if(!imageUrl){
   const prop=[...pool].reverse().find(a=>this.snapshotAt(a.paragraphIndex)?.drawableEntityId===entity.id);
   if(prop&&urlOf(prop)){imageUrl=urlOf(prop);imageCaption=`Scene detail · ${entity.name}`;}
  }
  const briefRaw=snapshot?selectReaderDossier(entity.id,snapshot,'brief',this.prefs.fieldGroups):undefined;
  const briefEdited=briefRaw&&snapshot?applyOverrideFactEdits(briefRaw,entityOverride(this.prefs,snapshot.at.key.chatId,entity)):briefRaw;
  const summaryFact=(matchedLoc?formatLocationDNAToPromptClause(matchedLoc):matchedItem?formatItemDNAToPromptClause(matchedItem):'')||briefEdited?.facts[0]?.value;
  const anchorFact=entity.facts.find(f=>f.field==='anchors'||f.field==='anchor_traits'||f.field==='visual_anchors');const anchors=anchorFact?anchorFact.value.split(/[,;\n]/).map(a=>a.trim()).filter(Boolean):undefined;
  return {
   ...(imageUrl?{imageUrl}:{}),
   ...(imageCaption?{imageCaption}:{}),
   isPresent,
   isActiveLocation,
   ...(locationName?{locationName}:{}),
   ...(presentCharacters.length?{presentCharacters}:{}),
   ...(matchedLoc?.connectedLocations?.length?{connectedLocations:matchedLoc.connectedLocations}:{}),
   ...(summaryFact?{summarySnippet:summaryFact}:{}),
   ...(anchors&&anchors.length?{anchors}:{}),
   onSelectEntity:(targetId,trigger)=>this.open(targetId,trigger),
  };
 }
 private open(id:string,trigger:HTMLElement,showDossier=false):void {
  this.dismissTooltipPopover();this.dismissTrackPill();
  const snapshot=this.snapshot();
  if(id.startsWith('dna:loc:')||id.startsWith('dna:item:')){
   const isLoc=id.startsWith('dna:loc:');
   const slug=id.slice(isLoc?'dna:loc:'.length:'dna:item:'.length);
   const loc=isLoc?this.storyDna.locations[slug]:undefined;
   const item=!isLoc?this.storyDna.items[slug]:undefined;
   if(loc||item){
    const entity:PresentationEntity=loc
     ?{id,kind:'place',name:loc.name,aliases:loc.aliases,firstParagraph:0,facts:[]}
     :{id,kind:'object',name:item!.name,aliases:item!.aliases,firstParagraph:0,facts:[]};
    const rawSynthetic={entity,facts:[],overview:[],earlier:[],state:{}} as unknown as NonNullable<ReturnType<typeof selectReaderDossier>>;
    const synthetic=snapshot?applyOverrideFactEdits(rawSynthetic,entityOverride(this.prefs,snapshot.at.key.chatId,entity)):rawSynthetic;
    const syntheticActions=this.prefs.actionsEnabled&&this.draftTools?{
     drafts:buildSyntheticInteractionDraft(entity,snapshot?.at.key,snapshot?.at.paragraphIndex??Math.max(0,this.index)),
     current:this.draftTools.current,focus:this.draftTools.focus,
     apply:(draft:InteractionDraft,mode:DraftMergeMode)=>{
      if(!this.prefs.enabled||!this.prefs.actionsEnabled||!this.draftTools)return false;
      const text=mergeInteractionDraft(this.draftTools.current(),draft.text,mode);
      return text!==null&&this.draftTools.apply(text);
     }
    }:undefined;
    const itemDocument=!isLoc?this.matchStoryDocument(entity,visibleStoryDocuments(this.presentation?.documents??[],Math.max(0,this.index))):undefined;
    this.hold();this.dossierOpen?.(true);
    this.card.setSceneHubContext(this.buildSceneHubContext(snapshot));
    if(this.workspace&&this.workspace.destination!=='story'){this.workspace.open('story',trigger);this.card.clearBack();}
    this.card.open(synthetic as unknown as NonNullable<ReturnType<typeof selectReaderDossier>>,this.prefs,snapshot?.at.key.chatId??'local',trigger,syntheticActions,itemDocument,this.resolveVisualContext(entity));
   }
   return;
  }
  if(!snapshot)return;
  const current=eligibleEntities(snapshot.entities,this.prefs,snapshot.at.key.chatId).some(e=>e.id===id);
  const selected=current?selectReaderDossier(id,snapshot,this.prefs.detail,this.prefs.fieldGroups,this.prefs.maxFactsPerEntity):selectEarlierDossier(id,snapshot,this.prefs,this.history);
  if(!selected)return;
  if(selected.entity.kind==='npc'&&this.folioOpener&&!showDossier){
   this.npcActionToolsHandler?.(this.buildNpcActionTools(selected.entity.name), selected.entity.name);
   this.folioOpener(selected.entity.name);
   this.workspace?.open('character');
   return;
  }
  const rawDossier=current?dossierWithHistory(selected,snapshot,this.prefs,this.history):selected;
  const dossier=applyOverrideFactEdits(rawDossier,entityOverride(this.prefs,snapshot.at.key.chatId,rawDossier.entity));this.hold();this.dossierOpen?.(true);
  const actions=current&&this.prefs.actionsEnabled&&this.draftTools?{
   drafts:availableInteractionVerbs(dossier.entity,snapshot).flatMap(verb=>{const draft=buildInteractionDraft(dossier.entity,verb,snapshot);return draft?[draft]:[];}),
   current:this.draftTools.current,focus:this.draftTools.focus,
   apply:(draft:InteractionDraft,mode:DraftMergeMode)=>{
    const now=this.snapshot();if(!now||!this.ready||!this.prefs.enabled||!this.prefs.actionsEnabled||!samePresentationTurn(now.at.key,draft.key)||now.at.paragraphIndex!==draft.paragraphIndex)return false;
    const entity=eligibleEntities(now.entities,this.prefs,now.at.key.chatId).find(e=>e.id===draft.entityId);
    if(!entity||!buildInteractionDraft(entity,draft.verb,now))return false;
    const text=mergeInteractionDraft(this.draftTools!.current(),draft.text,mode);return text!==null&&this.draftTools!.apply(text);
   }
  }:undefined;
  const storyDocument=current&&dossier.entity.kind==='object'?this.matchStoryDocument(dossier.entity,visibleStoryDocuments(this.presentation?.documents??[],this.index)):undefined;

  this.card.setSceneHubContext(this.buildSceneHubContext(snapshot));
  // Inline story links must enter the workspace before exposing its docked card.
  if(this.workspace&&this.workspace.destination!=='story'){this.workspace.open('story',trigger);this.card.clearBack();}
  this.card.open(dossier,this.prefs,snapshot.at.key.chatId,trigger,actions,storyDocument,this.resolveVisualContext(dossier.entity));
 }
 private updateOverride(entity:PresentationEntity,patch:{suppressed?:boolean;pinned?:boolean;note?:string;factEdits?:Record<string,string|null>}):boolean {
  const snapshot=this.snapshot();
  const chatId=snapshot?.at.key.chatId??'local';
  const existing=entityOverride(this.prefs,chatId,entity);
  if(!existing&&this.prefs.overrides.length>=64)return false;
  const {factEdits:patchFactEdits,...restPatch}=patch;
  const mergedFactEdits=patchFactEdits?{...(existing?.factEdits??{}),...patchFactEdits}:existing?.factEdits;
  const override={chatId,kind:entity.kind,name:entity.name,suppressed:false,pinned:false,note:'',...existing,...restPatch,...(mergedFactEdits?{factEdits:mergedFactEdits}:{})};
  this.prefs={...this.prefs,overrides:[override,...this.prefs.overrides.filter(o=>!(o.chatId===chatId&&o.kind===entity.kind&&o.name===entity.name))].slice(0,64)};
  this.resetLinkBudget();
  this.save(this.prefs);
  if(this.ready&&this.index>=0)this.refresh(this.index);
  return true;
 }
 destroy():void{this.dismissTooltipPopover();this.dismissTrackPill();this.trackCleanup?.();this.card.destroy();this.tray.remove();}
}
