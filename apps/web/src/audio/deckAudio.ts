import { type LoopRegion, loopRegion, wrapIntoRegion } from '@beatmatcher/engine';
import type { AudioEngine, DeckBuffers } from './audioEngine.ts';

/** Gain applied at volume 0.5 is 1 (unity), max volume doubles it — like the original game. */
export const VOLUME_GAIN = 2;

/** Beat grid information needed to loop a track on exact beats. */
export interface TrackGrid {
  bpm: number;
  beatOffsetSeconds: number;
}

interface Anchor {
  /** AudioContext time at which `position` is true. */
  time: number;
  /** Position inside the file, in seconds. */
  position: number;
  /** Rate exactly as the audio thread applies it (float32). */
  rate: number;
}

/** AudioParam values are single precision: model the rate exactly as the audio thread sees it. */
export function effectiveRate(rate: number): number {
  return Math.sign(rate) * Math.fround(Math.abs(rate));
}

const mod = (value: number, modulo: number) => {
  const r = value % modulo;
  return r < 0 ? r + modulo : r;
};

/**
 * Audio side of one deck. Plays the loop forwards or backwards at any rate, looping exactly
 * `beats` beats, and tracks the playback position with the audio clock.
 *
 * Every change is scheduled slightly ahead (`engine.scheduleTime()`) so it happens at a known
 * audio time on the audio thread; the position model uses that same time, so what the game
 * computes is exactly what is heard.
 */
export class DeckAudio {
  readonly #engine: AudioEngine;
  readonly gain: GainNode;
  readonly analyser: AnalyserNode;
  #buffers: DeckBuffers | null = null;
  #region: LoopRegion = { start: 0, end: 0, beats: 0, length: 0 };
  #source: AudioBufferSourceNode | null = null;
  #direction: -1 | 0 | 1 = 0;
  /**
   * Timeline of scheduled changes, sorted by time. Changes land in the future (lookahead), so
   * several may be pending at once; the position at time t uses the last anchor at or before t.
   */
  #timeline: Anchor[] = [{ time: 0, position: 0, rate: 0 }];
  #requestedRate = 0;
  #volume = 0.5;
  #levelData: Float32Array<ArrayBuffer> | null = null;
  #loadToken = 0;

  constructor(engine: AudioEngine, channel: 0 | 1) {
    this.#engine = engine;
    const ctx = engine.context;
    this.gain = ctx.createGain();
    this.gain.gain.value = this.#volume * VOLUME_GAIN;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.gain.connect(this.analyser);
    engine.connectToChannel(this.analyser, channel);
  }

  get loaded(): boolean {
    return this.#buffers !== null;
  }

  get duration(): number {
    return this.#buffers?.forward.duration ?? 0;
  }

  /** The exact-beat loop being played. */
  get region(): LoopRegion {
    return this.#region;
  }

  get rate(): number {
    return this.#requestedRate;
  }

  /** Position (seconds into the file) at a given audio time. */
  positionAt(time: number): number {
    if (!this.#buffers || this.#region.length <= 0) return 0;
    const anchor = this.#anchorFor(time);
    return wrapIntoRegion(anchor.position + (time - anchor.time) * anchor.rate, this.#region);
  }

  #anchorFor(time: number): Anchor {
    const timeline = this.#timeline;
    for (let i = timeline.length - 1; i > 0; i--) {
      if ((timeline[i] as Anchor).time <= time) return timeline[i] as Anchor;
    }
    return timeline[0] as Anchor;
  }

  /** The last scheduled anchor (what will be in effect once every pending change has landed). */
  get #last(): Anchor {
    return this.#timeline[this.#timeline.length - 1] as Anchor;
  }

