import { useEffect } from 'react';
import { DeckPanel } from './components/console/DeckPanel.tsx';
import { Mixer } from './components/console/Mixer.tsx';
import { TrainingPanel } from './components/console/TrainingPanel.tsx';
import { IntroOverlay } from './components/IntroOverlay.tsx';
import { LevelHud, LevelResultPanel } from './components/levels/LevelHud.tsx';
import { GuideModal, LevelBriefing, LevelsScreen } from './components/levels/LevelsScreen.tsx';
import { TopBar } from './components/TopBar.tsx';
import { Toaster } from './components/ui/Toast.tsx';
import { GameProvider, type GameRuntime, useGameState } from './game/context.tsx';
import { KeymapDialog } from './keyboard/KeymapDialog.tsx';
import { useKeymapStore } from './keyboard/keymapStore.ts';
import { useKeyboardControls } from './keyboard/useKeyboardControls.ts';

/** Admin-defined default keys come with the game settings. */
function useAdminKeymapDefaults() {
  const defaults = useGameState((s) => s.settings.defaultKeymap);
  useEffect(() => {
    useKeymapStore.getState().setAdminDefaults(defaults);
  }, [defaults]);
}

function GameShell() {
  useKeyboardControls();
  useAdminKeymapDefaults();

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-3 p-2 sm:p-4">
        <LevelHud />
        <div className="console grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(10.5rem,13rem)_minmax(0,1fr)]">
          <DeckPanel deckId="deck1" number={1} />
          <Mixer className="md:order-3 md:col-span-2 lg:order-none lg:col-span-1" />
          <DeckPanel deckId="deck2" number={2} className="md:order-2 lg:order-none" />
        </div>
        <LevelResultPanel />
        <TrainingPanel />
      </main>
      <IntroOverlay />
      <LevelsScreen />
      <LevelBriefing />
      <GuideModal />
      <KeymapDialog />
      <Toaster />
    </div>
  );
}

export function GameApp({ runtime }: { runtime: GameRuntime }) {
  return (
    <GameProvider runtime={runtime}>
      <GameShell />
    </GameProvider>
  );
}
