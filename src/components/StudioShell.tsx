'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link2 } from 'lucide-react';
import type { GeminiConversation } from '@/lib/gemini/types';
import {
  copySlideToClipboard,
  downloadSingleSlide,
  type ExportQuality,
} from '@/lib/share/export';
import { paginateConversation, type SlideConfig } from '@/lib/slides/paginator';
import { ControlPanel } from './ControlPanel';
import { LandingSeoContent } from './LandingSeoContent';
import { ShareDock } from './ShareDock';
import { SlideStage, type StageViewMode } from './SlideStage';
import { UrlInputBar } from './UrlInputBar';
import styles from './StudioShell.module.css';

const WATERMARK_STORAGE_KEY = 'xemini:watermark';

export interface StudioShellProps {
  initialUrl?: string;
}

function toSlug(title: string): string {
  const cleaned = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'xemini';
}

function createInitialConfig(): SlideConfig {
  return {
    theme: 'gemini-light',
    aspectRatio: '1:1',
    fontDensity: 'balanced',
    pacingMode: 'turn-per-slide',
    showThinking: false,
    showChrome: true,
    showSlideNumbers: true,
    watermark: '',
    selectedTurnIds: [],
    turnEdits: {},
  };
}

export function StudioShell({ initialUrl }: StudioShellProps) {
  const [conversation, setConversation] = useState<GeminiConversation | null>(
    null,
  );
  const [urlInput, setUrlInput] = useState(initialUrl ?? '');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<SlideConfig>(createInitialConfig);
  const [viewMode, setViewMode] = useState<StageViewMode>('carousel');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [exportQuality, setExportQuality] = useState<ExportQuality>(2);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const exportRefsRef = useRef<Map<string, HTMLElement>>(new Map());
  const activeControllerRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const watermarkHydratedRef = useRef(false);
  const skipNextWatermarkPersistRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Hydrate watermark from localStorage after mount to avoid SSR hydration mismatch
  useEffect(() => {
    let cancelled = false;
    try {
      const saved = window.localStorage.getItem(WATERMARK_STORAGE_KEY);
      if (typeof saved === 'string' && saved.length > 0) {
        skipNextWatermarkPersistRef.current = true;
        void Promise.resolve().then(() => {
          if (cancelled) return;
          setConfig((prev) =>
            prev.watermark === saved ? prev : { ...prev, watermark: saved },
          );
        });
      }
    } catch {
      // Ignore storage access errors
    } finally {
      watermarkHydratedRef.current = true;
    }
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist watermark updates only after hydration completes
  useEffect(() => {
    if (!watermarkHydratedRef.current) return;
    if (skipNextWatermarkPersistRef.current) {
      skipNextWatermarkPersistRef.current = false;
      return;
    }
    try {
      window.localStorage.setItem(WATERMARK_STORAGE_KEY, config.watermark);
    } catch {
      // Ignore storage access errors
    }
  }, [config.watermark]);

  const slides = useMemo(
    () => (conversation ? paginateConversation(conversation, config) : []),
    [conversation, config],
  );

  const safeActiveSlideIndex =
    slides.length > 0
      ? Math.min(Math.max(0, activeSlideIndex), slides.length - 1)
      : 0;

  const hasThoughts = useMemo(
    () =>
      conversation
        ? conversation.turns.some((t) => t.thoughts.length > 0)
        : false,
    [conversation],
  );

  const registerExportRef = useCallback(
    (slideId: string, el: HTMLElement | null) => {
      if (el) {
        exportRefsRef.current.set(slideId, el);
      } else {
        exportRefsRef.current.delete(slideId);
      }
    },
    [],
  );

  const getExportElements = useCallback(
    () =>
      slides
        .map((s) => exportRefsRef.current.get(s.id))
        .filter((el): el is HTMLElement => Boolean(el)),
    [slides],
  );

  const getActiveExportElement = useCallback(() => {
    const active = slides[safeActiveSlideIndex];
    return active ? (exportRefsRef.current.get(active.id) ?? null) : null;
  }, [slides, safeActiveSlideIndex]);

  const fetchConversation = useCallback(async (rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      setError('Please paste a public Gemini share link.');
      return;
    }

    if (activeControllerRef.current) {
      activeControllerRef.current.abort();
    }
    const controller = new AbortController();
    activeControllerRef.current = controller;

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: rawUrl }),
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      if (!response.ok) {
        let apiError = 'Failed to parse Gemini share link.';
        try {
          const payload = (await response.json()) as { error?: unknown };
          if (
            typeof payload?.error === 'string' &&
            payload.error.trim().length > 0
          ) {
            apiError = payload.error;
          }
        } catch {
          // Keep default error message
        }

        setError(apiError);
        return;
      }

      const parsed = (await response.json()) as GeminiConversation;
      if (controller.signal.aborted) return;

      setConversation(parsed);
      setUrlInput(parsed.sourceUrl || rawUrl);
      setConfig((prev) => ({
        ...prev,
        selectedTurnIds: parsed.turns.map((t) => t.id),
        turnEdits: {},
      }));
      setActiveSlideIndex(0);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      if (controller.signal.aborted) {
        return;
      }
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to reach Gemini parser. Please check your connection and try again.';
      setError(message);
    } finally {
      if (activeControllerRef.current === controller) {
        activeControllerRef.current = null;
        setIsLoading(false);
      }
    }
  }, []);

  // Auto-fetch deep-linked ?url=... conversation on mount
  useEffect(() => {
    if (!initialUrl || initialUrl.trim().length === 0) {
      return;
    }
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchConversation(initialUrl);
      }
    });
    return () => {
      cancelled = true;
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
    };
  }, [initialUrl, fetchConversation]);

  const handleCopySlide = useCallback(
    async (slideIndex: number): Promise<boolean> => {
      if (!conversation) return false;
      const targetSlide = slides[slideIndex];
      const el = targetSlide
        ? exportRefsRef.current.get(targetSlide.id)
        : undefined;
      if (!el) return false;

      const slug = toSlug(conversation.title);
      const num = String(slideIndex + 1).padStart(2, '0');

      try {
        await copySlideToClipboard(el, { pixelRatio: exportQuality });
        showToast(`Slide ${slideIndex + 1} PNG copied to clipboard.`);
        return true;
      } catch {
        try {
          await downloadSingleSlide(el, `${slug}-slide-${num}.png`, {
            pixelRatio: exportQuality,
          });
          showToast(
            `Clipboard unavailable — downloaded Slide ${slideIndex + 1} PNG instead.`,
          );
        } catch {
          showToast(`Unable to copy or download Slide ${slideIndex + 1} PNG.`);
        }
        return false;
      }
    },
    [slides, conversation, exportQuality, showToast],
  );

  const handleDownloadSlide = useCallback(
    async (slideIndex: number) => {
      if (!conversation) return;
      const targetSlide = slides[slideIndex];
      const el = targetSlide
        ? exportRefsRef.current.get(targetSlide.id)
        : undefined;
      if (!el) return;

      const slug = toSlug(conversation.title);
      const num = String(slideIndex + 1).padStart(2, '0');

      try {
        await downloadSingleSlide(el, `${slug}-slide-${num}.png`, {
          pixelRatio: exportQuality,
        });
        showToast(`Downloaded Slide ${slideIndex + 1} PNG.`);
      } catch {
        showToast(`Failed to download Slide ${slideIndex + 1} PNG.`);
      }
    },
    [slides, conversation, exportQuality, showToast],
  );

  return (
    <div className="studio-shell">
      <UrlInputBar
        value={urlInput}
        onChange={setUrlInput}
        onSubmit={(url) => void fetchConversation(url)}
        isLoading={isLoading}
        error={error}
      />

      {conversation ? (
        <main className="studio-workspace">
          <div className="studio-stage-col">
            <SlideStage
              slides={slides}
              config={config}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              activeSlideIndex={safeActiveSlideIndex}
              onActiveSlideChange={setActiveSlideIndex}
              onCopySlide={handleCopySlide}
              onDownloadSlide={handleDownloadSlide}
              registerExportRef={registerExportRef}
            />
          </div>

          <div className="studio-rail-col">
            <ControlPanel
              conversation={conversation}
              config={config}
              onConfigChange={setConfig}
              hasThoughts={hasThoughts}
            />

            <ShareDock
              conversation={conversation}
              slides={slides}
              activeSlideIndex={safeActiveSlideIndex}
              exportQuality={exportQuality}
              onExportQualityChange={setExportQuality}
              getExportElements={getExportElements}
              getActiveExportElement={getActiveExportElement}
            />
          </div>
        </main>
      ) : (
        <main className={styles.emptyWorkspace}>
          <section className={`studio-panel ${styles.emptyCard}`}>
            <div className={styles.emptyIcon} aria-hidden="true">
              <Link2 size={22} strokeWidth={1.8} />
            </div>
            <h1 className={styles.emptyTitle}>
              Turn any Google Gemini chat into social slides
            </h1>
            <p className={styles.emptyDesc}>
              Paste a public <code>share.gemini.google</code> or{' '}
              <code>gemini.google.com/share</code> link above to generate crisp
              1080px PNG screenshots and carousels ready for X, Threads, and
              Instagram.
            </p>
          </section>

          <LandingSeoContent />
        </main>
      )}

      {toastMessage ? (
        <div
          role="status"
          aria-live="polite"
          className={styles.toastContainer}
        >
          {toastMessage}
        </div>
      ) : null}
    </div>
  );
}
