import { type ActionId, BUILTIN_KEYMAP, buildKeyIndex } from '@beatmatcher/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDeckAudio } from '../../test/fakeAudio.ts';
import { TRACKS, gamePayload, uuid } from '../../test/fixtures.ts';
import { DeckController, PITCH_COARSE_STEP, PITCH_FINE_STEP, VOLUME_STEP } from '../game/deck.ts';
import { GameController } from '../game/game.ts';
import { performAction } from './actions.ts';
import { labelForCode, loadKeyboardLayout, useLayoutStore } from './keyLabels.ts';
import { selectKeymap, useKeymapStore } from './keymapStore.ts';
import { createKeyboardHandler, isTypingTarget, keyCapture } from './useKeyboardControls.ts';

async function playingGame(screen: 'freestyle' | 'training' = 'freestyle') {
  const game = new GameController({
    deck1: new DeckController('deck1', new FakeDeckAudio()),
    deck2: new DeckController('deck2', new FakeDeckAudio()),
    loadPayload: async () =>
      gamePayload({
        matchups: [{ id: uuid(901), leftTrackId: TRACKS.a.id, rightTrackId: TRACKS.b.id }],
      }),
    resumeAudio: async () => {},
    rng: () => 0,
  });
  await game.init();
  await game.start(screen);
  for (let i = 0; i < 60; i++) game.tick(1 / 60);
  return game;
}

const key = (code: string, init: KeyboardEventInit = {}, type = 'keydown') =>
  new KeyboardEvent(type, { code, cancelable: true, ...init });

describe('performAction: decks', () => {
  it('controls power, motor, pitch, volume of the right deck', async () => {
    const game = await playingGame();
    const d1 = game.decks.deck1;
    const d2 = game.decks.deck2;

    performAction(game, 'deck1.startStop', 'down');
    expect(d1.getSnapshot().motorOn).toBe(false);
    expect(d2.getSnapshot().motorOn).toBe(true);
    performAction(game, 'deck1.power', 'down');
    expect(d1.getSnapshot().powerOn).toBe(false);

    performAction(game, 'deck2.pitchUp', 'down');
    expect(d2.getSnapshot().sliderPitch).toBeCloseTo(1 + PITCH_FINE_STEP);
    performAction(game, 'deck2.pitchDownCoarse', 'down');
    expect(d2.getSnapshot().sliderPitch).toBeCloseTo(1 + PITCH_FINE_STEP - PITCH_COARSE_STEP);
    performAction(game, 'deck2.pitchDown', 'down');
    performAction(game, 'deck2.pitchUpCoarse', 'down');
    performAction(game, 'deck2.pitchReset', 'down');
    expect(d2.getSnapshot().sliderPitch).toBe(1);

    performAction(game, 'deck2.volumeUp', 'down');
    expect(d2.getSnapshot().volume).toBeCloseTo(0.5 + VOLUME_STEP);
    performAction(game, 'deck2.volumeDown', 'down');
    performAction(game, 'deck2.volumeDown', 'down');
    expect(d2.getSnapshot().volume).toBeCloseTo(0.5 - VOLUME_STEP);
  });

  it('hold actions start on key down and stop on key up', async () => {
    const game = await playingGame();
    const d1 = game.decks.deck1;
    performAction(game, 'deck1.brake', 'down');
    expect(d1.getSnapshot().holding).toBe(true);
    performAction(game, 'deck1.brake', 'up');
    expect(d1.getSnapshot().holding).toBe(false);
    performAction(game, 'deck1.bendForward', 'down');
    expect(d1.getSnapshot().bend).toBe(1);
    performAction(game, 'deck1.bendForward', 'up');
    performAction(game, 'deck1.bendBack', 'down');
    expect(d1.getSnapshot().bend).toBe(-1);
    performAction(game, 'deck1.bendBack', 'up');
    expect(d1.getSnapshot().bend).toBe(0);
    expect(performAction(game, 'deck1.power', 'up')).toBe(false);
  });

  it('load track works in freestyle', async () => {
    const game = await playingGame();
    const spy = vi.spyOn(game, 'newTrack');
    performAction(game, 'deck2.loadTrack', 'down');
    expect(spy).toHaveBeenCalledWith('deck2');
  });

  it('deck keys do nothing on the intro screen', async () => {
    const game = await playingGame();
    game.backToMenu();
    expect(performAction(game, 'deck1.power', 'down')).toBe(false);
    expect(game.decks.deck1.getSnapshot().powerOn).toBe(false);
  });
});

