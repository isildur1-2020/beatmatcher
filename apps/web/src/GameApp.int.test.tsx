/**
 * Integration: the whole game UI with the real API client (served by MSW), the real game
 * controller and the real Web Audio deck code running on a fake AudioContext.
 */
import { DEFAULT_SETTINGS, type GamePayload } from '@beatmatcher/shared';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, asContext, okFetch } from '../test/fakeAudio.ts';
import { TRACKS, gamePayload, uuid } from '../test/fixtures.ts';
import { GameApp } from './GameApp.tsx';
import { AudioEngine } from './audio/audioEngine.ts';
import { type GameRuntime, createRuntime } from './game/context.tsx';
import { useLocaleStore } from './i18n/i18n.ts';
import { useKeymapStore } from './keyboard/keymapStore.ts';

let payload: GamePayload;
let failures = 0;
const server = setupServer(
  http.get('*/api/game', () => {
    if (failures > 0) {
      failures--;
      return HttpResponse.json({ error: 'internal', message: 'boom' }, { status: 500 });
    }
    return HttpResponse.json(payload);
  }),
);

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());
afterEach(() => server.resetHandlers());

beforeEach(() => {
  failures = 0;
  payload = gamePayload({
    matchups: [{ id: uuid(990), leftTrackId: TRACKS.b.id, rightTrackId: TRACKS.a.id }],
  });
  useLocaleStore.setState({ locale: 'en' });
  useKeymapStore.setState({ adminDefaults: {}, overrides: {} });
});

interface Harness {
  runtime: GameRuntime;
  ctx: FakeAudioContext;
  advance: (seconds: number) => void;
  user: ReturnType<typeof userEvent.setup>;
}

function mount(): Harness {
  const ctx = new FakeAudioContext();
  const runtime = createRuntime(
    new AudioEngine({ createContext: () => asContext(ctx), fetch: okFetch }),
  );
  vi.spyOn(runtime.loop, 'start').mockImplementation(() => {});
  render(<GameApp runtime={runtime} />);
  return {
    runtime,
    ctx,
    user: userEvent.setup(),
    advance(seconds) {
      act(() => {
        for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
          ctx.currentTime += 1 / 60;
          runtime.loop.step(1 / 60);
        }
      });
    },
  };
}

async function waitForRound() {
  await waitFor(() => expect(screen.getByTestId('deck1-title')).toHaveTextContent(TRACKS.b.title));
  await waitFor(() => expect(screen.getByTestId('deck2-title')).toHaveTextContent(TRACKS.a.title));
}

describe('game ⇄ API', () => {
  it('loads the library and the curated matchups', async () => {
    mount();
    expect(await screen.findByText('3 loops ready')).toBeInTheDocument();
    expect(screen.getByText('1 curated matchups')).toBeInTheDocument();
  });

  it('recovers from a server error with retry', async () => {
    failures = 1;
    const { user } = mount();
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load/i);
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('3 loops ready')).toBeInTheDocument();
  });

  it('applies settings from the admin (pitch range and default keys)', async () => {
    payload.settings = {
      ...DEFAULT_SETTINGS,
      pitchRangePercent: 8,
      defaultKeymap: { 'match.all': ['Space'] },
    };
    const { runtime, user, advance } = mount();
    await screen.findByText('3 loops ready');
    expect(screen.getByTestId('deck1-pitch')).toHaveAttribute('aria-valuemax', '8');
    await user.keyboard('f');
    await waitForRound();
    advance(1);
    await user.keyboard(' ');
    const { deck1, deck2 } = runtime.game.decks;
    expect(deck1.bpm).toBeCloseTo(deck2.bpm as number, 6);
  });
});

