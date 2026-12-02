import { describe, expect, it } from 'vitest';
import type { GeminiConversation } from '@/lib/gemini/types';
import { SAMPLE_CONVERSATION } from '@/lib/sample';
import {
  ASPECT_DIMENSIONS,
  estimateBlockHeight,
  getAspectDimensions,
  paginateConversation,
  splitMarkdownIntoBlocks,
  type AspectRatio,
  type SlideConfig,
} from '@/lib/slides/paginator';

function createBaseConfig(overrides: Partial<SlideConfig> = {}): SlideConfig {
  return {
    theme: 'gemini-light',
    aspectRatio: '1:1',
    fontDensity: 'balanced',
    pacingMode: 'turn-per-slide',
    showThinking: false,
    showChrome: true,
    showSlideNumbers: true,
    watermark: '',
    selectedTurnIds: SAMPLE_CONVERSATION.turns.map((t) => t.id),
    turnEdits: {},
    ...overrides,
  };
}

describe('getAspectDimensions', () => {
  it('returns exact 2x and 3x export dimensions for 1:1, 4:5, 16:9, and auto', () => {
    expect(ASPECT_DIMENSIONS['1:1']).toEqual({
      logicalWidth: 540,
      logicalHeight: 540,
    });

    expect(getAspectDimensions('1:1', 2)).toEqual({
      logicalWidth: 540,
      logicalHeight: 540,
      exportPixelRatio: 2,
      targetExportWidth: 1080,
      targetExportHeight: 1080,
    });
    expect(getAspectDimensions('1:1', 3)).toEqual({
      logicalWidth: 540,
      logicalHeight: 540,
      exportPixelRatio: 3,
      targetExportWidth: 1620,
      targetExportHeight: 1620,
    });

    expect(getAspectDimensions('4:5', 2)).toEqual({
      logicalWidth: 540,
      logicalHeight: 675,
      exportPixelRatio: 2,
      targetExportWidth: 1080,
      targetExportHeight: 1350,
    });
    expect(getAspectDimensions('4:5', 3)).toEqual({
      logicalWidth: 540,
      logicalHeight: 675,
      exportPixelRatio: 3,
      targetExportWidth: 1620,
      targetExportHeight: 2025,
    });

    expect(getAspectDimensions('16:9', 2)).toEqual({
      logicalWidth: 800,
      logicalHeight: 450,
      exportPixelRatio: 2,
      targetExportWidth: 1600,
      targetExportHeight: 900,
    });
    expect(getAspectDimensions('16:9', 3)).toEqual({
      logicalWidth: 800,
      logicalHeight: 450,
      exportPixelRatio: 3,
      targetExportWidth: 2400,
      targetExportHeight: 1350,
    });

    expect(getAspectDimensions('auto', 2)).toEqual({
      logicalWidth: 540,
      logicalHeight: null,
      exportPixelRatio: 2,
      targetExportWidth: 1080,
      targetExportHeight: null,
    });
    expect(getAspectDimensions('auto', 3)).toEqual({
      logicalWidth: 540,
      logicalHeight: null,
      exportPixelRatio: 3,
      targetExportWidth: 1620,
      targetExportHeight: null,
    });
  });

  it('falls back invalid aspect ratios to 1:1', () => {
    expect(getAspectDimensions('9:16' as AspectRatio, 2)).toEqual({
      logicalWidth: 540,
      logicalHeight: 540,
      exportPixelRatio: 2,
      targetExportWidth: 1080,
      targetExportHeight: 1080,
    });
  });
});

