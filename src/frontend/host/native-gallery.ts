/**
 * Optional same-origin helpers for exporting Lumiglyphics artwork to the active
 * Lumiverse character/persona avatar (with a 1:1 square cropper) and native
 * Lumiverse character gallery.
 *
 * All routes are feature-detected at call time via HTTP status and return clear
 * user-facing errors when a host version does not expose those endpoints.
 */

export interface SquareCropRect {
  x: number;
  y: number;
  size: number;
}

export interface GalleryLinkResult {
  linked: boolean;
  alreadyPresent: boolean;
}

export type HostAvatarTargetKind = 'character' | 'persona';

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function extensionForMime(mime: string): string {
  const normalized = String(mime || '').toLowerCase();
  if (normalized === 'image/jpeg' || normalized === 'image/jpg') return 'jpg';
  if (normalized === 'image/webp') return 'webp';
  if (normalized === 'image/gif') return 'gif';
  if (normalized === 'image/png') return 'png';
  const sub = normalized.split('/')[1]?.replace(/[^a-z0-9]/g, '');
  return sub || 'png';
}

async function assertOkResponse(response: Response, fallback: string): Promise<void> {
  if (response.ok) return;
  let message = fallback;
  try {
    const body = (await response.json()) as { error?: unknown; message?: unknown } | null;
    const candidate = typeof body?.error === 'string'
      ? body.error
      : typeof body?.message === 'string'
        ? body.message
        : '';
    if (candidate.trim()) message = candidate.trim();
  } catch {
    // Non-JSON error body; keep fallback message.
  }
  if (response.status === 404 && message === fallback) {
    message = `${fallback} (endpoint unavailable in this Lumiverse version)`;
  }
  throw new Error(message);
}

/**
 * Computes a bounds-safe 1:1 square crop rectangle inside `(width, height)`.
 * `zoom` >= 1 zooms inward; `x` and `y` span `[-1, 1]` from left/top to right/bottom.
 */
export function computeSquareCropRect(
  width: number,
  height: number,
  zoom: number,
  x: number,
  y: number,
): SquareCropRect {
  const safeW = Math.max(1, Number.isFinite(width) ? width : 1);
  const safeH = Math.max(1, Number.isFinite(height) ? height : 1);
  const safeZoom = Math.max(1, Number.isFinite(zoom) ? zoom : 1);
  const size = Math.min(safeW, safeH) / safeZoom;
  const maxX = Math.max(0, safeW - size);
  const maxY = Math.max(0, safeH - size);
  const normX = (clamp(x, -1, 1) + 1) / 2;
  const normY = (clamp(y, -1, 1) + 1) / 2;
  return {
    x: clamp(maxX * normX, 0, maxX),
    y: clamp(maxY * normY, 0, maxY),
    size,
  };
}

/** Fetches a saved Lumiverse image blob by ID using same-origin credentials. */
export async function fetchImageBlobById(
  imageId: string,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<Blob> {
  const id = String(imageId ?? '').trim();
  if (!id) throw new Error('No saved image ID is available for this picture.');
  const response = await fetcher(`/api/v1/images/${encodeURIComponent(id)}`, {
    credentials: 'same-origin',
    ...(signal ? { signal } : {}),
  });
  await assertOkResponse(response, 'Could not load the saved artwork from Lumiverse.');
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) {
    throw new Error('The saved Lumiverse asset is not an image.');
  }
  return blob;
}

/**
 * Uploads both the 1:1 cropped PNG (`avatar`) and the untouched source image
 * (`original_avatar`) to Lumiverse's character or persona avatar endpoint.
 */
