import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AdminTrackSchema, type AdminTrack } from '@beatmatcher/shared';
import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from 'fastify';
import { buildApp, type BuildAppOptions } from '../src/app.ts';
import { prepareDatabase } from '../src/bootstrap.ts';
import { parseConfig, type AppConfig } from '../src/config.ts';
import { createPgliteDatabase, type Database } from '../src/db/client.ts';
import type { FetchLike } from '../src/media/sync.ts';

export const TEST_MASTER_KEY = 'test-master-key';
export const FIXTURE_CATALOG = path.join(import.meta.dirname, 'fixtures', 'catalog.json');
/** Grid analysis: alpha verified, bravo corrected (123.991 BPM), charlie doubtful, delta none. */
export const FIXTURE_GRID = path.join(import.meta.dirname, 'fixtures', 'catalog-grid.json');
/** File names of the fixture catalog, by title. */
export const FIXTURE_FILES = {
  alpha: 'alpha.mp3',
  bravo: 'bravo.mp3',
  charlie: 'charlie.mp3',
  delta: 'delta.mp3',
} as const;

export interface TestContext {
  app: FastifyInstance;
  config: AppConfig;
  database: Database;
  tmpDir: string;
  mediaDir: string;
  /** Log in with the master key and return the session cookie value. */
  login(): Promise<string>;
  /** `app.inject` with the admin cookie. */
  admin(options: InjectOptions): Promise<LightMyRequestResponse>;
  /** All admin tracks, keyed by the first word of their (lowercased) title. */
  tracks(): Promise<Record<string, AdminTrack>>;
  close(): Promise<void>;
}

export interface TestContextOptions {
  /** Files created in MEDIA_DIR before the app starts (default: alpha, bravo, charlie). */
  mediaFiles?: string[];
  fetch?: FetchLike;
  env?: Record<string, string>;
  buildOptions?: Partial<BuildAppOptions>;
}

/** In-memory PGlite + temp MEDIA_DIR + fixture catalog + sync disabled. */
export async function createTestContext(options: TestContextOptions = {}): Promise<TestContext> {
  const tmpDir = await mkdtemp(path.join(tmpdir(), 'bm-api-test-'));
  const mediaDir = path.join(tmpDir, 'media');
  await mkdir(mediaDir, { recursive: true });
  const files = options.mediaFiles ?? [
    FIXTURE_FILES.alpha,
    FIXTURE_FILES.bravo,
    FIXTURE_FILES.charlie,
  ];
  for (const file of files) await writeFile(path.join(mediaDir, file), `fake audio ${file}`);

  const config = parseConfig({
    ADMIN_MASTER_KEY: TEST_MASTER_KEY,
    MEDIA_DIR: mediaDir,
    PGLITE_DIR: path.join(tmpDir, 'pglite'),
    MEDIA_SYNC_ON_BOOT: 'false',
    CATALOG_PATH: FIXTURE_CATALOG,
    CATALOG_GRID_PATH: FIXTURE_GRID,
    LOG_LEVEL: 'silent',
    ...options.env,
  });
  const database = await createPgliteDatabase();
  await prepareDatabase(database, config);
  const app = await buildApp({
    config,
    database,
    logger: false,
    fetch: options.fetch,
    mediaSync: { retryDelayMs: 0, timeoutMs: 5_000 },
    ...options.buildOptions,
  });
  await app.ready();

  let cookie: string | null = null;
  const login = async () => {
    if (cookie) return cookie;
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { key: TEST_MASTER_KEY },
      remoteAddress: '10.0.0.1',
    });
    const value = res.cookies.find((c) => c.name === 'bm_admin')?.value;
    if (res.statusCode !== 204 || !value) throw new Error(`Login failed: ${res.statusCode}`);
    cookie = value;
    return value;
  };
  const admin = async (inject: InjectOptions) =>
    app.inject({ ...inject, cookies: { ...inject.cookies, bm_admin: await login() } });

  return {
    app,
    config,
    database,
    tmpDir,
    mediaDir,
    login,
    admin,
    async tracks() {
      const res = await admin({ method: 'GET', url: '/api/admin/tracks' });
      const list = AdminTrackSchema.array().parse(res.json());
      return Object.fromEntries(
        list.map((track) => [track.title.toLowerCase().split(' ')[0]!, track]),
      );
    },
    async close() {
      await app.close();
      await database.close();
      await rm(tmpDir, { recursive: true, force: true });
    },
  };
}

/** Minimal valid PCM WAV file (mono, 8 kHz, 16-bit). */
export function makeWav(samples = 800): Buffer {
  const dataSize = samples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(8000, 24);
  buffer.writeUInt32LE(16000, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples; i++) {
    buffer.writeInt16LE(Math.round(Math.sin(i / 4) * 8000), 44 + i * 2);
  }
  return buffer;
}

/** Serialize a multipart form (via the WHATWG Request) for `app.inject`. */
export async function multipart(
  fields: Record<string, string>,
  file?: { name: string; data: Buffer; type?: string; field?: string },
): Promise<{ payload: Buffer; headers: Record<string, string> }> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  if (file) {
    form.append(
      file.field ?? 'file',
      new Blob([new Uint8Array(file.data)], { type: file.type ?? 'application/octet-stream' }),
      file.name,
    );
  }
  const request = new Request('http://localhost/', { method: 'POST', body: form });
  return {
    payload: Buffer.from(await request.arrayBuffer()),
    headers: { 'content-type': request.headers.get('content-type')! },
  };
}

/** Exact key set of a zod object schema (responses must not leak extra fields). */
export function keysOf(schema: { shape: Record<string, unknown> }): string[] {
  return Object.keys(schema.shape).sort();
}
