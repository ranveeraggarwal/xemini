import { NextResponse } from 'next/server';

import { GeminiParseError } from '@/lib/gemini/types';

const MAX_URL_LENGTH = 2048;
const MAX_REDIRECTS = 2;
const IMAGE_TIMEOUT_MS = 8000;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB

const ALLOWED_IMAGE_HOST_RE =
  /^([a-z0-9-]+\.)*(googleusercontent\.com|gstatic\.com)$/i;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function validateImageProxyUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed || rawUrl.length > MAX_URL_LENGTH) {
    throw new GeminiParseError('INVALID_URL', 'Invalid image URL.', 400);
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new GeminiParseError('INVALID_URL', 'Invalid image URL.', 400);
  }

  if (url.protocol !== 'https:') {
    throw new GeminiParseError(
      'INVALID_URL',
      'Only HTTPS image URLs are allowed.',
      400
    );
  }

  if (url.username || url.password) {
    throw new GeminiParseError(
      'INVALID_URL',
      'Credentials in image URL are not allowed.',
      400
    );
  }

  if (url.port !== '' && url.port !== '443') {
    throw new GeminiParseError(
      'INVALID_URL',
      'Non-standard ports are not allowed.',
      400
    );
  }

  const hostname = url.hostname.toLowerCase();
  if (
    !hostname ||
    hostname.startsWith('[') ||
    IPV4_RE.test(hostname) ||
    !ALLOWED_IMAGE_HOST_RE.test(hostname)
  ) {
    throw new GeminiParseError(
      'INVALID_URL',
      'Image host is not allowlisted.',
      400
    );
  }

  return url;
}

async function safeCancelBody(res: Response): Promise<void> {
  try {
    await res.body?.cancel();
  } catch {
    // Ignore stream cancel failures
  }
}

function createAbortError(): Error {
  const error = new Error('The operation was aborted');
  error.name = 'AbortError';
  return error;
}

