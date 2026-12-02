import { DEFAULT_SETTINGS, type GameSettings } from '@beatmatcher/shared';
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { applySettingsUpdate, deepMerge, resolveSettings } from './settings.ts';

describe('deepMerge', () => {
  it('merges nested objects and replaces arrays and scalars', () => {
    expect(
      deepMerge(
        { a: 1, nested: { x: 1, y: 2 }, list: [1, 2] },
        { a: 2, nested: { y: 3 }, list: [3], extra: true },
      ),
    ).toEqual({ a: 2, nested: { x: 1, y: 3 }, list: [3], extra: true });
  });

  it('ignores undefined values and non-object overrides', () => {
    expect(deepMerge({ a: 1 }, { a: undefined })).toEqual({ a: 1 });
    expect(deepMerge({ a: 1 }, undefined)).toEqual({ a: 1 });
    expect(deepMerge({ a: 1 }, null)).toBeNull();
  });

  it('ignores prototype-polluting keys', () => {
    const merged = deepMerge({ a: 1 }, JSON.parse('{"__proto__": {"polluted": true}, "b": 2}'));
    expect(merged).toEqual({ a: 1, b: 2 });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('resolveSettings', () => {
  it('returns the defaults when nothing is stored', () => {
    expect(resolveSettings({})).toEqual(DEFAULT_SETTINGS);
    expect(resolveSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  });

  it('deep-merges partial stored settings over the defaults', () => {
    const resolved = resolveSettings({
      pitchRangePercent: 8,
      physics: { recordFriction: 0.5 },
      defaultKeymap: { 'deck1.startStop': ['Space'] },
    });
    expect(resolved).toEqual({
      ...DEFAULT_SETTINGS,
      pitchRangePercent: 8,
      physics: { ...DEFAULT_SETTINGS.physics, recordFriction: 0.5 },
      defaultKeymap: { 'deck1.startStop': ['Space'] },
    });
  });

  it('falls back to the default of each invalid field and drops unknown fields', () => {
    const resolved = resolveSettings({
      selectionMode: 'library',
      pitchRangePercent: 500,
      physics: { recordFriction: 7 },
      obsolete: 1,
    });
    expect(resolved).toEqual({ ...DEFAULT_SETTINGS, selectionMode: 'library' });
  });
});

describe('applySettingsUpdate', () => {
  const current: GameSettings = { ...DEFAULT_SETTINGS, pitchRangePercent: 16 };

  it('shallow-merges the update', () => {
    const physics = { recordFriction: 0.5, platterInertia: 0.2, platterFriction: 0.3 };
    expect(applySettingsUpdate(current, { selectionMode: 'sequence', physics })).toEqual({
      ...current,
      selectionMode: 'sequence',
      physics,
    });
  });

  it('validates the merged result', () => {
    expect(() => applySettingsUpdate(current, { pitchRangePercent: 2 })).toThrow(ZodError);
  });
});
