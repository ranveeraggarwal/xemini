'use client';

import { useId, useState } from 'react';
import { Check, ChevronDown, Pencil, RotateCcw } from 'lucide-react';
import type { GeminiConversation } from '@/lib/gemini/types';
import type {
  AspectRatio,
  CardTheme,
  FontDensity,
  PacingMode,
  SlideConfig,
} from '@/lib/slides/paginator';
import styles from './ControlPanel.module.css';

export interface ControlPanelProps {
  conversation: GeminiConversation;
  config: SlideConfig;
  onConfigChange: (updater: (prev: SlideConfig) => SlideConfig) => void;
  hasThoughts: boolean;
}

type MobileTab = 'style' | 'extras' | 'turns';

interface ThemeOption {
  id: CardTheme;
  label: string;
  matBg: string;
  surfaceBg: string;
  promptBg: string;
  inkColor: string;
}

const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'gemini-light',
    label: 'Gemini Light',
    matBg: '#FFFFFF',
    surfaceBg: '#FFFFFF',
    promptBg: '#E9EEF6',
    inkColor: '#1F1F1F',
  },
  {
    id: 'gemini-dark',
    label: 'Gemini Dark',
    matBg: '#131314',
    surfaceBg: '#131314',
    promptBg: '#282A2C',
    inkColor: '#E3E3E3',
  },
  {
    id: 'editorial-paper',
    label: 'Editorial Paper',
    matBg: '#EFECE6',
    surfaceBg: '#FCFBF8',
    promptBg: '#F2EFE8',
    inkColor: '#1A1917',
  },
  {
    id: 'midnight-studio',
    label: 'Midnight Studio',
    matBg: '#0D1117',
    surfaceBg: '#141922',
    promptBg: '#1E2530',
    inkColor: '#F0F3F6',
  },
];

const ASPECT_OPTIONS: Array<{ id: AspectRatio; label: string; sub: string }> = [
  { id: '1:1', label: '1:1', sub: 'Square' },
  { id: '4:5', label: '4:5', sub: 'Portrait' },
  { id: '16:9', label: '16:9', sub: 'Wide' },
  { id: 'auto', label: 'Auto', sub: 'Tight' },
];

const DENSITY_OPTIONS: Array<{ id: FontDensity; label: string }> = [
  { id: 'punchy', label: 'Punchy' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'compact', label: 'Compact' },
];

const PACING_OPTIONS: Array<{ id: PacingMode; label: string }> = [
  { id: 'turn-per-slide', label: '1 Turn / Slide' },
  { id: 'compact-flow', label: 'Compact Flow' },
];

