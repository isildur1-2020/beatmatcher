/**
 * "Audio truth" harness, loaded in a real browser by e2e/specs/audio-truth.spec.ts.
 *
 * Renders two decks through the REAL audio code (decodeAudioData, exact-beat loop regions,
 * scheduled playback-rate changes) with an OfflineAudioContext, detects the kicks in the rendered
 * left/right channels and compares them with what the game believes (positions, phase lag).
 */
import {
  type DeckTiming,
  detectOnsets,
  getAutoMatchPitches,
  phaseLagSeconds,
  timeSinceBeat,
} from '@beatmatcher/engine';
import { AudioEngine } from '../src/audio/audioEngine.ts';
import { DeckAudio } from '../src/audio/deckAudio.ts';

const SR = 44_100;

interface LoopSpec {
  bpm: number;
  beats: number;
  /** silence before the first kick (s) */
  offset: number;
  /** extra audio after the last whole beat (s), like encoder padding */
  padding: number;
}

/** 16-bit PCM WAV with a short kick on every beat. */
export function kickLoopWav({ bpm, beats, offset, padding }: LoopSpec): ArrayBuffer {
  const interval = 60 / bpm;
  const length = Math.round((offset + beats * interval + padding) * SR);
  const pcm = new Int16Array(length);
  for (let b = 0; b < beats; b++) {
    const start = Math.round((offset + b * interval) * SR);
    for (let i = 0; i < 0.06 * SR && start + i < length; i++) {
      const t = i / SR;
      pcm[start + i] = Math.round(Math.sin(2 * Math.PI * 65 * t) * Math.exp(-t / 0.02) * 28_000);
    }
  }
  const header = new DataView(new ArrayBuffer(44));
  const write = (o: number, s: string) =>
    [...s].forEach((c, i) => header.setUint8(o + i, c.charCodeAt(0)));
  write(0, 'RIFF');
  header.setUint32(4, 36 + pcm.byteLength, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, SR, true);
  header.setUint32(28, SR * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  write(36, 'data');
  header.setUint32(40, pcm.byteLength, true);
  const out = new Uint8Array(44 + pcm.byteLength);
  out.set(new Uint8Array(header.buffer), 0);
  out.set(new Uint8Array(pcm.buffer), 44);
  return out.buffer;
}

interface Checkpoint {
  time: number;
  /** game's belief: seconds since the last beat on each deck, and the phase lag */
  modelSinceLeft: number;
  modelSinceRight: number;
  modelLag: number;
  leftRate: number;
  rightRate: number;
}

export interface ScenarioReport {
  checkpoints: Array<
    Checkpoint & { audioSinceLeft: number | null; audioSinceRight: number | null }
  >;
  /** |left kick − nearest right kick| for every left kick after `alignedAfter` (ms) */
  pairErrorsMs: number[];
  /** intervals between consecutive kicks after `alignedAfter` (ms), per channel */
  intervalsLeftMs: number[];
  intervalsRightMs: number[];
  targetIntervalMs: number;
}

interface Scenario {
  seconds: number;
  left: LoopSpec;
  right: LoopSpec;
  useGrid: boolean;
  /** actions at given times; `alignedAfter` = time from which both decks should be aligned */
  alignedAfter: number;
  actions: Array<{ at: number; run: (decks: { left: DeckAudio; right: DeckAudio }) => void }>;
}

async function renderScenario(scenario: Scenario): Promise<ScenarioReport> {
  const ctx = new OfflineAudioContext(2, Math.round(scenario.seconds * SR), SR);
  const files: Record<string, ArrayBuffer> = {
    '/left.wav': kickLoopWav(scenario.left),
    '/right.wav': kickLoopWav(scenario.right),
  };
  const engine = new AudioEngine({
    createContext: () => ctx,
    fetch: (async (url: string) => new Response(files[url]!.slice(0))) as unknown as typeof fetch,
    lookahead: 0.02,
  });
  const left = new DeckAudio(engine, 0);
  const right = new DeckAudio(engine, 1);
  const grid = (spec: LoopSpec) =>
    scenario.useGrid ? { bpm: spec.bpm, beatOffsetSeconds: spec.offset } : undefined;
  await left.load('/left.wav', grid(scenario.left));
  await right.load('/right.wav', grid(scenario.right));

  const timing = (deck: DeckAudio, spec: LoopSpec): DeckTiming => ({
    baseBpm: spec.bpm,
    pitch: Math.abs(deck.rate) || 1,
    offsetSeconds: deck.position,
    beatOffsetSeconds: spec.offset,
  });

  const checkpoints: Checkpoint[] = [];
  const checkpointTimes = new Set<number>();
  for (let t = 0.5; t < scenario.seconds - 0.5; t += 0.5)
    checkpointTimes.add(Math.round(t * 1000) / 1000);
  const actionTimes = new Set(scenario.actions.map((a) => a.at));
  const times = [...new Set([...checkpointTimes, ...actionTimes])].sort((a, b) => a - b);

  for (const time of times) {
    void ctx.suspend(time).then(() => {
      for (const action of scenario.actions) if (action.at === time) action.run({ left, right });
      // "time since the last kick" is only comparable when the speed has not changed since then
      const settled = !scenario.actions.some((a) => a.at > 0 && a.at > time - 0.6 && a.at <= time);
      if (checkpointTimes.has(time) && settled && left.rate > 0 && right.rate > 0) {
        const l = timing(left, scenario.left);
        const r = timing(right, scenario.right);
        checkpoints.push({
          time: ctx.currentTime,
          modelSinceLeft: timeSinceBeat(l),
          modelSinceRight: timeSinceBeat(r),
          modelLag: phaseLagSeconds(l, r),
          leftRate: left.rate,
          rightRate: right.rate,
        });
      }
      void ctx.resume();
    });
  }

  const rendered = await ctx.startRendering();
  const kicks = (channel: number) =>
    detectOnsets(rendered.getChannelData(channel), SR, { threshold: 0.3, minGapSeconds: 0.12 }).map(
      (o) => o.time,
    );
  const leftKicks = kicks(0);
  const rightKicks = kicks(1);

  const sinceLast = (kicksList: number[], t: number) => {
    let last: number | null = null;
    for (const k of kicksList) if (k <= t + 1e-6) last = k;
    return last === null ? null : t - last;
  };
  const after = scenario.alignedAfter;
  const pairErrorsMs = leftKicks
    .filter((k) => k > after && k < scenario.seconds - 0.2)
    .map((k) => Math.min(...rightKicks.map((r) => Math.abs(r - k))) * 1000);
  const intervals = (list: number[]) =>
    list
      .filter((k) => k > after)
      .slice(1)
      .map((k, i) => (k - (list.filter((x) => x > after)[i] as number)) * 1000);

  return {
    checkpoints: checkpoints.map((c) => ({
      ...c,
      audioSinceLeft: sinceLast(leftKicks, c.time),
      audioSinceRight: sinceLast(rightKicks, c.time),
    })),
    pairErrorsMs,
    intervalsLeftMs: intervals(leftKicks),
    intervalsRightMs: intervals(rightKicks),
    targetIntervalMs: 0,
  };
}

const LEFT: LoopSpec = { bpm: 120, beats: 8, offset: 0, padding: 0 };
/** Different tempo, a late first kick and 37 ms of padding: everything that can go wrong. */
const RIGHT: LoopSpec = { bpm: 126, beats: 8, offset: 0.11, padding: 0.037 };

/** Auto match pitch + position at t = 1 s, then 23 s of playback (several loop laps). */
export async function autoMatchScenario(useGrid: boolean): Promise<ScenarioReport> {
  const pitches = getAutoMatchPitches(
    { id: 'l', bpm: LEFT.bpm, category: 'drum' },
    { id: 'r', bpm: RIGHT.bpm, category: 'drum' },
    10,
  );
  const report = await renderScenario({
    seconds: 24,
    left: LEFT,
    right: RIGHT,
    useGrid,
    alignedAfter: 1.2,
    actions: [
      {
        at: 0,
        run: ({ left, right }) => {
          left.setRate(1);
          right.setRate(1);
        },
      },
      {
        at: 1,
        run: ({ left, right }) => {
          left.setRate(pitches.left);
          right.setRate(pitches.right);
          left.position = LEFT.offset;
          right.position = RIGHT.offset;
        },
      },
    ],
  });
  report.targetIntervalMs = 60_000 / (LEFT.bpm * pitches.left);
  return report;
}

/**
 * Manual session on the right deck: scratch backwards, stop, restart, bend forward and back,
 * like a player would. The game's idea of where the beats are must always match the audio.
 */
export async function manualScenario(): Promise<ScenarioReport> {
  const pitches = getAutoMatchPitches(
    { id: 'l', bpm: LEFT.bpm, category: 'drum' },
    { id: 'r', bpm: RIGHT.bpm, category: 'drum' },
    10,
  );
  const rate =
    (r: number) =>
    ({ right }: { right: DeckAudio }) =>
      right.setRate(r);
  const report = await renderScenario({
    seconds: 20,
    left: LEFT,
    right: RIGHT,
    useGrid: true,
    alignedAfter: 999,
    actions: [
      {
        at: 0,
        run: ({ left, right }) => {
          left.setRate(pitches.left);
          right.setRate(pitches.right);
        },
      },
      { at: 2, run: rate(-1.4) },
      { at: 2.6, run: rate(0) },
      { at: 3.1, run: rate(pitches.right * 0.5) },
      { at: 3.4, run: rate(pitches.right) },
      { at: 6, run: rate(pitches.right * 1.08) },
      { at: 6.75, run: rate(pitches.right) },
      { at: 9, run: rate(pitches.right * 0.94) },
      { at: 9.3, run: rate(pitches.right) },
      { at: 12.2, run: ({ right }) => (right.position = 1.7) },
    ],
  });
  report.targetIntervalMs = 60_000 / (LEFT.bpm * pitches.left);
  return report;
}
