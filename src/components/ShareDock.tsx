'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, Copy, Download, Share } from 'lucide-react';
import type { GeminiConversation } from '@/lib/gemini/types';
import {
  canNativeShareFiles,
  copySlideToClipboard,
  downloadCarouselZip,
  downloadSingleSlide,
  renderSlideToFile,
  shareFilesNatively,
  type ExportQuality,
} from '@/lib/share/export';
import { buildThreadsIntentUrl, buildXIntentUrl } from '@/lib/share/social';
import type { SlideSpec } from '@/lib/slides/paginator';
import styles from './ShareDock.module.css';

const noopSubscribe = () => () => {};
const getClientCanNativeShare = () => canNativeShareFiles();
const getServerCanNativeShare = () => false;

export interface ShareDockProps {
  conversation: GeminiConversation;
  slides: SlideSpec[];
  activeSlideIndex: number;
  exportQuality: ExportQuality;
  onExportQualityChange: (q: ExportQuality) => void;
  getExportElements: () => HTMLElement[];
  getActiveExportElement: () => HTMLElement | null;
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
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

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

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 5000);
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

  const handleShareIntent = async (platform: 'x' | 'threads') => {
    if (!hasSlides || isExporting) return;
    setIsExporting(true);
    const intentUrl =
      platform === 'x' ? buildXIntentUrl('') : buildThreadsIntentUrl('');
    const platformLabel = platform === 'x' ? 'X' : 'Threads';

    try {
      const activeEl = getActiveExportElement();
      if (activeEl) {
        try {
          await copySlideToClipboard(activeEl, { pixelRatio: exportQuality });
          showToast(
            `Slide PNG copied — press ⌘V / Ctrl+V in ${platformLabel} (or drag downloaded slides)`,
          );
        } catch {
          await downloadSingleSlide(activeEl, activeFilename, {
            pixelRatio: exportQuality,
          });
          showToast(
            `Clipboard unavailable — downloaded Slide PNG; drag into ${platformLabel}`,
          );
        }
      }
      window.open(intentUrl, '_blank', 'noopener,noreferrer');
    } catch {
      showToast('Failed to prepare slide image for sharing.');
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
    try {
      const files = await Promise.all(
        elements.map((el, idx) =>
          renderSlideToFile(
            el,
            `${slug}-slide-${String(idx + 1).padStart(2, '0')}.png`,
            { pixelRatio: exportQuality },
          ),
        ),
      );
      await shareFilesNatively(files, {
        title: conversation.title,
      });
    } catch {
      showToast('Could not open mobile share sheet.');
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

      {canNativeShare ? (
        <button
          type="button"
          className={`studio-btn-primary ${styles.fullBtn}`}
          disabled={!hasSlides || isExporting}
          onClick={() => void handleMobileShare()}
        >
          <Share size={15} strokeWidth={2} aria-hidden="true" />
          <span>Mobile Share Sheet</span>
        </button>
      ) : null}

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

      {toastMessage ? (
        <div
          role="status"
          aria-live="polite"
          className={`studio-alert studio-alert--success ${styles.toast}`}
        >
          {toastMessage}
        </div>
      ) : null}
    </section>
  );
}
