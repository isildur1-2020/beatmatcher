import type { Locale, Translate } from '../../i18n/i18n.ts';
import { formatBpm } from '../lib/format.ts';
import type { GridPlan } from '../lib/gridAnalysis.ts';
import type { AnalysisRun } from '../state/adminStore.ts';

/** "Beat grid corrected: 136.991 BPM, first downbeat at 12 ms." */
export function outcomeText(t: Translate, locale: Locale, outcome: GridPlan): string {
  switch (outcome.status) {
    case 'verified':
      return t('admin.grid.outcome.verified', { bpm: formatBpm(outcome.bpm, locale) });
    case 'corrected':
      return t('admin.grid.outcome.corrected', {
        bpm: formatBpm(outcome.bpm, locale),
        offset: outcome.beatOffsetMs,
      });
    default:
      return t('admin.grid.outcome.doubtful');
  }
}

/** Summary of a finished (or cancelled) "analyse all". */
export function runSummaryText(t: Translate, run: AnalysisRun): string {
  const vars = { ...run.counts, done: run.done, total: run.total };
  return run.cancelled ? t('admin.grid.cancelled', vars) : t('admin.grid.finished', vars);
}
