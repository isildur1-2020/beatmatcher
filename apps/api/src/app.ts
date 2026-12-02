import fastifyCookie from '@fastify/cookie';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, {
  type FastifyBaseLogger,
  type FastifyInstance,
  type FastifyServerOptions,
} from 'fastify';
import { deriveSigningKey } from './auth/crypto.ts';
import type { AppConfig } from './config.ts';
import type { AppContext } from './context.ts';
import { createDatabase, type Database } from './db/client.ts';
import { HttpError, registerErrorHandling } from './errors.ts';
import { MediaLibrary } from './media/library.ts';
import { MediaSyncService, type FetchLike, type MediaSyncOptions } from './media/sync.ts';
import { adminRoutes } from './routes/admin.ts';
import { authRoutes } from './routes/auth.ts';
import { publicRoutes } from './routes/public.ts';
import { MEDIA_URL_PREFIX } from './services/game.ts';
import { createDbMediaSyncStore } from './services/media.ts';

declare module 'fastify' {
  interface FastifyInstance {
    database: Database;
    mediaLibrary: MediaLibrary;
    mediaSync: MediaSyncService;
  }
}

export interface BuildAppOptions {
  config: AppConfig;
  /** Injected database (tests, index.ts). When omitted one is created from the config and closed
   * with the app. Either way migrations are NOT applied here (see `prepareDatabase`). */
  database?: Database;
  /** `fetch` used by the media sync (injectable for tests). */
  fetch?: FetchLike;
  /** Fastify logger options (defaults to `{ level: config.logLevel }`). */
  logger?: FastifyServerOptions['logger'];
  /** A ready-made pino-compatible logger instance (takes precedence over `logger`). */
  loggerInstance?: FastifyBaseLogger;
  /** Media sync tuning (concurrency, timeouts, retries...). */
  mediaSync?: Omit<MediaSyncOptions, 'library' | 'store' | 'fetch' | 'logger'>;
  /** How long the list of media files is trusted before MEDIA_DIR is scanned again. */
  mediaRescanMs?: number;
}

/** JSON parser that treats an empty body as "no body" (e.g. POST /api/auth/logout). */
function registerLenientJsonParser(app: FastifyInstance): void {
  const defaultParser = app.getDefaultJsonParser('error', 'error');
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (request, body, done) => {
    const text = typeof body === 'string' ? body : body.toString('utf8');
    if (text.trim() === '') {
      done(null, undefined);
      return;
    }
    defaultParser(request, text, done);
  });
}

/** Build the Fastify application without listening (used by index.ts and the tests). */
export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { config } = options;
  const app = Fastify({
    // Fastify refuses both at once.
    logger: options.loggerInstance ? undefined : (options.logger ?? { level: config.logLevel }),
    loggerInstance: options.loggerInstance,
    trustProxy: config.trustProxy,
    bodyLimit: 1024 * 1024,
  });

  const ownsDatabase = !options.database;
  const database = options.database ?? (await createDatabase(config));
  const library = new MediaLibrary(config.mediaDir, { maxAgeMs: options.mediaRescanMs });
  await library.refresh();
  await library.removeStaleTempFiles();
  const mediaSync = new MediaSyncService({
    ...options.mediaSync,
    library,
    store: createDbMediaSyncStore(database.db),
    fetch: options.fetch,
    logger: app.log,
  });

  const ctx: AppContext = {
    config,
    database,
    db: database.db,
    library,
    mediaSync,
    signingKey: deriveSigningKey(config.sessionSecret, config.adminMasterKey),
  };

  app.decorate('database', database);
  app.decorate('mediaLibrary', library);
  app.decorate('mediaSync', mediaSync);
  app.addHook('onClose', async () => {
    await mediaSync.stop();
    if (ownsDatabase) await database.close();
  });

  registerErrorHandling(app);
  registerLenientJsonParser(app);

  // API responses are never cached (media files are, see below).
  app.addHook('onSend', async (request, reply, payload) => {
    if (request.url.startsWith('/api/') && !reply.hasHeader('cache-control')) {
      reply.header('cache-control', 'no-store');
    }
    return payload;
  });

  await app.register(fastifyCookie);
  await app.register(fastifyRateLimit, {
    global: false, // only routes with `config.rateLimit` (the login) are limited
    errorResponseBuilder: (_request, context) =>
      new HttpError(429, 'rate_limited', `Too many attempts, retry in ${context.after}`),
  });

  // Media files have content/hash based names, so they can be cached forever. In production nginx
  // serves MEDIA_DIR directly; this is for local development.
  await app.register(fastifyStatic, {
    root: config.mediaDir,
    prefix: MEDIA_URL_PREFIX,
    decorateReply: false,
    index: false,
    list: false,
    acceptRanges: true,
    maxAge: '365d',
    immutable: true,
  });

  publicRoutes(app, ctx);
  authRoutes(app, ctx);
  await app.register((admin) => adminRoutes(admin, ctx), { prefix: '/api/admin' });

  return app;
}
