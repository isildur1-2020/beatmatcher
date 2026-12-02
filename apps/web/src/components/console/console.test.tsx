import { act, createEvent, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TRACKS, gamePayload, uuid } from '../../../test/fixtures.ts';
import { createTestRuntime, renderGame } from '../../../test/renderGame.tsx';
import { useLocaleStore } from '../../i18n/i18n.ts';
import { PITCH_FINE_STEP } from '../../game/deck.ts';
import { DEFAULT_LADDER_COLORS, drawBeatLadder } from './beatLadder.ts';
import { levelToFraction } from './VuMeter.tsx';

const curated = gamePayload({
  matchups: [{ id: uuid(950), leftTrackId: TRACKS.a.id, rightTrackId: TRACKS.b.id }],
});

beforeEach(() => {
  useLocaleStore.setState({ locale: 'en' });
});

async function startFreestyle() {
  const runtime = createTestRuntime({ payload: curated });
  renderGame(runtime);
  await userEvent.click(await screen.findByRole('button', { name: /freestyle/i }));
  await waitFor(() => expect(screen.getByTestId('deck1-title')).toHaveTextContent('Alpha Drums'));
  runtime.advance(1);
  return runtime;
}

/** Give an element a fake layout box (jsdom has none). */
function layout(el: Element, rect: Partial<DOMRect>) {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    width: 100,
    height: 100,
    right: 100,
    bottom: 100,
    toJSON: () => ({}),
    ...rect,
  } as DOMRect);
}

describe('DeckPanel transport', () => {
  it('power and start/stop buttons reflect and change the deck state', async () => {
    const { game } = await startFreestyle();
    const deck1 = screen.getByTestId('deck1');
    const power = deck1.querySelector('button[aria-label="Power"]') as HTMLElement;
    const startStop = deck1.querySelector('button[aria-label="Start / Stop"]') as HTMLElement;
    expect(power).toHaveAttribute('aria-pressed', 'true');
    expect(startStop).toHaveAttribute('data-lit', 'true');
    await userEvent.click(startStop);
    expect(game.decks.deck1.getSnapshot().motorOn).toBe(false);
    await userEvent.click(power);
    expect(game.decks.deck1.getSnapshot().powerOn).toBe(false);
  });

  it('new track button only exists in freestyle', async () => {
    const { game } = await startFreestyle();
    const spy = vi.spyOn(game, 'newTrack');
    const deck2 = screen.getByTestId('deck2');
    await userEvent.click(deck2.querySelector('button[aria-label="New track"]') as HTMLElement);
    expect(spy).toHaveBeenCalledWith('deck2');
  });
});

