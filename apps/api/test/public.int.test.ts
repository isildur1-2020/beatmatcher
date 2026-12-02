import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  ApiErrorSchema,
  DEFAULT_SETTINGS,
  GamePayloadSchema,
  PublicTrackSchema,
} from '@beatmatcher/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestContext, keysOf, type TestContext } from './helpers.ts';

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext();
});

afterAll(async () => {
  await ctx?.close();
});

describe('GET /api/health', () => {
  it('reports ok after a database round-trip', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

describe('GET /api/game', () => {
  it('serves enabled tracks whose file is available and their matchups', async () => {
    const { alpha, bravo, charlie, delta } = await ctx.tracks();
    // charlie disabled; delta has no media file
    await ctx.admin({
      method: 'PATCH',
      url: `/api/admin/tracks/${charlie!.id}`,
      payload: { enabled: false },
    });
    const create = (left: string, right: string, enabled = true) =>
      ctx.admin({
        method: 'POST',
        url: '/api/admin/matchups',
        payload: { leftTrackId: left, rightTrackId: right, enabled },
      });
    const ab = (await create(alpha!.id, bravo!.id)).json();
    await create(alpha!.id, charlie!.id); // disabled track
    await create(bravo!.id, delta!.id); // unavailable track
    await create(bravo!.id, alpha!.id, false); // disabled matchup
    const ba = (await create(bravo!.id, alpha!.id)).json();
    await ctx.admin({
      method: 'PUT',
      url: '/api/admin/matchups/order',
      payload: {
        ids: (await ctx.admin({ method: 'GET', url: '/api/admin/matchups' }))
          .json<Array<{ id: string }>>()
          .map((m) => m.id)
          .reverse(),
      },
    });

    const res = await ctx.app.inject({ method: 'GET', url: '/api/game' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const payload = GamePayloadSchema.parse(res.json());
    expect(res.json()).toEqual(payload); // nothing outside the contract
    expect(payload.settings).toEqual(DEFAULT_SETTINGS);
    expect(payload.tracks.map((t) => t.title)).toEqual(['Alpha Drum', 'bravo drum']);
    expect(payload.tracks[0]).toEqual({
      id: alpha!.id,
      title: 'Alpha Drum',
      bpm: 120,
      category: 'drum',
      beatOffsetMs: 0,
      gridStatus: 'verified',
      url: '/media/alpha.mp3',
    });
    expect(Object.keys(res.json().tracks[0]).sort()).toEqual(keysOf(PublicTrackSchema));
    // reversed order: ba first
    expect(payload.matchups).toEqual([
      { id: ba.id, leftTrackId: bravo!.id, rightTrackId: alpha!.id },
      { id: ab.id, leftTrackId: alpha!.id, rightTrackId: bravo!.id },
    ]);
  });

  it('delivers the grid status of every track, doubtful ones included', async () => {
    const { charlie } = await ctx.tracks();
    await ctx.admin({
      method: 'PATCH',
      url: `/api/admin/tracks/${charlie!.id}`,
      payload: { enabled: true },
    });
    const res = await ctx.app.inject({ method: 'GET', url: '/api/game' });
    const byTitle = Object.fromEntries(
      GamePayloadSchema.parse(res.json()).tracks.map((t) => [t.title, t]),
    );
    expect(byTitle['bravo drum']).toMatchObject({
      bpm: 123.991,
      beatOffsetMs: 15,
      gridStatus: 'corrected',
    });
    expect(byTitle['Charlie Arp']).toMatchObject({ beatOffsetMs: 3, gridStatus: 'doubtful' });
  });

  it('picks up files added to MEDIA_DIR by another process', async () => {
    await writeFile(path.join(ctx.mediaDir, 'delta.mp3'), 'late arrival');
    // the library rescans when its snapshot is older than 5 s; force it here
    await ctx.app.mediaLibrary.refresh();
    const res = await ctx.app.inject({ method: 'GET', url: '/api/game' });
    expect(res.json<{ tracks: Array<{ title: string }> }>().tracks.map((t) => t.title)).toContain(
      'Delta Drum',
    );
  });
});

describe('GET /media/*', () => {
  it('serves media files with range support and long caching', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/media/alpha.mp3' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('fake audio alpha.mp3');
    expect(res.headers['content-type']).toBe('audio/mpeg');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(res.headers['accept-ranges']).toBe('bytes');

    const partial = await ctx.app.inject({
      method: 'GET',
      url: '/media/alpha.mp3',
      headers: { range: 'bytes=0-3' },
    });
    expect(partial.statusCode).toBe(206);
    expect(partial.body).toBe('fake');
    expect(partial.headers['content-range']).toBe('bytes 0-3/20');
  });

  it('answers 404 with the API error shape for missing or hidden files', async () => {
    await writeFile(path.join(ctx.mediaDir, '.upload.tmp'), 'temp');
    for (const url of ['/media/nope.mp3', '/media/.upload.tmp', '/media/../package.json']) {
      const res = await ctx.app.inject({ method: 'GET', url });
      expect(res.statusCode, url).toBe(404);
      expect(ApiErrorSchema.parse(res.json()).error).toBe('not_found');
    }
  });
});

describe('errors', () => {
  it('answers unknown routes with the API error shape', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'not_found', message: 'Route GET /api/nope not found' });
  });

  it('rejects malformed JSON with 400', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: '{"key":',
      remoteAddress: '10.9.9.9',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: 'bad_request' });
  });
});
