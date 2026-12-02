/**
 * Integration: play the first two levels with the keyboard only — real API client (MSW),
 * real game controller, real Web Audio deck code on a fake AudioContext.
 */
import { phaseLagSeconds } from '@beatmatcher/engine';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, asContext, okFetch } from '../test/fakeAudio.ts';
import { levelPayload } from '../test/fixtures.ts';
import { GameApp } from './GameApp.tsx';
import { AudioEngine } from './audio/audioEngine.ts';
import { type GameRuntime, createRuntime } from './game/context.tsx';
import { PITCH_FINE_STEP } from './game/deck.ts';
import { useProgressStore } from './game/progress.ts';
import { useLocaleStore } from './i18n/i18n.ts';
import { useKeymapStore } from './keyboard/keymapStore.ts';

const server = setupServer(http.get('*/api/game', () => HttpResponse.json(levelPayload())));
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());

beforeEach(() => {
  useLocaleStore.setState({ locale: 'en' });
  useKeymapStore.setState({ adminDefaults: {}, overrides: {} });
  useProgressStore.setState({ stars: {} });
});

function mount() {
  const ctx = new FakeAudioContext();
  const runtime: GameRuntime = createRuntime(
    new AudioEngine({ createContext: () => asContext(ctx), fetch: okFetch, lookahead: 0 }),
  );
  vi.spyOn(runtime.loop, 'start').mockImplementation(() => {});
  const view = render(<GameApp runtime={runtime} />);
  const frame = () => {
    ctx.currentTime += 1 / 60;
    runtime.loop.step(1 / 60);
  };
  const advance = (seconds: number) =>
    act(() => {
      for (let t = 0; t < seconds; t += 1 / 60) frame();
    });
  const press = (code: string) => {
    fireEvent.keyDown(window, { code });
    fireEvent.keyUp(window, { code });
  };
  return { runtime, ctx, view, frame, advance, press };
}

const bpmOf = (testId: string) => Number(screen.getByTestId(testId).textContent);

describe('levels, played with the keyboard', () => {
  it('level 1 (tempo by the BPM displays) and level 2 (beats by ear), then progress is kept', async () => {
    const { runtime, view, frame, advance, press } = mount();
    await screen.findByText(/loops ready/);

    // L opens the levels, level 1 → start
    press('KeyL');
    await userClick(screen.getByRole('button', { name: /level 1: match the tempo/i }));
    await userClick(screen.getByRole('button', { name: /start level/i }));
    await waitFor(() => expect(runtime.game.state.screen).toBe('level'));
    await waitFor(() => expect(runtime.game.decks.deck2.track).not.toBeNull());
    advance(1);

    // read both BPM displays and press W / S the right number of times on the active deck 2
    const reference = bpmOf('deck1-bpm');
    const mine = bpmOf('deck2-bpm');
    const base = runtime.game.decks.deck2.track!.bpm;
    const steps = Math.round((reference - mine) / (base * PITCH_FINE_STEP));
    act(() => {
      for (let i = 0; i < Math.abs(steps); i++) press(steps > 0 ? 'KeyW' : 'KeyS');
    });
    advance(0.3);
    expect(Math.abs(bpmOf('deck2-bpm') - reference)).toBeLessThan(0.1);
    act(() => press('KeyH'));
    expect(
      within(screen.getByTestId('level-result')).getByText('Level passed!'),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '3/3 ★' })).toBeInTheDocument();

    // N → next level briefing → start the phase level
    act(() => press('KeyN'));
    await userClick(screen.getByRole('button', { name: /start level/i }));
    await waitFor(() => expect(runtime.game.state.level).toBe('phase'));
    await waitFor(() => expect(runtime.game.decks.deck2.track).not.toBeNull());
    advance(1);

    // pitch keys are locked in this level
    const before = runtime.game.decks.deck2.getSnapshot().sliderPitch;
    act(() => press('KeyW'));
    expect(runtime.game.decks.deck2.getSnapshot().sliderPitch).toBe(before);

    // listen and nudge: tap → / ← towards the beat until the kicks line up
    const timing = (id: 'deck1' | 'deck2') => {
      const deck = runtime.game.decks[id];
      return {
        baseBpm: deck.track!.bpm,
        pitch: deck.physics.pitch,
        offsetSeconds: deck.offset,
        beatOffsetSeconds: deck.track!.beatOffsetMs / 1000,
      };
    };
    act(() => {
      for (let i = 0; i < 4000; i++) {
        const lag = phaseLagSeconds(timing('deck1'), timing('deck2'));
        if (Math.abs(lag) < 0.002) break;
        const code = lag > 0 ? 'ArrowRight' : 'ArrowLeft';
        fireEvent.keyDown(window, { code });
        frame();
        fireEvent.keyUp(window, { code });
        frame();
      }
    });
    advance(0.3);
    act(() => press('KeyH'));
    expect(screen.getByText('Level passed!')).toBeInTheDocument();
    expect(useProgressStore.getState().stars).toMatchObject({ tempo: 3, phase: 3 });

    // a new session shows the progress: level 3 is unlocked
    view.unmount();
    mount();
    await screen.findByText(/loops ready/);
    press('KeyL');
    expect(await screen.findByRole('button', { name: /level 3: tempo and beats$/i })).toBeEnabled();
    expect(screen.getByTestId('total-stars')).toHaveTextContent('6 of 24 stars');
  });
});

async function userClick(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element);
  });
}
