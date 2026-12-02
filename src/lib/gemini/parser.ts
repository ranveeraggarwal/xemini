import {
  GeminiParseError,
  type GeminiConversation,
  type GeminiMediaItem,
  type GeminiThought,
  type GeminiTurn,
} from './types';
import { resolveShareId } from './url';

const BATCHEXECUTE_URL =
  'https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=ujx1Bf&rt=c';
const DEFAULT_TIMEOUT_MS = 8000;

const ALLOWED_IMAGE_HOST_RE =
  /^([a-z0-9-]+\.)*(googleusercontent\.com|gstatic\.com)$/i;
const PLACEHOLDER_URL_RE =
  /^https?:\/\/googleusercontent\.com\/image_generation_content\/\d+/i;
const BRACKET_PLACEHOLDER_RE = /^\[Image of ([^\]]+)\]$/i;
const MARKDOWN_GOOGLE_IMAGE_RE =
  /!\[([^\]]*)\]\((https?:\/\/(?:[a-z0-9-]+\.)*(?:googleusercontent\.com|gstatic\.com)[^\s)]*)\)/gi;
const BARE_GOOGLE_IMAGE_URL_RE =
  /(^|[\s(>])(https?:\/\/(?:[a-z0-9-]+\.)*(?:googleusercontent\.com|gstatic\.com)[^\s)<'"]*)/gi;
const TRAILING_URL_PUNCTUATION_RE = /[.,!?;:]+$/;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Validates and wraps an allowlisted Google image URL into a same-origin proxy path.
 */
export function proxyImageUrl(rawUrl: string): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new GeminiParseError('INVALID_URL', 'Invalid image URL.', 400);
  }

  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new GeminiParseError('INVALID_URL', 'Invalid image URL.', 400);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new GeminiParseError('INVALID_URL', 'Invalid image URL.', 400);
  }

  if (url.username || url.password) {
    throw new GeminiParseError('INVALID_URL', 'Invalid image URL.', 400);
  }

  if (
    url.port !== '' &&
    !(url.protocol === 'https:' && url.port === '443')
  ) {
    throw new GeminiParseError('INVALID_URL', 'Invalid image URL.', 400);
  }

  const hostname = url.hostname.toLowerCase();
  if (!ALLOWED_IMAGE_HOST_RE.test(hostname)) {
    throw new GeminiParseError(
      'INVALID_URL',
      'Image host is not allowlisted.',
      400
    );
  }

  if (url.protocol === 'http:') {
    url.protocol = 'https:';
  }

  return `/api/image?url=${encodeURIComponent(url.toString())}`;
}

function findWrbFrame(node: unknown): unknown[] | null {
  if (!Array.isArray(node)) {
    return null;
  }

  if (node[0] === 'wrb.fr' && node[1] === 'ujx1Bf') {
    return node;
  }

  for (const child of node) {
    if (Array.isArray(child)) {
      if (child[0] === 'wrb.fr' && child[1] === 'ujx1Bf') {
        return child;
      }
      const nested = findWrbFrame(child);
      if (nested) {
        return nested;
      }
    }
  }

  return null;
}

/**
 * Parses Gemini's `batchexecute` (`rt=c`) chunked response and extracts the `ujx1Bf` payload.
 */
export function parseBatchExecuteResponse(rawText: string): unknown {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new GeminiParseError(
      'UPSTREAM_ERROR',
      'Empty response from Gemini.',
      502
    );
  }

  const stripped = rawText.replace(/^\)\]\}'\r?\n?/, '');
  const lines = stripped.split(/\r?\n/);

  const tryExtractFromJson = (candidate: string): unknown[] | null => {
    try {
      const parsed: unknown = JSON.parse(candidate);
      return findWrbFrame(parsed);
    } catch {
      return null;
    }
  };

  let frame: unknown[] | null = null;
  let chunkLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }

    if (/^\d+$/.test(line)) {
      if (chunkLines.length > 0) {
        frame = tryExtractFromJson(chunkLines.join('\n'));
        chunkLines = [];
        if (frame) {
          break;
        }
      }
      continue;
    }

    frame = tryExtractFromJson(line);
    if (frame) {
      break;
    }

    chunkLines.push(rawLine);
  }

  if (!frame && chunkLines.length > 0) {
    frame = tryExtractFromJson(chunkLines.join('\n'));
  }

  if (!frame) {
    frame = tryExtractFromJson(stripped.trim());
  }

  if (!frame) {
    throw new GeminiParseError(
      'UPSTREAM_ERROR',
      'Malformed response from Gemini.',
      502
    );
  }

  const frameData = frame[2];
  if (frameData === null || frameData === undefined) {
    throw new GeminiParseError(
      'NOT_FOUND',
      "This Gemini share link doesn't exist or is no longer public.",
      404
    );
  }

  if (typeof frameData !== 'string') {
    throw new GeminiParseError(
      'UPSTREAM_ERROR',
      'Malformed response from Gemini.',
      502
    );
  }

  try {
    return JSON.parse(frameData);
  } catch {
    throw new GeminiParseError(
      'UPSTREAM_ERROR',
      'Malformed response from Gemini.',
      502
    );
  }
}

