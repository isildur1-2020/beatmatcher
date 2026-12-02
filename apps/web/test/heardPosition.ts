import type { FakeAudioContext, FakeSource } from './fakeAudio.ts';

/**
 * Reconstructs what Web Audio would actually play from the commands we gave it
 * (start time/offset, loop points, scheduled playbackRate values as float32).
 * Returns the FORWARD file position heard at `time`, or null when nothing plays.
 */
export function heardPosition(
  ctx: FakeAudioContext,
  time: number,
  duration: number,
): number | null {
  const playing = ctx.sources.filter(
    (s) => s.started && s.started.when <= time && (s.stoppedAt === null || time < s.stoppedAt),
  );
  // the most recently started source wins (older ones are stopped at the same instant)
  const source = playing.at(-1);
  if (!source) return null;
  return positionOf(source, time, duration);
}

function positionOf(source: FakeSource, time: number, duration: number): number {
  const { when, offset } = source.started!;
  // piecewise-constant playbackRate from the scheduled events
  const events = source.playbackRate.events
    .filter((e) => e.type === 'set')
    .map((e) => ({ time: Math.max(e.time, when), value: Math.fround(e.value) }))
    .sort((a, b) => a.time - b.time);
  let rate = Math.fround(source.playbackRate.value);
  if (events.length && events[0]!.time <= when) rate = events[0]!.value;
  let cursor = when;
  let raw = offset;
  for (const event of events) {
    if (event.time <= cursor) {
      rate = event.value;
      continue;
    }
    if (event.time >= time) break;
    raw += (event.time - cursor) * rate;
    cursor = event.time;
    rate = event.value;
  }
  raw += (time - cursor) * rate;

  const { loopStart, loopEnd } = source;
  const length = loopEnd - loopStart;
  if (raw >= loopEnd && length > 0) raw = loopStart + ((raw - loopStart) % length);
  const reversed =
    source.buffer !== null && (source.buffer as { reversedFlag?: boolean }).reversedFlag;
  return reversed ? duration - raw : raw;
}

/** Shortest distance between two positions inside a loop of `length` seconds. */
export function loopDistance(a: number, b: number, length: number): number {
  const d = Math.abs(a - b) % length;
  return Math.min(d, length - d);
}
