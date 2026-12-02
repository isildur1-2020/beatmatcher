import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { levelPayload } from '../../../test/fixtures.ts';
import { createTestRuntime, renderGame } from '../../../test/renderGame.tsx';
import { useProgressStore } from '../../game/progress.ts';
import { translate, useLocaleStore } from '../../i18n/i18n.ts';
import { hintText } from './LevelHud.tsx';

beforeEach(() => {
  useLocaleStore.setState({ locale: 'en' });
  useProgressStore.setState({ stars: {} });
});

async function openLevels() {
  const runtime = createTestRuntime({ payload: levelPayload(), rng: () => 0.5 });
  renderGame(runtime);
  await userEvent.click(await screen.findByRole('button', { name: /levels/i }));
  return runtime;
}

describe('levels screen', () => {
  it('lists the 8 levels; only the first is unlocked at the start', async () => {
    await openLevels();
    const list = screen.getByRole('list');
    expect(within(list).getAllByRole('button')).toHaveLength(8);
    expect(screen.getByRole('button', { name: /level 1: match the tempo$/i })).toBeEnabled();
    expect(
      screen.getByRole('button', { name: /level 2: align the beats \(locked\)/i }),
    ).toBeDisabled();
    expect(screen.getByTestId('total-stars')).toHaveTextContent('0 of 24 stars');
  });

  it('earned stars unlock the next level', async () => {
    useProgressStore.setState({ stars: { tempo: 2 } });
    await openLevels();
    expect(screen.getByRole('button', { name: /level 2: align the beats$/i })).toBeEnabled();
    expect(screen.getByTestId('total-stars')).toHaveTextContent('2 of 24 stars');
  });

  it('briefing explains the level, its goals and controls, then starts it', async () => {
    const runtime = await openLevels();
    await userEvent.click(screen.getByRole('button', { name: /level 1: match the tempo/i }));
    const dialog = screen.getByRole('dialog', { name: /level 1 · match the tempo/i });
    expect(dialog).toHaveTextContent(/use W \/ S to move deck 2/i);
    expect(dialog).toHaveTextContent('★ tempo error ≤ 0.5 %');
    expect(dialog).toHaveTextContent('★★★ tempo error ≤ 0.1 %');
    expect(dialog).toHaveTextContent(/deck 1 is the reference/i);
    await userEvent.click(within(dialog).getByRole('button', { name: /start level/i }));
    await waitFor(() => expect(runtime.game.state.screen).toBe('level'));
    expect(screen.getByRole('region', { name: 'Match the tempo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /check my mix/i })).toBeInTheDocument();
  });
});

describe('level HUD and result', () => {
  async function inLevel() {
    const runtime = await openLevels();
    await act(async () => {
      await runtime.game.startLevel('tempo');
    });
    runtime.advance(1.5);
    return runtime;
  }

  it('shows the elapsed time, reopens the explanation and checks the mix', async () => {
    const runtime = await inLevel();
    expect(screen.getByText('1 s')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /explanation/i }));
    const dialog = screen.getByRole('dialog', { name: /level 1/i });
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!);
    await userEvent.click(screen.getByRole('button', { name: /check my mix/i }));
    expect(runtime.game.state.screen).toBe('levelResult');
    const result = screen.getByTestId('level-result');
    expect(result).toHaveTextContent('Not quite yet');
    expect(screen.getByTestId('result-tempo')).toHaveTextContent('%');
    expect(screen.getByTestId('result-hints')).toHaveTextContent(
      /deck 2 is [\d.]+ BPM (faster|slower): press ([DE] \d+ times, then )?[SW] about \d+ times/i,
    );
    expect(within(result).queryByRole('button', { name: /next level/i })).toBeNull();
  });

  it('a perfect mix shows three stars and offers the next level', async () => {
    const runtime = await inLevel();
    const { deck1, deck2 } = runtime.game.decks;
    act(() => deck2.setPitch(deck1.track!.bpm / deck2.track!.bpm));
    runtime.advance(0.2);
    await userEvent.click(screen.getByRole('button', { name: /check my mix/i }));
    expect(screen.getByRole('img', { name: '3/3 ★' })).toBeInTheDocument();
    expect(screen.getByText('Level passed!')).toBeInTheDocument();
    expect(screen.getByTestId('result-hints')).toHaveTextContent(/spot on/i);
    await userEvent.click(screen.getByRole('button', { name: /next level/i }));
    expect(screen.getByRole('dialog', { name: /level 2 · align the beats/i })).toBeInTheDocument();
    expect(useProgressStore.getState().stars.tempo).toBe(3);
  });

  it('the reference deck has no nudge pads and a locked pitch fader', async () => {
    await inLevel();
    const deck1 = screen.getByRole('region', { name: 'Deck 1' });
    const deck2 = screen.getByRole('region', { name: 'Deck 2' });
    expect(within(deck1).queryByRole('button', { name: /push the platter/i })).toBeNull();
    expect(within(deck1).getByRole('slider', { name: 'Pitch' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(within(deck1).getByText('Reference')).toBeInTheDocument();
    expect(within(deck2).getByRole('button', { name: /push the platter/i })).toBeInTheDocument();
  });
});

describe('nudge pads and active deck', () => {
  it('hold ▶ to push the platter; tapping a deck makes it active', async () => {
    const runtime = createTestRuntime({ payload: levelPayload() });
    renderGame(runtime);
    await userEvent.click(await screen.findByRole('button', { name: /freestyle/i }));
    await waitFor(() => expect(runtime.game.decks.deck1.track).not.toBeNull());
    expect(screen.getByTestId('deck2-active')).toBeInTheDocument();
    const push = within(screen.getByRole('region', { name: 'Deck 1' })).getByRole('button', {
      name: /push the platter/i,
    });
    fireEvent.pointerDown(push, { pointerId: 4 });
    expect(runtime.game.decks.deck1.getSnapshot().bend).toBe(1);
    expect(runtime.game.state.activeDeck).toBe('deck1');
    expect(screen.getByTestId('deck1-active')).toBeInTheDocument();
    fireEvent.pointerUp(push, { pointerId: 4 });
    expect(runtime.game.decks.deck1.getSnapshot().bend).toBe(0);
    const back = within(screen.getByRole('region', { name: 'Deck 2' })).getByRole('button', {
      name: /hold back the platter/i,
    });
    fireEvent.keyDown(back, { key: 'Enter' });
    expect(runtime.game.decks.deck2.getSnapshot().bend).toBe(-1);
    fireEvent.keyUp(back, { key: 'Enter' });
    expect(runtime.game.decks.deck2.getSnapshot().bend).toBe(0);
  });
});

describe('guide and hints', () => {
  it('the guide explains beatmatching step by step', async () => {
    renderGame(createTestRuntime({ payload: levelPayload() }));
    await userEvent.click(await screen.findByRole('button', { name: /how to beatmatch/i }));
    const dialog = screen.getByRole('dialog', { name: /how to beatmatch/i });
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(5);
  });

  it('hint sentences use the configured keys', () => {
    const t = (k: Parameters<typeof translate>[1], v?: Record<string, string | number>) =>
      translate('es', k, v);
    const keys = { up: 'W', down: 'S', forward: '→', back: '←' };
    expect(
      hintText(
        { kind: 'tempo', deck: 'deck2', direction: 'down', bpmDifference: 0.84, steps: 7 },
        t,
        keys,
      ),
    ).toBe('El plato 2 va 0.84 BPM más rápido: pulsa S unas 7 veces.');
    expect(
      hintText(
        { kind: 'tempo', deck: 'deck2', direction: 'up', bpmDifference: 1.2, steps: 10 },
        t,
        keys,
      ),
    ).toBe('El plato 2 va 1.20 BPM más lento: pulsa W unas 10 veces.');
    expect(
      hintText({ kind: 'phase', deck: 'deck2', direction: 'forward', milliseconds: 40 }, t, keys),
    ).toBe('Los golpes del plato 2 llegan 40 ms tarde: toca → para empujarlo.');
    expect(
      hintText({ kind: 'phase', deck: 'deck2', direction: 'back', milliseconds: 12 }, t, keys),
    ).toBe('Los golpes del plato 2 llegan 12 ms antes: toca ← para frenarlo.');
    expect(hintText({ kind: 'perfect' }, t, keys)).toMatch(/perfecto/i);
    // big corrections suggest the coarse key first (1 coarse step = 10 fine steps)
    const withCoarse = { ...keys, upCoarse: 'E', downCoarse: 'D' };
    expect(
      hintText(
        { kind: 'tempo', deck: 'deck2', direction: 'up', bpmDifference: 5.36, steps: 79 },
        t,
        withCoarse,
      ),
    ).toBe('El plato 2 va 5.36 BPM más lento: pulsa E 7 veces y luego W unas 9 veces.');
    expect(
      hintText(
        { kind: 'tempo', deck: 'deck2', direction: 'down', bpmDifference: 0.6, steps: 5 },
        t,
        withCoarse,
      ),
    ).toBe('El plato 2 va 0.60 BPM más rápido: pulsa S unas 5 veces.');
  });
});