describe('performAction: global', () => {
  it('starts modes from the intro', async () => {
    const game = await playingGame();
    game.backToMenu();
    const start = vi.spyOn(game, 'start');
    expect(performAction(game, 'mode.training', 'down')).toBe(true);
    expect(start).toHaveBeenCalledWith('training');
    performAction(game, 'mode.freestyle', 'down');
    expect(start).toHaveBeenCalledWith('freestyle');
  });

  it('auto match and BPM toggle in freestyle', async () => {
    const game = await playingGame();
    const all = vi.spyOn(game, 'autoMatchAll');
    const pitch = vi.spyOn(game, 'autoMatchPitch');
    const pos = vi.spyOn(game, 'autoMatchPosition');
    expect(performAction(game, 'match.all', 'down')).toBe(true);
    performAction(game, 'match.pitch', 'down');
    performAction(game, 'match.position', 'down');
    expect(all).toHaveBeenCalled();
    expect(pitch).toHaveBeenCalled();
    expect(pos).toHaveBeenCalled();
    expect(performAction(game, 'view.toggleBpm', 'down')).toBe(true);
    expect(game.state.showBpms).toBe(true);
    expect(performAction(game, 'match.all', 'up')).toBe(false);
  });

  it('training keys drive the results flow', async () => {
    const game = await playingGame('training');
    expect(performAction(game, 'match.all', 'down')).toBe(false);
    performAction(game, 'training.analyse', 'down');
    expect(game.state.screen).toBe('results');
    performAction(game, 'training.retry', 'down');
    expect(game.state.screen).toBe('training');
    performAction(game, 'training.analyse', 'down');
    const next = vi.spyOn(game, 'next');
    performAction(game, 'training.next', 'down');
    expect(next).toHaveBeenCalled();
  });

  it('help toggles the keymap dialog; menu closes it first, then goes to the intro', async () => {
    const game = await playingGame();
    performAction(game, 'app.help', 'down');
    expect(game.state.keymapOpen).toBe(true);
    performAction(game, 'app.menu', 'down');
    expect(game.state.keymapOpen).toBe(false);
    expect(game.state.screen).toBe('freestyle');
    performAction(game, 'app.menu', 'down');
    expect(game.state.screen).toBe('intro');
  });
});