describe('PitchFader', () => {
  it('drags the cap to set the pitch (top = slower, bottom = faster)', async () => {
    const { game } = await startFreestyle();
    const slider = screen.getByTestId('deck1-pitch');
    const track = slider.firstElementChild as HTMLElement;
    layout(track, { top: 0, height: 200 });
    const cap = screen.getByTestId('deck1-pitch-cap');
    fireEvent.pointerDown(cap, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(cap, { pointerId: 1, clientY: 200 });
    expect(game.decks.deck1.getSnapshot().sliderPitch).toBeCloseTo(1.1);
    fireEvent.pointerMove(cap, { pointerId: 1, clientY: 0 });
    expect(game.decks.deck1.getSnapshot().sliderPitch).toBeCloseTo(0.9);
    fireEvent.pointerUp(cap, { pointerId: 1 });
    fireEvent.pointerMove(cap, { pointerId: 1, clientY: 100 });
    expect(game.decks.deck1.getSnapshot().sliderPitch).toBeCloseTo(0.9);
    expect(slider).toHaveAttribute('aria-valuenow', '-10');
  });

  it('clicking above/below the cap nudges, arrows and Home work', async () => {
    const { game } = await startFreestyle();
    const slider = screen.getByTestId('deck2-pitch');
    layout(slider.firstElementChild as HTMLElement, { top: 0, height: 200 });
    fireEvent.pointerDown(slider, { clientY: 190 });
    expect(game.decks.deck2.getSnapshot().sliderPitch).toBeCloseTo(1 + PITCH_FINE_STEP);
    fireEvent.pointerDown(slider, { clientY: 10 });
    expect(game.decks.deck2.getSnapshot().sliderPitch).toBeCloseTo(1);
    slider.focus();
    fireEvent.keyDown(slider, { key: 'ArrowDown' });
    fireEvent.keyDown(slider, { key: 'PageDown' });
    expect(game.decks.deck2.getSnapshot().sliderPitch).toBeGreaterThan(1.005);
    fireEvent.keyDown(slider, { key: 'ArrowUp' });
    fireEvent.keyDown(slider, { key: 'PageUp' });
    fireEvent.keyDown(slider, { key: 'Home' });
    fireEvent.keyDown(slider, { key: 'x' });
    expect(game.decks.deck2.getSnapshot().sliderPitch).toBe(1);
  });
});

describe('VolumeKnob', () => {
  it('drag, keys, wheel and double-click', async () => {
    const { game } = await startFreestyle();
    const knob = screen.getByTestId('deck1-volume');
    const deck = game.decks.deck1;
    fireEvent.pointerDown(knob, { pointerId: 3, clientY: 200 });
    fireEvent.pointerMove(knob, { pointerId: 3, clientY: 120 });
    expect(deck.getSnapshot().volume).toBeCloseTo(1);
    fireEvent.pointerUp(knob, { pointerId: 3 });
    fireEvent.keyDown(knob, { key: 'ArrowDown' });
    expect(deck.getSnapshot().volume).toBeCloseTo(0.95);
    fireEvent.keyDown(knob, { key: 'Home' });
    expect(deck.getSnapshot().volume).toBe(0);
    fireEvent.keyDown(knob, { key: 'End' });
    expect(deck.getSnapshot().volume).toBe(1);
    fireEvent.wheel(knob, { deltaY: 100 });
    expect(deck.getSnapshot().volume).toBeCloseTo(0.975);
    fireEvent.doubleClick(knob);
    expect(deck.getSnapshot().volume).toBe(0.5);
    expect(knob).toHaveAttribute('aria-valuenow', '50');
  });
});

describe('Platter scratching', () => {
  it('holds the record on press, scratches on move, releases on up', async () => {
    const { game } = await startFreestyle();
    const record = screen.getByTestId('deck1-record');
    layout(record, { left: 0, top: 0, width: 200, height: 200 });
    const deck = game.decks.deck1;
    const at = (event: Event, ms: number) => {
      Object.defineProperty(event, 'timeStamp', { value: ms });
      return event;
    };
    fireEvent(
      record,
      at(
        createEvent.pointerDown(record, { pointerId: 7, button: 0, clientX: 200, clientY: 100 }),
        1000,
      ),
    );
    expect(deck.getSnapshot().holding).toBe(true);
    const scratch = vi.spyOn(deck, 'scratch');
    // quarter turn clockwise (0° → 90°) in 250 ms = 60 rpm
    fireEvent(
      record,
      at(createEvent.pointerMove(record, { pointerId: 7, clientX: 100, clientY: 200 }), 1250),
    );
    expect(scratch).toHaveBeenCalledWith(expect.closeTo(60, 5));
    // too soon after the previous sample: ignored
    fireEvent(
      record,
      at(createEvent.pointerMove(record, { pointerId: 7, clientX: 0, clientY: 100 }), 1252),
    );
    expect(scratch).toHaveBeenCalledTimes(1);
    // another pointer is ignored
    fireEvent(
      record,
      at(createEvent.pointerMove(record, { pointerId: 8, clientX: 0, clientY: 100 }), 1400),
    );
    expect(scratch).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(record, { pointerId: 7 });
    expect(deck.getSnapshot().holding).toBe(false);
  });
});

describe('DeckDisplay', () => {
  it('hides BPM and pitch until BPMs are shown', async () => {
    const runtime = await startFreestyle();
    expect(screen.getByTestId('deck1-bpm')).toHaveTextContent('---.-');
    await userEvent.click(screen.getByRole('button', { name: /show bpms/i }));
    runtime.advance(0.1);
    expect(screen.getByTestId('deck1-bpm')).toHaveTextContent('120.0');
    expect(screen.getByTestId('deck2-bpm')).toHaveTextContent('126.0');
    expect(screen.getByTestId('deck1-pitch-value')).toHaveTextContent('+0.00');
    await userEvent.click(screen.getByRole('button', { name: /hide bpms/i }));
    runtime.advance(0.1);
    expect(screen.getByTestId('deck1-bpm')).toHaveTextContent('---.-');
  });
});

describe('Mixer and training panel', () => {
  it('shows analyse in training, then stats and the ladder in results', async () => {
    const runtime = createTestRuntime({ payload: curated });
    renderGame(runtime);
    await userEvent.click(await screen.findByRole('button', { name: /training/i }));
    await waitFor(() => expect(screen.getByTestId('deck2-title')).toHaveTextContent('Bravo'));
    expect(screen.queryByRole('group', { name: /auto match/i })).not.toBeInTheDocument();
    runtime.advance(1);
    await userEvent.click(screen.getByRole('button', { name: /analyse/i }));
    runtime.advance(0.05);
    expect(screen.getByTestId('stat-bpmDiff')).toHaveTextContent('6.0 bpm');
    expect(screen.getByTestId('stat-beatPeriod')).toHaveTextContent('~10s');
    expect(screen.getByTestId('beat-ladder')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /auto match/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^all/i }));
    runtime.advance(0.05);
    expect(screen.getByTestId('stat-bpmDiff')).toHaveTextContent('0.0 bpm');
    expect(screen.getByTestId('stat-beatPeriod')).toHaveTextContent('Infinite!');
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(screen.queryByTestId('beat-ladder')).not.toBeInTheDocument();
  });
});

