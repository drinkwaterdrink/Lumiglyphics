import type { ImageRequestRecord } from '../../shared/image-review.js';
import { VN_SHELL_PRESET_TOKENS_CSS } from '../theme/palette-tokens.js';

export type BatchReviewItem = {
  record: ImageRequestRecord;
  index: number;
};

export type BatchReviewSheetActions = {
  approve: (records: readonly ImageRequestRecord[]) => void;
  skip: (records: readonly ImageRequestRecord[]) => void;
  edit: (jobId: string) => void;
  close: () => void;
};

function framingFor(record: ImageRequestRecord): string {
  const plan = record.outputPlan ?? record.imagePromptMetadata?.outputPlan;
  const parameters = record.parameters;
  const dimensions = typeof parameters?.width === 'number' && typeof parameters.height === 'number'
    ? `${parameters.width}×${parameters.height}` : undefined;
  const explicit = [parameters?.size, dimensions, parameters?.aspectRatio, parameters?.aspect_ratio]
    .filter((value): value is string => typeof value === 'string' && Boolean(value));
  return explicit[0] ?? plan?.size ?? plan?.actualRatio ?? 'Model default framing';
}

export class BatchReviewSheet {
  private readonly host = document.createElement('div');
  private readonly dialog = document.createElement('dialog');
  private readonly summary: HTMLElement;
  private readonly list: HTMLElement;
  private readonly approveBtn: HTMLButtonElement;
  private readonly skipBtn: HTMLButtonElement;
  private items: BatchReviewItem[] = [];
  private checkedJobs = new Set<string>();
  private excludedEditedCount = 0;
  private dataSaverMode = false;
  private opener: HTMLElement | null = null;

