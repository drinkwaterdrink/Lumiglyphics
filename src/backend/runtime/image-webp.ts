import type { SpindleAPI } from 'lumiverse-spindle-types';
import type { VisualNovelConfig } from '../../config.js';

export const DEFAULT_WEBP_QUALITY = 92;
export const MIN_WEBP_QUALITY = 70;
export const MAX_WEBP_QUALITY = 100;

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export function normalizeWebpQuality(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_WEBP_QUALITY;
  return Math.max(MIN_WEBP_QUALITY, Math.min(MAX_WEBP_QUALITY, Math.round(value)));
}

export function isPngBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PNG_MAGIC.length) return false;
  for (let i = 0; i < PNG_MAGIC.length; i += 1) {
    if (bytes[i] !== PNG_MAGIC[i]) return false;
  }
  return true;
}

type ImageHostWithOptionalBinary = {
  readBinary?: (imageId: string) => Promise<Uint8Array>;
  upload?: (payload: {
    data: Uint8Array;
    mimeType?: string;
    filename?: string;
  }) => Promise<{ imageId?: string; id?: string }>;
};

export type WebpEncoder = (bytes: Uint8Array, quality: number) => Promise<Uint8Array | null>;

async function defaultEncodeWebp(bytes: Uint8Array, quality: number): Promise<Uint8Array | null> {
  const g = globalThis as {
    createImageBitmap?: (blob: Blob) => Promise<{ width: number; height: number; close?: () => void }>;
    OffscreenCanvas?: new (width: number, height: number) => {
      getContext: (type: '2d') => { drawImage: (img: unknown, x: number, y: number) => void } | null;
      convertToBlob?: (opts: { type: string; quality: number }) => Promise<Blob>;
    };
  };
  if (typeof g.createImageBitmap !== 'function' || typeof g.OffscreenCanvas !== 'function') {
    return null;
  }
  const sourceBlob = new Blob([bytes as unknown as BlobPart], { type: 'image/png' });
  const bitmap = await g.createImageBitmap(sourceBlob);
  try {
    const canvas = new g.OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.convertToBlob !== 'function') return null;
    ctx.drawImage(bitmap, 0, 0);
    const webpBlob = await canvas.convertToBlob({
      type: 'image/webp',
      quality: normalizeWebpQuality(quality) / 100,
    });
    if (webpBlob.type !== 'image/webp' || webpBlob.size <= 0) return null;
    return new Uint8Array(await webpBlob.arrayBuffer());
  } finally {
    bitmap.close?.();
  }
}

export interface WebpOptimizeOptions {
  signal?: AbortSignal;
  encodeWebp?: WebpEncoder;
}

/**
 * Opt-in post-save PNG -> WebP converter.
 * Strictly preserves the original imageId whenever the setting is off, the
 * file is not a PNG, the host lacks `readBinary`/`upload`, the runtime cannot
 * encode WebP, or the encoded WebP is not strictly smaller than the original.
 */
export async function maybeOptimizeSavedImageWebp(
  spindle: SpindleAPI,
  imageId: string,
  config: Pick<VisualNovelConfig, 'optimizeSavedImagesWebp' | 'webpQuality'>,
  options?: WebpOptimizeOptions,
): Promise<string> {
  if (!config.optimizeSavedImagesWebp || !imageId || options?.signal?.aborted) {
    return imageId;
  }
  const imagesApi = (spindle as unknown as { images?: ImageHostWithOptionalBinary }).images;
  if (typeof imagesApi?.readBinary !== 'function' || typeof imagesApi?.upload !== 'function') {
    return imageId;
  }
  try {
    const original = await imagesApi.readBinary(imageId);
    if (!original || !isPngBytes(original) || options?.signal?.aborted) {
      return imageId;
    }
    const encoder = options?.encodeWebp ?? defaultEncodeWebp;
    const quality = normalizeWebpQuality(config.webpQuality);
    const encoded = await encoder(original, quality);
    if (!encoded || encoded.byteLength <= 0 || encoded.byteLength >= original.byteLength) {
      return imageId;
    }
    if (options?.signal?.aborted) {
      return imageId;
    }
    const uploaded = await imagesApi.upload({
      data: encoded,
      mimeType: 'image/webp',
      filename: `${imageId}.webp`,
    });
    const nextId = typeof uploaded?.imageId === 'string' && uploaded.imageId.trim()
      ? uploaded.imageId.trim()
      : typeof uploaded?.id === 'string' && uploaded.id.trim()
        ? uploaded.id.trim()
        : '';
    return nextId || imageId;
  } catch {
    return imageId;
  }
}
