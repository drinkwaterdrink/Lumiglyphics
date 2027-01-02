import type {TurnView} from '../../protocol.js';
import type {ReadingPosition} from '../../shared/reading-position.js';
import {ReadingPositionSchema} from '../../shared/reading-position.js';
import {locationForPosition} from '../../shared/scene-atmosphere.js';
import {buildChapterRecap} from '../../shared/chapter-recap.js';
import {restoreReadingPosition} from '../host/reading-position.js';
export type ResumeCardModel={key:ReadingPosition['key'];paragraphIndex:number;excerpt:string;speaker:string;location?:string;thumbnailUrl?:string;cast?:string[];decisions?:string[];clues?:string[];earlierPassages?:Array<{number:number;text:string}>};

function resumeExcerpt(text:string|undefined):string {
 return (text??'').slice(0,8000).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim().slice(0,240);
}
/** Previous paragraph only: the saved current paragraph may not have finished revealing. */
export function resumeCardModel(
  saved: unknown,
  turn: TurnView,
  options?: { allowOpeningBeatOnHiatus?: boolean; isLongHiatus?: boolean },
): ResumeCardModel | null {
 const parsed=ReadingPositionSchema.safeParse(saved),index=restoreReadingPosition(saved,turn);
 if(!parsed.success||turn.status!=='ready'||index===null)return null;
 if(index===0){
  if(!options?.allowOpeningBeatOnHiatus)return null;
  let longHiatus=Boolean(options.isLongHiatus);
  if(!longHiatus){
   try{
    const prev=Number(globalThis.localStorage?.getItem(`lumiglyphics.lastVisit.${parsed.data.key.chatId}`)??0);
    if(prev>0 && Date.now()-prev>24*60*60*1000) longHiatus=true;
   }catch{}
  }
  if(!longHiatus)return null;
  const location=locationForPosition(turn,0);
  const recap=buildChapterRecap(turn,0);
  const thumbnailUrl=(turn.assets??[]).filter(a=>a.paragraphIndex===0&&(a.status==='generated'||a.status==='browser_ready')&&Boolean(a.imageUrl)&&!a.previousImage).at(-1)?.imageUrl;
  return {key:parsed.data.key,paragraphIndex:0,excerpt:'',speaker:(turn.paragraphSpeakers?.[0]??turn.speaker).slice(0,160),...(location?{location:location.slice(0,160)}:{}),...(thumbnailUrl?{thumbnailUrl}:{}),...(recap?.cast.length?{cast:recap.cast}:{}),...(recap?.decisions.length?{decisions:recap.decisions}:{}),...(recap?.clues.length?{clues:recap.clues}:{})};
 }
 const previous=index-1;
 const excerpt=resumeExcerpt(turn.paragraphs[previous]);
 const firstEarlier=Math.max(0,previous-2);
 const earlierPassages=turn.paragraphs.slice(firstEarlier,previous).map((text,offset)=>({number:firstEarlier+offset+1,text:resumeExcerpt(text)})).filter(passage=>passage.text);
 const location=locationForPosition(turn,previous);
 const thumbnailUrl=(turn.assets??[]).filter(a=>a.paragraphIndex>=0&&a.paragraphIndex<=previous&&(a.status==='generated'||a.status==='browser_ready')&&Boolean(a.imageUrl)&&!a.previousImage).sort((a,b)=>a.paragraphIndex-b.paragraphIndex).at(-1)?.imageUrl;
 const recap=buildChapterRecap(turn,previous);
 return {key:parsed.data.key,paragraphIndex:index,excerpt,speaker:(turn.paragraphSpeakers?.[previous]??turn.speaker).slice(0,160),...(location?{location:location.slice(0,160)}:{}),...(thumbnailUrl?{thumbnailUrl}:{}),...(recap?.cast.length?{cast:recap.cast}:{}),...(recap?.decisions.length?{decisions:recap.decisions}:{}),...(recap?.clues.length?{clues:recap.clues}:{}),...(earlierPassages.length?{earlierPassages}:{})};
}
/** A dismissible reading landmark, not a recap generator or story data owner. */
export class ResumeCard {
 readonly element=document.createElement('aside');
 constructor(private readonly onContinue:()=>void){
  this.element.dataset.vnResumeCard='';this.element.hidden=true;this.element.setAttribute('aria-label','Resume reading');
  this.element.style.cssText='position:absolute;z-index:45;top:calc(env(safe-area-inset-top,0px) + 76px);left:12px;right:12px;max-width:520px;max-height:calc(100dvh - 88px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));box-sizing:border-box;overflow:auto;margin:0 auto;padding:16px;border:1px solid var(--vn-shell-border,#456);border-radius:16px;background:var(--vn-shell-bg,#101824);color:var(--vn-shell-text,#fff);box-shadow:0 12px 32px #0005;overflow-wrap:anywhere';
  this.element.innerHTML='<strong>Welcome back</strong><p data-resume-place></p><img data-resume-thumb hidden alt="Last scene artwork" loading="lazy" style="width:100%;max-height:140px;object-fit:cover;border-radius:10px;margin:8px 0"><blockquote data-resume-excerpt style="margin:8px 0;font-size:.9em"></blockquote><div data-resume-meta hidden style="display:grid;gap:3px;font-size:.82em;opacity:.88;margin:6px 0"></div><details data-resume-earlier hidden><summary style="min-height:44px;align-content:center">Earlier passages</summary><ul></ul></details><button type="button" data-resume-continue style="min-height:44px;padding:8px 16px;border-radius:10px;border:1px solid var(--vn-accent,#86dbb2);background:color-mix(in srgb,var(--vn-accent,#86dbb2) 18%,transparent);color:inherit;font-weight:600;cursor:pointer;margin-top:8px">Continue reading</button>';
  this.element.querySelector('button')!.onclick=()=>{this.clear();this.onContinue();};
  this.element.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();this.clear();this.onContinue();}});
  this.element.addEventListener('click',event=>event.stopPropagation());
 }
 show(model:ResumeCardModel|null):void{
  if(!model){this.clear();return;}
  this.element.querySelector('[data-resume-place]')!.textContent=[model.location,model.speaker,`Passage ${model.paragraphIndex+1}`].filter(Boolean).join(' · ');
  const thumb=this.element.querySelector<HTMLImageElement>('[data-resume-thumb]');
  if(thumb){if(model.thumbnailUrl){thumb.src=model.thumbnailUrl;thumb.hidden=false;}else{thumb.removeAttribute('src');thumb.hidden=true;}}
  this.element.querySelector('[data-resume-excerpt]')!.textContent=model.excerpt?`Previously: ${model.excerpt}`:'Your saved place is ready.';
  const meta=this.element.querySelector<HTMLElement>('[data-resume-meta]');
  if(meta){
   const lines:[string,string][]=[];
   if(model.cast?.length)lines.push(['Cast',model.cast.join(', ')]);
   if(model.decisions?.length)lines.push(['Last choice',model.decisions.at(-1)!]);
   if(model.clues?.length)lines.push(['Clues',model.clues.join(', ')]);
   meta.replaceChildren(...lines.map(([label,value])=>{const row=document.createElement('div');row.textContent=`${label}: ${value}`;return row;}));
   meta.hidden=lines.length===0;
  }
  const earlier=this.element.querySelector<HTMLDetailsElement>('[data-resume-earlier]')!;
  let longHiatus=false;
  try{
   const key=`lumiglyphics.lastVisit.${model.key.chatId}`;
   const prev=Number(globalThis.localStorage?.getItem(key)??0);
   const now=Date.now();
   if(prev>0 && now-prev>24*60*60*1000) longHiatus=true;
   globalThis.localStorage?.setItem(key,String(now));
  }catch{}
  earlier.open=longHiatus && Boolean(model.earlierPassages?.length);
  earlier.hidden=!model.earlierPassages?.length;
  earlier.querySelector('ul')!.replaceChildren(...(model.earlierPassages??[]).map(passage=>{
   const item=document.createElement('li');
   item.textContent=`Passage ${passage.number} · ${passage.text}`;
   return item;
  }));
  this.element.hidden=false;
 }
 clear():void{this.element.hidden=true;const thumb=this.element.querySelector<HTMLImageElement>('[data-resume-thumb]');if(thumb){thumb.removeAttribute('src');thumb.hidden=true;}this.element.querySelector('[data-resume-excerpt]')!.textContent='';this.element.querySelector('[data-resume-place]')!.textContent='';const meta=this.element.querySelector<HTMLElement>('[data-resume-meta]');if(meta){meta.hidden=true;meta.replaceChildren();}this.element.querySelector('[data-resume-earlier] ul')!.replaceChildren();}
 destroy():void{this.clear();this.element.remove();}
}