async function readResponseBytesWithLimit(
  res: Response,
  maxBytes: number,
  signal?: AbortSignal
): Promise<Uint8Array | null> {
  if (signal?.aborted) {
    await safeCancelBody(res);
    throw createAbortError();
  }

  if (!res.body) {
    let onAbort: (() => void) | undefined;
    const abortPromise = signal
      ? new Promise<never>((_resolve, reject) => {
          onAbort = () => reject(createAbortError());
          signal.addEventListener('abort', onAbort, { once: true });
        })
      : null;

    try {
      const arrayBuf = abortPromise
        ? await Promise.race([res.arrayBuffer(), abortPromise])
        : await res.arrayBuffer();
      const buf = new Uint8Array(arrayBuf);
      return buf.byteLength > maxBytes ? null : buf;
    } finally {
      if (signal && onAbort) {
        signal.removeEventListener('abort', onAbort);
      }
    }
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let aborted = false;

  const onAbort = () => {
    aborted = true;
    void reader.cancel().catch(() => {});
  };

  if (signal) {
    signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    while (true) {
      if (signal?.aborted || aborted) {
        throw createAbortError();
      }

      const { done, value } = await reader.read();
      if (signal?.aborted || aborted) {
        throw createAbortError();
      }
      if (done) {
        break;
      }
      if (!value || value.byteLength === 0) {
        continue;
      }
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (signal?.aborted || aborted) {
      throw createAbortError();
    }
    throw error;
  } finally {
    if (signal) {
      signal.removeEventListener('abort', onAbort);
    }
    try {
      reader.releaseLock();
    } catch {
      // Ignore if lock was already released or stream errored
    }
  }

  const result = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

export async function GET(request: Request): Promise<Response> {
  let rawUrl: string | null = null;
  try {
    rawUrl = new URL(request.url).searchParams.get('url');
  } catch {
    return NextResponse.json(
      { error: 'Invalid request URL.', code: 'INVALID_URL' },
      { status: 400 }
    );
  }

  if (
    typeof rawUrl !== 'string' ||
    !rawUrl.trim() ||
    rawUrl.length > MAX_URL_LENGTH
  ) {
    return NextResponse.json(
      { error: 'Missing or invalid url query parameter.', code: 'INVALID_URL' },
      { status: 400 }
    );
  }

  let currentUrl: URL;
  try {
    currentUrl = validateImageProxyUrl(rawUrl);
  } catch (error) {
    const message =
      error instanceof GeminiParseError ? error.message : 'Invalid image URL.';
    return NextResponse.json(
      { error: message, code: 'INVALID_URL' },
      { status: 400 }
    );
  }

  const deadline = Date.now() + IMAGE_TIMEOUT_MS;
  let upstreamRes: Response | null = null;
  let activeController: AbortController | null = null;
  let activeTimer: ReturnType<typeof setTimeout> | null = null;

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) {
        return NextResponse.json(
          { error: 'Timed out while fetching image.', code: 'TIMEOUT' },
          { status: 504 }
        );
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), remainingMs);
      activeController = controller;
      activeTimer = timer;

      let res: Response;
      try {
        res = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; Xemini/1.0)',
          },
        });
      } catch (error) {
        clearTimeout(timer);
        activeTimer = null;
        if (
          (error instanceof Error && error.name === 'AbortError') ||
          controller.signal.aborted
        ) {
          return NextResponse.json(
            { error: 'Timed out while fetching image.', code: 'TIMEOUT' },
            { status: 504 }
          );
        }
        return NextResponse.json(
          { error: 'Failed to fetch upstream image.', code: 'UPSTREAM_ERROR' },
          { status: 502 }
        );
      }

      if (res.status >= 300 && res.status < 400) {
        clearTimeout(timer);
        activeTimer = null;
        await safeCancelBody(res);

        if (hop >= MAX_REDIRECTS) {
          return NextResponse.json(
            {
              error: 'Too many redirects from upstream image host.',
              code: 'UPSTREAM_ERROR',
            },
            { status: 502 }
          );
        }

        const location = res.headers.get('location');
        if (!location) {
          return NextResponse.json(
            {
              error: 'Upstream image host returned an empty redirect.',
              code: 'UPSTREAM_ERROR',
            },
            { status: 502 }
          );
        }

        try {
          const resolved = new URL(location, currentUrl).toString();
          currentUrl = validateImageProxyUrl(resolved);
        } catch (error) {
          const message =
            error instanceof GeminiParseError
              ? error.message
              : 'Redirected image URL is not allowed.';
          return NextResponse.json(
            { error: message, code: 'INVALID_URL' },
            { status: 400 }
          );
        }

        continue;
      }

      upstreamRes = res;
      break;
    }

    if (!upstreamRes || !activeController) {
      return NextResponse.json(
        { error: 'Failed to fetch upstream image.', code: 'UPSTREAM_ERROR' },
        { status: 502 }
      );
    }

    if (upstreamRes.status === 404 || upstreamRes.status === 410) {
      await safeCancelBody(upstreamRes);
      return NextResponse.json(
        { error: 'Image not found.', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    if (!upstreamRes.ok) {
      await safeCancelBody(upstreamRes);
      return NextResponse.json(
        {
          error: `Upstream image host returned HTTP ${upstreamRes.status}.`,
          code: 'UPSTREAM_ERROR',
        },
        { status: 502 }
      );
    }

    const rawContentType = upstreamRes.headers.get('content-type') ?? '';
    const mimeType = rawContentType.split(';')[0]?.trim().toLowerCase() ?? '';
    if (!mimeType.startsWith('image/')) {
      await safeCancelBody(upstreamRes);
      return NextResponse.json(
        {
          error: 'Upstream resource is not an image.',
          code: 'UPSTREAM_ERROR',
        },
        { status: 415 }
      );
    }

    const contentLengthHeader = upstreamRes.headers.get('content-length');
    if (contentLengthHeader) {
      const parsedLength = Number(contentLengthHeader);
      if (Number.isFinite(parsedLength) && parsedLength > MAX_IMAGE_BYTES) {
        await safeCancelBody(upstreamRes);
        return NextResponse.json(
          {
            error: 'Image exceeds the 10MB size limit.',
            code: 'UPSTREAM_ERROR',
          },
          { status: 413 }
        );
      }
    }

    let bytes: Uint8Array | null;
    try {
      bytes = await readResponseBytesWithLimit(
        upstreamRes,
        MAX_IMAGE_BYTES,
        activeController.signal
      );
    } catch (error) {
      if (
        (error instanceof Error && error.name === 'AbortError') ||
        activeController.signal.aborted
      ) {
        return NextResponse.json(
          { error: 'Timed out while fetching image.', code: 'TIMEOUT' },
          { status: 504 }
        );
      }
      return NextResponse.json(
        { error: 'Failed to fetch upstream image.', code: 'UPSTREAM_ERROR' },
        { status: 502 }
      );
    }

    if (bytes === null) {
      return NextResponse.json(
        {
          error: 'Image exceeds the 10MB size limit.',
          code: 'UPSTREAM_ERROR',
        },
        { status: 413 }
      );
    }

    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': rawContentType || mimeType,
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
      },
    });
  } finally {
    if (activeTimer !== null) {
      clearTimeout(activeTimer);
    }
  }
}
