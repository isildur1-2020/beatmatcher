import {
  type GameSettings,
  GameSettingsSchema,
  type KeymapOverrides,
  type PhysicsSettings,
  type SelectionMode,
} from '@beatmatcher/shared';
import type { MessageKey } from '../../i18n/i18n.ts';
import { normalizeDefaults } from './keymapDefaults.ts';
import { parseLooseNumber } from './trackValidation.ts';

export const PHYSICS_KEYS = ['recordFriction', 'platterInertia', 'platterFriction'] as const;
export type PhysicsKey = (typeof PHYSICS_KEYS)[number];

const pitchSchema = GameSettingsSchema.shape.pitchRangePercent;
export const PITCH_RANGE_MIN = pitchSchema.minValue ?? 4;
export const PITCH_RANGE_MAX = pitchSchema.maxValue ?? 50;

/** Form state: numbers are kept as typed so half-written values ("0.") are not lost. */
export interface SettingsDraft {
  selectionMode: SelectionMode;
  pitchRangePercent: string;
  physics: Record<PhysicsKey, string>;
  defaultKeymap: KeymapOverrides;
}

export type SettingsField = 'pitchRangePercent' | PhysicsKey | 'defaultKeymap';
export type SettingsErrors = Partial<Record<SettingsField, MessageKey>>;

export function toDraft(settings: GameSettings): SettingsDraft {
  return {
    selectionMode: settings.selectionMode,
    pitchRangePercent: String(settings.pitchRangePercent),
    physics: {
      recordFriction: String(settings.physics.recordFriction),
      platterInertia: String(settings.physics.platterInertia),
      platterFriction: String(settings.physics.platterFriction),
    },
    defaultKeymap: normalizeDefaults(settings.defaultKeymap),
  };
}

const ERROR_FOR: Record<SettingsField, MessageKey> = {
  pitchRangePercent: 'admin.validation.pitchRange',
  recordFriction: 'admin.validation.physics',
  platterInertia: 'admin.validation.physics',
  platterFriction: 'admin.validation.physics',
  defaultKeymap: 'admin.validation.keymap',
};

function fieldOf(path: readonly PropertyKey[]): SettingsField | null {
  const [head, second] = path;
  if (head === 'pitchRangePercent' || head === 'defaultKeymap') return head;
  if (head === 'physics' && (PHYSICS_KEYS as readonly PropertyKey[]).includes(second ?? '')) {
    return second as PhysicsKey;
  }
  return null;
}

/** Validates the draft with the shared schema (the same one the API uses). */
export function parseDraft(
  draft: SettingsDraft,
): { ok: true; settings: GameSettings } | { ok: false; errors: SettingsErrors } {
  const physics = Object.fromEntries(
    PHYSICS_KEYS.map((key) => [key, parseLooseNumber(draft.physics[key])]),
  ) as unknown as PhysicsSettings;
  const candidate = {
    selectionMode: draft.selectionMode,
    pitchRangePercent: parseLooseNumber(draft.pitchRangePercent),
    physics,
    defaultKeymap: draft.defaultKeymap,
  };
  const result = GameSettingsSchema.safeParse(candidate);
  if (result.success) return { ok: true, settings: result.data };
  const errors: SettingsErrors = {};
  for (const issue of result.error.issues) {
    const field = fieldOf(issue.path);
    if (field) errors[field] = ERROR_FOR[field];
  }
  return { ok: false, errors };
}

/** Stable representation used to compare settings (key order, normalized keymap). */
function canonical(settings: GameSettings): string {
  return JSON.stringify([
    settings.selectionMode,
    settings.pitchRangePercent,
    PHYSICS_KEYS.map((key) => settings.physics[key]),
    normalizeDefaults(settings.defaultKeymap),
  ]);
}

/** True when the draft differs from the saved settings (an invalid draft always counts). */
export function isDraftDirty(draft: SettingsDraft, saved: GameSettings): boolean {
  const parsed = parseDraft(draft);
  return !parsed.ok || canonical(parsed.settings) !== canonical(saved);
}
