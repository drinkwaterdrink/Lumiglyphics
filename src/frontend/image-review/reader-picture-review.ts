import type {ImageRequestRecord} from '../../shared/image-review.js';

type PromptDraft = {prompt: string; negative: string};

export class ReaderPictureReview {
  private readonly host = document.createElement('div');
  private readonly dialog = document.createElement('dialog');
  private readonly picture: HTMLSelectElement;
  private readonly context: HTMLElement;
  private readonly prompt: HTMLTextAreaElement;
  private readonly negative: HTMLTextAreaElement;
  private readonly status: HTMLElement;
  private readonly approve: HTMLButtonElement;
  private readonly approveNext: HTMLButtonElement;
  private readonly skip: HTMLButtonElement;
  private readonly switchSubject: HTMLButtonElement;
  private readonly chooseCast: HTMLButtonElement;
  private readonly retryPlan: HTMLButtonElement;
  private readonly studio: HTMLButtonElement;

  constructor(mount: HTMLElement, private readonly actions: {
    pick: (jobId: string) => void;
    edit: (draft: PromptDraft) => void;
    approve: () => void;
    approveNext: () => void;
    skip: () => void;
    switchSubjectMode?: () => void;
    chooseCast?: () => void;
    retryPlan?: () => void;
    studio: () => void;
    visibility: (open: boolean) => void;
  }) {
    const host = this.host;
    host.dataset.readerPictureReview = '';
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = `<style>
      dialog{box-sizing:border-box;width:min(34rem,calc(100% - 1rem));max-height:calc(100dvh - max(1rem,env(safe-area-inset-top)) - max(1rem,env(safe-area-inset-bottom)));padding:0;color:var(--vn-text,#f2f4fc);background:var(--vn-shell-panel,#151924);border:1px solid var(--vn-shell-border,#45526a);border-radius:16px;color-scheme:dark;font:inherit}
      dialog::backdrop{background:rgb(0 0 0 / .55)}
      header,footer{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;padding:.65rem .85rem;background:var(--vn-shell-panel,#151924)}
      header{justify-content:space-between;position:sticky;top:0;z-index:1}
      h2{margin:0;font-size:1rem}
      main{display:grid;gap:.7rem;padding:.25rem .85rem .65rem}
      label{display:grid;gap:.25rem;min-width:0;font-size:.875rem}
      button,select,textarea{box-sizing:border-box;min-height:44px;max-width:100%;border:1px solid var(--vn-shell-border,#45526a);border-radius:8px;background:var(--vn-shell-button,#242b3a);color:inherit;font:inherit;padding:.4rem .55rem}
      textarea{width:100%;resize:vertical;min-height:5rem;font-size:max(1rem,16px)}
      button{cursor:pointer}
      button:disabled{opacity:.6;cursor:default}
      [data-approve]{background:var(--vn-accent,#97c9fa);color:#101720;font-weight:600}
      :focus-visible{outline:2px solid var(--vn-accent,#97c9fa);outline-offset:2px}
      p{margin:0;overflow-wrap:anywhere;font-size:.875rem}
      [data-status]:empty,[hidden]{display:none}
    </style>`;
    this.dialog.setAttribute('aria-labelledby', 'picture-review-title');
    this.dialog.innerHTML = `
      <header><h2 id="picture-review-title">Review pictures</h2><button type="button" data-close autofocus>Close</button></header>
      <main>
        <label>Held picture<select></select></label>
        <p data-context></p>
        <label>Positive prompt<textarea data-prompt rows="6" spellcheck="false" maxlength="65000"></textarea></label>
        <label data-negative-field>Negative prompt<textarea data-negative rows="2" spellcheck="false" maxlength="65000"></textarea></label>
        <p data-status role="status"></p>
      </main>
      <footer>
        <button type="button" data-approve>Approve &amp; generate</button>
        <button type="button" data-approve-next hidden>Approve &amp; show next</button>
        <button type="button" data-skip>Skip picture</button>
        <button type="button" data-switch-subject hidden></button>
        <button type="button" data-choose-cast hidden>Choose visible cast</button>
        <button type="button" data-retry-plan hidden title="Calls the story-reader model to reconsider this reply">Retry planning</button>
        <button type="button" data-studio>Open in Art Studio</button>
      </footer>`;
    root.append(this.dialog);
    this.picture = this.dialog.querySelector('select')!;
    this.context = this.dialog.querySelector('[data-context]')!;
    this.prompt = this.dialog.querySelector('[data-prompt]')!;
    this.negative = this.dialog.querySelector('[data-negative]')!;
    this.status = this.dialog.querySelector('[data-status]')!;
    this.approve = this.dialog.querySelector('[data-approve]')!;
    this.approveNext = this.dialog.querySelector('[data-approve-next]')!;
    this.skip = this.dialog.querySelector('[data-skip]')!;
    this.switchSubject = this.dialog.querySelector('[data-switch-subject]')!;
    this.chooseCast = this.dialog.querySelector('[data-choose-cast]')!;
    this.retryPlan = this.dialog.querySelector('[data-retry-plan]')!;
    this.studio = this.dialog.querySelector('[data-studio]')!;
    this.dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => this.close();
    this.dialog.onclose = () => { if (!this.open) actions.visibility(false); };
    this.picture.onchange = () => actions.pick(this.picture.value);
    this.prompt.oninput = this.negative.oninput = () => actions.edit({prompt: this.prompt.value, negative: this.negative.value});
    this.approve.onclick = actions.approve;
    this.approveNext.onclick = actions.approveNext;
    this.skip.onclick = actions.skip;
    this.switchSubject.onclick = () => actions.switchSubjectMode?.();
    this.chooseCast.onclick = () => actions.chooseCast?.();
    this.retryPlan.onclick = () => actions.retryPlan?.();
    this.studio.onclick = actions.studio;
    mount.append(host);
  }

