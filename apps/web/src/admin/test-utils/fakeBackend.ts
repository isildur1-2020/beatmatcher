import {
  type AdminTrack,
  DEFAULT_SETTINGS,
  type GameSettings,
  GridStatusSchema,
  type Matchup,
  type MediaStatus,
} from '@beatmatcher/shared';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { adminTrack, uuid } from '../../../test/fixtures.ts';
import { installFormDataShim } from './formDataShim.ts';
import { parseMultipart } from './multipart.ts';

export const MASTER_KEY = 'correct horse battery staple';

export interface RecordedRequest {
  method: string;
  path: string;
  body: unknown;
}

export interface FakeBackendOptions {
  authenticated?: boolean;
  tracks?: AdminTrack[];
  matchups?: Matchup[];
  settings?: GameSettings;
  /** How many status polls a sync lasts before it finishes. */
  syncPolls?: number;
}

export interface FakeBackendState {
  authenticated: boolean;
  rateLimited: boolean;
  tracks: AdminTrack[];
  matchups: Matchup[];
  settings: GameSettings;
  syncing: boolean;
  syncPollsLeft: number;
  /** Next response for "METHOD /path-prefix" is forced to this status. */
  failures: Map<string, number>;
}

const clone = <T>(value: T): T => structuredClone(value);
const unauthorized = () =>
  HttpResponse.json({ error: 'unauthorized', message: 'Authentication required' }, { status: 401 });
const notFound = () =>
  HttpResponse.json({ error: 'not_found', message: 'Not found' }, { status: 404 });

