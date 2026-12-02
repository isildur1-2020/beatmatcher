import { angleAround, angleDelta, buildStrobeDots, rpmFromRotation } from '@beatmatcher/engine';
import type { DeckId } from '@beatmatcher/shared';
import { type PointerEvent, useCallback, useMemo, useRef } from 'react';
import { useDeck, useDeckState, useFrame } from '../../game/context.tsx';
import { useT } from '../../i18n/i18n.ts';
import { RecordLabel } from './RecordLabel.tsx';
import { useRefreshRate } from './useRefreshRate.ts';

/** Minimum time between scratch samples (event timestamps are coarsened by browsers). */
const MIN_SAMPLE_MS = 6;

/**
 * The turntable platter: strobe dots on the rim, the record on top (drag to scratch),
 * and the strobe lamp that lights up with the power.
 */
export function Platter({ deckId }: { deckId: DeckId }) {
  const t = useT();
  const deck = useDeck(deckId);
  const state = useDeckState(deckId);
  const refreshRate = useRefreshRate();
  const dots = useMemo(
    () => buildStrobeDots(refreshRate, deck.physics.config.baseRpm),
    [refreshRate, deck],
  );

  const recordRef = useRef<HTMLDivElement>(null);
  const strobeRef = useRef<SVGSVGElement>(null);
  const scratch = useRef<{ angle: number; ts: number; pointerId: number } | null>(null);

  useFrame(
    useCallback(() => {
      if (recordRef.current) {
        recordRef.current.style.transform = `rotate(${deck.physics.recordAngle}deg)`;
      }
      if (strobeRef.current) {
        strobeRef.current.style.transform = `rotate(${deck.physics.platterAngle}deg)`;
      }
    }, [deck]),
  );

  const angleOf = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return angleAround(
      event.clientX,
      event.clientY,
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || scratch.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    scratch.current = { angle: angleOf(event), ts: event.timeStamp, pointerId: event.pointerId };
    deck.hold();
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const s = scratch.current;
    if (!s || s.pointerId !== event.pointerId) return;
    const dt = event.timeStamp - s.ts;
    if (dt < MIN_SAMPLE_MS) return;
    const angle = angleOf(event);
    deck.scratch(rpmFromRotation(angleDelta(s.angle, angle), dt));
    scratch.current = { ...s, angle, ts: event.timeStamp };
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (scratch.current?.pointerId !== event.pointerId) return;
    scratch.current = null;
    deck.release();
  };

  return (
    <div className="platter-base relative aspect-square w-full rounded-full">
      {/* strobe dots on the platter rim */}
      <svg
        ref={strobeRef}
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 h-full w-full will-change-transform"
        aria-hidden="true"
      >
        {dots.map((dot, i) => (
          <circle key={i} cx={dot.cx} cy={dot.cy} r={dot.r} fill="#d9dde4" />
        ))}
      </svg>

      {/* strobe lamp light */}
      <div
        className={`pointer-events-none absolute inset-0 rounded-full transition-opacity duration-300 ${
          state.powerOn ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at 8% 88%, rgb(255 40 40 / 0.85) 0%, rgb(255 40 40 / 0.25) 7%, transparent 16%)',
        }}
        aria-hidden="true"
      />

      {/* the record */}
      <div
        ref={recordRef}
        role="img"
        aria-label={t('deck.record')}
        data-testid={`${deckId}-record`}
        className="vinyl absolute inset-[5.5%] cursor-grab touch-none rounded-full will-change-transform select-none active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={onPointerUp}
      >
        <div className="absolute inset-[32%] overflow-hidden rounded-full">
          <RecordLabel
            track={state.track}
            loading={state.loading}
            loadingText={t('deck.loading')}
            emptyText={t('deck.empty')}
          />
        </div>
      </div>

      {/* static light reflection + vignette */}
      <div
        className="vinyl-sheen pointer-events-none absolute inset-[5.5%] rounded-full"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{
          background:
            'radial-gradient(circle at 30% 25%, transparent 40%, rgb(0 0 0 / 0.35) 75%, rgb(0 0 0 / 0.6) 100%)',
        }}
        aria-hidden="true"
      />
      {/* spindle */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 h-[3%] w-[3%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: 'radial-gradient(circle at 35% 35%, #f4f4f5, #52525b)' }}
        aria-hidden="true"
      />
    </div>
  );
}
