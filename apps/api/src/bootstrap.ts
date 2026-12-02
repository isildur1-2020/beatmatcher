import { loadCatalog } from './catalog.ts';
import { loadCatalogGrid } from './catalog-grid.ts';
import type { AppConfig } from './config.ts';
import type { Database } from './db/client.ts';
import { backfillCatalogGrid, seedCatalogIfEmpty } from './db/seed.ts';
import { silentLogger, type Logger } from './logger.ts';

/**
 * Apply migrations, seed the legacy catalog (if enabled and the tracks table is empty), then
 * apply the catalog beat-grid analysis to catalogue rows still 'unchecked' (idempotent).
 * A missing/invalid grid file is logged and ignored.
 */
export async function prepareDatabase(
  database: Database,
  config: Pick<AppConfig, 'seedCatalog' | 'catalogPath' | 'catalogGridPath'>,
  log: Logger = silentLogger,
  options: { migrationsFolder?: string } = {},
): Promise<{ seeded: number; gridBackfilled: number }> {
  await database.migrate(options.migrationsFolder);
  log.info({ driver: database.kind }, 'Database migrations applied');

  const grid = await loadCatalogGrid(config.catalogGridPath, log);
  const seeded = config.seedCatalog
    ? await seedCatalogIfEmpty(database.db, config.catalogPath, log, grid)
    : 0;

  let gridBackfilled = 0;
  if (grid) {
    // Seed BPMs let the backfill recognise (and skip) rows whose BPM an admin already edited.
    const seedBpm = await loadCatalog(config.catalogPath).then(
      (catalog) => new Map(catalog.map((track) => [track.fileName, track.bpm])),
      (error: unknown) => {
        log.warn(
          { err: (error as Error).message },
          'Catalog unavailable: grid backfill runs without the admin-edit guard',
        );
        return undefined;
      },
    );
    gridBackfilled = (await backfillCatalogGrid(database.db, grid, { seedBpm }, log)).updated;
  }
  return { seeded, gridBackfilled };
}
