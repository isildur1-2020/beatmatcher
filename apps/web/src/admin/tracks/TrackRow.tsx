import {
  type AdminTrack,
  type GridStatus,
  TRACK_CATEGORIES,
  type TrackCategory,
  type TrackUpdate,
} from '@beatmatcher/shared';
import { type CSSProperties, memo } from 'react';
import { PlayIcon, StopIcon, TargetIcon, TrashIcon } from '../../components/ui/Icons.tsx';
import { useT } from '../../i18n/i18n.ts';
import { Badge } from '../components/Badge.tsx';
import { GridBadge } from '../components/GridBadge.tsx';
import { Select } from '../components/Select.tsx';
import { Switch } from '../components/Switch.tsx';
import { iconButtonClass } from '../components/styles.ts';
import { canMarkVerified } from '../lib/gridAnalysis.ts';
import { validateBpm, validateOffset, validateTitle } from '../lib/trackValidation.ts';
import type { GridReport } from '../state/adminStore.ts';
import { InlineField } from './InlineField.tsx';

interface TrackRowProps {
  track: AdminTrack;
  playing: boolean;
  saving: boolean;
  /** Its audio is being analysed right now. */
  analysing: boolean;
  /** "Analyse all" is running: single analyses wait. */
  analysisBusy: boolean;
  /** BPM or beat offset edited by hand during this session. */
  editedByHand: boolean;
  report: GridReport | undefined;
  onTogglePreview: (track: AdminTrack) => void;
  onUpdate: (track: AdminTrack, update: TrackUpdate) => void;
  onDelete: (track: AdminTrack) => void;
  onAnalyse: (track: AdminTrack) => void;
  onMarkGrid: (track: AdminTrack, status: Extract<GridStatus, 'verified' | 'doubtful'>) => void;
}

/** Visible only on phones, where there is no table header. */
function MobileLabel({ children }: { children: string }) {
  return (
    <span
      aria-hidden="true"
      className="mb-1 block text-[10px] font-semibold tracking-[0.16em] text-ink-300 uppercase md:hidden"
    >
      {children}
    </span>
  );
}

const cell = 'min-w-0 md:table-cell md:border-t md:border-white/5 md:px-2 md:py-2 md:align-middle';

/**
 * One loop of the library. A real table row from md up; on phones the same cells are laid
 * out as a card (CSS grid + order).
 */
