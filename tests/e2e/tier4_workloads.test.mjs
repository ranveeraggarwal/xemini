import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertNoTailwind,
  assertValidConversationSchema,
  fetchHtmlAndCss,
  postParse,
} from './helpers.mjs';

const LIVE_SHORT_URL = 'https://share.gemini.google/EFx6LwsVrGWZ';

test('Tier 4: Creator workflow Step 1 — Initial landing GET / delivers clean URL input and empty state', async () => {
  const { status, html, css } = await fetchHtmlAndCss('/');
  assert.equal(status, 200, `Expected 200 on GET /, got ${status}`);

  assert.match(html, /Xemini/, 'Expected Xemini branding on landing');
  assert.match(html, /Generate Slides/i, 'Expected Generate Slides submit button on landing');
  assert.match(html, /share\.gemini\.google/, 'Expected Gemini share link guidance on landing');
  assert.doesNotMatch(html, /Try sample/i, 'Sample button should not appear on landing');

  assertNoTailwind(html, css);
});

test('Tier 4: Creator workflow Step 2 — Deep-linked GET /?url=... loads studio workspace cleanly', async () => {
  const { status, html, css } = await fetchHtmlAndCss(`/?url=${encodeURIComponent(LIVE_SHORT_URL)}`);
  assert.equal(status, 200, `Expected 200 on deep-link route, got ${status}`);
  assert.match(html, /Xemini/);
  assert.doesNotMatch(html, /__next_error__/);
  assert.doesNotMatch(html, /BAILOUT_TO_CLIENT_SIDE_RENDERING/);
  assertNoTailwind(html, css);
});

test('Tier 4: Creator workflow Step 3 — Live POST /api/parse meets <8000ms latency budget and stable pagination/caption contract', async () => {
  const res = await postParse({ url: LIVE_SHORT_URL }, 10000);
  assert.equal(res.status, 200, `Expected 200 from /api/parse, got ${res.status}: ${res.text}`);
  assert.ok(
    res.durationMs < 8000,
    `Expected live /api/parse latency < 8000ms, took ${res.durationMs}ms`,
  );

  assertValidConversationSchema(res.json);
  const conv = res.json;

  // Verify fields required by downstream slide pagination and caption generation
  assert.equal(conv.title, 'Roman Bar Joke');
  assert.equal(conv.shareId, '580fe48a6bf79403b473131301d570ae');
  assert.ok(conv.turns[0].prompt.length > 0, 'First turn prompt must be available for caption hooks');
  assert.ok(conv.turns.every((t) => t.responseMarkdown.length > 0), 'Every turn must contain responseMarkdown for slides');
});
