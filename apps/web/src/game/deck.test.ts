import { describe, expect, it, vi } from 'vitest';
import { FakeDeckAudio } from '../../test/fakeAudio.ts';
import { publicTrack } from '../../test/fixtures.ts';
import { DeckController } from './deck.ts';

const FRAME = 1 / 60;
const run = (deck: DeckController, seconds: number) => {
  for (let t = 0; t < seconds; t += FRAME) deck.tick(FRAME);
};

function setup() {
  const audio = new FakeDeckAudio();
  const deck = new DeckController('deck1', audio);
  return { audio, deck };
}

describe('DeckController', () => {
  it('loads a track and exposes loading state to subscribers', async () => {
    const { audio, deck } = setup();
    const listener = vi.fn();
    deck.subscribe(listener);
    const track = publicTrack({ bpm: 128 });
    const loading = deck.load(track);
    expect(deck.getSnapshot()).toMatchObject({ track, loading: true });
    await loading;
    expect(deck.getSnapshot().loading).toBe(false);
    expect(audio.loadedUrls).toEqual([track.url]);
    expect(listener).toHaveBeenCalled();
  });

  it('reports load errors and rethrows', async () => {
    const { audio, deck } = setup();
    audio.failNext = true;
    await expect(deck.load(publicTrack())).rejects.toThrow('decode failed');
    expect(deck.getSnapshot()).toMatchObject({ loading: false, error: 'decode failed' });
  });

  it('ignores the result of a stale load', async () => {
    const { audio, deck } = setup();
    audio.deferLoads = true;
    const first = deck.load(publicTrack({ title: 'first' }));
    audio.deferLoads = false;
    await deck.load(publicTrack({ title: 'second' }));
    audio.finishLoad();
    await first;
    expect(deck.getSnapshot().track?.title).toBe('second');
    expect(deck.getSnapshot().loading).toBe(false);
  });

  it('pushes the playback rate to the audio only when it changes', () => {
    const { audio, deck } = setup();
    deck.start();
    run(deck, 1);
    expect(audio.rate).toBe(1);
    const count = audio.rates.length;
    run(deck, 0.5);
    expect(audio.rates.length).toBe(count);
  });

  it('power / motor / stop', () => {
    const { audio, deck } = setup();
    deck.toggleMotor();
    expect(deck.getSnapshot().motorOn).toBe(false);
    deck.togglePower();
    deck.setMotor(true);
    expect(deck.getSnapshot()).toMatchObject({ powerOn: true, motorOn: true });
    run(deck, 1);
    deck.stop();
    expect(deck.getSnapshot().powerOn).toBe(false);
    run(deck, 5);
    expect(audio.rate).toBe(0);
    deck.setPower(true);
    deck.toggleMotor();
    expect(deck.getSnapshot().motorOn).toBe(true);
  });

  it('pitch, nudge and bpm', async () => {
    const { deck } = setup();
    expect(deck.bpm).toBeNull();
    await deck.load(publicTrack({ bpm: 100 }));
    deck.start();
    run(deck, 1);
    deck.setPitch(1.05);
    expect(deck.bpm).toBeCloseTo(105);
    deck.nudgePitch(0.01);
    expect(deck.getSnapshot().sliderPitch).toBeCloseTo(1.06);
  });

  it('hold, scratch, release and bend', () => {
    const { audio, deck } = setup();
    deck.start();
    run(deck, 1);
    deck.hold();
    deck.scratch(-40);
    deck.tick(FRAME);
    expect(audio.rate).toBeLessThan(0);
    deck.release();
    run(deck, 0.2);
    expect(audio.rate).toBe(1);
    deck.setBend(1);
    run(deck, 0.1);
    expect(audio.rate).toBeGreaterThan(1);
    expect(deck.getSnapshot().bend).toBe(1);
  });

  it('volume is clamped and nudged', () => {
    const { audio, deck } = setup();
    deck.setVolume(2);
    expect(audio.volume).toBe(1);
    deck.nudgeVolume(-0.25);
    expect(deck.getSnapshot().volume).toBe(0.75);
  });

  it('offset and level go to the audio', () => {
    const { audio, deck } = setup();
    deck.offset = 1.25;
    expect(audio.position).toBe(1.25);
    expect(deck.offset).toBe(1.25);
    audio.level = 0.3;
    expect(deck.level()).toBe(0.3);
  });

  it('setConfig narrows the pitch range', () => {
    const { deck } = setup();
    deck.setPitch(1.1);
    deck.setConfig({ pitchRangePercent: 5 });
    expect(deck.getSnapshot().sliderPitch).toBeCloseTo(1.05);
  });

  it('unsubscribe stops notifications', () => {
    const { deck } = setup();
    const listener = vi.fn();
    const off = deck.subscribe(listener);
    off();
    deck.togglePower();
    expect(listener).not.toHaveBeenCalled();
  });
});
