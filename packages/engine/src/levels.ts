import type { DeckTiming, MixStats } from './beats.ts';
import { type MixTrack, isDrum, pitchMixable } from './mixing.ts';
import { phaseLagSeconds } from './phase.ts';
import { type Rng, defaultRng, shuffle } from './random.ts';

/**
 * Career mode: levels that teach beatmatching step by step.
 * Deck 1 is the reference in the first levels; later levels need both decks.
 */
export type LevelId =
  | 'tempo'
  | 'phase'
  | 'tempoPhase'
  | 'blind'
  | 'bigJumps'
  | 'drumVsMelody'
  | 'timeAttack'
  | 'master';

export interface Thresholds {
  /** Max BPM error, % of the mean tempo. */
  bpmErrorPercent: number;
  /** Max total mismatch (training "Total mismatch"), or null when phase does not count. */
  mismatchPercent: number | null;
}

export interface LevelDefinition {
  id: LevelId;
  number: number;
  /** |BPM difference| between the two tracks, % of their mean: [min, max]. 0,0 = same BPM. */
  bpmDiffPercent: [number, number];
  pairing: 'drums' | 'drumVsMelody';
  showBpm: boolean;
  /** Which decks the player may adjust (deck 1 stays at 0% as reference otherwise). */
  controls: 'deck2' | 'both';
  /** Whether the pitch can be changed (the phase level only allows nudging). */
  allowPitch: boolean;
  /** Initial phase offset of deck 2 as a fraction of a beat: [min, max]. */
  startPhaseOffset: [number, number];
  timeLimitSeconds: number | null;
  /** 1 star = pass, 2 and 3 stars = tighter thresholds. */
  stars: [Thresholds, Thresholds, Thresholds];
}

const t = (bpmErrorPercent: number, mismatchPercent: number | null): Thresholds => ({
  bpmErrorPercent,
  mismatchPercent,
});

export const LEVELS: readonly LevelDefinition[] = [
  {
    id: 'tempo',
    number: 1,
    bpmDiffPercent: [1.5, 4],
    pairing: 'drums',
    showBpm: true,
    controls: 'deck2',
    allowPitch: true,
    startPhaseOffset: [0, 0.5],
    timeLimitSeconds: null,
    stars: [t(0.5, null), t(0.25, null), t(0.1, null)],
  },
  {
    id: 'phase',
    number: 2,
    bpmDiffPercent: [0, 0],
    pairing: 'drums',
    showBpm: true,
    controls: 'deck2',
    allowPitch: false,
    startPhaseOffset: [0.2, 0.45],
    timeLimitSeconds: null,
    stars: [t(0.05, 12), t(0.05, 6), t(0.05, 3)],
  },
  {
    id: 'tempoPhase',
    number: 3,
    bpmDiffPercent: [1.5, 5],
    pairing: 'drums',
    showBpm: true,
    controls: 'deck2',
    allowPitch: true,
    startPhaseOffset: [0.15, 0.45],
    timeLimitSeconds: null,
    stars: [t(0.3, 15), t(0.15, 10), t(0.08, 5)],
  },
  {
    id: 'blind',
    number: 4,
    bpmDiffPercent: [1.5, 5],
    pairing: 'drums',
    showBpm: false,
    controls: 'deck2',
    allowPitch: true,
    startPhaseOffset: [0.15, 0.45],
    timeLimitSeconds: null,
    stars: [t(0.3, 15), t(0.15, 10), t(0.08, 5)],
  },
  {
    id: 'bigJumps',
    number: 5,
    bpmDiffPercent: [6, 15],
    pairing: 'drums',
    showBpm: false,
    controls: 'both',
    allowPitch: true,
    startPhaseOffset: [0.15, 0.45],
    timeLimitSeconds: null,
    stars: [t(0.3, 15), t(0.15, 10), t(0.08, 5)],
  },
  {
    id: 'drumVsMelody',
    number: 6,
    bpmDiffPercent: [1.5, 6],
    pairing: 'drumVsMelody',
    showBpm: false,
    controls: 'deck2',
    allowPitch: true,
    startPhaseOffset: [0.15, 0.45],
    timeLimitSeconds: null,
    stars: [t(0.3, 15), t(0.15, 10), t(0.08, 5)],
  },
  {
    id: 'timeAttack',
    number: 7,
    bpmDiffPercent: [2, 8],
    pairing: 'drums',
    showBpm: false,
    controls: 'deck2',
    allowPitch: true,
    startPhaseOffset: [0.15, 0.45],
    timeLimitSeconds: 45,
    stars: [t(0.25, 12), t(0.12, 8), t(0.06, 4)],
  },
  {
    id: 'master',
    number: 8,
    bpmDiffPercent: [3, 12],
    pairing: 'drums',
    showBpm: false,
    controls: 'both',
    allowPitch: true,
    startPhaseOffset: [0.15, 0.45],
    timeLimitSeconds: 30,
    stars: [t(0.1, 6), t(0.06, 4), t(0.03, 2)],
  },
];

export function getLevel(id: LevelId): LevelDefinition {
  const level = LEVELS.find((l) => l.id === id);
  if (!level) throw new Error(`Unknown level ${id}`);
  return level;
}

export function nextLevel(id: LevelId): LevelDefinition | null {
  const index = LEVELS.findIndex((l) => l.id === id);
  return LEVELS[index + 1] ?? null;
}

