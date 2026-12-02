import { describe, expect, it } from 'vitest';
import { mulberry32 } from './random.ts';
import { createPairSelector } from './selection.ts';

const t = (id: string, bpm: number, category = 'drum') => ({ id, bpm, category });
const tracks = [t('a', 120), t('b', 125), t('c', 128), t('d', 131, 'arpeggio')];
const m = (id: string, leftTrackId: string, rightTrackId: string) => ({
  id,
  leftTrackId,
  rightTrackId,
});
const matchups = [m('m1', 'a', 'b'), m('m2', 'c', 'd'), m('m3', 'b', 'c')];

describe('createPairSelector', () => {
  it('sequence mode follows the admin order and loops', () => {
    const selector = createPairSelector({
      mode: 'sequence',
      tracks,
      matchups,
      pitchRangePercent: 10,
    });
    const ids = Array.from({ length: 5 }, () => selector.next()?.matchupId);
    expect(ids).toEqual(['m1', 'm2', 'm3', 'm1', 'm2']);
    expect(selector.matchupCount).toBe(3);
  });

  it('keeps the deck assignment of the matchup', () => {
    const selector = createPairSelector({
      mode: 'sequence',
      tracks,
      matchups,
      pitchRangePercent: 10,
    });
    const pair = selector.next()!;
    expect(pair.left.id).toBe('a');
    expect(pair.right.id).toBe('b');
  });

  it('random mode only uses curated matchups and never repeats one twice in a row', () => {
    const selector = createPairSelector({
      mode: 'random',
      tracks,
      matchups,
      pitchRangePercent: 10,
      rng: mulberry32(7),
    });
    let previous: string | null = null;
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const id = selector.next()!.matchupId!;
      expect(id).not.toBe(previous);
      seen.add(id);
      previous = id;
    }
    expect(seen).toEqual(new Set(['m1', 'm2', 'm3']));
  });

  it('random mode with a single matchup keeps returning it', () => {
    const selector = createPairSelector({
      mode: 'random',
      tracks,
      matchups: [matchups[0]!],
      pitchRangePercent: 10,
    });
    expect(selector.next()?.matchupId).toBe('m1');
    expect(selector.next()?.matchupId).toBe('m1');
  });

  it('falls back to random compatible library pairs when there are no matchups', () => {
    for (const mode of ['random', 'sequence', 'library'] as const) {
      const selector = createPairSelector({ mode, tracks, matchups: [], pitchRangePercent: 10 });
      const pair = selector.next()!;
      expect(pair.matchupId).toBeNull();
      expect(pair.left.id).not.toBe(pair.right.id);
      expect(pair.left.bpm).not.toBe(pair.right.bpm);
    }
  });

  it('library mode ignores curated matchups', () => {
    const selector = createPairSelector({
      mode: 'library',
      tracks,
      matchups,
      pitchRangePercent: 10,
    });
    expect(selector.matchupCount).toBe(0);
    expect(selector.next()?.matchupId).toBeNull();
  });

  it('skips matchups that reference unknown tracks or the same track twice', () => {
    const selector = createPairSelector({
      mode: 'sequence',
      tracks,
      matchups: [m('bad', 'a', 'zzz'), m('same', 'a', 'a'), m('ok', 'a', 'c')],
      pitchRangePercent: 10,
    });
    expect(selector.matchupCount).toBe(1);
    expect(selector.next()?.matchupId).toBe('ok');
  });

  it('skips curated matchups that cannot reach a common tempo', () => {
    const far = [...tracks, t('slow', 80), t('fast', 140)];
    const selector = createPairSelector({
      mode: 'sequence',
      tracks: far,
      matchups: [m('impossible', 'slow', 'fast'), m('ok', 'a', 'b')],
      pitchRangePercent: 10,
    });
    expect(selector.matchupCount).toBe(1);
    expect(selector.next()?.matchupId).toBe('ok');
  });

  it('returns null when nothing is playable', () => {
    const selector = createPairSelector({
      mode: 'random',
      tracks: [],
      matchups,
      pitchRangePercent: 10,
    });
    expect(selector.next()).toBeNull();
  });

  it('replacementFor returns a compatible track for the other deck', () => {
    const selector = createPairSelector({
      mode: 'random',
      tracks,
      matchups,
      pitchRangePercent: 10,
    });
    const replacement = selector.replacementFor(tracks[0]!);
    expect(replacement).not.toBeNull();
    expect(replacement!.id).not.toBe('a');
    expect(selector.replacementFor(t('x', 60))).toBeNull();
  });
});
