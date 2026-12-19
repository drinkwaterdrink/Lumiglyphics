import type {TurnKey} from '../../shared/contracts.js';
import type {ChapterRecap} from '../../shared/chapter-recap.js';
import type {SceneHistory} from '../../shared/scene-history.js';

export const historySourceLabel=(key:TurnKey)=>`Turn · Swipe ${typeof key.swipeId==='number'?key.swipeId+1:key.swipeId??'1'} · Rev ${key.revision}`;

/** Current reader only; a range previews selection, explicit buttons perform a validated seek. */
export class SceneScrubber {
 readonly element=document.createElement('div');
 private model:SceneHistory|null=null;
 private recap:ChapterRecap|null=null;
 private bookmarks:ReadonlySet<number>=new Set();
 private page=0;
 private token='';

 constructor(private readonly seek:(key:TurnKey,index:number)=>boolean){
  this.element.dataset.sceneScrubber='';
  this.element.setAttribute('aria-label','Revealed scene history');
 }

 setModel(model:SceneHistory|null,current:number,bookmarks?:ReadonlySet<number>,recap?:ChapterRecap|null):void{
  const token=model?JSON.stringify(model.key):'';
  if(token!==this.token)this.page=0;
  this.token=token;
  this.model=model;
  this.recap=recap??null;
  this.bookmarks=bookmarks??new Set();
  this.render(current);
 }

 private ensureStructure():void{
  if(this.element.querySelector('[data-scene-history-details]'))return;
  this.element.innerHTML=`<details data-previously-on hidden open style="margin-bottom:12px;border:1px solid rgba(134,219,178,.22);border-radius:10px;padding:8px 12px;background:rgba(0,0,0,.18)">
    <summary style="font-weight:700;font-size:13px;cursor:pointer;color:var(--vn-shell-accent,#86dbb2);display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px">
      <span>Previously On…</span>
      <small data-recap-meta style="opacity:0.78;font-weight:500;font-size:11px;text-align:right"></small>
    </summary>
    <div data-recap-body style="margin-top:8px;display:grid;gap:8px"></div>
  </details>
  <details data-scene-history-details open style="margin-bottom:12px;border:1px solid rgba(134,219,178,.18);border-radius:10px;padding:8px 12px;background:rgba(0,0,0,.15)">
    <summary style="font-weight:700;font-size:13px;cursor:pointer;color:var(--vn-shell-accent,#86dbb2);display:flex;align-items:center;justify-content:space-between;min-height:44px">
      <span>Scene Navigation &amp; Markers</span>
      <small data-scene-summary-tag style="opacity:0.75;font-weight:500;font-size:11px"></small>
    </summary>
    <div style="margin-top:10px">
      <p data-scene-source style="font-size:12px;opacity:0.8;margin:4px 0 8px"></p>
      <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px">
        Select revealed passage
        <input data-scene-range aria-label="Revealed passage" type="range" min="0" value="0" style="width:100%;min-height:44px;margin:4px 0">
      </label>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">
        <output data-scene-selected style="font-size:12px;font-weight:600"></output>
        <button type="button" data-scene-seek style="min-height:44px;min-width:44px;padding:8px 14px;font-size:12px;border-radius:6px">Read passage</button>
      </div>
      <p data-scene-history-note role="status" style="font-size:11px;opacity:0.7;margin:4px 0"></p>
      <div data-scene-events></div>
      <div data-scene-paging style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px">
        <button type="button" data-scene-prev style="min-height:44px;min-width:44px;padding:8px 12px;font-size:12px">Previous markers</button>
        <small data-scene-page style="font-size:11px"></small>
        <button type="button" data-scene-next style="min-height:44px;min-width:44px;padding:8px 12px;font-size:12px">Next markers</button>
      </div>
    </div>
  </details>`;
 }