export async function uploadLumiverseAvatar(
  kind: HostAvatarTargetKind,
  id: string,
  crop: Blob,
  original: Blob,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<void> {
  const targetId = String(id ?? '').trim();
  if ((kind !== 'character' && kind !== 'persona') || !targetId) {
    throw new Error('No active Lumiverse character or persona is selected.');
  }
  if (!crop.type.startsWith('image/') || !original.type.startsWith('image/')) {
    throw new Error('Choose a valid image before uploading an avatar.');
  }
  const form = new FormData();
  form.append('avatar', crop, 'lumiglyphics-avatar.png');
  form.append('original_avatar', original, `lumiglyphics-original.${extensionForMime(original.type)}`);
  const segment = kind === 'character' ? 'characters' : 'personas';
  const response = await fetcher(`/api/v1/${segment}/${encodeURIComponent(targetId)}/avatar`, {
    method: 'POST',
    credentials: 'same-origin',
    body: form,
    ...(signal ? { signal } : {}),
  });
  await assertOkResponse(response, `Lumiverse could not update the ${kind} avatar.`);
}

/**
 * Idempotently links a saved image ID to a character's native Lumiverse gallery.
 * Reads the existing gallery first to avoid duplicate links.
 */
export async function linkImageToLumiverseGallery(
  characterId: string,
  imageId: string,
  options?: { fetcher?: typeof fetch; signal?: AbortSignal },
): Promise<GalleryLinkResult> {
  const targetId = String(characterId ?? '').trim();
  const targetImage = String(imageId ?? '').trim();
  if (!targetId) throw new Error('No active Lumiverse character is bound to this chat.');
  if (!targetImage) throw new Error('No saved image ID is available to link.');
  const fetcher = options?.fetcher ?? fetch;
  const signal = options?.signal;
  const base = `/api/v1/characters/${encodeURIComponent(targetId)}`;

  const existing = await fetcher(`${base}/gallery`, {
    credentials: 'same-origin',
    ...(signal ? { signal } : {}),
  });
  await assertOkResponse(existing, 'Character galleries are unavailable in this Lumiverse host.');
  const items: unknown = await existing.json();
  if (!Array.isArray(items)) {
    throw new Error('Lumiverse returned an unexpected gallery response.');
  }
  const alreadyLinked = items.some(
    (entry) =>
      entry !== null &&
      typeof entry === 'object' &&
      String((entry as { image_id?: unknown }).image_id ?? '') === targetImage,
  );
  if (alreadyLinked) {
    return { linked: true, alreadyPresent: true };
  }

  const response = await fetcher(`${base}/gallery/link`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image_id: targetImage }),
    ...(signal ? { signal } : {}),
  });
  await assertOkResponse(response, 'Lumiverse could not save this artwork to the gallery.');
  return { linked: true, alreadyPresent: false };
}

