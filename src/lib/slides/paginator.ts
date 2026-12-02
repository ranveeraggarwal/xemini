import type {
  GeminiConversation,
  GeminiMediaItem,
  GeminiThought,
  GeminiTurn,
} from '@/lib/gemini/types';

export type AspectRatio = '1:1' | '4:5' | '16:9' | 'auto';

export type CardTheme =
  | 'gemini-light'
  | 'gemini-dark'
  | 'editorial-paper'
  | 'midnight-studio';

export type FontDensity = 'punchy' | 'balanced' | 'compact';

export type PacingMode = 'turn-per-slide' | 'compact-flow';

export interface SlideConfig {
  theme: CardTheme;
  aspectRatio: AspectRatio;
  fontDensity: FontDensity;
  pacingMode: PacingMode;
  showThinking: boolean;
  showChrome: boolean;
  showSlideNumbers: boolean;
  watermark: string;
  selectedTurnIds: string[];
  turnEdits: Record<string, { prompt?: string; responseMarkdown?: string }>;
}

export interface SlideTurnSegment {
  turnId: string;
  turnIndex: number;
  prompt: string | null;
  thoughts: GeminiThought[];
  responseMarkdown: string;
  media: GeminiMediaItem[];
  isContinuation: boolean;
  partNumber: number;
  totalPartsForTurn: number;
}

export interface SlideSpec {
  id: string;
  slideNumber: number;
  totalSlides: number;
  title: string;
  modelBadge: string | null;
  segments: SlideTurnSegment[];
  isFirstSlide: boolean;
  isLastSlide: boolean;
}

export interface AspectDimensions {
  logicalWidth: number;
  logicalHeight: number | null;
  exportPixelRatio: 2 | 3;
  targetExportWidth: number;
  targetExportHeight: number | null;
}

export const ASPECT_DIMENSIONS: Record<
  AspectRatio,
  { logicalWidth: number; logicalHeight: number | null }
> = {
  '1:1': { logicalWidth: 540, logicalHeight: 540 },
  '4:5': { logicalWidth: 540, logicalHeight: 675 },
  '16:9': { logicalWidth: 800, logicalHeight: 450 },
  auto: { logicalWidth: 540, logicalHeight: null },
};

export function getAspectDimensions(
  aspectRatio: AspectRatio,
  pixelRatio: 2 | 3 = 2,
): AspectDimensions {
  const base =
    Object.prototype.hasOwnProperty.call(ASPECT_DIMENSIONS, aspectRatio)
      ? ASPECT_DIMENSIONS[aspectRatio]
      : ASPECT_DIMENSIONS['1:1'];
  const ratio: 2 | 3 = pixelRatio === 3 ? 3 : 2;
  return {
    logicalWidth: base.logicalWidth,
    logicalHeight: base.logicalHeight,
    exportPixelRatio: ratio,
    targetExportWidth: base.logicalWidth * ratio,
    targetExportHeight:
      base.logicalHeight !== null ? base.logicalHeight * ratio : null,
  };
}

interface DensityMetrics {
  promptSize: number;
  promptLineHeight: number;
  bodySize: number;
  bodyLineHeight: number;
  h1Size: number;
  h2Size: number;
  h3Size: number;
  blockGap: number;
  thoughtTitleSize: number;
  thoughtSize: number;
  codeSize: number;
  metaSize: number;
}

const DENSITY_METRICS: Record<FontDensity, DensityMetrics> = {
  punchy: {
    promptSize: 18,
    promptLineHeight: 1.42,
    bodySize: 20,
    bodyLineHeight: 1.48,
    h1Size: 24,
    h2Size: 21,
    h3Size: 19,
    blockGap: 14,
    thoughtTitleSize: 12.5,
    thoughtSize: 14,
    codeSize: 13.5,
    metaSize: 11.5,
  },
  balanced: {
    promptSize: 15.5,
    promptLineHeight: 1.45,
    bodySize: 16,
    bodyLineHeight: 1.52,
    h1Size: 20,
    h2Size: 18,
    h3Size: 16.5,
    blockGap: 11,
    thoughtTitleSize: 12,
    thoughtSize: 13,
    codeSize: 12.5,
    metaSize: 11,
  },
  compact: {
    promptSize: 13.5,
    promptLineHeight: 1.42,
    bodySize: 13.5,
    bodyLineHeight: 1.48,
    h1Size: 17,
    h2Size: 15.5,
    h3Size: 14.5,
    blockGap: 8,
    thoughtTitleSize: 11,
    thoughtSize: 12,
    codeSize: 11.5,
    metaSize: 10.5,
  },
};

