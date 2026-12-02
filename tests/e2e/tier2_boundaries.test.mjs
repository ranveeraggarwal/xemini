import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchWithTimeout, getBaseUrl, postParse } from './helpers.mjs';

const SSRF_PARSE_PAYLOADS = [
  { label: 'AWS metadata IP', url: 'http://169.254.169.254/latest/meta-data/' },
  { label: 'loopback API', url: 'http://127.0.0.1:3000/api/parse' },
  { label: 'arbitrary external domain', url: 'https://evil.com/share/abc' },
  { label: 'subdomain spoof', url: 'https://share.gemini.google.evil.com/EFx6LwsVrGWZ' },
  { label: 'javascript URI', url: 'javascript:alert(1)' },
  { label: 'disallowed g.co path', url: 'https://g.co/evil/123' },
];

for (const { label, url } of SSRF_PARSE_PAYLOADS) {
  test(`Tier 2: POST /api/parse rejects SSRF/disallowed URL (${label}) with 400 INVALID_URL`, async () => {
    const res = await postParse({ url });
    assert.equal(res.status, 400, `Expected 400 for ${label}, got ${res.status}: ${res.text}`);
    assert.ok(res.json && typeof res.json === 'object', `Expected JSON error body for ${label}`);
    assert.equal(res.json.code, 'INVALID_URL', `Expected code INVALID_URL for ${label}, got ${res.json.code}`);
  });
}

test('Tier 2: POST /api/parse rejects missing url field ({}) with 400 INVALID_URL', async () => {
  const res = await postParse({});
  assert.equal(res.status, 400);
  assert.equal(res.json?.code, 'INVALID_URL');
});

test('Tier 2: POST /api/parse rejects empty url ({ url: "" }) with 400 INVALID_URL', async () => {
  const res = await postParse({ url: '' });
  assert.equal(res.status, 400);
  assert.equal(res.json?.code, 'INVALID_URL');
});

test('Tier 2: POST /api/parse rejects whitespace-only url with 400 INVALID_URL', async () => {
  const res = await postParse({ url: '   \n  ' });
  assert.equal(res.status, 400);
  assert.equal(res.json?.code, 'INVALID_URL');
});

test('Tier 2: POST /api/parse rejects overlong (>2048 chars) url with 400 INVALID_URL', async () => {
  const overlongUrl = `https://share.gemini.google/${'a'.repeat(2050)}`;
  assert.ok(overlongUrl.length > 2048);
  const res = await postParse({ url: overlongUrl });
  assert.equal(res.status, 400);
  assert.equal(res.json?.code, 'INVALID_URL');
});

test('Tier 2: POST /api/parse rejects malformed JSON body with 400 JSON error', async () => {
  const res = await postParse('{invalid');
  assert.equal(res.status, 400, `Expected 400 for malformed JSON, got ${res.status}`);
  assert.ok(res.json && typeof res.json === 'object', `Expected JSON error body, got: ${res.text}`);
  assert.equal(typeof res.json.error, 'string');
  assert.ok(res.json.error.length > 0);
});

test('Tier 2: POST /api/parse returns 404 NOT_FOUND for nonexistent shortlink', async () => {
  const res = await postParse({ url: 'https://share.gemini.google/nonexistent123' });
  assert.equal(res.status, 404, `Expected 404, got ${res.status}: ${res.text}`);
  assert.equal(res.json?.code, 'NOT_FOUND');
});

test('Tier 2: POST /api/parse returns 404 NOT_FOUND for nonexistent canonical share ID', async () => {
  const res = await postParse({
    url: 'https://gemini.google.com/share/00000000000000000000000000000000',
  });
  assert.equal(res.status, 404, `Expected 404, got ${res.status}: ${res.text}`);
  assert.equal(res.json?.code, 'NOT_FOUND');
});

test('Tier 2: GET /api/image rejects missing url query param with 400', async () => {
  const res = await fetchWithTimeout(`${getBaseUrl()}/api/image`);
  assert.equal(res.status, 400, `Expected 400 for missing url, got ${res.status}`);
});

const INVALID_IMAGE_URLS = [
  { label: 'AWS metadata IP', url: 'http://169.254.169.254/latest/meta-data/' },
  { label: 'loopback favicon', url: 'http://127.0.0.1:3000/favicon.ico' },
  { label: 'arbitrary external host', url: 'https://evil.com/img.png' },
  { label: 'gstatic subdomain spoof', url: 'https://gstatic.com.evil.com/img.png' },
  { label: 'javascript URI', url: 'javascript:alert(1)' },
];

for (const { label, url } of INVALID_IMAGE_URLS) {
  test(`Tier 2: GET /api/image rejects disallowed image url (${label}) with 400`, async () => {
    const res = await fetchWithTimeout(`${getBaseUrl()}/api/image?url=${encodeURIComponent(url)}`);
    assert.equal(res.status, 400, `Expected 400 for ${label}, got ${res.status}`);
  });
}
