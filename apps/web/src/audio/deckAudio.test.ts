import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, asContext, okFetch } from '../../test/fakeAudio.ts';
import { heardPosition } from '../../test/heardPosition.ts';
import { AudioEngine, MIN_LOOKAHEAD_SECONDS, reverseBuffer } from './audioEngine.ts';
import { DeckAudio, VOLUME_GAIN, effectiveRate } from './deckAudio.ts';

let ctx: FakeAudioContext;
let engine: AudioEngine;
const GRID_120 = { bpm: 120, beatOffsetSeconds: 0 };

beforeEach(() => {
  ctx = new FakeAudioContext();
  // lookahead 0 keeps the arithmetic of the basic tests simple; scheduling has its own tests
  engine = new AudioEngine({ createContext: () => asContext(ctx), fetch: okFetch, lookahead: 0 });
});

describe('AudioEngine', () => {
  it('creates the context lazily with a stereo merger to the destination', () => {
    expect(engine.context).toBe(asContext(ctx));
    expect(ctx.merger.connections[0]?.node).toBe(ctx.destination);
  });

  it('resumes a suspended context', async () => {
    await engine.resume();
    expect(ctx.state).toBe('running');
  });

  it('schedules changes ahead by max(20 ms, 2 × base latency)', () => {
    const e = new AudioEngine({ createContext: () => asContext(ctx), fetch: okFetch });
    expect(e.lookahead).toBe(MIN_LOOKAHEAD_SECONDS);
    (ctx as unknown as { baseLatency: number }).baseLatency = 0.03;
    expect(e.lookahead).toBeCloseTo(0.06);
    ctx.currentTime = 5;
    expect(e.scheduleTime()).toBeCloseTo(5.06);
  });

  it('caches decoded buffers per url and evicts the oldest', async () => {
    const a1 = await engine.loadBuffers('/a.mp3');
    const a2 = await engine.loadBuffers('/a.mp3');
    expect(a1).toBe(a2);
    expect(ctx.decodeCalls).toBe(1);
    for (let i = 0; i < AudioEngine.CACHE_SIZE + 1; i++) await engine.loadBuffers(`/x${i}.mp3`);
    await engine.loadBuffers('/a.mp3');
    expect(ctx.decodeCalls).toBe(AudioEngine.CACHE_SIZE + 3);
  });

  it('fails on HTTP errors and does not cache failures', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('nope', { status: 404 }))
      .mockResolvedValueOnce(new Response(new ArrayBuffer(4)));
    const e = new AudioEngine({ createContext: () => asContext(ctx), fetch: fetchMock });
    await expect(e.loadBuffers('/missing.mp3')).rejects.toThrow('404');
    await expect(e.loadBuffers('/missing.mp3')).resolves.toBeTruthy();
  });

  it('reverseBuffer mirrors every channel', () => {
    const forward = ctx.createBuffer(2, 4, 4);
    forward.copyToChannel(new Float32Array([1, 2, 3, 4]), 0);
    const reversed = reverseBuffer(asContext(ctx), forward as unknown as AudioBuffer);
    expect(Array.from(reversed.getChannelData(0))).toEqual([4, 3, 2, 1]);
  });

  it('close releases the context', async () => {
    void engine.context;
    await engine.close();
    expect(ctx.state).toBe('closed');
  });
});

