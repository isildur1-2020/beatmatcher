import type { DeckTiming } from './beats.ts';

const mod = (value: number, modulo: number) => {
  const r = value % modulo;
  return r < 0 ? r + modulo : r;
};

/** Seconds (real time) elapsed since the deck's last beat. */
export function timeSinceBeat(deck: DeckTiming): number {
  const bpm = deck.baseBpm * deck.pitch;
  if (!(bpm > 0)) return 0;
  const audioSeconds = deck.offsetSeconds - (deck.beatOffsetSeconds ?? 0);
  const interval = 60 / bpm;
  const since = mod(audioSeconds / deck.pitch, interval);
  return interval - since < 1e-9 ? 0 : since;
}

/**
 * How late the right deck's beats are compared with the left deck's, in real seconds,
 * in (-interval/2, interval/2]. Positive = right is late → push it forward (or hold back left).
 * Uses the right deck's beat interval.
 */
export function phaseLagSeconds(left: DeckTiming, right: DeckTiming): number {
  const rightBpm = right.baseBpm * right.pitch;
  if (!(rightBpm > 0) || !(left.baseBpm * left.pitch > 0)) return 0;
  const interval = 60 / rightBpm;
  let lag = mod(timeSinceBeat(left) - timeSinceBeat(right), interval);
  if (lag > interval / 2) lag -= interval;
  return lag;
}

/**
 * Position change (seconds of audio) that puts the right deck exactly in phase with the left.
 * Add it to the right deck's offset.
 */
export function phaseCorrection(left: DeckTiming, right: DeckTiming): number {
  return phaseLagSeconds(left, right) * right.pitch;
}
