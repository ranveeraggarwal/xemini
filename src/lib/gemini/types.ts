export interface GeminiThought {
  title: string;
  summary: string;
}

export interface GeminiMediaItem {
  placeholder: string;
  url: string; // Same-origin proxy URL: /api/image?url=...
  originalUrl?: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface GeminiTurn {
  id: string;
  index: number; // 0-based turn index
  prompt: string;
  responseMarkdown: string;
  thoughts: GeminiThought[];
  media: GeminiMediaItem[];
  timestamp?: number; // Epoch milliseconds
}

export interface GeminiConversation {
  shareId: string;
  sourceUrl: string; // Canonical share URL (e.g., original input or https://gemini.google.com/share/<id>)
  title: string;
  modelBadge: string | null;
  sharedAt?: number; // Epoch milliseconds
  turns: GeminiTurn[];
}

export type GeminiErrorCode =
  | 'INVALID_URL'
  | 'NOT_FOUND'
  | 'UPSTREAM_ERROR'
  | 'TIMEOUT';

const DEFAULT_ERROR_STATUS: Record<GeminiErrorCode, number> = {
  INVALID_URL: 400,
  NOT_FOUND: 404,
  UPSTREAM_ERROR: 502,
  TIMEOUT: 504,
};

export class GeminiParseError extends Error {
  readonly code: GeminiErrorCode;
  readonly status: number;

  constructor(code: GeminiErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'GeminiParseError';
    this.code = code;
    this.status = status ?? DEFAULT_ERROR_STATUS[code];
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
