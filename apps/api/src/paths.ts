import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Directory of this module. It must stay directly under `src/` so that it resolves to:
 *  - `apps/api/src`  when running from sources (tsx, vitest)
 *  - `apps/api/dist` when running the esbuild bundle (everything is inlined into dist/*.mjs)
 */
export const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));

/** The `apps/api` package root (parent of both `src/` and `dist/`). */
export const API_ROOT = path.resolve(MODULE_DIR, '..');

function firstExisting(candidates: [string, ...string[]]): string {
  return (
    candidates.find((candidate) => existsSync(candidate)) ?? candidates[candidates.length - 1]!
  );
}

/** `dist/drizzle` (copied by the build) or `apps/api/drizzle` when running from sources. */
export function defaultMigrationsFolder(): string {
  return firstExisting([path.join(MODULE_DIR, 'drizzle'), path.join(API_ROOT, 'drizzle')]);
}

/** `dist/data/catalog.json` (copied by the build) or `apps/api/data/catalog.json`. */
export function defaultCatalogPath(): string {
  return firstExisting([
    path.join(MODULE_DIR, 'data', 'catalog.json'),
    path.join(API_ROOT, 'data', 'catalog.json'),
  ]);
}

/** `dist/data/catalog-grid.json` (copied by the build) or `apps/api/data/catalog-grid.json`. */
export function defaultCatalogGridPath(): string {
  return firstExisting([
    path.join(MODULE_DIR, 'data', 'catalog-grid.json'),
    path.join(API_ROOT, 'data', 'catalog-grid.json'),
  ]);
}