describe('DeckAudio: playback', () => {
  it('routes deck 1 to the left channel and deck 2 to the right', () => {
    new DeckAudio(engine, 0);
    new DeckAudio(engine, 1);
    const [left, right] = ctx.analysers;
    expect(left?.connections[0]).toMatchObject({ node: ctx.merger, output: 0, input: 0 });
    expect(right?.connections[0]).toMatchObject({ node: ctx.merger, output: 0, input: 1 });
  });

  it('stays silent until a rate is set, then plays forwards from the first downbeat', async () => {
    const deck = new DeckAudio(engine, 0);
    await deck.load('/loop.mp3', GRID_120);
    expect(deck.loaded).toBe(true);
    expect(deck.duration).toBe(8);
    expect(ctx.activeSources).toHaveLength(0);
    deck.setRate(1);
    const [source] = ctx.activeSources;
    expect(source?.loop).toBe(true);
    expect(source?.started?.offset).toBe(0);
    expect(source?.playbackRate.value).toBe(1);
  });

  it('tracks the position with the audio clock and the rate', async () => {
    const deck = new DeckAudio(engine, 0);
    await deck.load('/loop.mp3', GRID_120);
    deck.setRate(1);
    ctx.currentTime = 2;
    expect(deck.position).toBeCloseTo(2);
    deck.setRate(0.5);
    ctx.currentTime = 4;
    expect(deck.position).toBeCloseTo(3);
    ctx.currentTime = 14; // 3 + 10·0.5 = 8 → wraps to 0
    expect(deck.position).toBeCloseTo(0);
  });

  it('changes speed in place while the direction is unchanged', async () => {
    const deck = new DeckAudio(engine, 0);
    await deck.load('/loop.mp3', GRID_120);
    deck.setRate(1);
    deck.setRate(1.05);
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.sources[0]?.playbackRate.value).toBe(1.05);
    deck.setRate(1.05);
    expect(ctx.sources[0]?.playbackRate.events).toHaveLength(2);
  });

  it('switches to the reversed buffer when scratching backwards', async () => {
    const deck = new DeckAudio(engine, 0);
    await deck.load('/loop.mp3', GRID_120);
    deck.setRate(1);
    ctx.currentTime = 3;
    deck.setRate(-2);
    const [old, backwards] = ctx.sources;
    expect(old?.stopped).toBe(true);
    expect(backwards?.playbackRate.value).toBe(2);
    expect(backwards?.started?.offset).toBeCloseTo(8 - 3);
    ctx.currentTime = 4;
    expect(deck.position).toBeCloseTo(1);
  });

  it('stops the source at rate 0 and resumes from the same place', async () => {
    const deck = new DeckAudio(engine, 0);
    await deck.load('/loop.mp3', GRID_120);
    deck.setRate(1);
    ctx.currentTime = 1.5;
    deck.setRate(0);
    expect(ctx.activeSources).toHaveLength(0);
    ctx.currentTime = 10;
    expect(deck.position).toBeCloseTo(1.5);
    deck.setRate(1);
    expect(ctx.activeSources[0]?.started?.offset).toBeCloseTo(1.5);
  });

  it('can jump to a position (auto match position)', async () => {
    const deck = new DeckAudio(engine, 0);
    await deck.load('/loop.mp3', GRID_120);
    deck.setRate(1);
    ctx.currentTime = 5;
    deck.position = 0.25;
    expect(deck.position).toBeCloseTo(0.25);
    expect(ctx.activeSources[0]?.started?.offset).toBeCloseTo(0.25);
    deck.position = -1;
    expect(deck.position).toBeCloseTo(7);
  });

  it('ignores positions and rates before a track is loaded', () => {
    const deck = new DeckAudio(engine, 0);
    deck.position = 3;
    expect(deck.position).toBe(0);
    deck.setRate(1);
    expect(ctx.sources).toHaveLength(0);
    expect(deck.rate).toBe(1);
  });

  it('keeps the current rate when a new track is loaded', async () => {
    const deck = new DeckAudio(engine, 0);
    await deck.load('/a.mp3', GRID_120);
    deck.setRate(1.02);
    await deck.load('/b.mp3', GRID_120);
    expect(ctx.activeSources).toHaveLength(1);
    expect(ctx.activeSources[0]?.playbackRate.value).toBe(Math.fround(1.02));
    expect(deck.position).toBeCloseTo(0);
  });

  it('only the latest of two concurrent loads wins', async () => {
    const deck = new DeckAudio(engine, 0);
    const first = deck.load('/slow.mp3', GRID_120);
    const second = deck.load('/fast.mp3', GRID_120);
    await Promise.all([first, second]);
    expect(deck.loaded).toBe(true);
  });

  it('maps volume to gain (0.5 = unity) and clamps', () => {
    const deck = new DeckAudio(engine, 0);
    deck.setVolume(0.75);
    expect(deck.volume).toBe(0.75);
    expect(deck.gain.gain.value).toBe(0.75 * VOLUME_GAIN);
    deck.setVolume(3);
    expect(deck.volume).toBe(1);
  });

  it('reports the RMS level only while playing', async () => {
    const deck = new DeckAudio(engine, 0);
    await deck.load('/loop.mp3', GRID_120);
    ctx.analysers[0]!.level = 0.5;
    expect(deck.getLevel()).toBe(0);
    deck.setRate(1);
    expect(deck.getLevel()).toBeCloseTo(0.5);
  });

  it('dispose stops and disconnects everything', async () => {
    const deck = new DeckAudio(engine, 0);
    await deck.load('/loop.mp3', GRID_120);
    deck.setRate(1);
    deck.dispose();
    expect(ctx.activeSources).toHaveLength(0);
    expect(ctx.analysers[0]?.disconnected).toBe(true);
  });
});

