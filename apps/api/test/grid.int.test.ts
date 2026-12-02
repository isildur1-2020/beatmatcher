import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prepareDatabase } from '../src/bootstrap.ts';
import { loadCatalog } from '../src/catalog.ts';
import { loadCatalogGrid, type CatalogGrid } from '../src/catalog-grid.ts';
import { createPgliteDatabase, type Database } from '../src/db/client.ts';
import { tracks } from '../src/db/schema.ts';
import { backfillCatalogGrid, seedCatalogIfEmpty } from '../src/db/seed.ts';
import { defaultMigrationsFolder } from '../src/paths.ts';
import { FIXTURE_CATALOG, FIXTURE_GRID } from './helpers.ts';

let tmpDir: string;
let grid: CatalogGrid;
let seedBpm: Map<string, number>;

beforeAll(async () => {
  tmpDir = await mkdtemp(path.join(tmpdir(), 'bm-grid-int-'));
  grid = (await loadCatalogGrid(FIXTURE_GRID))!;
  seedBpm = new Map((await loadCatalog(FIXTURE_CATALOG)).map((t) => [t.fileName, t.bpm]));
});

afterAll(async () => {
  await rm(tmpDir, { recursive: true, force: true });
});

/** Grid fields of every row, keyed by `<origin>:<fileName>`. */
async function gridState(database: Database) {
  const rows = await database.db
    .select({
      origin: tracks.origin,
      fileName: tracks.fileName,
      bpm: tracks.bpm,
      beatOffsetMs: tracks.beatOffsetMs,
      gridStatus: tracks.gridStatus,
    })
    .from(tracks);
  return Object.fromEntries(
    rows.map((r) => [`${r.origin}:${r.fileName}`, [r.bpm, r.beatOffsetMs, r.gridStatus]]),
  );
}

describe('upgrading a database seeded before the grid analysis', () => {
  let database: Database;

  beforeAll(async () => {
    // Migrations folder as it was before 0001 (only the initial migration in the journal).
    const legacy = path.join(tmpDir, 'migrations-0000');
    await mkdir(path.join(legacy, 'meta'), { recursive: true });
    const source = defaultMigrationsFolder();
    await cp(path.join(source, '0000_init.sql'), path.join(legacy, '0000_init.sql'));
    const journal = JSON.parse(await readFile(path.join(source, 'meta', '_journal.json'), 'utf8'));
    journal.entries = journal.entries.slice(0, 1);
    await writeFile(path.join(legacy, 'meta', '_journal.json'), JSON.stringify(journal));

    database = await createPgliteDatabase();
    await database.migrate(legacy);
    // Rows as the old seed inserted them (no grid_status column yet).
    await database.db.execute(sql`
      insert into tracks (title, bpm, category, file_name, origin, source_url) values
        ('Alpha Drum', 120, 'drum', 'alpha.mp3', 'catalog', 'https://media.example.test/audio/alpha.mp3'),
        ('bravo drum', 124, 'drum', 'bravo.mp3', 'catalog', 'https://media.example.test/audio/bravo.mp3'),
        ('Charlie Arp', 122, 'arpeggio', 'charlie.mp3', 'catalog', 'https://media.example.test/audio/charlie.mp3'),
        ('Delta Drum', 130, 'drum', 'delta.mp3', 'catalog', 'https://media.example.test/audio/delta.mp3'),
        ('Same file, uploaded', 100, 'drum', 'alpha.mp3', 'upload', null)
    `);
  });

  afterAll(async () => {
    await database?.close();
  });

  it('migration 0001 adds grid_status = unchecked to existing rows', async () => {
    await database.migrate(); // applies 0001 only
    expect(await gridState(database)).toEqual({
      'catalog:alpha.mp3': [120, 0, 'unchecked'],
      'catalog:bravo.mp3': [124, 0, 'unchecked'],
      'catalog:charlie.mp3': [122, 0, 'unchecked'],
      'catalog:delta.mp3': [130, 0, 'unchecked'],
      'upload:alpha.mp3': [100, 0, 'unchecked'],
    });
    await expect(
      database.db.update(tracks).set({ gridStatus: 'bogus' as never }),
    ).rejects.toThrow();
  });

  it('backfills only untouched unchecked catalog rows, and is idempotent', async () => {
    // Admin edits made before the backfill: a status on charlie, a BPM on bravo.
    await database.db
      .update(tracks)
      .set({ gridStatus: 'verified' })
      .where(eq(tracks.fileName, 'charlie.mp3'));
    await database.db.update(tracks).set({ bpm: 125 }).where(eq(tracks.fileName, 'bravo.mp3'));

    expect(await backfillCatalogGrid(database.db, grid, { seedBpm })).toEqual({
      updated: 1,
      skipped: 1,
    });
    const expected = {
      'catalog:alpha.mp3': [120, 0, 'verified'], // from the grid
      'catalog:bravo.mp3': [125, 0, 'unchecked'], // BPM edited by an admin: left alone
      'catalog:charlie.mp3': [122, 0, 'verified'], // status set by an admin: never overwritten
      'catalog:delta.mp3': [130, 0, 'unchecked'], // not in the grid
      'upload:alpha.mp3': [100, 0, 'unchecked'], // uploads are never touched
    };
    expect(await gridState(database)).toEqual(expected);

    expect(await backfillCatalogGrid(database.db, grid, { seedBpm })).toEqual({
      updated: 0,
      skipped: 1,
    });
    expect(await gridState(database)).toEqual(expected);
  });

  it('without seed BPMs, every unchecked catalog row in the grid is updated', async () => {
    expect(await backfillCatalogGrid(database.db, grid)).toEqual({ updated: 1, skipped: 0 });
    expect((await gridState(database))['catalog:bravo.mp3']).toEqual([123.991, 15, 'corrected']);
  });
});

