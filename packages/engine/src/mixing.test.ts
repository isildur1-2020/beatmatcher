import { describe, expect, it } from 'vitest';
import {
  analyseCompatibility,
  categoryMixable,
  getAutoMatchPitches,
  getBestMixBpm,
  getBpmRange,
  getMixablePair,
  getMixableTrack,
  isMixable,
  mixableCandidates,
  pitchMixable,
} from './mixing.ts';
import { mulberry32 } from './random.ts';

const t = (id: string, bpm: number, category = 'drum') => ({ id, bpm, category });

describe('getBpmRange', () => {
  it('spans ±pitch range around the bpm', () => {
    const [min, max] = getBpmRange(120, 10);
    expect(min).toBeCloseTo(108);
    expect(max).toBeCloseTo(132);
  });
});

describe('pitchMixable', () => {
  it('accepts overlapping ranges', () => {
    expect(pitchMixable(t('a', 120), t('b', 140), 10)).toBe(true);
  });
  it('rejects ranges that only touch or do not overlap', () => {
    // ±50%: 100 → 50..150 and 300 → 150..450 only touch at 150
    expect(pitchMixable(t('a', 100), t('b', 300), 50)).toBe(false);
    expect(pitchMixable(t('a', 100), t('b', 125), 10)).toBe(false);
    expect(pitchMixable(t('a', 90), t('b', 150), 10)).toBe(false);
  });
  it('depends on the configured range', () => {
    expect(pitchMixable(t('a', 90), t('b', 150), 30)).toBe(true);
  });
});

describe('categoryMixable', () => {
  it('needs at least one drum loop (case-insensitive)', () => {
    expect(categoryMixable(t('a', 1, 'drum'), t('b', 1, 'arpeggio'))).toBe(true);
    expect(categoryMixable(t('a', 1, 'Arpeggio'), t('b', 1, 'Drum'))).toBe(true);
    expect(categoryMixable(t('a', 1, 'arpeggio'), t('b', 1, 'arpeggio'))).toBe(false);
  });
});

describe('isMixable', () => {
  it('rejects the same track on both decks', () => {
    const a = t('a', 120);
    expect(isMixable(a, a, 10)).toBe(false);
    expect(isMixable(a, t('b', 125), 10)).toBe(true);
  });
});

describe('mixableCandidates / getMixableTrack', () => {
  const library = [t('a', 120), t('b', 120), t('c', 126), t('d', 150), t('e', 124, 'arpeggio')];

  it('excludes itself, equal tempo and unmixable tracks', () => {
    expect(mixableCandidates(library[0]!, library, 10).map((x) => x.id)).toEqual(['c', 'e']);
  });

  it('returns null instead of crashing when nothing mixes', () => {
    expect(getMixableTrack(t('x', 60), library, 10)).toBeNull();
  });

  it('picks with the given rng', () => {
    expect(getMixableTrack(library[0]!, library, 10, () => 0)?.id).toBe('c');
    expect(getMixableTrack(library[0]!, library, 10, () => 0.99)?.id).toBe('e');
  });
});

describe('getMixablePair', () => {
  it('finds a valid pair', () => {
    const library = [t('a', 120), t('b', 128), t('c', 60, 'arpeggio')];
    for (let seed = 0; seed < 20; seed++) {
      const pair = getMixablePair(library, 10, mulberry32(seed));
      expect(pair).not.toBeNull();
      const [x, y] = pair!;
      expect(isMixable(x, y, 10)).toBe(true);
      expect(x.bpm).not.toBe(y.bpm);
    }
  });

  it('returns null for an unusable library', () => {
    expect(getMixablePair([], 10)).toBeNull();
    expect(getMixablePair([t('a', 100, 'arpeggio'), t('b', 102, 'arpeggio')], 10)).toBeNull();
  });
});

describe('getBestMixBpm / getAutoMatchPitches', () => {
  it('is symmetric and lies inside both ranges', () => {
    const a = t('a', 110);
    const b = t('b', 130);
    const bpm = getBestMixBpm(a, b, 10);
    expect(getBestMixBpm(b, a, 10)).toBe(bpm);
    expect(bpm).toBeCloseTo((121 + 117) / 2);
  });

  it('equal tempos keep pitch at 0%', () => {
    const p = getAutoMatchPitches(t('a', 128), t('b', 128), 10);
    expect(p.left).toBeCloseTo(1);
    expect(p.right).toBeCloseTo(1);
  });

  it('pitches make both decks play at the same bpm within the fader range', () => {
    const left = t('a', 98);
    const right = t('b', 115);
    const p = getAutoMatchPitches(left, right, 10);
    expect(left.bpm * p.left).toBeCloseTo(right.bpm * p.right);
    expect(Math.abs(p.left - 1)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(p.right - 1)).toBeLessThanOrEqual(0.1);
  });
});

describe('analyseCompatibility', () => {
  it('reports target tempo and fader positions for a good matchup', () => {
    const c = analyseCompatibility(t('a', 120), t('b', 126, 'arpeggio'), 10);
    expect(c.mixable).toBe(true);
    // overlap is 113.4..132 → middle 122.7
    expect(c.bestMixBpm).toBeCloseTo(122.7);
    expect(c.leftPitchPercent).toBeCloseTo(2.25);
    expect(c.rightPitchPercent).toBeCloseTo(-2.619, 3);
    expect(c.bpmDiffPercent).toBeCloseTo(4.878, 2);
  });

  it('explains why a matchup does not work', () => {
    const tooFar = analyseCompatibility(t('a', 90), t('b', 150), 10);
    expect(tooFar).toMatchObject({ mixable: false, pitchCompatible: false, bestMixBpm: null });

    const noDrums = analyseCompatibility(t('a', 120, 'arpeggio'), t('b', 121, 'arpeggio'), 10);
    expect(noDrums).toMatchObject({ mixable: false, categoryCompatible: false });

    const same = t('a', 120);
    expect(analyseCompatibility(same, same, 10)).toMatchObject({ mixable: false, sameTrack: true });
  });

  it('handles zero tempo without NaN', () => {
    expect(analyseCompatibility(t('a', 0), t('b', 0), 10).bpmDiffPercent).toBe(0);
  });
});
