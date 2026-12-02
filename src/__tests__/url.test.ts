import { describe, expect, it, vi } from 'vitest';

import { GeminiParseError } from '@/lib/gemini/types';
import {
  extractCandidateUrl,
  extractShareIdFromUrl,
  resolveShareId,
  validateGeminiShareUrl,
} from '@/lib/gemini/url';

const VALID_SHARE_ID = '580fe48a6bf79403b473131301d570ae';

describe('extractCandidateUrl', () => {
  it('returns null for empty, whitespace, or non-string input', () => {
    expect(extractCandidateUrl('')).toBeNull();
    expect(extractCandidateUrl('   \n\t  ')).toBeNull();
    // @ts-expect-error testing runtime guard
    expect(extractCandidateUrl(null)).toBeNull();
  });

  it('extracts URL from surrounding text and prepends https:// when scheme omitted', () => {
    expect(
      extractCandidateUrl('Check this out share.gemini.google/EFx6LwsVrGWZ lol')
    ).toBe('https://share.gemini.google/EFx6LwsVrGWZ');

    expect(
      extractCandidateUrl(`gemini.google.com/share/${VALID_SHARE_ID}`)
    ).toBe(`https://gemini.google.com/share/${VALID_SHARE_ID}`);

    expect(extractCandidateUrl('g.co/gemini/share/abc123')).toBe(
      'https://g.co/gemini/share/abc123'
    );

    expect(extractCandidateUrl('domain.tld/path')).toBe(
      'https://domain.tld/path'
    );
  });

  it('does not mistake prose labels like "Link:" for URI schemes', () => {
    expect(
      extractCandidateUrl('Link: https://share.gemini.google/EFx6LwsVrGWZ')
    ).toBe('https://share.gemini.google/EFx6LwsVrGWZ');
    expect(
      extractCandidateUrl('Re: share.gemini.google/EFx6LwsVrGWZ')
    ).toBe('https://share.gemini.google/EFx6LwsVrGWZ');
    expect(
      extractCandidateUrl('Source:https://share.gemini.google/EFx6LwsVrGWZ')
    ).toBe('https://share.gemini.google/EFx6LwsVrGWZ');
    expect(extractCandidateUrl('mailto:someone@example.com')).toBeNull();
    expect(extractCandidateUrl('tel:+15555550100')).toBeNull();
  });

  it('prefers the Gemini share link over earlier domain-like tokens in prose', () => {
    expect(
      extractCandidateUrl(
        'Asked Gemini about Node.js streams: https://share.gemini.google/EFx6LwsVrGWZ'
      )
    ).toBe('https://share.gemini.google/EFx6LwsVrGWZ');
    expect(
      extractCandidateUrl(
        `ping me@example.com re gemini.google.com/share/${VALID_SHARE_ID}`
      )
    ).toBe(`https://gemini.google.com/share/${VALID_SHARE_ID}`);
    expect(
      validateGeminiShareUrl(
        'See README.md, then open https://share.gemini.google/EFx6LwsVrGWZ.'
      ).toString()
    ).toBe('https://share.gemini.google/EFx6LwsVrGWZ');

    // Without any share link, the first candidate is still returned
    expect(extractCandidateUrl('Node.js and https://example.com/a')).toBe(
      'https://Node.js'
    );
  });

  it('strips trailing and surrounding punctuation cleanly', () => {
    expect(
      extractCandidateUrl(
        `See (https://gemini.google.com/share/${VALID_SHARE_ID})!`
      )
    ).toBe(`https://gemini.google.com/share/${VALID_SHARE_ID}`);

    expect(
      extractCandidateUrl(
        `"https://share.gemini.google/EFx6LwsVrGWZ", she said.`
      )
    ).toBe('https://share.gemini.google/EFx6LwsVrGWZ');
  });

  it('rejects dangerous non-HTTP(S) schemes', () => {
    expect(extractCandidateUrl('javascript:alert(1)')).toBeNull();
    expect(extractCandidateUrl('  JAVASCRIPT:alert(document.cookie)')).toBeNull();
    expect(extractCandidateUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(extractCandidateUrl('file:///etc/passwd')).toBeNull();
    expect(extractCandidateUrl('vbscript:msgbox(1)')).toBeNull();
    expect(extractCandidateUrl('about:blank')).toBeNull();
    expect(extractCandidateUrl('blob:https://gemini.google.com/123')).toBeNull();
    expect(extractCandidateUrl('ftp://share.gemini.google/EFx6LwsVrGWZ')).toBeNull();
    expect(
      extractCandidateUrl('click javascript:https://share.gemini.google/EFx6LwsVrGWZ')
    ).toBeNull();
  });
});

describe('validateGeminiShareUrl', () => {
  it('accepts allowlisted share.gemini.google, gemini.google.com, and g.co URLs', () => {
    const shortUrl = validateGeminiShareUrl('https://share.gemini.google/EFx6LwsVrGWZ');
    expect(shortUrl.toString()).toBe('https://share.gemini.google/EFx6LwsVrGWZ');

    const canonical = validateGeminiShareUrl(
      `https://gemini.google.com/share/${VALID_SHARE_ID}?social_preview=true`
    );
    expect(canonical.hostname).toBe('gemini.google.com');

    const preview = validateGeminiShareUrl(
      `https://gemini.google.com/social_preview/share/${VALID_SHARE_ID}`
    );
    expect(preview.pathname).toBe(`/social_preview/share/${VALID_SHARE_ID}`);

    const gcoGemini = validateGeminiShareUrl('https://g.co/gemini/share/abc12');
    expect(gcoGemini.hostname).toBe('g.co');

    const gcoBard = validateGeminiShareUrl('https://g.co/bard/share/abc12');
    expect(gcoBard.pathname).toBe('/bard/share/abc12');
  });

  it('upgrades http: on allowlisted hosts to https:', () => {
    const upgraded = validateGeminiShareUrl('http://share.gemini.google/EFx6LwsVrGWZ');
    expect(upgraded.protocol).toBe('https:');
    expect(upgraded.toString()).toBe('https://share.gemini.google/EFx6LwsVrGWZ');
  });

  it('rejects credentials, non-standard ports, and SSRF targets', () => {
    const badInputs = [
      'http://169.254.169.254/latest/meta-data/',
      'http://127.0.0.1:3000/api/parse',
      'http://localhost/share/12345678',
      'https://[::1]/share/12345678',
      'https://evil.com/share/12345678',
      'https://share.gemini.google.evil.com/EFx6LwsVrGWZ',
      'https://g.co/evil/123',
      `https://user:pass@gemini.google.com/share/${VALID_SHARE_ID}`,
      'https://user@share.gemini.google/EFx6LwsVrGWZ',
      'https://share.gemini.google:8080/EFx6LwsVrGWZ',
      `https://gemini.google.com:80/share/${VALID_SHARE_ID}`,
      'https://gemini.google.com/share/short',
      'https://gemini.google.com/app/12345678',
      'javascript:alert(1)',
    ];

    for (const input of badInputs) {
      expect(() => validateGeminiShareUrl(input)).toThrow(GeminiParseError);
      try {
        validateGeminiShareUrl(input);
      } catch (err) {
        expect(err).toBeInstanceOf(GeminiParseError);
        expect((err as GeminiParseError).code).toBe('INVALID_URL');
        expect((err as GeminiParseError).status).toBe(400);
      }
    }
  });
});

describe('extractShareIdFromUrl', () => {
  it('extracts shareId from gemini.google.com/share and /social_preview/share', () => {
    expect(
      extractShareIdFromUrl(
        new URL(`https://gemini.google.com/share/${VALID_SHARE_ID}`)
      )
    ).toBe(VALID_SHARE_ID);

    expect(
      extractShareIdFromUrl(
        new URL(`https://gemini.google.com/social_preview/share/${VALID_SHARE_ID}/`)
      )
    ).toBe(VALID_SHARE_ID);

    expect(
      extractShareIdFromUrl(new URL('https://share.gemini.google/EFx6LwsVrGWZ'))
    ).toBeNull();
  });
});

describe('resolveShareId', () => {
  it('resolves direct gemini.google.com share URLs without making network calls', async () => {
    const fetchMock = vi.fn();
    const res = await resolveShareId(
      `https://gemini.google.com/share/${VALID_SHARE_ID}`,
      { fetchImpl: fetchMock as unknown as typeof fetch }
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(res).toEqual({
      shareId: VALID_SHARE_ID,
      canonicalUrl: `https://gemini.google.com/share/${VALID_SHARE_ID}`,
      sourceUrl: `https://gemini.google.com/share/${VALID_SHARE_ID}`,
    });
  });

  it('resolves short share.gemini.google redirect manually', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 301,
        headers: {
          location: `https://gemini.google.com/share/${VALID_SHARE_ID}?social_preview=true`,
        },
      })
    );

    const res = await resolveShareId(
      'https://share.gemini.google/EFx6LwsVrGWZ',
      { fetchImpl: fetchMock as unknown as typeof fetch }
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://share.gemini.google/EFx6LwsVrGWZ',
      expect.objectContaining({ method: 'HEAD', redirect: 'manual' })
    );
    expect(res.shareId).toBe(VALID_SHARE_ID);
    expect(res.canonicalUrl).toBe(`https://gemini.google.com/share/${VALID_SHARE_ID}`);
  });

  it('falls back to GET when HEAD returns 405', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: {
            location: `https://gemini.google.com/share/${VALID_SHARE_ID}`,
          },
        })
      );

    const res = await resolveShareId('https://g.co/gemini/share/abc123', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1]?.method).toBe('HEAD');
    expect(fetchMock.mock.calls[1][1]?.method).toBe('GET');
    expect(res.shareId).toBe(VALID_SHARE_ID);
  });

  it('throws NOT_FOUND (404) on 404 or 410 shortlinks', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, { status: 404 })
    );

    await expect(
      resolveShareId('https://share.gemini.google/nonexistent123', {
        fetchImpl: fetchMock as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });
  });

  it('blocks SSRF redirects to private IPs or non-allowlisted domains', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: 'http://10.0.0.1/internal' },
      })
    );

    await expect(
      resolveShareId('https://share.gemini.google/EFx6LwsVrGWZ', {
        fetchImpl: fetchMock as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({
      code: 'INVALID_URL',
      status: 400,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('throws UPSTREAM_ERROR when redirects exceed max 4 hops', async () => {
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'https://share.gemini.google/nextHop123' },
      })
    );

    await expect(
      resolveShareId('https://share.gemini.google/EFx6LwsVrGWZ', {
        fetchImpl: fetchMock as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({
      code: 'UPSTREAM_ERROR',
      status: 502,
    });
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('throws TIMEOUT (504) on AbortError', async () => {
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    const fetchMock = vi.fn().mockRejectedValue(abortErr);

    await expect(
      resolveShareId('https://share.gemini.google/EFx6LwsVrGWZ', {
        fetchImpl: fetchMock as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({
      code: 'TIMEOUT',
      status: 504,
    });
  });
});
