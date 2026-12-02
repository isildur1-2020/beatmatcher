/**
 * The position the game believes (used for statistics, auto match and levels) must be EXACTLY
 * what Web Audio plays. A simulated listener rebuilds the heard position from the commands sent
 * to Web Audio and compares, over thousands of random sessions.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { FakeAudioContext, asContext, okFetch } from '../../test/fakeAudio.ts';
import { heardPosition, loopDistance } from '../../test/heardPosition.ts';
import { AudioEngine } from './audioEngine.ts';
import { DeckAudio, effectiveRate } from './deckAudio.ts';

interface Step {
  /** seconds since the previous command */
  wait: number;
  kind: 'rate' | 'jump';
  value: number;
}

const stepArb: fc.Arbitrary<Step> = fc.oneof(
  {
    weight: 8,
    arbitrary: fc.record({
      wait: fc.double({ min: 0.001, max: 1.5, noNaN: true }),
      kind: fc.constant('rate' as const),
      value: fc.oneof(
        fc.double({ min: 0.88, max: 1.12, noNaN: true }),
        fc.double({ min: -3, max: 3, noNaN: true }),
        fc.constant(0),
      ),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      wait: fc.double({ min: 0.001, max: 1.5, noNaN: true }),
      kind: fc.constant('jump' as const),
      value: fc.double({ min: -20, max: 20, noNaN: true }),
    }),
  },
);

async function setup(duration: number, bpm: number, offset: number, lookahead: number) {
  const ctx = new FakeAudioContext();
  ctx.decodedDuration = duration;
  const engine = new AudioEngine({
    createContext: () => asContext(ctx),
    fetch: okFetch,
    lookahead,
  });
  const deck = new DeckAudio(engine, 0);
  await deck.load('/loop.mp3', { bpm, beatOffsetSeconds: offset });
  return { ctx, deck };
}

describe('model position == heard position (simulated listener)', () => {
  it('for any sequence of speed changes, scratches, stops and jumps', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.double({ min: 2, max: 12, noNaN: true }),
        fc.double({ min: 70, max: 180, noNaN: true }),
        fc.double({ min: 0, max: 0.3, noNaN: true }),
        fc.constantFrom(0, 0.02, 0.05),
        fc.array(stepArb, { minLength: 1, maxLength: 40 }),
        async (durationRaw, bpm, offset, lookahead, steps) => {
          const duration = Math.round(durationRaw * 1000) / 1000;
          const { ctx, deck } = await setup(duration, bpm, offset, lookahead);
          fc.pre(deck.region.beats > 0);
          const { length } = deck.region;
          for (const step of steps) {
            // check a few instants inside the waiting interval (incl. before scheduled changes land)
            for (const f of [0.25, 0.5, 0.999]) {
              const t = ctx.currentTime + step.wait * f;
              const heard = heardPosition(ctx, t, duration);
              if (heard !== null) {
                expect(loopDistance(heard, deck.positionAt(t), length)).toBeLessThan(1e-9);
              }
            }
            ctx.currentTime += step.wait;
            if (step.kind === 'rate') deck.setRate(step.value);
            else deck.position = step.value;
          }
        },
      ),
      { numRuns: 400 },
    );
  });

  it('every new sound starts exactly where the model says, at the scheduled time', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(stepArb, { minLength: 2, maxLength: 30 }), async (steps) => {
        const { ctx, deck } = await setup(8, 120, 0, 0.02);
        let checked = 0;
        for (const step of steps) {
          ctx.currentTime += step.wait;
          if (step.kind === 'rate') deck.setRate(step.value);
          else deck.position = step.value;
          // every sound created by this command starts where the model says it will be
          for (const source of ctx.sources.slice(checked)) {
            const { when, offset } = source.started!;
            const reversed = (source.buffer as { reversedFlag?: boolean }).reversedFlag;
            const startedAt = reversed ? 8 - offset : offset;
            expect(when).toBeCloseTo(ctx.currentTime + 0.02, 12);
            expect(loopDistance(startedAt, deck.positionAt(when), 8)).toBeLessThan(1e-9);
            expect(source.loopEnd - source.loopStart).toBeCloseTo(8, 12);
          }
          checked = ctx.sources.length;
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe('matched decks stay matched', () => {
  it('10 minutes with a rate update every frame (60 fps, jitter): phase drift < 1 µs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.double({ min: 0.92, max: 1.08, noNaN: true }),
        fc.integer({ min: 1, max: 100000 }),
        async (pitch, seed) => {
          const ctx = new FakeAudioContext();
          const engine = new AudioEngine({ createContext: () => asContext(ctx), fetch: okFetch });
          const a = new DeckAudio(engine, 0);
          const b = new DeckAudio(engine, 1);
          await a.load('/a.mp3', { bpm: 120, beatOffsetSeconds: 0 });
          await b.load('/b.mp3', { bpm: 120, beatOffsetSeconds: 0 });
          a.setRate(pitch);
          b.setRate(pitch);
          let s = seed;
          const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
          for (let t = 0; t < 600;) {
            t += 1 / 60 + (rnd() - 0.5) * 0.01;
            ctx.currentTime = t;
            // the game pushes the (unchanged) rate every frame: must not introduce drift
            a.setRate(pitch + (rnd() < 0.5 ? 0 : 0));
            b.setRate(pitch);
          }
          const d = loopDistance(a.position, b.position, a.region.length);
          expect(d).toBeLessThan(1e-6);
        },
      ),
      { numRuns: 20 },
    );
  });

  it('bending one deck forward then back by the same amount restores the alignment exactly', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.double({ min: 0.01, max: 0.2, noNaN: true }),
        fc.double({ min: 0.05, max: 2, noNaN: true }),
        async (amount, hold) => {
          const ctx = new FakeAudioContext();
          const engine = new AudioEngine({ createContext: () => asContext(ctx), fetch: okFetch });
          const a = new DeckAudio(engine, 0);
          const b = new DeckAudio(engine, 1);
          await a.load('/a.mp3', { bpm: 120, beatOffsetSeconds: 0 });
          await b.load('/b.mp3', { bpm: 120, beatOffsetSeconds: 0 });
          a.setRate(1);
          b.setRate(1);
          ctx.currentTime = 1;
          b.setRate(1 + amount);
          ctx.currentTime = 1 + hold;
          b.setRate(1);
          ctx.currentTime = 2 + hold;
          const shift = (effectiveRate(1 + amount) - 1) * hold;
          // B is ahead by exactly the bend integral
          const ahead = (((b.position - a.position) % 8) + 8) % 8;
          expect(Math.abs(ahead - shift)).toBeLessThan(1e-9);
          b.setRate(1 - amount);
          ctx.currentTime +=
            (hold * (effectiveRate(1 + amount) - 1)) / (1 - effectiveRate(1 - amount));
          b.setRate(1);
          ctx.currentTime += 1;
          expect(loopDistance(a.position, b.position, 8)).toBeLessThan(1e-9);
        },
      ),
      { numRuns: 200 },
    );
  });
});
