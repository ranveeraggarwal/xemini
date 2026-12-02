import { afterEach, describe, expect, it, vi } from 'vitest';

import { GET as imageGet } from '@/app/api/image/route';
import { POST as parsePost } from '@/app/api/parse/route';
import {
  fetchAndParseGeminiShare,
  normalizeGeminiPayload,
  parseBatchExecuteResponse,
  proxyImageUrl,
} from '@/lib/gemini/parser';
import { GeminiParseError } from '@/lib/gemini/types';

const SHARE_ID = '580fe48a6bf79403b473131301d570ae';

function buildLiveStyleBatchResponse(innerPayload: unknown): string {
  const outer = [
    ['wrb.fr', 'ujx1Bf', JSON.stringify(innerPayload), null, null, null, 'generic'],
  ];
  const frameLine = JSON.stringify(outer);
  return `)]}'\n\n${frameLine.length}\n${frameLine}\n55\n[["di",91],["af.httprm",91,"-9071315931753525561",1]]\n26\n[["e",4,null,null,4334]]\n`;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('proxyImageUrl', () => {
  it('wraps allowlisted googleusercontent.com and gstatic.com URLs and upgrades http to https', () => {
    expect(
      proxyImageUrl('https://lh3.googleusercontent.com/gg/image123=s1024')
    ).toBe(
      '/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Fgg%2Fimage123%3Ds1024'
    );

    expect(
      proxyImageUrl('http://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9Gc')
    ).toBe(
      '/api/image?url=https%3A%2F%2Fencrypted-tbn0.gstatic.com%2Fimages%3Fq%3Dtbn%3AANd9Gc'
    );
  });

  it('rejects disallowed hosts, credentials, and non-443 ports', () => {
    const disallowed = [
      'https://example.com/pic.png',
      'https://googleusercontent.com.evil.com/pic.png',
      'http://169.254.169.254/latest',
      'https://user:pass@lh3.googleusercontent.com/a.png',
      'https://lh3.googleusercontent.com:8080/a.png',
      'javascript:alert(1)',
      '',
    ];

    for (const url of disallowed) {
      expect(() => proxyImageUrl(url)).toThrow(GeminiParseError);
    }
  });
});

describe('parseBatchExecuteResponse', () => {
  it('parses chunked rt=c batchexecute frame with leading anti-XSSI prefix', () => {
    const inner = [[null, [], [null, 'Test Chat']]];
    const raw = buildLiveStyleBatchResponse(inner);
    expect(parseBatchExecuteResponse(raw)).toEqual(inner);
  });

  it('parses multi-line JSON chunks inside rt=c framed responses', () => {
    const inner = [[null, [], [null, 'Multiline Chunk Chat']]];
    const outer = [
      ['wrb.fr', 'ujx1Bf', JSON.stringify(inner), null, null, null, 'generic'],
    ];
    const prettyChunk = JSON.stringify(outer, null, 2);
    const raw = `)]}'\n\n${prettyChunk.length}\n${prettyChunk}\n55\n[\n  ["di",91],\n  ["af.httprm",91,"-9071315931753525561",1]\n]\n26\n[["e",4,null,null,4334]]\n`;
    expect(parseBatchExecuteResponse(raw)).toEqual(inner);
  });

  it('throws NOT_FOUND (404) when wrb.fr ujx1Bf payload is null', () => {
    const raw = `)]}'\n\n103\n[["wrb.fr","ujx1Bf",null,null,null,[5],"generic"],["di",90]]\n`;
    expect(() => parseBatchExecuteResponse(raw)).toThrow(GeminiParseError);
    try {
      parseBatchExecuteResponse(raw);
    } catch (err) {
      expect((err as GeminiParseError).code).toBe('NOT_FOUND');
      expect((err as GeminiParseError).status).toBe(404);
    }
  });

  it('throws UPSTREAM_ERROR (502) on missing frame or malformed JSON', () => {
    expect(() => parseBatchExecuteResponse('')).toThrowError(GeminiParseError);
    expect(() => parseBatchExecuteResponse(")]}'\nnot json")).toThrowError(
      GeminiParseError
    );
    expect(() =>
      parseBatchExecuteResponse(`)]}'\n[["di",90]]`)
    ).toThrowError(GeminiParseError);
  });
});

describe('normalizeGeminiPayload', () => {
  it('normalizes live 7-tuple thoughts, metadata, timestamps, and Markdown tables', () => {
    const payload = [
      [
        null,
        [
          [
            ['c_1', 'r_1'],
            null,
            [['Tell me a joke']],
            [
              [
                [
                  null,
                  ['A Roman walks into a bar.\n\n| Col1 | Col2 |\n| --- | --- |\n| II | 5 |'],
                  null,
                  null,
                  null,
                  null,
                  null,
                  null,
                  null,
                  null,
                  null,
                  null,
                  null,
                  ...Array(24).fill(null),
                  [
                    null,
                    [
                      [[], '', '', '', [], 'Selected classic joke', 'Chose Roman numeral humor.'],
                    ],
                  ],
                ],
              ],
            ],
            [1796228530, 449439000],
          ],
        ],
        [null, 'Roman Bar Joke', null, null, null, null, null, [2, 'e6fa', 'Deeper analysis', 45]],
        SHARE_ID,
        [1796228619, 110911000],
      ],
    ];

    const result = normalizeGeminiPayload(payload, {
      shareId: SHARE_ID,
      sourceUrl: 'https://share.gemini.google/EFx6LwsVrGWZ',
    });

    expect(result.title).toBe('Roman Bar Joke');
    expect(result.modelBadge).toBe('Deeper analysis');
    expect(result.sharedAt).toBe(1796228619000);
    expect(result.turns).toHaveLength(1);
    expect(result.turns[0]).toMatchObject({
      id: 'r_1',
      index: 0,
      prompt: 'Tell me a joke',
      timestamp: 1796228530000,
      thoughts: [
        {
          title: 'Selected classic joke',
          summary: 'Chose Roman numeral humor.',
        },
      ],
    });
    expect(result.turns[0].responseMarkdown).toContain('| Col1 | Col2 |');
  });

  it('supports 2-tuple thoughts and filters empty thought entries', () => {
    const cand: unknown[] = new Array(38).fill(null);
    cand[1] = ['Hello!'];
    cand[37] = [
      null,
      [
        ['Step 1', 'Analyzed request'],
        ['', ''],
        [[], '', '', '', [], '', ''],
      ],
    ];

    const payload = [
      [
        null,
        [[['c_1', 'r_1'], null, [['Hi']], [[cand]]]],
        [null, null],
      ],
    ];

    const result = normalizeGeminiPayload(payload, {
      shareId: SHARE_ID,
      sourceUrl: `https://gemini.google.com/share/${SHARE_ID}`,
    });

    expect(result.title).toBe('Gemini Conversation');
    expect(result.modelBadge).toBeNull();
    expect(result.turns[0].thoughts).toEqual([
      { title: 'Step 1', summary: 'Analyzed request' },
    ]);
  });

  it('extracts generated and inline images and rewrites placeholder and bare URLs cleanly', () => {
    const genImgUrl = 'https://lh3.googleusercontent.com/gg/generated_cat=s1024';
    const inlineImgUrl = 'https://encrypted-tbn0.gstatic.com/images?q=tbn:cat';

    const cand: unknown[] = new Array(13).fill(null);
    cand[1] = [
      'Here is a generated image:\nhttp://googleusercontent.com/image_generation_content/0\n\nAnd an already wrapped one:\n![My Cat](http://googleusercontent.com/image_generation_content/1)\n\nAnd a bracket placeholder:\n[Image of orange tabby]\n\nAnd a bare link: https://lh3.googleusercontent.com/gg/extra_photo',
    ];

    const mediaBlock: unknown[] = new Array(8).fill(null);
    mediaBlock[7] = [
      [[genImgUrl, 1024, 1024], 'http://googleusercontent.com/image_generation_content/0', 'Generated cat'],
      [
        ['https://lh3.googleusercontent.com/gg/second_cat', 512, 512],
        'http://googleusercontent.com/image_generation_content/1',
      ],
      ['https://evil.example.com/bad.png', 'http://googleusercontent.com/image_generation_content/2'],
    ];
    mediaBlock[1] = [
      [[inlineImgUrl, 400, 300], '[Image of orange tabby]', 'Orange tabby inline'],
    ];
    cand[12] = mediaBlock;

    const payload = [
      [null, [[['c_1', 'r_1'], null, [['Draw a cat']], [[cand]]]], [null, 'Cat Art']],
    ];

    const result = normalizeGeminiPayload(payload, {
      shareId: SHARE_ID,
      sourceUrl: `https://gemini.google.com/share/${SHARE_ID}`,
    });

    const turn = result.turns[0];
    expect(turn.media).toHaveLength(3);
    expect(turn.media[0]).toMatchObject({
      url: `/api/image?url=${encodeURIComponent(genImgUrl)}`,
      alt: 'Generated cat',
      width: 1024,
      height: 1024,
    });
    expect(turn.media[2]).toMatchObject({
      url: `/api/image?url=${encodeURIComponent(inlineImgUrl)}`,
      width: 400,
      height: 300,
    });

    // No raw googleusercontent image URLs or unreplaced placeholders remain
    expect(turn.responseMarkdown).not.toContain('image_generation_content/0');
    expect(turn.responseMarkdown).not.toContain('[Image of orange tabby]');
    expect(turn.responseMarkdown).not.toContain('![My Cat](![');
    expect(turn.responseMarkdown).toContain(
      `![Generated cat](/api/image?url=${encodeURIComponent(genImgUrl)})`
    );
    expect(turn.responseMarkdown).toContain(
      `![My Cat](/api/image?url=${encodeURIComponent('https://lh3.googleusercontent.com/gg/second_cat')})`
    );
    expect(turn.responseMarkdown).toContain(
      `And a bare link: ![Image](/api/image?url=${encodeURIComponent('https://lh3.googleusercontent.com/gg/extra_photo')})`
    );
  });

  it('embeds bare image URLs as images but leaves link targets, punctuation, and code intact', () => {
    const bareUrl = 'https://lh3.googleusercontent.com/gg/bare_photo';
    const linkUrl = 'https://lh3.googleusercontent.com/gg/linked_photo';
    const codeUrl = 'https://www.gstatic.com/firebasejs/10.0.0/firebase-app.js';

    const cand: unknown[] = new Array(13).fill(null);
    cand[1] = [
      [
        `Photo: ${bareUrl}.`,
        `See [the original](${linkUrl}) for details.`,
        `Load it with \`curl ${codeUrl}\` first.`,
        '```bash',
        `wget ${codeUrl}`,
        '```',
      ].join('\n'),
    ];

    const payload = [
      [null, [[['c_1', 'r_1'], null, [['Show photo']], [[cand]]]], [null, 'Photo']],
    ];

    const md = normalizeGeminiPayload(payload, {
      shareId: SHARE_ID,
      sourceUrl: `https://gemini.google.com/share/${SHARE_ID}`,
    }).turns[0].responseMarkdown;

    expect(md).toContain(
      `Photo: ![Image](/api/image?url=${encodeURIComponent(bareUrl)}).`
    );
    expect(md).toContain(
      `See [the original](/api/image?url=${encodeURIComponent(linkUrl)}) for details.`
    );
    expect(md).toContain(`Load it with \`curl ${codeUrl}\` first.`);
    expect(md).toContain(`\`\`\`bash\nwget ${codeUrl}\n\`\`\``);
  });

  it('rewrites 11+ generated image placeholders (/1 and /10) without prefix corruption', () => {
    const mediaEntries: unknown[] = [];
    const lines: string[] = [];

    for (let i = 0; i < 11; i++) {
      const targetUrl = `https://lh3.googleusercontent.com/gg/gen_${i}`;
      const placeholder = `http://googleusercontent.com/image_generation_content/${i}`;
      mediaEntries.push([[targetUrl, 512, 512], placeholder, `Image ${i}`]);
      lines.push(`Item ${i}: ${placeholder}`);
    }

    const cand: unknown[] = new Array(13).fill(null);
    cand[1] = [lines.join('\n')];
    const mediaBlock: unknown[] = new Array(8).fill(null);
    mediaBlock[7] = mediaEntries;
    cand[12] = mediaBlock;

    const payload = [
      [null, [[['c_1', 'r_1'], null, [['Many images']], [[cand]]]], [null, 'Gallery']],
    ];

    const result = normalizeGeminiPayload(payload, {
      shareId: SHARE_ID,
      sourceUrl: `https://gemini.google.com/share/${SHARE_ID}`,
    });

    const md = result.turns[0].responseMarkdown;
    expect(result.turns[0].media).toHaveLength(11);
    expect(md).toContain(
      `Item 1: ![Image 1](/api/image?url=${encodeURIComponent('https://lh3.googleusercontent.com/gg/gen_1')})`
    );
    expect(md).toContain(
      `Item 10: ![Image 10](/api/image?url=${encodeURIComponent('https://lh3.googleusercontent.com/gg/gen_10')})`
    );
    expect(md).not.toContain('gen_1)0');
    expect(md).not.toContain('image_generation_content/');
  });

  it('preserves $&, $100, and $$ literally in image alt text without replacement-token expansion', () => {
    const genUrl = 'https://lh3.googleusercontent.com/gg/cash_note';
    const cand: unknown[] = new Array(13).fill(null);
    cand[1] = ['Look: http://googleusercontent.com/image_generation_content/0'];
    const mediaBlock: unknown[] = new Array(8).fill(null);
    mediaBlock[7] = [
      [
        [genUrl, 800, 600],
        'http://googleusercontent.com/image_generation_content/0',
        'A $& $100 $$ bill',
      ],
    ];
    cand[12] = mediaBlock;

    const payload = [
      [null, [[['c_1', 'r_1'], null, [['Draw cash']], [[cand]]]], [null, 'Cash']],
    ];

    const result = normalizeGeminiPayload(payload, {
      shareId: SHARE_ID,
      sourceUrl: `https://gemini.google.com/share/${SHARE_ID}`,
    });

    expect(result.turns[0].responseMarkdown).toBe(
      `Look: ![A $& $100 $$ bill](/api/image?url=${encodeURIComponent(genUrl)})`
    );
  });

  it('filters completely empty turns and throws NOT_FOUND when zero valid turns remain', () => {
    const payload = [
      [
        null,
        [
          [['c_1', 'r_1'], null, [['   ']], [[new Array(2).fill(null)]]],
          [['c_2', 'r_2'], null, [['Valid']], [[[null, ['Answer']]]]],
        ],
        [null, 'Filtered Chat'],
      ],
    ];

    const result = normalizeGeminiPayload(payload, {
      shareId: SHARE_ID,
      sourceUrl: `https://gemini.google.com/share/${SHARE_ID}`,
    });
    expect(result.turns).toHaveLength(1);
    expect(result.turns[0].index).toBe(0);

    const emptyPayload = [
      [null, [[['c_1', 'r_1'], null, [['']], [[new Array(2).fill(null)]]]], [null, 'Empty']],
    ];
    expect(() =>
      normalizeGeminiPayload(emptyPayload, {
        shareId: SHARE_ID,
        sourceUrl: `https://gemini.google.com/share/${SHARE_ID}`,
      })
    ).toThrowError(GeminiParseError);
  });

  it('throws UPSTREAM_ERROR on malformed payload structure', () => {
    expect(() =>
      normalizeGeminiPayload({ invalid: true }, {
        shareId: SHARE_ID,
        sourceUrl: `https://gemini.google.com/share/${SHARE_ID}`,
      })
    ).toThrowError(GeminiParseError);
  });
});

describe('fetchAndParseGeminiShare', () => {
  it('resolves shortlink, posts ujx1Bf batchexecute RPC, and returns normalized conversation', async () => {
    const rpcPayload = [
      [
        null,
        [[['c_1', 'r_1'], null, [['Hi']], [[[null, ['Hello there!']]]]]],
        [null, 'Greeting'],
      ],
    ];

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 301,
          headers: {
            location: `https://gemini.google.com/share/${SHARE_ID}`,
          },
        })
      )
      .mockResolvedValueOnce(
        new Response(buildLiveStyleBatchResponse(rpcPayload), { status: 200 })
      );

    const conversation = await fetchAndParseGeminiShare(
      'https://share.gemini.google/EFx6LwsVrGWZ',
      { fetchImpl: fetchMock as unknown as typeof fetch }
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, postInit] = fetchMock.mock.calls[1];
    expect(postInit?.method).toBe('POST');
    expect(String(postInit?.body)).toContain(encodeURIComponent(SHARE_ID));
    expect(conversation.title).toBe('Greeting');
    expect(conversation.turns[0].responseMarkdown).toBe('Hello there!');
  });

  it('aborts stalled response body reading with 504 TIMEOUT', async () => {
    const stalledStream = new ReadableStream<Uint8Array>({
      start() {
        // Intentionally never enqueue or close to simulate stalled stream
      },
    });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(stalledStream, {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      })
    );

    await expect(
      fetchAndParseGeminiShare(`https://gemini.google.com/share/${SHARE_ID}`, {
        fetchImpl: fetchMock as unknown as typeof fetch,
        timeoutMs: 25,
      })
    ).rejects.toMatchObject({
      code: 'TIMEOUT',
      status: 504,
    });
  });
});

