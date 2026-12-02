import { type LoopAnalysis, analyseLoop, toMono } from '@beatmatcher/engine';

/** Decode an audio file and analyse its beat grid (used by the admin panel). */
export async function analyseAudioUrl(
  url: string,
  declaredBpm: number,
  fetchImpl: typeof fetch = fetch,
): Promise<LoopAnalysis & { durationSeconds: number }> {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  const data = await response.arrayBuffer();
  // decoding only — no audio output, so no user gesture is required
  const ctx = new OfflineAudioContext(1, 1, 44_100);
  const buffer = await ctx.decodeAudioData(data);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  );
  return {
    ...analyseLoop(toMono(channels), buffer.sampleRate, declaredBpm),
    durationSeconds: buffer.duration,
  };
}
