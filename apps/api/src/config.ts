import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { z } from 'zod';
import { defaultCatalogGridPath, defaultCatalogPath } from './paths.ts';

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export interface AppConfig {
  port: number;
  host: string;
  /** When set, PostgreSQL (node-postgres) is used; otherwise embedded PGlite. */
  databaseUrl: string | undefined;
  /** Absolute PGlite data directory (only used without DATABASE_URL). */
  pgliteDir: string;
  adminMasterKey: string;
  /** HMAC secret for admin session cookies. Random per process when not configured. */
  sessionSecret: string;
  /** Absolute directory containing the audio files. */
  mediaDir: string;
  mediaSyncOnBoot: boolean;
  seedCatalog: boolean;
  /** Absolute path of the legacy catalog used for the initial seed. */
  catalogPath: string;
  /** Absolute path of the beat-grid analysis of the catalog (applied at seed + backfill). */
  catalogGridPath: string;
  cookieSecure: boolean;
  /**
   * Fastify `trustProxy`: true/false, or a comma-separated list of trusted proxy addresses/CIDRs.
   * Set it when running behind nginx so the login rate limit sees the real client IP.
   */
  trustProxy: boolean | string;
  logLevel: LogLevel;
}

const optionalString = z.string().trim().min(1).optional();

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65_535).default(3000),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  DATABASE_URL: z
    .url({ protocol: /^postgres(ql)?$/, error: 'DATABASE_URL must be a postgres:// URL' })
    .optional(),
  PGLITE_DIR: z.string().trim().min(1).default('./data/pglite'),
  ADMIN_MASTER_KEY: z
    .string({ error: 'ADMIN_MASTER_KEY is required' })
    .min(8, 'ADMIN_MASTER_KEY must be at least 8 characters long'),
  SESSION_SECRET: z
    .string()
    .min(16, 'SESSION_SECRET must be at least 16 characters long')
    .optional(),
  MEDIA_DIR: z.string().trim().min(1).default('./media'),
  MEDIA_SYNC_ON_BOOT: z.stringbool().default(true),
  SEED_CATALOG: z.stringbool().default(true),
  CATALOG_PATH: optionalString,
  CATALOG_GRID_PATH: optionalString,
  COOKIE_SECURE: z.stringbool().default(false),
  TRUST_PROXY: optionalString,
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
});

export class ConfigError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Invalid configuration:\n${issues.map((issue) => `  - ${issue}`).join('\n')}`);
    this.name = 'ConfigError';
    this.issues = issues;
  }
}

function parseTrustProxy(value: string | undefined): boolean | string {
  if (value === undefined) return false;
  const normalized = value.toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  return value;
}

export interface ParseConfigOptions {
  /** Base directory for relative paths (defaults to `process.cwd()`). */
  cwd?: string;
}

/** Parse and validate an environment object. Throws {@link ConfigError} on invalid input. */
export function parseConfig(
  env: Record<string, string | undefined>,
  options: ParseConfigOptions = {},
): AppConfig {
  const cwd = options.cwd ?? process.cwd();
  // Treat empty values (e.g. `DATABASE_URL=` in a .env file) as unset.
  const cleaned = Object.fromEntries(
    Object.entries(env).filter(([, value]) => value !== undefined && value.trim() !== ''),
  );
  const result = EnvSchema.safeParse(cleaned);
  if (!result.success) {
    throw new ConfigError(
      result.error.issues.map((issue) => {
        const key = issue.path.join('.');
        return issue.message.startsWith(key) ? issue.message : `${key}: ${issue.message}`;
      }),
    );
  }
  const e = result.data;
  return {
    port: e.PORT,
    host: e.HOST,
    databaseUrl: e.DATABASE_URL,
    pgliteDir: path.resolve(cwd, e.PGLITE_DIR),
    adminMasterKey: e.ADMIN_MASTER_KEY,
    sessionSecret: e.SESSION_SECRET ?? randomBytes(32).toString('hex'),
    mediaDir: path.resolve(cwd, e.MEDIA_DIR),
    mediaSyncOnBoot: e.MEDIA_SYNC_ON_BOOT,
    seedCatalog: e.SEED_CATALOG,
    catalogPath: e.CATALOG_PATH ? path.resolve(cwd, e.CATALOG_PATH) : defaultCatalogPath(),
    catalogGridPath: e.CATALOG_GRID_PATH
      ? path.resolve(cwd, e.CATALOG_GRID_PATH)
      : defaultCatalogGridPath(),
    cookieSecure: e.COOKIE_SECURE,
    trustProxy: parseTrustProxy(e.TRUST_PROXY),
    logLevel: e.LOG_LEVEL,
  };
}
