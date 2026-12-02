import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { prepareDatabase } from '../src/bootstrap.ts';
import { parseConfig, type AppConfig } from '../src/config.ts';
import { createPgliteDatabase } from '../src/db/client.ts';
import { TEST_MASTER_KEY } from './helpers.ts';

let tmpDir: string;
let config: AppConfig;

beforeAll(async () => {
  tmpDir = await mkdtemp(path.join(tmpdir(), 'bm-api-boot-'));
  // Real catalog (default CATALOG_PATH), PGlite persisted on disk, app-owned database.
  config = parseConfig({
    ADMIN_MASTER_KEY: TEST_MASTER_KEY,
    PGLITE_DIR: path.join(tmpDir, 'pglite'),
    MEDIA_DIR: path.join(tmpDir, 'media'),
    MEDIA_SYNC_ON_BOOT: 'false',
  });
});

afterAll(async () => {
  await rm(tmpDir, { recursive: true, force: true });
});

describe('boot with an on-disk PGlite database', () => {
  it('migrates, seeds the 420 catalog loops once, and persists across restarts', async () => {
    const app = await buildApp({ config, logger: false });
    const first = await prepareDatabase(app.database, config);
    expect(first).toEqual({ seeded: 420, gridBackfilled: 0 }); // grid applied while seeding
    expect(app.database.kind).toBe('pglite');

    const health = await app.inject({ method: 'GET', url: '/api/health' });
    expect(health.json()).toEqual({ status: 'ok' });
    // No media downloaded yet: every track exists but none is playable.
    const game = await app.inject({ method: 'GET', url: '/api/game' });
    expect(game.json()).toMatchObject({ tracks: [], matchups: [] });
    await app.close(); // closes the database it created

    const restarted = await buildApp({ config, logger: false });
    expect(await prepareDatabase(restarted.database, config)).toEqual({
      seeded: 0,
      gridBackfilled: 0,
    });
    const login = await restarted.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { key: TEST_MASTER_KEY },
    });
    const cookie = login.cookies.find((c) => c.name === 'bm_admin')!.value;
    const status = await restarted.inject({
      method: 'GET',
      url: '/api/admin/media/status',
      cookies: { bm_admin: cookie },
    });
    const adminTracks = await restarted.inject({
      method: 'GET',
      url: '/api/admin/tracks',
      cookies: { bm_admin: cookie },
    });
    const counts: Record<string, number> = {};
    for (const track of adminTracks.json<Array<{ gridStatus: string }>>()) {
      counts[track.gridStatus] = (counts[track.gridStatus] ?? 0) + 1;
    }
    expect(counts).toEqual({ verified: 396, corrected: 7, doubtful: 17 });
    expect(status.json()).toEqual({
      total: 420,
      available: 0,
      missing: 420,
      syncing: false,
      lastError: null,
    });
    await restarted.close();
  });

  it('does not seed when SEED_CATALOG is false, and reports 503 without a database', async () => {
    const database = await createPgliteDatabase();
    const noSeed = { ...config, seedCatalog: false };
    expect((await prepareDatabase(database, noSeed)).seeded).toBe(0);
    const app = await buildApp({ config: noSeed, database, logger: false });
    expect((await app.inject({ method: 'GET', url: '/api/game' })).json().tracks).toEqual([]);

    await database.close();
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ error: 'unavailable', message: 'Database unavailable' });
    await app.close();
  });
});
