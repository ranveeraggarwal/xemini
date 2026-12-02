'use client';

import type { ClipboardEvent, FormEvent } from 'react';
import { useId } from 'react';
import { Link2, Loader2, X } from 'lucide-react';
import { extractCandidateUrl } from '@/lib/gemini/url';
import styles from './UrlInputBar.module.css';

export interface UrlInputBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (url: string) => void;
  isLoading: boolean;
  error: string | null;
}

export function UrlInputBar({
  value,
  onChange,
  onSubmit,
  isLoading,
  error,
}: UrlInputBarProps) {
  const rawId = useId();
  const gradId = `xemini-brand-sparkle-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoading) return;
    onSubmit(value);
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pastedText = event.clipboardData?.getData('text') ?? '';
    const candidate = extractCandidateUrl(pastedText);
    if (!candidate) return;

    event.preventDefault();
    onChange(candidate);
    if (!isLoading) {
      onSubmit(candidate);
    }
  };

  return (
    <header className={`studio-topbar ${styles.wrapper}`}>
      <div className="studio-topbar__inner">
        <div className="studio-brand">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1A56DB" />
                <stop offset="55%" stopColor="#111315" />
                <stop offset="100%" stopColor="#9A5B00" />
              </linearGradient>
            </defs>
            <path
              d="M12 1C12 7.075 7.075 12 1 12C7.075 12 12 16.925 12 23C12 16.925 16.925 12 23 12C16.925 12 12 7.075 12 1Z"
              fill={`url(#${gradId})`}
            />
          </svg>
          <span className="studio-brand__name">Xemini</span>
          <span className="studio-brand__tag">Chat → Carousel</span>
        </div>

        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.inputWell}>
            <Link2
              size={16}
              strokeWidth={1.8}
              className={styles.leadIcon}
              aria-hidden="true"
            />
            <input
              type="text"
              inputMode="url"
              aria-label="Gemini share URL"
              className={styles.input}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              onPaste={handlePaste}
              placeholder="Paste https://share.gemini.google/... or gemini.google.com/share/..."
              autoComplete="off"
              spellCheck={false}
            />
            {value.trim().length > 0 && (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={() => onChange('')}
                aria-label="Clear URL"
                disabled={isLoading}
              >
                <X size={15} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              className={`studio-btn-primary ${styles.submitBtn}`}
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2
                    size={15}
                    strokeWidth={2}
                    className={styles.spinIcon}
                    aria-hidden="true"
                  />
                  <span>Parsing...</span>
                </>
              ) : (
                <span>Generate Slides</span>
              )}
            </button>
          </div>
        </form>
      </div>

      {error ? (
        <div className={styles.alertRow}>
          <div
            role="alert"
            aria-live="polite"
            className="studio-alert studio-alert--danger"
          >
            {error}
          </div>
        </div>
      ) : null}
    </header>
  );
}
