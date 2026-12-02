import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertNoTailwind,
  assertValidConversationSchema,
  fetchHtmlAndCss,
  fetchWithTimeout,
  getBaseUrl,
  postParse,
} from './helpers.mjs';

const LIVE_SHORT_URL = 'https://share.gemini.google/EFx6LwsVrGWZ';
const LIVE_CANONICAL_URL = 'https://gemini.google.com/share/580fe48a6bf79403b473131301d570ae';
const LIVE_SHARE_ID = '580fe48a6bf79403b473131301d570ae';
const LIVE_GSTATIC_PNG = 'https://www.gstatic.com/images/branding/googleg/1x/googleg_standard_color_128dp.png';

test('Tier 1: POST /api/parse resolves live short share URL to valid schema', async () => {
  const res = await postParse({ url: LIVE_SHORT_URL });
  assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.text}`);
  assertValidConversationSchema(res.json);
  assert.equal(res.json.shareId, LIVE_SHARE_ID);
  assert.equal(res.json.title, 'Roman Bar Joke');
});

test('Tier 1: POST /api/parse accepts canonical gemini.google.com/share URL', async () => {
  const res = await postParse({ url: LIVE_CANONICAL_URL });
  assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.text}`);
  assertValidConversationSchema(res.json);
  assert.equal(res.json.shareId, LIVE_SHARE_ID);
});

test('Tier 1: POST /api/parse normalizes share URL with missing https:// protocol', async () => {
  const res = await postParse({ url: 'share.gemini.google/EFx6LwsVrGWZ' });
  assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.text}`);
  assertValidConversationSchema(res.json);
  assert.equal(res.json.title, 'Roman Bar Joke');
});

test('Tier 1: POST /api/parse extracts share URL from surrounding prose', async () => {
  const res = await postParse({
    url: 'Look at this Gemini chat https://share.gemini.google/EFx6LwsVrGWZ so funny',
  });
  assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.text}`);
  assertValidConversationSchema(res.json);
  assert.equal(res.json.title, 'Roman Bar Joke');
});

test('Tier 1: GET /api/image proxies allowlisted gstatic PNG with safe cache and content headers', async () => {
  const proxyUrl = `${getBaseUrl()}/api/image?url=${encodeURIComponent(LIVE_GSTATIC_PNG)}`;
  const res = await fetchWithTimeout(proxyUrl);
  assert.equal(res.status, 200, `Expected 200 from /api/image, got ${res.status}`);

  const contentType = res.headers.get('content-type') || '';
  assert.ok(contentType.startsWith('image/'), `Expected image/* content-type, got "${contentType}"`);

  const cacheControl = res.headers.get('cache-control') || '';
  assert.ok(cacheControl.includes('max-age=3600'), `Expected max-age=3600 in Cache-Control, got "${cacheControl}"`);

  const xcto = (res.headers.get('x-content-type-options') || '').toLowerCase();
  assert.equal(xcto, 'nosniff', `Expected X-Content-Type-Options: nosniff, got "${xcto}"`);

  const buf = new Uint8Array(await res.arrayBuffer());
  assert.ok(buf.byteLength > 100, `Expected non-empty image bytes, got ${buf.byteLength}`);
  // PNG magic bytes: 89 50 4E 47
  assert.deepEqual([...buf.slice(0, 4)], [0x89, 0x50, 0x4e, 0x47], 'Expected valid PNG magic header');
});

test('Tier 1: GET / renders SSR HTML with SEO metadata, URL input, self-hosted fonts, 4 themes, and zero TailwindCSS', async () => {
  const { status, html, css, stylesheetUrls } = await fetchHtmlAndCss('/');
  assert.equal(status, 200, `Expected GET / to return 200, got ${status}`);

  assert.match(html, /<title>[^<]+<\/title>/i, 'Expected non-empty <title> in SSR HTML');
  assert.match(html, /<meta\b[^>]+>/i, 'Expected <meta> SEO/OG tags in SSR HTML');
  assert.match(html, /Xemini/, 'Expected Xemini branding in SSR HTML');
  assert.match(html, /share\.gemini\.google/, 'Expected Gemini share link prompt in SSR HTML');

  assert.doesNotMatch(html, /__next_error__/, 'SSR HTML must not contain __next_error__');
  assert.doesNotMatch(
    html,
    /fonts\.googleapis\.com/i,
    'SSR HTML must not link external fonts.googleapis.com stylesheets',
  );

  const fontSurface = `${html}\n${css}`;
  assert.ok(
    /--font-(?:jakarta|inter|mono|display|sans)/i.test(fontSurface) || /_next\/static\/media\/.+\.woff2/i.test(fontSurface),
    'Expected self-hosted next/font/google CSS variables or woff2 assets',
  );

  assert.ok(stylesheetUrls.length > 0 || css.length > 0, 'Expected served CSS from GET /');
  assertNoTailwind(html, css);

  const cssAndHtml = `${css}\n${html}`;
  for (const theme of ['gemini-light', 'gemini-dark', 'editorial-paper', 'midnight-studio']) {
    const themeRe = new RegExp(`data-card-theme\\s*=\\s*["']?${theme}["']?`);
    assert.match(cssAndHtml, themeRe, `Expected [data-card-theme="${theme}"] definition in served CSS/HTML`);
  }
});

test('Tier 1: GET /?url=... deep link renders SSR studio HTML cleanly without Suspense/CSR errors', async () => {
  const { status, html } = await fetchHtmlAndCss(`/?url=${encodeURIComponent(LIVE_SHORT_URL)}`);
  assert.equal(status, 200, `Expected GET /?url=... to return 200, got ${status}`);
  assert.match(html, /<title>[^<]+<\/title>/i);
  assert.match(html, /Xemini/);
  assert.doesNotMatch(html, /__next_error__/);
  assert.doesNotMatch(html, /BAILOUT_TO_CLIENT_SIDE_RENDERING/);
  assert.doesNotMatch(html, /Missing Suspense boundary/i);
});