describe('createKeyboardHandler', () => {
  let game: GameController;
  let dispatch: ReturnType<typeof vi.fn<typeof performAction>>;
  let handler: ReturnType<typeof createKeyboardHandler>;

  beforeEach(async () => {
    game = await playingGame();
    dispatch = vi.fn<typeof performAction>(() => true);
    handler = createKeyboardHandler(game, buildKeyIndex(BUILTIN_KEYMAP), dispatch);
    keyCapture.active = false;
  });

  it('dispatches bound keys and prevents their default action', () => {
    const event = key('KeyQ');
    handler.keydown(event);
    expect(dispatch).toHaveBeenCalledWith(game, 'deck1.startStop', 'down');
    expect(event.defaultPrevented).toBe(true);
  });

  it('ignores unbound keys, modifier shortcuts and key capture mode', () => {
    handler.keydown(key('F12'));
    handler.keydown(key('KeyQ', { metaKey: true }));
    handler.keydown(key('KeyQ', { ctrlKey: true }));
    keyCapture.active = true;
    handler.keydown(key('KeyQ'));
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('ignores typing in text fields', () => {
    const input = document.createElement('input');
    document.body.append(input);
    const event = key('KeyQ', { bubbles: true });
    Object.defineProperty(event, 'target', { value: input });
    handler.keydown(event);
    expect(dispatch).not.toHaveBeenCalled();
    input.remove();
  });

  it('auto-repeat only fires repeat actions', () => {
    handler.keydown(key('KeyQ', { repeat: true }));
    expect(dispatch).not.toHaveBeenCalled();
    handler.keydown(key('KeyW', { repeat: true }));
    expect(dispatch).toHaveBeenCalledWith(game, 'active.pitchUp', 'down');
  });

  it('hold actions get a key up; press actions do not', () => {
    handler.keydown(key('ArrowDown'));
    handler.keyup(key('ArrowDown', {}, 'keyup'));
    expect(dispatch).toHaveBeenLastCalledWith(game, 'active.brake', 'up');
    dispatch.mockClear();
    handler.keyup(key('KeyQ', {}, 'keyup'));
    handler.keyup(key('ArrowLeft', {}, 'keyup')); // never pressed
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('releases held keys when the window loses focus', () => {
    handler.keydown(key('ArrowLeft'));
    handler.keydown(key('ArrowDown'));
    dispatch.mockClear();
    handler.releaseAll();
    const released = dispatch.mock.calls.map((c) => c[1] as ActionId);
    expect(released.sort()).toEqual(['active.bendBack', 'active.brake']);
  });
});

describe('isTypingTarget', () => {
  it('detects editable elements', () => {
    const text = document.createElement('input');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    const area = document.createElement('textarea');
    const select = document.createElement('select');
    const div = document.createElement('div');
    expect(isTypingTarget(text)).toBe(true);
    expect(isTypingTarget(checkbox)).toBe(false);
    expect(isTypingTarget(area)).toBe(true);
    expect(isTypingTarget(select)).toBe(true);
    expect(isTypingTarget(div)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe('keymap store', () => {
  beforeEach(() => {
    useKeymapStore.setState({ adminDefaults: {}, overrides: {} });
  });

  it('assigning a used key moves it and reports the displaced action', () => {
    const displaced = useKeymapStore.getState().assign('deck1.power', 'KeyQ');
    expect(displaced).toEqual(['deck1.startStop']);
    const map = selectKeymap(useKeymapStore.getState());
    expect(map['deck1.power']).toEqual(['KeyQ']);
    expect(map['deck1.startStop']).toEqual([]);
    expect(useKeymapStore.getState().overrides).toEqual({
      'deck1.power': ['KeyQ'],
      'deck1.startStop': [],
    });
  });

  it('layers admin defaults under player overrides', () => {
    useKeymapStore.getState().setAdminDefaults({ 'match.all': ['Space'] });
    expect(selectKeymap(useKeymapStore.getState())['match.all']).toEqual(['Space']);
    useKeymapStore.getState().assign('match.all', 'KeyM');
    expect(selectKeymap(useKeymapStore.getState())['match.all']).toEqual(['KeyM']);
  });

  it('clear, reset one action (resolving collisions) and reset all', () => {
    const store = useKeymapStore.getState();
    store.clear('app.help');
    expect(selectKeymap(useKeymapStore.getState())['app.help']).toEqual([]);
    store.assign('deck1.power', 'KeyM');
    store.assign('deck1.startStop', 'Digit1'); // steals power's default key
    store.resetAction('deck1.power');
    const map = selectKeymap(useKeymapStore.getState());
    expect(map['deck1.power']).toEqual(['Digit1']);
    expect(map['deck1.startStop']).toEqual([]);
    store.resetAll();
    expect(useKeymapStore.getState().overrides).toEqual({});
  });

  it('persists only overrides and drops invalid stored data', async () => {
    useKeymapStore.getState().assign('deck1.power', 'KeyM');
    expect(JSON.parse(localStorage.getItem('bm.keymap') ?? '{}').state).toEqual({
      overrides: { 'deck1.power': ['KeyM'] },
    });
    localStorage.setItem(
      'bm.keymap',
      JSON.stringify({ state: { overrides: { 'deck1.power': ['NotAKey'] } }, version: 0 }),
    );
    await useKeymapStore.persist.rehydrate();
    expect(useKeymapStore.getState().overrides).toEqual({});
  });
});

describe('key labels', () => {
  it('prefers the real layout character, falls back to US labels', () => {
    const layout = new Map([
      ['Semicolon', 'ñ'],
      ['KeyQ', 'a'],
      ['Space', ' '],
    ]);
    expect(labelForCode('Semicolon', layout)).toBe('Ñ');
    expect(labelForCode('KeyQ', layout)).toBe('A');
    expect(labelForCode('Space', layout)).toBe('␣');
    expect(labelForCode('Digit1', null)).toBe('1');
  });

  it('loads the layout map when the browser supports it', async () => {
    await loadKeyboardLayout({
      keyboard: { getLayoutMap: async () => new Map([['KeyQ', 'q']]) },
    });
    expect(useLayoutStore.getState().layout?.get('KeyQ')).toBe('q');
    await loadKeyboardLayout({
      keyboard: {
        getLayoutMap: async () => {
          throw new Error('denied');
        },
      },
    });
    await loadKeyboardLayout({});
    expect(useLayoutStore.getState().layout?.get('KeyQ')).toBe('q');
  });
});
