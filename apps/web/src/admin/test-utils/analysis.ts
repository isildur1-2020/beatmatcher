import type { LoopAnalysis } from '@beatmatcher/engine';

export type AnalysisValue = LoopAnalysis & { durationSeconds: number };

/** A full `analyseAudioUrl` result (tests mock the module: jsdom has no OfflineAudioContext). */
export function analysis(
  status: LoopAnalysis['status'],
  bpm: number,
  beatOffsetSeconds = 0,
  overrides: Partial<AnalysisValue> = {},
): AnalysisValue {
  return {
    status,
    bpm,
    beatOffsetSeconds,
    measuredBpm: bpm,
    durationErrorSeconds: 0,
    residualSeconds: 0.002,
    supportingHits: 16,
    confidence: status === 'doubtful' ? 0.2 : 0.92,
    durationSeconds: (16 * 60) / bpm,
    ...overrides,
  };
}

/** Default behaviour: the audio confirms the declared BPM, first downbeat at 0. */
export const confirmDeclared = async (_url: string, declaredBpm: number) =>
  analysis('verified', declaredBpm);

/** A promise the test resolves by hand (to observe progress and cancel). */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