describe('API route handlers', () => {
  it('POST /api/parse validates request body and maps errors', async () => {
    const invalidJsonReq = new Request('http://localhost/api/parse', {
      method: 'POST',
      body: '{bad',
    });
    const invalidJsonRes = await parsePost(invalidJsonReq);
    expect(invalidJsonRes.status).toBe(400);

    const tooLongReq = new Request('http://localhost/api/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: `https://gemini.google.com/share/${'a'.repeat(2100)}` }),
    });
    const tooLongRes = await parsePost(tooLongReq);
    expect(tooLongRes.status).toBe(400);

    const ssrfReq = new Request('http://localhost/api/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'http://169.254.169.254/latest/meta-data/' }),
    });
    const ssrfRes = await parsePost(ssrfReq);
    expect(ssrfRes.status).toBe(400);
    expect(await ssrfRes.json()).toMatchObject({ code: 'INVALID_URL' });
  });

  it('POST /api/parse maps upstream AbortError timeout to 504 TIMEOUT', async () => {
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abortErr));

    const timeoutReq = new Request('http://localhost/api/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: `https://gemini.google.com/share/${SHARE_ID}`,
      }),
    });
    const timeoutRes = await parsePost(timeoutReq);
    expect(timeoutRes.status).toBe(504);
    expect(await timeoutRes.json()).toMatchObject({ code: 'TIMEOUT' });
  });

  it('GET /api/image enforces SSRF allowlist, MIME type, size limit, and caching headers', async () => {
    // Missing / disallowed URL -> 400
    const badRes = await imageGet(
      new Request('http://localhost/api/image?url=https%3A%2F%2Fevil.com%2Fa.png')
    );
    expect(badRes.status).toBe(400);

    // Non-https URL -> 400
    const httpRes = await imageGet(
      new Request(
        'http://localhost/api/image?url=http%3A%2F%2Flh3.googleusercontent.com%2Fa.png'
      )
    );
    expect(httpRes.status).toBe(400);

    // Non-image Content-Type -> 415
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('<html>nope</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        })
      )
    );
    const mimeRes = await imageGet(
      new Request(
        'http://localhost/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Fa.png'
      )
    );
    expect(mimeRes.status).toBe(415);

    // Oversized Content-Length -> 413
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(new Uint8Array(10), {
          status: 200,
          headers: {
            'Content-Type': 'image/png',
            'Content-Length': String(11 * 1024 * 1024),
          },
        })
      )
    );
    const largeRes = await imageGet(
      new Request(
        'http://localhost/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Fa.png'
      )
    );
    expect(largeRes.status).toBe(413);

    // Valid image -> 200 with cache and CSP headers
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(pngBytes, {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        })
      )
    );
    const okRes = await imageGet(
      new Request(
        'http://localhost/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Fa.png'
      )
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('Content-Type')).toBe('image/png');
    expect(okRes.headers.get('Cache-Control')).toBe('public, max-age=3600');
    expect(okRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(okRes.headers.get('Content-Security-Policy')).toBe(
      "sandbox; default-src 'none'"
    );
    expect(new Uint8Array(await okRes.arrayBuffer())).toEqual(pngBytes);
  });

  it('GET /api/image rejects chunked ReadableStream > 10MB without Content-Length (413)', async () => {
    const oneMbChunk = new Uint8Array(1024 * 1024);
    let sentChunks = 0;
    const largeStream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sentChunks >= 11) {
          controller.close();
          return;
        }
        sentChunks++;
        controller.enqueue(oneMbChunk);
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(largeStream, {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        })
      )
    );

    const res = await imageGet(
      new Request(
        'http://localhost/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Fstream.png'
      )
    );
    expect(res.status).toBe(413);
  });

  it('GET /api/image follows 2-hop allowlisted redirects and rejects SSRF redirects', async () => {
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const redirectSuccessFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: 'https://lh4.googleusercontent.com/hop1' },
        })
      )
      .mockResolvedValueOnce(
        new Response(null, {
          status: 301,
          headers: { location: 'https://encrypted-tbn0.gstatic.com/final.png' },
        })
      )
      .mockResolvedValueOnce(
        new Response(pngBytes, {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        })
      );

    vi.stubGlobal('fetch', redirectSuccessFetch);
    const okRes = await imageGet(
      new Request(
        'http://localhost/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Fstart.png'
      )
    );
    expect(redirectSuccessFetch).toHaveBeenCalledTimes(3);
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('Content-Security-Policy')).toBe(
      "sandbox; default-src 'none'"
    );
    expect(new Uint8Array(await okRes.arrayBuffer())).toEqual(pngBytes);

    // SSRF redirect rejection -> 400
    const ssrfRedirectFetch = vi.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: 'http://169.254.169.254/latest/meta-data/' },
      })
    );
    vi.stubGlobal('fetch', ssrfRedirectFetch);

    const ssrfRes = await imageGet(
      new Request(
        'http://localhost/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Fstart.png'
      )
    );
    expect(ssrfRedirectFetch).toHaveBeenCalledTimes(1);
    expect(ssrfRes.status).toBe(400);
    expect(await ssrfRes.json()).toMatchObject({ code: 'INVALID_URL' });
  });

  it('GET /api/image aborts stalled body stream with 504 TIMEOUT', async () => {
    vi.useFakeTimers();
    const stalledStream = new ReadableStream<Uint8Array>({
      start() {
        // Intentionally never enqueue or close
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(stalledStream, {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        })
      )
    );

    const pendingRes = imageGet(
      new Request(
        'http://localhost/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Fstalled.png'
      )
    );
    await vi.advanceTimersByTimeAsync(8500);
    const res = await pendingRes;
    expect(res.status).toBe(504);
    expect(await res.json()).toMatchObject({ code: 'TIMEOUT' });
  });
});
