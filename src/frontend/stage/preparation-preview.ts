import {type NarrativePreview,previewCursorForTurn} from '../../shared/preparation-preview.js';
import {formatDialogueText} from './rich-text.js';

export function formatPreparationElapsed(elapsedMs: number): string {
 const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
 const minutes = Math.floor(totalSeconds / 60);
 const seconds = totalSeconds % 60;
 return minutes > 0 ? `${minutes}m ${String(seconds).padStart(2, '0')}s` : `${seconds}s`;
}

/** A read-only temporary surface. It has no submission, audio, image or storage side effects. */
export class PreparationPreview {
 readonly host=document.createElement('section');
 private preview:NarrativePreview|null=null;
 private index=0;
 private collapsed=false;
 private startedAt:number|null=null;
 private timerHandle:ReturnType<typeof setInterval>|null=null;
 constructor(mount:HTMLElement){
  this.host.dataset.vnPreparationPreview='';this.host.hidden=true;this.host.setAttribute('aria-label','Read reply while preparing');
  this.host.innerHTML=`<button type="button" data-preview-restore hidden>Read reply while preparing</button><div data-preview-sheet><header><span><strong>Reply preview <span data-preview-timer>0s</span></strong><small>Pictures and references are still being prepared.</small></span><button type="button" data-preview-collapse aria-label="Hide reply preview" title="Hide reply preview">⌄</button></header><details data-preview-reasoning><summary data-preview-reasoning-summary>Under the hood · Progress &amp; reasoning</summary><div data-preview-stages></div><pre data-preview-reasoning-body></pre></details><div data-preview-text tabindex="0" aria-label="Reply paragraph"></div><footer><span data-preview-progress></span><nav aria-label="Preview paragraphs"><button type="button" data-preview-previous aria-label="Previous preview paragraph">‹</button><button type="button" data-preview-next aria-label="Next preview paragraph">›</button></nav></footer></div>`;
  const style=document.createElement('style');style.textContent=PREVIEW_CSS;this.host.append(style);
  this.host.addEventListener('click',event=>{
   event.stopPropagation();const target=event.target as HTMLElement;
   if(target.closest('[data-preview-collapse]')){this.collapsed=true;this.render();}
   else if(target.closest('[data-preview-restore]')){this.collapsed=false;this.render();this.host.querySelector<HTMLElement>('[data-preview-text]')?.focus();}
   else if(target.closest('[data-preview-previous]'))this.move(-1);
   else if(target.closest('[data-preview-next]'))this.move(1);
  });
  this.host.addEventListener('keydown',event=>{event.stopPropagation();if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();this.move(event.key==='ArrowRight'?1:-1);}});
  for(const name of ['pointerdown','wheel'] as const)this.host.addEventListener(name,event=>event.stopPropagation());
  mount.append(this.host);
 }
 show(preview:NarrativePreview):void {
  const retained=this.preview?previewCursorForTurn(this.preview,this.index,preview):null;
  this.index=retained??0;this.preview=preview;if(retained===null){this.collapsed=false;this.startedAt=Date.now();this.startTimer();}
  this.host.querySelector('small')!.textContent=preview.stageLabel?`${preview.stageLabel} · Pictures and references are still being prepared.`:'Pictures and references are still being prepared.';
  this.host.hidden=false;this.render();
 }
 getStageLabel():string|undefined{return this.preview?.stageLabel;}
 toggleDetails():void{
  if(!this.preview)return;
  if(this.collapsed){this.collapsed=false;this.render();}
  const details=this.host.querySelector<HTMLDetailsElement>('[data-preview-reasoning]');
  if(details){details.open=!details.open;if(details.open)details.scrollIntoView({block:'nearest'});}
 }
 openInspector():void{
  if(this.preview){
   this.toggleDetails();
   return;
  }
  this.collapsed=false;
  if(this.startedAt===null){this.startedAt=Date.now();this.startTimer();}
  this.updateTimerLabel();
  this.host.querySelector<HTMLElement>('[data-preview-sheet]')!.hidden=false;
  this.host.querySelector<HTMLElement>('[data-preview-restore]')!.hidden=true;
  this.host.querySelector('small')!.textContent='Preparing scene & loading context…';
  const stagesEl=this.host.querySelector<HTMLElement>('[data-preview-stages]')!;
  const row=document.createElement('div');
  row.dataset.previewStage='active';
  row.textContent='⋯ Preparing scene & loading context';
  stagesEl.replaceChildren(row);
  this.host.querySelector<HTMLElement>('[data-preview-reasoning-summary]')!.textContent='Under the hood · Progress';
  this.host.querySelector<HTMLElement>('[data-preview-reasoning-body]')!.textContent='Waiting for reply paragraphs and planner progress…';
  const details=this.host.querySelector<HTMLDetailsElement>('[data-preview-reasoning]');
  if(details)details.open=true;
  this.host.hidden=false;
 }
 cursorFor(turn:Pick<NarrativePreview,'chatId'|'messageId'|'swipeId'|'sourceFingerprint'|'paragraphs'>):number|null{return this.preview?previewCursorForTurn(this.preview,this.index,turn):null;}
 stopped():void{this.stopTimer();if(this.preview)this.host.querySelector('small')!.textContent='Preparation stopped. You can still read this reply.';}
  isActive(): boolean { return !this.host.hidden && this.preview !== null; }
 clear():void{this.stopTimer();this.startedAt=null;this.host.hidden=true;if(!this.preview)return;this.preview=null;this.index=0;this.host.querySelector('[data-preview-text]')!.textContent='';this.host.querySelector('[data-preview-stages]')!.replaceChildren();this.host.querySelector('[data-preview-reasoning-body]')!.textContent='';}
 private startTimer():void{
  this.stopTimer();
  this.updateTimerLabel();
  this.timerHandle=setInterval(()=>this.updateTimerLabel(),1000);
 }
 private stopTimer():void{if(this.timerHandle!==null){clearInterval(this.timerHandle);this.timerHandle=null;}}
 private updateTimerLabel():void{
  const el=this.host.querySelector<HTMLElement>('[data-preview-timer]');
  if(el)el.textContent=this.startedAt===null?'0s':formatPreparationElapsed(Date.now()-this.startedAt);
 }
 private move(delta:number):void{if(!this.preview)return;this.index=Math.max(0,Math.min(this.preview.paragraphs.length-1,this.index+delta));this.render();}
 private render():void{
  if(!this.preview)return;
  this.updateTimerLabel();
  this.host.querySelector<HTMLElement>('[data-preview-sheet]')!.hidden=this.collapsed;
  this.host.querySelector<HTMLElement>('[data-preview-restore]')!.hidden=!this.collapsed;
  const stagesEl=this.host.querySelector<HTMLElement>('[data-preview-stages]')!;
  stagesEl.replaceChildren();
  for(const stage of this.preview.stages??[]){
   const row=document.createElement('div');row.dataset.previewStage=stage.status;
   const mark=stage.status==='done'?'✓':stage.status==='active'?'⋯':'○';
   row.textContent=`${mark} ${stage.label}${stage.detail?` (${stage.detail})`:''}`;
   stagesEl.append(row);
  }
  const summaryEl=this.host.querySelector<HTMLElement>('[data-preview-reasoning-summary]')!;
  const reasoningBody=this.host.querySelector<HTMLElement>('[data-preview-reasoning-body]')!;
  const hasReasoning=Boolean(this.preview.reasoning?.trim());
  summaryEl.textContent=hasReasoning?'Under the hood · Reasoning & progress (available)':'Under the hood · Progress';
  reasoningBody.textContent=hasReasoning?this.preview.reasoning!:'Live stage progress is shown above. The planner model did not return separate reasoning text for this step.';
  const body=this.host.querySelector<HTMLElement>('[data-preview-text]')!;
  // The same escaped Markdown renderer as the reader; preset tags are text, never executable HTML.
  body.innerHTML=formatDialogueText(this.preview.paragraphs[this.index]!);body.scrollTop=0;
  this.host.querySelector('[data-preview-progress]')!.textContent=`${this.index+1} / ${this.preview.paragraphs.length}`;
  this.host.querySelector<HTMLButtonElement>('[data-preview-previous]')!.disabled=this.index===0;
  this.host.querySelector<HTMLButtonElement>('[data-preview-next]')!.disabled=this.index===this.preview.paragraphs.length-1;
 }
}
const PREVIEW_CSS=`
[data-vn-preparation-preview]:not([hidden]){position:absolute;inset:auto 15px calc(96px + env(safe-area-inset-bottom, 0px));z-index:25;max-width:44rem;margin-inline:auto;color:var(--vn-shell-text, #f5f9f2);font-family:var(--vn-shell-family, inherit)}
[data-vn-preparation-preview][hidden]{display:none!important;visibility:hidden!important;opacity:0!important;pointer-events:none!important}
[data-preview-sheet]{position:relative;overflow:hidden;border:1px solid var(--vn-shell-border-strong, var(--vn-shell-border, rgba(224, 238, 217, 0.32)));border-radius:var(--vn-shell-radius, 16px);background:var(--vn-shell-surface-gradient, var(--vn-shell-panel, rgba(4, 13, 17, 0.88)));box-shadow:var(--vn-shell-shadow, 0 16px 48px rgba(0,0,0,0.45));backdrop-filter:blur(var(--vn-shell-blur, 16px));-webkit-backdrop-filter:blur(var(--vn-shell-blur, 16px));padding:1rem 1.15rem}
[data-preview-sheet]::before{content:"";position:absolute;inset:0;pointer-events:none;background-image:var(--vn-shell-card-pattern, none);opacity:.45;z-index:0}
[data-preview-sheet]>*{position:relative;z-index:1}
[data-preview-sheet] header,[data-preview-sheet] footer{display:flex;align-items:center;justify-content:space-between;gap:.75rem}
[data-preview-sheet] header{padding-bottom:.6rem;border-bottom:1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.12))}
[data-preview-sheet] header strong{font-family:var(--vn-shell-display-font, inherit)}
[data-preview-sheet] small{display:block;color:var(--vn-shell-muted, #94a3b8);font-size:.78rem;margin-top:.2rem;line-height:1.4;font-family:var(--vn-shell-family, system-ui,-apple-system,sans-serif)}
[data-preview-timer]{font-weight:500;font-size:.82rem;color:var(--vn-shell-accent,#85d9fa);margin-left:.35rem;font-variant-numeric:tabular-nums}
[data-preview-reasoning]{margin-top:.55rem;padding:.45rem .6rem;border:1px solid var(--vn-shell-border, rgba(255,255,255,0.14));border-radius:min(var(--vn-shell-radius, 10px), 12px);background:var(--vn-shell-field, rgba(255,255,255,0.03));font-size:.8rem}
[data-preview-reasoning] summary{cursor:pointer;color:var(--vn-shell-accent,#85d9fa);font-weight:600}
[data-preview-stages]{display:grid;gap:3px;margin:.45rem 0;color:var(--vn-shell-muted,#cbd5e1)}
[data-preview-stage=active]{color:var(--vn-shell-text,#f9faf6);font-weight:600}
[data-preview-reasoning-body]{margin:.35rem 0 0;max-height:18dvh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--vn-shell-text,#e2e8f0)}
[data-preview-text]{font-family:var(--vn-reader-font, var(--vn-shell-family, inherit));font-size:calc(15px * var(--vn-text-scale, 1));line-height:1.65;max-height:35dvh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;padding:.8rem 0;color:var(--vn-shell-text, #f9faf6)}
[data-vn-preparation-preview] button{min-width:44px;min-height:44px;border:1px solid var(--vn-shell-border, rgba(255, 255, 255, 0.14));border-radius:min(var(--vn-shell-radius, 10px), 12px);background:var(--vn-shell-button, rgba(255,255,255,0.06));color:var(--vn-shell-text, #eaf1e3);cursor:pointer;font:inherit;touch-action:manipulation;transition:background .15s ease,border-color .15s ease}
[data-vn-preparation-preview] button:hover:not(:disabled){background:var(--vn-shell-bg-hover, rgba(255,255,255,0.12));border-color:var(--vn-shell-accent, #85d9fa)}
[data-preview-sheet] nav{display:flex;gap:.5rem}[data-preview-progress]{font-size:.82rem;color:var(--vn-shell-muted, #94a3b8);font-family:var(--vn-shell-family, system-ui,-apple-system,sans-serif)}
[data-vn-preparation-preview] button:disabled{opacity:.35;cursor:default}[data-vn-preparation-preview] :focus-visible{outline:2px solid var(--vn-shell-accent, #85d9fa);outline-offset:2px}
[data-preview-restore]{background:var(--vn-shell-surface-gradient, var(--vn-shell-panel, rgba(4,13,17,0.92)))!important;border:1px solid var(--vn-shell-border-strong, var(--vn-shell-border, rgba(224,238,217,0.3)))!important;border-radius:var(--vn-shell-radius, 999px)!important;padding:.5rem 1rem;font-size:12px;color:var(--vn-shell-text, #dcebad);backdrop-filter:blur(var(--vn-shell-blur, 8px));box-shadow:var(--vn-shell-shadow, 0 8px 24px rgba(0,0,0,0.35))}[data-vn-preparation-preview] [hidden]{display:none!important}
@media(max-width:480px){[data-vn-preparation-preview]{inset-inline:.65rem}[data-preview-sheet]{padding:.8rem}}
`;