  #schedule(anchor: Anchor): void {
    const now = this.#engine.now;
    const kept = this.#timeline.filter((a) => a.time < anchor.time);
    // forget history that can no longer be queried (keep the anchor in effect now)
    let firstNeeded = 0;
    for (let i = 0; i < kept.length; i++) if ((kept[i] as Anchor).time <= now) firstNeeded = i;
    this.#timeline = [...kept.slice(firstNeeded), anchor];
  }

  /** Current position inside the file in seconds (0 when nothing is loaded). */
  get position(): number {
    return this.positionAt(this.#engine.now);
  }

  /** Jump to a position (e.g. auto match position). Takes effect at the next scheduled time. */
  set position(seconds: number) {
    if (!this.#buffers) return;
    const when = this.#engine.scheduleTime();
    this.#schedule({
      time: when,
      position: wrapIntoRegion(seconds, this.#region),
      rate: this.#last.rate,
    });
    if (this.#direction !== 0) this.#startSource(this.#direction, when);
  }

  get volume(): number {
    return this.#volume;
  }

  setVolume(volume: number): void {
    this.#volume = Math.min(1, Math.max(0, volume));
    const param = this.gain.gain;
    param.cancelScheduledValues(this.#engine.now);
    param.setTargetAtTime(this.#volume * VOLUME_GAIN, this.#engine.now, 0.015);
  }

  /** Loads a new loop; playback restarts on its first downbeat keeping the current rate. */
  async load(url: string, grid?: TrackGrid): Promise<void> {
    const token = ++this.#loadToken;
    this.#stopSource(this.#engine.now);
    this.#direction = 0;
    this.#buffers = null;
    const buffers = await this.#engine.loadBuffers(url);
    if (token !== this.#loadToken) return; // a newer load won the race
    this.#buffers = buffers;
    const duration = buffers.forward.duration;
    this.#region = grid
      ? loopRegion(duration, grid.bpm, grid.beatOffsetSeconds)
      : { start: 0, end: duration, beats: 0, length: duration };
    const when = this.#engine.scheduleTime();
    const rate = effectiveRate(this.#requestedRate);
    this.#timeline = [{ time: when, position: this.#region.start, rate }];
    const direction = Math.sign(rate) as -1 | 0 | 1;
    if (direction !== 0) this.#startSource(direction, when);
  }

  /** Playback rate: 1 = normal, 0 = stopped, negative = backwards. */
  setRate(rate: number): void {
    if (rate === this.#requestedRate) return;
    this.#requestedRate = rate;
    if (!this.#buffers) return;
    const when = this.#engine.scheduleTime();
    const rateF = effectiveRate(rate);
    this.#schedule({ time: when, position: this.positionAt(when), rate: rateF });

    const direction = Math.sign(rateF) as -1 | 0 | 1;
    if (direction === 0) {
      this.#stopSource(when);
      this.#direction = 0;
    } else if (direction !== this.#direction || !this.#source) {
      this.#startSource(direction, when);
    } else {
      this.#source.playbackRate.setValueAtTime(Math.abs(rate), when);
    }
  }

  /** RMS level of the current output (0..~1), for the VU meter. */
  getLevel(): number {
    if (!this.#source) return 0;
    this.#levelData ??= new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(this.#levelData);
    let sum = 0;
    for (const sample of this.#levelData) sum += sample * sample;
    return Math.sqrt(sum / this.#levelData.length);
  }

  dispose(): void {
    this.#loadToken++;
    this.#stopSource(this.#engine.now);
    this.gain.disconnect();
    this.analyser.disconnect();
  }

  #startSource(direction: -1 | 1, when: number): void {
    this.#stopSource(when);
    const buffers = this.#buffers;
    if (!buffers) return;
    const ctx = this.#engine.context;
    const { start, end, length } = this.#region;
    const duration = this.duration;
    const source = ctx.createBufferSource();
    source.buffer = direction > 0 ? buffers.forward : buffers.reverse;
    source.loop = true;
    // In the reversed buffer the loop region is mirrored.
    source.loopStart = direction > 0 ? start : duration - end;
    source.loopEnd = direction > 0 ? end : duration - start;
    const anchor = this.#last;
    source.playbackRate.setValueAtTime(Math.abs(anchor.rate), when);
    source.connect(this.gain);
    const position = anchor.position;
    const offset =
      direction > 0 ? position : source.loopStart + mod(end - position, length || duration);
    source.start(when, offset);
    this.#source = source;
    this.#direction = direction;
  }

  #stopSource(when: number): void {
    const source = this.#source;
    if (!source) return;
    this.#source = null;
    try {
      source.stop(when);
    } catch {
      // already stopped
    }
    source.onended = () => source.disconnect();
  }
}
