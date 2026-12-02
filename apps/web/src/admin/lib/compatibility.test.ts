import { describe, expect, it } from 'vitest';
import { adminTrack } from '../../../test/fixtures.ts';
import {
  checkPair,
  compatibilityReasons,
  formatRange,
  formatSignedPercent,
  isTrackPlayable,
} from './compatibility.ts';

const drums120 = adminTrack({ bpm: 120 });
const drums126 = adminTrack({ bpm: 126 });
const drums170 = adminTrack({ bpm: 170 });
const arp124 = adminTrack({ bpm: 124, category: 'arpeggio' });
const arp122 = adminTrack({ bpm: 122, category: 'arpeggio' });

describe('pair compatibility', () => {
  it('accepts pairs with a drum loop and overlapping pitch ranges', () => {
    const check = checkPair(drums120, drums126, 10);
    expect(check.compat.mixable).toBe(true);
    expect(check.reasons).toEqual([]);
    expect(check.inactive).toBe(false);
    expect(check.compat.bestMixBpm).toBeCloseTo(122.7);
  });

  it('explains why a pair cannot be mixed', () => {
    expect(checkPair(drums120, drums170, 10).reasons).toEqual(['admin.compat.reason.pitch']);
    expect(checkPair(arp124, arp122, 10).reasons).toEqual(['admin.compat.reason.category']);
    expect(checkPair(drums120, drums120, 10).reasons).toEqual(['admin.compat.reason.same']);
    expect(checkPair(drums120, drums170, 50).reasons).toEqual([]);
    expect(
      compatibilityReasons({ ...checkPair(arp124, arp122, 10).compat, pitchCompatible: false }),
    ).toEqual(['admin.compat.reason.category', 'admin.compat.reason.pitch']);
  });

  it('flags pairs the game would skip', () => {
    expect(isTrackPlayable(drums120)).toBe(true);
    expect(isTrackPlayable({ ...drums120, enabled: false })).toBe(false);
    expect(isTrackPlayable({ ...drums120, available: false })).toBe(false);
    expect(checkPair(drums120, { ...drums126, available: false }, 10).inactive).toBe(true);
  });
});

describe('number formatting', () => {
  it('formats signed percentages with a real minus sign', () => {
    expect(formatSignedPercent(2.2499999999999964, 'en')).toBe('+2.3');
    expect(formatSignedPercent(-2.619, 'en')).toBe('−2.6');
    expect(formatSignedPercent(0.01, 'en')).toBe('0.0');
    expect(formatSignedPercent(-1.25, 'fr')).toBe('−1,3');
  });

  it('formats pitch ranges without useless decimals', () => {
    expect(formatRange(10, 'en')).toBe('10');
    expect(formatRange(7.5, 'es')).toBe('7,5');
  });
});