describe('seeding with the grid analysis', () => {
  it('stores the analysed BPM, offset and status; unanalysed loops stay unchecked', async () => {
    const database = await createPgliteDatabase();
    try {
      await database.migrate();
      expect(await seedCatalogIfEmpty(database.db, FIXTURE_CATALOG, undefined, grid)).toBe(4);
      expect(await gridState(database)).toEqual({
        'catalog:alpha.mp3': [120, 0, 'verified'],
        'catalog:bravo.mp3': [123.991, 15, 'corrected'],
        'catalog:charlie.mp3': [122, 3, 'doubtful'],
        'catalog:delta.mp3': [130, 0, 'unchecked'],
      });
      expect(await backfillCatalogGrid(database.db, grid, { seedBpm })).toEqual({
        updated: 0,
        skipped: 0,
      });
    } finally {
      await database.close();
    }
  });
});

describe('prepareDatabase', () => {
  it('seeds without grid data when the file is missing, then backfills on a later boot', async () => {
    const database = await createPgliteDatabase();
    const config = { seedCatalog: true, catalogPath: FIXTURE_CATALOG };
    try {
      const first = await prepareDatabase(database, {
        ...config,
        catalogGridPath: path.join(tmpDir, 'missing.json'),
      });
      expect(first).toEqual({ seeded: 4, gridBackfilled: 0 });
      expect(Object.values(await gridState(database)).map((r) => r[2])).toEqual([
        'unchecked',
        'unchecked',
        'unchecked',
        'unchecked',
      ]);

      const second = await prepareDatabase(database, { ...config, catalogGridPath: FIXTURE_GRID });
      expect(second).toEqual({ seeded: 0, gridBackfilled: 3 });
      expect((await gridState(database))['catalog:charlie.mp3']).toEqual([122, 3, 'doubtful']);

      const third = await prepareDatabase(database, { ...config, catalogGridPath: FIXTURE_GRID });
      expect(third).toEqual({ seeded: 0, gridBackfilled: 0 });
    } finally {
      await database.close();
    }
  });

  it('still backfills when the catalog file cannot be read (no edit guard)', async () => {
    const database = await createPgliteDatabase();
    try {
      await prepareDatabase(database, {
        seedCatalog: true,
        catalogPath: FIXTURE_CATALOG,
        catalogGridPath: path.join(tmpDir, 'missing.json'),
      });
      const result = await prepareDatabase(database, {
        seedCatalog: false,
        catalogPath: path.join(tmpDir, 'missing-catalog.json'),
        catalogGridPath: FIXTURE_GRID,
      });
      expect(result).toEqual({ seeded: 0, gridBackfilled: 3 });
    } finally {
      await database.close();
    }
  });
});