function getDensityMetrics(density: FontDensity): DensityMetrics {
  return Object.prototype.hasOwnProperty.call(DENSITY_METRICS, density)
    ? DENSITY_METRICS[density]
    : DENSITY_METRICS.balanced;
}

const FENCE_OPEN_RE = /^ {0,3}(```+|~~~+)(.*)$/;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+.+/;
const HR_RE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const SETEXT_DASH_UNDERLINE_RE = /^ {0,3}-+[ \t]*$/;
const TABLE_SEP_RE = /^\s*\|?[\s:-]+\|[\s|:-]*$/;
const LIST_ITEM_RE = /^(\s*(?:[-*+]|\d+[.)]))\s+/;
const BLOCKQUOTE_RE = /^\s*>/;
const BLANK_RE = /^\s*$/;

interface FenceOpenInfo {
  fenceChar: '`' | '~';
  fenceLen: number;
}

function parseFenceOpen(line: string): FenceOpenInfo | null {
  const match = line.match(FENCE_OPEN_RE);
  if (!match) return null;
  const fenceToken = match[1];
  const fenceChar = fenceToken[0] as '`' | '~';
  const info = match[2];
  // CommonMark §4.5: backtick code fence info strings cannot contain backticks
  if (fenceChar === '`' && info.includes('`')) {
    return null;
  }
  return {
    fenceChar,
    fenceLen: fenceToken.length,
  };
}

function isTableStart(lines: string[], index: number): boolean {
  if (index + 1 >= lines.length) return false;
  const header = lines[index];
  const separator = lines[index + 1];
  if (!header.includes('|')) return false;
  if (!TABLE_SEP_RE.test(separator)) return false;
  return /-/.test(separator);
}

function getIndentWidth(line: string): number {
  let width = 0;
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === ' ') width += 1;
    else if (line[i] === '\t') width += 2;
    else break;
  }
  return width;
}

