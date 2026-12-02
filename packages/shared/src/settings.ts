import { z } from 'zod';
import { KeymapOverridesSchema } from './keymap.ts';

/**
 * How the game picks the pair of tracks for each round:
 *  - random:   a random enabled matchup; if there are none, a random compatible pair from the library
 *  - sequence: enabled matchups in the order defined by the admin (loops); library fallback if none
 *  - library:  always a random compatible pair from the whole library (ignores matchups)
 */
export const SELECTION_MODES = ['random', 'sequence', 'library'] as const;
export const SelectionModeSchema = z.enum(SELECTION_MODES);
export type SelectionMode = z.infer<typeof SelectionModeSchema>;

export const PhysicsSettingsSchema = z.object({
  /** 0-1: how quickly the record catches up with the platter after being released. */
  recordFriction: z.number().gt(0).lt(1),
  /** 0-1: motor inertia when pressing start/stop. */
  platterInertia: z.number().gt(0).lt(1),
  /** 0-1: friction that slows the platter down when the power is switched off. */
  platterFriction: z.number().gt(0).lt(1),
});
export type PhysicsSettings = z.infer<typeof PhysicsSettingsSchema>;

export const GameSettingsSchema = z.object({
  selectionMode: SelectionModeSchema,
  pitchRangePercent: z.number().min(4).max(50),
  physics: PhysicsSettingsSchema,
  /** Admin-defined default key bindings (players can still override them locally). */
  defaultKeymap: KeymapOverridesSchema,
});
export type GameSettings = z.infer<typeof GameSettingsSchema>;

export const DEFAULT_SETTINGS: GameSettings = {
  selectionMode: 'random',
  pitchRangePercent: 10,
  physics: {
    recordFriction: 0.999,
    platterInertia: 0.01,
    platterFriction: 0.9,
  },
  defaultKeymap: {},
};

export const GameSettingsUpdateSchema = GameSettingsSchema.partial().refine(
  (v) => Object.keys(v).length > 0,
  { message: 'At least one field is required' },
);
export type GameSettingsUpdate = z.infer<typeof GameSettingsUpdateSchema>;
