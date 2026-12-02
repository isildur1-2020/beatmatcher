import type { DeckId } from '@beatmatcher/shared';
import { useCallback, useRef } from 'react';
import { useDeck, useFrame } from '../../game/context.tsx';

const SEGMENTS = 14;
const FLOOR_DB = -42;

/** Converts an RMS level to 0..1 on a dB scale. */
export function levelToFraction(rms: number): number {
  if (rms <= 0) return 0;
  const db = 20 * Math.log10(rms * 2.5);
  return Math.min(1, Math.max(0, (db - FLOOR_DB) / -FLOOR_DB));
}

/** Segmented LED level meter fed by the deck's analyser. */
export function VuMeter({ deckId, label }: { deckId: DeckId; label: string }) {
  const deck = useDeck(deckId);
  const segmentsRef = useRef<HTMLDivElement>(null);
  const smoothed = useRef(0);
  const lit = useRef(-1);

  useFrame(
    useCallback(
      (dt: number) => {
        const target = levelToFraction(deck.level());
        // fast attack, slow release
        const k = target > smoothed.current ? 0.6 : Math.min(1, dt * 4);
        smoothed.current += (target - smoothed.current) * k;
        const count = Math.round(smoothed.current * SEGMENTS);
        if (count === lit.current || !segmentsRef.current) return;
        lit.current = count;
        const children = segmentsRef.current.children;
        for (let i = 0; i < children.length; i++) {
          (children[i] as HTMLElement).dataset.on = i < count ? 'true' : 'false';
        }
      },
      [deck],
    ),
  );

  return (
    <div className="flex flex-col items-center gap-1.5" role="img" aria-label={label}>
      <div
        ref={segmentsRef}
        className="flex h-full min-h-24 w-3 flex-col-reverse gap-[3px] rounded-sm bg-black/60 p-[3px] shadow-[inset_0_1px_3px_rgb(0_0_0/0.9)]"
      >
        {Array.from({ length: SEGMENTS }, (_, i) => {
          const color =
            i >= SEGMENTS - 2
              ? 'var(--color-led-red)'
              : i >= SEGMENTS - 5
                ? 'var(--color-led-amber)'
                : 'var(--color-led-green)';
          return (
            <span
              key={i}
              data-on="false"
              className="flex-1 rounded-[1px] bg-white/5 transition-colors duration-75 data-[on=true]:bg-[var(--seg)] data-[on=true]:shadow-[0_0_6px_var(--seg)]"
              style={{ ['--seg' as string]: color }}
            />
          );
        })}
      </div>
    </div>
  );
}
