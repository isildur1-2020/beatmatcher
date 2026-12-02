import type { DeckId } from '@beatmatcher/shared';
import { type ReactNode, createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { useStore } from 'zustand';
import { api } from '../api/client.ts';
import { AudioEngine } from '../audio/audioEngine.ts';
import { DeckAudio } from '../audio/deckAudio.ts';
import { DeckController, type DeckState } from './deck.ts';
import { FrameLoop } from './frameLoop.ts';
import { GameController, type GameUiState } from './game.ts';
import { useProgressStore } from './progress.ts';

export interface GameRuntime {
  game: GameController;
  loop: FrameLoop;
}

/** Real runtime: Web Audio + API. Tests build their own runtime with fakes. */
export function createRuntime(engine = new AudioEngine()): GameRuntime {
  const game = new GameController({
    deck1: new DeckController('deck1', new DeckAudio(engine, 0)),
    deck2: new DeckController('deck2', new DeckAudio(engine, 1)),
    loadPayload: () => api.getGame(),
    resumeAudio: () => engine.resume(),
    progress: { record: (id, stars) => useProgressStore.getState().record(id, stars) },
  });
  return { game, loop: new FrameLoop((dt) => game.tick(dt)) };
}

const RuntimeContext = createContext<GameRuntime | null>(null);

export function GameProvider({ runtime, children }: { runtime: GameRuntime; children: ReactNode }) {
  useEffect(() => {
    runtime.loop.start();
    if (runtime.game.state.status === 'idle') void runtime.game.init();
    return () => runtime.loop.stop();
  }, [runtime]);
  return <RuntimeContext.Provider value={runtime}>{children}</RuntimeContext.Provider>;
}

export function useRuntime(): GameRuntime {
  const runtime = useContext(RuntimeContext);
  if (!runtime) throw new Error('useRuntime must be used inside <GameProvider>');
  return runtime;
}

export function useGame(): GameController {
  return useRuntime().game;
}

export function useGameState<T>(selector: (state: GameUiState) => T): T {
  return useStore(useGame().store, selector);
}

export function useDeck(id: DeckId): DeckController {
  return useGame().decks[id];
}

export function useDeckState(id: DeckId): DeckState {
  const deck = useDeck(id);
  return useSyncExternalStore(deck.subscribe, deck.getSnapshot);
}

/** Run `callback` on every animation frame (after physics). */
export function useFrame(callback: (dt: number, now: number) => void): void {
  const { loop } = useRuntime();
  useEffect(() => loop.subscribe(callback), [loop, callback]);
}
