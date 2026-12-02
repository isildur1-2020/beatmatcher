import { LEVELS, getLevel, phaseLagSeconds } from '@beatmatcher/engine';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, FakeDeckAudio, asContext, okFetch } from '../../test/fakeAudio.ts';
import { AudioEngine } from '../audio/audioEngine.ts';
import { DeckAudio } from '../audio/deckAudio.ts';
import { LEVEL_TRACKS, levelPayload } from '../../test/fixtures.ts';
import { performAction } from '../keyboard/actions.ts';
import { DeckController, PITCH_FINE_STEP } from './deck.ts';
import { GameController } from './game.ts';
import { isUnlocked, totalStars, useProgressStore } from './progress.ts';

function setup(payload = levelPayload(), rng: () => number = () => 0.5) {
  const audio1 = new FakeDeckAudio();
  const audio2 = new FakeDeckAudio();
  const record = vi.fn((_id: string, _stars: number) => true);
  const game = new GameController({
    deck1: new DeckController('deck1', audio1),
    deck2: new DeckController('deck2', audio2),
    loadPayload: async () => payload,
    resumeAudio: async () => {},
    progress: { record },
    rng,
  });
  return { game, audio1, audio2, record };
}

const run = (game: GameController, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) game.tick(1 / 60);
};

async function playing(levelId: Parameters<GameController['startLevel']>[0], rng?: () => number) {
  const ctx = setup(levelPayload(), rng);
  await ctx.game.init();
  ctx.game.openLevels();
  await ctx.game.startLevel(levelId);
  run(ctx.game, 1);
  return ctx;
}

describe('levels: navigation', () => {
  it('intro → levels → briefing → level', async () => {
    const { game } = setup();
    await game.init();
    game.openLevels();
    expect(game.state.screen).toBe('levels');
    game.openBriefing('tempo');
    expect(game.state.briefing).toBe('tempo');
    await game.startLevel('tempo');
    expect(game.state).toMatchObject({ screen: 'level', level: 'tempo', briefing: null });
    game.backToLevels();
    expect(game.state.screen).toBe('levels');
    expect(game.decks.deck1.getSnapshot().powerOn).toBe(false);
  });

  it('cannot open levels before the library is ready', () => {
    const { game } = setup();
    game.openLevels();
    expect(game.state.screen).toBe('intro');
  });
});

describe('levels: setup of a round', () => {
  it('tempo level: deck 1 is a locked reference at 0 %, deck 2 is active and free', async () => {
    const { game } = await playing('tempo');
    const { deck1, deck2 } = game.decks;
    expect(deck1.getSnapshot()).toMatchObject({ pitchLocked: true, sliderPitch: 1 });
    expect(deck2.getSnapshot().pitchLocked).toBe(false);
    expect(game.state.activeDeck).toBe('deck2');
    expect(game.controllableDecks).toEqual(['deck2']);
    game.setActiveDeck('deck1');
    expect(game.state.activeDeck).toBe('deck2');
    expect(game.bpmsVisible).toBe(true);
    // the pair respects the level: 1.5–4 % apart, both drums, never a doubtful loop
    const diff =
      Math.abs(deck1.track!.bpm - deck2.track!.bpm) / ((deck1.track!.bpm + deck2.track!.bpm) / 2);
    expect(diff * 100).toBeGreaterThanOrEqual(1.5);
    expect(diff * 100).toBeLessThanOrEqual(4);
  });

  it('never uses doubtful loops', async () => {
    for (let i = 0; i < 30; i++) {
      const { game } = await playing('tempo', () => (i + 0.5) / 30);
      expect(game.decks.deck1.track?.gridStatus).not.toBe('doubtful');
      expect(game.decks.deck2.track?.gridStatus).not.toBe('doubtful');
    }
  });

  it('phase level: same BPM, pitch locked on both decks, deck 2 starts off the beat', async () => {
    const { game, audio2 } = await playing('phase', () => 0.5);
    expect(game.decks.deck1.track?.bpm).toBe(game.decks.deck2.track?.bpm);
    expect(game.decks.deck1.pitchLocked).toBe(true);
    expect(game.decks.deck2.pitchLocked).toBe(true);
    const bpm = game.decks.deck2.track!.bpm;
    const level = getLevel('phase');
    const expectedFraction =
      level.startPhaseOffset[0] + 0.5 * (level.startPhaseOffset[1] - level.startPhaseOffset[0]);
    expect(audio2.position).toBeCloseTo((expectedFraction * 60) / bpm);
    // locked pitch ignores the player, bends still work
    game.decks.deck2.nudgePitch(0.01);
    expect(game.decks.deck2.getSnapshot().sliderPitch).toBe(1);
    game.decks.deck2.setBend(1);
    expect(game.decks.deck2.getSnapshot().bend).toBe(1);
  });

  it('both-deck levels let the player switch the active deck', async () => {
    const { game } = await playing('bigJumps');
    expect(game.controllableDecks).toEqual(['deck1', 'deck2']);
    game.toggleActiveDeck();
    expect(game.state.activeDeck).toBe('deck1');
    expect(game.decks.deck1.pitchLocked).toBe(false);
    expect(game.bpmsVisible).toBe(false);
  });

  it('reports when the library has no pair for the level', async () => {
    const { game } = setup(levelPayload({ tracks: [LEVEL_TRACKS.ref120, LEVEL_TRACKS.far138] }));
    await game.init();
    game.openLevels();
    await game.startLevel('tempo');
    expect(game.state).toMatchObject({
      screen: 'levels',
      roundError: 'noLevelTracks',
      briefing: 'tempo',
    });
  });
});

