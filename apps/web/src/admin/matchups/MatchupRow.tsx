import type { AdminTrack, Matchup } from '@beatmatcher/shared';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { memo } from 'react';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  GripIcon,
  SwapIcon,
  TrashIcon,
} from '../../components/ui/Icons.tsx';
import { useLocale, useT } from '../../i18n/i18n.ts';
import { formatBpm } from '../lib/format.ts';
import { CompatibilityBadge } from '../components/Compatibility.tsx';
import { Switch } from '../components/Switch.tsx';
import { checkPair } from '../lib/compatibility.ts';

export interface MatchupRowProps {
  matchup: Matchup;
  index: number;
  count: number;
  left: AdminTrack | undefined;
  right: AdminTrack | undefined;
  pitchRangePercent: number;
  onMove: (matchup: Matchup, delta: number) => void;
  onSwap: (matchup: Matchup) => void;
  onToggle: (matchup: Matchup) => void;
  onDelete: (matchup: Matchup) => void;
}

const smallPad = 'pad h-10 w-10 shrink-0 cursor-pointer lg:h-8 lg:w-8';

function DeckTrack({ deck, track }: { deck: 1 | 2; track: AdminTrack | undefined }) {
  const t = useT();
  const locale = useLocale();
  return (
    <div
      className={`flex min-w-0 items-center gap-2 rounded-lg border-l-2 bg-black/30 px-2.5 py-1.5 ${
        deck === 1 ? 'border-deck1' : 'border-deck2'
      }`}
    >
      <span
        className={`w-4 shrink-0 font-mono text-[11px] font-bold ${deck === 1 ? 'text-deck1' : 'text-deck2'}`}
        aria-hidden="true"
      >
        {deck}
      </span>
      <span className="sr-only">{t('deck.name', { n: deck })}:</span>
      <span className="min-w-0 flex-1 truncate text-sm" title={track?.title}>
        {track?.title ?? t('admin.matchups.unknownTrack')}
      </span>
      {track && (
        <span className="shrink-0 font-mono text-xs text-ink-200 tabular-nums">
          {formatBpm(track.bpm, locale)}
        </span>
      )}
    </div>
  );
}

/** One sortable matchup: a grid row from md up, a compact card on phones. */
export const MatchupRow = memo(function MatchupRow({
  matchup,
  index,
  count,
  left,
  right,
  pitchRangePercent,
  onMove,
  onSwap,
  onToggle,
  onDelete,
}: MatchupRowProps) {
  const t = useT();
  const n = index + 1;
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: matchup.id });
  const check = left && right ? checkPair(left, right, pitchRangePercent) : null;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`relative grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-2 rounded-xl border border-white/5 bg-ink-800/80 p-2.5 lg:grid-cols-[auto_2rem_minmax(0,1fr)_minmax(0,1fr)_10rem_auto_auto] lg:gap-x-3 ${
        isDragging ? 'z-20 border-deck1/40 shadow-[0_20px_40px_-10px_rgb(0_0_0/0.9)]' : ''
      }`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={t('admin.matchups.drag', { n })}
        title={t('admin.matchups.listHint')}
        className="focus-ring order-1 flex h-10 w-8 cursor-grab touch-none items-center justify-center rounded-md text-ink-300 hover:text-ink-100 active:cursor-grabbing lg:order-none lg:h-8"
      >
        <GripIcon size={18} />
      </button>

      <span className="order-2 w-7 text-center font-mono text-sm text-ink-200 tabular-nums lg:order-none">
        {String(n).padStart(2, '0')}
      </span>

      <div
        className={`order-5 col-span-4 lg:order-none lg:col-span-1 ${matchup.enabled ? '' : 'opacity-50'}`}
      >
        <DeckTrack deck={1} track={left} />
      </div>
      <div
        className={`order-6 col-span-4 lg:order-none lg:col-span-1 ${matchup.enabled ? '' : 'opacity-50'}`}
      >
        <DeckTrack deck={2} track={right} />
      </div>

      <div className="order-3 min-w-0 lg:order-none">
        {check && <CompatibilityBadge check={check} pitchRangePercent={pitchRangePercent} />}
      </div>

      <div className="order-4 flex justify-end lg:order-none">
        <Switch
          checked={matchup.enabled}
          label={t('admin.matchups.toggle', { n })}
          onChange={() => onToggle(matchup)}
        />
      </div>

      <div className="order-7 col-span-4 flex justify-end gap-1.5 lg:order-none lg:col-span-1">
        <button
          type="button"
          className={smallPad}
          aria-label={t('admin.matchups.moveUp', { n })}
          title={t('admin.matchups.moveUp', { n })}
          disabled={index === 0}
          onClick={() => onMove(matchup, -1)}
        >
          <ChevronUpIcon size={16} />
        </button>
        <button
          type="button"
          className={smallPad}
          aria-label={t('admin.matchups.moveDown', { n })}
          title={t('admin.matchups.moveDown', { n })}
          disabled={index === count - 1}
          onClick={() => onMove(matchup, 1)}
        >
          <ChevronDownIcon size={16} />
        </button>
        <button
          type="button"
          className={smallPad}
          aria-label={t('admin.matchups.swap', { n })}
          title={t('admin.matchups.swap', { n })}
          onClick={() => onSwap(matchup)}
        >
          <SwapIcon size={16} />
        </button>
        <button
          type="button"
          className={`${smallPad} hover:text-led-red!`}
          aria-label={t('admin.matchups.delete', { n })}
          title={t('admin.matchups.delete', { n })}
          onClick={() => onDelete(matchup)}
        >
          <TrashIcon size={16} />
        </button>
      </div>
    </li>
  );
});
