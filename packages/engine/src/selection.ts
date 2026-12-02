import { type MixTrack, getMixablePair, getMixableTrack, pitchMixable } from './mixing.ts';
import { type Rng, choice, defaultRng } from './random.ts';

export type SelectionMode = 'random' | 'sequence' | 'library';

export interface MatchupRef {
  id: string;
  leftTrackId: string;
  rightTrackId: string;
}

export interface Pair<T> {
  left: T;
  right: T;
  /** The curated matchup this pair comes from, or null when generated from the library. */
  matchupId: string | null;
}

export interface PairSelectorOptions<T extends MixTrack> {
  mode: SelectionMode;
  tracks: readonly T[];
  matchups: readonly MatchupRef[];
  pitchRangePercent: number;
  rng?: Rng;
}

export interface PairSelector<T> {
  /** The pair for the next round, or null if nothing playable exists. */
  next(): Pair<T> | null;
  /** A random track that mixes with `other` (used by the "new track" button of one deck). */
  replacementFor(other: T): T | null;
  /** Number of usable curated matchups for the current mode. */
  readonly matchupCount: number;
}

/**
 * Decides which tracks face each other.
 *  - random:   random curated matchup (never the same one twice in a row); library fallback.
 *  - sequence: curated matchups in admin order, looping; library fallback.
 *  - library:  random compatible pair from the whole library.
 */
export function createPairSelector<T extends MixTrack>(
  options: PairSelectorOptions<T>,
): PairSelector<T> {
  const { mode, tracks, pitchRangePercent } = options;
  const rng = options.rng ?? defaultRng;
  const byId = new Map(tracks.map((t) => [t.id, t]));

  const curated: Pair<T>[] =
    mode === 'library'
      ? []
      : options.matchups.flatMap((m) => {
          const left = byId.get(m.leftTrackId);
          const right = byId.get(m.rightTrackId);
          // a matchup the pitch faders cannot bring to the same tempo would be unplayable
          return left &&
            right &&
            left.id !== right.id &&
            pitchMixable(left, right, pitchRangePercent)
            ? [{ left, right, matchupId: m.id }]
            : [];
        });

  let cursor = 0;
  let lastMatchupId: string | null = null;

  function fromLibrary(): Pair<T> | null {
    const pair = getMixablePair(tracks, pitchRangePercent, rng);
    return pair ? { left: pair[0], right: pair[1], matchupId: null } : null;
  }

  function fromCurated(): Pair<T> {
    if (mode === 'sequence') {
      const pair = curated[cursor % curated.length] as Pair<T>;
      cursor++;
      return pair;
    }
    const pool =
      curated.length > 1 ? curated.filter((p) => p.matchupId !== lastMatchupId) : curated;
    return choice(pool, rng) as Pair<T>;
  }

  return {
    next() {
      const pair = curated.length > 0 ? fromCurated() : fromLibrary();
      lastMatchupId = pair?.matchupId ?? null;
      return pair;
    },
    replacementFor(other) {
      return getMixableTrack(other, tracks, pitchRangePercent, rng);
    },
    matchupCount: curated.length,
  };
}
