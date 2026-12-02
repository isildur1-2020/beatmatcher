import { useGame, useGameState } from '../../game/context.tsx';
import { useT } from '../../i18n/i18n.ts';
import { Pad } from '../ui/Pad.tsx';
import { VuMeter } from './VuMeter.tsx';

/** Centre section: level meters, auto match, BPM toggle and the training controls. */
export function Mixer({ className = '' }: { className?: string }) {
  const t = useT();
  const game = useGame();
  const screen = useGameState((s) => s.screen);
  const showBpms = useGameState((s) => s.showBpms);
  const autoMatch = screen === 'freestyle' || screen === 'results';

  return (
    <section
      aria-label={t('mixer.title')}
      className={`mixer chassis brushed flex min-w-0 flex-col gap-4 rounded-2xl p-3 sm:p-4 ${className}`}
    >
      <h2 className="text-center text-[0.65rem] font-bold tracking-[0.35em] text-ink-300 uppercase">
        {t('mixer.title')}
      </h2>

      <div className="mixer-body flex flex-1 flex-col gap-4 md:flex-row md:items-center lg:flex-col lg:items-stretch">
        <div className="flex items-stretch justify-center gap-5">
          <div className="deck-1 flex flex-col items-center gap-1">
            <VuMeter deckId="deck1" label={`${t('mixer.level')} ${t('deck.name', { n: 1 })}`} />
            <span className="text-[0.6rem] font-bold text-deck1">1</span>
          </div>
          <div className="deck-2 flex flex-col items-center gap-1">
            <VuMeter deckId="deck2" label={`${t('mixer.level')} ${t('deck.name', { n: 2 })}`} />
            <span className="text-[0.6rem] font-bold text-deck2">2</span>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-3">
          {autoMatch && (
            <fieldset className="rounded-xl border border-white/10 p-2.5">
              <legend className="px-1.5 text-[0.6rem] font-bold tracking-[0.25em] text-ink-300 uppercase">
                {t('mixer.autoMatch')}
              </legend>
              <div className="grid grid-cols-3 gap-1.5 lg:grid-cols-1">
                <Pad
                  action="match.all"
                  onClick={() => game.autoMatchAll()}
                  className="h-10 text-xs font-semibold"
                >
                  {t('mixer.all')}
                </Pad>
                <Pad
                  action="match.pitch"
                  onClick={() => game.autoMatchPitch()}
                  className="h-10 text-xs font-semibold"
                >
                  {t('mixer.pitch')}
                </Pad>
                <Pad
                  action="match.position"
                  onClick={() => game.autoMatchPosition()}
                  className="h-10 text-xs font-semibold"
                >
                  {t('mixer.position')}
                </Pad>
              </div>
            </fieldset>
          )}

          {screen === 'freestyle' && (
            <Pad
              action="view.toggleBpm"
              lit={showBpms}
              aria-pressed={showBpms}
              onClick={() => game.toggleBpms()}
              className="h-10 text-xs font-semibold"
            >
              {showBpms ? t('mixer.hideBpms') : t('mixer.showBpms')}
            </Pad>
          )}

          {screen === 'training' && (
            <>
              <p className="text-center text-xs text-ink-200">{t('training.inProgress')}</p>
              <Pad
                action="training.analyse"
                onClick={() => game.analyse()}
                className="h-12 text-sm font-bold tracking-wide uppercase [--deck-accent:var(--color-led-green)]"
                lit
              >
                {t('training.analyse')}
              </Pad>
            </>
          )}

          {screen === 'results' && (
            <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
              <Pad
                action="training.retry"
                onClick={() => game.retry()}
                className="h-10 text-xs font-semibold"
              >
                {t('training.retry')}
              </Pad>
              <Pad
                action="training.next"
                onClick={() => void game.next()}
                className="h-10 text-xs font-semibold"
                lit
              >
                {t('training.next')}
              </Pad>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
