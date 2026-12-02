import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DeckTiming, MixStats } from './beats.ts';
import { computeMixStats } from './beats.ts';
import {
  LEVELS,
  diagnose,
  evaluateLevel,
  getLevel,
  levelPairMatches,
  nextLevel,
  pickLevelPair,
  startPhaseFraction,
} from './levels.ts';
import { mulberry32 } from './random.ts';

const t = (id: string, bpm: number, category = 'drum') => ({ id, bpm, category });

const LIBRARY = [
  t('a', 120),
  t('b', 120),
  t('c', 123),
  t('d', 126),
  t('e', 131),
  t('f', 138),
  t('g', 124, 'arpeggio'),
  t('h', 96),
];

const stats = (bpmDiffPercent: number, totalMismatchPercent: number): MixStats => ({
  leftBpm: 120,
  rightBpm: 120,
  bpmDiff: 0,
  bpmDiffPercent,
  beatPeriodSeconds: null,
  leftBeatTimes: [],
  rightBeatTimes: [],
  beatPairs: [],
  totalMismatch: 0,
  totalMismatchPercent,
  maxTime: 10,
});

describe('level catalogue', () => {
  it('has 8 numbered levels, each with stricter thresholds for more stars', () => {
    expect(LEVELS.map((l) => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const level of LEVELS) {
      const [one, two, three] = level.stars;
      expect(two.bpmErrorPercent).toBeLessThanOrEqual(one.bpmErrorPercent);
      expect(three.bpmErrorPercent).toBeLessThanOrEqual(two.bpmErrorPercent);
      if (one.mismatchPercent !== null) {
        expect(two.mismatchPercent!).toBeLessThanOrEqual(one.mismatchPercent);
        expect(three.mismatchPercent!).toBeLessThanOrEqual(two.mismatchPercent!);
      }
    }
  });

  it('teaches one thing at a time: tempo first, then phase, then without help', () => {
    expect(getLevel('tempo')).toMatchObject({ showBpm: true, controls: 'deck2' });
    expect(getLevel('tempo').stars[0].mismatchPercent).toBeNull();
    expect(getLevel('phase')).toMatchObject({ allowPitch: false, bpmDiffPercent: [0, 0] });
    expect(getLevel('blind').showBpm).toBe(false);
    expect(getLevel('bigJumps').controls).toBe('both');
    expect(getLevel('master').timeLimitSeconds).toBe(30);
  });

  it('navigation helpers', () => {
    expect(nextLevel('tempo')?.id).toBe('phase');
    expect(nextLevel('master')).toBeNull();
    expect(() => getLevel('nope' as never)).toThrow();
  });
});

describe('pickLevelPair', () => {
  it('property: the chosen pair always satisfies the level rules', () => {
    fc.assert(
      fc.property(fc.constantFrom(...LEVELS), fc.integer({ min: 1, max: 1e6 }), (level, seed) => {
        const pair = pickLevelPair(level, LIBRARY, 10, mulberry32(seed));
        if (!pair) return;
        expect(levelPairMatches(level, pair.left, pair.right, 10)).toBe(true);
        expect(pair.left.id).not.toBe(pair.right.id);
      }),
      { numRuns: 500 },
    );
  });

  it('finds pairs for every level in a varied library', () => {
    for (const level of LEVELS) {
      expect(pickLevelPair(level, LIBRARY, 10, mulberry32(3)), level.id).not.toBeNull();
    }
  });

  it('phase level uses two different loops with exactly the same BPM', () => {
    const pair = pickLevelPair(getLevel('phase'), LIBRARY, 10, mulberry32(1))!;
    expect(pair.left.bpm).toBe(pair.right.bpm);
  });

  it('drum vs melody puts drums on deck 1 and the melody on deck 2', () => {
    const pair = pickLevelPair(getLevel('drumVsMelody'), LIBRARY, 10, mulberry32(1))!;
    expect(pair.left.category).toBe('drum');
    expect(pair.right.category).toBe('arpeggio');
  });

  it('deck-2-only levels never need more than deck 2 can reach', () => {
    const level = getLevel('tempoPhase');
    expect(levelPairMatches(level, t('x', 120), t('y', 125), 10)).toBe(true);
    // 5 % apart but deck 2 alone could reach it only with a ±4 % fader
    expect(levelPairMatches(level, t('x', 120), t('y', 125), 4)).toBe(false);
  });

  it('returns null when the library cannot serve the level', () => {
    expect(pickLevelPair(getLevel('phase'), [t('a', 120), t('c', 123)], 10)).toBeNull();
    expect(pickLevelPair(getLevel('drumVsMelody'), [t('a', 120), t('b', 122)], 10)).toBeNull();
  });

  it('start phase offset is inside the configured range', () => {
    fc.assert(
      fc.property(fc.constantFrom(...LEVELS), fc.integer({ min: 1, max: 1e6 }), (level, seed) => {
        const f = startPhaseFraction(level, mulberry32(seed));
        expect(f).toBeGreaterThanOrEqual(level.startPhaseOffset[0]);
        expect(f).toBeLessThanOrEqual(level.startPhaseOffset[1]);
      }),
    );
  });
});

describe('evaluateLevel', () => {
  const level = getLevel('tempoPhase'); // ★ 0.3/15 · ★★ 0.15/10 · ★★★ 0.08/5

  it('awards stars by the tightest thresholds met (boundaries inclusive)', () => {
    expect(evaluateLevel(level, stats(0.3, 15))).toMatchObject({ passed: true, stars: 1 });
    expect(evaluateLevel(level, stats(0.15, 10)).stars).toBe(2);
    expect(evaluateLevel(level, stats(0.08, 5)).stars).toBe(3);
    expect(evaluateLevel(level, stats(0.31, 1)).stars).toBe(0);
    expect(evaluateLevel(level, stats(0.01, 15.1)).stars).toBe(0);
  });

  it('reports each check against the pass threshold', () => {
    const result = evaluateLevel(level, stats(0.5, 4));
    expect(result.checks).toEqual([
      { id: 'bpm', value: 0.5, target: 0.3, ok: false },
      { id: 'phase', value: 4, target: 15, ok: true },
    ]);
  });

  it('tempo-only levels ignore the beat mismatch', () => {
    const result = evaluateLevel(getLevel('tempo'), stats(0.05, 90));
    expect(result).toMatchObject({ stars: 3 });
    expect(result.checks).toHaveLength(1);
  });

  it('property: better numbers never earn fewer stars', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...LEVELS),
        fc.double({ min: 0, max: 2, noNaN: true }),
        fc.double({ min: 0, max: 40, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (lvl, bpm, mismatch, k) => {
          const worse = evaluateLevel(lvl, stats(bpm, mismatch)).stars;
          const better = evaluateLevel(lvl, stats(bpm * k, mismatch * k)).stars;
          expect(better).toBeGreaterThanOrEqual(worse);
        },
      ),
      { numRuns: 1000 },
    );
  });
});

