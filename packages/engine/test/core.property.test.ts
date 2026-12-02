/**
 * Property-based tests of the essential part of the game: reaching the SAME tempo with the pitch
 * and putting the beats in the SAME place. Thousands of random cases each run.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  BEND,
  DeckPhysics,
  bendAmount,
  computeMixStats,
  getAutoMatchPitches,
  getBpmRange,
  loopRegion,
  phaseCorrection,
  phaseLagSeconds,
  pitchMixable,
  quantizePitch,
  timeSinceBeat,
  wrapIntoRegion,
} from '../src/index.ts';

const RUNS = { numRuns: 2000 };
const bpmArb = fc.double({ min: 60, max: 200, noNaN: true });
const rangeArb = fc.integer({ min: 4, max: 50 });
const FINE = 0.0005;

const track = (id: string, bpm: number) => ({ id, bpm, category: 'drum' });

describe('tempo: auto match gives exactly the same BPM', () => {
  it('for every mixable pair, both decks end at the same tempo inside the fader range', () => {
    fc.assert(
      fc.property(bpmArb, bpmArb, rangeArb, (a, b, range) => {
        const left = track('l', a);
        const right = track('r', b);
        fc.pre(pitchMixable(left, right, range));
        const p = getAutoMatchPitches(left, right, range);
        const leftBpm = a * p.left;
        const rightBpm = b * p.right;
        expect(Math.abs(leftBpm - rightBpm) / leftBpm).toBeLessThan(1e-12);
        expect(Math.abs(p.left - 1) * 100).toBeLessThanOrEqual(range + 1e-9);
        expect(Math.abs(p.right - 1) * 100).toBeLessThanOrEqual(range + 1e-9);
        // the target tempo is reachable by both
        const [lMin, lMax] = getBpmRange(a, range);
        expect(leftBpm).toBeGreaterThanOrEqual(lMin - 1e-9);
        expect(leftBpm).toBeLessThanOrEqual(lMax + 1e-9);
      }),
      RUNS,
    );
  });

  it('the decks really play at that tempo once the motor settles (physics → playback rate)', () => {
    fc.assert(
      fc.property(bpmArb, bpmArb, (a, b) => {
        const left = track('l', a);
        const right = track('r', b);
        fc.pre(pitchMixable(left, right, 10));
        const p = getAutoMatchPitches(left, right, 10);
        const decks = [new DeckPhysics(), new DeckPhysics()];
        for (const d of decks) {
          d.setPower(true);
          d.setMotor(true);
        }
        decks[0]!.setSliderPitch(p.left);
        decks[1]!.setSliderPitch(p.right);
        for (let i = 0; i < 60; i++) for (const d of decks) d.tick(1 / 60);
        const playedLeft = a * decks[0]!.playbackRate;
        const playedRight = b * decks[1]!.playbackRate;
        expect(Math.abs(playedLeft - playedRight) / playedLeft).toBeLessThan(2e-9);
        expect(Math.abs(decks[0]!.playbackRate - decks[0]!.sliderPitch)).toBeLessThan(1e-15);
      }),
      { numRuns: 500 },
    );
  });
});

describe('tempo: pitch steps by ear (W / S) are exact and reversible', () => {
  it('any sequence of steps followed by its inverse returns to the exact same pitch', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.95, max: 1.05, noNaN: true }),
        fc.array(fc.constantFrom(FINE, -FINE, 10 * FINE, -10 * FINE), { maxLength: 200 }),
        (start, steps) => {
          const deck = new DeckPhysics({ pitchRangePercent: 50 });
          deck.setPower(true);
          deck.setMotor(true);
          deck.setSliderPitch(start);
          const initial = deck.sliderPitch;
          for (const s of steps) deck.nudgePitch(s);
          for (const s of [...steps].reverse()) deck.nudgePitch(-s);
          expect(deck.sliderPitch).toBe(initial);
        },
      ),
      RUNS,
    );
  });

  it('n presses of W raise the BPM by exactly n fine steps', () => {
    fc.assert(
      fc.property(bpmArb, fc.integer({ min: 1, max: 150 }), (bpm, n) => {
        const deck = new DeckPhysics();
        for (let i = 0; i < n; i++) deck.nudgePitch(FINE);
        expect(deck.sliderPitch).toBe(quantizePitch(1 + n * FINE));
        expect(Math.abs(bpm * deck.sliderPitch - bpm * (1 + n * FINE))).toBeLessThan(1e-7);
      }),
      RUNS,
    );
  });

  it('pitch snapping never moves a value by more than 5e-10', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.5, max: 1.5, noNaN: true }), (p) => {
        expect(Math.abs(quantizePitch(p) - p)).toBeLessThanOrEqual(5e-10);
      }),
      RUNS,
    );
  });
});

describe('phase: measuring and correcting the position of the beats', () => {
  const timing = fc.record({
    baseBpm: bpmArb,
    pitch: fc.double({ min: 0.9, max: 1.1, noNaN: true }),
    offsetSeconds: fc.double({ min: 0, max: 30, noNaN: true }),
    beatOffsetSeconds: fc.double({ min: 0, max: 0.4, noNaN: true }),
  });

  it('the lag is always within half a beat', () => {
    fc.assert(
      fc.property(timing, timing, (left, right) => {
        const lag = phaseLagSeconds(left, right);
        const half = 30 / (right.baseBpm * right.pitch);
        expect(lag).toBeGreaterThan(-half - 1e-9);
        expect(lag).toBeLessThanOrEqual(half + 1e-9);
      }),
      RUNS,
    );
  });

  it('applying the correction aligns the beats: zero lag and zero mismatch at equal tempo', () => {
    fc.assert(
      fc.property(timing, timing, (left, rightRaw) => {
        // same played tempo, any base tempo / pitch combination
        const right = { ...rightRaw, pitch: (left.baseBpm * left.pitch) / rightRaw.baseBpm };
        fc.pre(Math.abs(right.pitch - 1) < 0.5);
        const corrected = {
          ...right,
          offsetSeconds: right.offsetSeconds + phaseCorrection(left, right),
        };
        expect(Math.abs(phaseLagSeconds(left, corrected))).toBeLessThan(1e-9);
        const stats = computeMixStats(left, corrected);
        expect(stats.bpmDiff).toBeLessThan(1e-9);
        expect(stats.totalMismatchPercent).toBeLessThan(1e-6);
      }),
      RUNS,
    );
  });

  it('at equal tempo, the mismatch equals |lag| for every analysed pair of beats', () => {
    fc.assert(
      fc.property(timing, fc.double({ min: -0.2, max: 0.2, noNaN: true }), (left, shift) => {
        const right = { ...left, offsetSeconds: left.offsetSeconds + shift * left.pitch };
        const lag = Math.abs(phaseLagSeconds(left, right));
        const stats = computeMixStats(left, right);
        for (const [a, b] of stats.beatPairs) {
          expect(Math.abs(Math.abs(a - b) - lag)).toBeLessThan(1e-6);
        }
      }),
      RUNS,
    );
  });

  it('time since the last beat is consistent with the beat interval', () => {
    fc.assert(
      fc.property(timing, (deck) => {
        const since = timeSinceBeat(deck);
        expect(since).toBeGreaterThanOrEqual(0);
        expect(since).toBeLessThan(60 / (deck.baseBpm * deck.pitch) + 1e-12);
      }),
      RUNS,
    );
  });
});

describe('phase: nudging with ← / → moves the beats by a predictable amount', () => {
  /** Simulates holding a bend key; returns the extra audio seconds played vs. no bend. */
  function simulateBend(direction: 1 | -1, holdSeconds: number, frame: number) {
    const deck = new DeckPhysics();
    deck.setPower(true);
    deck.setMotor(true);
    for (let i = 0; i < 60; i++) deck.tick(1 / 60);
    let extra = 0;
    deck.setBend(direction);
    for (let t = 0; t < holdSeconds - 1e-9; t += frame) {
      deck.tick(frame);
      extra += (deck.playbackRate - 1) * frame;
    }
    deck.setBend(0);
    for (let t = 0; t < 0.2; t += frame) {
      deck.tick(frame);
      extra += (deck.playbackRate - 1) * frame;
    }
    return { extra, deck };
  }

  /** Closed form: ∫ amount(t) dt for a key held `hold` seconds. */
  function expectedShift(hold: number) {
    const rampEnd = (BEND.max - BEND.base) / BEND.rampPerSecond;
    const a = Math.min(hold, rampEnd);
    const ramped = BEND.base * a + (BEND.rampPerSecond * a * a) / 2;
    return ramped + Math.max(0, hold - rampEnd) * BEND.max;
  }

  it('shift ≈ closed-form integral, in both directions, at any frame rate', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.05, max: 4, noNaN: true }),
        fc.constantFrom(1 / 30, 1 / 60, 1 / 144),
        fc.constantFrom(1 as const, -1 as const),
        (hold, frame, dir) => {
          const { extra, deck } = simulateBend(dir, hold, frame);
          const expected = dir * expectedShift(hold);
          // error bounded by one frame of the strongest bend
          expect(Math.abs(extra - expected)).toBeLessThan(frame * BEND.max * 2 + 0.002);
          // after releasing, the tempo is exactly the one set with the pitch fader
          expect(deck.playbackRate).toBe(1);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('a short tap is a fine correction; holding longer corrects faster', () => {
    const tap = Math.abs(simulateBend(1, 0.1, 1 / 60).extra);
    const hold = Math.abs(simulateBend(1, 1, 1 / 60).extra);
    expect(tap).toBeLessThan(0.004);
    expect(hold).toBeGreaterThan(10 * tap);
    expect(bendAmount(0)).toBeLessThan(bendAmount(1));
  });
});

