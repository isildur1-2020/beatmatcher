import type { DeckId } from '@beatmatcher/shared';
import type { PointerEvent } from 'react';
import { useDeck, useDeckState, useGame } from '../../game/context.tsx';
import { useT } from '../../i18n/i18n.ts';
import { KeyHint } from '../ui/KeyHint.tsx';

/**
 * On-screen ◀ ▶ pads: hold to hold back / push the platter (same as ← / → on the keyboard).
 * Essential on phones and tablets, where there is no keyboard.
 */
export function BendPads({ deckId }: { deckId: DeckId }) {
  const t = useT();
  const game = useGame();
  const deck = useDeck(deckId);
  const { bend } = useDeckState(deckId);
  const allowed = game.controllableDecks.includes(deckId);

  const press = (direction: -1 | 1) => (event: PointerEvent<HTMLButtonElement>) => {
    if (!allowed) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    game.setActiveDeck(deckId);
    deck.setBend(direction);
  };
  const release = () => deck.setBend(0);

  const pad = (direction: -1 | 1) => {
    const back = direction === -1;
    return (
      <button
        type="button"
        aria-label={back ? t('deck.bendBack') : t('deck.bendForward')}
        title={back ? t('deck.bendBack') : t('deck.bendForward')}
        aria-pressed={bend === direction}
        data-lit={bend === direction ? 'true' : undefined}
        disabled={!allowed}
        onPointerDown={press(direction)}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && allowed) {
            e.preventDefault();
            deck.setBend(direction);
          }
        }}
        onKeyUp={(e) => {
          if (e.key === 'Enter' || e.key === ' ') release();
        }}
        className="pad focus-ring relative aspect-square w-[clamp(2.25rem,10cqw,3rem)] cursor-pointer touch-none text-lg font-black"
      >
        <span aria-hidden="true">{back ? '◀' : '▶'}</span>
        {game.state.activeDeck === deckId && (
          <KeyHint
            action={back ? 'active.bendBack' : 'active.bendForward'}
            className="pointer-events-none absolute -top-2 -right-2 scale-90"
          />
        )}
      </button>
    );
  };

  return (
    <div className="flex gap-1.5">
      {pad(-1)}
      {pad(1)}
    </div>
  );
}
