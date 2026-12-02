import type { MediaStatus } from '@beatmatcher/shared';
import { asc, eq, isNotNull } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { tracks } from '../db/schema.ts';
import type { MediaLibrary } from '../media/library.ts';
import type { DownloadTarget, MediaSyncService, MediaSyncStore } from '../media/sync.ts';

/** DB-backed persistence for the media sync. */
export function createDbMediaSyncStore(db: Db): MediaSyncStore {
  return {
    async listDownloadable() {
      const rows = await db
        .selectDistinctOn([tracks.fileName], {
          fileName: tracks.fileName,
          sourceUrl: tracks.sourceUrl,
        })
        .from(tracks)
        .where(isNotNull(tracks.sourceUrl))
        .orderBy(asc(tracks.fileName));
      return rows.filter((row): row is DownloadTarget => row.sourceUrl !== null);
    },
    async setSha256(fileName, sha256) {
      await db.update(tracks).set({ sha256 }).where(eq(tracks.fileName, fileName));
    },
  };
}

export async function getMediaStatus(
  db: Db,
  library: MediaLibrary,
  sync: Pick<MediaSyncService, 'syncing' | 'lastError'>,
): Promise<MediaStatus> {
  await library.ensureFresh();
  const rows = await db.select({ fileName: tracks.fileName }).from(tracks);
  const available = rows.filter((row) => library.has(row.fileName)).length;
  return {
    total: rows.length,
    available,
    missing: rows.length - available,
    syncing: sync.syncing,
    lastError: sync.lastError,
  };
}
