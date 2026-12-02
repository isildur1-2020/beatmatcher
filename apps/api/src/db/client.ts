import { mkdir } from 'node:fs/promises';
import type { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { defaultMigrationsFolder } from '../paths.ts';
import { lockDataDir } from './lock.ts';
import * as schema from './schema.ts';

export type Schema = typeof schema;

/** Driver-agnostic Drizzle database: both PGlite and node-postgres databases satisfy it. */
export type Db = PgDatabase<PgQueryResultHKT, Schema>;

export type DatabaseKind = 'pglite' | 'postgres';

export interface Database {
  readonly kind: DatabaseKind;
  readonly db: Db;
  /** Apply the SQL migrations (defaults to the bundled/source `drizzle/` folder). */
  migrate(migrationsFolder?: string): Promise<void>;
  /** Trivial round-trip used by the health check. */
  ping(): Promise<void>;
  close(): Promise<void>;
}

/**
 * Embedded PostgreSQL (WASM). Pass an existing client, a data directory, or nothing for an
 * in-memory database (tests).
 */
export async function createPgliteDatabase(source?: PGlite | string): Promise<Database> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  let client: PGlite;
  let unlock = async () => {};
  if (source === undefined) {
    client = new PGlite();
  } else if (typeof source === 'string') {
    if (!source.startsWith('memory://')) {
      await mkdir(source, { recursive: true });
      unlock = await lockDataDir(source);
    }
    client = new PGlite(source);
  } else {
    client = source;
  }
  try {
    await client.waitReady;
  } catch (error) {
    await unlock();
    throw error;
  }
  const db = drizzle({ client, schema });
  return {
    kind: 'pglite',
    db,
    async migrate(migrationsFolder = defaultMigrationsFolder()) {
      const { migrate } = await import('drizzle-orm/pglite/migrator');
      await migrate(db, { migrationsFolder });
    },
    async ping() {
      await db.execute(sql`select 1`);
    },
    async close() {
      if (!client.closed) await client.close();
      await unlock();
    },
  };
}

/** Regular PostgreSQL through a node-postgres pool. */
export async function createPostgresDatabase(connectionString: string): Promise<Database> {
  const { Pool } = await import('pg');
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pool = new Pool({ connectionString, max: 10 });
  // An idle client losing its connection emits 'error' on the pool; unhandled, it would crash
  // the process. The pool replaces the client by itself.
  pool.on('error', (error) => console.error('PostgreSQL pool error:', error.message));
  const db = drizzle({ client: pool, schema });
  let closed = false;
  return {
    kind: 'postgres',
    db,
    async migrate(migrationsFolder = defaultMigrationsFolder()) {
      const { migrate } = await import('drizzle-orm/node-postgres/migrator');
      await migrate(db, { migrationsFolder });
    },
    async ping() {
      await db.execute(sql`select 1`);
    },
    async close() {
      if (closed) return;
      closed = true;
      await pool.end();
    },
  };
}

/** PostgreSQL when `databaseUrl` is set, embedded PGlite in `pgliteDir` otherwise. */
export function createDatabase(options: {
  databaseUrl: string | undefined;
  pgliteDir: string;
}): Promise<Database> {
  return options.databaseUrl
    ? createPostgresDatabase(options.databaseUrl)
    : createPgliteDatabase(options.pgliteDir);
}
