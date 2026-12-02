import { describe, expect, it } from 'vitest';
import {
  ANALYSIS_WINDOW_SECONDS,
  buildBeatPairs,
  calculateBeatTimes,
  computeMixStats,
  findNearestValue,
} from './beats.ts';

describe('calculateBeatTimes', () => {
  it('spaces beats 60/bpm apart from the offset up to maxTime', () => {
    expect(calculateBeatTimes(120, 0.1, 2)).toEqual([0.1, 0.6, 1.1, 1.6]);
  });
  it('returns no beats for a stopped deck or invalid input', () => {
    expect(calculateBeatTimes(0, 0, 10)).toEqual([]);
    expect(calculateBeatTimes(-10, 0, 10)).toEqual([]);
    expect(calculateBeatTimes(120, Number.NaN, 10)).toEqual([]);
  });
});

describe('findNearestValue', () => {
  it('finds the closest value', () => {
    expect(findNearestValue([0, 1, 2], 1.4)).toBe(1);
    expect(findNearestValue([0, 1, 2], 1.6)).toBe(2);
    expect(findNearestValue([], 1)).toBeUndefined();
  });
});

describe('buildBeatPairs', () => {
  it('pairs every beat of the busier deck with the nearest of the other', () => {
    const pairs = buildBeatPairs([0, 1, 2], [0.1, 1.1, 2.1]);
    expect(pairs).toEqual([
      [0, 0.1],
      [1, 1.1],
      [2, 2.1],
    ]);
    // [2, 1.1] chains into [1, 1.1] at the window edge, so it is dropped
    expect(buildBeatPairs([0.1, 1.1], [0, 1, 2])).toEqual([
      [0, 0.1],
      [1, 1.1],
    ]);
  });

  it('drops contiguous edge pairs', () => {
    // first pair [0, 0.5] chains into the second pair which starts at 0.5
    const pairs = buildBeatPairs([0.5, 1.5], [0, 0.5, 1, 1.5, 2]);
    expect(pairs[0]).toEqual([0.5, 0.5]);
    expect(pairs.at(-1)).toEqual([1.5, 1.5]);
  });

  it('returns no pairs when one deck has no beats', () => {
    expect(buildBeatPairs([], [1, 2])).toEqual([]);
  });

  it('sorts pairs by their earliest beat', () => {
    const pairs = buildBeatPairs([0.2, 1.2, 2.2], [1, 0, 2]);
    const starts = pairs.map((p) => Math.min(...p));
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });
});

describe('computeMixStats', () => {
  const deck = (baseBpm: number, pitch: number, offsetSeconds: number, beatOffsetSeconds = 0) => ({
    baseBpm,
    pitch,
    offsetSeconds,
    beatOffsetSeconds,
  });

  it('a perfect mix has no mismatch and an infinite beat period', () => {
    const stats = computeMixStats(deck(120, 1, 0), deck(120, 1, 0));
    expect(stats.bpmDiff).toBe(0);
    expect(stats.totalMismatchPercent).toBe(0);
    expect(stats.beatPeriodSeconds).toBeNull();
    expect(stats.maxTime).toBe(ANALYSIS_WINDOW_SECONDS);
  });

  it('matched tempo but half a beat apart gives maximal mismatch per beat', () => {
    const stats = computeMixStats(deck(120, 1, 0), deck(120, 1, 0.25));
    expect(stats.bpmDiff).toBe(0);
    expect(stats.totalMismatchPercent).toBeGreaterThan(20);
  });

  it('pitched decks are compared at their playing tempo', () => {
    const stats = computeMixStats(deck(100, 1.1, 0), deck(110, 1, 0));
    expect(stats.leftBpm).toBeCloseTo(110);
    expect(stats.bpmDiff).toBeCloseTo(0);
  });

  it('reports bpm difference, error % and drift period', () => {
    const stats = computeMixStats(deck(120, 1, 0), deck(126, 1, 0));
    expect(stats.bpmDiff).toBeCloseTo(6);
    expect(stats.bpmDiffPercent).toBeCloseTo((100 * 6) / 123);
    expect(stats.beatPeriodSeconds).toBeCloseTo(10);
  });

  it('respects the first-downbeat offset of each track', () => {
    const aligned = computeMixStats(deck(120, 1, 0.2, 0.2), deck(120, 1, 0, 0));
    expect(aligned.totalMismatchPercent).toBeCloseTo(0);
    const misaligned = computeMixStats(deck(120, 1, 0.2, 0), deck(120, 1, 0, 0));
    expect(misaligned.totalMismatchPercent).toBeGreaterThan(10);
  });

  it('handles stopped decks without NaN', () => {
    const stats = computeMixStats(deck(120, 0, 0), deck(120, 0, 0));
    expect(stats.bpmDiffPercent).toBe(0);
    expect(stats.leftBeatTimes).toEqual([]);
    expect(stats.totalMismatchPercent).toBe(0);
    const oneStopped = computeMixStats(deck(120, 0, 0), deck(120, 1, 0));
    expect(oneStopped.bpmDiffPercent).toBeCloseTo(200);
    expect(oneStopped.beatPairs).toEqual([]);
  });
});
