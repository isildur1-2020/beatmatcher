# Beat Matcher — project rules

DJ beatmatching trainer: two turntables, match tempo + phase by ear. Monorepo (pnpm workspaces).

## Layout

- `packages/engine` — pure TypeScript game logic (physics, beats/stats, mixability, pair selection, strobe, label art). No DOM.
- `packages/shared` — Zod contracts shared by API and web (tracks, matchups, settings, keymap actions/defaults).
- `apps/api` — Fastify 5 + Drizzle. PostgreSQL via `DATABASE_URL`, or embedded PGlite when it is unset (local dev/tests). Serves `/api/*` and `/media/*`.
- `apps/web` — React 19 + Vite 8 + Tailwind 4 + zustand. Game at `/`, admin panel at `/admin` (lazy loaded).
- `e2e` — Playwright end-to-end tests (run against local servers).
- `packages/engine/test/legacy` — verbatim copy of the original vanilla-JS code, used ONLY by parity tests. Never edit or import it from app code.

## Non-negotiable rules

1. **Every feature or behaviour change ships with unit tests AND integration tests in the same change.**
   - Unit: `*.test.ts(x)` next to the code (Vitest projects `unit:*`).
   - Integration: `*.int.test.ts(x)` (projects `integration:*`): API routes through `buildApp` + in-memory PGlite; web flows through MSW + fake AudioContext.
   - Add/adjust an E2E spec in `e2e/` when a user-visible flow changes.
   - Coverage gate: 80% lines (see `vitest.config.ts`). Don't lower it.
2. **All UI text goes through i18n** (`useT()`), with the key added to `en.ts`, `es.ts` and `fr.ts` (admin strings in `i18n/messages/admin/`). The i18n test fails if a locale misses a key or a placeholder.
3. **Every new control must be keyboard-mappable**: add the action to `packages/shared/src/keymap.ts` (ACTIONS + BUILTIN_KEYMAP, no duplicate keys), handle it in `apps/web/src/keyboard/actions.ts`, show it with `KeyHint`/`Pad action=…`, and add labels `action.*` in the 3 locales.
4. **No brand names or logos** of real DJ equipment makers in UI, assets or copy.
5. Responsive is mandatory: check 360 px portrait, phone landscape and desktop.
6. Never render user/admin-provided text with `innerHTML`/`dangerouslySetInnerHTML`.
7. Training statistics must stay identical to the original game (`test/legacy-parity.test.ts`). Intentional differences need a test explaining why.
8. **Timing precision is the core of the product.** Any change to physics, audio scheduling, loop regions, stats or levels must keep the property tests (`packages/engine/test/core.property.test.ts`, `apps/web/src/audio/deckAudio.property.test.ts`) and the real-audio E2E (`e2e/specs/audio-truth.spec.ts`) green. Never compute audio position with `Date.now()`; schedule changes with `engine.scheduleTime()`.
9. Levels exclude tracks whose `gridStatus` is `doubtful`. New/edited loops should be analysed (`analyseLoop`) before being trusted.

## Commands

- `pnpm dev` — API (http://localhost:3000) + web (http://localhost:5173) with hot reload. Needs `apps/api/.env` (copy `apps/api/.env.example`).
- `pnpm check` — typecheck + lint + all unit/integration tests.
- `pnpm test:unit`, `pnpm test:integration`, `pnpm test:coverage`, `pnpm test:e2e`.
- `pnpm --filter @beatmatcher/api db:generate` — new SQL migration after editing the Drizzle schema.
- `pnpm --filter @beatmatcher/api media:sync` — download missing catalogue audio files.
- Docker: `cp .env.example .env && docker compose up -d --build` → http://localhost:8080.

## Conventions

- TypeScript strict; relative imports use `.ts/.tsx` extensions; `import type` for types; no enums/namespaces/parameter properties (erasable syntax only).
- Continuous values (rotation, BPM readouts, meters) update via `useFrame` + refs, not React state.
- Audio position uses the AudioContext clock, never `Date.now()`.