  constructor(mount: HTMLElement, private readonly actions: BatchReviewSheetActions) {
    this.host.dataset.batchReviewSheet = '';
    const root = this.host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      ${VN_SHELL_PRESET_TOKENS_CSS}
      dialog{box-sizing:border-box;width:min(40rem,calc(100% - 1rem));max-height:calc(100dvh - max(1rem,env(safe-area-inset-top)) - max(1rem,env(safe-area-inset-bottom)));padding:0;color:var(--vn-shell-text,#f2f4fc);background:var(--vn-shell-panel,#151924);border:1px solid var(--vn-shell-border,#45526a);border-radius:16px;font:14px/1.45 var(--vn-shell-family,system-ui);overflow:hidden}
      dialog[open]{display:flex;flex-direction:column}
      dialog::backdrop{background:rgb(0 0 0 / .6)}
      header,footer{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;padding:.75rem .95rem;background:var(--vn-shell-panel,#151924);flex:none}
      header{justify-content:space-between;border-bottom:1px solid var(--vn-shell-border,#45526a)}
      footer{border-top:1px solid var(--vn-shell-border,#45526a)}
      h2{margin:0;font-size:1rem}
      main{display:grid;gap:.75rem;padding:.75rem .95rem;overflow:auto;overscroll-behavior:contain;min-height:0}
      [data-batch-summary]{margin:0;padding:.55rem .75rem;border-radius:10px;border:1px solid color-mix(in srgb,var(--vn-shell-accent,#97c9fa) 40%,var(--vn-shell-border,#45526a));background:color-mix(in srgb,var(--vn-shell-accent,#97c9fa) 10%,transparent);font-size:.875rem}
      [data-batch-list]{display:grid;gap:.65rem}
      article[data-batch-item]{display:grid;gap:.45rem;padding:.7rem .8rem;border-radius:12px;border:1px solid var(--vn-shell-border,#45526a);background:var(--vn-shell-field,rgba(255,255,255,.03))}
      .item-head{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;justify-content:space-between}
      .item-check{display:inline-flex;align-items:center;gap:.55rem;min-height:44px;cursor:pointer;font-weight:650}
      .item-check input{width:20px;height:20px;margin:0}
      .item-meta{font-size:.8rem;color:var(--vn-shell-muted,#bbc)}
      pre{margin:0;padding:.5rem .65rem;border-radius:8px;background:rgba(0,0,0,.22);border:1px solid color-mix(in srgb,var(--vn-shell-border,#45526a) 60%,transparent);white-space:pre-wrap;overflow-wrap:anywhere;font:12.5px/1.45 ui-monospace,monospace;max-height:7.5rem;overflow:auto}
      button{box-sizing:border-box;min-height:44px;min-width:44px;padding:.45rem .8rem;border:1px solid var(--vn-shell-border,#45526a);border-radius:10px;background:var(--vn-shell-button,#242b3a);color:inherit;font:inherit;font-weight:600;cursor:pointer}
      button:disabled{opacity:.5;cursor:default}
      [data-confirm-batch-approve]{flex:1.4 1 180px;background:var(--vn-shell-accent,#97c9fa);color:var(--vn-shell-accent-contrast,#101720);border-color:var(--vn-shell-accent,#97c9fa);font-weight:750}
      [data-confirm-batch-skip]{flex:1 1 130px}
      :focus-visible{outline:2px solid var(--vn-shell-accent,#97c9fa);outline-offset:2px}
      [hidden]{display:none!important}
    </style>`;
    this.dialog.setAttribute('aria-labelledby', 'batch-review-title');
    this.dialog.innerHTML = `
      <header><h2 id="batch-review-title">Review selected pictures</h2><button type="button" data-close-batch-sheet autofocus>Close</button></header>
      <main>
        <p data-batch-summary role="status"></p>
        <div data-batch-list></div>
      </main>
      <footer>
        <button type="button" data-confirm-batch-approve>Approve &amp; generate selected</button>
        <button type="button" data-confirm-batch-skip>Skip selected</button>
      </footer>`;
    root.append(this.dialog);
    this.summary = this.dialog.querySelector('[data-batch-summary]')!;
    this.list = this.dialog.querySelector('[data-batch-list]')!;
    this.approveBtn = this.dialog.querySelector('[data-confirm-batch-approve]')!;
    this.skipBtn = this.dialog.querySelector('[data-confirm-batch-skip]')!;
    this.dialog.querySelector<HTMLButtonElement>('[data-close-batch-sheet]')!.onclick = () => this.close();
    this.dialog.onclose = () => {
      const target = this.opener;
      this.opener = null;
      this.actions.close();
      if (target?.isConnected && target.getClientRects?.().length) {
        target.focus({ preventScroll: true });
      }
    };
    this.approveBtn.onclick = () => {
      const chosen = this.selectedRecords();
      if (!chosen.length) return;
      this.close();
      this.actions.approve(chosen);
    };
    this.skipBtn.onclick = () => {
      const chosen = this.selectedRecords();
      if (!chosen.length) return;
      this.close();
      this.actions.skip(chosen);
    };
    mount.append(this.host);
  }

  get open(): boolean {
    return this.dialog.open;
  }

  show(
    items: readonly BatchReviewItem[],
    options: { excludedEditedCount?: number; dataSaverMode?: boolean; opener?: HTMLElement | null } = {},
  ): void {
    this.items = [...items];
    this.checkedJobs = new Set(items.map((item) => item.record.jobId));
    this.excludedEditedCount = options.excludedEditedCount ?? 0;
    this.dataSaverMode = Boolean(options.dataSaverMode);
    this.opener = options.opener ?? null;
    this.render();
    if (!this.dialog.open) {
      if (typeof this.dialog.showModal === 'function') this.dialog.showModal();
      else this.dialog.open = true;
    }
  }

  close(): void {
    if (this.dialog.open) {
      if (typeof this.dialog.close === 'function') this.dialog.close();
      else {
        this.dialog.open = false;
        this.dialog.onclose?.(new Event('close'));
      }
    }
  }

  destroy(): void {
    this.close();
    this.host.remove();
  }

  selectedRecords(): ImageRequestRecord[] {
    return this.items
      .filter((item) => this.checkedJobs.has(item.record.jobId))
      .map((item) => item.record);
  }

  private render(): void {
    this.list.replaceChildren();
    for (const { record, index } of this.items) {
      const card = document.createElement('article');
      card.dataset.batchItem = record.jobId;

      const head = document.createElement('div');
      head.className = 'item-head';
      const label = document.createElement('label');
      label.className = 'item-check';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.dataset.batchCheck = record.jobId;
      checkbox.checked = this.checkedJobs.has(record.jobId);
      checkbox.onchange = () => {
        if (checkbox.checked) this.checkedJobs.add(record.jobId);
        else this.checkedJobs.delete(record.jobId);
        this.syncCounts();
      };
      const title = document.createElement('span');
      title.textContent = `Picture ${index + 1} · Passage ${record.paragraphIndex + 1}`;
      label.append(checkbox, title);

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.dataset.batchEdit = record.jobId;
      editBtn.textContent = 'Edit in Studio';
      editBtn.onclick = () => {
        this.opener = null;
        this.close();
        this.actions.edit(record.jobId);
      };
      head.append(label, editBtn);

      const meta = document.createElement('div');
      meta.className = 'item-meta';
      meta.textContent = `${record.model} · ${framingFor(record)}`;

      const prompt = document.createElement('pre');
      prompt.dataset.batchPrompt = '';
      prompt.textContent = record.prompt;

      card.append(head, meta, prompt);
      const negativeVisible = record.promptProfile?.negativeMode !== 'positive-only'
        && record.promptProfileV2?.negativePolicy !== 'positive-only'
        && Boolean(record.negativePrompt.trim());
      if (negativeVisible) {
        const neg = document.createElement('pre');
        neg.dataset.batchNegative = '';
        neg.textContent = `Negative: ${record.negativePrompt}`;
        card.append(neg);
      }
      this.list.append(card);
    }
    this.syncCounts();
  }

  private syncCounts(): void {
    const count = this.selectedRecords().length;
    const parts = [
      `Selected: ${count} picture${count === 1 ? '' : 's'}`,
      `Upper bound: up to ${count} new image call${count === 1 ? '' : 's'}`,
    ];
    if (this.excludedEditedCount > 0) {
      parts.push(`${this.excludedEditedCount} edited draft${this.excludedEditedCount === 1 ? '' : 's'} excluded`);
    }
    if (this.dataSaverMode) {
      parts.push('Held by Data Saver');
    }
    this.summary.textContent = parts.join(' · ');
    this.approveBtn.textContent = `Approve & generate selected (${count})`;
    this.approveBtn.disabled = count === 0;
    this.skipBtn.textContent = `Skip selected (${count})`;
    this.skipBtn.disabled = count === 0;
  }
}
