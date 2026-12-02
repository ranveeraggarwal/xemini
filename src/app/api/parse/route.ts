import { NextResponse } from 'next/server';

import { fetchAndParseGeminiShare } from '@/lib/gemini/parser';
import { GeminiParseError } from '@/lib/gemini/types';

const MAX_URL_LENGTH = 2048;
const PARSE_TIMEOUT_MS = 8000;

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Request body must be valid JSON.', code: 'INVALID_URL' },
      { status: 400 }
    );
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: 'Request body must be a JSON object with a url field.', code: 'INVALID_URL' },
      { status: 400 }
    );
  }

  const rawUrl = (body as { url?: unknown }).url;
  if (
    typeof rawUrl !== 'string' ||
    !rawUrl.trim() ||
    rawUrl.length > MAX_URL_LENGTH
  ) {
    return NextResponse.json(
      {
        error: 'Please enter a valid public Gemini share URL (max 2048 characters).',
        code: 'INVALID_URL',
      },
      { status: 400 }
    );
  }

  try {
    const conversation = await fetchAndParseGeminiShare(rawUrl, {
      timeoutMs: PARSE_TIMEOUT_MS,
    });
    return NextResponse.json(conversation, { status: 200 });
  } catch (error) {
    if (error instanceof GeminiParseError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }

    return NextResponse.json(
      {
        error: 'Failed to parse Gemini share link.',
        code: 'UPSTREAM_ERROR',
      },
      { status: 502 }
    );
  }
}
