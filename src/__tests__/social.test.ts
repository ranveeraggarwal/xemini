import { describe, expect, it } from 'vitest';
import type { GeminiConversation } from '@/lib/gemini/types';
import { SAMPLE_CONVERSATION } from '@/lib/sample';
import {
  PLATFORM_LIMITS,
  buildThreadsIntentUrl,
  buildXIntentUrl,
  generateCaptionPresets,
  measureSocialText,
} from '@/lib/share/social';

describe('buildXIntentUrl & buildThreadsIntentUrl', () => {
  it('encodes special characters, newlines, emojis, and URLs cleanly', () => {
    const text = 'Check this out 🚀\nLine 2 & 100% #Gemini?\nhttps://share.gemini.google/EFx6LwsVrGWZ';
    const xUrl = buildXIntentUrl(text);
    const threadsUrl = buildThreadsIntentUrl(text);

    expect(xUrl.startsWith('https://x.com/intent/tweet?text=')).toBe(true);
    expect(threadsUrl.startsWith('https://www.threads.net/intent/post?text=')).toBe(true);

    const parsedX = new URL(xUrl);
    const parsedThreads = new URL(threadsUrl);
    expect(parsedX.searchParams.get('text')).toBe(text);
    expect(parsedThreads.searchParams.get('text')).toBe(text);
  });
});

describe('generateCaptionPresets', () => {
  it('includes thought-peek and appends sourceUrl when thoughts and includeShareLink are true', () => {
    const presets = generateCaptionPresets(SAMPLE_CONVERSATION, true);
    const ids = presets.map((p) => p.id);

    expect(ids).toEqual(['prompt-hook', 'punchline', 'thought-peek', 'minimal']);
    for (const preset of presets) {
      expect(preset.text).toContain(SAMPLE_CONVERSATION.sourceUrl);
      expect(preset.label.length).toBeGreaterThan(0);
    }

    const thoughtPreset = presets.find((p) => p.id === 'thought-peek');
    expect(thoughtPreset?.text).toContain('Selected witty database joke');
  });

  it('omits sourceUrl when includeShareLink is false', () => {
    const presets = generateCaptionPresets(SAMPLE_CONVERSATION, false);
    for (const preset of presets) {
      expect(preset.text).not.toContain(SAMPLE_CONVERSATION.sourceUrl);
      expect(preset.text).not.toContain('share.gemini.google');
    }
  });

  it('omits thought-peek when no turn has thoughts', () => {
    const noThoughtsConv: GeminiConversation = {
      ...SAMPLE_CONVERSATION,
      turns: SAMPLE_CONVERSATION.turns.map((turn) => ({
        ...turn,
        thoughts: [],
      })),
    };

    const presets = generateCaptionPresets(noThoughtsConv, false);
    expect(presets.map((p) => p.id)).toEqual([
      'prompt-hook',
      'punchline',
      'minimal',
    ]);
  });

  it('handles conversations with empty turns gracefully', () => {
    const emptyConv: GeminiConversation = {
      shareId: 'empty123',
      sourceUrl: 'https://gemini.google.com/share/empty123',
      title: 'Empty Chat',
      modelBadge: null,
      turns: [],
    };

    const presetsWithLink = generateCaptionPresets(emptyConv, true);
    expect(presetsWithLink.map((p) => p.id)).toEqual([
      'prompt-hook',
      'punchline',
      'minimal',
    ]);
    for (const preset of presetsWithLink) {
      expect(preset.text).toContain('Empty Chat');
      expect(preset.text).toContain(emptyConv.sourceUrl);
    }

    const presetsNoLink = generateCaptionPresets(emptyConv, false);
    for (const preset of presetsNoLink) {
      expect(preset.text).not.toContain(emptyConv.sourceUrl);
    }
  });
});

describe('measureSocialText & PLATFORM_LIMITS', () => {
  it('exposes exact X and Threads platform limits', () => {
    expect(PLATFORM_LIMITS).toEqual({
      x: 280,
      threads: 500,
      xMaxImages: 4,
      threadsMaxImages: 20,
    });
  });

  it('measures empty, boundary (280/500), and over-limit (281/501) texts accurately', () => {
    expect(measureSocialText('')).toEqual({
      length: 0,
      xRemaining: 280,
      threadsRemaining: 500,
      xOverLimit: false,
      threadsOverLimit: false,
    });

    expect(measureSocialText('a'.repeat(280))).toEqual({
      length: 280,
      xRemaining: 0,
      threadsRemaining: 220,
      xOverLimit: false,
      threadsOverLimit: false,
    });

    expect(measureSocialText('a'.repeat(281))).toEqual({
      length: 281,
      xRemaining: -1,
      threadsRemaining: 219,
      xOverLimit: true,
      threadsOverLimit: false,
    });

    expect(measureSocialText('b'.repeat(500))).toEqual({
      length: 500,
      xRemaining: -220,
      threadsRemaining: 0,
      xOverLimit: true,
      threadsOverLimit: false,
    });

    expect(measureSocialText('b'.repeat(501))).toEqual({
      length: 501,
      xRemaining: -221,
      threadsRemaining: -1,
      xOverLimit: true,
      threadsOverLimit: true,
    });
  });
});

