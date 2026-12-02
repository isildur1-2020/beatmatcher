import { describe, expect, it } from 'vitest';
import {
  angleAround,
  angleDelta,
  clamp,
  clampPitch,
  fractionFromPitch,
  knobRotation,
  pitchFromFraction,
  pitchToPercent,
  rpmFromRotation,
  stepToward,
  volumeFromDrag,
} from './controls.ts';

describe('clamp / stepToward', () => {
  it('clamps', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });
  it('steps without overshooting in both directions', () => {
    expect(stepToward(0, 10, 3)).toBe(3);
    expect(stepToward(9, 10, 3)).toBe(10);
    expect(stepToward(10, 0, 3)).toBe(7);
    expect(stepToward(1, 0, 3)).toBe(0);
    expect(stepToward(4, 4, 3)).toBe(4);
  });
});

describe('pitch fader', () => {
  it('top is slowest, bottom is fastest, centre is 0%', () => {
    expect(pitchFromFraction(0, 10)).toBeCloseTo(0.9);
    expect(pitchFromFraction(0.5, 10)).toBeCloseTo(1);
    expect(pitchFromFraction(1, 10)).toBeCloseTo(1.1);
    expect(pitchFromFraction(2, 10)).toBeCloseTo(1.1);
  });
  it('round-trips', () => {
    for (const f of [0, 0.25, 0.5, 0.8, 1]) {
      expect(fractionFromPitch(pitchFromFraction(f, 8), 8)).toBeCloseTo(f);
    }
    expect(fractionFromPitch(2, 10)).toBe(1);
  });
  it('clamps and converts to percent', () => {
    expect(clampPitch(1.2, 10)).toBeCloseTo(1.1);
    expect(pitchToPercent(1.034)).toBeCloseTo(3.4);
  });
});

describe('volume knob', () => {
  it('is relative to the starting volume (no jump on grab)', () => {
    expect(volumeFromDrag(0.8, 0)).toBe(0.8);
    expect(volumeFromDrag(0.5, 90)).toBe(1);
    expect(volumeFromDrag(0.5, -45)).toBeCloseTo(0.25);
    expect(volumeFromDrag(0.1, -500)).toBe(0);
  });
  it('maps to a 270° sweep', () => {
    expect(knobRotation(0)).toBe(-135);
    expect(knobRotation(0.5)).toBe(0);
    expect(knobRotation(1)).toBe(135);
  });
});

describe('scratch geometry', () => {
  it('measures the angle around the centre', () => {
    expect(angleAround(10, 0, 0, 0)).toBeCloseTo(0);
    expect(angleAround(0, 10, 0, 0)).toBeCloseTo(90);
    expect(angleAround(-10, 0, 0, 0)).toBeCloseTo(180);
    expect(angleAround(0, -10, 0, 0)).toBeCloseTo(270);
  });
  it('wraps across 0° in both directions (fixes legacy reverse-scratch bug)', () => {
    expect(angleDelta(359, 1)).toBeCloseTo(2);
    expect(angleDelta(1, 359)).toBeCloseTo(-2);
    expect(angleDelta(10, 40)).toBeCloseTo(30);
    expect(angleDelta(0, 180)).toBeCloseTo(180);
  });
  it('converts angular speed to RPM', () => {
    expect(rpmFromRotation(360, 1000)).toBeCloseTo(60);
    expect(rpmFromRotation(-200, 1000)).toBeCloseTo(-33.333, 2);
    expect(rpmFromRotation(10, 0)).toBe(0);
  });
});