describe('levels: grading', () => {
  it('matching deck 2 exactly with W/S earns three stars and is recorded', async () => {
    const { game, record } = await playing('tempo');
    const { deck1, deck2 } = game.decks;
    const target = deck1.track!.bpm / deck2.track!.bpm;
    const steps = Math.round((target - 1) / PITCH_FINE_STEP);
    const key = steps > 0 ? 'active.pitchUp' : 'active.pitchDown';
    for (let i = 0; i < Math.abs(steps); i++) performAction(game, key, 'down');
    run(game, 0.2);
    performAction(game, 'training.analyse', 'down');
    const outcome = game.state.levelOutcome!;
    expect(game.state.screen).toBe('levelResult');
    expect(outcome).toMatchObject({ passed: true, stars: 3, levelId: 'tempo', timedOut: false });
    expect(outcome.bpmErrorPercent).toBeLessThan(0.05);
    expect(record).toHaveBeenCalledWith('tempo', 3);
    expect(game.bpmsVisible).toBe(true);
  });

  it('a mix left untouched fails with a concrete tempo hint', async () => {
    const { game } = await playing('tempo');
    const outcome = game.checkLevel()!;
    expect(outcome.passed).toBe(false);
    const hint = outcome.hints.find((h) => h.kind === 'tempo');
    expect(hint).toBeDefined();
    if (hint?.kind === 'tempo') expect(hint.steps).toBeGreaterThan(10);
  });

  it('the phase level is solved by nudging deck 2 into place (real audio timing)', async () => {
    const ctx = new FakeAudioContext();
    const engine = new AudioEngine({
      createContext: () => asContext(ctx),
      fetch: okFetch,
      lookahead: 0,
    });
    const game = new GameController({
      deck1: new DeckController('deck1', new DeckAudio(engine, 0)),
      deck2: new DeckController('deck2', new DeckAudio(engine, 1)),
      loadPayload: async () => levelPayload(),
      resumeAudio: async () => {},
      rng: () => 0.5,
    });
    const tick = () => {
      ctx.currentTime += 1 / 60;
      game.tick(1 / 60);
    };
    await game.init();
    game.openLevels();
    await game.startLevel('phase');
    for (let i = 0; i < 60; i++) tick();
    expect(game.stats()!.totalMismatchPercent).toBeGreaterThan(12);

    // a "player" listening: tap ← / → towards the beat until the kicks line up
    const timing = (id: 'deck1' | 'deck2') => {
      const deck = game.decks[id];
      return {
        baseBpm: deck.track!.bpm,
        pitch: deck.physics.pitch,
        offsetSeconds: deck.offset,
        beatOffsetSeconds: deck.track!.beatOffsetMs / 1000,
      };
    };
    for (let i = 0; i < 3000; i++) {
      const lag = phaseLagSeconds(timing('deck1'), timing('deck2'));
      if (Math.abs(lag) < 0.002) break;
      performAction(game, lag > 0 ? 'active.bendForward' : 'active.bendBack', 'down');
      tick();
      performAction(game, lag > 0 ? 'active.bendForward' : 'active.bendBack', 'up');
      tick();
    }
    for (let i = 0; i < 12; i++) tick();
    const outcome = game.checkLevel()!;
    expect(outcome.passed).toBe(true);
    expect(outcome.stars).toBe(3);
  });

  it('timed levels are checked automatically when the time runs out', async () => {
    const { game } = await playing('timeAttack');
    expect(game.levelTimeLeft).toBeLessThan(45);
    run(game, 45);
    expect(game.state.screen).toBe('levelResult');
    expect(game.state.levelOutcome?.timedOut).toBe(true);
    expect(game.levelTimeLeft).toBe(0);
  });

  it('next level only after passing; retry keeps the same tracks', async () => {
    const { game } = await playing('tempo');
    const tracks = [game.decks.deck1.track?.id, game.decks.deck2.track?.id];
    game.checkLevel();
    game.goToNextLevel();
    expect(game.state.screen).toBe('levelResult');
    game.retryLevel();
    expect([game.decks.deck1.track?.id, game.decks.deck2.track?.id]).toEqual(tracks);
    expect(game.decks.deck2.getSnapshot().sliderPitch).toBe(1);
    // force a pass and move on
    game.decks.deck2.setPitch(game.decks.deck1.track!.bpm / game.decks.deck2.track!.bpm, true);
    run(game, 0.2);
    expect(game.checkLevel()?.passed).toBe(true);
    game.goToNextLevel();
    expect(game.state).toMatchObject({ screen: 'levels', briefing: 'phase' });
  });

  it('keys in a level: H checks, J retries, Esc goes back to the level list', async () => {
    const { game } = await playing('tempo');
    expect(performAction(game, 'deck1.pitchUp', 'down')).toBe(true); // swallowed, reference deck
    expect(game.decks.deck1.getSnapshot().sliderPitch).toBe(1);
    performAction(game, 'training.analyse', 'down');
    expect(game.state.screen).toBe('levelResult');
    performAction(game, 'training.retry', 'down');
    expect(game.state.screen).toBe('level');
    performAction(game, 'app.menu', 'down');
    expect(game.state.screen).toBe('levels');
  });
});

