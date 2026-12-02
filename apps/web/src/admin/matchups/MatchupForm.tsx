import type { AdminTrack, Matchup } from '@beatmatcher/shared';
import { type FormEvent, useState } from 'react';
import { PlusIcon, SwapIcon } from '../../components/ui/Icons.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { useT } from '../../i18n/i18n.ts';
import { CompatibilityPreview } from '../components/Compatibility.tsx';
import { Switch } from '../components/Switch.tsx';
import { TrackPicker } from '../components/TrackPicker.tsx';
import { cardClass, eyebrowClass } from '../components/styles.ts';
import { checkPair } from '../lib/compatibility.ts';
import { useAdminActions, useFailure } from '../state/context.tsx';

interface MatchupFormProps {
  /** Tracks sorted by title. */
  tracks: readonly AdminTrack[];
  trackMap: ReadonlyMap<string, AdminTrack>;
  matchups: readonly Matchup[];
  pitchRangePercent: number;
}

export function MatchupForm({ tracks, trackMap, matchups, pitchRangePercent }: MatchupFormProps) {
  const t = useT();
  const { createMatchup } = useAdminActions();
  const fail = useFailure();
  const show = useToast((s) => s.show);
  const [leftId, setLeftId] = useState<string | null>(null);
  const [rightId, setRightId] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);

  const left = leftId ? trackMap.get(leftId) : undefined;
  const right = rightId ? trackMap.get(rightId) : undefined;
  const check = left && right ? checkPair(left, right, pitchRangePercent) : null;
  const duplicate =
    left && right && matchups.some((m) => m.leftTrackId === left.id && m.rightTrackId === right.id);
  const canSubmit = Boolean(left && right && left.id !== right.id) && !busy;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!left || !right || left.id === right.id) return;
    setBusy(true);
    try {
      await createMatchup({ leftTrackId: left.id, rightTrackId: right.id, enabled });
      show(t('admin.matchups.added'));
      setLeftId(null);
      setRightId(null);
    } catch (error) {
      fail(error, 'admin.matchups.addFailed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      aria-labelledby="admin-matchup-create"
      className={`${cardClass} space-y-4 p-4 sm:p-5`}
    >
      <h3 id="admin-matchup-create" className={eyebrowClass}>
        {t('admin.matchups.create')}
      </h3>

      <div className="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <TrackPicker
          deck={1}
          label={t('admin.matchups.deck1Track')}
          tracks={tracks}
          value={leftId}
          onChange={setLeftId}
        />
        <div className="flex justify-center md:pt-6">
          <button
            type="button"
            className="pad h-10 w-10 cursor-pointer"
            aria-label={t('admin.matchups.swapDecks')}
            title={t('admin.matchups.swapDecks')}
            disabled={!leftId && !rightId}
            onClick={() => {
              setLeftId(rightId);
              setRightId(leftId);
            }}
          >
            <SwapIcon size={18} className="rotate-90 md:rotate-0" />
          </button>
        </div>
        <TrackPicker
          deck={2}
          label={t('admin.matchups.deck2Track')}
          tracks={tracks}
          value={rightId}
          onChange={setRightId}
        />
      </div>

      <div aria-live="polite">
        {check ? (
          <CompatibilityPreview check={check} pitchRangePercent={pitchRangePercent} />
        ) : (
          <p className="rounded-xl border border-dashed border-white/10 px-3 py-3 text-sm text-ink-300">
            {t('admin.matchups.pickBoth')}
          </p>
        )}
        {duplicate && (
          <p className="mt-2 text-xs text-led-amber">{t('admin.matchups.duplicate')}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <Switch checked={enabled} label={t('admin.matchups.enabled')} onChange={setEnabled} />
          <span aria-hidden="true">{t('admin.matchups.enabled')}</span>
        </label>
        <button
          type="submit"
          className="pad h-10 px-5 text-sm font-semibold"
          data-lit={canSubmit || undefined}
          disabled={!canSubmit}
          aria-busy={busy}
        >
          <PlusIcon size={16} />
          {t('admin.matchups.add')}
        </button>
      </div>
    </form>
  );
}
