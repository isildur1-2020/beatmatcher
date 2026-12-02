import type { DeckId } from '@beatmatcher/shared';
import { useDeck, useDeckState, useGame, useGameState } from '../../game/context.tsx';
import { useT } from '../../i18n/i18n.ts';
import { PlayPauseIcon, PowerIcon, RefreshIcon } from '../ui/Icons.tsx';
import { BendPads } from './BendPads.tsx';
import { Pad } from '../ui/Pad.tsx';
import { DeckDisplay } from './DeckDisplay.tsx';
import { PitchFader } from './PitchFader.tsx';
import { Platter } from './Platter.tsx';
import { VolumeKnob } from './VolumeKnob.tsx';

interface DeckPanelProps {
  deckId: DeckId;
  number: 1 | 2;
  className?: string;
}

/** One turntable: display, platter with transport buttons in the corners, pitch fader, volume. */
export function DeckPanel({ deckId, number, className = '' }: DeckPanelProps) {
  const t = useT();
  const game = useGame();
  const deck = useDeck(deckId);
  const { powerOn, motorOn, loading } = useDeckState(deckId);
  const screen = useGameState((s) => s.screen);
  const active = useGameState((s) => s.activeDeck === deckId);
  // re-render when the level (and therefore the controllable decks) changes
  useGameState((s) => s.level);
  const controllable = game.controllableDecks.includes(deckId);
  const playing = screen !== 'intro' && screen !== 'levels';

  return (
    <section
      aria-label={t('deck.name', { n: number })}
      data-testid={deckId}
      data-active={active && playing ? 'true' : undefined}
      onPointerDownCapture={() => game.setActiveDeck(deckId)}
      className={`deck-${number} chassis brushed relative flex min-w-0 flex-col gap-3 rounded-2xl p-3 transition-shadow sm:p-4 ${
        active && playing
          ? 'shadow-[0_0_0_2px_var(--deck-accent),0_0_32px_-6px_var(--deck-accent)]'
          : ''
      } ${className}`}
    >
      <DeckDisplay deckId={deckId} number={number} />

      <div className="flex min-h-0 gap-2 sm:gap-3">
        <div className="platter-wrap relative min-w-0 flex-1">
          <Platter deckId={deckId} />

          {/* transport buttons live in the free corners of the square, like on a real deck */}
          <div className="absolute bottom-0 left-0 flex flex-col items-start gap-[0.6rem]">
            <Pad
              aria-label={t('deck.power')}
              title={t('deck.power')}
              aria-pressed={powerOn}
              lit={powerOn}
              action={`${deckId}.power`}
              onClick={() => deck.togglePower()}
              className="aspect-square w-[clamp(2.25rem,9cqw,3rem)] !rounded-full [--deck-accent:var(--color-led-red)]"
            >
              <PowerIcon size={16} />
            </Pad>
            <Pad
              aria-label={t('deck.startStop')}
              title={t('deck.startStop')}
              aria-pressed={motorOn}
              lit={motorOn}
              action={`${deckId}.startStop`}
              onClick={() => deck.toggleMotor()}
              className="aspect-square w-[clamp(2.75rem,12cqw,4rem)]"
            >
              <PlayPauseIcon size={20} />
            </Pad>
          </div>

          {playing && controllable && (
            <div className="absolute right-0 bottom-0">
              <BendPads deckId={deckId} />
            </div>
          )}

          {screen === 'freestyle' && (
            <Pad
              aria-label={t('deck.loadTrack')}
              title={t('deck.loadTrack')}
              action={`${deckId}.loadTrack`}
              disabled={loading}
              onClick={() => void game.newTrack(deckId)}
              className="absolute top-0 left-0 aspect-square w-[clamp(2.25rem,9cqw,3rem)]"
            >
              <RefreshIcon size={16} className={loading ? 'animate-spin' : ''} />
            </Pad>
          )}
        </div>

        <div className="flex w-[clamp(4.25rem,17%,6.5rem)] shrink-0 flex-col items-center gap-3">
          <div className="min-h-0 w-full flex-1">
            <PitchFader deckId={deckId} />
          </div>
          <VolumeKnob deckId={deckId} />
        </div>
      </div>
    </section>
  );
}
