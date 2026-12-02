import { DEFAULT_SETTINGS } from '@beatmatcher/shared';
import { describe, expect, it, vi } from 'vitest';
import { FakeDeckAudio } from '../../test/fakeAudio.ts';
import { TRACKS, gamePayload, uuid } from '../../test/fixtures.ts';
import { DeckController } from './deck.ts';
import { FrameLoop } from './frameLoop.ts';
import { GameController } from './game.ts';

function setup(payload = gamePayload()) {
  const audio1 = new FakeDeckAudio();
  const audio2 = new FakeDeckAudio();
  const resumeAudio = vi.fn(async () => {});
  const game = new GameController({
    deck1: new DeckController('deck1', audio1),
    deck2: new DeckController('deck2', audio2),
    loadPayload: vi.fn(async () => payload),
    resumeAudio,
    rng: () => 0,
  });
  return { game, audio1, audio2, resumeAudio };
}

const curated = () =>
  gamePayload({
    matchups: [{ id: uuid(900), leftTrackId: TRACKS.b.id, rightTrackId: TRACKS.a.id }],
  });

describe('GameController: library', () => {
  it('loads the payload and configures the decks', async () => {
    const payload = gamePayload({ settings: { ...DEFAULT_SETTINGS, pitchRangePercent: 8 } });
    const { game } = setup(payload);
    await game.init();
    expect(game.state).toMatchObject({ status: 'ready', trackCount: 3, matchupCount: 0 });
    expect(game.decks.deck1.physics.config.pitchRangePercent).toBe(8);
    expect(game.payload).toBe(payload);
  });

  it('reports loading errors', async () => {
    const game = new GameController({
      deck1: new DeckController('deck1', new FakeDeckAudio()),
      deck2: new DeckController('deck2', new FakeDeckAudio()),
      loadPayload: async () => {
        throw new Error('offline');
      },
      resumeAudio: async () => {},
    });
    await game.init();
    expect(game.state).toMatchObject({ status: 'error', error: 'offline' });
    await game.start('freestyle');
    expect(game.state.screen).toBe('intro');
  });
});

describe('GameController: rounds', () => {
  it('start unlocks audio, loads the curated matchup on the right decks and spins up', async () => {
    const { game, audio1, audio2, resumeAudio } = setup(curated());
    await game.init();
    expect(game.state.matchupCount).toBe(1);
    await game.start('freestyle');
    expect(resumeAudio).toHaveBeenCalled();
    expect(game.state.screen).toBe('freestyle');
    expect(audio1.loadedUrls).toEqual([TRACKS.b.url]);
    expect(audio2.loadedUrls).toEqual([TRACKS.a.url]);
    expect(game.decks.deck1.getSnapshot()).toMatchObject({ powerOn: true, motorOn: true });
  });

  it('falls back to library pairs when there are no matchups', async () => {
    const { game } = setup();
    await game.init();
    await game.start('training');
    expect(game.decks.deck1.track).not.toBeNull();
    expect(game.decks.deck2.track).not.toBeNull();
    expect(game.decks.deck1.track?.id).not.toBe(game.decks.deck2.track?.id);
  });

  it('reports when no pair is playable', async () => {
    const { game } = setup(gamePayload({ tracks: [TRACKS.a] }));
    await game.init();
    await game.start('freestyle');
    expect(game.state.roundError).toBe('noTracks');
  });

  it('reports audio load failures', async () => {
    const { game, audio2 } = setup();
    await game.init();
    audio2.failNext = true;
    await game.start('freestyle');
    expect(game.state.roundError).toBe('loadFailed');
    expect(game.state.loadingRound).toBe(false);
  });

  it('ignores start when already playing', async () => {
    const { game, resumeAudio } = setup();
    await game.init();
    await game.start('freestyle');
    await game.start('training');
    expect(resumeAudio).toHaveBeenCalledTimes(1);
    expect(game.state.screen).toBe('freestyle');
  });
});