describe('long sessions: no drift', () => {
  it('two matched decks keep exactly the same tempo for 10 minutes with irregular frames', () => {
    fc.assert(
      fc.property(bpmArb, bpmArb, fc.integer({ min: 1, max: 1e6 }), (a, b, seed) => {
        const left = track('l', a);
        const right = track('r', b);
        fc.pre(pitchMixable(left, right, 10));
        const p = getAutoMatchPitches(left, right, 10);
        const decks = [new DeckPhysics(), new DeckPhysics()];
        decks.forEach((d, i) => {
          d.setPower(true);
          d.setMotor(true);
          d.setSliderPitch(i === 0 ? p.left : p.right);
        });
        let s = seed;
        const jitter = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 0.06 + 0.002;
        // integrate audio seconds played by each deck, converted to beats
        let beatsLeft = 0;
        let beatsRight = 0;
        let elapsed = 0;
        while (elapsed < 600) {
          const dt = jitter();
          elapsed += dt;
          for (const d of decks) d.tick(dt);
          if (elapsed > 1) {
            beatsLeft += (decks[0]!.playbackRate * dt * a) / 60;
            beatsRight += (decks[1]!.playbackRate * dt * b) / 60;
          }
        }
        // drift in beats after 10 minutes is below a millionth of a beat
        expect(Math.abs(beatsLeft - beatsRight)).toBeLessThan(1e-6 * Math.max(1, beatsLeft));
      }),
      { numRuns: 40 },
    );
  });
});

