import { loopDurationError } from './grid.ts';

/**
 * Loop analysis: finds the real tempo and the first downbeat of a loop from its audio, so the
 * beat grid matches what is heard. Works on mono PCM samples (Float32Array).
 */
export type GridStatus = 'verified' | 'corrected' | 'doubtful';

export interface LoopAnalysis {
  status: GridStatus;
  /** Tempo to use (declared BPM when it checks out, otherwise the measured one). */
  bpm: number;
  /** First downbeat, seconds into the file. */
  beatOffsetSeconds: number;
  /** Tempo measured from the audio. */
  measuredBpm: number;
  /** File length minus a whole number of beats at `bpm` (seconds). */
  durationErrorSeconds: number;
  /** RMS distance of detected hits from the grid (seconds). */
  residualSeconds: number;
  /** Number of hits that support the grid. */
  supportingHits: number;
  /** 0..1 */
  confidence: number;
}

export interface Onset {
  time: number;
  strength: number;
}

const HOP_SECONDS = 0.001;
const WINDOW_SECONDS = 0.004;

/** Onset strength envelope (rectified log-energy rise), one value per millisecond. */
export function onsetEnvelope(samples: Float32Array, sampleRate: number): Float32Array {
  const hop = Math.max(1, Math.round(HOP_SECONDS * sampleRate));
  const win = Math.max(hop, Math.round(WINDOW_SECONDS * sampleRate));
  const frames = Math.max(0, Math.floor((samples.length - win) / hop) + 1);
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const offset = f * hop;
    for (let i = 0; i < win; i++) {
      const s = samples[offset + i] as number;
      sum += s * s;
    }
    energy[f] = Math.log10(sum / win + 1e-10);
  }
  const envelope = new Float32Array(frames);
  const lookback = Math.max(1, Math.round(win / hop));
  // Before the file starts, assume the file's own noise floor (10th percentile of energy).
  const sorted = Array.from(energy).sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)] ?? -10;
  for (let f = 0; f < frames; f++) {
    const before = f >= lookback ? (energy[f - lookback] as number) : floor;
    const rise = (energy[f] as number) - before;
    envelope[f] = rise > 0 ? rise : 0;
  }
  return envelope;
}

/** Local maxima of the envelope, at least `minGapSeconds` apart, above a relative threshold. */
export function detectOnsets(
  samples: Float32Array,
  sampleRate: number,
  { threshold = 0.35, minGapSeconds = 0.05 } = {},
): Onset[] {
  const env = onsetEnvelope(samples, sampleRate);
  const hopSeconds = Math.max(1, Math.round(HOP_SECONDS * sampleRate)) / sampleRate;
  let max = 0;
  for (const v of env) if (v > max) max = v;
  if (max <= 0) return [];
  const minGap = Math.round(minGapSeconds / hopSeconds);
  const onsets: Onset[] = [];
  let lastFrame = -Infinity;
  for (let f = 0; f < env.length; f++) {
    const v = env[f] as number;
    const prev = f > 0 ? (env[f - 1] as number) : 0;
    const next = f < env.length - 1 ? (env[f + 1] as number) : 0;
    if (v < threshold * max || v < prev || v < next) continue;
    // sub-frame peak position (parabolic interpolation)
    const curvature = prev - 2 * v + next;
    const delta =
      curvature < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (prev - next)) / curvature)) : 0;
    const onset = { time: onsetTime(f + delta, hopSeconds), strength: v };
    const last = onsets[onsets.length - 1];
    if (f - lastFrame < minGap) {
      if (last && v > last.strength) {
        onsets[onsets.length - 1] = onset;
        lastFrame = f;
      }
      continue;
    }
    onsets.push(onset);
    lastFrame = f;
  }
  // A hit at the very start of the file has no audio before it to compare with: use the first
  // audible sample, which is exact.
  const first = onsets[0];
  if (first) {
    let peak = 0;
    for (const v of samples) if (Math.abs(v) > peak) peak = Math.abs(v);
    let start = 0;
    while (start < samples.length && Math.abs(samples[start] as number) < peak * 0.02) start++;
    const startTime = start / sampleRate;
    if (Math.abs(first.time - startTime) < 0.005) onsets[0] = { ...first, time: startTime };
  }
  return onsets;
}

/**
 * Calibration of the detector: the interpolated peak of the energy rise lands ~0.9 ms before
 * the hit really starts (measured on synthetic kicks at 22–48 kHz; see analysis.test.ts).
 * A constant bias would not affect matching (it is the same for every track) but keeping
 * detected times on the real attacks makes beat offsets meaningful.
 */
export const ONSET_CALIBRATION_SECONDS = 0.0009;

function onsetTime(frame: number, hopSeconds: number): number {
  return Math.max(0, frame * hopSeconds + ONSET_CALIBRATION_SECONDS);
}

