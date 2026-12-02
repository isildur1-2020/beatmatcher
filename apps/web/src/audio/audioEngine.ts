/**
 * Shared Web Audio graph: one AudioContext, and a 2-input channel merger so deck 1 plays
 * in the left ear and deck 2 in the right ear (as in the original game).
 *
 *   deck source → gain → analyser → merger[input = channel] → destination
 */
export interface DeckBuffers {
  forward: AudioBuffer;
  reverse: AudioBuffer;
}

export interface AudioEngineDeps {
  createContext: () => BaseAudioContext;
  fetch: typeof fetch;
  /**
   * How far ahead (seconds) changes are scheduled so they land at an exact audio time.
   * Defaults to max(20 ms, 2 × the device's base latency).
   */
  lookahead?: number;
}

const defaultDeps = (): AudioEngineDeps => ({
  createContext: () => new AudioContext({ latencyHint: 'interactive' }),
  fetch: (...args) => fetch(...args),
});

export const MIN_LOOKAHEAD_SECONDS = 0.02;

/** A reversed copy of the buffer, used for backwards playback when scratching. */
export function reverseBuffer(ctx: BaseAudioContext, buffer: AudioBuffer): AudioBuffer {
  const reversed = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel).slice().reverse();
    reversed.copyToChannel(data, channel);
  }
  return reversed;
}

export class AudioEngine {
  readonly #deps: AudioEngineDeps;
  #ctx: BaseAudioContext | null = null;
  #merger: ChannelMergerNode | null = null;
  readonly #cache = new Map<string, Promise<DeckBuffers>>();
  static readonly CACHE_SIZE = 12;

  constructor(deps: Partial<AudioEngineDeps> = {}) {
    this.#deps = { ...defaultDeps(), ...deps };
  }

  get context(): BaseAudioContext {
    if (!this.#ctx) {
      this.#ctx = this.#deps.createContext();
      this.#merger = this.#ctx.createChannelMerger(2);
      this.#merger.connect(this.#ctx.destination);
    }
    return this.#ctx;
  }

  get now(): number {
    return this.context.currentTime;
  }

  get lookahead(): number {
    if (this.#deps.lookahead !== undefined) return this.#deps.lookahead;
    const base = (this.context as AudioContext).baseLatency ?? 0;
    return Math.max(MIN_LOOKAHEAD_SECONDS, base * 2);
  }

  /** Audio time at which a change requested now will be applied. */
  scheduleTime(): number {
    return this.now + this.lookahead;
  }

  /** Browsers only allow audio after a user gesture: call this from a click/keypress handler. */
  async resume(): Promise<void> {
    const ctx = this.context as AudioContext;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') await ctx.resume();
  }

  /** Route a deck's output to the left (0) or right (1) channel. */
  connectToChannel(node: AudioNode, channel: 0 | 1): void {
    void this.context;
    node.connect(this.#merger as ChannelMergerNode, 0, channel);
  }

  /** Download + decode + build the reversed copy. Results are cached (small LRU). */
  loadBuffers(url: string): Promise<DeckBuffers> {
    const cached = this.#cache.get(url);
    if (cached) {
      this.#cache.delete(url);
      this.#cache.set(url, cached);
      return cached;
    }
    const promise = this.#decode(url);
    this.#cache.set(url, promise);
    promise.catch(() => this.#cache.delete(url));
    while (this.#cache.size > AudioEngine.CACHE_SIZE) {
      const oldest = this.#cache.keys().next().value as string;
      this.#cache.delete(oldest);
    }
    return promise;
  }

  async #decode(url: string): Promise<DeckBuffers> {
    const response = await this.#deps.fetch(url);
    if (!response.ok) throw new Error(`Audio download failed (${response.status}): ${url}`);
    const data = await response.arrayBuffer();
    const ctx = this.context;
    const forward = await ctx.decodeAudioData(data);
    return { forward, reverse: reverseBuffer(ctx, forward) };
  }

  async close(): Promise<void> {
    this.#cache.clear();
    const ctx = this.#ctx as AudioContext | null;
    if (ctx && typeof ctx.close === 'function') await ctx.close();
    this.#ctx = null;
    this.#merger = null;
  }
}
