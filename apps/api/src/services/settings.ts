import {
  DEFAULT_SETTINGS,
  GameSettingsSchema,
  type GameSettings,
  type GameSettingsUpdate,
} from '@beatmatcher/shared';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { settings } from '../db/schema.ts';

const SETTINGS_ID = 1;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Recursively merge plain objects; arrays and scalars from `override` replace `base`. */
export function deepMerge<T>(base: T, override: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(override)) {
    return (override === undefined ? base : override) as T;
  }
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (value === undefined || UNSAFE_KEYS.has(key)) continue;
    result[key] = key in base ? deepMerge(base[key], value) : value;
  }
  return result as T;
}

/**
 * DEFAULT_SETTINGS deep-merged with what is stored. Stored values that are no longer valid (e.g.
 * after a schema change) fall back to the default of their top-level field instead of failing.
 */
export function resolveSettings(stored: unknown): GameSettings {
  const merged = deepMerge(DEFAULT_SETTINGS, stored);
  const parsed = GameSettingsSchema.safeParse(merged);
  if (parsed.success) return parsed.data;

  const shape = GameSettingsSchema.shape;
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(shape) as Array<keyof GameSettings>) {
    const field = shape[key].safeParse((merged as Record<string, unknown>)[key]);
    result[key] = field.success ? field.data : DEFAULT_SETTINGS[key];
  }
  return GameSettingsSchema.parse(result);
}

/** Shallow merge of an update over the current settings; the result must be valid. */
export function applySettingsUpdate(
  current: GameSettings,
  update: GameSettingsUpdate,
): GameSettings {
  return GameSettingsSchema.parse({ ...current, ...update });
}

export async function getSettings(db: Db): Promise<GameSettings> {
  const [row] = await db.select().from(settings).where(eq(settings.id, SETTINGS_ID));
  return resolveSettings(row?.data ?? {});
}

export async function saveSettings(db: Db, value: GameSettings): Promise<GameSettings> {
  const data = GameSettingsSchema.parse(value);
  await db
    .insert(settings)
    .values({ id: SETTINGS_ID, data })
    .onConflictDoUpdate({ target: settings.id, set: { data } });
  return data;
}

export async function updateSettings(db: Db, update: GameSettingsUpdate): Promise<GameSettings> {
  return db.transaction(async (tx) => {
    const current = await getSettings(tx);
    return saveSettings(tx, applySettingsUpdate(current, update));
  });
}