interface GridFit {
  interval: number;
  phase: number;
  residual: number;
  support: number;
}

/** Best phase for a given interval: the one most hits agree with (weighted vote, ±tolerance). */
function bestPhase(onsets: Onset[], interval: number, tolerance: number): number {
  let best = 0;
  let bestScore = -1;
  for (const candidate of onsets) {
    const phase = candidate.time % interval;
    let score = 0;
    for (const o of onsets) {
      let d = Math.abs((((o.time - phase) % interval) + interval) % interval);
      d = Math.min(d, interval - d);
      if (d <= tolerance) score += o.strength * (1 - d / tolerance);
    }
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = phase;
    }
  }
  return best;
}

/** How well hits line up on a grid (weighted, triangular tolerance). */
function gridScore(onsets: Onset[], interval: number, phase: number, tolerance: number): number {
  let score = 0;
  for (const o of onsets) {
    let d = Math.abs((((o.time - phase) % interval) + interval) % interval);
    d = Math.min(d, interval - d);
    if (d <= tolerance) score += o.strength * (1 - d / tolerance);
  }
  return score;
}

/** Coarse search of the beat interval within ±5 % of the declared one, then least squares. */
function searchGrid(onsets: Onset[], declaredInterval: number): GridFit {
  let best = { interval: declaredInterval, phase: 0, score: -1 };
  const steps = 200;
  for (let i = 0; i <= steps; i++) {
    const interval = declaredInterval * (0.95 + (0.1 * i) / steps);
    const tolerance = interval * 0.03;
    const phase = bestPhase(onsets, interval, tolerance);
    // prefer the declared tempo on ties (tiny bias towards the centre of the range)
    const score =
      gridScore(onsets, interval, phase, tolerance) * (1 - Math.abs(i - steps / 2) * 1e-6);
    if (score > best.score) best = { interval, phase, score };
  }
  return fitGrid(onsets, best.interval, best.phase);
}

/** Least-squares fit of hits to t = phase + k·interval, starting from an initial guess. */
function fitGrid(onsets: Onset[], interval0: number, phase0: number): GridFit {
  let interval = interval0;
  let phase = phase0;
  let used: Array<{ k: number; t: number; w: number }> = [];
  for (let iteration = 0; iteration < 3; iteration++) {
    const tolerance = interval * (iteration === 0 ? 0.12 : 0.06);
    used = [];
    for (const o of onsets) {
      const k = Math.round((o.time - phase) / interval);
      const d = o.time - (phase + k * interval);
      if (Math.abs(d) <= tolerance) used.push({ k, t: o.time, w: o.strength });
    }
    if (used.length < 2) break;
    let sw = 0,
      sk = 0,
      st = 0,
      skk = 0,
      skt = 0;
    for (const { k, t, w } of used) {
      sw += w;
      sk += w * k;
      st += w * t;
      skk += w * k * k;
      skt += w * k * t;
    }
    const denom = sw * skk - sk * sk;
    if (Math.abs(denom) < 1e-12) break;
    interval = (sw * skt - sk * st) / denom;
    phase = (st - interval * sk) / sw;
  }
  let sq = 0;
  for (const { k, t } of used) sq += (t - (phase + k * interval)) ** 2;
  return {
    interval,
    phase,
    residual: used.length ? Math.sqrt(sq / used.length) : Infinity,
    support: used.length,
  };
}

export const ANALYSIS_LIMITS = {
  /** A file is "a whole number of beats" when its length is this close to N beats. */
  wholeBeatsSeconds: 0.002,
  /** Measured tempo closer than this to the declared one means "declared is right". */
  bpmAgreementRatio: 0.0015,
  /** Max RMS distance of hits from a straight grid to trust a measured tempo. */
  maxResidualSeconds: 0.006,
  /** Grooves with swing are allowed this much when only confirming the declared tempo. */
  maxGrooveResidualSeconds: 0.012,
  /** Hits needed to trust the grid. */
  minSupport: 4,
  /** Downbeats this close to 0 (or to a full beat) snap to 0. */
  snapSeconds: 0.004,
  /** Leading silence shorter than this is encoder delay: skip it. */
  maxEncoderDelaySeconds: 0.04,
} as const;

const isWholeBeats = (seconds: number, bpm: number) =>
  Math.abs(loopDurationError(seconds, bpm)) < ANALYSIS_LIMITS.wholeBeatsSeconds;

/**
 * Analyse a loop. `declaredBpm` comes from the metadata. Evidence, strongest first:
 *  1. the file length: loops are cut on bar boundaries, so a file that is exactly N beats long
 *     at the declared tempo is right (even if the first beat is silent or the groove swings);
 *  2. a file that is N beats long after some leading silence starts on that downbeat;
 *  3. otherwise the hits detected in the audio (straight-grid fit) decide the tempo;
 *  4. anything else is flagged as doubtful for a human to check.
 */
