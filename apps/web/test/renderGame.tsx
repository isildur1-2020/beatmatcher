import type { GamePayload } from '@beatmatcher/shared';
import { act, render } from '@testing-library/react';
import { vi } from 'vitest';
import { GameApp } from '../src/GameApp.tsx';
import { AudioEngine } from '../src/audio/audioEngine.ts';
import { DeckAudio } from '../src/audio/deckAudio.ts';
import type { GameRuntime } from '../src/game/context.tsx';
import { DeckController } from '../src/game/deck.ts';
import { FrameLoop } from '../src/game/frameLoop.ts';
import { GameController } from '../src/game/game.ts';
import { useProgressStore } from '../src/game/progress.ts';
import { FakeAudioContext, FakeDeckAudio, asContext, okFetch } from './fakeAudio.ts';
import { gamePayload } from './fixtures.ts';

export interface TestRuntime extends GameRuntime {
  ctx: FakeAudioContext | null;
  /** Advance the animation loop (physics + visuals) by `seconds`. */
  advance: (seconds: number) => void;
}

/**
 * Builds a runtime for tests.
 *  - `audio: 'fake'`: simple deck fakes (unit tests)
 *  - `audio: 'web'`: the real AudioEngine/DeckAudio on a fake AudioContext (integration)
 */
export function createTestRuntime(
  options: {
    payload?: GamePayload;
    loadPayload?: () => Promise<GamePayload>;
    audio?: 'fake' | 'web';
    rng?: () => number;
  } = {},
): TestRuntime {
  const { audio = 'fake' } = options;
  let ctx: FakeAudioContext | null = null;
  let deck1: DeckController;
  let deck2: DeckController;
  let resumeAudio: () => Promise<void> = async () => {};

  if (audio === 'web') {
    ctx = new FakeAudioContext();
    const fakeCtx = ctx;
    const engine = new AudioEngine({ createContext: () => asContext(fakeCtx), fetch: okFetch });
    deck1 = new DeckController('deck1', new DeckAudio(engine, 0));
    deck2 = new DeckController('deck2', new DeckAudio(engine, 1));
    resumeAudio = () => engine.resume();
  } else {
    deck1 = new DeckController('deck1', new FakeDeckAudio());
    deck2 = new DeckController('deck2', new FakeDeckAudio());
  }

  const game = new GameController({
    deck1,
    deck2,
    loadPayload: options.loadPayload ?? (async () => options.payload ?? gamePayload()),
    resumeAudio,
    progress: { record: (id, stars) => useProgressStore.getState().record(id, stars) },
    rng: options.rng ?? (() => 0),
  });
  const loop = new FrameLoop((dt) => game.tick(dt));
  // Tests drive frames manually.
  vi.spyOn(loop, 'start').mockImplementation(() => {});

  return {
    game,
    loop,
    ctx,
    advance(seconds: number) {
      act(() => {
        for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
          if (ctx) ctx.currentTime += 1 / 60;
          loop.step(1 / 60);
        }
      });
    },
  };
}

export function renderGame(runtime: TestRuntime) {
  return render(<GameApp runtime={runtime} />);
}