/** Extracts a Lumiverse `/api/v1/images/:id` identifier from a URL when present. */
export function extractLumiverseImageId(value?: string | null): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const match = /\/api\/v1\/images\/([^/?#]+)/.exec(raw);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

const CROP_DIALOG_STYLE = `
  dialog.lg-avatar-crop {
    box-sizing: border-box;
    width: min(440px, calc(100vw - 24px));
    max-width: 100%;
    padding: 0;
    border: 1px solid var(--vn-shell-border, rgba(255,255,255,0.2));
    border-radius: 14px;
    background: var(--vn-shell-bg, #101420);
    color: var(--vn-shell-ink, #f1f5f9);
    box-shadow: 0 24px 64px rgba(0,0,0,0.55);
    font-family: inherit;
    overflow: hidden;
  }
  dialog.lg-avatar-crop::backdrop {
    background: rgba(5, 8, 16, 0.72);
    backdrop-filter: blur(4px);
  }
  .lg-crop-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--vn-shell-border, rgba(255,255,255,0.14));
  }
  .lg-crop-head h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 700;
  }
  .lg-crop-head p {
    margin: 2px 0 0;
    font-size: 11px;
    opacity: 0.76;
  }
  .lg-crop-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px;
  }
  .lg-crop-canvas-wrap {
    display: flex;
    justify-content: center;
    align-items: center;
  }
  .lg-crop-canvas {
    width: min(260px, 68vw);
    height: min(260px, 68vw);
    border-radius: 12px;
    border: 1px solid var(--vn-shell-border, rgba(255,255,255,0.25));
    background: #090c14;
    cursor: grab;
    touch-action: none;
    display: block;
  }
  .lg-crop-canvas:active { cursor: grabbing; }
  .lg-crop-sliders {
    display: grid;
    gap: 8px;
  }
  .lg-crop-sliders label {
    display: grid;
    grid-template-columns: 78px 1fr;
    align-items: center;
    gap: 8px;
    font-size: 12px;
  }
  .lg-crop-sliders input[type="range"] {
    width: 100%;
    min-height: 28px;
  }
  .lg-crop-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 12px 14px;
    border-top: 1px solid var(--vn-shell-border, rgba(255,255,255,0.14));
  }
  .lg-crop-btn {
    min-height: 40px;
    padding: 0 14px;
    border-radius: 9px;
    border: 1px solid var(--vn-shell-border, rgba(255,255,255,0.22));
    background: var(--vn-shell-field, rgba(255,255,255,0.06));
    color: inherit;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
  .lg-crop-btn-primary {
    border-color: var(--vn-chrome-accent, var(--accent, #7c9cff));
    background: var(--vn-chrome-accent, var(--accent, #7c9cff));
    color: var(--vn-chrome-button-ink, #0b1020);
  }
  .lg-crop-btn:focus-visible {
    outline: 2px solid var(--vn-chrome-accent, #7c9cff);
    outline-offset: 2px;
  }
  .lg-crop-close {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 1px solid var(--vn-shell-border, rgba(255,255,255,0.2));
    background: transparent;
    color: inherit;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
  }
`;

/**
 * Opens a native `<dialog>` 1:1 square avatar cropper rendered at 512×512 PNG.
 * Supports touch/mouse drag-to-pan, zoom/horizontal/vertical sliders, and Escape.
 */
export function openSquareAvatarCropDialog(
  root: ShadowRoot | HTMLElement,
  original: Blob,
  options: { kind: HostAvatarTargetKind; title?: string; signal?: AbortSignal },
): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'lg-avatar-crop';
    dialog.setAttribute('aria-labelledby', 'lg-avatar-crop-title');
    dialog.innerHTML = `
      <style>${CROP_DIALOG_STYLE}</style>
      <header class="lg-crop-head">
        <div>
          <h2 id="lg-avatar-crop-title"></h2>
          <p>Drag the preview or adjust sliders to frame a square ${options.kind} avatar.</p>
        </div>
        <button type="button" class="lg-crop-close" data-crop-cancel aria-label="Close crop dialog">&#215;</button>
      </header>
      <div class="lg-crop-body">
        <div class="lg-crop-canvas-wrap">
          <canvas class="lg-crop-canvas" width="512" height="512" data-crop-canvas aria-label="Square avatar crop preview"></canvas>
        </div>
        <div class="lg-crop-sliders">
          <label>Zoom <input type="range" min="1" max="3" step="0.01" value="1" data-crop-zoom aria-label="Zoom"></label>
          <label>Horizontal <input type="range" min="-1" max="1" step="0.01" value="0" data-crop-x aria-label="Horizontal position"></label>
          <label>Vertical <input type="range" min="-1" max="1" step="0.01" value="-0.35" data-crop-y aria-label="Vertical position"></label>
        </div>
      </div>
      <footer class="lg-crop-actions">
        <button type="button" class="lg-crop-btn" data-crop-cancel>Cancel</button>
        <button type="button" class="lg-crop-btn lg-crop-btn-primary" data-crop-save>Use avatar</button>
      </footer>
    `;

    const titleEl = dialog.querySelector<HTMLElement>('#lg-avatar-crop-title');
    if (titleEl) titleEl.textContent = options.title || `Set Lumiverse ${options.kind} avatar`;

    const canvas = dialog.querySelector<HTMLCanvasElement>('[data-crop-canvas]')!;
    const zoomInput = dialog.querySelector<HTMLInputElement>('[data-crop-zoom]')!;
    const xInput = dialog.querySelector<HTMLInputElement>('[data-crop-x]')!;
    const yInput = dialog.querySelector<HTMLInputElement>('[data-crop-y]')!;
    const saveBtn = dialog.querySelector<HTMLButtonElement>('[data-crop-save]')!;

    const objectUrl = URL.createObjectURL(original);
    const img = new Image();
    img.decoding = 'async';

    let settled = false;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const cleanup = () => {
      options.signal?.removeEventListener('abort', onAbort);
      URL.revokeObjectURL(objectUrl);
      if (dialog.open) {
        try { dialog.close(); } catch { /* ignore */ }
      }
      dialog.remove();
    };

    const finishNull = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(null);
    };

    const finishError = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onAbort = () => finishNull();
    options.signal?.addEventListener('abort', onAbort, { once: true });

    const draw = () => {
      const ctx2d = canvas.getContext('2d');
      if (!ctx2d || !img.naturalWidth || !img.naturalHeight) return;
      const rect = computeSquareCropRect(
        img.naturalWidth,
        img.naturalHeight,
        Number(zoomInput.value),
        Number(xInput.value),
        Number(yInput.value),
      );
      ctx2d.clearRect(0, 0, canvas.width, canvas.height);
      ctx2d.drawImage(img, rect.x, rect.y, rect.size, rect.size, 0, 0, canvas.width, canvas.height);
    };

    img.onload = () => draw();
    img.onerror = () => finishError(new Error('Could not decode the selected image for cropping.'));
    img.src = objectUrl;

    for (const input of [zoomInput, xInput, yInput]) {
      input.addEventListener('input', draw);
    }

    canvas.addEventListener('pointerdown', (event) => {
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      try { canvas.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      const sensitivity = 0.01 / Math.max(1, Number(zoomInput.value) * 0.5);
      xInput.value = String(clamp(Number(xInput.value) - dx * sensitivity, -1, 1));
      yInput.value = String(clamp(Number(yInput.value) - dy * sensitivity, -1, 1));
      draw();
    });
    const stopDrag = (event: PointerEvent) => {
      dragging = false;
      try { canvas.releasePointerCapture(event.pointerId); } catch { /* ignore */ }
    };
    canvas.addEventListener('pointerup', stopDrag);
    canvas.addEventListener('pointercancel', stopDrag);

    dialog.querySelectorAll<HTMLButtonElement>('[data-crop-cancel]').forEach((btn) => {
      btn.addEventListener('click', finishNull);
    });
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      finishNull();
    });

    saveBtn.addEventListener('click', () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      saveBtn.disabled = true;
      draw();
      canvas.toBlob((blob) => {
        if (settled) return;
        if (!blob) {
          finishError(new Error('Could not export the cropped avatar PNG.'));
          return;
        }
        settled = true;
        cleanup();
        resolve(blob);
      }, 'image/png');
    });

    root.append(dialog);
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    saveBtn.focus();
  });
}
