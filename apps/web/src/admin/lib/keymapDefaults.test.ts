import { BUILTIN_KEYMAP, KeymapOverridesSchema } from '@beatmatcher/shared';
import { describe, expect, it } from 'vitest';
import {
  assignDefault,
  clearDefault,
  effectiveDefaults,
  isCustomDefault,
  normalizeDefaults,
  resetDefault,
} from './keymapDefaults.ts';

describe('admin default keymap editing', () => {
  it('resolves the effective layout on top of the built-in one', () => {
    const keymap = effectiveDefaults({ 'deck1.power': ['F1'] });
    expect(keymap['deck1.power']).toEqual(['F1']);
    expect(keymap['deck2.power']).toEqual(BUILTIN_KEYMAP['deck2.power']);
  });

  it('stores only the differences from the built-in layout', () => {
    expect(assignDefault({}, 'deck1.startStop', 'KeyM')).toEqual({ 'deck1.startStop': ['KeyM'] });
    // binding the built-in key again removes the override
    expect(assignDefault({ 'deck1.startStop': ['KeyM'] }, 'deck1.startStop', 'KeyQ')).toEqual({});
  });

  it('takes the key away from the action that had it', () => {
    // KeyW is the built-in key of "active.pitchUp"
    expect(BUILTIN_KEYMAP['active.pitchUp']).toEqual(['KeyW']);
    const next = assignDefault({}, 'deck1.startStop', 'KeyW');
    expect(next).toEqual({ 'deck1.startStop': ['KeyW'], 'active.pitchUp': [] });
    expect(KeymapOverridesSchema.safeParse(next).success).toBe(true);
  });

  it('clears a key', () => {
    expect(clearDefault({}, 'app.help')).toEqual({ 'app.help': [] });
    expect(clearDefault({ 'app.help': ['F1'] }, 'app.help')).toEqual({ 'app.help': [] });
  });

  it('resets one action to its built-in key without creating duplicates', () => {
    // KeyQ (built-in for deck1.startStop) was moved to "app.help"
    const defaults = { 'deck1.startStop': ['KeyM'], 'app.help': ['KeyQ'] };
    const reset = resetDefault(defaults, 'deck1.startStop');
    expect(reset).toEqual({ 'app.help': [] });
    expect(KeymapOverridesSchema.safeParse(reset).success).toBe(true);
    expect(resetDefault({ 'app.menu': ['F2'] }, 'app.menu')).toEqual({});
  });

  it('marks actions present in the overrides as custom', () => {
    expect(isCustomDefault({ 'app.help': ['F1'] }, 'app.help')).toBe(true);
    expect(isCustomDefault({ 'app.help': ['F1'] }, 'app.menu')).toBe(false);
  });

  it('normalizes entries that equal the built-in layout away', () => {
    expect(normalizeDefaults({ 'deck1.power': ['Digit1'], 'app.help': ['F1'] })).toEqual({
      'app.help': ['F1'],
    });
  });
});
