'use client';

import type { Ref } from 'react';
import { useId } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Sparkles } from 'lucide-react';
import type { SlideConfig, SlideSpec } from '@/lib/slides/paginator';
import styles from './SlideCard.module.css';

export interface SlideCardProps {
  slide: SlideSpec;
  config: SlideConfig;
  isExportNode?: boolean;
  cardRef?: Ref<HTMLDivElement>;
}

function GeminiSparkleSvg({ className }: { className?: string }) {
  const rawId = useId();
  const gradId = `gemini-sparkle-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--card-sparkle-primary)" />
          <stop offset="50%" stopColor="var(--card-sparkle-mid)" />
          <stop offset="100%" stopColor="var(--card-sparkle-end)" />
        </linearGradient>
      </defs>
      <path
        d="M12 1C12 7.075 7.075 12 1 12C7.075 12 12 16.925 12 23C12 16.925 16.925 12 23 12C16.925 12 12 7.075 12 1Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}

export function SlideCard({
  slide,
  config,
  isExportNode = false,
  cardRef,
}: SlideCardProps) {
  const isFramedTheme =
    config.theme === 'editorial-paper' || config.theme === 'midnight-studio';

  const rawWatermark = config.watermark.trim();
  const watermarkText = rawWatermark
    ? rawWatermark.startsWith('@')
      ? rawWatermark
      : `@${rawWatermark}`
    : '';

  const showSwipeCue = isFramedTheme && !slide.isLastSlide;
  const shouldRenderFooter =
    config.showChrome || showSwipeCue || Boolean(watermarkText);

  const indexLabel = isFramedTheme
    ? `${String(slide.slideNumber).padStart(2, '0')} / ${String(slide.totalSlides).padStart(2, '0')}`
    : `${slide.slideNumber}/${slide.totalSlides}`;

  return (
    <div
      ref={cardRef}
      className="slide-card"
      data-card-theme={config.theme}
      data-font-density={config.fontDensity}
      data-aspect-ratio={config.aspectRatio}
      data-export-node={isExportNode ? 'true' : undefined}
    >
      <div className="slide-card__surface">
        <header className="slide-card__header">
          <div className="slide-card__header-left">
            <GeminiSparkleSvg className={styles.headerSparkleIcon} />
            <span className="slide-card__brand">Gemini</span>
            {slide.modelBadge ? (
              <span className="slide-card__model-badge">{slide.modelBadge}</span>
            ) : null}
          </div>

          <div className="slide-card__header-right">
            {config.showSlideNumbers ? (
              <span className="slide-card__index-pill">{indexLabel}</span>
            ) : null}
          </div>
        </header>

        <div className="slide-card__body">
          {slide.segments.map((segment) => {
            const unembeddedMedia = segment.media.filter(
              (item) => !segment.responseMarkdown.includes(item.url),
            );

            return (
              <div
                key={`${segment.turnId}-${segment.partNumber}`}
                className={styles.segment}
              >
                {segment.prompt !== null ? (
                  <div className="slide-card__prompt">{segment.prompt}</div>
                ) : segment.isContinuation ? (
                  <div className="slide-card__continuation">
                    Continued · Part {segment.partNumber} of{' '}
                    {segment.totalPartsForTurn}
                  </div>
                ) : null}

                {config.showThinking && segment.thoughts.length > 0 ? (
                  <div className="slide-card__thought">
                    <div className="slide-card__thought-header">
                      <Sparkles size={13} strokeWidth={2} aria-hidden="true" />
                      <span>Thinking Process</span>
                    </div>
                    {segment.thoughts.map((thought, idx) => (
                      <div key={`${thought.title}-${idx}`} className={styles.thoughtItem}>
                        {thought.title ? (
                          <div className="slide-card__thought-title">
                            {thought.title}
                          </div>
                        ) : null}
                        {thought.summary ? (
                          <p className="slide-card__thought-summary">
                            {thought.summary}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                <div className="slide-card__response">
                  <GeminiSparkleSvg className="slide-card__sparkle" />
                  <div className="slide-card__response-content">
                    <div className="xemini-markdown">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          img: ({ src, alt, node: _node, ...p }) => {
                            void _node;
                            if (typeof src !== 'string' || !src) return null;
                            return (
                              <img
                                src={src}
                                alt={alt ?? ''}
                                loading="eager"
                                {...p}
                              />
                            );
                          },
                        }}
                      >
                        {segment.responseMarkdown}
                      </ReactMarkdown>
                      {unembeddedMedia.map((m, idx) => (
                        <img
                          key={`${m.url}-${idx}`}
                          src={m.url}
                          alt={m.alt || 'Gemini generated image'}
                          loading="eager"
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {shouldRenderFooter ? (
          <footer className="slide-card__footer">
            <div className="slide-card__meta-row">
              {config.showChrome ? (
                <div className={styles.metaLeft}>
                  <span className="slide-card__disclaimer">
                    Gemini is AI and can make mistakes.
                  </span>
                  {showSwipeCue ? (
                    <span className="slide-card__swipe-cue">Swipe →</span>
                  ) : null}
                </div>
              ) : showSwipeCue ? (
                <span className="slide-card__swipe-cue">Swipe →</span>
              ) : (
                <span />
              )}

              {watermarkText ? (
                <span className="slide-card__watermark">{watermarkText}</span>
              ) : null}
            </div>
          </footer>
        ) : null}
      </div>
    </div>
  );
}