describe('splitMarkdownIntoBlocks', () => {
  it('returns empty array for empty or whitespace-only input', () => {
    expect(splitMarkdownIntoBlocks('')).toEqual([]);
    expect(splitMarkdownIntoBlocks('   \r\n\t\n  ')).toEqual([]);
  });

  it('keeps fenced code blocks intact even when they contain blank lines and headings', () => {
    const md = [
      'Intro paragraph.',
      '',
      '```ts',
      'const a = 1;',
      '',
      '# not a heading inside code',
      '- not a list item',
      '```',
      '',
      'Closing paragraph.',
    ].join('\r\n');

    const blocks = splitMarkdownIntoBlocks(md);
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toBe('Intro paragraph.');
    expect(blocks[1]).toBe(
      '```ts\nconst a = 1;\n\n# not a heading inside code\n- not a list item\n```',
    );
    expect(blocks[2]).toBe('Closing paragraph.');
  });

  it('keeps tilde and unclosed fenced code blocks intact', () => {
    const md = '~~~python\ndef hello():\n\n    return "world"';
    const blocks = splitMarkdownIntoBlocks(md);
    expect(blocks).toEqual(['~~~python\ndef hello():\n\n    return "world"']);
  });

  it('keeps GFM tables intact as single atomic blocks', () => {
    const md = [
      '## Comparison',
      '',
      '| Name | Score | Notes |',
      '| :--- | :---: | ---: |',
      '| Alpha | 95 | Fast |',
      '| Beta | 88 | Reliable |',
      '',
      'After table.',
    ].join('\n');

    const blocks = splitMarkdownIntoBlocks(md);
    expect(blocks).toEqual([
      '## Comparison',
      '| Name | Score | Notes |\n| :--- | :---: | ---: |\n| Alpha | 95 | Fast |\n| Beta | 88 | Reliable |',
      'After table.',
    ]);
  });

  it('splits individual bullet and numbered list items without splitting mid-item', () => {
    const md = [
      '* First item',
      '  with wrapped continuation',
      '  * nested child bullet',
      '* Second item',
      '1. Numbered one',
      '2) Numbered two',
    ].join('\n');

    const blocks = splitMarkdownIntoBlocks(md);
    expect(blocks).toHaveLength(4);
    expect(blocks[0]).toBe(
      '* First item\n  with wrapped continuation\n  * nested child bullet',
    );
    expect(blocks[1]).toBe('* Second item');
    expect(blocks[2]).toBe('1. Numbered one');
    expect(blocks[3]).toBe('2) Numbered two');
  });

  it('keeps contiguous blockquotes and separates paragraphs and headings', () => {
    const md = [
      '# Main Title',
      '',
      '> Line one of quote',
      '> Line two of quote',
      '',
      'First paragraph line 1',
      'First paragraph line 2',
      '',
      '---',
      '',
      'Second paragraph',
    ].join('\n');

    const blocks = splitMarkdownIntoBlocks(md);
    expect(blocks).toEqual([
      '# Main Title',
      '> Line one of quote\n> Line two of quote',
      'First paragraph line 1\nFirst paragraph line 2',
      '---',
      'Second paragraph',
    ]);
  });

  it('keeps setext heading underlines attached to their heading text', () => {
    const md = ['Overview', '---', 'Body text', '', '---', '', 'After rule'].join('\n');
    expect(splitMarkdownIntoBlocks(md)).toEqual([
      'Overview\n---',
      'Body text',
      '---',
      'After rule',
    ]);
  });

  it('does not treat inline triple-backtick spans or 4-space indented fences as opening code fences', () => {
    const inlineTriple = [
      '```inline`code```',
      '',
      'Second paragraph that must remain separate.',
    ].join('\n');

    const blocks = splitMarkdownIntoBlocks(inlineTriple);
    expect(blocks).toEqual([
      '```inline`code```',
      'Second paragraph that must remain separate.',
    ]);

    const indentedFour = [
      '    ```ts',
      '    const x = 1;',
      '',
      'Following paragraph.',
    ].join('\n');

    const indentedBlocks = splitMarkdownIntoBlocks(indentedFour);
    expect(indentedBlocks).toEqual([
      '    ```ts\n    const x = 1;',
      'Following paragraph.',
    ]);
  });

  it('does not prematurely close an open fenced code block on a 4-space indented fence line', () => {
    const md = [
      '```markdown',
      '    ```',
      'still inside fence',
      '```',
      '',
      'Outside paragraph.',
    ].join('\n');

    const blocks = splitMarkdownIntoBlocks(md);
    expect(blocks).toEqual([
      '```markdown\n    ```\nstill inside fence\n```',
      'Outside paragraph.',
    ]);

    const tildeMd = [
      '~~~markdown',
      '    ~~~',
      'still inside tilde fence',
      '~~~',
      '',
      'Second block.',
    ].join('\n');

    expect(splitMarkdownIntoBlocks(tildeMd)).toEqual([
      '~~~markdown\n    ~~~\nstill inside tilde fence\n~~~',
      'Second block.',
    ]);
  });
});

