import type { GridStatus } from '@beatmatcher/shared';
import { useLocale, useT } from '../../i18n/i18n.ts';
import { formatBpm } from '../lib/format.ts';
import { GRID_TONES } from '../lib/gridAnalysis.ts';
import type { GridReport } from '../state/adminStore.ts';
import { Badge } from './Badge.tsx';

interface GridBadgeProps {
  status: GridStatus;
  analysing?: boolean;
  /** Last analysis in this session, if any (added to the tooltip). */
  report?: GridReport | undefined;
}

/** Beat-grid status of a track: colour + text, announced as "Beat grid: …". */
export function GridBadge({ status, analysing, report }: GridBadgeProps) {
  const t = useT();
  const locale = useLocale();
  const prefix = <span className="sr-only">{t('admin.grid.label')}: </span>;

  if (analysing) {
    return (
      <Badge tone="amber" className="animate-pulse">
        {prefix}
        {t('admin.grid.analysing')}
      </Badge>
    );
  }

  const details = report
    ? ` ${t('admin.grid.report', {
        bpm: formatBpm(report.measuredBpm, locale),
        confidence: Math.round(report.confidence * 100),
      })}`
    : '';
  return (
    <Badge tone={GRID_TONES[status]} title={`${t(`admin.grid.hint.${status}`)}${details}`}>
      {prefix}
      {t(`admin.grid.status.${status}`)}
    </Badge>
  );
}
