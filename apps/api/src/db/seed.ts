import { and, count, eq } from 'drizzle-orm';
import { loadCatalog } from '../catalog.ts';
import { applyCatalogGrid, type CatalogGrid } from '../catalog-grid.ts';
import { silentLogger, type Logger } from '../logger.ts';
import type { Db } from './client.ts';
import { tracks } from './schema.ts';

/**
 * Insert the legacy catalog when the tracks table is empty, with the analysed beat grid (BPM,
 * first downbeat, grid status) when available. Returns the number of inserted rows.
 */
export async function seedCatalogIfEmpty(
  db: Db,
  catalogPath: string,
  log: Logger = silentLogger,
  grid: CatalogGrid | null = null,
): Promise<number> {
  const [row] = await db.select({ n: count() }).from(tracks);
  if ((row?.n ?? 0) > 0) {
    log.debug({ tracks: row?.n }, 'Catalog seed skipped: tracks table is not empty');
    return 0;
  }
  const catalog = (await loadCatalog(catalogPath)).map((track) => applyCatalogGrid(track, grid));
  if (catalog.length === 0) return 0;
  await db.transaction(async (tx) => {
    // Small batches keep every statement far below the bind-parameter limit.
    for (let i = 0; i < catalog.length; i += 200) {
      await tx.insert(tracks).values(catalog.slice(i, i + 200));
    }
  });
  const analysed = catalog.filter((track) => track.gridStatus !== 'unchecked').length;
  log.info({ tracks: catalog.length, analysed, catalogPath }, 'Seeded track catalog');
  return catalog.length;
}

export interface GridBackfillOptions {
  /**
   * Seed BPM of each catalogue file. When given, rows whose BPM or first downbeat no longer
   * match the seed values were edited by an admin and are left alone.
   */
  seedBpm?: ReadonlyMap<string, number>;
}

export interface GridBackfillResult {
  updated: number;
  /** Unchecked rows left alone because an admin edited their BPM/offset. */
  skipped: number;
}

/**
 * Apply the beat-grid analysis to existing catalogue rows that are still 'unchecked' (databases
 * seeded before the analysis existed). Idempotent: updated rows are no longer 'unchecked', and
 * rows whose status was set by an admin are never touched.
 */
export async function backfillCatalogGrid(
  db: Db,
  grid: CatalogGrid,
  options: GridBackfillOptions = {},
  log: Logger = silentLogger,
): Promise<GridBackfillResult> {
  const pending = and(eq(tracks.origin, 'catalog'), eq(tracks.gridStatus, 'unchecked'));
  const rows = await db
    .select({
      id: tracks.id,
      fileName: tracks.fileName,
      bpm: tracks.bpm,
      beatOffsetMs: tracks.beatOffsetMs,
    })
    .from(tracks)
    .where(pending);

  let skipped = 0;
  const updates: Array<{ id: string; fileName: string }> = [];
  for (const row of rows) {
    if (!grid.has(row.fileName)) continue;
    const seedBpm = options.seedBpm?.get(row.fileName);
    if (seedBpm !== undefined && (row.bpm !== seedBpm || row.beatOffsetMs !== 0)) {
      skipped++;
      continue;
    }
    updates.push(row);
  }

  if (updates.length > 0) {
    await db.transaction(async (tx) => {
      for (const { id, fileName } of updates) {
        const entry = grid.get(fileName)!;
        await tx
          .update(tracks)
          .set({ bpm: entry.bpm, beatOffsetMs: entry.beatOffsetMs, gridStatus: entry.gridStatus })
          .where(and(eq(tracks.id, id), pending));
      }
    });
  }
  if (updates.length > 0 || skipped > 0) {
    log.info(
      { updated: updates.length, skippedEdited: skipped },
      'Applied catalog beat-grid data to existing tracks',
    );
  }
  return { updated: updates.length, skipped };
}
