import { GeminiParseError } from './types';

const MAX_REDIRECTS = 4;
const DEFAULT_TIMEOUT_MS = 8000;

const DANGEROUS_SCHEME_RE =
  /(?:^|[\s(\[{'"<])(?:javascript|data|file|vbscript|about|blob|ftp):/i;
const EXPLICIT_SCHEME_RE = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//;
const NON_HTTP_COLON_SCHEME_RE = /^([a-zA-Z][a-zA-Z0-9+.-]*):(?!\d+(?:\/|$))/;
const HTTP_URL_RE = /https?:\/\/[^\s<>'"]+/i;
const SCHEMELESS_URL_RE =
  /(?:^|[\s(\[{'"<])((?:[^\s/@]+@)?(?:localhost|(?:\d{1,3}\.){3}\d{1,3}|(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,63})(?::\d{1,5})?(?:\/[^\s<>'"]*)?)/;

const SHARE_GEMINI_PATH_RE = /^\/[a-zA-Z0-9_-]{2,128}\/?$/;
const GEMINI_SHARE_PATH_RE =
  /^\/(?:social_preview\/)?share\/([a-zA-Z0-9_-]{8,128})\/?$/;
const G_CO_SHARE_PATH_RE =
  /^\/(?:gemini|bard)\/share\/([a-zA-Z0-9_-]{2,128})\/?$/;

const INVALID_URL_MESSAGE = 'Please enter a valid public Gemini share URL.';

function stripSurroundingPunctuation(value: string): string {
  return value
    .replace(/^[(\[{'"<]+/g, '')
    .replace(/[.,!?;:)\]}'">]+$/g, '');
}

/**
 * Extracts the first HTTP(S) or schemeless URL candidate from raw pasted text,
 * rejecting dangerous or non-HTTP(S) URI schemes.
 */
export function extractCandidateUrl(rawInput: string): string | null {
  if (typeof rawInput !== 'string') {
    return null;
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return null;
  }

  const httpMatch = trimmed.match(HTTP_URL_RE);
  const dangerousMatch = trimmed.match(DANGEROUS_SCHEME_RE);
  if (
    dangerousMatch &&
    (!httpMatch || (dangerousMatch.index ?? 0) <= (httpMatch.index ?? 0))
  ) {
    return null;
  }

  const explicitScheme = trimmed.match(EXPLICIT_SCHEME_RE);
  if (explicitScheme) {
    const scheme = explicitScheme[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return null;
    }
  } else {
    const colonScheme = trimmed.match(NON_HTTP_COLON_SCHEME_RE);
    if (colonScheme) {
      const scheme = colonScheme[1].toLowerCase();
      if (scheme !== 'http' && scheme !== 'https') {
        return null;
      }
    }
  }

  const schemelessMatch = trimmed.match(SCHEMELESS_URL_RE);

  const httpIndex = httpMatch?.index ?? Number.POSITIVE_INFINITY;
  const schemelessIndex =
    schemelessMatch?.index !== undefined
      ? schemelessMatch.index +
        (schemelessMatch[0].length - schemelessMatch[1].length)
      : Number.POSITIVE_INFINITY;

  if (httpMatch && httpIndex <= schemelessIndex) {
    const cleaned = stripSurroundingPunctuation(httpMatch[0]);
    return cleaned || null;
  }

  if (schemelessMatch && schemelessMatch[1]) {
    const cleaned = stripSurroundingPunctuation(schemelessMatch[1]);
    if (!cleaned) {
      return null;
    }
    return `https://${cleaned}`;
  }

  return null;
}

/**
 * Strictly validates that an input resolves to an allowlisted public Gemini share URL.
 */
export function validateGeminiShareUrl(rawInput: string): URL {
  const candidate = extractCandidateUrl(rawInput);
  if (!candidate) {
    throw new GeminiParseError('INVALID_URL', INVALID_URL_MESSAGE, 400);
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new GeminiParseError('INVALID_URL', INVALID_URL_MESSAGE, 400);
  }

  if (url.username || url.password) {
    throw new GeminiParseError('INVALID_URL', INVALID_URL_MESSAGE, 400);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new GeminiParseError('INVALID_URL', INVALID_URL_MESSAGE, 400);
  }

  if (
    url.port !== '' &&
    !(url.protocol === 'https:' && url.port === '443')
  ) {
    throw new GeminiParseError('INVALID_URL', INVALID_URL_MESSAGE, 400);
  }

  const hostname = url.hostname.toLowerCase();
  const pathname = url.pathname;

  let isAllowed = false;
  if (hostname === 'share.gemini.google') {
    isAllowed = SHARE_GEMINI_PATH_RE.test(pathname);
  } else if (hostname === 'gemini.google.com') {
    isAllowed = GEMINI_SHARE_PATH_RE.test(pathname);
  } else if (hostname === 'g.co') {
    isAllowed = G_CO_SHARE_PATH_RE.test(pathname);
  }

  if (!isAllowed) {
    throw new GeminiParseError(
      'INVALID_URL',
      'Only public Gemini share links (share.gemini.google, gemini.google.com/share, g.co/gemini/share) are supported.',
      400
    );
  }

  if (url.protocol === 'http:') {
    url.protocol = 'https:';
  }

  return url;
}

/**
 * Extracts the canonical Gemini share ID when URL points to gemini.google.com/share/<id>
 * or gemini.google.com/social_preview/share/<id>.
 */
export function extractShareIdFromUrl(url: URL): string | null {
  if (url.hostname.toLowerCase() !== 'gemini.google.com') {
    return null;
  }
  const match = url.pathname.match(GEMINI_SHARE_PATH_RE);
  return match ? match[1] : null;
}

export interface ResolveShareIdOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface ResolvedShareTarget {
  shareId: string;
  canonicalUrl: string;
  sourceUrl: string;
}

async function safeCancelBody(res: Response): Promise<void> {
  try {
    await res.body?.cancel();
  } catch {
    // Ignore stream cancellation failures
  }
}

/**
 * Resolves any allowlisted Gemini share URL (including short links) to its canonical share ID
 * using manual redirect inspection across at most 4 hops.
 */
export async function resolveShareId(
  rawInput: string,
  options?: ResolveShareIdOptions
): Promise<ResolvedShareTarget> {
  const initialUrl = validateGeminiShareUrl(rawInput);
  const sourceUrl = initialUrl.toString();

  const directShareId = extractShareIdFromUrl(initialUrl);
  if (directShareId) {
    return {
      shareId: directShareId,
      canonicalUrl: `https://gemini.google.com/share/${directShareId}`,
      sourceUrl,
    };
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const deadline = Date.now() + timeoutMs;

  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new GeminiParseError(
        'TIMEOUT',
        'Timed out while resolving Gemini share link.',
        504
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remainingMs);

    let res: Response;
    try {
      res = await fetchImpl(currentUrl.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Xemini/1.0)',
        },
      });

      if (res.status === 405) {
        await safeCancelBody(res);
        res = await fetchImpl(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; Xemini/1.0)',
          },
        });
      }
    } catch (error) {
      if (
        (error instanceof Error && error.name === 'AbortError') ||
        controller.signal.aborted
      ) {
        throw new GeminiParseError(
          'TIMEOUT',
          'Timed out while resolving Gemini share link.',
          504
        );
      }
      if (error instanceof GeminiParseError) {
        throw error;
      }
      throw new GeminiParseError(
        'UPSTREAM_ERROR',
        'Failed to resolve Gemini share link.',
        502
      );
    } finally {
      clearTimeout(timer);
    }

    await safeCancelBody(res);

    if (res.status === 404 || res.status === 410) {
      throw new GeminiParseError(
        'NOT_FOUND',
        "This Gemini share link doesn't exist or is no longer public.",
        404
      );
    }

    if (res.status >= 300 && res.status < 400) {
      if (hop >= MAX_REDIRECTS) {
        throw new GeminiParseError(
          'UPSTREAM_ERROR',
          'Too many redirects while resolving Gemini share link.',
          502
        );
      }

      const location = res.headers.get('location');
      if (!location) {
        throw new GeminiParseError(
          'UPSTREAM_ERROR',
          'Gemini returned a redirect without a Location header.',
          502
        );
      }

      let resolvedLocation: string;
      try {
        resolvedLocation = new URL(location, currentUrl).toString();
      } catch {
        throw new GeminiParseError('INVALID_URL', INVALID_URL_MESSAGE, 400);
      }

      const nextUrl = validateGeminiShareUrl(resolvedLocation);
      const nextShareId = extractShareIdFromUrl(nextUrl);
      if (nextShareId) {
        return {
          shareId: nextShareId,
          canonicalUrl: `https://gemini.google.com/share/${nextShareId}`,
          sourceUrl,
        };
      }

      currentUrl = nextUrl;
      continue;
    }

    throw new GeminiParseError(
      'UPSTREAM_ERROR',
      `Unexpected response (${res.status}) while resolving Gemini share link.`,
      502
    );
  }

  throw new GeminiParseError(
    'UPSTREAM_ERROR',
    'Too many redirects while resolving Gemini share link.',
    502
  );
}
