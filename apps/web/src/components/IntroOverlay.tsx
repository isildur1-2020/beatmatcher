import type { ReactNode } from 'react';
import { useGame, useGameState } from '../game/context.tsx';
import type { GameMode } from '../game/game.ts';
import { useT } from '../i18n/i18n.ts';
import { HeadphonesIcon, TargetIcon, WaveIcon } from './ui/Icons.tsx';
import { Stars } from './levels/Stars.tsx';
import { KeyHint } from './ui/KeyHint.tsx';

/** Start screen: what the game is, and the two modes. */
export function IntroOverlay() {
  const t = useT();
  const game = useGame();
  const screen = useGameState((s) => s.screen);
  const status = useGameState((s) => s.status);
  const trackCount = useGameState((s) => s.trackCount);
  const matchupCount = useGameState((s) => s.matchupCount);
  const roundError = useGameState((s) => s.roundError);

  if (screen !== 'intro') return null;

  const ready = status === 'ready' && trackCount >= 2;
  const modes: Array<{ mode: GameMode; title: string; desc: string; icon: ReactNode }> = [
    {
      mode: 'freestyle',
      title: t('intro.freestyle'),
      desc: t('intro.freestyleDesc'),
      icon: <WaveIcon size={26} />,
    },
    {
      mode: 'training',
      title: t('intro.training'),
      desc: t('intro.trainingDesc'),
      icon: <TargetIcon size={26} />,
    },
  ];

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-40 overflow-y-auto bg-black/65 p-3 backdrop-blur-md sm:p-6">
      <div className="flex min-h-full items-center justify-center">
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="intro-title"
          className="chassis animate-fade-up w-full max-w-2xl rounded-3xl p-5 sm:p-8"
        >
          <p className="text-[0.65rem] font-bold tracking-[0.35em] text-deck1 uppercase">
            {t('app.tagline')}
          </p>
          <h1 id="intro-title" className="mt-2 text-2xl font-bold tracking-tight sm:text-4xl">
            {t('intro.title')}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-200 sm:text-base">
            {t('intro.lead')}
          </p>
          <p className="mt-3 flex items-center gap-2 text-sm text-ink-200">
            <HeadphonesIcon size={18} className="shrink-0 text-deck2" />
            {t('intro.headphones')}
          </p>

          {status === 'loading' || status === 'idle' ? (
            <p className="mt-6 animate-pulse text-sm text-ink-300" role="status">
              {t('app.loading')}
            </p>
          ) : status === 'error' ? (
            <div className="mt-6 flex flex-wrap items-center gap-3" role="alert">
              <p className="text-sm text-led-red">{t('intro.loadError')}</p>
              <button
                type="button"
                className="pad h-9 px-3 text-sm"
                onClick={() => void game.init()}
              >
                {t('app.retry')}
              </button>
            </div>
          ) : !ready || roundError === 'noTracks' ? (
            <p className="mt-6 text-sm text-led-amber" role="alert">
              {t('intro.noTracks')}
            </p>
          ) : null}

          <button
            type="button"
            disabled={!ready}
            onClick={() => game.openLevels()}
            className="pad focus-ring group mt-6 flex h-auto w-full cursor-pointer flex-col items-start gap-2 !rounded-2xl p-4 text-left [--deck-accent:var(--color-led-green)] sm:p-5"
            data-lit={ready ? 'true' : undefined}
          >
            <span className="flex w-full items-center justify-between">
              <span className="rounded-full bg-led-green px-2 py-0.5 text-[0.6rem] font-black tracking-widest text-black uppercase">
                {t('intro.recommended')}
              </span>
              <KeyHint action="mode.levels" />
            </span>
            <span className="flex items-center gap-3 text-lg font-bold tracking-wide uppercase">
              {t('intro.levels')} <Stars count={3} />
            </span>
            <span className="text-sm leading-snug text-ink-200">{t('intro.levelsDesc')}</span>
          </button>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {modes.map(({ mode, title, desc, icon }, i) => (
              <button
                key={mode}
                type="button"
                disabled={!ready}
                onClick={() => void game.start(mode)}
                className={`pad deck-${i + 1} focus-ring group flex h-auto cursor-pointer flex-col items-start gap-2 !rounded-2xl p-4 text-left sm:p-5`}
              >
                <span className="flex w-full items-center justify-between text-[var(--deck-accent)]">
                  {icon}
                  <KeyHint action={mode === 'freestyle' ? 'mode.freestyle' : 'mode.training'} />
                </span>
                <span className="text-lg font-bold tracking-wide uppercase">{title}</span>
                <span className="text-sm leading-snug text-ink-200">{desc}</span>
              </button>
            ))}
          </div>

          {ready && (
            <p className="mt-4 flex flex-wrap gap-x-2 text-xs text-ink-300">
              <span>{t('intro.tracksReady', { count: trackCount })}</span>
              {matchupCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{t('intro.matchupsReady', { count: matchupCount })}</span>
                </>
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
