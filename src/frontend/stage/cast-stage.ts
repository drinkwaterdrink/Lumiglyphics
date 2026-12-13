import {swapCastPortrait} from './cast-portrait-renderer.js';
import {sceneImageCandidatesFor,loadVnImageCandidates} from "./image-loader.js";
import type {AssetView,TurnView} from '../../protocol.js';
import {selectCastComposition,type CastPortrait} from '../../shared/cast-composition.js';
import {type VnImageFactory} from './image-loader.js';
const CSS=`
[data-vn-cast]{position:absolute;z-index:28;inset:var(--vn-cast-top,5rem) 1rem auto;pointer-events:none;display:grid;gap:.6rem;justify-items:center}
[data-vn-cast][hidden]{display:none}
[data-vn-cast][data-collapsed=true]{position:absolute;inset:var(--vn-cast-top,5rem) calc(16px + env(safe-area-inset-right, 0px)) auto auto;z-index:36;pointer-events:auto;display:block}
[data-vn-cast-portraits]{position:relative;display:flex;gap:.75rem;justify-content:center;max-width:100%;width:min(100%,700px);transform:translate3d(var(--vn-cast-px,0px),var(--vn-cast-py,0px),0);will-change:transform}
[data-vn-cast-card]{position:relative;margin:0;flex:1 1 0;min-width:0;max-width:320px;overflow:visible;border:none;background:transparent;box-shadow:none;transition:transform 220ms cubic-bezier(.2,.8,.2,1),opacity 220ms ease,filter 220ms ease}
[data-vn-cast-card][data-active=true]{transform:translateY(-6px);filter:drop-shadow(0 0 16px color-mix(in srgb,var(--vn-accent,#dcebad) 42%,transparent))}
[data-vn-cast-portraits]:has([data-vn-cast-card][data-active=true]) [data-vn-cast-card][data-active=false]{opacity:.84;filter:brightness(.86) saturate(.84)}
[data-vn-cast-card][data-attire-mismatch=true] figcaption{border-color:rgba(246,196,83,0.55);color:#f9e7b2}
[data-vn-cast-card] figcaption[data-vn-cast-inspect=true]{pointer-events:auto;cursor:pointer;transition:background 160ms ease,border-color 160ms ease,transform 160ms ease}
[data-vn-cast-card] figcaption[data-vn-cast-inspect=true]:hover{border-color:var(--vn-accent,#dcebad);transform:translateY(-1px)}
[data-vn-cast-card] figcaption[data-vn-cast-inspect=true]:focus-visible{outline:2px solid var(--vn-accent,#dcebad);outline-offset:2px}
@media(prefers-reduced-motion:reduce){[data-vn-cast-portraits]{transform:none}[data-vn-cast-card]{transition:none}[data-vn-cast-card][data-active=true]{transform:none}}
[data-vn-effect-intensity=off] [data-vn-cast-portraits]{transform:none}
[data-vn-effect-intensity=off] [data-vn-cast-card]{transition:none;transform:none}
[data-vn-cast-media]{display:grid;align-items:start}
[data-vn-cast-media]>*{grid-area:1/1;min-width:0}
[data-vn-cast-card] img{display:block;width:100%;height:min(clamp(80px,36vh,360px),var(--vn-cast-height,360px));object-fit:contain;background:transparent;filter:drop-shadow(0 14px 28px rgba(0,0,0,0.65))}
[data-vn-cast-placeholder]{height:min(clamp(80px,32vh,320px),var(--vn-cast-height,320px));display:grid;place-content:center;text-align:center;padding:.5rem;box-sizing:border-box;color:var(--vn-accent,#dcebad);background:var(--vn-panel-bg,rgba(11,23,19,0.75));border:1px solid var(--vn-panel-border,rgba(255,255,255,0.16));border-radius:12px;font-size:.8rem}
@keyframes vnCastPulse{0%,100%{opacity:.55}50%{opacity:1}}
[data-vn-cast-placeholder=unresolved],[data-vn-cast-placeholder=review],[data-vn-cast-placeholder=failed]{gap:.35rem;justify-items:center;pointer-events:auto;cursor:pointer;border-style:dashed}
[data-vn-cast-placeholder=review]{border-color:rgba(251,191,36,0.55)}
[data-vn-cast-placeholder=failed]{border-color:rgba(248,113,113,0.55)}
[data-vn-cast-placeholder=generating]{gap:.35rem;justify-items:center;border-style:dashed}
[data-vn-cast-placeholder=generating] [data-vn-cast-monogram]{animation:vnCastPulse 1.6s ease-in-out infinite}
[data-vn-cast-placeholder=unresolved]:focus-visible,[data-vn-cast-placeholder=review]:focus-visible,[data-vn-cast-placeholder=failed]:focus-visible{outline:2px solid var(--vn-accent,#dcebad);outline-offset:2px}
[data-vn-cast-monogram]{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:1rem;background:color-mix(in srgb,var(--vn-accent,#dcebad) 18%,transparent);border:1px solid color-mix(in srgb,var(--vn-accent,#dcebad) 45%,transparent)}
[data-vn-cast-placeholder=unresolved] small,[data-vn-cast-placeholder=generating] small,[data-vn-cast-placeholder=review] small,[data-vn-cast-placeholder=failed] small{font-size:.7rem;color:var(--vn-muted-text,#dce5dd)}
@media(prefers-reduced-motion:reduce){[data-vn-cast-placeholder=generating] [data-vn-cast-monogram]{animation:none}}
[data-vn-effect-intensity=off] [data-vn-cast-placeholder=generating] [data-vn-cast-monogram]{animation:none}
[data-vn-cast-card] figcaption{color:var(--vn-text,#f4f7ee);font-size:.78rem;font-weight:700;letter-spacing:0.02em;text-align:center;padding:4px 12px;margin:8px auto 0;box-sizing:border-box;height:auto;min-height:28px;width:fit-content;max-width:90%;display:flex;align-items:center;justify-content:center;border-radius:var(--vn-button-radius,999px);background:var(--vn-panel-bg,rgba(11,23,19,0.85));backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid var(--vn-panel-border,rgba(220,238,217,0.22));box-shadow:0 4px 12px rgba(0,0,0,0.35);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
[data-vn-cast-off-scene]{display:flex;align-items:center;justify-content:flex-start;gap:12px;box-sizing:border-box;width:max-content;max-width:100%;overflow-x:auto;scrollbar-width:thin;pointer-events:auto;padding:6px 10px;border:1px solid var(--vn-panel-border,rgba(220,238,217,.15));border-radius:12px;background:var(--vn-panel-bg,rgba(5,15,20,.65))}
[data-vn-cast-off-scene][hidden]{display:none}
[data-vn-cast-off-scene]>figure{flex:none}
[data-vn-cast-off-scene]>strong{flex:none;font:600 11px/1.3 var(--vn-font-family,system-ui);color:var(--vn-muted-text,#dce5dd);letter-spacing:.05em;text-transform:uppercase}
[data-vn-cast-toggle]{pointer-events:auto;min-width:44px;min-height:44px;box-sizing:border-box;font:inherit;cursor:pointer}
[data-vn-cast-toggle=hide]{position:absolute;top:4px;right:4px;inset:4px 4px auto auto;width:44px;height:44px;min-width:44px;min-height:44px;border:none;background:transparent;color:var(--vn-text,#f4f7ee);cursor:pointer;display:grid;place-items:center;padding:0;z-index:10}
[data-vn-cast-toggle=hide]::before{content:"";position:absolute;width:24px;height:24px;border-radius:50%;background:var(--vn-panel-bg,rgba(11,23,19,0.78));border:1px solid var(--vn-panel-border,rgba(220,238,217,0.25));backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);box-shadow:0 2px 8px rgba(0,0,0,0.4);transition:background 160ms ease,transform 160ms ease}
[data-vn-cast-toggle=hide]:hover::before{background:color-mix(in srgb,var(--vn-accent,#dcebad) 22%,var(--vn-panel-solid,#151f20));transform:scale(1.1)}
[data-vn-cast-toggle=hide] svg{position:relative;z-index:1;width:13px;height:13px}
[data-vn-cast-toggle=show]{width:44px;height:44px;min-width:44px;min-height:44px;padding:0;border-radius:50%;border:1px solid var(--vn-panel-border,rgba(245,249,240,0.34));background:var(--vn-panel-bg,rgba(5,15,19,0.55));backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:inset 0 1px rgba(255,255,255,0.08),0 4px 12px rgba(0,0,0,0.15);display:grid;place-items:center;color:var(--vn-text,#f7f9f3);cursor:pointer;transition:transform 0.16s ease,background 0.16s ease}
[data-vn-cast-toggle=show]:hover{background:color-mix(in srgb,var(--vn-accent,#dcebad) 18%,var(--vn-panel-solid,#15242a));transform:translateY(-1px)}
[data-vn-cast-toggle]:focus-visible{outline:2px solid var(--vn-accent,#dcebad);outline-offset:2px}
[data-vn-cast-toggle=hide]:focus-visible{outline-offset:-3px}
[data-vn-cast-tray]{display:flex;flex-wrap:wrap;justify-content:center;gap:.35rem;max-height:5.5rem;overflow:auto;pointer-events:auto}
[data-vn-cast-tray] button{display:inline-flex;align-items:center;gap:.4rem;min-height:44px;padding:.35rem .7rem;border:1px solid var(--vn-panel-border,rgba(220,238,217,0.25));border-radius:var(--vn-button-radius,999px);background:var(--vn-panel-bg,rgba(11,23,19,0.85));backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:var(--vn-text,#f4f7ee);font:inherit;font-size:.8rem;font-weight:600;cursor:pointer}
[data-vn-cast-readiness]{width:6px;height:6px;border-radius:999px;flex:none;background:#86efac}
[data-vn-cast-readiness=pending]{background:#cbd5e1}
[data-vn-cast-readiness=mismatch],[data-vn-cast-readiness=review]{background:#fbbf24}
[data-vn-cast-readiness=failed]{background:#f87171}
[data-vn-cast-readiness=unresolved]{background:transparent;border:1.5px solid var(--vn-accent,#dcebad);box-sizing:border-box}
@media(max-height:500px){[data-vn-cast]{inset:var(--vn-cast-top,4rem) 1rem auto}[data-vn-cast-card][data-active=true]{transform:translateY(-4px)}[data-vn-cast-card] img,[data-vn-cast-placeholder]{height:min(clamp(60px,23vh,120px),var(--vn-cast-height,120px))}}
`;
/** Reuses ready art only. No transparent-cutout assumption, storage or provider calls. */
export class CastStage {
 private host=document.createElement('section');private style=document.createElement('style');private enabled=false;private collapsed=false;
 private absenceDisplay:'hide'|'dim'='hide';private motionEnabled=true;
 private turn:TurnView|null=null;private index=0;private selected='';private scope='';private epoch=0;private signature='';private structureSignature='';private fitFrame=0;private parallaxFrame=0;private pendingPx=0;private pendingPy=0;private disposed=false;private observer:ResizeObserver|null=null;private loadAbort=new AbortController();private readonly parallaxAbort=new AbortController();private onOpenCharacter?:((name:string)=>void)|undefined;
 constructor(private root:HTMLElement,private createImage?:VnImageFactory){
  this.style.textContent=CSS;this.host.dataset.vnCast='';this.host.hidden=true;this.host.setAttribute('aria-label','Scene cast');root.append(this.style,this.host);
  this.bindParallax();
 }
 setOpenCharacterHandler(handler?:(name:string)=>void):void{this.onOpenCharacter=handler;}
 private bindParallax():void{
  const signal=this.parallaxAbort.signal;
  this.root.addEventListener('pointermove',event=>{
   if(this.disposed||!this.enabled||!this.motionEnabled||this.collapsed||this.host.hidden||event.pointerType!=='mouse')return;
   if(typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const rect=this.root.getBoundingClientRect();
   if(!rect.width||!rect.height)return;
   const nx=Math.max(-1,Math.min(1,((event.clientX-rect.left)/rect.width)*2-1));
   const ny=Math.max(-1,Math.min(1,((event.clientY-rect.top)/rect.height)*2-1));
   this.pendingPx=Number((nx*6).toFixed(2));
   this.pendingPy=Number((ny*3).toFixed(2));
   if(this.parallaxFrame||typeof requestAnimationFrame!=='function')return;
   this.parallaxFrame=requestAnimationFrame(()=>{
    this.parallaxFrame=0;
    const portraits=this.host.querySelector<HTMLElement>('[data-vn-cast-portraits]');
    if(!portraits)return;
    portraits.style.setProperty('--vn-cast-px',`${this.pendingPx}px`);
    portraits.style.setProperty('--vn-cast-py',`${this.pendingPy}px`);
   });
  },{signal,passive:true});
  this.root.addEventListener('pointerleave',()=>this.resetParallax(),{signal,passive:true});
 }
 private resetParallax():void{
  if(this.parallaxFrame&&typeof cancelAnimationFrame==='function'){cancelAnimationFrame(this.parallaxFrame);this.parallaxFrame=0;}
  const portraits=this.host.querySelector<HTMLElement>('[data-vn-cast-portraits]');
  if(portraits){portraits.style.setProperty('--vn-cast-px','0px');portraits.style.setProperty('--vn-cast-py','0px');}
 }
 setEnabled(enabled:boolean):void{
  if(enabled&&!this.enabled)this.collapsed=false;
  this.enabled=enabled;
  if(enabled&&!this.observer&&typeof ResizeObserver!=='undefined'){
   this.observer=new ResizeObserver(()=>{if(this.fitFrame)return;if(typeof requestAnimationFrame==='function')this.fitFrame=requestAnimationFrame(()=>{this.fitFrame=0;this.fit();});else this.fit();});this.observer.observe(this.root);
   const dialogue=this.root.querySelector('[data-vn-dialogue]');if(dialogue)this.observer.observe(dialogue);
   const reply=this.root.querySelector('[data-vn-interaction]');if(reply)this.observer.observe(reply);
  }else if(!enabled){this.observer?.disconnect();this.observer=null;}
  this.refresh();
 }
 setMotionEnabled(enabled:boolean):void{this.motionEnabled=enabled;if(!enabled){this.resetParallax();for(const animation of this.host.getAnimations?.({subtree:true})??[])animation.cancel();}}
 setAbsenceDisplay(value:'hide'|'dim'):void{this.absenceDisplay=value;this.refresh();}
 toggle():void{this.collapsed=!this.collapsed;this.refresh();}
 set(turn:TurnView|null,index:number):AssetView|null{this.turn=turn;this.index=index;return this.refresh();}
 rehearsalPortraits(): { url: string; name: string; active: boolean }[] {
  if (this.host.hidden || this.collapsed) return [];
  return [...this.host.querySelectorAll<HTMLElement>('[data-vn-cast-portraits] [data-vn-cast-card]')].flatMap(card => {
   const image = card.querySelector<HTMLImageElement>('img[data-vn-cast-current]');
   return image?.complete && image.naturalWidth > 0
    ? [{ url: image.currentSrc || image.src, name: image.alt, active: card.dataset.active === 'true' }]
    : [];
  });
 }
 private refresh():AssetView|null{
  const rootNode = typeof this.host.getRootNode === 'function' ? this.host.getRootNode() : this.host.ownerDocument;
  const active = (rootNode as Document | ShadowRoot | null)?.activeElement ?? null;
  const keepFocus=Boolean(active&&this.host.contains(active)&&active.hasAttribute('data-vn-cast-toggle'));
  let composition=this.enabled&&this.turn?selectCastComposition(this.turn,this.index,this.selected,this.absenceDisplay):null;
  if(!composition){this.clearDisplay();return null;}
  if(composition.scope!==this.scope){this.selected='';this.host.replaceChildren();this.scope=composition.scope;this.structureSignature='';composition=selectCastComposition(this.turn!,this.index,undefined,this.absenceDisplay)!;}
  const signature=JSON.stringify([composition.scope,composition.portraits,composition.otherCast,composition.offScene,this.collapsed]);
  if(signature===this.signature)return composition.background;
  const structureSignature=JSON.stringify([composition.scope,composition.portraits.map(p=>[p.name,p.attireMismatch,p.placeholderKind??null,p.asset?.paragraphIndex??null,p.asset?.imageId??null,p.asset?.imageUrl??null,p.asset?.stageAsset?.attire??null,p.asset?.stageAsset?.displayImageUrl??null]),composition.otherCast.map(p=>[p.name,p.attireMismatch,p.placeholderKind??null,Boolean(p.asset)]),composition.offScene.map(p=>[p.name,p.asset?.imageId,p.asset?.imageUrl]),this.collapsed]);
  this.signature=signature;
  if(structureSignature===this.structureSignature&&!this.collapsed){
   this.syncActiveSpeaker(composition.portraits);
   return composition.background;
  }
  this.structureSignature=structureSignature;this.loadAbort.abort();this.loadAbort=new AbortController();const epoch=++this.epoch;this.host.hidden=false;
  this.host.dataset.collapsed=String(this.collapsed);
  if(this.collapsed){this.host.replaceChildren(this.toggleButton('show'));this.fit();if(keepFocus)this.host.querySelector<HTMLButtonElement>('[data-vn-cast-toggle]')?.focus({preventScroll:true});return composition.background;}
  const portraits=document.createElement('div');portraits.dataset.vnCastPortraits='';
  for(const portrait of composition.portraits)this.renderPortrait(portraits,portrait,epoch);
  portraits.lastElementChild?.append(this.toggleButton('hide'));
  const tray=document.createElement('nav');tray.dataset.vnCastTray='';tray.setAttribute('aria-label','Other scene portraits');
  for(const portrait of composition.otherCast){const button=document.createElement('button');button.type='button';const statusLabel=portrait.placeholderKind==='failed'?'portrait failed':portrait.placeholderKind==='review'?'awaiting review':portrait.placeholderKind==='generating'?'generating':portrait.placeholderKind==='unresolved'?'no portrait yet':'';button.title=statusLabel&&!portrait.asset?`Show ${portrait.name} (${statusLabel})`:`Show ${portrait.name}`;button.setAttribute("aria-label",button.title);const dot=document.createElement('span');dot.dataset.vnCastReadiness=portrait.attireMismatch?'mismatch':portrait.asset?'ready':portrait.placeholderKind==='failed'?'failed':portrait.placeholderKind==='review'?'review':portrait.placeholderKind==='unresolved'?'unresolved':'pending';dot.setAttribute('aria-hidden','true');const name=document.createElement('span');name.textContent=portrait.name;button.append(dot,name);button.onclick=e=>{e.stopPropagation();this.selected=portrait.name;this.refresh();};tray.append(button);}
  const offScene=document.createElement('div');offScene.dataset.vnCastOffScene='';offScene.hidden=!composition.offScene.length;offScene.setAttribute('aria-label','Off scene');offScene.setAttribute('role','region');offScene.tabIndex=0;for(const type of ['click','keydown','pointerdown','pointerup','touchstart','touchend','wheel'])offScene.addEventListener(type,event=>event.stopPropagation(),{passive:true});
  if(composition.offScene.length){const label=document.createElement('strong');label.textContent='Off scene';offScene.append(label);if(!composition.portraits.length)offScene.append(this.toggleButton('hide'));}
  for(const portrait of composition.offScene){const item=document.createElement('figure');item.style.cssText='margin:0;display:inline-grid;gap:4px;justify-items:center;max-width:72px;opacity:.65;filter:saturate(.5)';const label=document.createElement('figcaption');label.textContent=portrait.name;label.style.cssText='font-size:11px;white-space:normal;text-align:center';item.append(label);offScene.append(item);const signal=this.loadAbort.signal;void loadVnImageCandidates(sceneImageCandidatesFor(portrait.asset!),this.createImage,signal).then(url=>{if(signal.aborted||epoch!==this.epoch||this.disposed)return;const image=document.createElement('img');image.src=url;image.alt=`${portrait.name} · Off scene`;image.style.cssText='width:52px;height:60px;object-fit:contain';item.prepend(image);this.fit();}).catch(()=>{if(!signal.aborted){label.textContent=`${portrait.name} · Portrait unavailable`;this.fit();}});}
  this.host.replaceChildren(portraits,tray,offScene);this.fit();if(keepFocus)this.host.querySelector<HTMLButtonElement>('[data-vn-cast-toggle]')?.focus({preventScroll:true});return composition.background;
 }
 private syncActiveSpeaker(portraits:readonly CastPortrait[]):void{
  const cards=[...this.host.querySelectorAll<HTMLElement>('[data-vn-cast-card]')];
  for(const [index,portrait] of portraits.entries()){
   const card=cards[index];if(!card)continue;
   card.dataset.active=String(portrait.active);
   const label=card.querySelector('figcaption');
   if(label){
    const toggle=label.querySelector('[data-vn-cast-toggle]'),error=label.querySelector('[data-vn-cast-error]');
    label.textContent=portrait.name+(portrait.active?' · speaking':'');
    this.configureInspectLabel(label,portrait.name);
    if(error)label.append(error);if(toggle)label.append(toggle);
   }
  }
 }
 private toggleButton(action:'show'|'hide'):HTMLButtonElement {
  const button=document.createElement('button');button.type='button';button.dataset.vnCastToggle=action;button.title=action==='hide'?'Hide cast portraits':'Show cast portraits';button.setAttribute('aria-label',button.title);
  if(action==='hide'){
   button.innerHTML='<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  } else {
   button.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/></svg>';
  }
  button.onkeydown=e=>e.stopPropagation();
  button.onclick=e=>{e.preventDefault();e.stopPropagation();this.collapsed=action==='hide';this.refresh();this.host.querySelector<HTMLButtonElement>('[data-vn-cast-toggle]')?.focus({preventScroll:true});};
  return button;
 }
 private renderPortrait(parent:HTMLElement,portrait:CastPortrait,epoch:number):void{
  const existingCards=[...this.host.querySelectorAll<HTMLElement>('[data-vn-cast-card]')];
  const exactOld=existingCards.find(c=>c.dataset.vnCastIdentity===JSON.stringify([portrait.name,portrait.asset?.stageAsset?.attire??null])&&Number(c.dataset.vnCastParagraph)<=(portrait.asset?.paragraphIndex??-1));
  // Scope is cleared before rendering; only matching attire from an earlier or equal passage can bridge a replacement.
  const prior=exactOld?.querySelector<HTMLImageElement>('[data-vn-cast-current]')??exactOld?.querySelector('img');
  const card=document.createElement('figure');card.dataset.vnCastCard='';card.dataset.vnCastParagraph=String(portrait.asset?.paragraphIndex??-1);card.dataset.vnCastCharacter=portrait.name;card.dataset.vnCastIdentity=JSON.stringify([portrait.name,portrait.asset?.stageAsset?.attire??null]);card.dataset.active=String(portrait.active);if(portrait.attireMismatch)card.dataset.attireMismatch='true';
  const placeholder=document.createElement('div');
  if(!portrait.asset&&portrait.placeholderKind){
   const kind=portrait.placeholderKind;
   const copy:Record<typeof kind,{status:string;hint:string;aria?:string;interactive:boolean}>={
    unresolved:{status:'No portrait yet',hint:'Tap to set up',aria:`Set up portrait for ${portrait.name}`,interactive:true},
    generating:{status:'Generating portrait…',hint:'In progress',interactive:false},
    review:{status:'Awaiting review',hint:'Tap to inspect',aria:`Inspect held portrait for ${portrait.name}`,interactive:true},
    failed:{status:'Portrait failed',hint:'Tap to fix',aria:`Fix failed portrait for ${portrait.name}`,interactive:true},
   };
   const cfg=copy[kind];
   placeholder.dataset.vnCastPlaceholder=kind;
   const monogram=document.createElement('span');monogram.dataset.vnCastMonogram='';monogram.textContent=(portrait.name.trim()[0]??'?').toUpperCase();
   const status=document.createElement('span');status.textContent=cfg.status;
   const hint=document.createElement('small');hint.textContent=cfg.hint;
   placeholder.append(monogram,status,hint);
   if(cfg.interactive){
    placeholder.setAttribute('role','button');
    placeholder.tabIndex=0;
    placeholder.setAttribute('aria-label',cfg.aria!);
    placeholder.onclick=e=>{e.stopPropagation();e.preventDefault();this.onOpenCharacter?.(portrait.name);};
    placeholder.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.stopPropagation();e.preventDefault();this.onOpenCharacter?.(portrait.name);}};
   }
  }else{
   placeholder.dataset.vnCastPlaceholder='';
   placeholder.textContent=portrait.asset?'Loading portrait…':'Portrait unavailable';
  }
  const media=document.createElement('div');media.dataset.vnCastMedia='';media.append(prior&&portrait.asset?prior.cloneNode(true):placeholder);
  const label=document.createElement('figcaption');label.textContent=portrait.name+(portrait.active?' · speaking':'');this.configureInspectLabel(label,portrait.name);card.append(media,label);parent.append(card);
  const candidates=portrait.asset?sceneImageCandidatesFor(portrait.asset):[];
  if(!candidates.length){
   if(!portrait.placeholderKind){placeholder.textContent='Portrait unavailable';}
   media.replaceChildren(placeholder);return;
  }
  // Reuse an already-ready reference when another cast member changes, without another decode/load.
  if(prior&&candidates[0]===prior.getAttribute('src'))return;
  const signal=this.loadAbort.signal;
  void loadVnImageCandidates(candidates,this.createImage,signal).then(url=>{
   if(this.disposed||epoch!==this.epoch||!card.isConnected)return;
   const image=document.createElement('img');image.alt=`Portrait of ${portrait.name}`;image.src=url;swapCastPortrait(media,image,signal,this.motionEnabled);
  }).catch(()=>{if(!signal.aborted&&!this.disposed&&epoch===this.epoch){if(prior){const error=document.createElement('small');error.dataset.vnCastError='';error.setAttribute('role','status');error.textContent=' · Previous portrait; replacement unavailable';label.append(error);}else{placeholder.textContent='Portrait unavailable';media.replaceChildren(placeholder);}}});
 }
 private fit():void{
  if(!this.signature||this.disposed)return;
  this.host.style.removeProperty('--vn-cast-top');this.host.hidden=false;
  const root=this.root.getBoundingClientRect(),host=this.host.getBoundingClientRect();
  const dialogue=this.root.querySelector<HTMLElement>('[data-vn-dialogue]');
  const reply=this.root.querySelector<HTMLElement>('[data-vn-interaction]');
  if(reply&&!reply.hidden&&reply.getClientRects().length){this.host.hidden=true;return;}
  const scale=root.width/this.root.clientWidth||1;
  const bottom=dialogue&&dialogue.getClientRects().length?dialogue.getBoundingClientRect().top:root.bottom;
  if(this.collapsed){
   const header=this.root.querySelector<HTMLElement>('[data-vn-reader-header]');
   if(header&&header.getClientRects().length)this.host.style.setProperty('--vn-cast-top',`${Math.max(14,(header.getBoundingClientRect().bottom-root.top)/scale+8)}px`);
   this.host.hidden=false;return;
  }
  const tray=this.host.querySelector<HTMLElement>('[data-vn-cast-tray]');
  const remembered=this.host.querySelector<HTMLElement>('[data-vn-cast-off-scene]');
  const rootHeight=root.height/scale;
  const crampedLandscape=rootHeight>0&&rootHeight<=460&&(root.width/scale)>rootHeight;
  const room=(bottom-host.top)/scale-64-(tray?.getBoundingClientRect().height??0)/scale-(remembered?.getBoundingClientRect().height??0)/scale;
  this.host.hidden=crampedLandscape||room<32;
  this.host.style.setProperty('--vn-cast-height',`${Math.max(32,room)}px`);
 }
 private configureInspectLabel(label:HTMLElement,characterName:string):void{
  label.dataset.vnCastInspect='true';
  label.setAttribute('role','button');
  label.tabIndex=0;
  label.title=`Inspect ${characterName} in Character Folio`;
  label.setAttribute('aria-label',label.title);
  label.onclick=e=>{
   if(e.target instanceof Element&&e.target.closest('[data-vn-cast-toggle]'))return;
   e.stopPropagation();e.preventDefault();this.onOpenCharacter?.(characterName);
  };
  label.onkeydown=e=>{
   if(e.key==='Enter'||e.key===' '){
    e.stopPropagation();e.preventDefault();this.onOpenCharacter?.(characterName);
   }
  };
 }
 private clearDisplay():void{this.resetParallax();this.loadAbort.abort();this.epoch++;this.signature='';this.structureSignature='';this.scope='';this.selected='';this.host.hidden=true;this.host.replaceChildren();}
 destroy():void{this.disposed=true;this.parallaxAbort.abort();this.resetParallax();if(this.fitFrame&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(this.fitFrame);this.observer?.disconnect();this.clearDisplay();this.host.remove();this.style.remove();}
}
