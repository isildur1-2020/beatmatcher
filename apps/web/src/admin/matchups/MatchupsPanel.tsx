import { DEFAULT_SETTINGS, SELECTION_MODES, type SelectionMode } from '@beatmatcher/shared';
import type { CSSProperties } from 'react';
import { useMemo } from 'react';
import { WarningIcon } from '../../components/ui/Icons.tsx';
import { useT } from '../../i18n/i18n.ts';
import { cardClass, eyebrowClass } from '../components/styles.ts';
import { sortByTitle } from '../lib/trackFilters.ts';
import { useAdmin } from '../state/context.tsx';
import { MatchupForm } from './MatchupForm.tsx';
import { MatchupList } from './MatchupList.tsx';

function ModeInfo({ mode, onOpenSettings }: { mode: SelectionMode; onOpenSettings: () => void }) {
  const t = useT();
  return (
    <section aria-labelledby="admin-matchup-modes" className={`${cardClass} p-4 sm:p-5`}>
      <h3 id="admin-matchup-modes" className={eyebrowClass}>
        {t('admin.matchups.modeTitle')}
      </h3>
      <ul className="mt-3 space-y-2">
        {SELECTION_MODES.map((m) => {
          const current = m === mode;
          return (
            <li
              key={m}
              aria-current={current || undefined}
              className={`flex items-start gap-3 rounded-lg px-3 py-2 text-sm ${
                current ? 'bg-white/[0.04] text-ink-100' : 'text-ink-300'
              }`}
            >
              <span
                aria-hidden="true"
                className="led mt-1.5 shrink-0"
                data-on={current}
                style={{ '--led-color': 'var(--color-deck1)' } as CSSProperties}
              />
              <span className="min-w-0 flex-1">
                {t(`admin.matchups.mode.${m}`)}
                {current && (
                  <span className="ml-2 inline-block rounded border border-deck1/40 px-1.5 text-[10px] font-semibold tracking-wider text-deck1 uppercase">
                    {t('admin.matchups.modeCurrent')}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        {mode === 'library' ? (
          <p className="flex items-center gap-2 text-sm text-led-amber">
            <WarningIcon size={16} className="shrink-0" />
            {t('admin.matchups.libraryWarning')}
          </p>
        ) : (
          <span />
        )}
        <button
          type="button"
          className="focus-ring cursor-pointer rounded text-sm font-medium text-deck1 underline-offset-4 hover:underline"
          onClick={onOpenSettings}
        >
          {t('admin.matchups.openSettings')} →
        </button>
      </div>
    </section>
  );
}

export function MatchupsPanel({ onOpenSettings }: { onOpenSettings: () => void }) {
  const t = useT();
  const tracks = useAdmin((s) => s.tracks);
  const matchups = useAdmin((s) => s.matchups);
  const settings = useAdmin((s) => s.settings);
  const pitchRangePercent = settings?.pitchRangePercent ?? DEFAULT_SETTINGS.pitchRangePercent;
  const mode = settings?.selectionMode ?? DEFAULT_SETTINGS.selectionMode;

  const sortedTracks = useMemo(() => sortByTitle(tracks), [tracks]);
  const trackMap = useMemo(() => new Map(tracks.map((track) => [track.id, track])), [tracks]);

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-semibold tracking-tight">{t('admin.matchups.heading')}</h2>
        <p className="mt-1 max-w-2xl text-sm text-ink-200">{t('admin.matchups.description')}</p>
      </header>
      <ModeInfo mode={mode} onOpenSettings={onOpenSettings} />
      <MatchupForm
        tracks={sortedTracks}
        trackMap={trackMap}
        matchups={matchups}
        pitchRangePercent={pitchRangePercent}
      />
      <MatchupList matchups={matchups} trackMap={trackMap} pitchRangePercent={pitchRangePercent} />
    </div>
  );
}
