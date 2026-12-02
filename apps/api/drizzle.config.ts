import { defineConfig } from 'drizzle-kit';

// Migrations are plain SQL shared by both drivers (PGlite and node-postgres).
// Generate with: pnpm --filter @beatmatcher/api db:generate --name <change>
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  strict: true,
  verbose: true,
});
