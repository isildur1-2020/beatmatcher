/** Window (in seconds) analysed by the training mode. */
export const ANALYSIS_WINDOW_SECONDS = 10;

/** Beat times (seconds) starting at `offset`, one every 60/bpm seconds, up to `maxTime`. */
export function calculateBeatTimes(bpm: number, offset: number, maxTime: number): number[] {
  if (!(bpm > 0) || !Number.isFinite(bpm) || !Number.isFinite(offset)) return [];
  const interval = 60 / bpm;
  const times: number[] = [];
  // Accumulates like the original implementation so training scores stay identical.
  for (let t = offset; t <= maxTime; t += interval) {
    times.push(t);
  }
  return times;
}

export function findNearestValue(values: readonly number[], target: number): number | undefined {
  if (values.length === 0) return undefined;
  return values.reduce((prev, curr) =>
    Math.abs(curr - target) < Math.abs(prev - target) ? curr : prev,
  );
}

export type BeatPair = [number, number];

/**
 * Pairs every beat of the busier deck with the nearest beat of the other deck.
 * Pairs at the edges that just chain into their neighbour are dropped (they are artefacts
 * of the analysis window, not real mismatches).
 */
export function buildBeatPairs(left: readonly number[], right: readonly number[]): BeatPair[] {
  const [fewer, more] = left.length < right.length ? [left, right] : [right, left];
  if (fewer.length === 0) return [];
  const pairs: BeatPair[] = more
    .map((t): BeatPair => [t, findNearestValue(fewer, t) as number])
    .sort((a, b) => Math.min(...a) - Math.min(...b));

  const contiguous = (first?: BeatPair, second?: BeatPair) =>
    !!first && !!second && Math.max(...first) === Math.min(...second);

  if (contiguous(pairs[0], pairs[1])) pairs.shift();
  if (contiguous(pairs[pairs.length - 2], pairs[pairs.length - 1])) pairs.pop();
  return pairs;
}

export interface DeckTiming {
  /** Original tempo of the loop. */
  baseBpm: number;
  /** Current speed multiplier (1 = original speed, 0 = stopped). */
  pitch: number;
  /** Current playback position inside the loop, in seconds of audio. */
  offsetSeconds: number;
  /** Where the first downbeat is inside the file, in seconds of audio. */
  beatOffsetSeconds?: number;
}

export interface MixStats {
  leftBpm: number;
  rightBpm: number;
  bpmDiff: number;
  bpmDiffPercent: number;
  /** Seconds until the decks drift a full beat apart; null when the tempos match. */
  beatPeriodSeconds: number | null;
  leftBeatTimes: number[];
  rightBeatTimes: number[];
  beatPairs: BeatPair[];
  totalMismatch: number;
  totalMismatchPercent: number;
  maxTime: number;
}

const positiveModulo = (value: number, modulo: number) => {
  const r = value % modulo;
  return r < 0 ? r + modulo : r;
};

/** Phases this close to a full beat are the same as 0 (avoids counting a whole-beat "error"). */
export const PHASE_EPSILON_SECONDS = 1e-9;

/** Phase of the deck inside the current beat, in real (pitched) seconds. */
function beatPhase(deck: DeckTiming, bpm: number): number {
  const audioSeconds = deck.offsetSeconds - (deck.beatOffsetSeconds ?? 0);
  const realSeconds = (audioSeconds * deck.baseBpm) / bpm;
  const interval = 60 / bpm;
  const phase = positiveModulo(realSeconds, interval);
  return interval - phase < PHASE_EPSILON_SECONDS ? 0 : phase;
}

export function computeMixStats(
  left: DeckTiming,
  right: DeckTiming,
  maxTime = ANALYSIS_WINDOW_SECONDS,
): MixStats {
  const leftBpm = left.baseBpm * left.pitch;
  const rightBpm = right.baseBpm * right.pitch;
  const meanBpm = (leftBpm + rightBpm) / 2;
  const bpmDiff = Math.abs(leftBpm - rightBpm);
  const bpmDiffPercent = meanBpm > 0 ? (100 * bpmDiff) / meanBpm : 0;
  const leftBeatTimes =
    leftBpm > 0 ? calculateBeatTimes(leftBpm, beatPhase(left, leftBpm), maxTime) : [];
  const rightBeatTimes =
    rightBpm > 0 ? calculateBeatTimes(rightBpm, beatPhase(right, rightBpm), maxTime) : [];
  const beatPairs = buildBeatPairs(leftBeatTimes, rightBeatTimes);
  const totalMismatch = beatPairs.reduce((sum, [a, b]) => sum + Math.abs(a - b), 0);

  return {
    leftBpm,
    rightBpm,
    bpmDiff,
    bpmDiffPercent,
    beatPeriodSeconds: bpmDiff > 0.01 ? 60 / bpmDiff : null,
    leftBeatTimes,
    rightBeatTimes,
    beatPairs,
    totalMismatch,
    totalMismatchPercent: (100 * totalMismatch) / maxTime,
    maxTime,
  };
}
