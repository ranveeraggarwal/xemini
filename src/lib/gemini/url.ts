import { GeminiParseError } from './types';

const MAX_REDIRECTS = 4;
const DEFAULT_TIMEOUT_MS = 8000;

const DANGEROUS_SCHEME_RE =
  /(?:^|[\s(\[{'"<])(?:javascript|data|file|vbscript|about|blob|ftp):/i;
const EXPLICIT_SCHEME_RE = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//;
// A leading `word:` only counts as a URI scheme when something other than
// whitespace or an http(s) URL follows it, so prose labels such as
// "Link: https://..." or "Source:https://..." are not mistaken for schemes.
const NON_HTTP_COLON_SCHEME_RE =
  /^([a-zA-Z][a-zA-Z0-9+.-]*):(?!\d+(?:\/|$))(?!\s)(?!https?:\/\/)/i;
const HTTP_URL_RE = /https?:\/\/[^\s<>'"]+/i;
const HTTP_URL_GLOBAL_RE = /https?:\/\/[^\s<>'"]+/gi;
const SCHEMELESS_URL_GLOBAL_RE =
  /(?:^|[\s(\[{'"<])((?:[^\s/@]+@)?(?:localhost|(?:\d{1,3}\.){3}\d{1,3}|(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,63})(?::\d{1,5})?(?:\/[^\s<>'"]*)?)/g;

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

interface UrlCandidate {
  start: number;
  end: number;
  value: string;
}

/**
 * Collects every HTTP(S) and schemeless URL candidate in the text, in order of appearance.
 */
function collectUrlCandidates(text: string): string[] {
  const candidates: UrlCandidate[] = [];

  for (const match of text.matchAll(HTTP_URL_GLOBAL_RE)) {
    const start = match.index ?? 0;
    const cleaned = stripSurroundingPunctuation(match[0]);
    if (cleaned) {
      candidates.push({ start, end: start + match[0].length, value: cleaned });
    }
  }

  for (const match of text.matchAll(SCHEMELESS_URL_GLOBAL_RE)) {
    const start = (match.index ?? 0) + (match[0].length - match[1].length);
    const end = start + match[1].length;
    // Skip schemeless matches that are part of an explicit http(s) URL
    if (candidates.some((c) => start < c.end && end > c.start)) {
      continue;
    }
    const cleaned = stripSurroundingPunctuation(match[1]);
    if (cleaned) {
      candidates.push({ start, end, value: `https://${cleaned}` });
    }
  }

  return candidates
    .sort((a, b) => a.start - b.start)
    .map((candidate) => candidate.value);
}

/**
 * Extracts a URL candidate from raw pasted text, rejecting dangerous or non-HTTP(S) URI schemes.
 * Prefers the first allowlisted Gemini share link, so surrounding prose that happens to contain
 * other domain-like tokens (e.g. "Node.js", an email address) does not hide the share link;
 * otherwise falls back to the first HTTP(S) or schemeless URL candidate.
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

  const candidates = collectUrlCandidates(trimmed);
  if (candidates.length === 0) {
    return null;
  }

  return candidates.find(isAllowlistedShareCandidate) ?? candidates[0];
}

/**
 * Validates a single absolute URL candidate against the Gemini share allowlist.
 */
function parseShareCandidate(candidate: string): URL {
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

function isAllowlistedShareCandidate(candidate: string): boolean {
  try {
    parseShareCandidate(candidate);
    return true;
  } catch {
    return false;
  }
}

/**
 * Strictly validates that an input resolves to an allowlisted public Gemini share URL.
 */
export function validateGeminiShareUrl(rawInput: string): URL {
  const candidate = extractCandidateUrl(rawInput);
  if (!candidate) {
    throw new GeminiParseError('INVALID_URL', INVALID_URL_MESSAGE, 400);
  }
  return parseShareCandidate(candidate);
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
