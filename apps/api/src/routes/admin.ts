import {
  GameSettingsUpdateSchema,
  MatchupCreateSchema,
  MatchupOrderSchema,
  MatchupUpdateSchema,
  MAX_UPLOAD_BYTES,
  TrackCreateSchema,
  TrackUpdateSchema,
  type AdminTrack,
  type GameSettings,
  type Matchup,
  type MediaStatus,
} from '@beatmatcher/shared';
import multipart from '@fastify/multipart';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppContext } from '../context.ts';
import { notFound, unauthorized } from '../errors.ts';
import { commitTempMediaFile, discardTempMediaFile } from '../media/store.ts';
import { toAdminTrack, toMatchup } from '../services/game.ts';
import {
  createMatchup,
  deleteMatchup,
  listMatchups,
  reorderMatchups,
  updateMatchup,
} from '../services/matchups.ts';
import { getMediaStatus } from '../services/media.ts';
import { getSettings, updateSettings } from '../services/settings.ts';
import { deleteTrack, insertTrack, listTracks, updateTrack } from '../services/tracks.ts';
import { isAdminRequest } from './auth.ts';
import { receiveTrackUpload } from './upload.ts';

const IdParamsSchema = z.object({ id: z.uuid() });

/** Everything under /api/admin requires a valid admin session cookie. */
export async function adminRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  const { db, library } = ctx;

  app.addHook('onRequest', async (request) => {
    if (!isAdminRequest(request, ctx)) throw unauthorized();
  });

  await app.register(multipart, {
    throwFileSizeLimit: true,
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 20, fieldSize: 4096, parts: 30 },
  });

  // ---- tracks -------------------------------------------------------------------------------
  app.get('/tracks', async (): Promise<AdminTrack[]> => {
    await library.ensureFresh();
    const rows = await listTracks(db);
    return rows.map((row) => toAdminTrack(row, library.has(row.fileName)));
  });

  app.post('/tracks', async (request, reply) => {
    const upload = await receiveTrackUpload(request, library.dir);
    const fields = TrackCreateSchema.safeParse(upload.fields);
    if (!fields.success) {
      await discardTempMediaFile(upload.file);
      throw fields.error;
    }
    const { sha256 } = upload.file;
    const fileName = `${sha256}.${upload.extension}`;
    await commitTempMediaFile(upload.file, library.pathFor(fileName), { keepExisting: true });
    library.add(fileName);
    const row = await insertTrack(db, {
      ...fields.data,
      fileName,
      origin: 'upload',
      sourceUrl: null,
      sha256,
    });
    request.log.info({ trackId: row.id, fileName, bytes: upload.file.size }, 'Track uploaded');
    return reply.code(201).send(toAdminTrack(row, true));
  });

  app.patch('/tracks/:id', async (request): Promise<AdminTrack> => {
    const { id } = IdParamsSchema.parse(request.params);
    const update = TrackUpdateSchema.parse(request.body);
    const row = await updateTrack(db, id, update);
    if (!row) throw notFound('Track not found');
    return toAdminTrack(row, library.has(row.fileName));
  });

  app.delete('/tracks/:id', async (request, reply) => {
    const { id } = IdParamsSchema.parse(request.params);
    const deleted = await deleteTrack(db, library, id);
    if (!deleted) throw notFound('Track not found');
    return reply.code(204).send();
  });

  // ---- matchups -----------------------------------------------------------------------------
  app.get('/matchups', async (): Promise<Matchup[]> => (await listMatchups(db)).map(toMatchup));

  app.post('/matchups', async (request, reply) => {
    const input = MatchupCreateSchema.parse(request.body);
    const row = await createMatchup(db, input);
    return reply.code(201).send(toMatchup(row));
  });

  // PUT only, so it never clashes with the PATCH/DELETE `/:id` routes.
  app.put('/matchups/order', async (request): Promise<Matchup[]> => {
    const { ids } = MatchupOrderSchema.parse(request.body);
    return (await reorderMatchups(db, ids)).map(toMatchup);
  });

  app.patch('/matchups/:id', async (request): Promise<Matchup> => {
    const { id } = IdParamsSchema.parse(request.params);
    const update = MatchupUpdateSchema.parse(request.body);
    return toMatchup(await updateMatchup(db, id, update));
  });

  app.delete('/matchups/:id', async (request, reply) => {
    const { id } = IdParamsSchema.parse(request.params);
    if (!(await deleteMatchup(db, id))) throw notFound('Matchup not found');
    return reply.code(204).send();
  });

  // ---- settings -----------------------------------------------------------------------------
  app.get('/settings', (): Promise<GameSettings> => getSettings(db));

  app.put('/settings', async (request): Promise<GameSettings> => {
    const update = GameSettingsUpdateSchema.parse(request.body);
    return updateSettings(db, update);
  });

  // ---- media --------------------------------------------------------------------------------
  app.get('/media/status', (): Promise<MediaStatus> => getMediaStatus(db, library, ctx.mediaSync));

  app.post('/media/sync', async (request, reply) => {
    const started = ctx.mediaSync.start();
    request.log.info({ started }, 'Media sync requested');
    return reply.code(202).send(await getMediaStatus(db, library, ctx.mediaSync));
  });
}
