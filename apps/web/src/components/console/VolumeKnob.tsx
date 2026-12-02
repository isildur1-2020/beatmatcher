import { KNOB_SWEEP_DEGREES, knobRotation, volumeFromDrag } from '@beatmatcher/engine';
import type { DeckId } from '@beatmatcher/shared';
import { type KeyboardEvent, type PointerEvent, useEffect, useRef } from 'react';
import { useDeck, useDeckState } from '../../game/context.tsx';
import { VOLUME_STEP } from '../../game/deck.ts';
import { useT } from '../../i18n/i18n.ts';

/** Rotary volume knob with LED ring. Drag up/down, scroll, arrows; double-click resets to 50%. */
export function VolumeKnob({ deckId }: { deckId: DeckId }) {
  const t = useT();
  const deck = useDeck(deckId);
  const { volume } = useDeckState(deckId);
  const knobRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; startY: number; startVolume: number } | null>(null);

  // Non-passive wheel listener so the page does not scroll while turning the knob.
  useEffect(() => {
    const el = knobRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      deck.nudgeVolume(event.deltaY < 0 ? VOLUME_STEP / 2 : -VOLUME_STEP / 2);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [deck]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, startY: event.clientY, startVolume: volume };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== event.pointerId) return;
    deck.setVolume(volumeFromDrag(d.startVolume, d.startY - event.clientY, 160));
  };
  const onPointerUp = () => {
    drag.current = null;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = {
      ArrowUp: VOLUME_STEP,
      ArrowRight: VOLUME_STEP,
      ArrowDown: -VOLUME_STEP,
      ArrowLeft: -VOLUME_STEP,
    };
    if (event.key in step) {
      event.preventDefault();
      event.stopPropagation();
      deck.nudgeVolume(step[event.key] as number);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      event.stopPropagation();
      deck.setVolume(event.key === 'Home' ? 0 : 1);
    }
  };

  const percent = Math.round(volume * 100);
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        ref={knobRef}
        role="slider"
        tabIndex={0}
        aria-label={t('deck.volume')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent} %`}
        data-testid={`${deckId}-volume`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => deck.setVolume(0.5)}
        onKeyDown={onKeyDown}
        className="focus-ring relative aspect-square w-[clamp(3rem,100%,4.5rem)] cursor-ns-resize touch-none rounded-full"
      >
        <div
          className="led-ring absolute inset-0 rounded-full"
          style={{ ['--ring-deg' as string]: `${volume * KNOB_SWEEP_DEGREES}deg` }}
          aria-hidden="true"
        />
        <div
          className="knob absolute inset-[16%] rounded-full"
          style={{ transform: `rotate(${knobRotation(volume)}deg)` }}
          aria-hidden="true"
        >
          <span className="absolute top-[8%] left-1/2 h-[30%] w-[7%] -translate-x-1/2 rounded-full bg-[var(--deck-accent)] shadow-[0_0_6px_var(--deck-accent)]" />
        </div>
      </div>
      <span className="text-[0.6rem] font-semibold tracking-[0.2em] text-ink-300 uppercase">
        {t('deck.volume')}
      </span>
    </div>
  );
}
