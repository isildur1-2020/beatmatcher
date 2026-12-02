import { type ActionId, buildKeyIndex, getAction } from '@beatmatcher/shared';
import { useEffect, useMemo } from 'react';
import { useGame } from '../game/context.tsx';
import type { GameController } from '../game/game.ts';
import { type KeyPhase, performAction } from './actions.ts';
import { selectKeymap, useKeymapStore } from './keymapStore.ts';

/** Elements where typing must not trigger game actions. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type;
    return !['checkbox', 'radio', 'button', 'range'].includes(type);
  }
  return false;
}

/** Set while the keymap editor is waiting for a new key. */
export const keyCapture = { active: false };

export function createKeyboardHandler(
  game: GameController,
  index: Map<string, ActionId>,
  dispatch: typeof performAction = performAction,
) {
  const heldActions = new Set<ActionId>();

  const handle = (event: KeyboardEvent, phase: KeyPhase) => {
    if (keyCapture.active) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;
    const action = index.get(event.code);
    if (!action) return;
    const { kind } = getAction(action);

    if (phase === 'down') {
      if (event.repeat && kind !== 'repeat') {
        event.preventDefault();
        return;
      }
      if (kind === 'hold') heldActions.add(action);
    } else {
      if (kind !== 'hold' || !heldActions.delete(action)) return;
    }
    if (dispatch(game, action, phase)) event.preventDefault();
  };

  return {
    keydown: (event: KeyboardEvent) => handle(event, 'down'),
    keyup: (event: KeyboardEvent) => handle(event, 'up'),
    /** Window lost focus: release every held key so no deck stays braked. */
    releaseAll: () => {
      for (const action of heldActions) dispatch(game, action, 'up');
      heldActions.clear();
    },
  };
}

export function useKeyboardControls(): void {
  const game = useGame();
  const adminDefaults = useKeymapStore((s) => s.adminDefaults);
  const overrides = useKeymapStore((s) => s.overrides);
  const index = useMemo(
    () => buildKeyIndex(selectKeymap({ adminDefaults, overrides })),
    [adminDefaults, overrides],
  );

  useEffect(() => {
    const handler = createKeyboardHandler(game, index);
    window.addEventListener('keydown', handler.keydown);
    window.addEventListener('keyup', handler.keyup);
    window.addEventListener('blur', handler.releaseAll);
    return () => {
      handler.releaseAll();
      window.removeEventListener('keydown', handler.keydown);
      window.removeEventListener('keyup', handler.keyup);
      window.removeEventListener('blur', handler.releaseAll);
    };
  }, [game, index]);
}
