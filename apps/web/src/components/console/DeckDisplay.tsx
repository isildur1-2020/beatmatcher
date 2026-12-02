import { pitchToPercent } from '@beatmatcher/engine';
import type { DeckId } from '@beatmatcher/shared';
import { useCallback, useRef } from 'react';
import { useDeck, useDeckState, useFrame, useGame, useGameState } from '../../game/context.tsx';
import { useT } from '../../i18n/i18n.ts';

const HIDDEN_BPM = '---.-';
const HIDDEN_PITCH = '+-.--';

/** LCD strip on top of each deck: deck number, track title, live BPM and pitch. */
export function DeckDisplay({ deckId, number }: { deckId: DeckId; number: 1 | 2 }) {
  const t = useT();
  const game = useGame();
  const deck = useDeck(deckId);
  const { track, loading, error, powerOn, motorOn, pitchLocked } = useDeckState(deckId);
  // re-render when visibility rules change
  useGameState((s) => `${s.screen}:${s.showBpms}:${s.level}`);
  const active = useGameState(
    (s) => s.activeDeck === deckId && s.screen !== 'intro' && s.screen !== 'levels',
  );
  const reference =
    useGameState((s) => s.screen === 'level' || s.screen === 'levelResult') &&
    pitchLocked &&
    !game.controllableDecks.includes(deckId);
  const visible = game.bpmsVisible;

  const bpmRef = useRef<HTMLSpanElement>(null);
  const pitchRef = useRef<HTMLSpanElement>(null);

  useFrame(
    useCallback(() => {
      const bpm = deck.bpm;
      const bpmText = visible && bpm !== null ? bpm.toFixed(1).padStart(5, ' ') : HIDDEN_BPM;
      if (bpmRef.current && bpmRef.current.textContent !== bpmText) {
        bpmRef.current.textContent = bpmText;
      }
      const p = pitchToPercent(deck.physics.sliderPitch);
      const pitchText = visible ? `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(2)}` : HIDDEN_PITCH;
      if (pitchRef.current && pitchRef.current.textContent !== pitchText) {
        pitchRef.current.textContent = pitchText;
      }
    }, [deck, visible]),
  );

  const title = loading
    ? t('deck.loading')
    : error
      ? t('deck.loadError')
      : (track?.title ?? t('deck.empty'));

  return (
    <div className="lcd flex items-stretch gap-3 rounded-lg px-3 py-2">
      <div className="flex flex-col justify-center gap-1">
        <span className="text-[0.6rem] font-bold tracking-[0.25em] uppercase">
          {t('deck.name', { n: number })}
        </span>
        {active && (
          <span
            data-testid={`${deckId}-active`}
            className="rounded-sm bg-[var(--deck-accent)] px-1 text-center text-[0.5rem] font-black tracking-widest text-black uppercase [text-shadow:none]"
          >
            {t('deck.active')}
          </span>
        )}
        {reference && (
          <span className="rounded-sm border border-current px-1 text-center text-[0.5rem] font-bold tracking-widest uppercase opacity-70">
            {t('deck.reference')}
          </span>
        )}
        <span className="flex gap-1.5" aria-hidden="true">
          <span
            className="led [--led-color:var(--color-led-red)]"
            data-on={powerOn ? 'true' : 'false'}
          />
          <span
            className="led [--led-color:var(--color-led-green)]"
            data-on={motorOn ? 'true' : 'false'}
          />
        </span>
      </div>
      <div className="min-w-0 flex-1 self-center">
        <p
          className={`truncate text-sm font-medium ${error ? 'text-led-red' : ''}`}
          title={track?.title}
          data-testid={`${deckId}-title`}
        >
          {title}
        </p>
        {track && visible && (
          <p className="truncate text-[0.65rem] opacity-60">
            {t(`category.${track.category}`)} · {track.bpm} {t('deck.bpm')}
          </p>
        )}
      </div>
      <div className="flex flex-col items-end justify-center leading-none" aria-live="off">
        <span className="relative text-2xl font-bold tabular-nums sm:text-3xl">
          <span className="lcd-ghost absolute inset-0" aria-hidden="true">
            888.8
          </span>
          <span ref={bpmRef} className="relative whitespace-pre" data-testid={`${deckId}-bpm`}>
            {HIDDEN_BPM}
          </span>
        </span>
        <span className="mt-1 flex items-baseline gap-1 text-[0.65rem] tabular-nums opacity-80">
          <span ref={pitchRef} data-testid={`${deckId}-pitch-value`}>
            {HIDDEN_PITCH}
          </span>
          %
        </span>
      </div>
    </div>
  );
}
