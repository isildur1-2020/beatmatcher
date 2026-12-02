import { rm } from 'node:fs/promises';
import type { TrackUpdate } from '@beatmatcher/shared';
import { asc, count, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { tracks, type NewTrackRow, type TrackRow } from '../db/schema.ts';
import type { MediaLibrary } from '../media/library.ts';

/** All tracks, case-insensitively sorted by title. */
export function listTracks(db: Db): Promise<TrackRow[]> {
  return db
    .select()
    .from(tracks)
    .orderBy(sql`lower(${tracks.title})`, asc(tracks.createdAt), asc(tracks.id));
}

export async function getTrack(db: Db, id: string): Promise<TrackRow | undefined> {
  const [row] = await db.select().from(tracks).where(eq(tracks.id, id));
  return row;
}

export async function insertTrack(db: Db, values: NewTrackRow): Promise<TrackRow> {
  const [row] = await db.insert(tracks).values(values).returning();
  if (!row) throw new Error('Track insert returned no row');
  return row;
}

export async function updateTrack(
  db: Db,
  id: string,
  update: TrackUpdate,
): Promise<TrackRow | undefined> {
  const [row] = await db.update(tracks).set(update).where(eq(tracks.id, id)).returning();
  return row;
}

/**
 * Delete a track (its matchups cascade). The media file is removed only for uploads that no other
 * track references; catalog files are kept since the sync would download them again anyway.
 */
export async function deleteTrack(
  db: Db,
  library: MediaLibrary,
  id: string,
): Promise<TrackRow | undefined> {
  const result = await db.transaction(async (tx) => {
    const [deleted] = await tx.delete(tracks).where(eq(tracks.id, id)).returning();
    if (!deleted) return undefined;
    const [usage] = await tx
      .select({ n: count() })
      .from(tracks)
      .where(eq(tracks.fileName, deleted.fileName));
    return { deleted, stillUsed: (usage?.n ?? 0) > 0 };
  });
  if (!result) return undefined;
  const { deleted, stillUsed } = result;
  if (deleted.origin === 'upload' && !stillUsed) {
    await rm(library.pathFor(deleted.fileName), { force: true });
    library.delete(deleted.fileName);
  }
  return deleted;
}
