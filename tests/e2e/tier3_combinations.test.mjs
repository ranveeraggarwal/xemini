import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertValidConversationSchema,
  fetchHtmlAndCss,
  postParse,
} from './helpers.mjs';

const LIVE_SHORT_URL = 'https://share.gemini.google/EFx6LwsVrGWZ';

test('Tier 3: Live Roman Bar Joke payload pairs metadata, 3 turns, populated thoughts, and multi-bullet Turn 2', async () => {
  const res = await postParse({ url: LIVE_SHORT_URL });
  assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.text}`);
  assertValidConversationSchema(res.json);

  const data = res.json;
  assert.equal(data.title, 'Roman Bar Joke');
  assert.equal(data.modelBadge, 'Deeper analysis');
  assert.equal(data.turns.length, 3, `Expected 3 turns, got ${data.turns.length}`);

  for (const [idx, turn] of data.turns.entries()) {
    assert.ok(
      turn.thoughts.length > 0,
      `Expected non-empty thoughts on turn ${idx}, got 0`,
    );
    for (const [tIdx, thought] of turn.thoughts.entries()) {
      assert.ok(
        thought.title.trim().length > 0,
        `Expected non-empty thought title on turn ${idx} thought ${tIdx}`,
      );
      assert.ok(
        thought.summary.trim().length > 0,
        `Expected non-empty thought summary on turn ${idx} thought ${tIdx}`,
      );
    }
  }

  const turn2Bullets = data.turns[2].responseMarkdown.match(/^\s*[-*]\s+.+/gm) || [];
  assert.ok(
    turn2Bullets.length >= 3,
    `Expected Turn 2 to contain multi-bullet Markdown response, found ${turn2Bullets.length} bullets`,
  );
});

test('Tier 3: Deep-link GET /?url=... pairs cleanly with served CSS for all themes, densities, and aspect ratios', async () => {
  const { status, html, css } = await fetchHtmlAndCss(`/?url=${encodeURIComponent(LIVE_SHORT_URL)}`);
  assert.equal(status, 200, `Expected 200 for deep-linked studio route, got ${status}`);
  assert.ok(html.length > 500, 'Expected non-empty studio shell HTML');
  assert.doesNotMatch(html, /__next_error__/);
  assert.match(html, /Xemini/);

  const fontSurface = `${html}\n${css}`;
  assert.ok(
    /--font-(?:jakarta|inter|mono|display|sans)/i.test(fontSurface) || /_next\/static\/media\/.+\.woff2/i.test(fontSurface),
    'Expected self-hosted font variables or woff2 assets in deep-linked response',
  );

  const combined = `${css}\n${html}`;

  for (const theme of ['gemini-light', 'gemini-dark', 'editorial-paper', 'midnight-studio']) {
    assert.match(
      combined,
      new RegExp(`data-card-theme\\s*=\\s*["']?${theme}["']?`),
      `Missing CSS selector for theme "${theme}"`,
    );
  }

  for (const density of ['punchy', 'balanced', 'compact']) {
    assert.match(
      combined,
      new RegExp(`data-font-density\\s*=\\s*["']?${density}["']?`),
      `Missing CSS selector for font density "${density}"`,
    );
  }

  for (const ratio of ['1:1', '4:5', '16:9', 'auto']) {
    const escapedRatio = ratio.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(
      combined,
      new RegExp(`data-aspect-ratio\\s*=\\s*["']?${escapedRatio}["']?`),
      `Missing CSS selector for aspect ratio "${ratio}"`,
    );
  }
});
