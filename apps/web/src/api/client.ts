import {
  type AdminTrack,
  AdminTrackSchema,
  type GamePayload,
  GamePayloadSchema,
  type GameSettings,
  GameSettingsSchema,
  type GameSettingsUpdate,
  type Matchup,
  type MatchupCreate,
  MatchupSchema,
  type MatchupUpdate,
  type MediaStatus,
  MediaStatusSchema,
  type Session,
  SessionSchema,
  type TrackUpdate,
} from '@beatmatcher/shared';
import { z } from 'zod';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions<T> {
  method?: string;
  json?: unknown;
  body?: BodyInit;
  schema?: z.ZodType<T>;
  signal?: AbortSignal;
}

export async function request<T = void>(path: string, options: RequestOptions<T> = {}): Promise<T> {
  const { method = 'GET', json, body, schema, signal } = options;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      signal,
      credentials: 'same-origin',
      headers: json !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: json !== undefined ? JSON.stringify(json) : body,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, 'network_error', (error as Error).message);
  }

  if (!response.ok) {
    let payload: { error?: string; message?: string; details?: unknown } = {};
    try {
      payload = await response.json();
    } catch {
      // non-JSON error body
    }
    throw new ApiError(
      response.status,
      payload.error ?? `http_${response.status}`,
      payload.message ?? response.statusText,
      payload.details,
    );
  }

  if (response.status === 204 || !schema) return undefined as T;
  return schema.parse(await response.json());
}

const json = <T>(schema: z.ZodType<T>, method: string, path: string, body?: unknown) =>
  request<T>(path, { method, json: body, schema });

export const api = {
  getGame: (signal?: AbortSignal): Promise<GamePayload> =>
    request('/api/game', { schema: GamePayloadSchema, signal }),

  auth: {
    session: (): Promise<Session> => request('/api/auth/session', { schema: SessionSchema }),
    login: (key: string): Promise<void> =>
      request('/api/auth/login', { method: 'POST', json: { key } }),
    logout: (): Promise<void> => request('/api/auth/logout', { method: 'POST' }),
  },

  admin: {
    listTracks: (): Promise<AdminTrack[]> =>
      request('/api/admin/tracks', { schema: z.array(AdminTrackSchema) }),
    updateTrack: (id: string, update: TrackUpdate): Promise<AdminTrack> =>
      json(AdminTrackSchema, 'PATCH', `/api/admin/tracks/${id}`, update),
    deleteTrack: (id: string): Promise<void> =>
      request(`/api/admin/tracks/${id}`, { method: 'DELETE' }),
    uploadTrack: (form: FormData): Promise<AdminTrack> =>
      request('/api/admin/tracks', { method: 'POST', body: form, schema: AdminTrackSchema }),

    listMatchups: (): Promise<Matchup[]> =>
      request('/api/admin/matchups', { schema: z.array(MatchupSchema) }),
    createMatchup: (body: MatchupCreate): Promise<Matchup> =>
      json(MatchupSchema, 'POST', '/api/admin/matchups', body),
    updateMatchup: (id: string, update: MatchupUpdate): Promise<Matchup> =>
      json(MatchupSchema, 'PATCH', `/api/admin/matchups/${id}`, update),
    deleteMatchup: (id: string): Promise<void> =>
      request(`/api/admin/matchups/${id}`, { method: 'DELETE' }),
    reorderMatchups: (ids: string[]): Promise<Matchup[]> =>
      json(z.array(MatchupSchema), 'PUT', '/api/admin/matchups/order', { ids }),

    getSettings: (): Promise<GameSettings> =>
      request('/api/admin/settings', { schema: GameSettingsSchema }),
    updateSettings: (update: GameSettingsUpdate): Promise<GameSettings> =>
      json(GameSettingsSchema, 'PUT', '/api/admin/settings', update),

    mediaStatus: (): Promise<MediaStatus> =>
      request('/api/admin/media/status', { schema: MediaStatusSchema }),
    mediaSync: (): Promise<void> => request('/api/admin/media/sync', { method: 'POST' }),
  },
};