const diffPercent = (a: MixTrack, b: MixTrack) =>
  (100 * Math.abs(a.bpm - b.bpm)) / ((a.bpm + b.bpm) / 2);

/** True when the right deck alone (or both decks) can reach a common tempo. */
function reachable(
  left: MixTrack,
  right: MixTrack,
  level: LevelDefinition,
  range: number,
): boolean {
  if (level.controls === 'both') return pitchMixable(left, right, range);
  const ratio = left.bpm / right.bpm;
  return Math.abs(ratio - 1) * 100 <= range - 0.5;
}

export function levelPairMatches(
  level: LevelDefinition,
  left: MixTrack,
  right: MixTrack,
  pitchRangePercent: number,
): boolean {
  if (left.id === right.id) return false;
  if (level.pairing === 'drums' && !(isDrum(left) && isDrum(right))) return false;
  if (level.pairing === 'drumVsMelody' && !(isDrum(left) && !isDrum(right))) return false;
  const [min, max] = level.bpmDiffPercent;
  const diff = diffPercent(left, right);
  if (max === 0) return left.bpm === right.bpm;
  return diff >= min && diff <= max && reachable(left, right, level, pitchRangePercent);
}

/** A random pair of tracks suitable for the level (deck 1 = left = reference), or null. */
export function pickLevelPair<T extends MixTrack>(
  level: LevelDefinition,
  tracks: readonly T[],
  pitchRangePercent: number,
  rng: Rng = defaultRng,
): { left: T; right: T } | null {
  for (const left of shuffle(tracks, rng)) {
    const candidates = tracks.filter((right) =>
      levelPairMatches(level, left, right, pitchRangePercent),
    );
    if (candidates.length) {
      return { left, right: candidates[Math.floor(rng() * candidates.length)] as T };
    }
  }
  return null;
}

/** Initial phase offset for deck 2, in fractions of a beat. */
export function startPhaseFraction(level: LevelDefinition, rng: Rng = defaultRng): number {
  const [min, max] = level.startPhaseOffset;
  return min + rng() * (max - min);
}

export interface LevelCheck {
  id: 'bpm' | 'phase';
  value: number;
  target: number;
  ok: boolean;
}

export interface LevelResult {
  passed: boolean;
  stars: 0 | 1 | 2 | 3;
  bpmErrorPercent: number;
  mismatchPercent: number;
  checks: LevelCheck[];
}

function meets(stats: MixStats, th: Thresholds): boolean {
  return (
    stats.bpmDiffPercent <= th.bpmErrorPercent &&
    (th.mismatchPercent === null || stats.totalMismatchPercent <= th.mismatchPercent)
  );
}

export function evaluateLevel(level: LevelDefinition, stats: MixStats): LevelResult {
  const [pass, two, three] = level.stars;
  const stars = meets(stats, three) ? 3 : meets(stats, two) ? 2 : meets(stats, pass) ? 1 : 0;
  const checks: LevelCheck[] = [
    {
      id: 'bpm',
      value: stats.bpmDiffPercent,
      target: pass.bpmErrorPercent,
      ok: stats.bpmDiffPercent <= pass.bpmErrorPercent,
    },
  ];
  if (pass.mismatchPercent !== null) {
    checks.push({
      id: 'phase',
      value: stats.totalMismatchPercent,
      target: pass.mismatchPercent,
      ok: stats.totalMismatchPercent <= pass.mismatchPercent,
    });
  }
  return {
    passed: stars > 0,
    stars,
    bpmErrorPercent: stats.bpmDiffPercent,
    mismatchPercent: stats.totalMismatchPercent,
    checks,
  };
}

export type Hint =
  | { kind: 'perfect' }
  | {
      kind: 'tempo';
      /** Deck that should change speed. */
      deck: 'deck1' | 'deck2';
      direction: 'up' | 'down';
      bpmDifference: number;
      /** Approximate number of fine pitch steps needed. */
      steps: number;
    }
  | {
      kind: 'phase';
      deck: 'deck1' | 'deck2';
      direction: 'forward' | 'back';
      milliseconds: number;
    };

/** Concrete advice for the player, most important problem first. */
export function diagnose(
  level: LevelDefinition,
  left: DeckTiming,
  right: DeckTiming,
  stats: MixStats,
  fineStep: number,
): Hint[] {
  const [pass] = level.stars;
  const hints: Hint[] = [];
  const leftBpm = left.baseBpm * left.pitch;
  const rightBpm = right.baseBpm * right.pitch;

  if (stats.bpmDiffPercent > pass.bpmErrorPercent / 2) {
    const difference = rightBpm - leftBpm;
    const deck = level.controls === 'deck2' ? 'deck2' : 'deck2';
    const direction = difference > 0 ? 'down' : 'up';
    const steps = Math.max(1, Math.round(Math.abs(difference) / (right.baseBpm * fineStep)));
    hints.push({ kind: 'tempo', deck, direction, bpmDifference: Math.abs(difference), steps });
  }
  if (pass.mismatchPercent !== null && stats.totalMismatchPercent > pass.mismatchPercent / 2) {
    const lag = phaseLagSeconds(left, right);
    hints.push({
      kind: 'phase',
      deck: 'deck2',
      direction: lag > 0 ? 'forward' : 'back',
      milliseconds: Math.round(Math.abs(lag) * 1000),
    });
  }
  return hints.length ? hints : [{ kind: 'perfect' }];
}