export function splitMarkdownIntoBlocks(markdown: string): string[] {
  const normalized = markdown.replace(/\r\n?/g, '\n');
  if (normalized.trim().length === 0) {
    return [];
  }

  const lines = normalized.split('\n');
  const blocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (BLANK_RE.test(line)) {
      i += 1;
      continue;
    }

    // 1. Fenced code block (``` or ~~~) — never split inside
    const fenceInfo = parseFenceOpen(line);
    if (fenceInfo) {
      const closeRe = new RegExp(
        `^ {0,3}${fenceInfo.fenceChar}{${fenceInfo.fenceLen},}[ \\t]*$`,
      );
      const collected = [line];
      i += 1;
      while (i < lines.length) {
        collected.push(lines[i]);
        if (closeRe.test(lines[i])) {
          i += 1;
          break;
        }
        i += 1;
      }
      blocks.push(collected.join('\n'));
      continue;
    }

    // 2. Horizontal rule (checked before list items because `* * *` has spaces)
    if (HR_RE.test(line)) {
      blocks.push(line.trim());
      i += 1;
      continue;
    }

    // 3. Heading (# .. ######)
    if (HEADING_RE.test(line)) {
      blocks.push(line.trimEnd());
      i += 1;
      continue;
    }

    // 4. GFM table — never split mid-table
    if (isTableStart(lines, i)) {
      const collected = [lines[i], lines[i + 1]];
      i += 2;
      while (i < lines.length) {
        const nextLine = lines[i];
        if (
          BLANK_RE.test(nextLine) ||
          parseFenceOpen(nextLine) !== null ||
          HEADING_RE.test(nextLine) ||
          HR_RE.test(nextLine) ||
          !nextLine.includes('|')
        ) {
          break;
        }
        collected.push(nextLine);
        i += 1;
      }
      blocks.push(collected.join('\n'));
      continue;
    }

    // 5. Blockquote (contiguous `>` lines)
    if (BLOCKQUOTE_RE.test(line)) {
      const collected = [line];
      i += 1;
      while (i < lines.length && BLOCKQUOTE_RE.test(lines[i])) {
        collected.push(lines[i]);
        i += 1;
      }
      blocks.push(collected.join('\n'));
      continue;
    }

    // 6. Individual bullet or numbered list item (with indented continuations)
    if (LIST_ITEM_RE.test(line)) {
      const baseIndent = getIndentWidth(line);
      const collected = [line];
      i += 1;

      while (i < lines.length) {
        const nextLine = lines[i];

        if (BLANK_RE.test(nextLine)) {
          // Peek past blank lines: keep indented continuation paragraphs belonging to this item,
          // otherwise stop so sibling items or top-level blocks become separate blocks.
          let lookahead = i;
          while (lookahead < lines.length && BLANK_RE.test(lines[lookahead])) {
            lookahead += 1;
          }
          if (lookahead >= lines.length) {
            i = lookahead;
            break;
          }
          const afterBlank = lines[lookahead];
          const afterIndent = getIndentWidth(afterBlank);
          if (
            afterIndent > baseIndent &&
            !parseFenceOpen(afterBlank) &&
            !HEADING_RE.test(afterBlank) &&
            !HR_RE.test(afterBlank) &&
            !isTableStart(lines, lookahead)
          ) {
            while (i < lookahead) {
              collected.push(lines[i]);
              i += 1;
            }
            collected.push(lines[i]);
            i += 1;
            continue;
          }
          break;
        }

        if (
          parseFenceOpen(nextLine) !== null ||
          HEADING_RE.test(nextLine) ||
          HR_RE.test(nextLine) ||
          BLOCKQUOTE_RE.test(nextLine) ||
          isTableStart(lines, i)
        ) {
          break;
        }

        const nextIndent = getIndentWidth(nextLine);
        if (LIST_ITEM_RE.test(nextLine) && nextIndent <= baseIndent) {
          break;
        }

        collected.push(nextLine);
        i += 1;
      }

      blocks.push(collected.join('\n'));
      continue;
    }

    // 7. Paragraph (contiguous non-blank, non-special lines)
    const collected = [line];
    i += 1;
    while (i < lines.length) {
      const nextLine = lines[i];
      // A `---` line directly under paragraph text is a setext heading underline
      // (CommonMark), not a thematic break: keep it with its heading text.
      if (SETEXT_DASH_UNDERLINE_RE.test(nextLine)) {
        collected.push(nextLine);
        i += 1;
        break;
      }
      if (
        BLANK_RE.test(nextLine) ||
        parseFenceOpen(nextLine) !== null ||
        HEADING_RE.test(nextLine) ||
        HR_RE.test(nextLine) ||
        BLOCKQUOTE_RE.test(nextLine) ||
        LIST_ITEM_RE.test(nextLine) ||
        isTableStart(lines, i)
      ) {
        break;
      }
      collected.push(nextLine);
      i += 1;
    }
    blocks.push(collected.join('\n'));
  }

  return blocks;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(`+)([^`]*)\1/g, '$2')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1');
}

function estimateWrappedLines(text: string, charsPerLine: number): number {
  const safeChars = Math.max(8, charsPerLine);
  const rawLines = text.split('\n');
  let total = 0;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (trimmed.length === 0) {
      total += 1;
      continue;
    }
    const words = trimmed.split(/\s+/);
    let currentLen = 0;
    let linesForRow = 1;
    for (const word of words) {
      if (word.length > safeChars) {
        if (currentLen > 0) {
          linesForRow += 1;
          currentLen = 0;
        }
        const chunks = Math.ceil(word.length / safeChars);
        linesForRow += chunks - 1;
        currentLen = word.length % safeChars || safeChars;
      } else if (currentLen === 0) {
        currentLen = word.length;
      } else if (currentLen + 1 + word.length <= safeChars) {
        currentLen += 1 + word.length;
      } else {
        linesForRow += 1;
        currentLen = word.length;
      }
    }
    total += linesForRow;
  }

  return Math.max(1, total);
}