describe('diagnose: concrete advice', () => {
  const deck = (baseBpm: number, pitch: number, offsetSeconds: number): DeckTiming => ({
    baseBpm,
    pitch,
    offsetSeconds,
    beatOffsetSeconds: 0,
  });
  const level = getLevel('tempoPhase');

  it('property: tells to slow down a faster deck 2 and speed up a slower one, with the step count', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.95, max: 1.05, noNaN: true }), (pitch) => {
        const left = deck(120, 1, 0);
        const right = deck(120, pitch, 0);
        const s = computeMixStats(left, right);
        fc.pre(s.bpmDiffPercent > level.stars[0].bpmErrorPercent / 2);
        const hint = diagnose(level, left, right, s, 0.0005).find((h) => h.kind === 'tempo');
        expect(hint).toBeDefined();
        if (hint?.kind !== 'tempo') return;
        expect(hint.direction).toBe(pitch > 1 ? 'down' : 'up');
        expect(hint.bpmDifference).toBeCloseTo(Math.abs(120 * pitch - 120), 6);
        // following the advice lands within one step of the target
        const corrected = pitch + (hint.direction === 'up' ? 1 : -1) * hint.steps * 0.0005;
        expect(Math.abs(corrected - 1)).toBeLessThanOrEqual(0.0005 + 1e-9);
      }),
      { numRuns: 500 },
    );
  });

  it('property: tells which way to nudge deck 2 and by how much', () => {
    fc.assert(
      fc.property(fc.double({ min: -0.24, max: 0.24, noNaN: true }), (shift) => {
        const left = deck(120, 1, 1);
        const right = deck(120, 1, 1 + shift); // positive shift = deck 2 ahead (early)
        const s = computeMixStats(left, right);
        // advice is only given when the mismatch is above half the pass threshold
        fc.pre(s.totalMismatchPercent > level.stars[0].mismatchPercent! / 2);
        const hint = diagnose(level, left, right, s, 0.0005).find((h) => h.kind === 'phase');
        expect(hint).toBeDefined();
        if (hint?.kind !== 'phase') return;
        expect(hint.direction).toBe(shift > 0 ? 'back' : 'forward');
        expect(hint.milliseconds).toBe(Math.round(Math.abs(shift) * 1000));
      }),
      { numRuns: 500 },
    );
  });

  it('says "perfect" when everything is within half the pass threshold', () => {
    const left = deck(120, 1, 0);
    expect(diagnose(level, left, left, computeMixStats(left, left), 0.0005)).toEqual([
      { kind: 'perfect' },
    ]);
  });
});
