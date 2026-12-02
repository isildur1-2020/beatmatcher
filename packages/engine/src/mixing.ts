import { type Rng, choice, defaultRng, shuffle } from './random.ts';

export interface MixTrack {
  id: string;
  bpm: number;
  category: string;
}

export function getBpmRange(bpm: number, pitchRangePercent: number): [number, number] {
  return [bpm * (1 - pitchRangePercent / 100), bpm * (1 + pitchRangePercent / 100)];
}

/** True when both tracks can reach a common tempo with the pitch faders. */
export function pitchMixable(a: MixTrack, b: MixTrack, pitchRangePercent: number): boolean {
  const [aMin, aMax] = getBpmRange(a.bpm, pitchRangePercent);
  const [bMin, bMax] = getBpmRange(b.bpm, pitchRangePercent);
  return Math.max(aMin, bMin) < Math.min(aMax, bMax);
}

export function isDrum(track: MixTrack): boolean {
  return track.category.toLowerCase() === 'drum';
}

/** At least one of the two loops must be a drum loop, otherwise there is no beat to match. */
export function categoryMixable(a: MixTrack, b: MixTrack): boolean {
  return isDrum(a) || isDrum(b);
}

export function isMixable(a: MixTrack, b: MixTrack, pitchRangePercent: number): boolean {
  return a.id !== b.id && pitchMixable(a, b, pitchRangePercent) && categoryMixable(a, b);
}

/**
 * Tracks that make a good challenge against `current`: mixable, and with a different BPM
 * (otherwise there would be nothing to match).
 */
export function mixableCandidates<T extends MixTrack>(
  current: MixTrack,
  tracks: readonly T[],
  pitchRangePercent: number,
): T[] {
  return tracks.filter(
    (t) =>
      t.id !== current.id &&
      t.bpm !== current.bpm &&
      pitchMixable(current, t, pitchRangePercent) &&
      categoryMixable(current, t),
  );
}

export function getMixableTrack<T extends MixTrack>(
  current: MixTrack,
  tracks: readonly T[],
  pitchRangePercent: number,
  rng: Rng = defaultRng,
): T | null {
  return choice(mixableCandidates(current, tracks, pitchRangePercent), rng) ?? null;
}

/** A random first track plus a random mixable partner, or null if the library has no valid pair. */
export function getMixablePair<T extends MixTrack>(
  tracks: readonly T[],
  pitchRangePercent: number,
  rng: Rng = defaultRng,
): [T, T] | null {
  for (const first of shuffle(tracks, rng)) {
    const second = getMixableTrack(first, tracks, pitchRangePercent, rng);
    if (second) return [first, second];
  }
  return null;
}

/** The tempo both tracks should be pitched to: the middle of the overlap of their pitch ranges. */
export function getBestMixBpm(a: MixTrack, b: MixTrack, pitchRangePercent: number): number {
  const [slow, fast] = a.bpm <= b.bpm ? [a, b] : [b, a];
  const slowMax = getBpmRange(slow.bpm, pitchRangePercent)[1];
  const fastMin = getBpmRange(fast.bpm, pitchRangePercent)[0];
  return (slowMax + fastMin) / 2;
}

/** Pitch multipliers (1 = original speed) that make both tracks play at the same BPM. */
export function getAutoMatchPitches(
  left: MixTrack,
  right: MixTrack,
  pitchRangePercent: number,
): { left: number; right: number } {
  const bpm = getBestMixBpm(left, right, pitchRangePercent);
  return { left: bpm / left.bpm, right: bpm / right.bpm };
}

export interface Compatibility {
  mixable: boolean;
  pitchCompatible: boolean;
  categoryCompatible: boolean;
  sameTrack: boolean;
  bpmDiffPercent: number;
  /** Target tempo when mixable, otherwise null. */
  bestMixBpm: number | null;
  /** Pitch fader positions (in %) needed on each deck when mixable. */
  leftPitchPercent: number | null;
  rightPitchPercent: number | null;
}

/** Everything the admin panel needs to judge a matchup. */
export function analyseCompatibility(
  left: MixTrack,
  right: MixTrack,
  pitchRangePercent: number,
): Compatibility {
  const pitchCompatible = pitchMixable(left, right, pitchRangePercent);
  const categoryCompatible = categoryMixable(left, right);
  const sameTrack = left.id === right.id;
  const mixable = pitchCompatible && categoryCompatible && !sameTrack;
  const mean = (left.bpm + right.bpm) / 2;
  const bpmDiffPercent = mean > 0 ? (100 * Math.abs(left.bpm - right.bpm)) / mean : 0;
  if (!mixable) {
    return {
      mixable,
      pitchCompatible,
      categoryCompatible,
      sameTrack,
      bpmDiffPercent,
      bestMixBpm: null,
      leftPitchPercent: null,
      rightPitchPercent: null,
    };
  }
  const bestMixBpm = getBestMixBpm(left, right, pitchRangePercent);
  return {
    mixable,
    pitchCompatible,
    categoryCompatible,
    sameTrack,
    bpmDiffPercent,
    bestMixBpm,
    leftPitchPercent: (bestMixBpm / left.bpm - 1) * 100,
    rightPitchPercent: (bestMixBpm / right.bpm - 1) * 100,
  };
}