const IMAGE_ONLY_RE = /^\s*!\[[^\]]*\]\([^)]+\)\s*$/;

export function estimateBlockHeight(
  block: string,
  density: FontDensity,
  logicalWidth: number,
  framePadX = 64,
): number {
  const metrics = getDensityMetrics(density);
  const trimmed = block.trim();
  if (trimmed.length === 0) return 0;

  // Inner response width: logicalWidth minus framePadX & 30px sparkle column (18px icon + 12px gap)
  const innerWidth = Math.max(160, logicalWidth - framePadX - 30);

  // 1. Fenced code block
  const lines = trimmed.split('\n');
  const fenceInfo = parseFenceOpen(lines[0]);
  if (fenceInfo) {
    const closeRe = new RegExp(
      `^ {0,3}${fenceInfo.fenceChar}{${fenceInfo.fenceLen},}[ \\t]*$`,
    );
    const hasClosingFence = lines.length > 1 && closeRe.test(lines[lines.length - 1]);
    const codeLines = lines.slice(1, hasClosingFence ? -1 : undefined);

    const codeCharsPerLine = Math.max(
      18,
      Math.floor((innerWidth - 24) / (metrics.codeSize * 0.6)),
    );
    let totalCodeLines = 0;
    if (codeLines.length === 0) {
      totalCodeLines = 1;
    } else {
      for (const cl of codeLines) {
        totalCodeLines += Math.max(1, Math.ceil(Math.max(1, cl.length) / codeCharsPerLine));
      }
    }
    // pre padding (20px) + border (2px) + line height (1.48)
    return Math.ceil(totalCodeLines * (metrics.codeSize * 1.48) + 22);
  }

  // 2. Horizontal rule
  if (HR_RE.test(trimmed)) {
    return Math.max(12, metrics.blockGap + 4);
  }

  // 3. Heading
  const headingMatch = trimmed.match(/^\s{0,3}(#{1,6})\s+(.+)$/);
  if (headingMatch) {
    const level = headingMatch[1].length;
    const headingText = stripInlineMarkdown(headingMatch[2]);
    const fontSize =
      level === 1
        ? metrics.h1Size
        : level === 2
          ? metrics.h2Size
          : metrics.h3Size;
    const charsPerLine = Math.max(12, Math.floor(innerWidth / (fontSize * 0.56)));
    const lines = estimateWrappedLines(headingText, charsPerLine);
    return Math.ceil(lines * (fontSize * 1.25) + metrics.blockGap * 0.5);
  }

  // 4. GFM table
  if (lines.length >= 2 && isTableStart(lines, 0)) {
    const dataRows = lines.filter((_, idx) => idx !== 1);
    const cellChars = Math.max(18, Math.floor(innerWidth / (metrics.bodySize * 0.9 * 0.54)));
    let totalHeight = 4;
    for (const row of dataRows) {
      const cleaned = row.replace(/^\s*\|/, '').replace(/\|\s*$/, '');
      const rowLines = Math.max(1, Math.ceil(cleaned.length / cellChars));
      totalHeight += rowLines * (metrics.bodySize * 0.9 * 1.35) + 12;
    }
    return Math.ceil(totalHeight);
  }

  // 5. Standalone markdown image
  if (IMAGE_ONLY_RE.test(trimmed)) {
    return 192;
  }

  // 6. Blockquote
  if (BLOCKQUOTE_RE.test(trimmed)) {
    const stripped = lines
      .map((l) => stripInlineMarkdown(l.replace(/^\s*>\s?/, '')))
      .join('\n');
    const quoteWidth = Math.max(140, innerWidth - 28);
    const charsPerLine = Math.max(14, Math.floor(quoteWidth / (metrics.bodySize * 0.52)));
    const wrapped = estimateWrappedLines(stripped, charsPerLine);
    return Math.ceil(wrapped * (metrics.bodySize * metrics.bodyLineHeight) + 14);
  }

  // 7. Individual list item
  if (LIST_ITEM_RE.test(trimmed)) {
    const listWidth = Math.max(140, innerWidth - metrics.bodySize * 1.25);
    const charsPerLine = Math.max(14, Math.floor(listWidth / (metrics.bodySize * 0.52)));
    let wrapped = 0;
    for (const rawLine of lines) {
      if (BLANK_RE.test(rawLine)) {
        wrapped += 0.6;
        continue;
      }
      const withoutMarker = rawLine.replace(/^(\s*(?:[-*+]|\d+[.)]))\s+/, '');
      const clean = stripInlineMarkdown(withoutMarker);
      wrapped += estimateWrappedLines(clean, charsPerLine);
    }
    return Math.ceil(
      Math.max(1, wrapped) * (metrics.bodySize * metrics.bodyLineHeight) +
        metrics.blockGap * 0.45,
    );
  }

  // 8. Paragraph (possibly containing inline image)
  const hasInlineImage = /!\[[^\]]*\]\([^)]+\)/.test(trimmed);
  const cleanParagraph = stripInlineMarkdown(trimmed);
  const charsPerLine = Math.max(14, Math.floor(innerWidth / (metrics.bodySize * 0.52)));
  const wrapped = estimateWrappedLines(cleanParagraph, charsPerLine);
  return Math.ceil(
    wrapped * (metrics.bodySize * metrics.bodyLineHeight) +
      (hasInlineImage ? 186 : 0),
  );
}