describe('estimateBlockHeight', () => {
  it('scales block heights monotonically across punchy, balanced, and compact densities', () => {
    const sampleBlock =
      'This is a medium-length paragraph designed to test text wrapping and font density height estimation across card widths.';
    const punchy = estimateBlockHeight(sampleBlock, 'punchy', 540);
    const balanced = estimateBlockHeight(sampleBlock, 'balanced', 540);
    const compact = estimateBlockHeight(sampleBlock, 'compact', 540);

    expect(punchy).toBeGreaterThan(balanced);
    expect(balanced).toBeGreaterThan(compact);
    expect(compact).toBeGreaterThan(0);

    // Wider 16:9 canvas wraps into fewer lines than 1:1
    const wide = estimateBlockHeight(sampleBlock, 'balanced', 800);
    expect(wide).toBeLessThanOrEqual(balanced);

    // Framed themes (framePadX = 96) have narrower inner width than unframed (64)
    const framedLongBlock = Array.from(
      { length: 14 },
      () => 'Framed themes reduce horizontal content width because of the outer mat and inner border.',
    ).join(' ');
    const unframedHeight = estimateBlockHeight(framedLongBlock, 'balanced', 540, 64);
    const framedHeight = estimateBlockHeight(framedLongBlock, 'balanced', 540, 96);
    expect(framedHeight).toBeGreaterThan(unframedHeight);
  });
});

