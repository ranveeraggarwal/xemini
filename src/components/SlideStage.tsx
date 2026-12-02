'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  GalleryHorizontalEnd,
  LayoutGrid,
  Rows3,
} from 'lucide-react';
import {
  getAspectDimensions,
  type SlideConfig,
  type SlideSpec,
} from '@/lib/slides/paginator';
import { SlideCard } from './SlideCard';
import styles from './SlideStage.module.css';

export type StageViewMode = 'carousel' | 'x-grid' | 'threads-carousel';

export interface SlideStageProps {
  slides: SlideSpec[];
  config: SlideConfig;
  viewMode: StageViewMode;
  onViewModeChange: (mode: StageViewMode) => void;
  activeSlideIndex: number;
  onActiveSlideChange: (index: number) => void;
  /** Resolves true only when the PNG was copied to the clipboard. */
  onCopySlide: (slideIndex: number) => Promise<boolean>;
  onDownloadSlide: (slideIndex: number) => Promise<void>;
  registerExportRef: (slideId: string, el: HTMLElement | null) => void;
}

interface ScaledSlotProps {
  slide: SlideSpec;
  config: SlideConfig;
  scale: number;
  logicalWidth: number;
  logicalHeight: number | null;
  className?: string;
}

function ScaledSlideSlot({
  slide,
  config,
  scale,
  logicalWidth,
  logicalHeight,
  className,
}: ScaledSlotProps) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [measuredAutoHeight, setMeasuredAutoHeight] = useState<number | null>(null);

  useEffect(() => {
    if (logicalHeight !== null) {
      return;
    }
    const el = innerRef.current;
    if (!el) return;

    const update = () => {
      const h = el.offsetHeight;
      if (h > 0) setMeasuredAutoHeight(h);
    };
    update();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [logicalHeight, slide, config]);

  const effectiveHeight =
    logicalHeight !== null ? logicalHeight : (measuredAutoHeight ?? 480);

  const slotStyle = {
    '--card-w': `${logicalWidth}px`,
    '--card-h': `${effectiveHeight}px`,
    '--stage-scale': String(scale),
    ...(logicalHeight === null && measuredAutoHeight !== null && scale < 1
      ? { height: `${Math.ceil(measuredAutoHeight * scale)}px` }
      : {}),
  } as React.CSSProperties;

  return (
    <div
      className={`slide-scale-slot ${className ?? ''}`}
      data-aspect-ratio={config.aspectRatio}
      style={slotStyle}
    >
      <div ref={innerRef} className="slide-scale-slot__inner">
        <SlideCard slide={slide} config={config} />
      </div>
    </div>
  );
}