/** In-memory admin API with the same contracts as the real one, for MSW. */
export function createFakeBackend(options: FakeBackendOptions = {}) {
  const state: FakeBackendState = {
    authenticated: options.authenticated ?? false,
    rateLimited: false,
    tracks: clone(options.tracks ?? []),
    matchups: clone(options.matchups ?? []).sort((a, b) => a.position - b.position),
    settings: clone(options.settings ?? DEFAULT_SETTINGS),
    syncing: false,
    syncPollsLeft: 0,
    failures: new Map(),
  };
  const requests: RecordedRequest[] = [];

  const media = (): MediaStatus => {
    const available = state.tracks.filter((t) => t.available).length;
    return {
      total: state.tracks.length,
      available,
      missing: state.tracks.length - available,
      syncing: state.syncing,
      lastError: null,
    };
  };

  /** Records the request and applies auth + forced failures. */
  const intercept = (request: Request, body: unknown = undefined, auth = true) => {
    const path = new URL(request.url).pathname;
    requests.push({ method: request.method, path, body });
    if (auth && !state.authenticated) return unauthorized();
    for (const [key, status] of state.failures) {
      const [method, prefix] = key.split(' ') as [string, string];
      if (method === request.method && path.startsWith(prefix)) {
        state.failures.delete(key);
        return HttpResponse.json({ error: 'forced', message: 'Forced failure' }, { status });
      }
    }
    return null;
  };

  const positions = () => {
    state.matchups = state.matchups.map((m, position) => ({ ...m, position }));
  };

  const handlers = [
    http.get('*/api/auth/session', ({ request }) => {
      intercept(request, undefined, false);
      return HttpResponse.json({ authenticated: state.authenticated });
    }),
    http.post('*/api/auth/login', async ({ request }) => {
      const body = (await request.json()) as { key: string };
      const blocked = intercept(request, body, false);
      if (blocked) return blocked;
      if (state.rateLimited) {
        return HttpResponse.json({ error: 'rate_limited', message: 'Slow down' }, { status: 429 });
      }
      if (body.key !== MASTER_KEY) {
        return HttpResponse.json(
          { error: 'unauthorized', message: 'Invalid key' },
          { status: 401 },
        );
      }
      state.authenticated = true;
      return new HttpResponse(null, { status: 204 });
    }),
    http.post('*/api/auth/logout', ({ request }) => {
      intercept(request, undefined, false);
      state.authenticated = false;
      return new HttpResponse(null, { status: 204 });
    }),

    http.get('*/api/admin/tracks', ({ request }) => {
      return intercept(request) ?? HttpResponse.json(state.tracks);
    }),
    http.post('*/api/admin/tracks', async ({ request }) => {
      const body = parseMultipart(request.headers.get('content-type'), await request.text());
      const blocked = intercept(request, body);
      if (blocked) return blocked;
      const file = body.files.file;
      if (!file)
        return HttpResponse.json({ error: 'validation_error', message: 'File' }, { status: 400 });
      const track = adminTrack({
        id: uuid(),
        title: body.fields.title ?? '',
        bpm: Number(body.fields.bpm),
        category: body.fields.category === 'arpeggio' ? 'arpeggio' : 'drum',
        beatOffsetMs: Number(body.fields.beatOffsetMs ?? 0),
        enabled: body.fields.enabled !== 'false',
        gridStatus: GridStatusSchema.catch('unchecked').parse(body.fields.gridStatus),
        origin: 'upload',
        fileName: file.filename,
      });
      state.tracks.push(track);
      return HttpResponse.json(track, { status: 201 });
    }),
    http.patch('*/api/admin/tracks/:id', async ({ request, params }) => {
      const body = (await request.json()) as Partial<AdminTrack>;
      const blocked = intercept(request, body);
      if (blocked) return blocked;
      const index = state.tracks.findIndex((t) => t.id === params.id);
      if (index === -1) return notFound();
      const track = { ...(state.tracks[index] as AdminTrack), ...body };
      state.tracks[index] = track;
      return HttpResponse.json(track);
    }),
    http.delete('*/api/admin/tracks/:id', ({ request, params }) => {
      const blocked = intercept(request);
      if (blocked) return blocked;
      if (!state.tracks.some((t) => t.id === params.id)) return notFound();
      state.tracks = state.tracks.filter((t) => t.id !== params.id);
      state.matchups = state.matchups.filter(
        (m) => m.leftTrackId !== params.id && m.rightTrackId !== params.id,
      );
      return new HttpResponse(null, { status: 204 });
    }),

    http.get('*/api/admin/matchups', ({ request }) => {
      return intercept(request) ?? HttpResponse.json(state.matchups);
    }),
    http.post('*/api/admin/matchups', async ({ request }) => {
      const body = (await request.json()) as Omit<Matchup, 'id' | 'position'>;
      const blocked = intercept(request, body);
      if (blocked) return blocked;
      const matchup: Matchup = { id: uuid(), position: state.matchups.length, ...body };
      state.matchups.push(matchup);
      return HttpResponse.json(matchup, { status: 201 });
    }),
    http.put('*/api/admin/matchups/order', async ({ request }) => {
      const body = (await request.json()) as { ids: string[] };
      const blocked = intercept(request, body);
      if (blocked) return blocked;
      state.matchups = body.ids.flatMap((id) => state.matchups.filter((m) => m.id === id));
      positions();
      return HttpResponse.json(state.matchups);
    }),
    http.patch('*/api/admin/matchups/:id', async ({ request, params }) => {
      const body = (await request.json()) as Partial<Matchup>;
      const blocked = intercept(request, body);
      if (blocked) return blocked;
      const index = state.matchups.findIndex((m) => m.id === params.id);
      if (index === -1) return notFound();
      const matchup = { ...(state.matchups[index] as Matchup), ...body };
      state.matchups[index] = matchup;
      return HttpResponse.json(matchup);
    }),
    http.delete('*/api/admin/matchups/:id', ({ request, params }) => {
      const blocked = intercept(request);
      if (blocked) return blocked;
      if (!state.matchups.some((m) => m.id === params.id)) return notFound();
      state.matchups = state.matchups.filter((m) => m.id !== params.id);
      positions();
      return new HttpResponse(null, { status: 204 });
    }),

    http.get('*/api/admin/settings', ({ request }) => {
      return intercept(request) ?? HttpResponse.json(state.settings);
    }),
    http.put('*/api/admin/settings', async ({ request }) => {
      const body = (await request.json()) as Partial<GameSettings>;
      const blocked = intercept(request, body);
      if (blocked) return blocked;
      state.settings = { ...state.settings, ...body };
      return HttpResponse.json(state.settings);
    }),

    http.get('*/api/admin/media/status', ({ request }) => {
      const blocked = intercept(request);
      if (blocked) return blocked;
      if (state.syncing) {
        state.syncPollsLeft -= 1;
        if (state.syncPollsLeft <= 0) {
          state.syncing = false;
          state.tracks = state.tracks.map((t) => ({ ...t, available: true }));
        }
      }
      return HttpResponse.json(media());
    }),
    http.post('*/api/admin/media/sync', ({ request }) => {
      const blocked = intercept(request);
      if (blocked) return blocked;
      state.syncing = true;
      state.syncPollsLeft = options.syncPolls ?? 2;
      return HttpResponse.json(media(), { status: 202 });
    }),
  ];

  return {
    handlers,
    state,
    requests,
    /** Requests matching a method and an exact path (or a path prefix ending with "/"). */
    calls(method: string, path: string): RecordedRequest[] {
      return requests.filter(
        (r) =>
          r.method === method && (path.endsWith('/') ? r.path.startsWith(path) : r.path === path),
      );
    },
    /** Force the next matching request to fail, e.g. fail('PATCH', '/api/admin/tracks/', 500). */
    fail(method: string, pathPrefix: string, status: number) {
      state.failures.set(`${method} ${pathPrefix}`, status);
    },
  };
}

export type FakeBackend = ReturnType<typeof createFakeBackend>;

/**
 * One MSW server per test file; every test installs its own fake backend with `use`.
 */
export function setupMockApi() {
  const server = setupServer();
  let removeShim: (() => void) | null = null;
  beforeAll(() => {
    server.listen({ onUnhandledFrame: 'error' });
    removeShim = installFormDataShim();
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => {
    removeShim?.();
    server.close();
  });
  return {
    server,
    use(backend: FakeBackend) {
      server.use(...backend.handlers);
      return backend;
    },
  };
}
