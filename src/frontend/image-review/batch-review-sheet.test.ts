import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { BatchReviewSheet } from './batch-review-sheet.js';
import { FakeNode, installFakeDocument } from '../stage/stage-test-dom.js';
import type { ImageRequestRecord } from '../../shared/image-review.js';

function makeRecord(index: number, overrides: Partial<ImageRequestRecord> = {}): ImageRequestRecord {
  return {
    requestId: `req-${index}`,
    jobId: `job-${index}`,
    paragraphIndex: index - 1,
    state: 'review',
    prompt: `Prompt for picture ${index} <script>alert(1)</script>`,
    negativePrompt: '',
    model: 'model-a',
    provider: 'nanogpt',
    connectionId: 'conn-a',
    parameters: { aspectRatio: '16:9' },
    referenceSummary: 'none',
    createdAt: '2026-11-28T00:00:00Z',
    ...overrides,
  };
}

describe('BatchReviewSheet', () => {
  let restore: () => void;
  let mount: FakeNode;

  beforeEach(() => {
    restore = installFakeDocument();
    mount = new FakeNode('div');
  });

  afterEach(() => {
    restore();
  });

  test('displays call upper bound, escapes prompt text safely, and approves only checked items', () => {
    const approved: ImageRequestRecord[][] = [];
    const skipped: ImageRequestRecord[][] = [];
    const edited: string[] = [];
    const sheet = new BatchReviewSheet(mount as unknown as HTMLElement, {
      approve: (records) => approved.push([...records]),
      skip: (records) => skipped.push([...records]),
      edit: (jobId) => edited.push(jobId),
      close: () => {},
    });
    const items = [
      { record: makeRecord(2), index: 1 },
      { record: makeRecord(5), index: 4 },
    ];
    sheet.show(items, { excludedEditedCount: 1, dataSaverMode: true });
    expect(sheet.open).toBe(true);

    const dialog = (sheet as unknown as { dialog: FakeNode }).dialog;
    expect(dialog.querySelector('[data-batch-summary]')!.textContent).toContain('Selected: 2 pictures · Upper bound: up to 2 new image calls · 1 edited draft excluded · Held by Data Saver');
    expect(dialog.querySelectorAll('script')).toHaveLength(0);
    expect(dialog.querySelector('[data-batch-prompt]')!.textContent).toContain('<script>alert(1)</script>');

    const firstCheck = dialog.querySelector('[data-batch-check="job-2"]') as unknown as HTMLInputElement;
    firstCheck.checked = false;
    firstCheck.onchange?.(new Event('change') as any);
    expect(dialog.querySelector('[data-batch-summary]')!.textContent).toContain('Selected: 1 picture · Upper bound: up to 1 new image call');

    (dialog.querySelector('[data-confirm-batch-approve]') as unknown as HTMLButtonElement).click();
    expect(sheet.open).toBe(false);
    expect(approved).toHaveLength(1);
    expect(approved[0]!.map((r) => r.jobId)).toEqual(['job-5']);
    expect(skipped).toEqual([]);
    expect(edited).toEqual([]);
    sheet.destroy();
  });
});
