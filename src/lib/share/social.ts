import type { GeminiConversation, GeminiThought } from '@/lib/gemini/types';

export type SocialPlatform = 'x' | 'threads';

export type CaptionPresetId =
  | 'prompt-hook'
  | 'punchline'
  | 'thought-peek'
  | 'minimal';

export const PLATFORM_LIMITS = {
  x: 280,
  threads: 500,
  xMaxImages: 4,
  threadsMaxImages: 20,
} as const;

export interface CaptionPreset {
  id: CaptionPresetId;
  label: string;
  text: string;
}

function collapseWhitespace(input: string): string {
  return input.replace(/\s+/g, ' ').trim();
}

function sanitizeLoneSurrogates(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += text[i] + text[i + 1];
        i += 1;
      } else {
        out += '\uFFFD';
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      out += '\uFFFD';
    } else {
      out += text[i];
    }
  }
  return out;
}

function stripMarkdownForCaption(markdown: string): string {
  return collapseWhitespace(
    markdown
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/~~~[\s\S]*?~~~/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '• ')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*(?::?-{2,}:?\s*\|?\s*)?$/gm, ' ')
      .replace(/\|/g, ' ')
      .replace(/(`+)([^`]*)\1/g, '$2')
      .replace(/~~(.*?)~~/g, '$1')
      .replace(/(\*\*|__)(.*?)\1/g, '$2')
      .replace(/(\*|_)(.*?)\1/g, '$2'),
  );
}

function truncateText(text: string, maxLength: number): string {
  const clean = sanitizeLoneSurrogates(collapseWhitespace(text));
  if (maxLength <= 0) {
    return '';
  }
  if (clean.length <= maxLength) {
    return clean;
  }
  if (maxLength === 1) {
    return '…';
  }
  const budget = Math.max(1, maxLength - 1);
  let slice = '';
  for (const cp of clean) {
    if (slice.length + cp.length > budget) {
      break;
    }
    slice += cp;
  }
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > maxLength * 0.55 ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}…`;
}

function findFirstThought(
  conversation: GeminiConversation,
): GeminiThought | null {
  for (const turn of conversation.turns) {
    if (turn.thoughts.length > 0) {
      return turn.thoughts[0];
    }
  }
  return null;
}

export function generateCaptionPresets(
  conversation: GeminiConversation,
  includeShareLink: boolean,
): CaptionPreset[] {
  const sanitizedSourceUrl = sanitizeLoneSurrogates(
    conversation.sourceUrl.trim(),
  );
  const shareSuffix =
    includeShareLink && sanitizedSourceUrl.length > 0
      ? `\n\n${sanitizedSourceUrl}`
      : '';

  const firstTurn = conversation.turns[0];
  const title = collapseWhitespace(conversation.title) || 'Gemini Conversation';
  const firstPrompt = firstTurn ? collapseWhitespace(firstTurn.prompt) : '';
  const firstResponse = firstTurn
    ? stripMarkdownForCaption(firstTurn.responseMarkdown)
    : '';

  // 1. Prompt Hook
  let promptHookBody: string;
  if (firstPrompt && firstResponse) {
    const promptQuote = `Asked Gemini: "${truncateText(firstPrompt, 110)}"`;
    const responseSnippet = truncateText(firstResponse, 90);
    promptHookBody = `${promptQuote}\n\n${responseSnippet}`;
  } else if (firstPrompt) {
    promptHookBody = `Asked Gemini: "${truncateText(firstPrompt, 160)}"`;
  } else {
    promptHookBody = `${truncateText(title, 160)} — Gemini chat`;
  }

  // 2. Punchline
  const nonEmptyTurn = conversation.turns.find(
    (t) => stripMarkdownForCaption(t.responseMarkdown).length > 0,
  );
  const punchlineSource = nonEmptyTurn
    ? stripMarkdownForCaption(nonEmptyTurn.responseMarkdown)
    : firstPrompt || title;
  const punchlineBody = nonEmptyTurn
    ? `"${truncateText(punchlineSource, 185)}"\n\n— Gemini (${truncateText(title, 40)})`
    : `${truncateText(title, 180)} — Gemini`;

  // 3. Thought Peek (only when at least one turn has thoughts)
  const firstThought = findFirstThought(conversation);

  // 4. Minimal
  const minimalBody = `${truncateText(title, 180)} — via Gemini`;

  const presets: CaptionPreset[] = [
    {
      id: 'prompt-hook',
      label: 'Prompt Hook',
      text: `${promptHookBody}${shareSuffix}`,
    },
    {
      id: 'punchline',
      label: 'Punchline',
      text: `${punchlineBody}${shareSuffix}`,
    },
  ];

  if (firstThought) {
    const thoughtTitle = collapseWhitespace(firstThought.title);
    const thoughtSummary = collapseWhitespace(firstThought.summary);
    const thoughtHeader = thoughtTitle
      ? `Gemini's thinking (${truncateText(thoughtTitle, 60)}):`
      : `Gemini's hidden thinking process:`;
    const thoughtBody = thoughtSummary
      ? `${thoughtHeader}\n\n"${truncateText(thoughtSummary, 145)}"`
      : thoughtHeader;

    presets.push({
      id: 'thought-peek',
      label: 'Thought Peek',
      text: `${thoughtBody}${shareSuffix}`,
    });
  }

  presets.push({
    id: 'minimal',
    label: 'Minimal',
    text: `${minimalBody}${shareSuffix}`,
  });

  return presets;
}

export function buildXIntentUrl(text: string): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(sanitizeLoneSurrogates(text))}`;
}

export function buildThreadsIntentUrl(text: string): string {
  return `https://www.threads.net/intent/post?text=${encodeURIComponent(sanitizeLoneSurrogates(text))}`;
}

export function measureSocialText(text: string): {
  length: number;
  xRemaining: number;
  threadsRemaining: number;
  xOverLimit: boolean;
  threadsOverLimit: boolean;
} {
  const length = text.length;
  return {
    length,
    xRemaining: PLATFORM_LIMITS.x - length,
    threadsRemaining: PLATFORM_LIMITS.threads - length,
    xOverLimit: length > PLATFORM_LIMITS.x,
    threadsOverLimit: length > PLATFORM_LIMITS.threads,
  };
}