describe('paginateConversation', () => {
  it('paginates SAMPLE_CONVERSATION cleanly in turn-per-slide mode', () => {
    const slides = paginateConversation(
      SAMPLE_CONVERSATION,
      createBaseConfig({ aspectRatio: '4:5', fontDensity: 'balanced' }),
    );

    expect(slides.length).toBe(3);
    expect(slides[0].id).toBe('slide-1');
    expect(slides[0].slideNumber).toBe(1);
    expect(slides[0].totalSlides).toBe(3);
    expect(slides[0].isFirstSlide).toBe(true);
    expect(slides[0].isLastSlide).toBe(false);
    expect(slides[0].title).toBe('Roman Bar Joke');
    expect(slides[0].modelBadge).toBe('Deeper analysis');
    expect(slides[0].segments[0].prompt).toBe('Tell me a joke');
    expect(slides[0].segments[0].isContinuation).toBe(false);
    expect(slides[2].isLastSlide).toBe(true);
  });

  it('splits multi-bullet responses into continuation slides without splitting mid-bullet', () => {
    const bullets = Array.from(
      { length: 12 },
      (_, idx) =>
        `* Bullet item ${idx + 1}: A thoughtfully detailed one-liner that takes roughly two lines on a square card.`,
    ).join('\n');

    const conv: GeminiConversation = {
      shareId: 'multi-bullet-test',
      sourceUrl: 'https://gemini.google.com/share/multi-bullet-test',
      title: 'Long List',
      modelBadge: null,
      turns: [
        {
          id: 't1',
          index: 0,
          prompt: 'Give me 12 bullets',
          responseMarkdown: bullets,
          thoughts: [],
          media: [],
        },
      ],
    };

    const slides = paginateConversation(
      conv,
      createBaseConfig({
        aspectRatio: '1:1',
        fontDensity: 'balanced',
        selectedTurnIds: ['t1'],
      }),
    );

    expect(slides.length).toBeGreaterThan(1);
    const totalParts = slides.length;

    slides.forEach((slide, i) => {
      expect(slide.segments).toHaveLength(1);
      const seg = slide.segments[0];
      expect(seg.partNumber).toBe(i + 1);
      expect(seg.totalPartsForTurn).toBe(totalParts);
      if (i === 0) {
        expect(seg.isContinuation).toBe(false);
        expect(seg.prompt).toBe('Give me 12 bullets');
      } else {
        expect(seg.isContinuation).toBe(true);
        expect(seg.prompt).toBeNull();
      }
      // Every bullet on a slide must remain intact (no partial bullet text)
      const lines = seg.responseMarkdown.split('\n\n');
      for (const line of lines) {
        expect(line.startsWith('* Bullet item ')).toBe(true);
      }
    });
  });

  it('handles oversized fenced code blocks and tables atomically without infinite loops', () => {
    const giantCode = [
      '```ts',
      ...Array.from({ length: 45 }, (_, i) => `const value_${i} = ${i} * 2;`),
      '```',
    ].join('\n');

    const giantTable = [
      '| Col A | Col B | Col C |',
      '| --- | --- | --- |',
      ...Array.from({ length: 24 }, (_, i) => `| Row ${i} | Data ${i} | Note ${i} |`),
    ].join('\n');

    const conv: GeminiConversation = {
      shareId: 'oversized-test',
      sourceUrl: 'https://gemini.google.com/share/oversized-test',
      title: 'Giant Blocks',
      modelBadge: 'Pro',
      turns: [
        {
          id: 'code-turn',
          index: 0,
          prompt: 'Show a huge code block',
          responseMarkdown: giantCode,
          thoughts: [],
          media: [],
        },
        {
          id: 'table-turn',
          index: 1,
          prompt: 'Show a huge table',
          responseMarkdown: giantTable,
          thoughts: [],
          media: [],
        },
      ],
    };

    const slides = paginateConversation(
      conv,
      createBaseConfig({
        aspectRatio: '1:1',
        selectedTurnIds: ['code-turn', 'table-turn'],
      }),
    );

    expect(slides).toHaveLength(2);
    expect(slides[0].segments[0].responseMarkdown).toBe(giantCode);
    expect(slides[1].segments[0].responseMarkdown).toBe(giantTable);
  });

  it('keeps headings attached to their following block across slide splits', () => {
    const conv: GeminiConversation = {
      shareId: 'heading-attach',
      sourceUrl: 'https://gemini.google.com/share/heading-attach',
      title: 'Headings',
      modelBadge: null,
      turns: [
        {
          id: 't1',
          index: 0,
          prompt: 'Explain both sections',
          responseMarkdown: [
            'First paragraph with enough words to occupy a solid portion of the slide body area right at the top.',
            '',
            'Second paragraph with additional details that fills up almost the rest of the first square slide.',
            '',
            'Third paragraph pushing us very close to the bottom edge of the first square slide budget.',
            '',
            '## Section Two',
            '',
            'This is the first paragraph under Section Two and should stay attached with the heading.',
          ].join('\n'),
          thoughts: [],
          media: [],
        },
      ],
    };

    const slides = paginateConversation(
      conv,
      createBaseConfig({
        aspectRatio: '1:1',
        fontDensity: 'punchy',
        selectedTurnIds: ['t1'],
      }),
    );

    expect(slides.length).toBeGreaterThan(1);
    const slideWithHeading = slides.find((s) =>
      s.segments[0].responseMarkdown.includes('## Section Two'),
    );
    expect(slideWithHeading).toBeDefined();
    expect(slideWithHeading!.segments[0].responseMarkdown).toContain(
      '## Section Two\n\nThis is the first paragraph under Section Two',
    );
  });

  it('packs consecutive short turns in compact-flow vs turn-per-slide', () => {
    const conv: GeminiConversation = {
      shareId: 'compact-test',
      sourceUrl: 'https://gemini.google.com/share/compact-test',
      title: 'Quick Q&A',
      modelBadge: null,
      turns: [
        {
          id: 't1',
          index: 0,
          prompt: 'Hi',
          responseMarkdown: 'Hello!',
          thoughts: [],
          media: [],
        },
        {
          id: 't2',
          index: 1,
          prompt: '2+2?',
          responseMarkdown: '4.',
          thoughts: [],
          media: [],
        },
      ],
    };

    const perSlide = paginateConversation(
      conv,
      createBaseConfig({
        pacingMode: 'turn-per-slide',
        selectedTurnIds: ['t1', 't2'],
      }),
    );
    expect(perSlide).toHaveLength(2);
    expect(perSlide[0].segments).toHaveLength(1);
    expect(perSlide[1].segments).toHaveLength(1);

    const compact = paginateConversation(
      conv,
      createBaseConfig({
        pacingMode: 'compact-flow',
        selectedTurnIds: ['t1', 't2'],
      }),
    );
    expect(compact).toHaveLength(1);
    expect(compact[0].segments).toHaveLength(2);
    expect(compact[0].segments[0].turnId).toBe('t1');
    expect(compact[0].segments[1].turnId).toBe('t2');
  });

  it('keeps turns intact in auto aspect ratio', () => {
    const longBullets = Array.from(
      { length: 15 },
      (_, i) => `* Item ${i + 1}: Long enough to overflow a 1:1 card easily.`,
    ).join('\n');

    const conv: GeminiConversation = {
      shareId: 'auto-test',
      sourceUrl: 'https://gemini.google.com/share/auto-test',
      title: 'Auto Aspect',
      modelBadge: null,
      turns: [
        {
          id: 't1',
          index: 0,
          prompt: 'List everything',
          responseMarkdown: longBullets,
          thoughts: [],
          media: [],
        },
      ],
    };

    const slides = paginateConversation(
      conv,
      createBaseConfig({
        aspectRatio: 'auto',
        pacingMode: 'turn-per-slide',
        selectedTurnIds: ['t1'],
      }),
    );

    expect(slides).toHaveLength(1);
    expect(slides[0].segments[0].totalPartsForTurn).toBe(1);
    expect(slides[0].segments[0].isContinuation).toBe(false);

    const compactAutoConv: GeminiConversation = {
      shareId: 'auto-compact',
      sourceUrl: 'https://gemini.google.com/share/auto-compact',
      title: 'Auto Compact',
      modelBadge: null,
      turns: [
        {
          id: 'a1',
          index: 0,
          prompt: 'One?',
          responseMarkdown: 'First short answer.',
          thoughts: [],
          media: [],
        },
        {
          id: 'a2',
          index: 1,
          prompt: 'Two?',
          responseMarkdown: 'Second short answer.',
          thoughts: [],
          media: [],
        },
      ],
    };

    const autoCompactSlides = paginateConversation(
      compactAutoConv,
      createBaseConfig({
        aspectRatio: 'auto',
        pacingMode: 'compact-flow',
        selectedTurnIds: ['a1', 'a2'],
      }),
    );
    expect(autoCompactSlides).toHaveLength(1);
    expect(autoCompactSlides[0].segments).toHaveLength(2);
  });

  it('accounts for showChrome footer budget when paginating tight slides', () => {
    const conv: GeminiConversation = {
      shareId: 'chrome-budget',
      sourceUrl: 'https://gemini.google.com/share/chrome-budget',
      title: 'Chrome Budget',
      modelBadge: null,
      turns: [
        {
          id: 'c1',
          index: 0,
          prompt: 'Give me eight crisp points',
          responseMarkdown: Array.from(
            { length: 8 },
            (_, i) => `* Point ${i + 1}: Short crisp takeaway.`,
          ).join('\n'),
          thoughts: [],
          media: [],
        },
      ],
    };

    const withChrome = paginateConversation(
      conv,
      createBaseConfig({
        aspectRatio: '1:1',
        fontDensity: 'balanced',
        showChrome: true,
        selectedTurnIds: ['c1'],
      }),
    );
    const withoutChrome = paginateConversation(
      conv,
      createBaseConfig({
        aspectRatio: '1:1',
        fontDensity: 'balanced',
        showChrome: false,
        selectedTurnIds: ['c1'],
      }),
    );

    expect(withChrome.length).toBeGreaterThanOrEqual(withoutChrome.length);
  });

  it('accounts for showThinking budget and attaches thoughts only on part 1', () => {
    const conv: GeminiConversation = {
      shareId: 'thinking-test',
      sourceUrl: 'https://gemini.google.com/share/thinking-test',
      title: 'Thinking Test',
      modelBadge: 'Deeper analysis',
      turns: [
        {
          id: 't1',
          index: 0,
          prompt: 'Give me four tips',
          responseMarkdown: [
            '* Tip 1: Keep your abstractions focused and composable so every module stays easy to test.',
            '* Tip 2: Prefer explicit data contracts over implicit global state across boundaries.',
            '* Tip 3: Measure real layout constraints early before finalizing visual polish.',
            '* Tip 4: Keep user-facing errors actionable with clear recovery paths.',
          ].join('\n'),
          thoughts: [
            {
              title: 'Structured engineering advice',
              summary:
                'Evaluated the most impactful software design principles that fit cleanly into a concise multi-point checklist without sacrificing practical specificity.',
            },
          ],
          media: [],
        },
      ],
    };

    const withoutThinking = paginateConversation(
      conv,
      createBaseConfig({
        aspectRatio: '1:1',
        fontDensity: 'balanced',
        showThinking: false,
        selectedTurnIds: ['t1'],
      }),
    );

    const withThinking = paginateConversation(
      conv,
      createBaseConfig({
        aspectRatio: '1:1',
        fontDensity: 'balanced',
        showThinking: true,
        selectedTurnIds: ['t1'],
      }),
    );

    expect(withoutThinking).toHaveLength(1);
    expect(withoutThinking[0].segments[0].thoughts).toEqual([]);

    expect(withThinking.length).toBeGreaterThan(1);
    expect(withThinking[0].segments[0].thoughts).toEqual(conv.turns[0].thoughts);
    for (let i = 1; i < withThinking.length; i += 1) {
      expect(withThinking[i].segments[0].thoughts).toEqual([]);
      expect(withThinking[i].segments[0].isContinuation).toBe(true);
    }
  });

  it('filters turns by selectedTurnIds and returns empty array for empty selection', () => {
    const emptySlides = paginateConversation(
      SAMPLE_CONVERSATION,
      createBaseConfig({ selectedTurnIds: [] }),
    );
    expect(emptySlides).toEqual([]);

    const subsetIds = [
      SAMPLE_CONVERSATION.turns[2].id,
      SAMPLE_CONVERSATION.turns[0].id,
    ];
    const subsetSlides = paginateConversation(
      SAMPLE_CONVERSATION,
      createBaseConfig({
        aspectRatio: '4:5',
        selectedTurnIds: subsetIds,
      }),
    );

    // Preserves conversation turn order (turn 0 before turn 2)
    expect(subsetSlides.map((s) => s.segments[0].turnId)).toEqual([
      SAMPLE_CONVERSATION.turns[0].id,
      SAMPLE_CONVERSATION.turns[2].id,
    ]);
    expect(subsetSlides[0].slideNumber).toBe(1);
    expect(subsetSlides[1].slideNumber).toBe(2);
    expect(subsetSlides[1].isLastSlide).toBe(true);
  });

  it('applies turnEdits non-destructively without mutating original conversation', () => {
    const targetId = SAMPLE_CONVERSATION.turns[0].id;
    const originalPrompt = SAMPLE_CONVERSATION.turns[0].prompt;
    const originalResponse = SAMPLE_CONVERSATION.turns[0].responseMarkdown;

    const slides = paginateConversation(
      SAMPLE_CONVERSATION,
      createBaseConfig({
        selectedTurnIds: [targetId],
        turnEdits: {
          [targetId]: {
            prompt: 'Edited prompt',
            responseMarkdown: 'Edited response text.',
          },
        },
      }),
    );

    expect(slides).toHaveLength(1);
    expect(slides[0].segments[0].prompt).toBe('Edited prompt');
    expect(slides[0].segments[0].responseMarkdown).toBe('Edited response text.');

    // Original conversation remains untouched
    expect(SAMPLE_CONVERSATION.turns[0].prompt).toBe(originalPrompt);
    expect(SAMPLE_CONVERSATION.turns[0].responseMarkdown).toBe(originalResponse);
  });

  it('assigns embedded media to its owning part and unembedded media to Part 1 only', () => {
    const unembeddedImg = {
      placeholder: '',
      url: '/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Funembedded.png',
      alt: 'Unembedded attachment',
    };
    const part1Img = {
      placeholder: '',
      url: '/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Fpart1.png',
      alt: 'Part 1 chart',
    };
    const part2Img = {
      placeholder: '',
      url: '/api/image?url=https%3A%2F%2Flh3.googleusercontent.com%2Fpart2.png',
      alt: 'Part 2 diagram',
    };

    const conv: GeminiConversation = {
      shareId: 'media-split',
      sourceUrl: 'https://gemini.google.com/share/media-split',
      title: 'Media Split',
      modelBadge: null,
      turns: [
        {
          id: 'm1',
          index: 0,
          prompt: 'Show diagrams across steps',
          responseMarkdown: [
            `![Part 1 chart](${part1Img.url})`,
            '',
            '* Step 1: Initialize the pipeline with clean validated inputs for downstream processing.',
            '* Step 2: Run the transformation stage over every record in the incoming batch.',
            '',
            `![Part 2 diagram](${part2Img.url})`,
            '',
            '* Step 3: Verify the final output schema and emit metrics.',
          ].join('\n'),
          thoughts: [],
          media: [unembeddedImg, part1Img, part2Img],
        },
      ],
    };

    const slides = paginateConversation(
      conv,
      createBaseConfig({
        aspectRatio: '1:1',
        fontDensity: 'balanced',
        selectedTurnIds: ['m1'],
      }),
    );

    expect(slides.length).toBeGreaterThanOrEqual(2);
    expect(slides[0].segments[0].media).toEqual([unembeddedImg, part1Img]);

    const part2Slide = slides.find((s) =>
      s.segments[0].responseMarkdown.includes(part2Img.url),
    );
    expect(part2Slide).toBeDefined();
    expect(part2Slide!.slideNumber).toBeGreaterThan(1);
    expect(part2Slide!.segments[0].media).toEqual([part2Img]);
  });

  it('accounts for narrower framed themes (editorial-paper / midnight-studio) and 16:9 splits', () => {
    const denseResponse = Array.from(
      { length: 7 },
      (_, i) =>
        `Paragraph ${i + 1}: This carefully sized paragraph wraps differently when framed card mat padding narrows the available horizontal measure.`,
    ).join('\n\n');

    const conv: GeminiConversation = {
      shareId: 'framed-and-wide',
      sourceUrl: 'https://gemini.google.com/share/framed-and-wide',
      title: 'Framed & Wide',
      modelBadge: null,
      turns: [
        {
          id: 'fw1',
          index: 0,
          prompt: 'Compare layout budgets',
          responseMarkdown: denseResponse,
          thoughts: [],
          media: [],
        },
      ],
    };

    const unframed = paginateConversation(
      conv,
      createBaseConfig({
        theme: 'gemini-light',
        aspectRatio: '1:1',
        fontDensity: 'balanced',
        selectedTurnIds: ['fw1'],
      }),
    );
    const editorialFramed = paginateConversation(
      conv,
      createBaseConfig({
        theme: 'editorial-paper',
        aspectRatio: '1:1',
        fontDensity: 'balanced',
        selectedTurnIds: ['fw1'],
      }),
    );
    const midnightFramed = paginateConversation(
      conv,
      createBaseConfig({
        theme: 'midnight-studio',
        aspectRatio: '1:1',
        fontDensity: 'balanced',
        selectedTurnIds: ['fw1'],
      }),
    );

    expect(editorialFramed.length).toBeGreaterThanOrEqual(unframed.length);
    expect(midnightFramed.length).toBeGreaterThanOrEqual(unframed.length);

    const wideSplits = paginateConversation(
      conv,
      createBaseConfig({
        theme: 'gemini-dark',
        aspectRatio: '16:9',
        fontDensity: 'balanced',
        selectedTurnIds: ['fw1'],
      }),
    );
    expect(wideSplits.length).toBeGreaterThan(1);
    expect(wideSplits[0].segments[0].totalPartsForTurn).toBe(wideSplits.length);
    expect(wideSplits[1].segments[0].isContinuation).toBe(true);
  });

  it('flushes compact-flow buckets around multi-part turns', () => {
    const conv: GeminiConversation = {
      shareId: 'compact-interrupt',
      sourceUrl: 'https://gemini.google.com/share/compact-interrupt',
      title: 'Compact Interrupt',
      modelBadge: null,
      turns: [
        {
          id: 's1',
          index: 0,
          prompt: 'Short 1?',
          responseMarkdown: 'Yes.',
          thoughts: [],
          media: [],
        },
        {
          id: 'long2',
          index: 1,
          prompt: 'Explain in detail',
          responseMarkdown: Array.from(
            { length: 12 },
            (_, i) =>
              `* Detail ${i + 1}: Comprehensive explanation item that forces a multi-slide split on square cards.`,
          ).join('\n'),
          thoughts: [],
          media: [],
        },
        {
          id: 's3',
          index: 2,
          prompt: 'Short 3?',
          responseMarkdown: 'Done.',
          thoughts: [],
          media: [],
        },
      ],
    };

    const slides = paginateConversation(
      conv,
      createBaseConfig({
        aspectRatio: '1:1',
        pacingMode: 'compact-flow',
        selectedTurnIds: ['s1', 'long2', 's3'],
      }),
    );

    expect(slides.length).toBeGreaterThanOrEqual(4);
    expect(slides[0].segments.map((s) => s.turnId)).toEqual(['s1']);
    expect(slides[1].segments[0].turnId).toBe('long2');
    expect(slides[1].segments[0].totalPartsForTurn).toBeGreaterThan(1);
    expect(slides[slides.length - 1].segments.map((s) => s.turnId)).toEqual(['s3']);
  });

  it('normalizes whitespace-only prompts to null and handles turnEdits clearing responseMarkdown to empty string', () => {
    const targetId = SAMPLE_CONVERSATION.turns[0].id;
    const slides = paginateConversation(
      SAMPLE_CONVERSATION,
      createBaseConfig({
        selectedTurnIds: [targetId],
        turnEdits: {
          [targetId]: {
            prompt: '   \t\n  ',
            responseMarkdown: '',
          },
        },
      }),
    );

    expect(slides).toHaveLength(1);
    expect(slides[0].segments[0].prompt).toBeNull();
    expect(slides[0].segments[0].responseMarkdown).toBe('');
    expect(slides[0].segments[0].totalPartsForTurn).toBe(1);
  });
});
