import { z } from 'zod';
import { PublicMatchupSchema } from './matchups.ts';
import { GameSettingsSchema } from './settings.ts';
import { PublicTrackSchema } from './tracks.ts';

/** GET /api/game — everything the game needs to start. */
export const GamePayloadSchema = z.object({
  settings: GameSettingsSchema,
  tracks: z.array(PublicTrackSchema),
  matchups: z.array(PublicMatchupSchema),
});
export type GamePayload = z.infer<typeof GamePayloadSchema>;

/** POST /api/auth/login */
export const LoginSchema = z.object({
  key: z.string().min(1).max(512),
});
export type Login = z.infer<typeof LoginSchema>;

/** GET /api/auth/session */
export const SessionSchema = z.object({
  authenticated: z.boolean(),
});
export type Session = z.infer<typeof SessionSchema>;

/** GET /api/admin/media/status */
export const MediaStatusSchema = z.object({
  total: z.number().int(),
  available: z.number().int(),
  missing: z.number().int(),
  syncing: z.boolean(),
  lastError: z.string().nullable(),
});
export type MediaStatus = z.infer<typeof MediaStatusSchema>;

/** Shape of every error response from the API. */
export const ApiErrorSchema = z.object({
  error: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