describe('freestyle with the keyboard', () => {
  it('plays both decks on separate channels and responds to the default keys', async () => {
    const { runtime, ctx, user, advance } = mount();
    await screen.findByText('3 loops ready');
    await user.keyboard('f');
    await waitForRound();
    advance(1);
    expect(ctx.state).toBe('running');
    expect(ctx.activeSources).toHaveLength(2);
    expect(ctx.activeSources.every((s) => s.playbackRate.value === 1)).toBe(true);

    // Q stops deck 1's motor
    await user.keyboard('q');
    advance(1);
    expect(runtime.game.decks.deck1.getSnapshot().motorOn).toBe(false);
    expect(ctx.activeSources).toHaveLength(1);
    await user.keyboard('q');
    advance(1);

    // Y shows BPMs, G auto-matches: both readouts show the same tempo
    await user.keyboard('y');
    advance(0.1);
    expect(screen.getByTestId('deck1-bpm')).toHaveTextContent('126.0');
    await user.keyboard('g');
    advance(0.1);
    const bpm1 = screen.getByTestId('deck1-bpm').textContent;
    expect(bpm1).toBe(screen.getByTestId('deck2-bpm').textContent);
    expect(Number(bpm1)).toBeCloseTo(122.7, 1); // middle of the 113.4–132 overlap

    // the active deck starts as deck 2: W raises its BPM, ← / → nudge it
    expect(screen.getByTestId('deck2-active')).toBeInTheDocument();
    const before = runtime.game.decks.deck2.getSnapshot().sliderPitch;
    await user.keyboard('w');
    expect(runtime.game.decks.deck2.getSnapshot().sliderPitch).toBeGreaterThan(before);
    await user.keyboard('s');
    expect(runtime.game.decks.deck2.getSnapshot().sliderPitch).toBe(before);
    await user.keyboard('{ArrowRight>}');
    expect(runtime.game.decks.deck2.getSnapshot().bend).toBe(1);
    await user.keyboard('{/ArrowRight}');
    expect(runtime.game.decks.deck2.getSnapshot().bend).toBe(0);

    // Space makes deck 1 active; ↓ (held) holds its record
    await user.keyboard(' ');
    expect(screen.getByTestId('deck1-active')).toBeInTheDocument();
    await user.keyboard('{ArrowDown>}');
    expect(runtime.game.decks.deck1.getSnapshot().holding).toBe(true);
    await user.keyboard('{/ArrowDown}');
    expect(runtime.game.decks.deck1.getSnapshot().holding).toBe(false);

    // Escape goes back to the menu
    await user.keyboard('{Escape}');
    expect(runtime.game.state.screen).toBe('intro');
  });
});

describe('training round trip', () => {
  it('analyse shows the statistics, next beats loads the next round', async () => {
    const { runtime, user, advance } = mount();
    await screen.findByText('3 loops ready');
    await user.click(screen.getByRole('button', { name: /training/i }));
    await waitForRound();
    advance(1);
    expect(screen.getByTestId('deck1-bpm')).toHaveTextContent('---.-');
    await user.keyboard('h');
    advance(0.1);
    const results = screen.getByRole('region', { name: /results/i });
    expect(within(results).getByTestId('stat-bpmDiff')).toHaveTextContent('6.0 bpm');
    expect(screen.getByTestId('deck1-bpm')).toHaveTextContent('126.0');
    const next = vi.spyOn(runtime.game, 'loadNextPair');
    await user.keyboard('n');
    expect(next).toHaveBeenCalled();
    await waitFor(() => expect(runtime.game.state.screen).toBe('training'));
  });
});

describe('custom key mapping', () => {
  it('rebinds a key from the dialog, warns about the displaced action and persists', async () => {
    const { runtime, user, advance } = mount();
    await screen.findByText('3 loops ready');
    await user.keyboard('f');
    await waitForRound();
    advance(1);

    await user.keyboard('[Backquote]');
    const dialog = await screen.findByRole('dialog', { name: /keyboard controls/i });
    // sections: active deck, deck 1, deck 2, general
    const deck1Section = within(dialog).getAllByRole('list')[1] as HTMLElement;
    await user.click(
      within(deck1Section).getByRole('button', { name: 'Change key for Start / Stop' }),
    );
    expect(within(dialog).getAllByText('Press a key…').length).toBeGreaterThan(0);
    await user.keyboard('p'); // P belongs to deck 2 start/stop
    expect(await screen.findByText(/P was removed from “Start \/ Stop”/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    await user.keyboard('p');
    expect(runtime.game.decks.deck1.getSnapshot().motorOn).toBe(false);
    expect(runtime.game.decks.deck2.getSnapshot().motorOn).toBe(true);
    await user.keyboard('q'); // no longer bound
    expect(runtime.game.decks.deck1.getSnapshot().motorOn).toBe(false);
    expect(JSON.parse(localStorage.getItem('bm.keymap') ?? '{}').state.overrides).toMatchObject({
      'deck1.startStop': ['KeyP'],
      'deck2.startStop': [],
    });
  });
});

describe('languages', () => {
  it('the whole console follows the selected language', async () => {
    const { user, advance } = mount();
    await screen.findByText('3 loops ready');
    await user.selectOptions(screen.getByLabelText('Language'), 'es');
    expect(screen.getByText('3 loops listos')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /libre/i }));
    await waitForRound();
    advance(0.5);
    expect(screen.getByRole('region', { name: 'Plato 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /mostrar bpm/i })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Idioma'), 'fr');
    expect(screen.getByRole('region', { name: 'Platine 2' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('fr');
  });
});