 private render(current:number):void{
  this.ensureStructure();
  const q=<T extends HTMLElement>(selector:string)=>this.element.querySelector<T>(selector)!;
  const model=this.model,range=q<HTMLInputElement>('[data-scene-range]'),jump=q<HTMLButtonElement>('[data-scene-seek]'),note=q('[data-scene-history-note]'),eventsContainer=q('[data-scene-events]');

  q('[data-scene-source]').textContent=model?`Current reader · ${historySourceLabel(model.key)}`:'Current reader unavailable';
  range.max=String(Math.max(0,model?.through??0));
  range.value=String(Math.min(Math.max(0,current),model?.through??0));
  range.disabled=!model||model.through<0;
  jump.disabled=range.disabled;

  const selected=()=>{
    const text=range.disabled?'No revealed passages':`Passage ${Number(range.value)+1} of ${(model?.through??0)+1} revealed`;
    q('[data-scene-selected]').textContent=text;
    q('[data-scene-summary-tag]').textContent=text;
  };
  selected();
  range.oninput=selected;

  const read=(key:TurnKey,index:number)=>{
    if(!this.seek(key,index))note.textContent='This reading position changed. Reopen History for the current reply.';
  };
  this.renderRecap(read);
  jump.onclick=()=>{if(model&&!jump.disabled)read(model.key,Number(range.value));};

  note.textContent=model?.unavailable?'Scene and presence metadata are not established. Revealed passage navigation is still available.':model?.truncated?'Showing a bounded selection of recorded markers; the range still covers every revealed passage.':'Markers show recorded locations and presence, not inferred relationships.';

  eventsContainer.replaceChildren();
  if(model&&this.bookmarks.size>0){
    const bmRow=document.createElement('div');
    bmRow.dataset.sceneBookmarks='';
    bmRow.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px';
    for(const idx of [...this.bookmarks].filter(i=>i>=0&&i<=model.through).sort((a,b)=>a-b)){
      const bmBtn=document.createElement('button');
      bmBtn.type='button';
      bmBtn.style.cssText='min-height:44px;min-width:44px;padding:6px 10px;font-size:12px;border-radius:999px;border:1px solid var(--vn-shell-accent,#86dbb2);background:transparent;color:inherit;cursor:pointer';
      bmBtn.textContent=`🔖 Passage ${idx+1}`;
      bmBtn.onclick=()=>read(model.key,idx);
      bmRow.append(bmBtn);
    }
    if(bmRow.childElementCount>0)eventsContainer.append(bmRow);
  }
  const events=model?.events??[];
  this.page=Math.min(this.page,Math.max(0,Math.ceil(events.length/25)-1));
  for(const event of events.slice(this.page*25,(this.page+1)*25)){
    const button=document.createElement('button');
    button.type='button';
    button.dataset.sceneEvent=event.kind;
    button.textContent=`${event.paragraphIndex+1} · ${event.label}`;
    button.style.cssText='display:block;text-align:left;min-height:44px;min-width:44px;width:100%;margin:4px 0;padding:8px 12px;font-size:12px;border-radius:6px;white-space:normal;overflow-wrap:anywhere';
    button.onclick=()=>read(event.key,event.paragraphIndex);
    eventsContainer.append(button);
  }
  if(!events.length){
    const empty=document.createElement('p');
    empty.style.cssText='font-size:12px;opacity:0.75;margin:4px 0';
    empty.textContent='No scene markers recorded at this passage.';
    eventsContainer.append(empty);
  }

  const previous=q<HTMLButtonElement>('[data-scene-prev]'),next=q<HTMLButtonElement>('[data-scene-next]'),paging=q<HTMLElement>('[data-scene-paging]');
  if(events.length<=25){
    paging.hidden=true;
  } else {
    paging.hidden=false;
    previous.disabled=this.page===0;
    next.disabled=(this.page+1)*25>=events.length;
    const focusPage=(preferred:string)=>{
      const control=this.element.querySelector<HTMLButtonElement>(preferred)!;
      (control.disabled?this.element.querySelector<HTMLButtonElement>(preferred==='[data-scene-next]'?'[data-scene-prev]':'[data-scene-next]'):control)?.focus();
    };
    previous.onclick=()=>{this.page--;this.render(current);focusPage('[data-scene-prev]');};
    next.onclick=()=>{this.page++;this.render(current);focusPage('[data-scene-next]');};
    q('[data-scene-page]').textContent=`Page ${this.page+1} of ${Math.max(1,Math.ceil(events.length/25))}`;
  }
 }

