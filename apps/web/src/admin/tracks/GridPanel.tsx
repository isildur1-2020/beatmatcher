import type { AdminTrack } from '@beatmatcher/shared';
import { type CSSProperties, useMemo } from 'react';
import { CloseIcon, TargetIcon, WarningIcon } from '../../components/ui/Icons.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { useT } from '../../i18n/i18n.ts';
import { cardClass } from '../components/styles.ts';
import { countGridStatuses } from '../lib/gridAnalysis.ts';
import { useAdmin, useAdminActions, useFailure } from '../state/context.tsx';
import { runSummaryText } from './gridText.ts';

interface GridPanelProps {
  tracks: readonly AdminTrack[];
  /** Tracks "Analyse all" works on (the available ones among the filtered list). */
  candidates: readonly AdminTrack[];
  onShowReview: () => void;
}

/** Beat-grid health of the library + "Analyse all" with progress and cancel. */
export function GridPanel({ tracks, candidates, onShowReview }: GridPanelProps) {
  const t = useT();
  const run = useAdmin((s) => s.analysis);
  const currentTitle = useAdmin((s) =>
    s.analysis?.currentId ? s.tracks.find((tr) => tr.id === s.analysis?.currentId)?.title : null,
  );
  const { analyseTracks, cancelAnalysis } = useAdminActions();
  const fail = useFailure();
  const show = useToast((s) => s.show);
  const counts = useMemo(() => countGridStatuses(tracks), [tracks]);
  const running = run?.running ?? false;

  const analyseAll = async () => {
    try {
      const finished = await analyseTracks(candidates.map((track) => track.id));
      if (finished) show(runSummaryText(t, finished));
    } catch (error) {
      fail(error);
    }
  };

  const percent = run && run.total > 0 ? Math.round((run.done / run.total) * 100) : 0;

  return (
    <section
      aria-label={t('admin.grid.label')}
      className={`${cardClass} flex flex-col gap-3 px-4 py-3`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span
            aria-hidden="true"
            className={`led mt-1.5 shrink-0 ${running ? 'animate-pulse' : ''}`}
            data-on="true"
            style={
              {
                '--led-color':
                  counts.doubtful > 0 || running
                    ? 'var(--color-led-amber)'
                    : counts.unchecked > 0
                      ? 'var(--color-ink-300)'
                      : 'var(--color-led-green)',
              } as CSSProperties
            }
          />
          <div className="min-w-0">
            <p className="text-sm font-medium">{t('admin.grid.label')}</p>
            <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-200">
              <span className={counts.doubtful > 0 ? 'font-semibold text-led-amber' : ''}>
                {t('admin.grid.needReview', { count: counts.doubtful })}
              </span>
              <span>{t('admin.grid.notAnalysed', { count: counts.unchecked })}</span>
              <span>{t('admin.grid.ok', { count: counts.verified + counts.corrected })}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {counts.doubtful > 0 && (
            <button type="button" className="pad h-10 px-3 text-sm" onClick={onShowReview}>
              <WarningIcon size={16} className="text-led-amber" />
              {t('admin.grid.showReview')}
            </button>
          )}
          <button
            type="button"
            className="pad h-10 px-4 text-sm"
            onClick={() => void analyseAll()}
            disabled={running || candidates.length === 0}
            title={t('admin.grid.analyseAllHint')}
          >
            <TargetIcon size={16} />
            {t('admin.grid.analyseAll', { count: candidates.length })}
          </button>
        </div>
      </div>

      {run && (
        <div className="border-t border-white/5 pt-3" aria-live="polite">
          {run.running ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap gap-x-3 text-xs text-ink-200">
                  <span className="font-mono text-ink-100">
                    {t('admin.grid.progress', { done: run.done, total: run.total })}
                  </span>
                  {run.cancelling ? (
                    <span>{t('admin.grid.cancelling')}</span>
                  ) : (
                    currentTitle && (
                      <span className="min-w-0 truncate">
                        {t('admin.grid.progressCurrent', { title: currentTitle })}
                      </span>
                    )
                  )}
                </p>
                <div
                  role="progressbar"
                  aria-label={t('admin.grid.progressLabel')}
                  aria-valuemin={0}
                  aria-valuemax={run.total}
                  aria-valuenow={run.done}
                  aria-valuetext={t('admin.grid.progress', { done: run.done, total: run.total })}
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/60 shadow-[inset_0_1px_2px_rgb(0_0_0/0.8)]"
                >
                  <div
                    className="h-full rounded-full bg-deck1/70 transition-[width] duration-300"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                className="pad h-9 shrink-0 px-3 text-sm"
                onClick={cancelAnalysis}
                disabled={run.cancelling}
              >
                <CloseIcon size={14} />
                {t('admin.grid.cancel')}
              </button>
            </div>
          ) : (
            <p className="text-xs text-ink-200">{runSummaryText(t, run)}</p>
          )}
        </div>
      )}

      <details className="group border-t border-white/5 pt-2 text-xs">
        <summary className="focus-ring inline-flex cursor-pointer list-none items-center gap-1.5 rounded text-ink-300 hover:text-ink-100 [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden="true"
            className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-current text-[10px] font-bold"
          >
            ?
          </span>
          {t('admin.grid.helpTitle')}
        </summary>
        <p className="mt-2 max-w-3xl leading-relaxed text-ink-200">{t('admin.grid.help')}</p>
      </details>
    </section>
  );
}