function estimatePromptHeight(
  prompt: string,
  density: FontDensity,
  contentWidth: number,
): number {
  const trimmed = prompt.trim();
  if (!trimmed) return 0;
  const metrics = getDensityMetrics(density);
  // Prompt bubble max-width is 82% of card surface inner width, with 32px horizontal padding
  const bubbleTextWidth = Math.max(120, contentWidth * 0.82 - 32);
  const charsPerLine = Math.max(
    12,
    Math.floor(bubbleTextWidth / (metrics.promptSize * 0.52)),
  );
  const lines = estimateWrappedLines(trimmed, charsPerLine);
  // 20px vertical padding + blockGap below prompt
  return Math.ceil(
    lines * (metrics.promptSize * metrics.promptLineHeight) +
      20 +
      metrics.blockGap,
  );
}

function estimateThoughtsHeight(
  thoughts: GeminiThought[],
  density: FontDensity,
  contentWidth: number,
): number {
  if (thoughts.length === 0) return 0;
  const metrics = getDensityMetrics(density);
  const boxTextWidth = Math.max(140, contentWidth - 28);
  // Header ("Thinking Process") + box vertical padding (20px) + trailing gap
  let total = 11 * 1.3 + 4 + 20 + metrics.blockGap;

  for (const thought of thoughts) {
    if (thought.title.trim()) {
      const titleChars = Math.max(
        14,
        Math.floor(boxTextWidth / (metrics.thoughtTitleSize * 0.54)),
      );
      const titleLines = estimateWrappedLines(thought.title, titleChars);
      total += titleLines * (metrics.thoughtTitleSize * 1.35) + 4;
    }
    if (thought.summary.trim()) {
      const summaryChars = Math.max(
        14,
        Math.floor(boxTextWidth / (metrics.thoughtSize * 0.52)),
      );
      const summaryLines = estimateWrappedLines(thought.summary, summaryChars);
      total += summaryLines * (metrics.thoughtSize * 1.45) + 4;
    }
  }

  return Math.ceil(total);
}

function estimateUnembeddedMediaHeight(
  unembeddedMedia: GeminiMediaItem[],
  density: FontDensity,
): number {
  if (unembeddedMedia.length === 0) return 0;
  const metrics = getDensityMetrics(density);
  return unembeddedMedia.length * (180 + metrics.blockGap);
}

function isFramedTheme(theme: CardTheme): boolean {
  return theme === 'editorial-paper' || theme === 'midnight-studio';
}

function isHeadingBlock(block: string): boolean {
  return HEADING_RE.test(block.trim());
}

interface PlannedSegment {
  segment: SlideTurnSegment;
  estimatedHeight: number;
}

