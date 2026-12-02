'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, Copy, Download, Share } from 'lucide-react';
import type { GeminiConversation } from '@/lib/gemini/types';
import {
  canNativeShareFiles,
  copySlideToClipboard,
  downloadCarouselZip,
  downloadSingleSlide,
  isMobileBrowser,
  renderSlideToFile,
  shareFilesNatively,
  type ExportQuality,
} from '@/lib/share/export';
import { buildThreadsIntentUrl, buildXIntentUrl } from '@/lib/share/social';
import type { SlideSpec } from '@/lib/slides/paginator';
import styles from './ShareDock.module.css';

const noopSubscribe = () => () => {};
// The single "Share on Social Media" button replaces the X / Threads buttons on
// mobile only. Desktop browsers that also support file sharing (Safari on macOS,
// Chrome / Edge on Windows and ChromeOS) keep the clipboard + composer flow.
const getClientCanNativeShare = () =>
  isMobileBrowser() && canNativeShareFiles();
const getServerCanNativeShare = () => false;

/**
 * Opens a URL in a new tab and reports whether the browser allowed it.
 * `window.open` always returns null when the `noopener` / `noreferrer`
 * features are requested, so the opener link is severed manually instead.
 */
function openInNewTab(url: string): boolean {
  if (typeof window === 'undefined') return false;
  const win = window.open(url, '_blank');
  if (!win) return false;
  try {
    win.opener = null;
  } catch {
    // Ignore cross-origin access errors
  }
  return true;
}

export interface ShareDockProps {
  conversation: GeminiConversation;
  slides: SlideSpec[];
  activeSlideIndex: number;
  exportQuality: ExportQuality;
  onExportQualityChange: (q: ExportQuality) => void;
  getExportElements: () => HTMLElement[];
  getActiveExportElement: () => HTMLElement | null;
}

interface ToastState {
  message: string;
  actionLabel?: string;
  actionHref?: string;
}

function XLogoSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function ThreadsLogoSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12a7 7 0 1 0-2.5 5.36" />
      <path d="M16 12c0-2.5-1.5-4-4-4s-4 1.5-4 4 1.5 4 4 4c1.8 0 3.2-1 3.6-2.5.4-1.5.4-3.5.4-5.5" />
    </svg>
  );
}

function toSlug(title: string): string {
  const cleaned = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'xemini';
}

