import type { GamePayload } from '@beatmatcher/shared';
import type { FastifyInstance } from 'fastify';
import type { AppContext } from '../context.ts';
import { HttpError } from '../errors.ts';
import { buildGamePayload } from '../services/game.ts';
import { listMatchups } from '../services/matchups.ts';
import { getSettings } from '../services/settings.ts';
import { listTracks } from '../services/tracks.ts';

export function publicRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/health', async (request) => {
    try {
      await ctx.database.ping();
    } catch (error) {
      request.log.error({ err: error }, 'Health check: database unreachable');
      throw new HttpError(503, 'unavailable', 'Database unavailable');
    }
    return { status: 'ok' as const };
  });

  app.get('/api/game', async (_request, reply): Promise<GamePayload> => {
    await ctx.library.ensureFresh();
    const [settings, tracks, matchups] = await Promise.all([
      getSettings(ctx.db),
      listTracks(ctx.db),
      listMatchups(ctx.db),
    ]);
    reply.header('cache-control', 'no-store');
    return buildGamePayload({
      settings,
      tracks,
      matchups,
      isAvailable: (fileName) => ctx.library.has(fileName),
    });
  });
}