function paginateSingleTurn(
  turn: GeminiTurn,
  prompt: string,
  responseMarkdown: string,
  config: SlideConfig,
  logicalWidth: number,
  bodyBudget: number | null,
): PlannedSegment[] {
  const metrics = getDensityMetrics(config.fontDensity);
  const framed = isFramedTheme(config.theme);
  const framePadX = framed ? 96 : 64;
  const surfaceInnerWidth = Math.max(200, logicalWidth - framePadX);

  const visibleThoughts = config.showThinking ? turn.thoughts : [];
  const promptHeight = estimatePromptHeight(
    prompt,
    config.fontDensity,
    surfaceInnerWidth,
  );
  const thoughtsHeight = estimateThoughtsHeight(
    visibleThoughts,
    config.fontDensity,
    surfaceInnerWidth,
  );
  const unembeddedMedia = turn.media.filter(
    (item) => !responseMarkdown.includes(item.url),
  );
  const extraMediaHeight = estimateUnembeddedMediaHeight(
    unembeddedMedia,
    config.fontDensity,
  );
  const part1PrefixHeight = promptHeight + thoughtsHeight + extraMediaHeight;
  const continuationHeaderHeight = Math.ceil(metrics.metaSize * 1.35 + metrics.blockGap);

  const blocks = splitMarkdownIntoBlocks(responseMarkdown);

  // 'auto' aspect ratio never splits a turn across continuation slides
  if (bodyBudget === null || blocks.length === 0) {
    let blocksHeight = 0;
    for (let i = 0; i < blocks.length; i += 1) {
      if (i > 0) blocksHeight += metrics.blockGap;
      blocksHeight += estimateBlockHeight(
        blocks[i],
        config.fontDensity,
        logicalWidth,
        framePadX,
      );
    }
    return [
      {
        segment: {
          turnId: turn.id,
          turnIndex: turn.index,
          prompt: prompt.trim().length > 0 ? prompt : null,
          thoughts: visibleThoughts,
          responseMarkdown: blocks.join('\n\n'),
          media: turn.media,
          isContinuation: false,
          partNumber: 1,
          totalPartsForTurn: 1,
        },
        estimatedHeight: part1PrefixHeight + blocksHeight,
      },
    ];
  }

  interface RawPart {
    blocks: string[];
    isContinuation: boolean;
    height: number;
  }

  const parts: RawPart[] = [];
  let currentBlocks: string[] = [];
  let currentIsContinuation = false;
  let currentHeight = part1PrefixHeight;

  const flushCurrent = () => {
    if (currentBlocks.length === 0) return;
    parts.push({
      blocks: currentBlocks,
      isContinuation: currentIsContinuation,
      height: currentHeight,
    });
    currentBlocks = [];
    currentIsContinuation = true;
    currentHeight = continuationHeaderHeight;
  };

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const blockHeight = estimateBlockHeight(
      block,
      config.fontDensity,
      logicalWidth,
      framePadX,
    );
    const gap = currentBlocks.length > 0 ? metrics.blockGap : 0;

    // Avoid orphaned headings at the bottom of a slide when possible
    if (isHeadingBlock(block) && i + 1 < blocks.length && currentBlocks.length > 0) {
      const nextBlockHeight = estimateBlockHeight(
        blocks[i + 1],
        config.fontDensity,
        logicalWidth,
        framePadX,
      );
      if (
        currentHeight + gap + blockHeight + metrics.blockGap + nextBlockHeight >
        bodyBudget
      ) {
        flushCurrent();
      }
    }

    const effectiveGap = currentBlocks.length > 0 ? metrics.blockGap : 0;

    // Infinite-loop guard: if the current slide/part has no response blocks yet,
    // ALWAYS place at least this single atomic block on it and advance.
    if (currentBlocks.length === 0) {
      currentBlocks.push(block);
      currentHeight += blockHeight;
      continue;
    }

    if (currentHeight + effectiveGap + blockHeight <= bodyBudget) {
      currentBlocks.push(block);
      currentHeight += effectiveGap + blockHeight;
    } else {
      flushCurrent();
      currentBlocks.push(block);
      currentHeight += blockHeight;
    }
  }

  flushCurrent();

  const totalParts = parts.length;
  const unembeddedSet = new Set(unembeddedMedia);

  return parts.map((part, idx) => {
    const partResponseMarkdown = part.blocks.join('\n\n');
    const segmentMedia =
      totalParts === 1
        ? turn.media
        : turn.media.filter(
            (item) =>
              partResponseMarkdown.includes(item.url) ||
              (idx === 0 && unembeddedSet.has(item)),
          );

    return {
      segment: {
        turnId: turn.id,
        turnIndex: turn.index,
        prompt: idx === 0 && prompt.trim().length > 0 ? prompt : null,
        thoughts: idx === 0 ? visibleThoughts : [],
        responseMarkdown: partResponseMarkdown,
        media: segmentMedia,
        isContinuation: idx > 0,
        partNumber: idx + 1,
        totalPartsForTurn: totalParts,
      },
      estimatedHeight: part.height,
    };
  });
}