function toEpochMs(value: unknown): number | undefined {
  if (
    Array.isArray(value) &&
    typeof value[0] === 'number' &&
    Number.isFinite(value[0])
  ) {
    return Math.trunc(value[0]) * 1000;
  }
  return undefined;
}

function getNested(root: unknown, path: number[]): unknown {
  let current: unknown = root;
  for (const idx of path) {
    if (!Array.isArray(current) || idx < 0 || idx >= current.length) {
      return undefined;
    }
    current = current[idx];
  }
  return current;
}

function getNestedString(root: unknown, path: number[]): string | undefined {
  const val = getNested(root, path);
  return typeof val === 'string' ? val : undefined;
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function extractThoughts(cand: unknown): GeminiThought[] {
  const rawThoughts = getNested(cand, [37, 1]);
  if (!Array.isArray(rawThoughts)) {
    return [];
  }

  const thoughts: GeminiThought[] = [];
  for (const item of rawThoughts) {
    if (!Array.isArray(item)) {
      continue;
    }

    let title = '';
    let summary = '';

    if (item.length >= 6) {
      title = asTrimmedString(item[5]);
      summary = asTrimmedString(item[6]);
      if (!title && !summary) {
        title = asTrimmedString(item[0]);
        summary = asTrimmedString(item[1]);
      }
    } else {
      title = asTrimmedString(item[0]);
      summary = asTrimmedString(item[1]);
    }

    if (!title && !summary) {
      continue;
    }

    thoughts.push({ title, summary });
  }

  return thoughts;
}

interface RawMediaScan {
  urls: string[];
  placeholders: string[];
  texts: string[];
  width?: number;
  height?: number;
}

function isReasonableDimension(val: unknown): val is number {
  return (
    typeof val === 'number' &&
    Number.isInteger(val) &&
    val >= 32 &&
    val <= 16384
  );
}

function isIgnorableText(text: string): boolean {
  if (!text || text.length < 2) return true;
  if (/^https?:\/\//i.test(text)) return true;
  if (/^image\/[a-z0-9.+-]+$/i.test(text)) return true;
  if (/^(?:c|r|rc)_[a-f0-9]+$/i.test(text)) return true;
  if (/^[\w.-]+\.(?:png|jpe?g|webp|gif)$/i.test(text)) return true;
  return false;
}

function scanMediaNode(node: unknown, scan: RawMediaScan, depth = 0): void {
  if (depth > 6 || node === null || node === undefined) {
    return;
  }

  if (typeof node === 'string') {
    const trimmed = node.trim();
    if (!trimmed) return;

    if (
      PLACEHOLDER_URL_RE.test(trimmed) ||
      BRACKET_PLACEHOLDER_RE.test(trimmed)
    ) {
      if (!scan.placeholders.includes(trimmed)) {
        scan.placeholders.push(trimmed);
      }
      return;
    }

    if (/^https?:\/\//i.test(trimmed)) {
      if (!scan.urls.includes(trimmed)) {
        scan.urls.push(trimmed);
      }
      return;
    }

    if (!isIgnorableText(trimmed)) {
      scan.texts.push(trimmed);
    }
    return;
  }

  if (Array.isArray(node)) {
    // Detect [w, h] or [url, w, h] dimension pairs
    if (scan.width === undefined && scan.height === undefined) {
      for (let i = 0; i < node.length - 1; i++) {
        if (
          isReasonableDimension(node[i]) &&
          isReasonableDimension(node[i + 1])
        ) {
          scan.width = node[i] as number;
          scan.height = node[i + 1] as number;
          break;
        }
      }
    }

    for (const child of node) {
      scanMediaNode(child, scan, depth + 1);
    }
  }
}

function extractMediaList(
  rawList: unknown,
  defaultAlt: string
): GeminiMediaItem[] {
  if (!Array.isArray(rawList)) {
    return [];
  }

  const items: GeminiMediaItem[] = [];
  const seenUrls = new Set<string>();

  for (const entry of rawList) {
    if (!Array.isArray(entry) && typeof entry !== 'string') {
      continue;
    }

    const scan: RawMediaScan = {
      urls: [],
      placeholders: [],
      texts: [],
    };
    scanMediaNode(entry, scan, 0);

    let validOriginalUrl: string | null = null;
    let proxiedUrl: string | null = null;
    for (const candidateUrl of scan.urls) {
      try {
        proxiedUrl = proxyImageUrl(candidateUrl);
        validOriginalUrl = candidateUrl;
        break;
      } catch {
        // Skip non-allowlisted or invalid image URLs safely
      }
    }

    if (!proxiedUrl || !validOriginalUrl) {
      continue;
    }

    if (seenUrls.has(proxiedUrl)) {
      continue;
    }
    seenUrls.add(proxiedUrl);

    const placeholder = scan.placeholders[0] ?? '';
    let alt = scan.texts[0] ?? '';
    if (!alt && placeholder) {
      const bracketMatch = placeholder.match(BRACKET_PLACEHOLDER_RE);
      if (bracketMatch?.[1]) {
        alt = bracketMatch[1].trim();
      }
    }
    if (!alt) {
      alt = defaultAlt;
    }

    const mediaItem: GeminiMediaItem = {
      placeholder,
      url: proxiedUrl,
      originalUrl: validOriginalUrl,
      alt,
    };
    if (scan.width !== undefined) {
      mediaItem.width = scan.width;
    }
    if (scan.height !== undefined) {
      mediaItem.height = scan.height;
    }

    items.push(mediaItem);
  }

  return items;
}

function rewriteResponseMarkdownMedia(
  markdown: string,
  media: GeminiMediaItem[]
): string {
  if (!markdown) {
    return markdown;
  }

  let output = markdown;
  const sortedMedia = [...media].sort(
    (a, b) => b.placeholder.length - a.placeholder.length
  );

  for (const item of sortedMedia) {
    if (!item.placeholder) {
      continue;
    }

    const escapedPlaceholder = escapeRegExp(item.placeholder);
    const mdWrappedPattern = new RegExp(
      `!\\[([^\\]]*)\\]\\(${escapedPlaceholder}\\)`,
      'g'
    );
    output = output.replace(mdWrappedPattern, (_match, altText: string) => {
      const resolvedAlt = altText.trim() || item.alt;
      return `![${resolvedAlt}](${item.url})`;
    });

    const isUrlPlaceholder = /^https?:\/\//i.test(item.placeholder);
    const barePlaceholderPattern = new RegExp(
      isUrlPlaceholder
        ? `${escapedPlaceholder}(?![0-9A-Za-z_-])`
        : escapedPlaceholder,
      'g'
    );
    output = output.replace(
      barePlaceholderPattern,
      () => `![${item.alt}](${item.url})`
    );
  }

  const altByProxiedUrl = new Map(media.map((item) => [item.url, item.alt]));

  output = replaceOutsideCode(output, (prose) =>
    prose
      // Rewrite any remaining Markdown image URLs pointing to googleusercontent.com / gstatic.com
      .replace(
        MARKDOWN_GOOGLE_IMAGE_RE,
        (fullMatch, altText: string, rawUrl: string) => {
          if (PLACEHOLDER_URL_RE.test(rawUrl)) {
            return fullMatch;
          }
          try {
            const proxied = proxyImageUrl(rawUrl);
            return `![${altText}](${proxied})`;
          } catch {
            return fullMatch;
          }
        }
      )
      // Embed any remaining bare googleusercontent.com / gstatic.com URLs as proxied images.
      // A bare relative `/api/image?...` path would otherwise render as literal text.
      .replace(
        BARE_GOOGLE_IMAGE_URL_RE,
        (
          fullMatch,
          prefix: string,
          matchedUrl: string,
          offset: number,
          source: string
        ) => {
          const trailing = matchedUrl.match(TRAILING_URL_PUNCTUATION_RE)?.[0] ?? '';
          const rawUrl = matchedUrl.slice(0, matchedUrl.length - trailing.length);
          if (!rawUrl || PLACEHOLDER_URL_RE.test(rawUrl)) {
            return fullMatch;
          }
          let proxied: string;
          try {
            proxied = proxyImageUrl(rawUrl);
          } catch {
            return fullMatch;
          }
          // Keep Markdown link destinations (`[text](url)`) as links
          if (prefix === '(' && source[offset - 1] === ']') {
            return `${prefix}${proxied}${trailing}`;
          }
          const alt = altByProxiedUrl.get(proxied) || 'Image';
          return `${prefix}![${alt}](${proxied})${trailing}`;
        }
      )
  );

  return output;
}

const FENCE_LINE_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const INLINE_CODE_RE = /(`+)[\s\S]*?\1/g;

function replaceOutsideInlineCode(
  text: string,
  transform: (prose: string) => string
): string {
  let result = '';
  let lastIndex = 0;
  for (const match of text.matchAll(INLINE_CODE_RE)) {
    const start = match.index ?? 0;
    result += transform(text.slice(lastIndex, start)) + match[0];
    lastIndex = start + match[0].length;
  }
  return result + transform(text.slice(lastIndex));
}

/**
 * Applies `transform` only to Markdown prose, leaving fenced code blocks and
 * inline code spans untouched so URLs inside code are never rewritten.
 */
function replaceOutsideCode(
  markdown: string,
  transform: (prose: string) => string
): string {
  const lines = markdown.split('\n');
  const output: string[] = [];
  let proseLines: string[] = [];
  let openFence: { char: string; length: number } | null = null;

  const flushProse = () => {
    if (proseLines.length > 0) {
      output.push(replaceOutsideInlineCode(proseLines.join('\n'), transform));
      proseLines = [];
    }
  };

  for (const line of lines) {
    const fenceMatch = line.match(FENCE_LINE_RE);

    if (openFence) {
      output.push(line);
      if (
        fenceMatch &&
        fenceMatch[1][0] === openFence.char &&
        fenceMatch[1].length >= openFence.length &&
        !fenceMatch[2].trim()
      ) {
        openFence = null;
      }
      continue;
    }

    // CommonMark: backtick fence info strings cannot contain backticks
    if (fenceMatch && !(fenceMatch[1][0] === '`' && fenceMatch[2].includes('`'))) {
      flushProse();
      openFence = { char: fenceMatch[1][0], length: fenceMatch[1].length };
      output.push(line);
      continue;
    }

    proseLines.push(line);
  }

  flushProse();
  return output.join('\n');
}

/**
 * Normalizes decoded `ujx1Bf` RPC JSON into a structured `GeminiConversation`.
 */
export function normalizeGeminiPayload(
  payload: unknown,
  meta: { shareId: string; sourceUrl: string }
): GeminiConversation {
  if (!Array.isArray(payload) || !Array.isArray(payload[0])) {
    throw new GeminiParseError(
      'UPSTREAM_ERROR',
      'Unexpected Gemini payload structure.',
      502
    );
  }

  const root = payload[0] as unknown[];
  const rawTitle = getNestedString(root, [2, 1]);
  const title =
    rawTitle && rawTitle.trim() ? rawTitle.trim() : 'Gemini Conversation';

  const rawBadge = getNestedString(root, [2, 7, 2]);
  const modelBadge = rawBadge && rawBadge.trim() ? rawBadge.trim() : null;

  const sharedAt = toEpochMs(root[4]);
  const rawTurns = Array.isArray(root[1]) ? root[1] : [];

  const turns: GeminiTurn[] = [];
  for (let rawIdx = 0; rawIdx < rawTurns.length; rawIdx++) {
    const rawTurn = rawTurns[rawIdx];
    if (!Array.isArray(rawTurn)) {
      continue;
    }

    const rawId = getNestedString(rawTurn, [0, 1]);
    const id = rawId && rawId.trim() ? rawId.trim() : `turn-${rawIdx}`;
    const prompt = getNestedString(rawTurn, [2, 0, 0]) ?? '';
    const cand = getNested(rawTurn, [3, 0, 0]);
    const rawMarkdown = getNestedString(cand, [1, 0]) ?? '';
    const timestamp = toEpochMs(rawTurn[4]);
    const thoughts = extractThoughts(cand);

    const generatedMedia = extractMediaList(
      getNested(cand, [12, 7]),
      'Generated image'
    );
    const inlineMedia = extractMediaList(
      getNested(cand, [12, 1]),
      'Image'
    );
    const media = [...generatedMedia, ...inlineMedia];

    const responseMarkdown = rewriteResponseMarkdownMedia(rawMarkdown, media);

    if (!prompt.trim() && !responseMarkdown.trim() && media.length === 0) {
      continue;
    }

    const turn: GeminiTurn = {
      id,
      index: turns.length,
      prompt,
      responseMarkdown,
      thoughts,
      media,
    };
    if (timestamp !== undefined) {
      turn.timestamp = timestamp;
    }

    turns.push(turn);
  }

  if (turns.length === 0) {
    throw new GeminiParseError(
      'NOT_FOUND',
      "This Gemini share link doesn't exist or is no longer public.",
      404
    );
  }

  const conversation: GeminiConversation = {
    shareId: meta.shareId,
    sourceUrl: meta.sourceUrl,
    title,
    modelBadge,
    turns,
  };

  if (sharedAt !== undefined) {
    conversation.sharedAt = sharedAt;
  }

  return conversation;
}

export interface FetchAndParseOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

async function readTextWithSignal(
  res: Response,
  signal: AbortSignal
): Promise<string> {
  if (signal.aborted) {
    await res.body?.cancel().catch(() => {});
    throw new GeminiParseError(
      'TIMEOUT',
      'Timed out while fetching Gemini conversation.',
      504
    );
  }

  let onAbort: (() => void) | undefined;
  const abortPromise = new Promise<never>((_resolve, reject) => {
    onAbort = () => {
      void res.body?.cancel().catch(() => {});
      reject(
        new GeminiParseError(
          'TIMEOUT',
          'Timed out while fetching Gemini conversation.',
          504
        )
      );
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });

  try {
    return await Promise.race([res.text(), abortPromise]);
  } finally {
    if (onAbort) {
      signal.removeEventListener('abort', onAbort);
    }
  }
}

/**
 * Resolves a public Gemini share URL, queries `batchexecute` (`ujx1Bf`), and returns a normalized conversation.
 */
export async function fetchAndParseGeminiShare(
  rawUrl: string,
  options?: FetchAndParseOptions
): Promise<GeminiConversation> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const deadline = Date.now() + timeoutMs;

  const { shareId, sourceUrl } = await resolveShareId(rawUrl, {
    fetchImpl,
    timeoutMs,
  });

  const remainingMs = deadline - Date.now();
  if (remainingMs <= 0) {
    throw new GeminiParseError(
      'TIMEOUT',
      'Timed out while fetching Gemini conversation.',
      504
    );
  }

  const innerReq = JSON.stringify([null, shareId, [4]]);
  const fReq = JSON.stringify([[['ujx1Bf', innerReq, null, 'generic']]]);
  const body = new URLSearchParams({ 'f.req': fReq }).toString();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), remainingMs);

  let rawText: string;
  try {
    const res = await fetchImpl(BATCHEXECUTE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': 'Mozilla/5.0 (compatible; Xemini/1.0)',
      },
      body,
      signal: controller.signal,
    });

    if (res.status === 404 || res.status === 410) {
      await res.body?.cancel().catch(() => {});
      throw new GeminiParseError(
        'NOT_FOUND',
        "This Gemini share link doesn't exist or is no longer public.",
        404
      );
    }

    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new GeminiParseError(
        'UPSTREAM_ERROR',
        `Gemini returned HTTP ${res.status}.`,
        502
      );
    }

    rawText = await readTextWithSignal(res, controller.signal);
  } catch (error) {
    if (error instanceof GeminiParseError) {
      throw error;
    }
    if (
      (error instanceof Error && error.name === 'AbortError') ||
      controller.signal.aborted
    ) {
      throw new GeminiParseError(
        'TIMEOUT',
        'Timed out while fetching Gemini conversation.',
        504
      );
    }
    throw new GeminiParseError(
      'UPSTREAM_ERROR',
      'Failed to fetch Gemini conversation.',
      502
    );
  } finally {
    clearTimeout(timer);
  }

  const payload = parseBatchExecuteResponse(rawText);
  return normalizeGeminiPayload(payload, { shareId, sourceUrl });
}
