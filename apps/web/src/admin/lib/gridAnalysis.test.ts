import { describe, expect, it } from 'vitest';
import { adminTrack } from '../../../test/fixtures.ts';
import { analysis } from '../test-utils/analysis.ts';
import { formatBpm } from './format.ts';
import { canMarkVerified, countGridStatuses, planGridUpdate, roundBpm } from './gridAnalysis.ts';

const track = (overrides = {}) =>
  adminTrack({ bpm: 120, beatOffsetMs: 0, gridStatus: 'unchecked', ...overrides });

describe('planGridUpdate', () => {
  it('only records the status when the audio confirms the grid', () => {
    expect(planGridUpdate(track(), analysis('verified', 120, 0))).toEqual({
      status: 'verified',
      update: { gridStatus: 'verified' },
      bpm: 120,
      beatOffsetMs: 0,
    });
  });

  it('sends nothing when the track is already up to date', () => {
    const plan = planGridUpdate(
      track({ gridStatus: 'verified' }),
      analysis('verified', 120, 0.0004),
    );
    expect(plan.update).toBeNull();
  });

  it('applies a corrected tempo and first downbeat (rounded to the millisecond)', () => {
    const plan = planGridUpdate(
      track({ bpm: 137, beatOffsetMs: 3 }),
      analysis('corrected', 136.99100000002, 0.0124),
    );
    expect(plan).toEqual({
      status: 'corrected',
      update: { bpm: 136.991, beatOffsetMs: 12, gridStatus: 'corrected' },
      bpm: 136.991,
      beatOffsetMs: 12,
    });
  });

  it('only sends the fields that differ', () => {
    const plan = planGridUpdate(
      track({ bpm: 128, beatOffsetMs: 40, gridStatus: 'corrected' }),
      analysis('corrected', 128, 0.025),
    );
    expect(plan.update).toEqual({ beatOffsetMs: 25 });
  });

  it('leaves tempo and offset alone for doubtful results', () => {
    const plan = planGridUpdate(
      track({ bpm: 120, beatOffsetMs: 7, gridStatus: 'verified' }),
      analysis('doubtful', 97.3, 0.5),
    );
    expect(plan).toEqual({
      status: 'doubtful',
      update: { gridStatus: 'doubtful' },
      bpm: 120,
      beatOffsetMs: 7,
    });
    expect(
      planGridUpdate(track({ gridStatus: 'doubtful' }), analysis('doubtful', 90)).update,
    ).toBeNull();
  });

  it('treats implausible values as doubtful instead of sending them', () => {
    expect(planGridUpdate(track(), analysis('corrected', 400, 0)).update).toEqual({
      gridStatus: 'doubtful',
    });
    expect(planGridUpdate(track(), analysis('corrected', 120, 12)).status).toBe('doubtful');
  });
});

describe('grid helpers', () => {
  it('rounds BPMs to three decimals', () => {
    expect(roundBpm(136.99100000002)).toBe(136.991);
    expect(roundBpm(120)).toBe(120);
  });

  it('offers "mark as verified" for doubtful tracks and hand-edited unchecked ones', () => {
    expect(canMarkVerified('doubtful', false)).toBe(true);
    expect(canMarkVerified('unchecked', false)).toBe(false);
    expect(canMarkVerified('unchecked', true)).toBe(true);
    expect(canMarkVerified('verified', true)).toBe(false);
    expect(canMarkVerified('corrected', true)).toBe(false);
  });

  it('counts tracks per grid status', () => {
    const tracks = (['doubtful', 'doubtful', 'verified', 'unchecked'] as const).map((gridStatus) =>
      track({ gridStatus }),
    );
    expect(countGridStatuses(tracks)).toEqual({
      unchecked: 1,
      verified: 1,
      corrected: 0,
      doubtful: 2,
    });
  });

  it('formats fractional BPMs without losing precision', () => {
    expect(formatBpm(120, 'en')).toBe('120.0');
    expect(formatBpm(136.991, 'en')).toBe('136.991');
    expect(formatBpm(124.5, 'fr')).toBe('124,5');
  });
});