describe('progress', () => {
  beforeEach(() => useProgressStore.setState({ stars: {} }));

  it('keeps the best result per level', () => {
    const { record } = useProgressStore.getState();
    expect(record('tempo', 1)).toBe(true);
    expect(record('tempo', 3)).toBe(true);
    expect(record('tempo', 2)).toBe(false);
    expect(useProgressStore.getState().stars.tempo).toBe(3);
  });

  it('unlocks levels one at a time', () => {
    expect(isUnlocked('tempo', {})).toBe(true);
    expect(isUnlocked('phase', {})).toBe(false);
    expect(isUnlocked('phase', { tempo: 1 })).toBe(true);
    expect(isUnlocked('nope' as never, {})).toBe(false);
    expect(totalStars({ tempo: 3, phase: 2 })).toBe(5);
    expect(LEVELS).toHaveLength(8);
  });

  it('persists and ignores corrupt saved data', async () => {
    useProgressStore.getState().record('tempo', 2);
    expect(JSON.parse(localStorage.getItem('bm.progress') ?? '{}').state.stars).toEqual({
      tempo: 2,
    });
    localStorage.setItem(
      'bm.progress',
      JSON.stringify({ state: { stars: { tempo: 9, phase: 2, bogus: 3 } }, version: 0 }),
    );
    await useProgressStore.persist.rehydrate();
    expect(useProgressStore.getState().stars).toEqual({ phase: 2 });
    useProgressStore.getState().reset();
    expect(useProgressStore.getState().stars).toEqual({});
  });
});
