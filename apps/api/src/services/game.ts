import type {
  AdminTrack,
  GamePayload,
  GameSettings,
  Matchup,
  PublicMatchup,
  PublicTrack,
} from '@beatmatcher/shared';
import type { MatchupRow, TrackRow } from '../db/schema.ts';

export const MEDIA_URL_PREFIX = '/media/';

export const mediaUrl = (fileName: string) => `${MEDIA_URL_PREFIX}${encodeURIComponent(fileName)}`;

export function toPublicTrack(row: TrackRow): PublicTrack {
  return {
    id: row.id,
    title: row.title,
    bpm: row.bpm,
    category: row.category,
    beatOffsetMs: row.beatOffsetMs,
    gridStatus: row.gridStatus,
    url: mediaUrl(row.fileName),
  };
}

export function toAdminTrack(row: TrackRow, available: boolean): AdminTrack {
  return {
    ...toPublicTrack(row),
    enabled: row.enabled,
    available,
    origin: row.origin,
    fileName: row.fileName,
    sourceUrl: row.sourceUrl,
    sha256: row.sha256,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toMatchup(row: MatchupRow): Matchup {
  return {
    id: row.id,
    leftTrackId: row.leftTrackId,
    rightTrackId: row.rightTrackId,
    position: row.position,
    enabled: row.enabled,
  };
}

const byPosition = (a: MatchupRow, b: MatchupRow) =>
  a.position - b.position || a.createdAt.getTime() - b.createdAt.getTime();

export interface GamePayloadInput {
  settings: GameSettings;
  tracks: TrackRow[];
  matchups: MatchupRow[];
  isAvailable: (fileName: string) => boolean;
}

/**
 * Public game data: enabled tracks whose audio file is available, and enabled matchups whose two
 * tracks are both in that list, ordered by position.
 */
export function buildGamePayload(input: GamePayloadInput): GamePayload {
  const tracks = input.tracks.filter((t) => t.enabled && input.isAvailable(t.fileName));
  const publicIds = new Set(tracks.map((t) => t.id));
  const matchups: PublicMatchup[] = input.matchups
    .filter((m) => m.enabled && publicIds.has(m.leftTrackId) && publicIds.has(m.rightTrackId))
    .sort(byPosition)
    .map((m) => ({ id: m.id, leftTrackId: m.leftTrackId, rightTrackId: m.rightTrackId }));
  return { settings: input.settings, tracks: tracks.map(toPublicTrack), matchups };
}