describe('beat ladder drawing', () => {
  it('draws rails, beats and mismatch rungs', () => {
    const calls: string[] = [];
    const ctx = new Proxy(
      {},
      {
        get:
          (_, prop) =>
          (...args: unknown[]) =>
            calls.push(`${String(prop)}:${args.length}`),
        set: () => true,
      },
    ) as unknown as CanvasRenderingContext2D;
    drawBeatLadder(
      ctx,
      { leftBeatTimes: [0, 1], rightBeatTimes: [0.2, 1.2], beatPairs: [[0, 0.2]], maxTime: 10 },
      600,
      120,
      DEFAULT_LADDER_COLORS,
    );
    expect(calls.filter((c) => c.startsWith('arc'))).toHaveLength(4);
    expect(calls.filter((c) => c.startsWith('fillRect'))).toHaveLength(1);
    expect(calls).toContain('fillText:3');
  });
});

describe('VU meter scale', () => {
  it('maps RMS to 0..1 on a dB scale', () => {
    expect(levelToFraction(0)).toBe(0);
    expect(levelToFraction(1)).toBe(1);
    expect(levelToFraction(0.05)).toBeGreaterThan(0.2);
    expect(levelToFraction(0.05)).toBeLessThan(0.8);
  });

  it('lights segments from the deck level', async () => {
    const runtime = await startFreestyle();
    vi.spyOn(runtime.game.decks.deck1, 'level').mockReturnValue(0.4);
    runtime.advance(0.2);
    const meter = screen.getByRole('img', { name: /level deck 1/i });
    expect(meter.querySelectorAll('[data-on="true"]').length).toBeGreaterThan(5);
  });
});

describe('IntroOverlay', () => {
  it('shows counts, and a retry on load errors', async () => {
    let fail = true;
    const runtime = createTestRuntime({
      loadPayload: async () => {
        if (fail) throw new Error('down');
        return curated;
      },
    });
    renderGame(runtime);
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load/i);
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText(/3 loops ready/i)).toBeInTheDocument();
    expect(screen.getByText(/1 curated matchups/i)).toBeInTheDocument();
  });

  it('explains when there is nothing to play', async () => {
    renderGame(createTestRuntime({ payload: gamePayload({ tracks: [] }) }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/no playable tracks/i);
    expect(screen.getByRole('button', { name: /freestyle/i })).toBeDisabled();
  });
});

describe('TopBar', () => {
  it('menu returns to the intro; keyboard opens the controls dialog', async () => {
    const runtime = await startFreestyle();
    await userEvent.click(screen.getByRole('button', { name: /keyboard/i }));
    expect(screen.getByRole('dialog', { name: /keyboard controls/i })).toBeInTheDocument();
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('dialog', { name: /keyboard controls/i }), {
        key: 'Escape',
      });
    });
    expect(screen.queryByRole('dialog', { name: /keyboard controls/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /menu/i }));
    expect(runtime.game.state.screen).toBe('intro');
  });

  it('switches language', async () => {
    renderGame(createTestRuntime({ payload: curated }));
    await screen.findByRole('button', { name: /freestyle/i });
    await userEvent.selectOptions(screen.getByLabelText('Language'), 'es');
    expect(await screen.findByRole('button', { name: /entrenamiento/i })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Idioma'), 'fr');
    expect(await screen.findByRole('button', { name: /entraînement/i })).toBeInTheDocument();
  });
});
