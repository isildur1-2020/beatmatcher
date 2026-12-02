import {
  type ActionId,
  type Keymap,
  type KeymapOverrides,
  KeymapOverridesSchema,
  assignKey,
  clearKey,
  diffKeymap,
  resolveKeymap,
} from '@beatmatcher/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface KeymapState {
  /** Defaults chosen by the admin (from the API). */
  adminDefaults: KeymapOverrides;
  /** This player's changes (saved in localStorage). */
  overrides: KeymapOverrides;
  setAdminDefaults: (defaults: KeymapOverrides) => void;
  /** Bind a key; returns the actions that lost it. */
  assign: (action: ActionId, code: string) => ActionId[];
  clear: (action: ActionId) => void;
  resetAction: (action: ActionId) => void;
  resetAll: () => void;
}

export const useKeymapStore = create<KeymapState>()(
  persist(
    (set, get) => {
      const base = () => resolveKeymap(get().adminDefaults);
      const effective = () => resolveKeymap(get().adminDefaults, get().overrides);
      const save = (keymap: Keymap) => set({ overrides: diffKeymap(keymap, base()) });

      return {
        adminDefaults: {},
        overrides: {},
        setAdminDefaults: (defaults) => set({ adminDefaults: defaults }),
        assign: (action, code) => {
          const { keymap, displaced } = assignKey(effective(), action, code);
          save(keymap);
          return displaced;
        },
        clear: (action) => save(clearKey(effective(), action)),
        resetAction: (action) => {
          const { [action]: _removed, ...rest } = get().overrides;
          // Restoring the default key may collide with another action's custom key.
          const restored = resolveKeymap(get().adminDefaults, rest);
          const defaultKey = base()[action]?.[0];
          save(defaultKey ? assignKey(restored, action, defaultKey).keymap : restored);
        },
        resetAll: () => set({ overrides: {} }),
      };
    },
    {
      name: 'bm.keymap',
      partialize: (state) => ({ overrides: state.overrides }),
      merge: (persisted, current) => {
        const parsed = KeymapOverridesSchema.safeParse(
          (persisted as { overrides?: unknown } | undefined)?.overrides,
        );
        return { ...current, overrides: parsed.success ? parsed.data : {} };
      },
    },
  ),
);

export function selectKeymap(state: Pick<KeymapState, 'adminDefaults' | 'overrides'>): Keymap {
  return resolveKeymap(state.adminDefaults, state.overrides);
}
