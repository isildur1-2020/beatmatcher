import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { synthLoop } from '../test/synth.ts';
import { analyseLoop, detectOnsets, onsetEnvelope, toMono } from './analysis.ts';

const SR = 22_050;

describe('onset detection', () => {
  it('finds each kick within 1.5 ms of where it really starts', () => {
    const samples = synthLoop({ bpm: 120, beats: 8, sampleRate: SR, hats: false });
    const onsets = detectOnsets(samples, SR);
    expect(onsets).toHaveLength(8);
    onsets.forEach((o, i) => expect(Math.abs(o.time - i * 0.5)).toBeLessThan(0.0015));
  });

  it('silence has no onsets; envelope handles tiny inputs', () => {
    expect(detectOnsets(new Float32Array(SR), SR)).toEqual([]);
    expect(onsetEnvelope(new Float32Array(10), SR).length).toBe(0);
  });

  it('mixes channels to mono', () => {
    expect(Array.from(toMono([new Float32Array([1, 0]), new Float32Array([0, 1])]))).toEqual([
      0.5, 0.5,
    ]);
    expect(toMono([]).length).toBe(0);
    const single = new Float32Array([0.3]);
    expect(toMono([single])).toBe(single);
  });
});

describe('analyseLoop', () => {
  it('verifies a clean loop whose metadata is right', () => {
    const result = analyseLoop(synthLoop({ bpm: 124, beats: 16, sampleRate: SR }), SR, 124);
    expect(result).toMatchObject({ status: 'verified', bpm: 124, beatOffsetSeconds: 0 });
    expect(Math.abs(result.durationErrorSeconds)).toBeLessThan(0.001);
    expect(result.confidence).toBeGreaterThan(0.7);
  });

  it('finds the real first downbeat when the file starts with silence', () => {
    const result = analyseLoop(
      synthLoop({ bpm: 120, beats: 8, offset: 0.137, sampleRate: SR }),
      SR,
      120,
    );
    expect(result.status).toBe('corrected');
    expect(result.bpm).toBe(120);
    expect(Math.abs(result.beatOffsetSeconds - 0.137)).toBeLessThan(0.0015);
  });

  it('keeps the declared tempo when the file only has encoder padding at the end', () => {
    const result = analyseLoop(
      synthLoop({ bpm: 128, beats: 8, padding: 0.05, sampleRate: SR }),
      SR,
      128,
    );
    expect(result.bpm).toBe(128);
    expect(result.beatOffsetSeconds).toBe(0);
    expect(result.durationErrorSeconds).toBeGreaterThan(0.04);
  });

  it('corrects a wrong BPM in the metadata', () => {
    const result = analyseLoop(synthLoop({ bpm: 126.5, beats: 16, sampleRate: SR }), SR, 125);
    expect(result.status).toBe('corrected');
    expect(Math.abs(result.bpm - 126.5)).toBeLessThan(0.05);
  });

  it('flags noise or near-silent audio as doubtful', () => {
    let seed = 3;
    // 4.123 s: not a whole number of beats, so the audio itself has to convince
    const noise = new Float32Array(Math.round(SR * 4.123)).map(() => {
      seed = (seed * 16807) % 2147483647;
      return (seed / 2147483647) * 0.02 - 0.01;
    });
    expect(analyseLoop(noise, SR, 120).status).toBe('doubtful');
    expect(analyseLoop(new Float32Array(SR), SR, 120).status).toBe('doubtful');
    expect(analyseLoop(synthLoop({ bpm: 120, beats: 8, sampleRate: SR }), SR, 0).status).toBe(
      'doubtful',
    );
  });

  it('a loop without kicks (off-beat hats only) still starts on its first beat', () => {
    const result = analyseLoop(
      synthLoop({ bpm: 124, beats: 8, kicks: false, sampleRate: SR }),
      SR,
      124,
    );
    expect(result).toMatchObject({ status: 'verified', bpm: 124, beatOffsetSeconds: 0 });
  });

  it('a groove with swing whose length is whole beats is verified', () => {
    const result = analyseLoop(
      synthLoop({ bpm: 98, beats: 16, swing: 0.12, sampleRate: SR }),
      SR,
      98,
    );
    expect(result).toMatchObject({ status: 'verified', bpm: 98, beatOffsetSeconds: 0 });
  });

  it('skips tiny encoder delay at the start', () => {
    const result = analyseLoop(
      synthLoop({ bpm: 120, beats: 8, offset: 0.012, padding: 0.03, sampleRate: SR }),
      SR,
      120,
    );
    expect(result.status).toBe('corrected');
    expect(Math.abs(result.beatOffsetSeconds - 0.012)).toBeLessThan(0.0015);
  });

  it('a late start that is not whole beats long is flagged, not guessed', () => {
    const result = analyseLoop(
      synthLoop({ bpm: 120, beats: 8, kicks: false, padding: 0.07, sampleRate: SR }),
      SR,
      120,
    );
    expect(result.status).toBe('doubtful');
    expect(result.beatOffsetSeconds).toBe(0);
  });

  const bpmArb = fc
    .double({ min: 70, max: 175, noNaN: true })
    .map((b) => Math.round(b * 100) / 100);

  it('property: leading silence + whole beats → that silence is skipped exactly (±1.5 ms)', () => {
    fc.assert(
      fc.property(
        bpmArb,
        fc.integer({ min: 8, max: 16 }),
        fc.double({ min: 0, max: 0.9, noNaN: true }),
        fc.double({ min: 0, max: 0.01, noNaN: true }),
        fc.integer({ min: 1, max: 1000 }),
        (bpm, beats, fraction, noise, seed) => {
          const offset = fraction * (60 / bpm);
          const result = analyseLoop(
            synthLoop({ bpm, beats, offset, noise, seed, sampleRate: SR }),
            SR,
            bpm,
          );
          expect(result.status).not.toBe('doubtful');
          expect(result.bpm).toBe(bpm);
          const expected = offset < 0.004 ? 0 : offset;
          expect(Math.abs(result.beatOffsetSeconds - expected)).toBeLessThan(0.0015);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('property: encoder padding at the end never changes tempo nor first beat', () => {
    fc.assert(
      fc.property(
        bpmArb,
        fc.integer({ min: 8, max: 16 }),
        fc.double({ min: 0.003, max: 0.08, noNaN: true }),
        (bpm, beats, padding) => {
          const result = analyseLoop(synthLoop({ bpm, beats, padding, sampleRate: SR }), SR, bpm);
          expect(result.status).toBe('verified');
          expect(result.bpm).toBe(bpm);
          expect(result.beatOffsetSeconds).toBe(0);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('property: a wrong BPM in the metadata (0.5–4 % off) is corrected to ±0.05 %', () => {
    fc.assert(
      fc.property(
        bpmArb,
        fc.integer({ min: 8, max: 16 }),
        fc.double({ min: 0.005, max: 0.04, noNaN: true }),
        fc.boolean(),
        (bpm, beats, error, faster) => {
          const declared = Math.round(bpm * (faster ? 1 + error : 1 - error) * 100) / 100;
          const result = analyseLoop(synthLoop({ bpm, beats, sampleRate: SR }), SR, declared);
          expect(result.status).toBe('corrected');
          expect(Math.abs(result.bpm - bpm) / bpm).toBeLessThan(0.0005);
        },
      ),
      { numRuns: 60 },
    );
  });
});
