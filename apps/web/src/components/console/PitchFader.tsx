import { fractionFromPitch, pitchFromFraction, pitchToPercent } from '@beatmatcher/engine';
import type { DeckId } from '@beatmatcher/shared';
import { type KeyboardEvent, type PointerEvent, useRef } from 'react';
import { useDeck, useDeckState, useGameState } from '../../game/context.tsx';
import { PITCH_COARSE_STEP, PITCH_FINE_STEP } from '../../game/deck.ts';
import { useT } from '../../i18n/i18n.ts';

function scaleMarks(range: number): number[] {
  const step = range <= 12 ? 2 : range <= 24 ? 4 : 10;
  const marks: number[] = [];
  for (let p = -range; p <= range + 1e-9; p += step) marks.push(Math.round(p * 10) / 10);
  if (marks[marks.length - 1] !== range) marks.push(range);
  return marks;
}

/**
 * Long vertical pitch fader. Top = slower (−), bottom = faster (+), like classic decks.
 * Drag the cap to move it; click above/below the cap for a fine nudge.
 */
export function PitchFader({ deckId }: { deckId: DeckId }) {
  const t = useT();
  const deck = useDeck(deckId);
  const { sliderPitch, pitchLocked } = useDeckState(deckId);
  const range = useGameState((s) => s.settings.pitchRangePercent);
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const fraction = fractionFromPitch(sliderPitch, range);
  const percent = pitchToPercent(sliderPitch);

  const fractionAt = (clientY: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.height === 0) return fraction;
    return (clientY - rect.top) / rect.height;
  };

  const onCapDown = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (pitchLocked) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = event.pointerId;
  };
  const onCapMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging.current !== event.pointerId) return;
    deck.setPitch(pitchFromFraction(fractionAt(event.clientY), range));
  };
  const onCapUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging.current === event.pointerId) dragging.current = null;
  };

  const onTrackDown = (event: PointerEvent<HTMLDivElement>) => {
    if (pitchLocked) return;
    const clicked = fractionAt(event.clientY);
    if (Math.abs(clicked - fraction) < 0.01) return;
    deck.nudgePitch(clicked < fraction ? -PITCH_FINE_STEP : PITCH_FINE_STEP);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const actions: Record<string, () => void> = {
      ArrowUp: () => deck.nudgePitch(-PITCH_FINE_STEP),
      ArrowDown: () => deck.nudgePitch(PITCH_FINE_STEP),
      PageUp: () => deck.nudgePitch(-PITCH_COARSE_STEP),
      PageDown: () => deck.nudgePitch(PITCH_COARSE_STEP),
      Home: () => deck.setPitch(1),
    };
    const action = actions[event.key];
    if (!action || pitchLocked) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  };

  return (
    <div className="flex h-full min-h-0 flex-col items-center gap-1">
      <span className="text-[0.6rem] font-semibold tracking-[0.2em] text-ink-300 uppercase">
        {t('deck.pitch')}
      </span>
      <div className="relative flex min-h-0 w-full flex-1 justify-center">
        {/* scale */}
        <div
          className="pointer-events-none absolute inset-y-[4%] left-0 w-[38%]"
          aria-hidden="true"
        >
          {scaleMarks(range).map((mark) => {
            const top = ((mark + range) / (2 * range)) * 100;
            return (
              <div
                key={mark}
                className="absolute right-0 flex -translate-y-1/2 items-center gap-1"
                style={{ top: `${top}%` }}
              >
                <span
                  className={`font-mono text-[0.55rem] leading-none tabular-nums ${
                    mark === 0 ? 'text-[var(--deck-accent)]' : 'text-ink-300'
                  }`}
                >
                  {mark > 0 ? `+${mark}` : mark}
                </span>
                <span
                  className={`h-px ${mark === 0 ? 'w-2.5 bg-[var(--deck-accent)]' : 'w-1.5 bg-ink-400'}`}
                />
              </div>
            );
          })}
        </div>

        {/* track + cap */}
        <div
          role="slider"
          tabIndex={0}
          aria-label={t('deck.pitch')}
          aria-orientation="vertical"
          aria-valuemin={-range}
          aria-valuemax={range}
          aria-valuenow={Number(percent.toFixed(2))}
          aria-valuetext={`${percent >= 0 ? '+' : ''}${percent.toFixed(2)} %`}
          aria-disabled={pitchLocked || undefined}
          data-testid={`${deckId}-pitch`}
          onKeyDown={onKeyDown}
          onPointerDown={onTrackDown}
          className={`focus-ring relative ml-[30%] h-full w-[34%] min-w-6 touch-none rounded-md ${
            pitchLocked ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'
          }`}
        >
          <div ref={trackRef} className="absolute inset-y-[4%] left-1/2 w-0">
            <div className="fader-track absolute inset-y-0 -left-[3px] w-[6px] rounded-full" />
            {/* centre LED */}
            <div
              className="led absolute top-1/2 -left-6 -translate-y-1/2 [--led-color:var(--color-led-green)]"
              data-on={Math.abs(percent) < 0.005 ? 'true' : 'false'}
              aria-hidden="true"
            />
            <div
              data-testid={`${deckId}-pitch-cap`}
              onPointerDown={onCapDown}
              onPointerMove={onCapMove}
              onPointerUp={onCapUp}
              onPointerCancel={onCapUp}
              className="fader-cap absolute left-1/2 h-[clamp(1.6rem,9%,2.6rem)] w-[clamp(2.2rem,4.5vw,3.2rem)] -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-[0.35rem] active:cursor-grabbing"
              style={{ top: `${fraction * 100}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