describe('surrogate-pair safety & markdown stripping', () => {
  const loneSurrogateRe =
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

  it('never splits non-BMP emojis during truncation or throws URIError in intent URLs', () => {
    const emojiConv: GeminiConversation = {
      shareId: 'emoji-boundary',
      sourceUrl: 'https://share.gemini.google/EmojiTest1',
      title: `${'T'.repeat(39)}🔥${'Z'.repeat(20)}`,
      modelBadge: 'Pro',
      turns: [
        {
          id: 'e1',
          index: 0,
          prompt: `${'a'.repeat(108)}🚀${'b'.repeat(25)}`,
          responseMarkdown: `${'c'.repeat(88)}🧠${'d'.repeat(120)}`,
          thoughts: [
            {
              title: `${'x'.repeat(58)}🔥${'y'.repeat(20)}`,
              summary: `${'m'.repeat(143)}🚀${'n'.repeat(30)}`,
            },
          ],
          media: [],
        },
      ],
    };

    const presets = generateCaptionPresets(emojiConv, true);
    expect(presets.length).toBe(4);
    for (const preset of presets) {
      expect(loneSurrogateRe.test(preset.text)).toBe(false);
      expect(() => buildXIntentUrl(preset.text)).not.toThrow();
      expect(() => buildThreadsIntentUrl(preset.text)).not.toThrow();
      const xUrl = buildXIntentUrl(preset.text);
      const tUrl = buildThreadsIntentUrl(preset.text);
      expect(new URL(xUrl).searchParams.get('text')).toBe(preset.text);
      expect(new URL(tUrl).searchParams.get('text')).toBe(preset.text);
    }
  });

  it('sanitizes raw lone surrogates passed directly to buildXIntentUrl and buildThreadsIntentUrl', () => {
    const malformed = `Bad high \uD83D and bad low \uDE80 plus valid 🚀`;
    expect(() => buildXIntentUrl(malformed)).not.toThrow();
    expect(() => buildThreadsIntentUrl(malformed)).not.toThrow();

    const decodedX = new URL(buildXIntentUrl(malformed)).searchParams.get('text')!;
    const decodedThreads = new URL(buildThreadsIntentUrl(malformed)).searchParams.get('text')!;
    expect(loneSurrogateRe.test(decodedX)).toBe(false);
    expect(loneSurrogateRe.test(decodedThreads)).toBe(false);
    expect(decodedX).toContain('🚀');
    expect(decodedThreads).toContain('🚀');
  });

  it('strips rich markdown syntax cleanly and truncates >500-char inputs', () => {
    const longMd = [
      '## Key Findings',
      '',
      '> Quoted insight with **bold**, ~~struck~~, and `inlineCode` plus [a link](https://example.com).',
      '',
      '![Embedded chart](/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Fchart.png)',
      '',
      '```ts',
      'const hiddenCodeFence = true;',
      '```',
      '',
      '~~~bash',
      'echo "hidden tilde fence"',
      '~~~',
      '',
      '| Metric | Value |',
      '| --- | --- |',
      '| Speed | Fast |',
      '',
      `Long tail summary: ${'word '.repeat(130)}`,
    ].join('\n');

    const conv: GeminiConversation = {
      shareId: 'md-strip',
      sourceUrl: 'https://gemini.google.com/share/md-strip',
      title: 'Markdown Cleanup',
      modelBadge: null,
      turns: [
        {
          id: 't1',
          index: 0,
          prompt: `Tell me everything about ${'topic '.repeat(120)}`,
          responseMarkdown: longMd,
          thoughts: [],
          media: [],
        },
      ],
    };

    const presets = generateCaptionPresets(conv, false);
    const promptHook = presets.find((p) => p.id === 'prompt-hook')!;
    const punchline = presets.find((p) => p.id === 'punchline')!;

    expect(punchline.text).toContain('Key Findings');
    expect(punchline.text).toContain('bold');
    expect(punchline.text).toContain('struck');
    expect(punchline.text).toContain('inlineCode');
    expect(punchline.text).toContain('a link');
    expect(punchline.text).not.toContain('**');
    expect(punchline.text).not.toContain('~~');
    expect(punchline.text).not.toContain('##');
    expect(punchline.text).not.toContain('hiddenCodeFence');
    expect(punchline.text).not.toContain('hidden tilde fence');
    expect(punchline.text).not.toContain('/api/image');
    expect(punchline.text).not.toContain('https://example.com');
    expect(punchline.text).not.toContain('|');

    expect(promptHook.text.length).toBeLessThanOrEqual(280);
    expect(punchline.text.length).toBeLessThanOrEqual(280);
  });
});
