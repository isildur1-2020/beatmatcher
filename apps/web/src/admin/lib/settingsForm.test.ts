import { DEFAULT_SETTINGS } from '@beatmatcher/shared';
import { describe, expect, it } from 'vitest';
import {
  PITCH_RANGE_MAX,
  PITCH_RANGE_MIN,
  isDraftDirty,
  parseDraft,
  toDraft,
} from './settingsForm.ts';

describe('settings form', () => {
  it('round-trips the saved settings', () => {
    const draft = toDraft(DEFAULT_SETTINGS);
    expect(draft.pitchRangePercent).toBe('10');
    expect(draft.physics.recordFriction).toBe('0.999');
    expect(parseDraft(draft)).toEqual({ ok: true, settings: DEFAULT_SETTINGS });
    expect(isDraftDirty(draft, DEFAULT_SETTINGS)).toBe(false);
  });

  it('exposes the pitch range limits of the shared schema', () => {
    expect([PITCH_RANGE_MIN, PITCH_RANGE_MAX]).toEqual([4, 50]);
  });

  it('accepts comma decimals', () => {
    const draft = { ...toDraft(DEFAULT_SETTINGS), pitchRangePercent: '7,5' };
    const parsed = parseDraft(draft);
    expect(parsed.ok && parsed.settings.pitchRangePercent).toBe(7.5);
    expect(isDraftDirty(draft, DEFAULT_SETTINGS)).toBe(true);
  });

  it('maps schema issues to form fields', () => {
    const draft = toDraft(DEFAULT_SETTINGS);
    const parsed = parseDraft({
      ...draft,
      pitchRangePercent: '51',
      physics: { recordFriction: '1', platterInertia: '0', platterFriction: '' },
      defaultKeymap: { 'deck1.power': ['KeyA'], 'deck2.power': ['KeyA'] },
    });
    expect(parsed).toEqual({
      ok: false,
      errors: {
        pitchRangePercent: 'admin.validation.pitchRange',
        recordFriction: 'admin.validation.physics',
        platterInertia: 'admin.validation.physics',
        platterFriction: 'admin.validation.physics',
        defaultKeymap: 'admin.validation.keymap',
      },
    });
  });

  it('does not count formatting differences as changes', () => {
    const saved = {
      ...DEFAULT_SETTINGS,
      defaultKeymap: { 'app.help': ['F1'], 'deck1.power': ['F2'] },
    };
    const draft = { ...toDraft(saved), pitchRangePercent: '10.0' };
    expect(isDraftDirty(draft, saved)).toBe(false);
    expect(isDraftDirty({ ...draft, selectionMode: 'library' }, saved)).toBe(true);
    expect(isDraftDirty({ ...draft, pitchRangePercent: 'x' }, saved)).toBe(true);
  });
});
