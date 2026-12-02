import type { AdminTrack, Matchup } from '@beatmatcher/shared';
import { type Announcements, DndContext, type DragEndEvent, closestCenter } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useCallback, useMemo, useState } from 'react';
import { useToast } from '../../components/ui/Toast.tsx';
import { useT } from '../../i18n/i18n.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { cardClass, eyebrowClass } from '../components/styles.ts';
import { moveIdBy, reorderIds } from '../lib/matchupOrder.ts';
import { useAdminActions, useFailure } from '../state/context.tsx';
import { MatchupRow } from './MatchupRow.tsx';
import { useMatchupSensors } from './sensors.ts';

interface MatchupListProps {
  matchups: readonly Matchup[];
  trackMap: ReadonlyMap<string, AdminTrack>;
  pitchRangePercent: number;
}

/** The curated matchups in play order, sortable by drag and drop or with the arrows. */
export function MatchupList({ matchups, trackMap, pitchRangePercent }: MatchupListProps) {
  const t = useT();
  const { reorderMatchups, updateMatchup, deleteMatchup } = useAdminActions();
  const fail = useFailure();
  const show = useToast((s) => s.show);
  const sensors = useMatchupSensors();
  const [toDelete, setToDelete] = useState<Matchup | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const ids = useMemo(() => matchups.map((m) => m.id), [matchups]);
  const enabledCount = matchups.filter((m) => m.enabled).length;
  const positionOf = (id: string | number) => ids.indexOf(String(id)) + 1;

  const reorder = useCallback(
    (next: string[] | null, movedId: string) => {
      if (!next) return;
      setAnnouncement(t('admin.matchups.reordered', { position: next.indexOf(movedId) + 1 }));
      reorderMatchups(next).catch((error: unknown) => fail(error, 'admin.matchups.reorderFailed'));
    },
    [reorderMatchups, fail, t],
  );

  const onMove = useCallback(
    (matchup: Matchup, delta: number) => reorder(moveIdBy(ids, matchup.id, delta), matchup.id),
    [ids, reorder],
  );

  const onDragEnd = ({ active, over }: DragEndEvent) =>
    reorder(reorderIds(ids, String(active.id), over ? String(over.id) : null), String(active.id));

  const onSwap = useCallback(
    (matchup: Matchup) => {
      updateMatchup(matchup.id, {
        leftTrackId: matchup.rightTrackId,
        rightTrackId: matchup.leftTrackId,
      }).catch((error: unknown) => fail(error, 'admin.matchups.updateFailed'));
    },
    [updateMatchup, fail],
  );

  const onToggle = useCallback(
    (matchup: Matchup) => {
      updateMatchup(matchup.id, { enabled: !matchup.enabled }).catch((error: unknown) =>
        fail(error, 'admin.matchups.updateFailed'),
      );
    },
    [updateMatchup, fail],
  );

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteMatchup(toDelete.id);
      show(t('admin.matchups.deleted'));
      setToDelete(null);
    } catch (error) {
      fail(error, 'admin.matchups.deleteFailed');
    }
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => t('admin.dnd.picked', { n: positionOf(active.id) }),
    onDragOver: ({ active, over }) =>
      over
        ? t('admin.dnd.over', { n: positionOf(active.id), position: positionOf(over.id) })
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? t('admin.dnd.dropped', { n: positionOf(active.id), position: positionOf(over.id) })
        : t('admin.dnd.cancelled'),
    onDragCancel: () => t('admin.dnd.cancelled'),
  };

  return (
    <section aria-labelledby="admin-matchup-list" className={`${cardClass} p-4 sm:p-5`}>
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 id="admin-matchup-list" className={eyebrowClass}>
            {t('admin.matchups.list')}
          </h3>
          <p className="mt-1 text-xs text-ink-300">{t('admin.matchups.listHint')}</p>
        </div>
        <p className="font-mono text-xs text-ink-200">
          {t('admin.matchups.count', { enabled: enabledCount, count: matchups.length })}
        </p>
      </header>

      {matchups.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-ink-300">
          {t('admin.matchups.empty')}
        </p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
          accessibility={{
            announcements,
            screenReaderInstructions: { draggable: t('admin.dnd.instructions') },
          }}
        >
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ol className="space-y-2">
              {matchups.map((matchup, index) => (
                <MatchupRow
                  key={matchup.id}
                  matchup={matchup}
                  index={index}
                  count={matchups.length}
                  left={trackMap.get(matchup.leftTrackId)}
                  right={trackMap.get(matchup.rightTrackId)}
                  pitchRangePercent={pitchRangePercent}
                  onMove={onMove}
                  onSwap={onSwap}
                  onToggle={onToggle}
                  onDelete={setToDelete}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      <ConfirmDialog
        open={toDelete !== null}
        title={t('admin.matchups.deleteTitle')}
        confirmLabel={t('admin.matchups.deleteConfirm')}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      >
        <p>
          {t('admin.matchups.deleteBody', {
            left: (toDelete && trackMap.get(toDelete.leftTrackId)?.title) ?? '?',
            right: (toDelete && trackMap.get(toDelete.rightTrackId)?.title) ?? '?',
          })}
        </p>
      </ConfirmDialog>
    </section>
  );
}
