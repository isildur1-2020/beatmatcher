import type { AdminTrack, GridStatus, TrackUpdate } from '@beatmatcher/shared';
import { TRACK_CATEGORIES } from '@beatmatcher/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CloseIcon, SearchIcon, UploadIcon } from '../../components/ui/Icons.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { useLocale, useT } from '../../i18n/i18n.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { Select } from '../components/Select.tsx';
import { cardClass, inputClass, labelClass } from '../components/styles.ts';
import {
  type CategoryFilter,
  DEFAULT_FILTERS,
  GRID_FILTERS,
  type GridFilter,
  PAGE_SIZE,
  STATUS_FILTERS,
  type StatusFilter,
  type TrackFilters,
  filterTracks,
  hasActiveFilters,
} from '../lib/trackFilters.ts';
import { useAdmin, useAdminActions, useFailure } from '../state/context.tsx';
import { GridPanel } from './GridPanel.tsx';
import { MediaStatusBar } from './MediaStatusBar.tsx';
import { outcomeText } from './gridText.ts';
import { TrackRow } from './TrackRow.tsx';
import { UploadDialog } from './UploadDialog.tsx';

export function TracksPanel() {
  const t = useT();
  const locale = useLocale();
  const tracks = useAdmin((s) => s.tracks);
  const matchups = useAdmin((s) => s.matchups);
  const previewId = useAdmin((s) => s.previewId);
  const analysingIds = useAdmin((s) => s.analysingIds);
  const gridReports = useAdmin((s) => s.gridReports);
  const analysisBusy = useAdmin((s) => s.analysis?.running ?? false);
  const { updateTrack, deleteTrack, togglePreview, stopPreview, analyseTrack } = useAdminActions();
  const fail = useFailure();
  const show = useToast((s) => s.show);

  const [filters, setFilters] = useState<TrackFilters>(DEFAULT_FILTERS);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [saving, setSaving] = useState<ReadonlySet<string>>(() => new Set());
  const [announcement, setAnnouncement] = useState('');
  const [toDelete, setToDelete] = useState<AdminTrack | null>(null);
  const [uploading, setUploading] = useState(false);
  /** Doubtful/unchecked tracks whose BPM or offset the admin fixed by hand. */
  const [edited, setEdited] = useState<ReadonlySet<string>>(() => new Set());

  // Leaving the tab stops the preview.
  useEffect(() => stopPreview, [stopPreview]);

  const filtered = useMemo(() => filterTracks(tracks, filters), [tracks, filters]);
  const visible = filtered.slice(0, limit);
  const remaining = filtered.length - visible.length;
  const candidates = useMemo(() => filtered.filter((track) => track.available), [filtered]);

  const changeFilters = (patch: Partial<TrackFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setLimit(PAGE_SIZE);
  };

  const onUpdate = useCallback(
    (track: AdminTrack, update: TrackUpdate) => {
      const title = update.title ?? track.title;
      const done = () =>
        setSaving((s) => {
          const next = new Set(s);
          next.delete(track.id);
          return next;
        });
      setSaving((s) => new Set(s).add(track.id));
      const gridEdit = update.bpm !== undefined || update.beatOffsetMs !== undefined;
      updateTrack(track.id, update)
        .then(() => {
          setAnnouncement(t('admin.tracks.saved', { title }));
          if (gridEdit && (track.gridStatus === 'doubtful' || track.gridStatus === 'unchecked')) {
            setEdited((s) => new Set(s).add(track.id));
          }
        })
        .catch((error: unknown) => fail(error, 'admin.tracks.saveFailed', { title: track.title }))
        .finally(done);
    },
    [updateTrack, fail, t],
  );

  const onTogglePreview = useCallback(
    (track: AdminTrack) => {
      togglePreview(track).catch(() =>
        show(t('admin.tracks.previewFailed', { title: track.title })),
      );
    },
    [togglePreview, show, t],
  );

  const onAnalyse = useCallback(
    (track: AdminTrack) => {
      analyseTrack(track.id)
        .then((outcome) =>
          show(
            t('admin.grid.trackOutcome', {
              title: track.title,
              outcome: outcomeText(t, locale, outcome),
            }),
          ),
        )
        .catch((error: unknown) => fail(error, 'admin.grid.failed', { title: track.title }));
    },
    [analyseTrack, show, fail, t, locale],
  );

  const onMarkGrid = useCallback(
    (track: AdminTrack, status: Extract<GridStatus, 'verified' | 'doubtful'>) => {
      updateTrack(track.id, { gridStatus: status })
        .then(() => {
          setEdited((s) => {
            const next = new Set(s);
            next.delete(track.id);
            return next;
          });
          show(
            t(status === 'verified' ? 'admin.grid.markedVerified' : 'admin.grid.markedDoubtful', {
              title: track.title,
            }),
          );
        })
        .catch((error: unknown) => fail(error, 'admin.tracks.saveFailed', { title: track.title }));
    },
    [updateTrack, show, fail, t],
  );

  const usedIn = toDelete
    ? matchups.filter((m) => m.leftTrackId === toDelete.id || m.rightTrackId === toDelete.id).length
    : 0;

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteTrack(toDelete.id);
      show(t('admin.tracks.deleted', { title: toDelete.title }));
      setToDelete(null);
    } catch (error) {
      fail(error, 'admin.tracks.deleteFailed');
    }
  };

  const categoryOptions = [
    { value: 'all' as CategoryFilter, label: t('admin.tracks.allCategories') },
    ...TRACK_CATEGORIES.map((value) => ({ value, label: t(`category.${value}`) })),
  ];
  const statusOptions = STATUS_FILTERS.map((value) => ({
    value,
    label: t(`admin.tracks.status.${value}`),
  }));
  const gridOptions = GRID_FILTERS.map((value) => ({
    value,
    label: t(`admin.grid.filter.${value}`),
  }));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight">{t('admin.tracks.heading')}</h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-200">{t('admin.tracks.description')}</p>
        </div>
        <button
          type="button"
          className="pad h-10 px-4 text-sm font-semibold"
          data-lit="true"
          onClick={() => setUploading(true)}
        >
          <UploadIcon size={16} />
          {t('admin.upload.open')}
        </button>
      </header>

      <MediaStatusBar />

      <GridPanel
        tracks={tracks}
        candidates={candidates}
        onShowReview={() => changeFilters({ ...DEFAULT_FILTERS, grid: 'doubtful' })}
      />

      <div className={`${cardClass} p-3 sm:p-4`}>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-[minmax(0,1fr)_10rem_11rem_12rem]">
          <div className="min-w-0 sm:col-span-3 lg:col-span-1">
            <label htmlFor="admin-track-search" className={labelClass}>
              {t('admin.tracks.search')}
            </label>
            <div className="relative">
              <SearchIcon
                size={16}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-300"
              />
              <input
                id="admin-track-search"
                type="search"
                value={filters.query}
                placeholder={t('admin.tracks.searchPlaceholder')}
                onChange={(e) => changeFilters({ query: e.target.value })}
                className={`${inputClass} pl-9`}
              />
            </div>
          </div>
          <div className="min-w-0">
            <label htmlFor="admin-track-category" className={labelClass}>
              {t('admin.tracks.filterCategory')}
            </label>
            <Select<CategoryFilter>
              id="admin-track-category"
              value={filters.category}
              options={categoryOptions}
              onValueChange={(category) => changeFilters({ category })}
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="admin-track-status" className={labelClass}>
              {t('admin.tracks.filterStatus')}
            </label>
            <Select<StatusFilter>
              id="admin-track-status"
              value={filters.status}
              options={statusOptions}
              onValueChange={(status) => changeFilters({ status })}
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="admin-track-grid" className={labelClass}>
              {t('admin.grid.label')}
            </label>
            <Select<GridFilter>
              id="admin-track-grid"
              value={filters.grid}
              options={gridOptions}
              onValueChange={(grid) => changeFilters({ grid })}
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-300">
          <p aria-live="polite">
            <span className="font-mono text-ink-100">
              {t('admin.tracks.count', { shown: visible.length, count: filtered.length })}
            </span>
            {hasActiveFilters(filters) && (
              <span> · {t('admin.tracks.total', { count: tracks.length })}</span>
            )}
          </p>
          {hasActiveFilters(filters) && (
            <button
              type="button"
              className="focus-ring inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-ink-200 hover:text-ink-100"
              onClick={() => changeFilters(DEFAULT_FILTERS)}
            >
              <CloseIcon size={12} />
              {t('admin.tracks.clearFilters')}
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className={`${cardClass} px-4 py-10 text-center text-sm text-ink-200`}>
          {tracks.length === 0 ? t('admin.tracks.emptyLibrary') : t('admin.tracks.empty')}
        </p>
      ) : (
        <div className="md:overflow-hidden md:rounded-2xl md:border md:border-white/[0.07] md:bg-linear-to-b md:from-ink-700/80 md:to-ink-900 md:shadow-[0_30px_60px_-20px_rgb(0_0_0/0.8)]">
          <table className="block w-full text-sm md:table md:table-fixed">
            <caption className="sr-only">{t('admin.tracks.heading')}</caption>
            <thead className="hidden md:table-header-group">
              <tr className="text-left text-[10px] tracking-[0.16em] text-ink-300 uppercase">
                <th scope="col" className="w-12 py-2.5 pl-3 font-semibold">
                  <span className="sr-only">{t('admin.tracks.col.preview')}</span>
                </th>
                <th scope="col" className="px-2 py-2.5 font-semibold">
                  {t('admin.tracks.col.title')}
                </th>
                <th scope="col" className="w-24 px-2 py-2.5 text-right font-semibold lg:w-28">
                  {t('admin.tracks.col.bpm')}
                </th>
                <th scope="col" className="w-28 lg:w-32 px-2 py-2.5 font-semibold">
                  {t('admin.tracks.col.category')}
                </th>
                <th scope="col" className="w-20 px-2 py-2.5 text-right font-semibold lg:w-28">
                  {t('admin.tracks.col.offset')}
                </th>
                <th scope="col" className="w-16 lg:w-20 px-2 py-2.5 font-semibold">
                  {t('admin.tracks.col.enabled')}
                </th>
                <th scope="col" className="w-28 lg:w-32 px-2 py-2.5 font-semibold">
                  {t('admin.tracks.col.file')}
                </th>
                <th scope="col" className="w-12 py-2.5 pr-3 font-semibold lg:w-24">
                  <span className="sr-only">{t('admin.tracks.col.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="grid gap-3 md:table-row-group">
              {visible.map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  playing={previewId === track.id}
                  saving={saving.has(track.id)}
                  analysing={analysingIds.has(track.id)}
                  analysisBusy={analysisBusy}
                  editedByHand={edited.has(track.id)}
                  report={gridReports[track.id]}
                  onTogglePreview={onTogglePreview}
                  onUpdate={onUpdate}
                  onDelete={setToDelete}
                  onAnalyse={onAnalyse}
                  onMarkGrid={onMarkGrid}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {remaining > 0 && (
        <div className="flex justify-center">
          <button
            type="button"
            className="pad h-10 px-5 text-sm"
            onClick={() => setLimit((l) => l + PAGE_SIZE)}
          >
            {t('admin.tracks.showMore', { count: Math.min(PAGE_SIZE, remaining) })}
          </button>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {uploading && <UploadDialog onClose={() => setUploading(false)} />}

      <ConfirmDialog
        open={toDelete !== null}
        title={t('admin.tracks.deleteTitle')}
        confirmLabel={t('admin.tracks.deleteConfirm')}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      >
        <p>{t('admin.tracks.deleteBody', { title: toDelete?.title ?? '' })}</p>
        {usedIn > 0 && (
          <p className="rounded-lg border border-led-amber/30 bg-led-amber/5 px-3 py-2 text-led-amber">
            {usedIn === 1
              ? t('admin.tracks.deleteMatchupsOne')
              : t('admin.tracks.deleteMatchupsMany', { count: usedIn })}
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}
