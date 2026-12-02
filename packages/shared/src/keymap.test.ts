import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  ACTION_IDS,
  BUILTIN_KEYMAP,
  KeyCodeSchema,
  KeymapOverridesSchema,
  assignKey,
  buildKeyIndex,
  clearKey,
  diffKeymap,
  getAction,
  isActionId,
  keyCodeLabel,
  resolveKeymap,
} from './keymap.ts';

describe('action catalogue', () => {
  it('has active-deck controls, the same 13 controls on both decks, and global ones', () => {
    expect(ACTIONS.filter((a) => a.group === 'active')).toHaveLength(9);
    expect(ACTIONS.filter((a) => a.group === 'deck1')).toHaveLength(13);
    expect(ACTIONS.filter((a) => a.group === 'deck2')).toHaveLength(13);
    expect(ACTIONS.filter((a) => a.group === 'global')).toHaveLength(15);
    expect(new Set(ACTION_IDS).size).toBe(ACTION_IDS.length);
  });

  it('describes each action', () => {
    expect(getAction('deck1.brake')).toEqual({ id: 'deck1.brake', group: 'deck1', kind: 'hold' });
    expect(getAction('deck2.pitchUp').kind).toBe('repeat');
    expect(getAction('match.all').kind).toBe('press');
    expect(() => getAction('nope' as never)).toThrow();
    expect(isActionId('deck2.power')).toBe(true);
    expect(isActionId('deck3.power')).toBe(false);
  });
});

describe('BUILTIN_KEYMAP', () => {
  it('never binds a key twice and only uses valid keys', () => {
    const flat = ACTION_IDS.flatMap((id) => BUILTIN_KEYMAP[id]);
    expect(new Set(flat).size).toBe(flat.length);
    for (const code of flat) expect(KeyCodeSchema.safeParse(code).success).toBe(true);
    expect(KeymapOverridesSchema.safeParse(BUILTIN_KEYMAP).success).toBe(true);
  });

  it('uses the DJ-software layout for the active deck: W/S tempo, arrows to nudge', () => {
    expect(BUILTIN_KEYMAP['active.pitchUp']).toEqual(['KeyW']);
    expect(BUILTIN_KEYMAP['active.pitchDown']).toEqual(['KeyS']);
    expect(BUILTIN_KEYMAP['active.bendBack']).toEqual(['ArrowLeft']);
    expect(BUILTIN_KEYMAP['active.bendForward']).toEqual(['ArrowRight']);
    expect(BUILTIN_KEYMAP['focus.toggle']).toEqual(['Space']);
  });

  it('binds every active-deck and essential action; leaves optional per-deck ones free', () => {
    for (const action of ACTIONS) {
      if (action.group === 'active' || ['power', 'startStop'].some((n) => action.id.endsWith(n))) {
        expect(BUILTIN_KEYMAP[action.id], action.id).toHaveLength(1);
      }
    }
    expect(BUILTIN_KEYMAP['deck1.pitchUp']).toEqual([]);
    expect(BUILTIN_KEYMAP['focus.deck1']).toEqual([]);
  });
});

describe('KeymapOverridesSchema', () => {
  it('accepts partial maps', () => {
    expect(KeymapOverridesSchema.parse({ 'deck1.power': ['KeyM'] })).toEqual({
      'deck1.power': ['KeyM'],
    });
  });
  it('rejects unknown actions, invalid keys and duplicated keys', () => {
    expect(KeymapOverridesSchema.safeParse({ 'deck9.power': ['KeyM'] }).success).toBe(false);
    expect(KeymapOverridesSchema.safeParse({ 'deck1.power': ['Meta'] }).success).toBe(false);
    const dup = KeymapOverridesSchema.safeParse({
      'deck1.power': ['KeyM'],
      'deck2.power': ['KeyM'],
    });
    expect(dup.success).toBe(false);
    expect(dup.error?.issues[0]?.message).toContain('KeyM');
  });
});

describe('resolveKeymap', () => {
  it('layers built-in < admin defaults < player overrides', () => {
    const admin = { 'deck1.power': ['KeyM'], 'match.all': ['Space'] };
    const player = { 'deck1.power': ['F1'] };
    const map = resolveKeymap(admin, undefined, player);
    expect(map['deck1.power']).toEqual(['F1']);
    expect(map['match.all']).toEqual(['Space']);
    expect(map['deck2.power']).toEqual(BUILTIN_KEYMAP['deck2.power']);
  });

  it('a key claimed by a higher layer is taken from the action that had it below', () => {
    const map = resolveKeymap({ 'match.all': ['Space'] });
    expect(map['match.all']).toEqual(['Space']);
    expect(map['focus.toggle']).toEqual([]);
    expect(buildKeyIndex(map).get('Space')).toBe('match.all');
  });

  it('ignores unknown actions in stored data', () => {
    const map = resolveKeymap({ bogus: ['KeyM'] } as never);
    expect(map).toEqual(BUILTIN_KEYMAP);
  });
});

describe('assignKey / clearKey', () => {
  it('moves a key from its previous action and reports it', () => {
    const { keymap, displaced } = assignKey(BUILTIN_KEYMAP, 'deck1.power', 'KeyQ');
    expect(keymap['deck1.power']).toEqual(['KeyQ']);
    expect(keymap['deck1.startStop']).toEqual([]);
    expect(displaced).toEqual(['deck1.startStop']);
    expect(BUILTIN_KEYMAP['deck1.startStop']).toEqual(['KeyQ']);
  });

  it('reassigning the same key to the same action displaces nothing', () => {
    expect(assignKey(BUILTIN_KEYMAP, 'deck1.power', 'Digit1').displaced).toEqual([]);
  });

  it('clears an action', () => {
    expect(clearKey(BUILTIN_KEYMAP, 'app.help')['app.help']).toEqual([]);
  });
});

describe('buildKeyIndex / diffKeymap', () => {
  it('looks up actions by key code', () => {
    const index = buildKeyIndex(BUILTIN_KEYMAP);
    expect(index.get('KeyQ')).toBe('deck1.startStop');
    expect(index.get('KeyP')).toBe('deck2.startStop');
    expect(index.get('F12')).toBeUndefined();
  });

  it('keeps only what differs from the base', () => {
    const { keymap } = assignKey(BUILTIN_KEYMAP, 'deck1.power', 'KeyM');
    expect(diffKeymap(keymap, BUILTIN_KEYMAP)).toEqual({ 'deck1.power': ['KeyM'] });
    expect(diffKeymap(BUILTIN_KEYMAP, BUILTIN_KEYMAP)).toEqual({});
  });
});

describe('keyCodeLabel', () => {
  it('produces readable labels', () => {
    expect(keyCodeLabel('KeyQ')).toBe('Q');
    expect(keyCodeLabel('Digit7')).toBe('7');
    expect(keyCodeLabel('Numpad4')).toBe('Num 4');
    expect(keyCodeLabel('Semicolon')).toBe(';');
    expect(keyCodeLabel('Escape')).toBe('Esc');
    expect(keyCodeLabel('F5')).toBe('F5');
  });
});
