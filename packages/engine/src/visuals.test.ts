import { describe, expect, it } from 'vitest';
import { buildLabelDesign, polarToCartesian } from './label.ts';
import { choice, cyrb53, mulberry32, shuffle, toRange } from './random.ts';
import { STROBE_ROWS, buildStrobeDots, getStrobeDotCount, roundRefreshRate } from './strobe.ts';

describe('random helpers', () => {
  it('choice handles empty arrays and uses the rng', () => {
    expect(choice([], () => 0.5)).toBeUndefined();
    expect(choice(['a', 'b', 'c'], () => 0.99)).toBe('c');
    expect(choice(['a', 'b'])).toMatch(/a|b/);
  });
  it('shuffle keeps all items and does not mutate', () => {
    const items = [1, 2, 3, 4, 5];
    const shuffled = shuffle(items, mulberry32(1));
    expect([...shuffled].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });
  it('hash and prng are deterministic', () => {
    expect(cyrb53('abc')).toBe(cyrb53('abc'));
    expect(cyrb53('abc')).not.toBe(cyrb53('abd'));
    const a = mulberry32(5);
    const b = mulberry32(5);
    expect(a()).toBe(b());
    expect(toRange(0.5, 10, 20)).toBe(15);
  });
});

describe('record label', () => {
  it('is deterministic per seed and differs between seeds', () => {
    expect(buildLabelDesign('track-1')).toEqual(buildLabelDesign('track-1'));
    expect(buildLabelDesign('track-1')).not.toEqual(buildLabelDesign('track-2'));
  });
  it('has 3 to 8 arcs and a hue in range', () => {
    for (let i = 0; i < 50; i++) {
      const label = buildLabelDesign(`seed-${i}`);
      expect(label.arcs.length).toBeGreaterThanOrEqual(3);
      expect(label.arcs.length).toBeLessThanOrEqual(8);
      expect(label.hue).toBeGreaterThanOrEqual(0);
      expect(label.hue).toBeLessThan(360);
      for (const arc of label.arcs) expect(arc.d).toMatch(/^M [\d.-]+ [\d.-]+ A /);
    }
  });
  it('polarToCartesian puts 0° at the top', () => {
    const p = polarToCartesian(50, 50, 10, 0);
    expect(p.x).toBeCloseTo(50);
    expect(p.y).toBeCloseTo(40);
  });
});

describe('strobe dots', () => {
  it('computes dots so the 0% row looks still at the display refresh rate', () => {
    // 33⅓ rpm = 0.5555 rev/s → 60 Hz / 0.5555 = 108 dots
    expect(getStrobeDotCount(60, 1, 100 / 3)).toBe(108);
    expect(getStrobeDotCount(120, 1, 100 / 3)).toBe(216);
  });
  it('builds every row inside the view box', () => {
    const dots = buildStrobeDots(60, 100 / 3);
    const expected = STROBE_ROWS.reduce(
      (n, row) => n + getStrobeDotCount(60, row.stationaryAt, 100 / 3),
      0,
    );
    expect(dots).toHaveLength(expected);
    for (const dot of dots) {
      expect(dot.cx).toBeGreaterThanOrEqual(0);
      expect(dot.cx).toBeLessThanOrEqual(100);
    }
  });
  it('rounds measured frame rates', () => {
    expect(roundRefreshRate(100, 1.66)).toBe(60);
    expect(roundRefreshRate(100, 0.69)).toBe(140);
    expect(roundRefreshRate(100, 0)).toBe(60);
  });
});
