import { describe, expect, test } from 'bun:test';
import {
  computeSquareCropRect,
  extractLumiverseImageId,
  fetchImageBlobById,
  linkImageToLumiverseGallery,
  uploadLumiverseAvatar,
} from './native-gallery.js';

describe('computeSquareCropRect', () => {
  test('centers a full-height square on landscape images by default', () => {
    const rect = computeSquareCropRect(1600, 900, 1, 0, 0);
    expect(rect.size).toBe(900);
    expect(rect.x).toBe(350);
    expect(rect.y).toBe(0);
  });

  test('clamps extreme offsets and zoom values within image bounds', () => {
    const rect = computeSquareCropRect(800, 1200, 2, -5, 5);
    expect(rect.size).toBe(400);
    expect(rect.x).toBe(0);
    expect(rect.y).toBe(800);
  });

  test('guards against zoom below 1 and non-finite inputs', () => {
    const rect = computeSquareCropRect(1000, 1000, 0.25, Number.NaN, Number.POSITIVE_INFINITY);
    expect(rect.size).toBe(1000);
    expect(rect.x).toBe(0);
    expect(rect.y).toBe(0);
  });
});

describe('extractLumiverseImageId', () => {
  test('extracts and decodes image IDs from same-origin API URLs', () => {
    expect(extractLumiverseImageId('/api/v1/images/img%20123?size=lg')).toBe('img 123');
    expect(extractLumiverseImageId('https://example.com/static/art.png')).toBeNull();
    expect(extractLumiverseImageId('')).toBeNull();
  });
});

describe('fetchImageBlobById', () => {
  test('returns image blob with same-origin credentials', async () => {
    let seenUrl = '';
    let seenCreds: RequestCredentials | undefined;
    const fakeFetch: typeof fetch = (async (input, init) => {
      seenUrl = String(input);
      seenCreds = init?.credentials;
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      });
    }) as typeof fetch;

    const blob = await fetchImageBlobById('abc-123', fakeFetch);
    expect(seenUrl).toBe('/api/v1/images/abc-123');
    expect(seenCreds).toBe('same-origin');
    expect(blob.type).toBe('image/png');
  });

  test('rejects non-image payloads clearly', async () => {
    const fakeFetch = (async () =>
      new Response('not an image', {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      })) as unknown as typeof fetch;
    await expect(fetchImageBlobById('abc', fakeFetch)).rejects.toThrow('not an image');
  });
});

describe('uploadLumiverseAvatar', () => {
  test('sends both cropped avatar and original_avatar via FormData', async () => {
    let seenUrl = '';
    let seenMethod = '';
    let seenBody: FormData | undefined;
    const fakeFetch: typeof fetch = (async (input, init) => {
      seenUrl = String(input);
      seenMethod = String(init?.method);
      seenBody = init?.body as FormData;
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;

    const crop = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    const original = new Blob([new Uint8Array([4, 5, 6])], { type: 'image/jpeg' });
    await uploadLumiverseAvatar('character', 'char/42', crop, original, fakeFetch);

    expect(seenUrl).toBe('/api/v1/characters/char%2F42/avatar');
    expect(seenMethod).toBe('POST');
    expect(seenBody).toBeInstanceOf(FormData);
    expect(seenBody?.get('avatar')).toBeTruthy();
    expect(seenBody?.get('original_avatar')).toBeTruthy();
  });

  test('surfaces HTTP 404 host errors cleanly', async () => {
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ error: 'Not supported on this host' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch;

    const blob = new Blob([new Uint8Array([1])], { type: 'image/png' });
    await expect(uploadLumiverseAvatar('persona', 'p1', blob, blob, fakeFetch)).rejects.toThrow(
      'Not supported on this host',
    );
  });
});

describe('linkImageToLumiverseGallery', () => {
  test('skips POST when image is already linked (idempotent)', async () => {
    const calls: string[] = [];
    const fakeFetch: typeof fetch = (async (input, init) => {
      calls.push(`${init?.method ?? 'GET'} ${String(input)}`);
      return new Response(JSON.stringify([{ image_id: 'img-1' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const result = await linkImageToLumiverseGallery('char-1', 'img-1', { fetcher: fakeFetch });
    expect(result).toEqual({ linked: true, alreadyPresent: true });
    expect(calls).toEqual(['GET /api/v1/characters/char-1/gallery']);
  });

  test('posts image_id when not yet linked', async () => {
    const calls: Array<{ method: string; url: string; body?: string }> = [];
    const fakeFetch: typeof fetch = (async (input, init) => {
      calls.push({
        method: String(init?.method ?? 'GET'),
        url: String(input),
        ...(typeof init?.body === 'string' ? { body: init.body } : {}),
      });
      if (!init?.method || init.method === 'GET') {
        return new Response(JSON.stringify([{ image_id: 'other' }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const result = await linkImageToLumiverseGallery('char-1', 'img-2', { fetcher: fakeFetch });
    expect(result).toEqual({ linked: true, alreadyPresent: false });
    expect(calls).toEqual([
      { method: 'GET', url: '/api/v1/characters/char-1/gallery' },
      {
        method: 'POST',
        url: '/api/v1/characters/char-1/gallery/link',
        body: JSON.stringify({ image_id: 'img-2' }),
      },
    ]);
  });

  test('handles HTTP 403/404 gracefully', async () => {
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch;

    await expect(linkImageToLumiverseGallery('char-1', 'img-9', { fetcher: fakeFetch })).rejects.toThrow(
      'Forbidden',
    );
  });
});
