import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the real API (fresh embedded database, no catalogue, no downloads)
 * and the real web app. Locally they use the installed Google Chrome; in CI the bundled Chromium.
 */
const API_PORT = 3100;
const WEB_PORT = 5174;
export const MASTER_KEY = 'e2e-master-key-123';
const channel = process.env.CI ? undefined : 'chrome';

export default defineConfig({
  testDir: './specs',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
    : 'list',
  timeout: 45_000,
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    locale: 'en-US',
    trace: 'retain-on-failure',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'], channel },
      testMatch: /responsive\.spec\.ts/,
    },
  ],
  webServer: [
    {
      name: 'api',
      command:
        "node -e \"require('fs').rmSync('../../e2e/.cache',{recursive:true,force:true})\" && pnpm exec tsx src/index.ts",
      cwd: '../apps/api',
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PORT: String(API_PORT),
        HOST: '127.0.0.1',
        ADMIN_MASTER_KEY: MASTER_KEY,
        SESSION_SECRET: 'e2e-session-secret-0123456789',
        PGLITE_DIR: '../../e2e/.cache/pglite',
        MEDIA_DIR: '../../e2e/.cache/media',
        SEED_CATALOG: 'false',
        MEDIA_SYNC_ON_BOOT: 'false',
        DATABASE_URL: '',
        LOG_LEVEL: 'warn',
      },
    },
    {
      name: 'web',
      command: `pnpm exec vite --port ${WEB_PORT} --strictPort --bypass-lock`,
      cwd: '../apps/web',
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_URL: `http://127.0.0.1:${API_PORT}` },
    },
  ],
});
