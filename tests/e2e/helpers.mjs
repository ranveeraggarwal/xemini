import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_REPO_ROOT = path.resolve(__dirname, '../..');

export function getBaseUrl() {
  const raw = (process.env.E2E_BASE_URL || 'http://127.0.0.1:3000').trim();
  return raw.replace(/\/+$/, '');
}

export async function fetchWithTimeout(url, init = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Request timed out after ${timeoutMs}ms: ${url}`)), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function postParse(rawBody, timeoutMs = 12000) {
  const url = `${getBaseUrl()}/api/parse`;
  const body = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody);
  const startedAt = Date.now();
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body,
    },
    timeoutMs,
  );
  const durationMs = Date.now() - startedAt;
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return {
    status: res.status,
    headers: res.headers,
    text,
    json,
    durationMs,
  };
}

function decodeHtmlAttr(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function extractStylesheetHrefs(html) {
  const hrefs = [];
  const linkTagRegex = /<link\b[^>]*>/gi;
  let match;
  while ((match = linkTagRegex.exec(html)) !== null) {
    const tag = match[0];
    const relMatch = /\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const rel = (relMatch?.[1] ?? relMatch?.[2] ?? relMatch?.[3] ?? '').toLowerCase();
    const relTokens = rel.split(/\s+/).filter(Boolean);
    if (!relTokens.includes('stylesheet')) continue;

    const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const href = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '';
    if (href) {
      hrefs.push(decodeHtmlAttr(href));
    }
  }
  return [...new Set(hrefs)];
}

function extractInlineStyles(html) {
  const styles = [];
  const styleRegex = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let match;
  while ((match = styleRegex.exec(html)) !== null) {
    if (match[1]) styles.push(match[1]);
  }
  return styles.join('\n');
}

export async function fetchHtmlAndCss(pathname = '/') {
  const baseUrl = getBaseUrl();
  const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const targetUrl = `${baseUrl}${normalizedPath}`;
  const res = await fetchWithTimeout(targetUrl, {
    headers: { accept: 'text/html,application/xhtml+xml' },
  });
  const html = await res.text();
  const stylesheetHrefs = extractStylesheetHrefs(html);
  const stylesheetUrls = stylesheetHrefs.map((href) => new URL(href, targetUrl).toString());

  const cssParts = [];
  const inlineCss = extractInlineStyles(html);
  if (inlineCss) cssParts.push(inlineCss);

  for (const cssUrl of stylesheetUrls) {
    const cssRes = await fetchWithTimeout(cssUrl, {
      headers: { accept: 'text/css,*/*;q=0.1' },
    });
    assert.equal(
      cssRes.status,
      200,
      `Expected stylesheet ${cssUrl} to return 200, got ${cssRes.status}`,
    );
    cssParts.push(await cssRes.text());
  }

  return {
    status: res.status,
    headers: res.headers,
    html,
    css: cssParts.join('\n'),
    stylesheetUrls,
  };
}

export function extractHtmlClasses(html) {
  const stripped = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');

  const tokens = [];
  const tagRegex = /<[a-zA-Z][^>]*>/g;
  let tagMatch;
  while ((tagMatch = tagRegex.exec(stripped)) !== null) {
    const tag = tagMatch[0];
    const classRegex = /(?<![\w-])class\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    let classMatch;
    while ((classMatch = classRegex.exec(tag)) !== null) {
      const raw = classMatch[1] ?? classMatch[2] ?? '';
      for (const token of raw.split(/\s+/)) {
        if (token) tokens.push(token);
      }
    }
  }
  return tokens;
}

const TAILWIND_UTILITY_PATTERNS = [
  /^(?:bg|text|border|ring|divide|from|via|to)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00)(?:\/\d+)?$/,
  /^(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y)-(?:0|0\.5|1|1\.5|2|2\.5|3|3\.5|4|5|6|7|8|9|10|11|12|14|16|20|24|auto|px)$/,
  /^flex-(?:row|col|row-reverse|col-reverse|wrap|nowrap|1|auto|initial|none)$/,
  /^(?:items|justify|content|self)-(?:start|end|center|between|around|evenly|stretch|baseline)$/,
  /^grid-cols-(?:[1-9]|1[0-2]|none)$/,
  /^rounded-(?:none|sm|md|lg|xl|2xl|3xl|full)$/,
  /^shadow-(?:none|sm|md|lg|xl|2xl|inner)$/,
  /^text-(?:xs|sm|base|lg|xl|2xl|3xl|4xl)$/,
  /^font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/,
  /^(?:sm|md|lg|xl|2xl|hover|focus|dark):.+/,
];

export function assertNoTailwind(html, css, repoRoot = DEFAULT_REPO_ROOT) {
  if (repoRoot) {
    const pkgPath = path.join(repoRoot, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const depGroups = [
        pkg.dependencies || {},
        pkg.devDependencies || {},
        pkg.peerDependencies || {},
        pkg.optionalDependencies || {},
      ];
      for (const group of depGroups) {
        for (const depName of Object.keys(group)) {
          assert.ok(
            depName !== 'tailwindcss' && !depName.startsWith('@tailwindcss/'),
            `TailwindCSS package "${depName}" must not appear in package.json`,
          );
        }
      }
    }
  }

  const cssWithoutComments = (css || '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(
    cssWithoutComments,
    /--tw-/,
    'Served CSS must not contain TailwindCSS "--tw-" custom properties',
  );
  assert.doesNotMatch(
    cssWithoutComments,
    /@tailwind\b/i,
    'Served CSS must not contain "@tailwind" directives',
  );
  assert.doesNotMatch(
    cssWithoutComments,
    /\btailwindcss\b/i,
    'Served CSS must not reference "tailwindcss"',
  );

  const classTokens = extractHtmlClasses(html);
  const matchedUtilities = new Set();
  for (const token of classTokens) {
    if (TAILWIND_UTILITY_PATTERNS.some((re) => re.test(token))) {
      matchedUtilities.add(token);
    }
  }
  assert.ok(
    matchedUtilities.size < 3,
    `HTML class attributes contain Tailwind utility cluster: ${[...matchedUtilities].join(', ')}`,
  );
}

export function assertValidConversationSchema(data) {
  assert.ok(data && typeof data === 'object' && !Array.isArray(data), 'Conversation payload must be an object');
  assert.equal(typeof data.shareId, 'string', 'shareId must be a string');
  assert.ok(data.shareId.length > 0, 'shareId must be non-empty');

  assert.equal(typeof data.sourceUrl, 'string', 'sourceUrl must be a string');
  assert.match(data.sourceUrl, /^https?:\/\//, 'sourceUrl must be an HTTP(S) URL');

  assert.equal(typeof data.title, 'string', 'title must be a string');
  assert.ok(data.title.length > 0, 'title must be non-empty');

  assert.ok(
    data.modelBadge === null || typeof data.modelBadge === 'string',
    'modelBadge must be string or null',
  );

  assert.ok(Array.isArray(data.turns), 'turns must be an array');
  assert.ok(data.turns.length > 0, 'turns must contain at least one turn');

  for (const [i, turn] of data.turns.entries()) {
    assert.ok(turn && typeof turn === 'object', `turns[${i}] must be an object`);
    assert.equal(typeof turn.id, 'string', `turns[${i}].id must be a string`);
    assert.ok(turn.id.length > 0, `turns[${i}].id must be non-empty`);
    assert.ok(
      Number.isInteger(turn.index) && turn.index >= 0,
      `turns[${i}].index must be a non-negative integer`,
    );
    assert.equal(typeof turn.prompt, 'string', `turns[${i}].prompt must be a string`);
    assert.equal(typeof turn.responseMarkdown, 'string', `turns[${i}].responseMarkdown must be a string`);
    assert.ok(
      turn.prompt.length > 0 || turn.responseMarkdown.length > 0,
      `turns[${i}] must have non-empty prompt or responseMarkdown`,
    );

    assert.ok(Array.isArray(turn.thoughts), `turns[${i}].thoughts must be an array`);
    for (const [j, thought] of turn.thoughts.entries()) {
      assert.ok(thought && typeof thought === 'object', `turns[${i}].thoughts[${j}] must be an object`);
      assert.equal(typeof thought.title, 'string', `turns[${i}].thoughts[${j}].title must be a string`);
      assert.equal(typeof thought.summary, 'string', `turns[${i}].thoughts[${j}].summary must be a string`);
    }

    assert.ok(Array.isArray(turn.media), `turns[${i}].media must be an array`);
    for (const [j, item] of turn.media.entries()) {
      assert.ok(item && typeof item === 'object', `turns[${i}].media[${j}] must be an object`);
      assert.equal(typeof item.url, 'string', `turns[${i}].media[${j}].url must be a string`);
      assert.equal(typeof item.alt, 'string', `turns[${i}].media[${j}].alt must be a string`);
    }
  }
}
