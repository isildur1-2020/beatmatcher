/**
 * Minimal Web Audio fakes: enough of AudioContext for the engine/deck code, with a
 * controllable clock (`ctx.currentTime = …`) and inspectable nodes.
 */
import type { DeckAudioPort } from '../src/game/deck.ts';

export class FakeParam {
  value: number;
  readonly events: Array<{ type: string; value: number; time: number }> = [];
  constructor(value: number) {
    this.value = value;
  }
  setValueAtTime(value: number, time: number) {
    this.value = value;
    this.events.push({ type: 'set', value, time });
    return this;
  }
  setTargetAtTime(value: number, time: number) {
    this.value = value;
    this.events.push({ type: 'target', value, time });
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}

export class FakeNode {
  readonly connections: Array<{ node: unknown; output?: number; input?: number }> = [];
  disconnected = false;
  connect(node: unknown, output?: number, input?: number) {
    this.connections.push({ node, output, input });
    return node;
  }
  disconnect() {
    this.disconnected = true;
  }
}

export class FakeBuffer {
  /** True for buffers built with createBuffer (the reversed copy); false for decoded audio. */
  reversedFlag = false;
  readonly numberOfChannels: number;
  readonly length: number;
  readonly sampleRate: number;
  readonly channels: Float32Array[];
  constructor(numberOfChannels: number, length: number, sampleRate: number) {
    this.numberOfChannels = numberOfChannels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }
  get duration() {
    return this.length / this.sampleRate;
  }
  getChannelData(channel: number) {
    return this.channels[channel] as Float32Array;
  }
  copyToChannel(data: Float32Array, channel: number) {
    (this.channels[channel] as Float32Array).set(data);
  }
}

export class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  readonly playbackRate = new FakeParam(1);
  started: { when: number; offset: number } | null = null;
  stopped = false;
  stoppedAt: number | null = null;
  onended: (() => void) | null = null;
  start(when = 0, offset = 0) {
    this.started = { when, offset };
  }
  stop(when = 0) {
    this.stopped = true;
    this.stoppedAt = when;
    this.onended?.();
  }
}

export class FakeGain extends FakeNode {
  readonly gain = new FakeParam(1);
}

export class FakeAnalyser extends FakeNode {
  fftSize = 1024;
  /** Sample value returned for every time-domain sample. */
  level = 0;
  getFloatTimeDomainData(array: Float32Array) {
    array.fill(this.level);
  }
}

export class FakeAudioContext {
  currentTime = 0;
  state: 'suspended' | 'running' | 'closed' = 'suspended';
  readonly destination = new FakeNode();
  readonly sources: FakeSource[] = [];
  readonly analysers: FakeAnalyser[] = [];
  readonly merger = new FakeNode();
  /** Duration of decoded buffers, in seconds. */
  decodedDuration = 8;
  decodeCalls = 0;

  async resume() {
    this.state = 'running';
  }
  async close() {
    this.state = 'closed';
  }
  createChannelMerger() {
    return this.merger;
  }
  createGain() {
    return new FakeGain();
  }
  createAnalyser() {
    const analyser = new FakeAnalyser();
    this.analysers.push(analyser);
    return analyser;
  }
  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  createBuffer(channels: number, length: number, sampleRate: number) {
    const buffer = new FakeBuffer(channels, length, sampleRate);
    buffer.reversedFlag = true;
    return buffer;
  }
  async decodeAudioData(_data: ArrayBuffer) {
    this.decodeCalls++;
    const buffer = new FakeBuffer(2, Math.round(this.decodedDuration * 1000), 1000);
    buffer.getChannelData(0).forEach((_, i, arr) => (arr[i] = i));
    return buffer;
  }
  /** The currently playing (not stopped) source, if any. */
  get activeSources() {
    return this.sources.filter((s) => s.started && !s.stopped);
  }
}

export const asContext = (ctx: FakeAudioContext) => ctx as unknown as AudioContext;

export const okFetch = (async () =>
  new Response(new ArrayBuffer(16), { status: 200 })) as unknown as typeof fetch;

/** Simple deck audio fake for controller tests. */
export class FakeDeckAudio implements DeckAudioPort {
  position = 0;
  duration = 8;
  volume = 0.5;
  rate = 0;
  level = 0;
  loadedUrls: string[] = [];
  failNext = false;
  rates: number[] = [];
  grids: Array<{ bpm: number; beatOffsetSeconds: number } | undefined> = [];
  #resolveLoad: (() => void) | null = null;
  deferLoads = false;

  async load(url: string, grid?: { bpm: number; beatOffsetSeconds: number }) {
    this.loadedUrls.push(url);
    this.grids.push(grid);
    if (this.failNext) {
      this.failNext = false;
      throw new Error('decode failed');
    }
    if (this.deferLoads) await new Promise<void>((r) => (this.#resolveLoad = r));
    this.position = grid?.beatOffsetSeconds ?? 0;
  }
  finishLoad() {
    this.#resolveLoad?.();
  }
  setRate(rate: number) {
    this.rate = rate;
    this.rates.push(rate);
  }
  setVolume(volume: number) {
    this.volume = Math.min(1, Math.max(0, volume));
  }
  getLevel() {
    return this.level;
  }
}