export function SlideStage({
  slides,
  config,
  viewMode,
  onViewModeChange,
  activeSlideIndex,
  onActiveSlideChange,
  onCopySlide,
  onDownloadSlide,
  registerExportRef,
}: SlideStageProps) {
  const stageBodyRef = useRef<HTMLDivElement | null>(null);
  const slideItemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [containerWidth, setContainerWidth] = useState<number>(640);
  const [copiedSlideIndex, setCopiedSlideIndex] = useState<number | null>(null);
  const [busySlideIndex, setBusySlideIndex] = useState<number | null>(null);

  useEffect(() => {
    const el = stageBodyRef.current;
    if (!el) return;

    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setContainerWidth(el.clientWidth);
      }
    };
    updateWidth();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const dims = getAspectDimensions(config.aspectRatio, 2);
  const safeActiveIndex =
    slides.length > 0 ? Math.min(Math.max(0, activeSlideIndex), slides.length - 1) : 0;

  const horizontalPadding = containerWidth < 520 ? 28 : 48;
  const availableCarouselWidth = Math.max(200, containerWidth - horizontalPadding);
  const carouselScale = Math.min(1, availableCarouselWidth / dims.logicalWidth);

  const xGridSlides = slides.slice(0, 4);
  const xGridContainerWidth = Math.min(532, Math.max(220, containerWidth - 56));
  const xCellWidth =
    xGridSlides.length <= 1 ? xGridContainerWidth : (xGridContainerWidth - 2) / 2;
  const xGridScale = Math.min(1, xCellWidth / dims.logicalWidth);

  const threadsTrackWidth = Math.min(512, Math.max(220, containerWidth - 52));
  const threadsItemWidth = threadsTrackWidth * 0.78;
  const threadsScale = Math.min(1, threadsItemWidth / dims.logicalWidth);

  const dimsLabel = `${slides.length} ${slides.length === 1 ? 'slide' : 'slides'} · ${dims.targetExportWidth}×${dims.targetExportHeight ?? 'auto'}`;
  const conversationTitle = slides[0]?.title ?? '';

  const selectAndScroll = (idx: number) => {
    const clamped = Math.min(Math.max(0, idx), Math.max(0, slides.length - 1));
    onActiveSlideChange(clamped);
    const target = slideItemRefs.current[clamped];
    target?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  };

  const handleCopy = async (idx: number) => {
    setBusySlideIndex(idx);
    try {
      const copied = await onCopySlide(idx);
      if (copied) {
        setCopiedSlideIndex(idx);
        window.setTimeout(() => {
          setCopiedSlideIndex((curr) => (curr === idx ? null : curr));
        }, 2000);
      }
    } catch {
      // Parent / ShareDock handles fallback or notification
    } finally {
      setBusySlideIndex((curr) => (curr === idx ? null : curr));
    }
  };

  const handleDownload = async (idx: number) => {
    setBusySlideIndex(idx);
    try {
      await onDownloadSlide(idx);
    } finally {
      setBusySlideIndex((curr) => (curr === idx ? null : curr));
    }
  };

  const normalizedWatermark = config.watermark.trim()
    ? config.watermark.trim().startsWith('@')
      ? config.watermark.trim()
      : `@${config.watermark.trim()}`
    : '@xemini';

  return (
    <section className={styles.stage} aria-label="Slide preview stage">
      <div className={styles.toolbar}>
        <div className={styles.metaGroup}>
          <span className={styles.dimsBadge}>{dimsLabel}</span>
          {slides.length > 0 && conversationTitle ? (
            <span className={styles.titlePill} title={conversationTitle}>
              {conversationTitle}
            </span>
          ) : null}
        </div>

        <div
          className={styles.viewSwitcher}
          role="group"
          aria-label="Preview mode"
        >
          <button
            type="button"
            className={styles.viewBtn}
            aria-pressed={viewMode === 'carousel'}
            onClick={() => onViewModeChange('carousel')}
          >
            <Rows3 size={14} strokeWidth={1.8} aria-hidden="true" />
            <span>Carousel Strip</span>
          </button>
          <button
            type="button"
            className={styles.viewBtn}
            aria-pressed={viewMode === 'x-grid'}
            onClick={() => onViewModeChange('x-grid')}
          >
            <LayoutGrid size={14} strokeWidth={1.8} aria-hidden="true" />
            <span>X 2×2 Grid</span>
          </button>
          <button
            type="button"
            className={styles.viewBtn}
            aria-pressed={viewMode === 'threads-carousel'}
            onClick={() => onViewModeChange('threads-carousel')}
          >
            <GalleryHorizontalEnd size={14} strokeWidth={1.8} aria-hidden="true" />
            <span>Threads Carousel</span>
          </button>
        </div>
      </div>

      {slides.length > 4 ? (
        <div role="status" className="studio-alert studio-alert--warning">
          X supports up to 4 images per post (showing first 4 of {slides.length}{' '}
          in X Grid). Switch to Compact pacing or download all for a thread /
          Threads.
        </div>
      ) : null}

      <div ref={stageBodyRef} className={styles.stageBody}>
        {slides.length === 0 ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>
              Select at least one turn to preview slides
            </p>
            <p className={styles.emptyHint}>
              Use the Turns &amp; Edits checklist to include conversation turns.
            </p>
          </div>
        ) : viewMode === 'carousel' ? (
          <div className={styles.carouselShell}>
            <div className={styles.carouselNav}>
              <span className={styles.navHint}>
                Active: Slide {safeActiveIndex + 1} of {slides.length}
              </span>
              <div className={styles.navButtons}>
                <button
                  type="button"
                  className={styles.navBtn}
                  onClick={() => selectAndScroll(safeActiveIndex - 1)}
                  disabled={safeActiveIndex <= 0}
                  aria-label="Previous slide"
                >
                  <ChevronLeft size={17} strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={styles.navBtn}
                  onClick={() => selectAndScroll(safeActiveIndex + 1)}
                  disabled={safeActiveIndex >= slides.length - 1}
                  aria-label="Next slide"
                >
                  <ChevronRight size={17} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className={styles.carouselTrack}>
              {slides.map((slide, idx) => {
                const isActive = idx === safeActiveIndex;
                const isCopied = copiedSlideIndex === idx;
                const isBusy = busySlideIndex === idx;

                return (
                  <div
                    key={slide.id}
                    ref={(el) => {
                      slideItemRefs.current[idx] = el;
                    }}
                    className={styles.carouselItem}
                    data-active={isActive ? 'true' : undefined}
                  >
                    <div
                      className={styles.cardFrame}
                      onClick={() => onActiveSlideChange(idx)}
                    >
                      <ScaledSlideSlot
                        slide={slide}
                        config={config}
                        scale={carouselScale}
                        logicalWidth={dims.logicalWidth}
                        logicalHeight={dims.logicalHeight}
                      />
                    </div>

                    <div className={styles.cardActions}>
                      <button
                        type="button"
                        className={styles.selectSlideBtn}
                        aria-pressed={isActive}
                        onClick={() => onActiveSlideChange(idx)}
                      >
                        Slide {slide.slideNumber}
                      </button>

                      <div className={styles.quickActionGroup}>
                        <button
                          type="button"
                          className={styles.quickBtn}
                          onClick={() => void handleCopy(idx)}
                          disabled={isBusy}
                          aria-label={`Copy Slide ${slide.slideNumber} PNG`}
                        >
                          {isCopied ? (
                            <>
                              <Check size={13} strokeWidth={2.2} aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={13} strokeWidth={1.8} aria-hidden="true" />
                              <span>Copy PNG</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          className={styles.quickBtn}
                          onClick={() => void handleDownload(idx)}
                          disabled={isBusy}
                          aria-label={`Download Slide ${slide.slideNumber} PNG`}
                        >
                          <Download size={13} strokeWidth={1.8} aria-hidden="true" />
                          <span>Download PNG</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : viewMode === 'x-grid' ? (
          <div className={styles.xPostMockup}>
            <div className={styles.mockupHeader}>
              <div className={styles.mockupAuthor}>
                <span className={styles.mockupAvatar} aria-hidden="true">
                  X
                </span>
                <div>
                  <div className={styles.mockupName}>X Post Preview</div>
                  <div className={styles.mockupHandle}>{normalizedWatermark}</div>
                </div>
              </div>
              <span className={styles.mockupBadge}>
                {xGridSlides.length}/4 images
              </span>
            </div>

            <div
              className={styles.xGrid}
              data-count={String(xGridSlides.length)}
            >
              {xGridSlides.map((slide, idx) => (
                <div
                  key={slide.id}
                  className={styles.xGridCell}
                  data-active={idx === safeActiveIndex ? 'true' : undefined}
                  onClick={() => onActiveSlideChange(idx)}
                >
                  <ScaledSlideSlot
                    slide={slide}
                    config={config}
                    scale={xGridScale}
                    logicalWidth={dims.logicalWidth}
                    logicalHeight={dims.logicalHeight}
                    className={styles.cellSlotOverride}
                  />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className={styles.threadsMockup}>
            <div className={styles.mockupHeader}>
              <div className={styles.mockupAuthor}>
                <span className={styles.mockupAvatar} aria-hidden="true">
                  @
                </span>
                <div>
                  <div className={styles.mockupName}>Threads Preview</div>
                  <div className={styles.mockupHandle}>{normalizedWatermark}</div>
                </div>
              </div>
              <span className={styles.mockupBadge}>
                Up to 20 slides supported
              </span>
            </div>

            <div className={styles.threadsTrack}>
              {slides.slice(0, 20).map((slide, idx) => (
                <div
                  key={slide.id}
                  className={styles.threadsItem}
                  data-active={idx === safeActiveIndex ? 'true' : undefined}
                  onClick={() => onActiveSlideChange(idx)}
                >
                  <div className={styles.threadsFrame}>
                    <ScaledSlideSlot
                      slide={slide}
                      config={config}
                      scale={threadsScale}
                      logicalWidth={dims.logicalWidth}
                      logicalHeight={dims.logicalHeight}
                      className={styles.cellSlotOverride}
                    />
                  </div>
                  <span className={styles.threadsCaption}>
                    Slide {slide.slideNumber} of {slides.length}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Unscaled off-screen export mirror for crisp modern-screenshot capture */}
      <div className="slide-export-mirror" aria-hidden="true">
        {slides.map((slide) => (
          <SlideCard
            key={`export-${slide.id}`}
            slide={slide}
            config={config}
            isExportNode
            cardRef={(el) => registerExportRef(slide.id, el)}
          />
        ))}
      </div>
    </section>
  );
}