 private renderRecap(read:(key:TurnKey,index:number)=>void):void{
  const section=this.element.querySelector<HTMLDetailsElement>('[data-previously-on]');
  const meta=this.element.querySelector<HTMLElement>('[data-recap-meta]');
  const body=this.element.querySelector<HTMLElement>('[data-recap-body]');
  if(!section||!meta||!body)return;
  const recap=this.recap;
  if(!recap||(!recap.beats.length&&!recap.decisions.length)){
   section.hidden=true;
   body.replaceChildren();
   meta.textContent='';
   return;
  }
  section.hidden=false;
  meta.textContent=[recap.location,recap.cast.length?`${recap.cast.length} cast`:''].filter(Boolean).join(' · ');
  body.replaceChildren();
  if(recap.thumbnailUrl||recap.cast.length||recap.location){
   const header=document.createElement('div');
   header.style.cssText='display:flex;gap:10px;align-items:center';
   if(recap.thumbnailUrl){
    const img=document.createElement('img');
    img.src=recap.thumbnailUrl;
    img.alt='Last scene artwork';
    img.loading='lazy';
    img.style.cssText='width:56px;height:56px;object-fit:cover;border-radius:8px;flex:none;border:1px solid rgba(134,219,178,.22)';
    header.append(img);
   }
   const info=document.createElement('div');
   info.style.cssText='min-width:0;font-size:12px;display:grid;gap:2px';
   if(recap.location){const loc=document.createElement('strong');loc.textContent=recap.location;info.append(loc);}
   if(recap.cast.length){const castEl=document.createElement('small');castEl.style.opacity='0.8';castEl.textContent=`Cast: ${recap.cast.join(', ')}`;info.append(castEl);}
   header.append(info);
   body.append(header);
  }
  if(recap.decisions.length){
   const decList=document.createElement('div');
   decList.dataset.recapDecisions='';
   decList.style.cssText='font-size:11.5px;opacity:0.88;display:grid;gap:2px';
   const title=document.createElement('strong');
   title.style.fontSize='11px';
   title.textContent='Choices made';
   decList.append(title);
   for(const choice of recap.decisions){
    const line=document.createElement('span');
    line.textContent=`• ${choice}`;
    decList.append(line);
   }
   body.append(decList);
  }
  if(recap.clues?.length){
   const clueList=document.createElement('div');
   clueList.dataset.recapClues='';
   clueList.style.cssText='font-size:11.5px;opacity:0.88;display:grid;gap:2px';
   const title=document.createElement('strong');
   title.style.fontSize='11px';
   title.textContent='Revealed clues';
   clueList.append(title);
   for(const clue of recap.clues){
    const line=document.createElement('span');
    line.textContent=`• ${clue}`;
    clueList.append(line);
   }
   body.append(clueList);
  }
  for(const beat of recap.beats){
   const btn=document.createElement('button');
   btn.type='button';
   btn.dataset.recapBeat=String(beat.paragraphIndex);
   btn.style.cssText='display:flex;gap:10px;align-items:center;text-align:left;min-height:44px;width:100%;padding:8px 10px;font-size:12px;border-radius:8px;white-space:normal;overflow-wrap:anywhere';
   if(beat.imageUrl){
    const thumb=document.createElement('img');
    thumb.src=beat.imageUrl;
    thumb.alt='';
    thumb.loading='lazy';
    thumb.style.cssText='width:44px;height:44px;object-fit:cover;border-radius:6px;flex:none';
    btn.append(thumb);
   }
   const textWrap=document.createElement('span');
   textWrap.style.cssText='min-width:0;display:grid;gap:2px';
   const heading=document.createElement('strong');
   heading.textContent=`Passage ${beat.paragraphIndex+1} · ${beat.label}`;
   textWrap.append(heading);
   if(beat.excerpt){
    const sub=document.createElement('small');
    sub.style.opacity='0.8';
    sub.textContent=beat.excerpt;
    textWrap.append(sub);
   }
   btn.append(textWrap);
   btn.onclick=()=>read(recap.key,beat.paragraphIndex);
   body.append(btn);
  }
 }

 clear():void{this.setModel(null,0);}
 destroy():void{this.model=null;this.recap=null;this.element.remove();}
}
