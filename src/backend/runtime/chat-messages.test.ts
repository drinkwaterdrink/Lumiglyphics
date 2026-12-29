import { describe, expect, test } from 'bun:test';
import type { SpindleAPI } from 'lumiverse-spindle-types';
import { normalizeConfig } from '../../config.js';
import { readChatMessages, supportsLeanChatMessages, type SpindleChatMessage } from './chat-messages.js';
import { maybeOptimizeSavedImageWebp, normalizeWebpQuality } from './image-webp.js';

function fakeMessage(id: string): SpindleChatMessage {
  return { id, content: `msg ${id}`, role: 'assistant', swipe_id: 0 } as unknown as SpindleChatMessage;
}

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8]);
const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

describe('readChatMessages (chat-lean-messages-v1)', () => {
  test('falls back to legacy getMessages(chatId) when capability is absent', async () => {
    const calls: unknown[][] = [];
    const spindle = {
      chat: {
        getMessages: async (...args: unknown[]) => {
          calls.push(args);
          return [fakeMessage('1'), fakeMessage('2')];
        },
      },
    } as unknown as SpindleAPI;

    expect(supportsLeanChatMessages(spindle)).toBe(false);
    const msgs = await readChatMessages(spindle, 'chat-a', { light: false });
    expect(msgs.map((m) => m.id)).toEqual(['1', '2']);
    expect(calls).toEqual([['chat-a']]);
  });

  test('paginates bounded chunks and stops on a partial page', async () => {
    const calls: unknown[][] = [];
    const all = Array.from({ length: 5 }, (_, i) => fakeMessage(String(i + 1)));
    const spindle = {
      host: { capabilities: { 'chat-lean-messages-v1': 1 } },
      chat: {
        getMessages: async (chatId: string, opts?: { offset?: number; limit?: number }) => {
          calls.push([chatId, opts]);
          const offset = opts?.offset ?? 0;
          const limit = opts?.limit ?? all.length;
          return all.slice(offset, offset + limit);
        },
      },
    } as unknown as SpindleAPI;

    expect(supportsLeanChatMessages(spindle)).toBe(true);
    const msgs = await readChatMessages(spindle, 'chat-b', { pageSize: 2, light: true, includeExtra: false });
    expect(msgs.map((m) => m.id)).toEqual(['1', '2', '3', '4', '5']);
    expect(calls).toEqual([
      ['chat-b', { offset: 0, limit: 2, light: true, includeExtra: false }],
      ['chat-b', { offset: 2, limit: 2, light: true, includeExtra: false }],
      ['chat-b', { offset: 4, limit: 2, light: true, includeExtra: false }],
    ]);
  });

  test('enforces maxMessages cap', async () => {
    const calls: number[] = [];
    const spindle = {
      host: { capabilities: { 'chat-lean-messages-v1': 2 } },
      chat: {
        getMessages: async (_chatId: string, opts?: { offset?: number; limit?: number }) => {
          const offset = opts?.offset ?? 0;
          const limit = opts?.limit ?? 2;
          calls.push(offset);
          return Array.from({ length: limit }, (_, i) => fakeMessage(String(offset + i)));
        },
      },
    } as unknown as SpindleAPI;

    const msgs = await readChatMessages(spindle, 'chat-c', { pageSize: 2, maxMessages: 4 });
    expect(msgs).toHaveLength(4);
    expect(calls).toEqual([0, 2]);
  });

  test('falls back to legacy single-arg read when lean call throws', async () => {
    const calls: number[] = [];
    const spindle = {
      host: { capabilities: { 'chat-lean-messages-v1': 1 } },
      chat: {
        getMessages: async (_chatId: string, opts?: unknown) => {
          calls.push(opts === undefined ? 1 : 2);
          if (opts !== undefined) throw new Error('unsupported options');
          return [fakeMessage('fallback')];
        },
      },
    } as unknown as SpindleAPI;

    const msgs = await readChatMessages(spindle, 'chat-d', { light: false });
    expect(msgs.map((m) => m.id)).toEqual(['fallback']);
    expect(calls).toEqual([2, 1]);
  });
});

