import { describe, expect, it } from 'vitest';
import {
  BEND,
  bendAmount,
  DEFAULT_DECK_CONFIG,
  DeckPhysics,
  MAX_TICK_SECONDS,
  SCRATCH_IDLE_SECONDS,
} from './physics.ts';

const BASE = DEFAULT_DECK_CONFIG.baseRpm;
const FRAME = 1 / 60;

function run(deck: DeckPhysics, seconds: number) {
  for (let t = 0; t < seconds - 1e-9; t += FRAME) deck.tick(FRAME);
}

function spinning() {
  const deck = new DeckPhysics();
  deck.setPower(true);
  deck.setMotor(true);
  run(deck, 1);
  return deck;
}

describe('DeckPhysics: power and motor', () => {
  it('starts stopped', () => {
    const deck = new DeckPhysics();
    expect(deck.platterRpm).toBe(0);
    expect(deck.playbackRate).toBe(0);
  });

  it('start/stop is ignored while the power is off', () => {
    const deck = new DeckPhysics();
    expect(deck.setMotor(true)).toBe(false);
    run(deck, 1);
    expect(deck.platterRpm).toBe(0);
  });

  it('motor reaches 33⅓ RPM in about a third of a second', () => {
    const deck = new DeckPhysics();
    deck.setPower(true);
    deck.toggleMotor();
    run(deck, 0.2);
    expect(deck.platterRpm).toBeGreaterThan(15);
    expect(deck.platterRpm).toBeLessThan(BASE);
    run(deck, 0.2);
    expect(deck.platterRpm).toBe(BASE);
    expect(deck.recordRpm).toBe(BASE);
    expect(deck.playbackRate).toBe(1);
  });

  it('stopping the motor brakes quickly', () => {
    const deck = spinning();
    deck.toggleMotor();
    run(deck, 0.4);
    expect(deck.platterRpm).toBe(0);
  });

  it('switching the power off lets the platter spin down slowly', () => {
    const deck = spinning();
    deck.togglePower();
    expect(deck.powerOn).toBe(false);
    expect(deck.motorOn).toBe(false);
    run(deck, 1);
    expect(deck.platterRpm).toBeGreaterThan(20);
    run(deck, 3);
    expect(deck.platterRpm).toBe(0);
  });
});

describe('DeckPhysics: pitch', () => {
  it('changes speed instantly while spinning', () => {
    const deck = spinning();
    deck.setSliderPitch(1.05);
    expect(deck.platterRpm).toBeCloseTo(BASE * 1.05);
    deck.tick(FRAME);
    expect(deck.playbackRate).toBeCloseTo(1.05);
    expect(deck.pitch).toBeCloseTo(1.05);
  });

  it('is clamped to the pitch range', () => {
    const deck = new DeckPhysics({ pitchRangePercent: 8 });
    deck.setSliderPitch(1.5);
    expect(deck.sliderPitch).toBeCloseTo(1.08);
    deck.setSliderPitch(0.5);
    expect(deck.sliderPitch).toBeCloseTo(0.92);
  });

  it('remembers the slider while stopped and uses it on start (fixes legacy bug)', () => {
    const deck = new DeckPhysics();
    deck.setPower(true);
    deck.setSliderPitch(0.95);
    deck.setMotor(true);
    run(deck, 1);
    expect(deck.platterRpm).toBeCloseTo(BASE * 0.95);
  });

  it('retargets while the motor is still ramping up', () => {
    const deck = new DeckPhysics();
    deck.setPower(true);
    deck.setMotor(true);
    deck.tick(FRAME);
    deck.setSliderPitch(1.1);
    expect(deck.platterRpm).toBeLessThan(BASE);
    run(deck, 1);
    expect(deck.platterRpm).toBeCloseTo(BASE * 1.1);
  });

  it('nudges by small amounts', () => {
    const deck = spinning();
    deck.nudgePitch(0.0005);
    expect(deck.sliderPitch).toBeCloseTo(1.0005);
    deck.nudgePitch(-0.001);
    expect(deck.sliderPitch).toBeCloseTo(0.9995);
  });

  it('setConfig re-clamps the slider to a narrower range', () => {
    const deck = new DeckPhysics();
    deck.setSliderPitch(1.1);
    deck.setConfig({ pitchRangePercent: 6 });
    expect(deck.sliderPitch).toBeCloseTo(1.06);
  });
});