  get open(): boolean { return this.dialog.open; }
  show(): void { this.dialog.showModal(); this.actions.visibility(true); }
  close(): void { if (this.dialog.open) this.dialog.close(); }
  destroy(): void { this.close(); this.host.remove(); }

  render(records: readonly ImageRequestRecord[], record: ImageRequestRecord | undefined,
    draft: PromptDraft | undefined, changed: boolean, pending: boolean, notice: string, switchSubjectLabel?: string): void {
    const options = records.map((entry, index) => new Option(
      `Picture ${index + 1} · Passage ${entry.paragraphIndex + 1}`, entry.jobId));
    this.picture.replaceChildren(...options);
    this.picture.value = record?.jobId ?? '';
    const plan = record?.outputPlan ?? record?.imagePromptMetadata?.outputPlan;
    const parameters = record?.parameters;
    const dimensions = typeof parameters?.width === 'number' && typeof parameters.height === 'number'
      ? `${parameters.width}×${parameters.height}` : undefined;
    const explicitFraming = [parameters?.size, dimensions, parameters?.aspectRatio, parameters?.aspect_ratio]
      .filter((value): value is string => typeof value === 'string' && Boolean(value));
    const framing = explicitFraming[0] ?? plan?.size ?? plan?.actualRatio;
    const framingLabel = framing ? `${framing}${plan?.actualRatio && framing !== plan.actualRatio ? ` (${plan.actualRatio})` : ''}` : 'Model default framing';
    const framingDetail = plan?.framingReason ? `New picture shape: ${framingLabel} · ${plan.framingReason}` : framingLabel;
    this.context.textContent = record ? [record.model, framingDetail].join(' · ') : 'No pictures are waiting for review.';
    const negativeVisible = record?.promptProfile?.negativeMode !== 'positive-only' && record?.promptProfileV2?.negativePolicy !== 'positive-only';
    this.prompt.parentElement!.hidden = !record;
    this.negative.parentElement!.hidden = !record || !negativeVisible;
    const prompt = draft?.prompt ?? record?.prompt ?? '';
    const negative = draft?.negative ?? record?.negativePrompt ?? '';
    if (this.prompt.value !== prompt) this.prompt.value = prompt;
    if (this.negative.value !== negative) this.negative.value = negative;
    this.picture.disabled = pending || records.length < 2;
    this.prompt.disabled = this.negative.disabled = this.skip.disabled = this.studio.disabled = pending || !record;
    this.switchSubject.hidden = !switchSubjectLabel || !record;
    this.switchSubject.textContent = switchSubjectLabel ?? '';
    this.switchSubject.disabled = pending || !record || !switchSubjectLabel;
    const emptyEnsemble = Boolean(record && (
      (record.imagePromptMetadata?.brief?.subjectMode === 'ensemble' && (record.imagePromptMetadata.brief.ensembleCast?.length ?? 0) === 0) ||
      notice.includes('No visible cast was resolved')
    ));
    this.chooseCast.hidden = !emptyEnsemble || !this.actions.chooseCast;
    this.chooseCast.disabled = pending || !emptyEnsemble;
    this.retryPlan.hidden = !emptyEnsemble || !this.actions.retryPlan;
    this.retryPlan.disabled = pending || !emptyEnsemble;
    this.updateApproval(changed, pending, Boolean(record), notice, records.length > 1);
  }

  updateApproval(changed: boolean, pending: boolean, available: boolean, notice: string, hasNext = !this.approveNext.hidden): void {
    this.status.textContent = notice;
    this.approve.textContent = changed ? 'Preview edits' : 'Approve & generate';
    this.approve.disabled = pending || !available;
    this.approveNext.hidden = changed || !hasNext;
    this.approveNext.disabled = pending || !available || changed || !hasNext;
  }
}
