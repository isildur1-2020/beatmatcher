import {
  ACTION_IDS,
  type ActionId,
  BUILTIN_KEYMAP,
  type Keymap,
  type KeymapOverrides,
  assignKey,
  clearKey,
  diffKeymap,
  resolveKeymap,
} from '@beatmatcher/shared';

/**
 * The admin edits the default layout as a *partial* keymap (only what differs from the
 * built-in layout). These helpers work on the effective keymap and store the diff again.
 */

export function effectiveDefaults(defaults: KeymapOverrides): Keymap {
  return resolveKeymap(defaults);
}

/** Canonical form (built-in order, no entries equal to the built-in layout). */
export function normalizeDefaults(defaults: KeymapOverrides): KeymapOverrides {
  return diffKeymap(resolveKeymap(defaults), BUILTIN_KEYMAP);
}

export function assignDefault(
  defaults: KeymapOverrides,
  action: ActionId,
  code: string,
): KeymapOverrides {
  const { keymap } = assignKey(resolveKeymap(defaults), action, code);
  return diffKeymap(keymap, BUILTIN_KEYMAP);
}

export function clearDefault(defaults: KeymapOverrides, action: ActionId): KeymapOverrides {
  return diffKeymap(clearKey(resolveKeymap(defaults), action), BUILTIN_KEYMAP);
}

/**
 * Back to the built-in keys for one action. Those keys are taken away from any other
 * action that uses them now, so the layout never ends up with duplicated keys.
 */
export function resetDefault(defaults: KeymapOverrides, action: ActionId): KeymapOverrides {
  const current = resolveKeymap(defaults);
  const codes = BUILTIN_KEYMAP[action];
  const next = {} as Keymap;
  for (const id of ACTION_IDS) {
    next[id] = id === action ? [...codes] : current[id].filter((code) => !codes.includes(code));
  }
  return diffKeymap(next, BUILTIN_KEYMAP);
}

export function isCustomDefault(defaults: KeymapOverrides, action: ActionId): boolean {
  return action in defaults;
}