describe('DeckPhysics: hand on the record', () => {
  it('holding stops the record but not the platter', () => {
    const deck = spinning();
    deck.hold();
    deck.tick(FRAME);
    expect(deck.recordRpm).toBe(0);
    expect(deck.platterRpm).toBe(BASE);
  });

  it('scratch sets the record speed (backwards too) only while holding', () => {
    const deck = spinning();
    deck.scratch(-50);
    deck.tick(FRAME);
    expect(deck.recordRpm).toBe(BASE);
    deck.hold();
    deck.scratch(-50);
    deck.tick(FRAME);
    expect(deck.recordRpm).toBe(-50);
    expect(deck.playbackRate).toBeCloseTo(-1.5);
  });

  it('stops when the hand stops moving (fixes legacy stuck scratch)', () => {
    const deck = spinning();
    deck.hold();
    deck.scratch(40);
    run(deck, SCRATCH_IDLE_SECONDS + 2 * FRAME);
    expect(deck.recordRpm).toBe(0);
  });

  it('catches up with the platter quickly after release', () => {
    const deck = spinning();
    deck.hold();
    deck.tick(FRAME);
    deck.release();
    deck.tick(FRAME);
    expect(deck.recordRpm).toBeGreaterThan(10);
    run(deck, 0.1);
    expect(deck.recordRpm).toBe(BASE);
  });
});

describe('DeckPhysics: bend (keyboard nudge)', () => {
  it('is progressive: gentle at first, stronger while held, capped', () => {
    expect(bendAmount(0)).toBe(BEND.base);
    expect(bendAmount(0.5)).toBeCloseTo(BEND.base + BEND.rampPerSecond * 0.5);
    expect(bendAmount(100)).toBe(BEND.max);
    expect(bendAmount(-1)).toBe(BEND.base);
  });

  it('temporarily speeds up or slows down the record, then returns exactly', () => {
    const deck = spinning();
    deck.setBend(1);
    deck.tick(FRAME);
    expect(deck.recordRpm).toBeGreaterThan(BASE);
    run(deck, 0.5);
    expect(deck.bendFactor).toBeCloseTo(bendAmount(0.5 + FRAME), 3);
    expect(deck.recordRpm).toBeCloseTo(BASE * (1 + deck.bendFactor));
    deck.setBend(-1);
    expect(deck.bendFactor).toBeCloseTo(-BEND.base);
    run(deck, 0.1);
    expect(deck.recordRpm).toBeLessThan(BASE);
    deck.setBend(0);
    expect(deck.bendFactor).toBe(0);
    run(deck, 0.1);
    expect(deck.recordRpm).toBe(BASE);
    expect(deck.platterRpm).toBe(BASE);
  });
});

describe('DeckPhysics: rotation and time steps', () => {
  it('integrates rotation angles', () => {
    const deck = spinning();
    const before = deck.recordAngle;
    deck.tick(0.09); // 33⅓ rpm → 200°/s → 18°
    expect((deck.recordAngle - before + 360) % 360).toBeCloseTo(18);
    expect(deck.platterAngle).toBeGreaterThanOrEqual(0);
    expect(deck.platterAngle).toBeLessThan(360);
  });

  it('clamps huge time steps and ignores zero/negative ones', () => {
    const deck = new DeckPhysics();
    deck.setPower(true);
    deck.setMotor(true);
    deck.tick(10);
    expect(deck.platterRpm).toBeCloseTo(
      (1 / DEFAULT_DECK_CONFIG.platterInertia) * MAX_TICK_SECONDS,
    );
    const rpm = deck.platterRpm;
    deck.tick(0);
    deck.tick(-1);
    expect(deck.platterRpm).toBe(rpm);
  });

  it('reset recentres the slider and releases the record', () => {
    const deck = spinning();
    deck.setSliderPitch(1.07);
    deck.hold();
    deck.setBend(1);
    deck.reset();
    expect(deck.sliderPitch).toBe(1);
    expect(deck.holding).toBe(false);
    expect(deck.bend).toBe(0);
    run(deck, 1);
    expect(deck.platterRpm).toBeCloseTo(BASE);
  });
});