export const TrackRow = memo(function TrackRow({
  track,
  playing,
  saving,
  analysing,
  analysisBusy,
  editedByHand,
  report,
  onTogglePreview,
  onUpdate,
  onDelete,
  onAnalyse,
  onMarkGrid,
}: TrackRowProps) {
  const t = useT();
  const field = (name: string) => t('admin.tracks.fieldFor', { field: name, title: track.title });
  const offerVerify = !analysing && canMarkVerified(track.gridStatus, editedByHand);
  const offerDoubtful =
    !analysing && (track.gridStatus === 'verified' || track.gridStatus === 'corrected');
  const categoryOptions = TRACK_CATEGORIES.map((value) => ({
    value,
    label: t(`category.${value}`),
  }));

  return (
    <tr
      aria-busy={saving || undefined}
      className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-3 rounded-xl border border-white/5 bg-black/25 p-3 md:table-row md:rounded-none md:border-0 md:bg-transparent md:p-0 md:hover:bg-white/[0.02]"
    >
      <td className={`${cell} order-1 md:order-none md:w-12 md:pl-3`}>
        <button
          type="button"
          className={`${iconButtonClass} ${playing ? 'text-deck1!' : ''}`}
          data-lit={playing || undefined}
          disabled={!track.available}
          aria-label={t(playing ? 'admin.tracks.stop' : 'admin.tracks.play', {
            title: track.title,
          })}
          title={t(playing ? 'admin.tracks.stop' : 'admin.tracks.play', { title: track.title })}
          onClick={() => onTogglePreview(track)}
        >
          {playing ? <StopIcon size={16} /> : <PlayIcon size={16} />}
        </button>
      </td>

      <td className={`${cell} order-2 col-span-2 md:order-none`}>
        <div className="flex items-center gap-2">
          <InlineField
            label={field(t('admin.tracks.col.title'))}
            value={track.title}
            validate={validateTitle}
            onCommit={(title) => onUpdate(track, { title })}
            maxLength={200}
            className={`font-medium ${track.enabled ? '' : 'text-ink-300'}`}
          />
          {saving && (
            <span
              className="led shrink-0 animate-pulse"
              data-on="true"
              style={{ '--led-color': 'var(--color-led-amber)' } as CSSProperties}
              title={t('admin.tracks.saving')}
            />
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <GridBadge status={track.gridStatus} analysing={analysing} report={report} />
          {offerVerify && (
            <button
              type="button"
              className="focus-ring cursor-pointer rounded border border-led-green/30 px-1.5 py-0.5 text-[11px] font-semibold text-led-green hover:bg-led-green/10"
              aria-label={t('admin.grid.markVerifiedFor', { title: track.title })}
              onClick={() => onMarkGrid(track, 'verified')}
            >
              {t('admin.grid.markVerified')}
            </button>
          )}
          {offerDoubtful && (
            <button
              type="button"
              className="focus-ring cursor-pointer rounded px-1 py-0.5 text-[11px] text-ink-300 hover:text-led-amber"
              aria-label={t('admin.grid.markDoubtfulFor', { title: track.title })}
              onClick={() => onMarkGrid(track, 'doubtful')}
            >
              {t('admin.grid.markDoubtful')}
            </button>
          )}
        </div>
        {offerVerify && editedByHand && (
          <p className="mt-1 text-[11px] leading-snug text-led-amber">
            {t('admin.grid.editedHint')}
          </p>
        )}
      </td>

      <td className={`${cell} order-5 col-span-2 md:order-none md:w-24 lg:w-28`}>
        <MobileLabel>{t('admin.tracks.col.bpm')}</MobileLabel>
        <InlineField
          label={field(t('admin.tracks.col.bpm'))}
          value={String(track.bpm)}
          validate={validateBpm}
          onCommit={(bpm) => onUpdate(track, { bpm })}
          inputMode="decimal"
          className="px-2! text-right font-mono tabular-nums"
        />
      </td>

      <td className={`${cell} order-7 col-span-2 md:order-none md:w-28 lg:w-32`}>
        <MobileLabel>{t('admin.tracks.col.category')}</MobileLabel>
        <Select<TrackCategory>
          aria-label={field(t('admin.tracks.col.category'))}
          value={track.category}
          options={categoryOptions}
          onValueChange={(category) => onUpdate(track, { category })}
          className="[&_select]:px-2.5 [&_select]:py-1.5"
        />
      </td>

      <td className={`${cell} order-6 col-span-2 md:order-none md:w-20 lg:w-28`}>
        <MobileLabel>{t('admin.tracks.col.offset')}</MobileLabel>
        <InlineField
          label={field(t('admin.tracks.col.offset'))}
          value={String(track.beatOffsetMs)}
          validate={validateOffset}
          onCommit={(beatOffsetMs) => onUpdate(track, { beatOffsetMs })}
          inputMode="numeric"
          className="text-right font-mono tabular-nums"
        />
      </td>

      <td className={`${cell} order-8 col-span-2 md:order-none md:w-16 lg:w-20`}>
        <MobileLabel>{t('admin.tracks.col.enabled')}</MobileLabel>
        <Switch
          checked={track.enabled}
          label={field(t('admin.tracks.col.enabled'))}
          onChange={(enabled) => onUpdate(track, { enabled })}
        />
      </td>

      <td className={`${cell} order-4 col-span-4 md:order-none md:w-28 lg:w-32`}>
        <div className="flex flex-wrap items-center gap-1.5 md:flex-col md:items-start">
          {track.available ? (
            <Badge tone="green" title={t('admin.tracks.availableHint')}>
              {t('admin.tracks.available')}
            </Badge>
          ) : (
            <Badge tone="red" title={t('admin.tracks.missingHint')}>
              {t('admin.tracks.missing')}
            </Badge>
          )}
          <Badge tone="neutral">{t(`admin.tracks.origin.${track.origin}`)}</Badge>
        </div>
      </td>

      <td className={`${cell} order-3 md:order-none md:w-12 md:pr-3 lg:w-24`}>
        <div className="flex flex-col items-end gap-1.5 lg:flex-row lg:justify-end">
          <button
            type="button"
            className={iconButtonClass}
            disabled={!track.available || analysing || analysisBusy}
            aria-label={t('admin.grid.analyse', { title: track.title })}
            title={t('admin.grid.analyse', { title: track.title })}
            onClick={() => onAnalyse(track)}
          >
            <TargetIcon size={16} className={analysing ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            className={`${iconButtonClass} hover:text-led-red!`}
            aria-label={t('admin.tracks.delete', { title: track.title })}
            title={t('admin.tracks.delete', { title: track.title })}
            onClick={() => onDelete(track)}
          >
            <TrashIcon size={16} />
          </button>
        </div>
      </td>
    </tr>
  );
});
