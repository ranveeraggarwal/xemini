import { zipSync, type Zippable } from 'fflate';
import { domToBlob } from 'modern-screenshot';

export type ExportQuality = 2 | 3;

export interface RenderSlideOptions {
  pixelRatio?: ExportQuality;
  backgroundColor?: string;
}

function ensurePngFilename(filename: string): string {
  const trimmed = filename.trim() || 'slide.png';
  return trimmed.toLowerCase().endsWith('.png') ? trimmed : `${trimmed}.png`;
}

function sanitizeSlug(slug: string): string {
  const cleaned = slug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'xemini';
}

export async function renderSlideToBlob(
  element: HTMLElement,
  options?: RenderSlideOptions,
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const scale: ExportQuality = options?.pixelRatio === 3 ? 3 : 2;
  const blob = await domToBlob(element, {
    scale,
    backgroundColor: options?.backgroundColor ?? null,
    type: 'image/png',
  });

  if (!blob) {
    throw new Error('Failed to render slide to PNG blob.');
  }

  return blob;
}

export async function renderSlideToFile(
  element: HTMLElement,
  filename: string,
  options?: RenderSlideOptions,
): Promise<File> {
  const blob = await renderSlideToBlob(element, options);
  return new File([blob], ensurePngFilename(filename), { type: 'image/png' });
}

export async function copySlideToClipboard(
  element: HTMLElement,
  options?: RenderSlideOptions,
): Promise<void> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    throw new Error('Clipboard image copy is not available in this browser.');
  }

  // Lazy Promise inside ClipboardItem preserves user gesture activation in Safari/WebKit
  const item = new ClipboardItem({
    'image/png': renderSlideToBlob(element, options),
  });

  await navigator.clipboard.write([item]);
}

export function downloadBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('Browser download APIs are not available.');
  }

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}

export async function downloadSingleSlide(
  element: HTMLElement,
  filename: string,
  options?: RenderSlideOptions,
): Promise<void> {
  const blob = await renderSlideToBlob(element, options);
  downloadBlob(blob, ensurePngFilename(filename));
}

export async function downloadCarouselZip(
  elements: HTMLElement[],
  slug: string,
  options?: RenderSlideOptions & {
    onProgress?: (done: number, total: number) => void;
  },
): Promise<void> {
  if (elements.length === 0) {
    throw new Error('No slide elements provided for ZIP export.');
  }

  const cleanSlug = sanitizeSlug(slug);
  const entries: Zippable = {};
  const total = elements.length;

  for (let i = 0; i < total; i += 1) {
    const blob = await renderSlideToBlob(elements[i], options);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const prefix = String(i + 1).padStart(2, '0');
    entries[`${prefix}-${cleanSlug}.png`] = bytes;
    options?.onProgress?.(i + 1, total);
  }

  const zipped = zipSync(entries, { level: 0 });
  const normalizedBuffer = zipped.slice().buffer;
  const zipBlob = new Blob([normalizedBuffer], { type: 'application/zip' });
  downloadBlob(zipBlob, `${cleanSlug}-slides.zip`);
}

export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  ) {
    return true;
  }
  return false;
}

export function canNativeShareFiles(files?: File[]): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function' ||
    typeof File === 'undefined'
  ) {
    return false;
  }

  try {
    const probeFiles =
      files && files.length > 0
        ? files
        : [new File([new Uint8Array(1)], 'slide.png', { type: 'image/png' })];
    return navigator.canShare({ files: probeFiles });
  } catch {
    return false;
  }
}

export async function shareFilesNatively(
  files: File[],
  options?: { title?: string; text?: string; url?: string },
): Promise<'shared' | 'cancelled'> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function'
  ) {
    throw new Error('Native file sharing is not supported in this browser.');
  }

  // Prefer files-only payload when no text/url is supplied, because Android X &
  // Threads share targets handle pure image ACTION_SEND / ACTION_SEND_MULTIPLE
  // intents much more reliably without extra title metadata.
  const payload: ShareData = { files };
  if (options?.text) payload.text = options.text;
  if (options?.url) payload.url = options.url;
  if (options?.title && (options?.text || options?.url)) {
    payload.title = options.title;
  }

  if (
    typeof navigator.canShare === 'function' &&
    !navigator.canShare(payload)
  ) {
    throw new Error('This browser cannot share the generated PNG files.');
  }

  try {
    await navigator.share(payload);
    return 'shared';
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      return 'cancelled';
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      (error as { name?: unknown }).name === 'AbortError'
    ) {
      return 'cancelled';
    }
    throw error;
  }
}
