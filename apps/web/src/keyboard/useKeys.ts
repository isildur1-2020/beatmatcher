import { type ActionId, BUILTIN_KEYMAP } from '@beatmatcher/shared';
import { useKeyLabel } from './keyLabels.ts';
import { useKeymapStore } from './keymapStore.ts';

/** Display labels of the keys bound to an action (e.g. ["Q"]). */
export function useKeys(action: ActionId): string[] {
  // Select stable references (no new arrays) to avoid re-render loops.
  const codes = useKeymapStore(
    (s) => s.overrides[action] ?? s.adminDefaults[action] ?? BUILTIN_KEYMAP[action],
  );
  const label = useKeyLabel();
  return codes.map(label);
}