describe('exact loop grid', () => {
  it('the loop always contains a whole number of beats and fits in the file', () => {
    fc.assert(
      fc.property(
        bpmArb,
        fc.double({ min: 1, max: 30, noNaN: true }),
        fc.double({ min: 0, max: 0.6, noNaN: true }),
        (bpm, duration, offset) => {
          const region = loopRegion(duration, bpm, offset);
          fc.pre(region.beats > 0);
          expect(Number.isInteger(region.beats)).toBe(true);
          expect(region.length).toBeCloseTo((region.beats * 60) / bpm, 9);
          expect(region.end).toBeLessThanOrEqual(duration + 0.002 + 1e-9);
          expect(region.start).toBeGreaterThanOrEqual(0);
        },
      ),
      RUNS,
    );
  });

  it('wrapping keeps positions inside the loop and preserves the beat phase', () => {
    fc.assert(
      fc.property(
        bpmArb,
        fc.double({ min: 2, max: 20, noNaN: true }),
        fc.double({ min: -100, max: 100, noNaN: true }),
        (bpm, duration, position) => {
          const region = loopRegion(duration, bpm, 0);
          fc.pre(region.beats > 0);
          const wrapped = wrapIntoRegion(position, region);
          expect(wrapped).toBeGreaterThanOrEqual(region.start);
          expect(wrapped).toBeLessThan(region.end + 1e-9);
          const interval = 60 / bpm;
          const phase = (x: number) => ((x % interval) + interval) % interval;
          const d = Math.abs(phase(wrapped) - phase(position));
          expect(Math.min(d, interval - d)).toBeLessThan(1e-7);
        },
      ),
      RUNS,
    );
  });

  it('a file that is not a whole number of beats is trimmed to the last whole beat', () => {
    const region = loopRegion(4.03, 120); // 8 beats + 30 ms of padding
    expect(region).toMatchObject({ start: 0, beats: 8, length: 4, end: 4 });
    const short = loopRegion(3.99, 120); // slightly short: last beat dropped
    expect(short.beats).toBe(7);
    expect(loopRegion(3.999, 120).beats).toBe(8); // within tolerance
    expect(loopRegion(2, 0).beats).toBe(0);
    expect(wrapIntoRegion(5, { start: 0, end: 0, beats: 0, length: 0 })).toBe(0);
  });
});
