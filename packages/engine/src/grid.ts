/**
 * Exact beat grid of a loop.
 *
 * Audio files are rarely cut to the sample: MP3 encoders add padding and some loops are a few
 * milliseconds too long or too short. If the whole file is looped, every lap adds that error and
 * a perfectly matched mix drifts. Instead we loop exactly `beats` beats at the track's BPM,
 * starting on the first downbeat — the tempo heard is then exactly the BPM.
 */
export interface LoopRegion {
  /** First downbeat (seconds into the file). */
  start: number;
  /** End of the last whole beat that fits in the file. */
  end: number;
  beats: number;
  length: number;
}

/** Accept a loop end up to this far past the end of the file (it is clamped). */
const OVERSHOOT_TOLERANCE_SECONDS = 0.002;

export function loopRegion(
  durationSeconds: number,
  bpm: number,
  beatOffsetSeconds = 0,
): LoopRegion {
  const interval = 60 / bpm;
  const start =
    beatOffsetSeconds > 0 && beatOffsetSeconds < durationSeconds ? beatOffsetSeconds : 0;
  const available = durationSeconds - start;
  const beats = Math.floor((available + OVERSHOOT_TOLERANCE_SECONDS) / interval);
  if (!(bpm > 0) || !Number.isFinite(interval) || beats < 1) {
    return { start: 0, end: durationSeconds, beats: 0, length: durationSeconds };
  }
  const length = beats * interval;
  return { start, end: start + length, beats, length };
}

/** Error (seconds) between the file length and a whole number of beats — 0 for a perfect loop. */
export function loopDurationError(durationSeconds: number, bpm: number): number {
  const interval = 60 / bpm;
  return durationSeconds - Math.round(durationSeconds / interval) * interval;
}

const mod = (value: number, modulo: number) => {
  const r = value % modulo;
  return r < 0 ? r + modulo : r;
};

/** Map any position (seconds, may be negative or past the end) into the loop region. */
export function wrapIntoRegion(position: number, region: LoopRegion): number {
  if (region.length <= 0) return 0;
  return region.start + mod(position - region.start, region.length);
}