export function ShareDock({
  conversation,
  slides,
  activeSlideIndex,
  exportQuality,
  onExportQualityChange,
  getExportElements,
  getActiveExportElement,
}: ShareDockProps) {
  const canNativeShare = useSyncExternalStore(
    noopSubscribe,
    getClientCanNativeShare,
    getServerCanNativeShare,
  );
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [zipProgress, setZipProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [pendingNativeShare, setPendingNativeShare] = useState<{
    platformLabel: string;
    files: File[];
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  // Clear pending cached files if slide set or quality changes
  const slideKey = `${slides.map((s) => s.id).join('|')}:${exportQuality}`;
  const prevSlideKeyRef = useRef(slideKey);
  useEffect(() => {
    if (prevSlideKeyRef.current !== slideKey) {
      prevSlideKeyRef.current = slideKey;
      setPendingNativeShare(null);
    }
  }, [slideKey]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const showToast = (next: ToastState | string) => {
    const state: ToastState =
      typeof next === 'string' ? { message: next } : next;
    setToast(state);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(
      () => {
        setToast(null);
      },
      state.actionHref ? 10000 : 5000,
    );
  };

  const triggerCopiedState = () => {
    setCopiedFeedback(true);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedFeedback(false);
    }, 2000);
  };

  const hasSlides = slides.length > 0;
  const slug = toSlug(conversation.title);
  const activeSlideNum = String(
    Math.min(Math.max(0, activeSlideIndex), Math.max(0, slides.length - 1)) + 1,
  ).padStart(2, '0');
  const activeFilename = `${slug}-slide-${activeSlideNum}.png`;

  const renderFilesSequentially = async (
    elements: HTMLElement[],
  ): Promise<File[]> => {
    const files: File[] = [];
    for (let i = 0; i < elements.length; i += 1) {
      const file = await renderSlideToFile(
        elements[i],
        `${slug}-slide-${String(i + 1).padStart(2, '0')}.png`,
        { pixelRatio: exportQuality },
      );
      files.push(file);
    }
    return files;
  };

  const handlePendingNativeShareClick = async () => {
    if (!pendingNativeShare) return;
    const { files, platformLabel } = pendingNativeShare;
    try {
      const result = await shareFilesNatively(files);
      setPendingNativeShare(null);
      if (result === 'shared') {
        showToast(`Shared ${files.length} slide${files.length === 1 ? '' : 's'} to ${platformLabel}.`);
      }
    } catch {
      setPendingNativeShare(null);
      showToast('Could not open share sheet. Use Download All instead.');
    }
  };

  const handleShareIntent = async (platform: 'x' | 'threads') => {
    if (!hasSlides || isExporting) return;
    setIsExporting(true);
    setPendingNativeShare(null);

    const intentUrl =
      platform === 'x' ? buildXIntentUrl('') : buildThreadsIntentUrl('');
    const platformLabel = platform === 'x' ? 'X' : 'Threads';
    const isMobile = isMobileBrowser();

    try {
      // On Android / mobile browsers with Web Share API file support, open the
      // native share sheet with rendered PNG files so users can pick X or Threads
      // directly with all slides attached.
      if (isMobile && canNativeShareFiles()) {
        const allElements = getExportElements();
        const maxForPlatform = platform === 'x' ? 4 : 20;
        const targetElements = allElements.slice(0, maxForPlatform);

        if (targetElements.length > 0) {
          const files = await renderFilesSequentially(targetElements);
          try {
            const result = await shareFilesNatively(files);
            if (result === 'shared') {
              showToast(
                `Shared ${files.length} slide${files.length === 1 ? '' : 's'}!`,
              );
            }
            return;
          } catch (err: unknown) {
            // On slower Android phones, rendering PNGs can outlast transient
            // user activation, causing NotAllowedError. Keep the rendered files
            // ready so a single immediate tap opens the share sheet in 0ms.
            const errName =
              err instanceof Error
                ? err.name
                : typeof err === 'object' && err !== null && 'name' in err
                  ? String((err as { name?: unknown }).name)
                  : '';
            if (errName === 'NotAllowedError') {
              setPendingNativeShare({ platformLabel, files });
              showToast(
                `Slides ready — tap "Open ${platformLabel} Share Sheet" below.`,
              );
              return;
            }
            // Otherwise fall through to download + direct intent link
          }
        }
      }

      // Mobile fallback without Web Share API (e.g. HTTP preview or Firefox Android):
      // download the slide PNG to the device gallery and give a direct non-blocked link.
      if (isMobile) {
        const activeEl = getActiveExportElement();
        if (activeEl) {
          await downloadSingleSlide(activeEl, activeFilename, {
            pixelRatio: exportQuality,
          });
        }
        const opened = openInNewTab(intentUrl);
        showToast({
          message: opened
            ? `Slide PNG saved to Downloads — attach it in ${platformLabel}.`
            : `Slide PNG saved to Downloads — tap below to open ${platformLabel}.`,
          actionLabel: `Open ${platformLabel}`,
          actionHref: intentUrl,
        });
        return;
      }

      // Desktop flow: copy active slide PNG to clipboard (or download), then open composer.
      const activeEl = getActiveExportElement();
      let copied = false;
      if (activeEl) {
        try {
          await copySlideToClipboard(activeEl, { pixelRatio: exportQuality });
          copied = true;
        } catch {
          await downloadSingleSlide(activeEl, activeFilename, {
            pixelRatio: exportQuality,
          });
        }
      }

      const opened = openInNewTab(intentUrl);
      showToast({
        message: copied
          ? `Slide PNG copied — press ⌘V / Ctrl+V in ${platformLabel}.`
          : `Slide PNG downloaded — drag it into ${platformLabel}.`,
        actionLabel: opened ? undefined : `Open ${platformLabel}`,
        actionHref: opened ? undefined : intentUrl,
      });
    } catch {
      showToast({
        message: `Could not prepare slide image automatically.`,
        actionLabel: `Open ${platformLabel}`,
        actionHref: intentUrl,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyPng = async () => {
    if (!hasSlides || isExporting) return;
    const activeEl = getActiveExportElement();
    if (!activeEl) return;

    setIsExporting(true);
    try {
      await copySlideToClipboard(activeEl, { pixelRatio: exportQuality });
      triggerCopiedState();
      showToast('Slide PNG copied to clipboard.');
    } catch {
      try {
        await downloadSingleSlide(activeEl, activeFilename, {
          pixelRatio: exportQuality,
        });
        showToast(
          'Clipboard image copy is unsupported here — downloaded PNG instead.',
        );
      } catch {
        showToast('Unable to copy or download slide PNG.');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadAll = async () => {
    if (!hasSlides || isExporting) return;
    const elements = getExportElements();
    if (elements.length === 0) return;

    setIsExporting(true);
    setZipProgress(null);
    try {
      if (elements.length === 1) {
        await downloadSingleSlide(elements[0], `${slug}-slide-01.png`, {
          pixelRatio: exportQuality,
        });
        showToast('Downloaded slide PNG.');
      } else {
        await downloadCarouselZip(elements, conversation.title, {
          pixelRatio: exportQuality,
          onProgress: (done, total) => setZipProgress({ done, total }),
        });
        showToast(`Downloaded ${elements.length} slides as ZIP.`);
      }
    } catch {
      showToast('Failed to export slide images.');
    } finally {
      setIsExporting(false);
      setZipProgress(null);
    }
  };

  const handleMobileShare = async () => {
    if (!hasSlides || isExporting) return;
    const elements = getExportElements();
    if (elements.length === 0) return;

    setIsExporting(true);
    setPendingNativeShare(null);
    try {
      const files = await renderFilesSequentially(elements);
      try {
        const result = await shareFilesNatively(files);
        if (result === 'shared') {
          showToast(
            `Shared ${files.length} slide${files.length === 1 ? '' : 's'}!`,
          );
        }
      } catch (err: unknown) {
        const errName =
          err instanceof Error
            ? err.name
            : typeof err === 'object' && err !== null && 'name' in err
              ? String((err as { name?: unknown }).name)
              : '';
        if (errName === 'NotAllowedError') {
          setPendingNativeShare({ platformLabel: 'Share', files });
          showToast('Slides ready — tap the button above to open Share Sheet.');
        } else {
          showToast('Could not open mobile share sheet.');
        }
      }
    } catch {
      showToast('Could not render slides for sharing.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <section
      className={`studio-panel ${styles.dock}`}
      aria-label="Export and post actions"
    >
      <div className={styles.qualityRow}>
        <span className={styles.qualityLabel}>Export Quality</span>
        <div
          className={styles.qualityTrack}
          role="group"
          aria-label="Export quality"
        >
          <button
            type="button"
            className={styles.qualityBtn}
            aria-pressed={exportQuality === 2}
            onClick={() => onExportQualityChange(2)}
          >
            2x
          </button>
          <button
            type="button"
            className={styles.qualityBtn}
            aria-pressed={exportQuality === 3}
            onClick={() => onExportQualityChange(3)}
          >
            3x
          </button>
        </div>
      </div>

      {pendingNativeShare ? (
        <button
          type="button"
          className={`studio-btn-primary ${styles.fullBtn}`}
          onClick={() => void handlePendingNativeShareClick()}
        >
          <Share size={15} strokeWidth={2} aria-hidden="true" />
          <span>
            Open Share Sheet ({pendingNativeShare.files.length}{' '}
            {pendingNativeShare.files.length === 1 ? 'PNG' : 'PNGs'})
          </span>
        </button>
      ) : canNativeShare ? (
        <button
          type="button"
          className={`studio-btn-primary ${styles.fullBtn}`}
          disabled={!hasSlides || isExporting}
          onClick={() => void handleMobileShare()}
        >
          <Share size={15} strokeWidth={2} aria-hidden="true" />
          <span>Share on Social Media</span>
        </button>
      ) : (
        <div className={styles.primaryActions}>
          <button
            type="button"
            className={`studio-btn-primary ${styles.actionBtn}`}
            disabled={!hasSlides || isExporting}
            onClick={() => void handleShareIntent('x')}
            aria-label="Post to X"
          >
            <XLogoSvg />
            <span>X</span>
          </button>

          <button
            type="button"
            className={`studio-btn-secondary ${styles.actionBtn} ${styles.threadsBtn}`}
            disabled={!hasSlides || isExporting}
            onClick={() => void handleShareIntent('threads')}
            aria-label="Post to Threads"
          >
            <ThreadsLogoSvg />
            <span>Threads</span>
          </button>
        </div>
      )}

      <div className={styles.utilityActions}>
        <button
          type="button"
          className={`studio-btn-secondary ${styles.actionBtn}`}
          disabled={!hasSlides || isExporting}
          onClick={() => void handleCopyPng()}
        >
          {copiedFeedback ? (
            <>
              <Check size={14} strokeWidth={2.2} aria-hidden="true" />
              <span>Copied ✓</span>
            </>
          ) : (
            <>
              <Copy size={14} strokeWidth={1.8} aria-hidden="true" />
              <span>Copy PNG</span>
            </>
          )}
        </button>

        <button
          type="button"
          className={`studio-btn-secondary ${styles.actionBtn}`}
          disabled={!hasSlides || isExporting}
          onClick={() => void handleDownloadAll()}
        >
          <Download size={14} strokeWidth={1.8} aria-hidden="true" />
          <span>
            {zipProgress
              ? `Packing ${zipProgress.done}/${zipProgress.total}...`
              : slides.length === 1
                ? 'Download PNG'
                : 'Download All'}
          </span>
        </button>
      </div>

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className={`studio-alert studio-alert--success ${styles.toast}`}
        >
          <span>{toast.message}</span>
          {toast.actionHref && toast.actionLabel ? (
            <a
              href={toast.actionHref}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.toastActionLink}
            >
              {toast.actionLabel} →
            </a>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
