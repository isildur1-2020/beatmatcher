import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigError, parseConfig } from './config.ts';
import {
  API_ROOT,
  defaultCatalogGridPath,
  defaultCatalogPath,
  defaultMigrationsFolder,
} from './paths.ts';

const base = { ADMIN_MASTER_KEY: 'a-valid-master-key' };

describe('parseConfig', () => {
  it('applies defaults', () => {
    const config = parseConfig(base, { cwd: '/srv/api' });
    expect(config).toMatchObject({
      port: 3000,
      host: '0.0.0.0',
      databaseUrl: undefined,
      pgliteDir: path.resolve('/srv/api/data/pglite'),
      adminMasterKey: 'a-valid-master-key',
      mediaDir: path.resolve('/srv/api/media'),
      mediaSyncOnBoot: true,
      seedCatalog: true,
      cookieSecure: false,
      trustProxy: false,
      logLevel: 'info',
    });
    expect(config.catalogPath).toBe(defaultCatalogPath());
    expect(config.catalogGridPath).toBe(defaultCatalogGridPath());
    expect(config.sessionSecret).toMatch(/^[0-9a-f]{64}$/);
  });

  it('generates a different session secret per call when not configured', () => {
    expect(parseConfig(base).sessionSecret).not.toBe(parseConfig(base).sessionSecret);
    const secret = 'a-configured-session-secret';
    expect(parseConfig({ ...base, SESSION_SECRET: secret }).sessionSecret).toBe(secret);
  });

  it('parses every variable', () => {
    const config = parseConfig(
      {
        ...base,
        PORT: '8080',
        HOST: '127.0.0.1',
        DATABASE_URL: 'postgres://bm:secret@db:5432/beatmatcher',
        PGLITE_DIR: '/var/lib/pglite',
        MEDIA_DIR: 'files',
        MEDIA_SYNC_ON_BOOT: 'false',
        SEED_CATALOG: '0',
        CATALOG_PATH: 'cat.json',
        CATALOG_GRID_PATH: 'grid.json',
        COOKIE_SECURE: 'TRUE',
        TRUST_PROXY: '10.0.0.0/8',
        LOG_LEVEL: 'debug',
      },
      { cwd: '/app' },
    );
    expect(config).toMatchObject({
      port: 8080,
      host: '127.0.0.1',
      databaseUrl: 'postgres://bm:secret@db:5432/beatmatcher',
      pgliteDir: path.resolve('/var/lib/pglite'),
      mediaDir: path.resolve('/app/files'),
      mediaSyncOnBoot: false,
      seedCatalog: false,
      catalogPath: path.resolve('/app/cat.json'),
      catalogGridPath: path.resolve('/app/grid.json'),
      cookieSecure: true,
      trustProxy: '10.0.0.0/8',
      logLevel: 'debug',
    });
  });

  it.each([
    ['true', true],
    ['yes', true],
    ['1', true],
    ['off', false],
    ['0', false],
  ])('parses TRUST_PROXY=%s', (value, expected) => {
    expect(parseConfig({ ...base, TRUST_PROXY: value }).trustProxy).toBe(expected);
  });

  it('treats empty values as unset', () => {
    const config = parseConfig({ ...base, DATABASE_URL: '', PORT: '', MEDIA_SYNC_ON_BOOT: ' ' });
    expect(config.databaseUrl).toBeUndefined();
    expect(config.port).toBe(3000);
    expect(config.mediaSyncOnBoot).toBe(true);
  });

  it('requires ADMIN_MASTER_KEY', () => {
    expect(() => parseConfig({})).toThrow(ConfigError);
    expect(() => parseConfig({ ADMIN_MASTER_KEY: '' })).toThrow(/ADMIN_MASTER_KEY is required/);
  });

  it('rejects a short ADMIN_MASTER_KEY', () => {
    expect(() => parseConfig({ ADMIN_MASTER_KEY: 'short' })).toThrow(/at least 8 characters/);
  });

  it('reports every invalid variable', () => {
    try {
      parseConfig({
        ADMIN_MASTER_KEY: 'short',
        PORT: 'abc',
        DATABASE_URL: 'mysql://x',
        SEED_CATALOG: 'maybe',
        LOG_LEVEL: 'loud',
        SESSION_SECRET: 'tiny',
      });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      const issues = (error as ConfigError).issues.join('\n');
      for (const key of [
        'ADMIN_MASTER_KEY',
        'PORT',
        'DATABASE_URL',
        'SEED_CATALOG',
        'LOG_LEVEL',
        'SESSION_SECRET',
      ]) {
        expect(issues).toContain(key);
      }
    }
  });
});

describe('paths', () => {
  it('resolves the catalog and migrations from the sources', () => {
    expect(API_ROOT).toBe(path.resolve(import.meta.dirname, '..'));
    expect(existsSync(defaultCatalogPath())).toBe(true);
    expect(defaultCatalogGridPath()).toBe(path.join(API_ROOT, 'data', 'catalog-grid.json'));
    expect(existsSync(defaultCatalogGridPath())).toBe(true);
    expect(existsSync(path.join(defaultMigrationsFolder(), 'meta', '_journal.json'))).toBe(true);
  });
});