export function ControlPanel({
  conversation,
  config,
  onConfigChange,
  hasThoughts,
}: ControlPanelProps) {
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [activeTab, setActiveTab] = useState<MobileTab>('extras');
  const [isAppearanceOpen, setIsAppearanceOpen] = useState(false);
  const [expandedTurnId, setExpandedTurnId] = useState<string | null>(null);

  const selectedSet = new Set(config.selectedTurnIds);
  const selectedCount = conversation.turns.filter((t) =>
    selectedSet.has(t.id),
  ).length;

  const activeThemeLabel =
    THEME_OPTIONS.find((t) => t.id === config.theme)?.label ?? 'Gemini Light';
  const activeAspectLabel =
    ASPECT_OPTIONS.find((a) => a.id === config.aspectRatio)?.label ?? '1:1';

  const thinkingLabelId = `${baseId}-thinking-label`;
  const chromeLabelId = `${baseId}-chrome-label`;
  const numbersLabelId = `${baseId}-numbers-label`;
  const watermarkInputId = `${baseId}-watermark-input`;

  const stylePanelId = `${baseId}-panel-style`;
  const appearanceBodyId = `${baseId}-appearance-body`;
  const extrasPanelId = `${baseId}-panel-extras`;
  const turnsPanelId = `${baseId}-panel-turns`;

  return (
    <aside className={`studio-panel ${styles.panel}`} aria-label="Slide controls">
      <div className={styles.tabBar} role="tablist" aria-label="Control sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'style'}
          aria-controls={stylePanelId}
          className={styles.tabBtn}
          onClick={() => {
            setActiveTab('style');
            setIsAppearanceOpen(true);
          }}
        >
          Appearance
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'extras'}
          aria-controls={extrasPanelId}
          className={styles.tabBtn}
          onClick={() => setActiveTab('extras')}
        >
          Extras
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'turns'}
          aria-controls={turnsPanelId}
          className={styles.tabBtn}
          onClick={() => setActiveTab('turns')}
        >
          Turns ({selectedCount})
        </button>
      </div>

      <div className={styles.sections}>
        {/* Section 1: Appearance (collapsed by default) */}
        <section
          id={stylePanelId}
          className={styles.section}
          data-active={activeTab === 'style' ? 'true' : 'false'}
          aria-label="Appearance"
        >
          <button
            type="button"
            className={styles.accordionBtn}
            aria-expanded={isAppearanceOpen}
            aria-controls={appearanceBodyId}
            onClick={() => setIsAppearanceOpen((prev) => !prev)}
          >
            <span className={styles.sectionTitle}>Appearance</span>
            <span className={styles.accordionRight}>
              <span className={styles.accordionSummary}>
                {activeThemeLabel} · {activeAspectLabel}
              </span>
              <ChevronDown
                size={15}
                strokeWidth={2}
                className={`${styles.accordionChevron} ${isAppearanceOpen ? styles.accordionChevronOpen : ''}`}
                aria-hidden="true"
              />
            </span>
          </button>

          {isAppearanceOpen ? (
            <div id={appearanceBodyId} className={styles.accordionBody}>
          <div className={styles.controlGroup}>
            <span className={styles.groupLabel}>Card Theme</span>
            <div className={styles.themeGrid}>
              {THEME_OPTIONS.map((theme) => {
                const isSelected = config.theme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    className={styles.themeCard}
                    aria-pressed={isSelected}
                    onClick={() =>
                      onConfigChange((prev) => ({ ...prev, theme: theme.id }))
                    }
                  >
                    <div
                      className={styles.swatchBox}
                      style={{ background: theme.matBg }}
                      aria-hidden="true"
                    >
                      <div
                        className={styles.swatchInner}
                        style={{ background: theme.surfaceBg }}
                      >
                        <div
                          className={styles.swatchPrompt}
                          style={{ background: theme.promptBg }}
                        />
                        <div className={styles.swatchLines}>
                          <div
                            className={styles.swatchLine}
                            style={{ background: theme.inkColor, opacity: 0.78 }}
                          />
                          <div
                            className={styles.swatchLineShort}
                            style={{ background: theme.inkColor, opacity: 0.45 }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className={styles.themeFooter}>
                      <span className={styles.themeName}>{theme.label}</span>
                      {isSelected ? (
                        <Check
                          size={13}
                          strokeWidth={2.4}
                          className={styles.themeCheck}
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.controlGroup}>
            <span className={styles.groupLabel}>Aspect Ratio</span>
            <div className={styles.pillRow4}>
              {ASPECT_OPTIONS.map((aspect) => (
                <button
                  key={aspect.id}
                  type="button"
                  className={styles.pillBtn}
                  aria-pressed={config.aspectRatio === aspect.id}
                  onClick={() =>
                    onConfigChange((prev) => ({
                      ...prev,
                      aspectRatio: aspect.id,
                    }))
                  }
                >
                  <span>{aspect.label}</span>
                  <span className={styles.pillSub}>{aspect.sub}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={styles.controlGroup}>
            <span className={styles.groupLabel}>Font Scale</span>
            <div className={styles.pillRow3}>
              {DENSITY_OPTIONS.map((density) => (
                <button
                  key={density.id}
                  type="button"
                  className={styles.pillBtn}
                  aria-pressed={config.fontDensity === density.id}
                  onClick={() =>
                    onConfigChange((prev) => ({
                      ...prev,
                      fontDensity: density.id,
                    }))
                  }
                >
                  {density.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.controlGroup}>
            <span className={styles.groupLabel}>Pacing</span>
            <div className={styles.pillRow2}>
              {PACING_OPTIONS.map((pacing) => (
                <button
                  key={pacing.id}
                  type="button"
                  className={styles.pillBtn}
                  aria-pressed={config.pacingMode === pacing.id}
                  onClick={() =>
                    onConfigChange((prev) => ({
                      ...prev,
                      pacingMode: pacing.id,
                    }))
                  }
                >
                  {pacing.label}
                </button>
              ))}
            </div>
          </div>
            </div>
          ) : null}
        </section>

        {/* Section 2: Extras */}
        <section
          id={extrasPanelId}
          className={styles.section}
          data-active={activeTab === 'extras' ? 'true' : 'false'}
          aria-label="Extras"
        >
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Extras</h2>
          </div>

          <div className={styles.switchList}>
            <div className={styles.switchRow}>
              <div className={styles.switchInfo}>
                <div className={styles.switchLabelRow}>
                  <span id={thinkingLabelId} className={styles.switchLabel}>
                    Show Gemini Thinking
                  </span>
                  {hasThoughts ? (
                    <span className={styles.foundBadge}>Found</span>
                  ) : null}
                </div>
                {!hasThoughts ? (
                  <span className={styles.switchHint}>
                    No thinking steps in this chat
                  </span>
                ) : null}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={hasThoughts && config.showThinking}
                aria-labelledby={thinkingLabelId}
                disabled={!hasThoughts}
                className={styles.switchBtn}
                onClick={() =>
                  onConfigChange((prev) => ({
                    ...prev,
                    showThinking: !prev.showThinking,
                  }))
                }
              >
                <span className={styles.switchThumb} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.switchRow}>
              <div className={styles.switchInfo}>
                <span id={chromeLabelId} className={styles.switchLabel}>
                  Gemini Footer Disclaimer
                </span>
                <span className={styles.switchHint}>
                  Show AI disclaimer in footer
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={config.showChrome}
                aria-labelledby={chromeLabelId}
                className={styles.switchBtn}
                onClick={() =>
                  onConfigChange((prev) => ({
                    ...prev,
                    showChrome: !prev.showChrome,
                  }))
                }
              >
                <span className={styles.switchThumb} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.switchRow}>
              <div className={styles.switchInfo}>
                <span id={numbersLabelId} className={styles.switchLabel}>
                  Slide Numbers
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={config.showSlideNumbers}
                aria-labelledby={numbersLabelId}
                className={styles.switchBtn}
                onClick={() =>
                  onConfigChange((prev) => ({
                    ...prev,
                    showSlideNumbers: !prev.showSlideNumbers,
                  }))
                }
              >
                <span className={styles.switchThumb} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className={styles.controlGroup}>
            <label htmlFor={watermarkInputId} className={styles.groupLabel}>
              @handle Watermark
            </label>
            <input
              id={watermarkInputId}
              type="text"
              className={styles.textInput}
              value={config.watermark}
              onChange={(event) =>
                onConfigChange((prev) => ({
                  ...prev,
                  watermark: event.target.value,
                }))
              }
              placeholder="@yourhandle"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        </section>

        {/* Section 3: Turns & Edits */}
        <section
          id={turnsPanelId}
          className={styles.section}
          data-active={activeTab === 'turns' ? 'true' : 'false'}
          aria-label="Turns and edits"
        >
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Turns &amp; Edits</h2>
            <span className={styles.sectionMeta}>
              {selectedCount}/{conversation.turns.length} selected
            </span>
          </div>

          <div className={styles.turnList}>
            {conversation.turns.map((turn) => {
              const isSelected = selectedSet.has(turn.id);
              const edit = config.turnEdits[turn.id];
              const isEdited = Boolean(
                edit &&
                  (edit.prompt !== undefined ||
                    edit.responseMarkdown !== undefined),
              );
              const isExpanded = expandedTurnId === turn.id;
              const effectivePrompt =
                edit?.prompt !== undefined ? edit.prompt : turn.prompt;
              const effectiveResponse =
                edit?.responseMarkdown !== undefined
                  ? edit.responseMarkdown
                  : turn.responseMarkdown;

              const checkboxId = `${baseId}-turn-${turn.id}`;

              return (
                <div key={turn.id} className={styles.turnCard}>
                  <div className={styles.turnRow}>
                    <label
                      htmlFor={checkboxId}
                      className={styles.turnCheckLabel}
                    >
                      <input
                        id={checkboxId}
                        type="checkbox"
                        className={styles.turnCheckbox}
                        checked={isSelected}
                        onChange={() =>
                          onConfigChange((prev) => {
                            const prevSet = new Set(prev.selectedTurnIds);
                            const nextSelected = conversation.turns
                              .map((t) => t.id)
                              .filter((id) =>
                                id === turn.id ? !prevSet.has(id) : prevSet.has(id),
                              );
                            return { ...prev, selectedTurnIds: nextSelected };
                          })
                        }
                      />
                      <span className={styles.turnTextGroup}>
                        <span className={styles.turnTitleRow}>
                          <span className={styles.turnTitle}>
                            Turn {turn.index + 1}
                          </span>
                          {isEdited ? (
                            <span className={styles.editedTag}>Edited</span>
                          ) : null}
                        </span>
                        <span className={styles.turnSnippet}>
                          {effectivePrompt.trim() || 'Empty prompt'}
                        </span>
                      </span>
                    </label>

                    <div className={styles.turnActions}>
                      {isEdited ? (
                        <button
                          type="button"
                          className={styles.inlineActionBtn}
                          onClick={() =>
                            onConfigChange((prev) => {
                              const { [turn.id]: _removed, ...restEdits } =
                                prev.turnEdits;
                              void _removed;
                              return { ...prev, turnEdits: restEdits };
                            })
                          }
                          aria-label={`Reset Turn ${turn.index + 1} edits`}
                        >
                          <RotateCcw size={11} strokeWidth={2} aria-hidden="true" />
                          <span>Reset</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        className={styles.inlineActionBtn}
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedTurnId((curr) =>
                            curr === turn.id ? null : turn.id,
                          )
                        }
                        aria-label={`Edit Turn ${turn.index + 1}`}
                      >
                        <Pencil size={11} strokeWidth={2} aria-hidden="true" />
                        <span>{isExpanded ? 'Done' : 'Edit'}</span>
                      </button>
                    </div>
                  </div>

                  {isExpanded ? (
                    <div className={styles.editDrawer}>
                      <label className={styles.editFieldLabel}>
                        <span>Prompt</span>
                        <textarea
                          rows={2}
                          className={styles.editTextarea}
                          value={effectivePrompt}
                          onChange={(event) => {
                            const nextVal = event.target.value;
                            onConfigChange((prev) => ({
                              ...prev,
                              turnEdits: {
                                ...prev.turnEdits,
                                [turn.id]: {
                                  ...prev.turnEdits[turn.id],
                                  prompt: nextVal,
                                },
                              },
                            }));
                          }}
                        />
                      </label>

                      <label className={styles.editFieldLabel}>
                        <span>Response Markdown</span>
                        <textarea
                          rows={4}
                          className={styles.editTextarea}
                          value={effectiveResponse}
                          onChange={(event) => {
                            const nextVal = event.target.value;
                            onConfigChange((prev) => ({
                              ...prev,
                              turnEdits: {
                                ...prev.turnEdits,
                                [turn.id]: {
                                  ...prev.turnEdits[turn.id],
                                  responseMarkdown: nextVal,
                                },
                              },
                            }));
                          }}
                        />
                      </label>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </aside>
  );
}