export function paginateConversation(
  conversation: GeminiConversation,
  config: SlideConfig,
): SlideSpec[] {
  const selectedSet = new Set(config.selectedTurnIds);
  const selectedTurns = conversation.turns.filter((turn) =>
    selectedSet.has(turn.id),
  );

  if (selectedTurns.length === 0) {
    return [];
  }

  const dims = getAspectDimensions(config.aspectRatio, 2);
  const metrics = getDensityMetrics(config.fontDensity);
  const framed = isFramedTheme(config.theme);

  // Vertical chrome budget matching globals.css
  const framePadY = framed ? 96 : 56;
  const headerHeight = 26;
  const footerHeight = config.showChrome ? 50 : 22;
  const bodyVerticalPadding = 24;
  const safetyBuffer = 8;
  const nonBodyOverhead =
    framePadY + headerHeight + footerHeight + bodyVerticalPadding + safetyBuffer;

  const bodyBudget =
    dims.logicalHeight !== null
      ? Math.max(160, dims.logicalHeight - nonBodyOverhead)
      : null;

  const compactBudget =
    bodyBudget !== null
      ? bodyBudget
      : Math.max(240, 675 - nonBodyOverhead);

  const plannedTurns: PlannedSegment[][] = selectedTurns.map((turn) => {
    const edit = config.turnEdits?.[turn.id];
    const effectivePrompt =
      edit?.prompt !== undefined ? edit.prompt : turn.prompt;
    const effectiveResponse =
      edit?.responseMarkdown !== undefined
        ? edit.responseMarkdown
        : turn.responseMarkdown;

    return paginateSingleTurn(
      turn,
      effectivePrompt,
      effectiveResponse,
      config,
      dims.logicalWidth,
      bodyBudget,
    );
  });

  const slideBuckets: SlideTurnSegment[][] = [];

  if (config.pacingMode === 'turn-per-slide') {
    for (const turnParts of plannedTurns) {
      for (const part of turnParts) {
        slideBuckets.push([part.segment]);
      }
    }
  } else {
    // 'compact-flow': pack consecutive single-part turns onto one slide when budget allows
    let currentBucket: SlideTurnSegment[] = [];
    let currentBucketHeight = 0;
    const interTurnGap = metrics.blockGap + 8;

    const flushBucket = () => {
      if (currentBucket.length > 0) {
        slideBuckets.push(currentBucket);
        currentBucket = [];
        currentBucketHeight = 0;
      }
    };

    for (const turnParts of plannedTurns) {
      if (turnParts.length > 1) {
        flushBucket();
        for (const part of turnParts) {
          slideBuckets.push([part.segment]);
        }
        continue;
      }

      const single = turnParts[0];
      if (currentBucket.length === 0) {
        currentBucket.push(single.segment);
        currentBucketHeight = single.estimatedHeight;
      } else if (
        currentBucketHeight + interTurnGap + single.estimatedHeight <=
        compactBudget
      ) {
        currentBucket.push(single.segment);
        currentBucketHeight += interTurnGap + single.estimatedHeight;
      } else {
        flushBucket();
        currentBucket.push(single.segment);
        currentBucketHeight = single.estimatedHeight;
      }
    }

    flushBucket();
  }

  const totalSlides = slideBuckets.length;
  return slideBuckets.map((segments, index) => ({
    id: `slide-${index + 1}`,
    slideNumber: index + 1,
    totalSlides,
    title: conversation.title,
    modelBadge: conversation.modelBadge,
    segments,
    isFirstSlide: index === 0,
    isLastSlide: index === totalSlides - 1,
  }));
}