describe('maybeOptimizeSavedImageWebp', () => {
  test('does nothing when opt-in setting is disabled', async () => {
    let readCalled = false;
    const spindle = {
      images: {
        readBinary: async () => {
          readCalled = true;
          return PNG_HEADER;
        },
        upload: async () => ({ imageId: 'new-id' }),
      },
    } as unknown as SpindleAPI;

    const result = await maybeOptimizeSavedImageWebp(spindle, 'orig-id', {
      optimizeSavedImagesWebp: false,
      webpQuality: 92,
    });
    expect(result).toBe('orig-id');
    expect(readCalled).toBe(false);
  });

  test('skips non-PNG bytes untouched', async () => {
    let uploaded = false;
    const spindle = {
      images: {
        readBinary: async () => JPEG_HEADER,
        upload: async () => {
          uploaded = true;
          return { imageId: 'new-id' };
        },
      },
    } as unknown as SpindleAPI;

    const result = await maybeOptimizeSavedImageWebp(
      spindle,
      'jpg-id',
      { optimizeSavedImagesWebp: true, webpQuality: 90 },
      { encodeWebp: async () => new Uint8Array([1]) },
    );
    expect(result).toBe('jpg-id');
    expect(uploaded).toBe(false);
  });

  test('keeps original when WebP output is not strictly smaller', async () => {
    let uploaded = false;
    const spindle = {
      images: {
        readBinary: async () => PNG_HEADER,
        upload: async () => {
          uploaded = true;
          return { imageId: 'new-id' };
        },
      },
    } as unknown as SpindleAPI;

    const result = await maybeOptimizeSavedImageWebp(
      spindle,
      'png-id',
      { optimizeSavedImagesWebp: true, webpQuality: 95 },
      { encodeWebp: async (bytes) => new Uint8Array(bytes.byteLength) },
    );
    expect(result).toBe('png-id');
    expect(uploaded).toBe(false);
  });

  test('uploads and returns new imageId when WebP is strictly smaller', async () => {
    let seenMime = '';
    const spindle = {
      images: {
        readBinary: async () => PNG_HEADER,
        upload: async (payload: { data: Uint8Array; mimeType?: string }) => {
          seenMime = payload.mimeType ?? '';
          return { imageId: 'webp-id' };
        },
      },
    } as unknown as SpindleAPI;

    const result = await maybeOptimizeSavedImageWebp(
      spindle,
      'png-id',
      { optimizeSavedImagesWebp: true, webpQuality: 88 },
      { encodeWebp: async () => new Uint8Array([82, 73, 70, 70]) },
    );
    expect(result).toBe('webp-id');
    expect(seenMime).toBe('image/webp');
  });

  test('falls back silently when host lacks readBinary/upload or encoder returns null', async () => {
    const noHost = {} as unknown as SpindleAPI;
    expect(
      await maybeOptimizeSavedImageWebp(noHost, 'orig', { optimizeSavedImagesWebp: true, webpQuality: 92 }),
    ).toBe('orig');

    const withHost = {
      images: {
        readBinary: async () => PNG_HEADER,
        upload: async () => ({ imageId: 'unused' }),
      },
    } as unknown as SpindleAPI;
    expect(
      await maybeOptimizeSavedImageWebp(
        withHost,
        'orig',
        { optimizeSavedImagesWebp: true, webpQuality: 92 },
        { encodeWebp: async () => null },
      ),
    ).toBe('orig');
  });
});

describe('WebP config normalization', () => {
  test('defaults optimizeSavedImagesWebp to false and clamps webpQuality to 70-100', () => {
    expect(normalizeWebpQuality(undefined)).toBe(92);
    expect(normalizeWebpQuality(40)).toBe(70);
    expect(normalizeWebpQuality(120)).toBe(100);
    expect(normalizeWebpQuality(86.4)).toBe(86);

    const defaults = normalizeConfig({});
    expect(defaults.optimizeSavedImagesWebp).toBe(false);
    expect(defaults.webpQuality).toBe(92);

    const clampedLow = normalizeConfig({ optimizeSavedImagesWebp: true, webpQuality: 50 });
    expect(clampedLow.optimizeSavedImagesWebp).toBe(true);
    expect(clampedLow.webpQuality).toBe(70);

    const clampedHigh = normalizeConfig({ optimizeSavedImagesWebp: true, webpQuality: 150 });
    expect(clampedHigh.webpQuality).toBe(100);
  });
});
