/**
 * Characterisation tests: the TypeScript engine must give the same results as the original
 * vanilla-JS game (copied verbatim into ./legacy), except for the bugs fixed on purpose.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import catalog from '../../../apps/api/data/catalog.json' with { type: 'json' };
import {
  buildBeatPairs,
  calculateBeatTimes,
  computeMixStats,
  cyrb53,
  findNearestValue,
  getBestMixBpm,
  mixableCandidates,
  mulberry32,
} from '../src/index.ts';
import * as legacyStats from './legacy/stats.legacy.js';
import * as legacyUtils from './legacy/utils.js';

interface LegacyLoop {
  file: string;
  bpm: number;
  category: string;
  title: string;
}
const loops = (catalog as LegacyLoop[]).map((l) => ({ ...l, id: l.file }));
const PITCH_RANGE = 10;

const rng = mulberry32(42);
const between = (min: number, max: number) => min + rng() * (max - min);

describe('legacy parity: loop library (js/loops.js)', () => {
  let library: {
    getMixableTrack(t: LegacyLoop): LegacyLoop;
    getBestMixBpm(a: LegacyLoop, b: LegacyLoop): number;
  };

  beforeAll(async () => {
    vi.stubGlobal('fetch', async () => ({ json: async () => catalog }));
    const { buildLoopLibrary } = await import('./legacy/loops.js');
    library = await buildLoopLibrary();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes the same best mix BPM for every kind of pair', () => {
    for (let i = 0; i < 500; i++) {
      const a = loops[Math.floor(rng() * loops.length)]!;
      const b = loops[Math.floor(rng() * loops.length)]!;
      expect(getBestMixBpm(a, b, PITCH_RANGE)).toBeCloseTo(library.getBestMixBpm(a, b), 10);
    }
  });

  it('offers the same mixable candidates (first and last of the filtered list)', () => {
    for (const current of loops.filter((_, i) => i % 7 === 0)) {
      const candidates = mixableCandidates(current, loops, PITCH_RANGE);
      if (candidates.length === 0) continue;
      vi.spyOn(Math, 'random').mockReturnValue(0);
      expect(library.getMixableTrack(current).file).toBe(candidates[0]!.file);
      vi.spyOn(Math, 'random').mockReturnValue(0.999999);
      expect(library.getMixableTrack(current).file).toBe(candidates.at(-1)!.file);
    }
  });
});

describe('legacy parity: training statistics (js/main.js)', () => {
  it('beat helpers return identical values', () => {
    for (let i = 0; i < 200; i++) {
      const bpm = between(80, 160);
      const offset = between(0, 0.8);
      expect(calculateBeatTimes(bpm, offset, 10)).toEqual(
        legacyStats.calculateBeatTimes(bpm, offset, 10),
      );
    }
    expect(findNearestValue([1, 2, 3], 2.4)).toBe(legacyStats.findNearestValue([1, 2, 3], 2.4));
    expect(findNearestValue([], 1)).toBe(legacyStats.findNearestValue([], 1));
  });

  it('beat pairs match (the sort comparator fix does not change results)', () => {
    for (let i = 0; i < 300; i++) {
      const left = calculateBeatTimes(between(80, 160), between(0, 0.7), 10);
      const right = calculateBeatTimes(between(80, 160), between(0, 0.7), 10);
      expect(buildBeatPairs(left, right)).toEqual(legacyStats.buildBeatPairs(left, right));
    }
  });

  it('full statistics match for random deck states', () => {
    for (let i = 0; i < 300; i++) {
      const leftLoop = loops[Math.floor(rng() * loops.length)]!;
      const rightLoop = loops[Math.floor(rng() * loops.length)]!;
      const left = { pitch: between(0.9, 1.1), offset: between(0, 8) };
      const right = { pitch: between(0.9, 1.1), offset: between(0, 8) };

      const expected = legacyStats.legacyUpdateStats({ leftLoop, rightLoop }, left, right);
      const actual = computeMixStats(
        { baseBpm: leftLoop.bpm, pitch: left.pitch, offsetSeconds: left.offset },
        { baseBpm: rightLoop.bpm, pitch: right.pitch, offsetSeconds: right.offset },
      );

      expect(actual.bpmDiff).toBeCloseTo(expected.bpmDiff, 10);
      expect(actual.bpmDiffPercent).toBeCloseTo(expected.bpmDiffPercent, 10);
      expect(actual.leftBeatTimes).toEqual(expected.leftBeatTimes);
      expect(actual.rightBeatTimes).toEqual(expected.rightBeatTimes);
      expect(actual.beatPairs).toEqual(expected.beatPairs);
      expect(actual.totalMismatchPercent).toBeCloseTo(expected.totalMismatchPercent, 10);
      expect(actual.maxTime).toBe(expected.maxTime);
    }
  });
});

describe('legacy parity: label randomness (js/player/utils.js)', () => {
  it('hash and PRNG are bit-identical', () => {
    for (const loop of loops.slice(0, 50)) {
      expect(cyrb53(loop.file)).toBe(legacyUtils.cyrb53(loop.file));
      const a = mulberry32(cyrb53(loop.file));
      const b = legacyUtils.mulberry32(legacyUtils.cyrb53(loop.file));
      for (let i = 0; i < 5; i++) expect(a()).toBe(b());
    }
  });
});