export function analyseLoop(
  samples: Float32Array,
  sampleRate: number,
  declaredBpm: number,
): LoopAnalysis {
  const duration = samples.length / sampleRate;
  const onsets = detectOnsets(samples, sampleRate);
  const result = (status: GridStatus, bpm: number, offset: number, fit?: GridFit): LoopAnalysis => {
    const residual = fit?.residual ?? Infinity;
    const support = fit?.support ?? 0;
    return {
      status,
      bpm,
      beatOffsetSeconds: offset,
      measuredBpm: fit ? 60 / fit.interval : bpm,
      durationErrorSeconds: loopDurationError(duration - offset, bpm),
      residualSeconds: residual,
      supportingHits: support,
      confidence:
        status === 'doubtful'
          ? 0
          : Math.max(
              0.5,
              Math.min(1, (1 - Math.min(residual, 0.012) / 0.024) * Math.min(1, support / 8 + 0.5)),
            ),
    };
  };
  // no tempo, or no sound at all: nothing to verify
  if (!(declaredBpm > 0) || duration <= 0 || onsets.length === 0) {
    return result('doubtful', declaredBpm, 0);
  }

  const declaredInterval = 60 / declaredBpm;
  let fit: GridFit | undefined;
  if (onsets.length >= ANALYSIS_LIMITS.minSupport) {
    const candidate = searchGrid(onsets, declaredInterval);
    if (Number.isFinite(candidate.interval) && candidate.interval > 0) fit = candidate;
  }
  const firstSound = onsets[0]?.time ?? 0;

  // 1. exactly N beats from the start of the file
  if (isWholeBeats(duration, declaredBpm)) {
    // tiny leading silence + tiny tail can still be N beats: skip encoder delay only
    const delay =
      firstSound > ANALYSIS_LIMITS.snapSeconds &&
      firstSound < ANALYSIS_LIMITS.maxEncoderDelaySeconds &&
      isWholeBeats(duration - firstSound, declaredBpm)
        ? firstSound
        : 0;
    return result(delay ? 'corrected' : 'verified', declaredBpm, delay, fit);
  }

  // 2. leading silence, then exactly N beats
  if (
    firstSound > ANALYSIS_LIMITS.snapSeconds &&
    isWholeBeats(duration - firstSound, declaredBpm)
  ) {
    return result('corrected', declaredBpm, firstSound, fit);
  }

  // 3. the audio decides
  if (fit && fit.support >= ANALYSIS_LIMITS.minSupport) {
    const measured = 60 / fit.interval;
    const agrees =
      Math.abs(measured - declaredBpm) / declaredBpm <= ANALYSIS_LIMITS.bpmAgreementRatio;
    let offset = ((fit.phase % fit.interval) + fit.interval) % fit.interval;
    if (
      offset < ANALYSIS_LIMITS.snapSeconds ||
      fit.interval - offset < ANALYSIS_LIMITS.snapSeconds
    ) {
      offset = 0;
    }
    // only skip leading silence that looks like encoder delay; bigger offsets are off-beat starts
    const usableOffset = offset <= ANALYSIS_LIMITS.maxEncoderDelaySeconds ? offset : 0;
    const offsetIsRest = offset > ANALYSIS_LIMITS.maxEncoderDelaySeconds;
    if (agrees && fit.residual <= ANALYSIS_LIMITS.maxGrooveResidualSeconds && !offsetIsRest) {
      // right tempo, the file just has padding (the player trims it to whole beats)
      return result(usableOffset ? 'corrected' : 'verified', declaredBpm, usableOffset, fit);
    }
    if (!agrees && fit.residual <= ANALYSIS_LIMITS.maxResidualSeconds && !offsetIsRest) {
      // wrong tempo in the metadata: prefer a tempo that makes the file whole beats
      const beats = Math.round(((duration - usableOffset) * measured) / 60);
      const exact = beats > 0 ? (beats * 60) / (duration - usableOffset) : measured;
      const bpm =
        Math.abs(exact - measured) / measured < 0.001 ? exact : Math.round(measured * 100) / 100;
      return result('corrected', Math.round(bpm * 1000) / 1000, usableOffset, fit);
    }
  }
  return result('doubtful', declaredBpm, 0, fit);
}
/** Mix channels down to mono. */
export function toMono(channels: readonly Float32Array[]): Float32Array {
  const first = channels[0];
  if (!first) return new Float32Array(0);
  if (channels.length === 1) return first;
  const out = new Float32Array(first.length);
  for (const ch of channels)
    for (let i = 0; i < out.length; i++)
      out[i] = (out[i] as number) + (ch[i] as number) / channels.length;
  return out;
}