describe('GameController: freestyle', () => {
  it('toggles BPM visibility only in freestyle', async () => {
    const { game } = setup();
    await game.init();
    game.toggleBpms();
    expect(game.state.showBpms).toBe(false);
    await game.start('freestyle');
    expect(game.bpmsVisible).toBe(false);
    game.toggleBpms();
    expect(game.bpmsVisible).toBe(true);
    game.toggleBpms();
    expect(game.state.showBpms).toBe(false);
  });

  it('auto match pitch makes both decks play at the same tempo', async () => {
    const { game } = setup(curated());
    await game.init();
    await game.start('freestyle');
    for (let i = 0; i < 60; i++) game.tick(1 / 60);
    game.autoMatchPitch();
    const { deck1, deck2 } = game.decks;
    expect(deck1.bpm).toBeCloseTo(deck2.bpm as number, 6);
  });

  it('auto match position puts both records on their first downbeat', async () => {
    const payload = curated();
    payload.tracks = payload.tracks.map((t) =>
      t.id === TRACKS.a.id ? { ...t, beatOffsetMs: 120 } : t,
    );
    const { game, audio1, audio2 } = setup(payload);
    await game.init();
    await game.start('freestyle');
    audio1.position = 3;
    audio2.position = 5;
    game.autoMatchAll();
    expect(audio1.position).toBe(0);
    expect(audio2.position).toBeCloseTo(0.12);
  });

  it('new track replaces one deck with a track that mixes with the other', async () => {
    const { game, audio1 } = setup(curated());
    await game.init();
    await game.start('freestyle');
    await game.newTrack('deck1');
    expect(audio1.loadedUrls).toHaveLength(2);
    expect(game.decks.deck1.track?.id).not.toBe(TRACKS.a.id);
  });

  it('new track and auto match are not available during training', async () => {
    const { game, audio1 } = setup(curated());
    await game.init();
    await game.start('training');
    audio1.position = 2;
    game.autoMatchAll();
    await game.newTrack('deck1');
    expect(audio1.position).toBe(2);
    expect(audio1.loadedUrls).toHaveLength(1);
    expect(game.autoMatchAvailable).toBe(false);
  });
});

describe('GameController: training flow', () => {
  it('analyse → retry → analyse → next', async () => {
    const { game, audio1 } = setup(curated());
    await game.init();
    await game.start('training');
    game.retry();
    expect(game.state.screen).toBe('training');
    game.analyse();
    expect(game.state.screen).toBe('results');
    expect(game.bpmsVisible).toBe(true);
    expect(game.autoMatchAvailable).toBe(true);
    game.retry();
    expect(game.state.screen).toBe('training');
    game.analyse();
    await game.next();
    expect(game.state.screen).toBe('training');
    expect(audio1.loadedUrls).toHaveLength(2);
    await game.next();
    expect(audio1.loadedUrls).toHaveLength(2);
  });

  it('computes stats from both decks', async () => {
    const { game } = setup(curated());
    await game.init();
    expect(game.stats()).toBeNull();
    await game.start('training');
    for (let i = 0; i < 60; i++) game.tick(1 / 60);
    const stats = game.stats();
    expect(stats?.leftBpm).toBeCloseTo(TRACKS.b.bpm);
    expect(stats?.rightBpm).toBeCloseTo(TRACKS.a.bpm);
    expect(stats?.bpmDiff).toBeCloseTo(6);
  });

  it('back to menu stops the decks', async () => {
    const { game } = setup();
    await game.init();
    await game.start('training');
    game.decks.deck1.hold();
    game.backToMenu();
    expect(game.state.screen).toBe('intro');
    expect(game.decks.deck1.getSnapshot()).toMatchObject({ powerOn: false, holding: false });
  });

  it('keymap dialog flag', () => {
    const { game } = setup();
    game.setKeymapOpen(true);
    expect(game.state.keymapOpen).toBe(true);
  });
});

describe('FrameLoop', () => {
  it('ticks the game then notifies subscribers; unsubscribe works', () => {
    const tick = vi.fn();
    const loop = new FrameLoop(tick);
    const cb = vi.fn();
    const off = loop.subscribe(cb);
    loop.step(0.016, 100);
    expect(tick).toHaveBeenCalledWith(0.016);
    expect(cb).toHaveBeenCalledWith(0.016, 100);
    off();
    loop.step(0.016);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('runs on requestAnimationFrame', () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const loop = new FrameLoop(() => {});
    loop.start();
    loop.start();
    expect(raf).toHaveBeenCalledTimes(1);
    const frame = raf.mock.calls[0]![0];
    frame(performance.now() + 16);
    expect(raf).toHaveBeenCalledTimes(2);
    loop.stop();
    expect(cancel).toHaveBeenCalled();
  });
});
