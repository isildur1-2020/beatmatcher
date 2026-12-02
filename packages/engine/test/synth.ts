/** Synthetic drum loops for analysis tests: kicks on beats, hi-hats off-beat, optional noise. */
export interface SynthOptions {
  bpm: number;
  beats: number;
  sampleRate?: number;
  /** Seconds of silence before the first downbeat. */
  offset?: number;
  /** Extra seconds appended (positive) or removed (negative) at the end, like encoder padding. */
  padding?: number;
  noise?: number;
  hats?: boolean;
  /** Leave beat 0 silent (pattern starting with a rest). */
  restOnFirstBeat?: boolean;
  /** No kicks at all (e.g. a "top" loop with only off-beat hats). */
  kicks?: boolean;
  /** Swing: off-beat hats are delayed by this fraction of a beat. */
  swing?: number;
  seed?: number;
}

export function synthLoop(options: SynthOptions): Float32Array {
  const {
    bpm,
    beats,
    sampleRate = 22_050,
    offset = 0,
    padding = 0,
    noise = 0,
    hats = true,
    restOnFirstBeat = false,
    kicks = true,
    swing = 0,
  } = options;
  let seed = options.seed ?? 1;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const interval = 60 / bpm;
  const length = Math.max(1, Math.round((offset + beats * interval + padding) * sampleRate));
  const out = new Float32Array(length);
  const addHit = (time: number, freq: number, decay: number, amp: number, noisy: boolean) => {
    const start = Math.round(time * sampleRate);
    const len = Math.round(decay * 6 * sampleRate);
    for (let i = 0; i < len && start + i < length; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t / decay);
      const v = noisy ? rnd() * 2 - 1 : Math.sin(2 * Math.PI * freq * t);
      out[start + i] = (out[start + i] as number) + v * env * amp;
    }
  };
  for (let b = 0; b < beats; b++) {
    if (kicks && !(restOnFirstBeat && b === 0)) addHit(offset + b * interval, 60, 0.03, 0.9, false);
    if (hats) addHit(offset + (b + 0.5 + swing) * interval, 8000, 0.004, 0.25, true);
  }
  if (noise > 0)
    for (let i = 0; i < length; i++) out[i] = (out[i] as number) + (rnd() * 2 - 1) * noise;
  return out;
}