describe('DeckAudio: exact beat grid', () => {
  it('loops exactly N beats, trimming encoder padding at the end', async () => {
    ctx.decodedDuration = 8.03; // 16 beats at 120 BPM + 30 ms of padding
    const deck = new DeckAudio(engine, 0);
    await deck.load('/padded.mp3', GRID_120);
    expect(deck.region).toMatchObject({ start: 0, end: 8, beats: 16, length: 8 });
    deck.setRate(1);
    const [source] = ctx.activeSources;
    expect(source).toMatchObject({ loopStart: 0, loopEnd: 8 });
    ctx.currentTime = 8.5; // the padding is never played: 8.5 s later we are half a second in
    expect(deck.position).toBeCloseTo(0.5);
  });

  it('starts on the first downbeat and loops from it', async () => {
    ctx.decodedDuration = 8.03;
    const deck = new DeckAudio(engine, 0);
    await deck.load('/late.mp3', { bpm: 120, beatOffsetSeconds: 0.25 });
    expect(deck.region).toMatchObject({ start: 0.25, beats: 15, end: 7.75 });
    expect(deck.position).toBeCloseTo(0.25);
    deck.setRate(1);
    expect(ctx.activeSources[0]?.started?.offset).toBeCloseTo(0.25);
    ctx.currentTime = 7.5;
    expect(deck.position).toBeCloseTo(0.25);
  });

  it('mirrors the loop region in the reversed buffer', async () => {
    ctx.decodedDuration = 8.03;
    const deck = new DeckAudio(engine, 0);
    await deck.load('/late.mp3', { bpm: 120, beatOffsetSeconds: 0.25 });
    deck.setRate(1);
    ctx.currentTime = 1;
    deck.setRate(-1);
    const backwards = ctx.activeSources[0]!;
    expect(backwards.loopStart).toBeCloseTo(8.03 - 7.75);
    expect(backwards.loopEnd).toBeCloseTo(8.03 - 0.25);
    expect(heardPosition(ctx, 1.5, 8.03)).toBeCloseTo(deck.positionAt(1.5));
  });

  it('without grid information the whole file loops', async () => {
    const deck = new DeckAudio(engine, 0);
    await deck.load('/plain.mp3');
    expect(deck.region).toMatchObject({ start: 0, end: 8, beats: 0 });
  });
});

describe('DeckAudio: scheduled changes', () => {
  it('applies changes at now + lookahead and keeps the old rate until then', async () => {
    const e = new AudioEngine({
      createContext: () => asContext(ctx),
      fetch: okFetch,
      lookahead: 0.02,
    });
    const deck = new DeckAudio(e, 0);
    await deck.load('/loop.mp3', GRID_120);
    deck.setRate(1);
    expect(ctx.sources[0]?.started?.when).toBeCloseTo(0.02);
    ctx.currentTime = 1;
    deck.setRate(1.1);
    const event = ctx.sources[0]!.playbackRate.events.at(-1)!;
    expect(event.time).toBeCloseTo(1.02);
    // before the change lands, the old rate still applies
    expect(deck.positionAt(1.01)).toBeCloseTo(0.99);
    expect(deck.positionAt(1.12)).toBeCloseTo(1 + 0.1 * 1.1);
  });

  it('models the rate in float32 exactly like the audio thread', () => {
    expect(effectiveRate(0.9995183210000002)).toBe(Math.fround(0.9995183210000002));
    expect(effectiveRate(-1.3)).toBe(-Math.fround(1.3));
    expect(effectiveRate(0)).toBe(0);
  });

  it('two decks jumping to their downbeat in the same instant restart in the same audio frame', async () => {
    const e = new AudioEngine({
      createContext: () => asContext(ctx),
      fetch: okFetch,
      lookahead: 0.02,
    });
    const a = new DeckAudio(e, 0);
    const b = new DeckAudio(e, 1);
    await a.load('/a.mp3', GRID_120);
    await b.load('/b.mp3', GRID_120);
    a.setRate(1);
    b.setRate(1.01);
    ctx.currentTime = 3.3;
    a.position = 0;
    b.position = 0;
    const [sa, sb] = ctx.activeSources;
    expect(sa?.started?.when).toBe(sb?.started?.when);
  });
});
