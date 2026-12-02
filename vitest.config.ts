import { defineConfig } from 'vitest/config';

/**
 * Test layout (see CLAUDE.md):
 *   *.test.ts(x)      -> unit tests       (projects "unit:*")
 *   *.int.test.ts(x)  -> integration tests (projects "integration:*")
 */
const UNIT = ['**/*.test.{ts,tsx}'];
const INTEGRATION = ['**/*.int.test.{ts,tsx}'];
const NOT_INTEGRATION = ['**/*.int.test.{ts,tsx}', '**/node_modules/**'];

const webProject = (name: string, include: string[], exclude: string[] = []) => ({
  extends: './apps/web/vite.config.ts',
  test: {
    name,
    root: './apps/web',
    include,
    exclude: [...exclude, '**/node_modules/**'],
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    css: false,
  },
});

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      // Globs are resolved per project root, hence the leading **/
      include: ['**/src/**'],
      exclude: ['**/*.test.*', '**/index.ts', '**/main.tsx', '**/cli/**', '**/*.d.ts'],
      reporter: ['text-summary', 'html'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 70,
        statements: 80,
      },
    },
    projects: [
      {
        test: {
          name: 'unit:engine',
          root: './packages/engine',
          include: UNIT,
          exclude: NOT_INTEGRATION,
        },
      },
      {
        test: {
          name: 'unit:shared',
          root: './packages/shared',
          include: UNIT,
          exclude: NOT_INTEGRATION,
        },
      },
      {
        test: {
          name: 'unit:api',
          root: './apps/api',
          include: UNIT,
          exclude: NOT_INTEGRATION,
        },
      },
      {
        test: {
          name: 'integration:api',
          root: './apps/api',
          include: INTEGRATION,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
      webProject('unit:web', UNIT, ['**/*.int.test.{ts,tsx}']),
      webProject('integration:web', INTEGRATION),
    ],
  },
});
