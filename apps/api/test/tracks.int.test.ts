import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { AdminTrackSchema, MAX_UPLOAD_BYTES } from '@beatmatcher/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestContext, keysOf, makeWav, multipart, type TestContext } from './helpers.ts';

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext();
});

afterAll(async () => {
  await ctx?.close();
});

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const mediaFiles = async () => (await readdir(ctx.mediaDir)).sort();
const upload = async (
  fields: Record<string, string>,
  file?: { name: string; data: Buffer; type?: string },
) => ctx.admin({ method: 'POST', url: '/api/admin/tracks', ...(await multipart(fields, file)) });
const validFields = { title: 'My Upload', bpm: '128', category: 'drum' };

describe('GET /api/admin/tracks', () => {
  it('lists every track sorted by title with availability', async () => {
    const res = await ctx.admin({ method: 'GET', url: '/api/admin/tracks' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const tracks = res.json<Array<Record<string, unknown>>>();
    expect(tracks.map((t) => t.title)).toEqual([
      'Alpha Drum',
      'bravo drum',
      'Charlie Arp',
      'Delta Drum',
    ]);
    for (const track of tracks) {
      expect(Object.keys(track).sort()).toEqual(keysOf(AdminTrackSchema));
      expect(AdminTrackSchema.parse(track)).toEqual(track);
    }
    expect(tracks.map((t) => t.available)).toEqual([true, true, true, false]);
    expect(tracks[0]).toMatchObject({
      origin: 'catalog',
      fileName: 'alpha.mp3',
      url: '/media/alpha.mp3',
      sourceUrl: 'https://media.example.test/audio/alpha.mp3',
      sha256: null,
      enabled: true,
      beatOffsetMs: 0,
      gridStatus: 'verified',
    });
    expect(tracks.map((t) => t.gridStatus)).toEqual([
      'verified',
      'corrected',
      'doubtful',
      'unchecked',
    ]);
    expect(tracks[1]).toMatchObject({ bpm: 123.991, beatOffsetMs: 15 });
  });
});

describe('PATCH /api/admin/tracks/:id', () => {
  it('updates fields and returns the admin track', async () => {
    const { alpha } = await ctx.tracks();
    const res = await ctx.admin({
      method: 'PATCH',
      url: `/api/admin/tracks/${alpha!.id}`,
      payload: { title: '  Alpha Prime ', bpm: 121.5, beatOffsetMs: 35, category: 'arpeggio' },
    });
    expect(res.statusCode).toBe(200);
    const track = AdminTrackSchema.parse(res.json());
    expect(track).toMatchObject({
      id: alpha!.id,
      title: 'Alpha Prime',
      bpm: 121.5,
      beatOffsetMs: 35,
      category: 'arpeggio',
      available: true,
    });
    expect(Date.parse(track.updatedAt)).toBeGreaterThanOrEqual(Date.parse(alpha!.updatedAt));
  });

  it('updates the grid status alone', async () => {
    const { delta } = await ctx.tracks();
    expect(delta!.gridStatus).toBe('unchecked');
    for (const gridStatus of ['doubtful', 'corrected', 'verified', 'unchecked'] as const) {
      const res = await ctx.admin({
        method: 'PATCH',
        url: `/api/admin/tracks/${delta!.id}`,
        payload: { gridStatus },
      });
      expect(res.statusCode).toBe(200);
      expect(AdminTrackSchema.parse(res.json())).toMatchObject({
        gridStatus,
        bpm: delta!.bpm,
        title: delta!.title,
      });
    }
  });

  it.each<[object, string]>([
    [{ gridStatus: 'maybe' }, 'unknown grid status'],
    [{}, 'empty update'],
    [{ bpm: 10 }, 'bpm out of range'],
    [{ category: 'vocal' }, 'unknown category'],
    [{ title: '   ' }, 'blank title'],
    [{ beatOffsetMs: 1.5 }, 'non-integer offset'],
  ])('rejects %j (%s)', async (payload) => {
    const { bravo } = await ctx.tracks();
    const res = await ctx.admin({
      method: 'PATCH',
      url: `/api/admin/tracks/${bravo!.id}`,
      payload,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: 'validation_error', details: expect.any(Array) });
  });

  it('answers 404 for an unknown id and 400 for a malformed one', async () => {
    const unknown = await ctx.admin({
      method: 'PATCH',
      url: '/api/admin/tracks/6f1c2f6e-8d3b-4c5a-9a7e-2b1d0c9e8f7a',
      payload: { enabled: false },
    });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toEqual({ error: 'not_found', message: 'Track not found' });
    const malformed = await ctx.admin({
      method: 'PATCH',
      url: '/api/admin/tracks/not-a-uuid',
      payload: { enabled: false },
    });
    expect(malformed.statusCode).toBe(400);
  });
});

describe('POST /api/admin/tracks (upload)', () => {
  const wav = makeWav();

  it('stores a valid WAV as <sha256>.wav, serves it and exposes it in the game', async () => {
    const res = await upload(
      { ...validFields, beatOffsetMs: '12', enabled: 'true', gridStatus: 'verified' },
      { name: 'My Loop.WAV', data: wav, type: 'audio/wav' },
    );
    expect(res.statusCode).toBe(201);
    const track = AdminTrackSchema.parse(res.json());
    const fileName = `${sha256(wav)}.wav`;
    expect(track).toMatchObject({
      title: 'My Upload',
      bpm: 128,
      category: 'drum',
      beatOffsetMs: 12,
      gridStatus: 'verified',
      enabled: true,
      available: true,
      origin: 'upload',
      fileName,
      sourceUrl: null,
      sha256: sha256(wav),
      url: `/media/${fileName}`,
    });
    expect(await mediaFiles()).toContain(fileName);
    expect((await readFile(path.join(ctx.mediaDir, fileName))).equals(wav)).toBe(true);

    const served = await ctx.app.inject({ method: 'GET', url: track.url });
    expect(served.statusCode).toBe(200);
    expect(served.rawPayload.equals(wav)).toBe(true);
    expect(served.headers['content-type']).toMatch(/^audio\/(x-)?wav/);

    const game = await ctx.app.inject({ method: 'GET', url: '/api/game' });
    expect(game.json<{ tracks: Array<{ id: string }> }>().tracks.map((t) => t.id)).toContain(
      track.id,
    );
  });

  it('applies TrackCreate defaults', async () => {
    const data = makeWav(400);
    const res = await upload(validFields, { name: 'other.wav', data });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ beatOffsetMs: 0, enabled: true, gridStatus: 'unchecked' });
  });

  it('accepts a non-integer BPM and rejects an unknown grid status', async () => {
    const ok = await upload(
      { ...validFields, bpm: '136.991', gridStatus: 'doubtful' },
      { name: 'grid.wav', data: makeWav(77) },
    );
    expect(ok.statusCode).toBe(201);
    expect(ok.json()).toMatchObject({ bpm: 136.991, gridStatus: 'doubtful' });

    const before = await mediaFiles();
    const bad = await upload(
      { ...validFields, gridStatus: 'perfect' },
      { name: 'grid2.wav', data: makeWav(78) },
    );
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toMatchObject({
      error: 'validation_error',
      details: [expect.objectContaining({ path: ['gridStatus'] })],
    });
    expect(await mediaFiles()).toEqual(before);
  });

  it('rejects an unsupported extension', async () => {
    const before = await mediaFiles();
    const res = await upload(validFields, { name: 'notes.txt', data: Buffer.from('hello') });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      error: 'validation_error',
      details: [{ path: ['file'], message: expect.stringContaining('mp3, wav, ogg, m4a, flac') }],
    });
    expect(await mediaFiles()).toEqual(before);
  });

  it('rejects a file larger than MAX_UPLOAD_BYTES with 413', async () => {
    const before = await mediaFiles();
    const res = await upload(validFields, {
      name: 'huge.mp3',
      data: Buffer.alloc(MAX_UPLOAD_BYTES + 1, 1),
    });
    expect(res.statusCode).toBe(413);
    expect(res.json()).toMatchObject({ error: 'payload_too_large' });
    expect(await mediaFiles()).toEqual(before); // no temp file left behind
  });

  it('rejects invalid fields and cleans up the stored file', async () => {
    const before = await mediaFiles();
    const res = await upload(
      { title: 'x', bpm: 'fast', category: 'drum' },
      { name: 'a.wav', data: makeWav(10) },
    );
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: 'validation_error' });
    expect(await mediaFiles()).toEqual(before);
  });

  it('requires a non-empty file and a multipart body', async () => {
    expect((await upload(validFields)).statusCode).toBe(400);
    const empty = await upload(validFields, { name: 'empty.wav', data: Buffer.alloc(0) });
    expect(empty.statusCode).toBe(400);
    expect(empty.json()).toMatchObject({ message: 'The audio file is empty' });
    const json = await ctx.admin({
      method: 'POST',
      url: '/api/admin/tracks',
      payload: validFields,
    });
    expect(json.statusCode).toBe(415);
  });

  it('rejects more than one file', async () => {
    const form = new FormData();
    for (const [k, v] of Object.entries(validFields)) form.append(k, v);
    form.append('file', new Blob([new Uint8Array(makeWav(5))]), 'one.wav');
    form.append('file2', new Blob([new Uint8Array(makeWav(6))]), 'two.wav');
    const request = new Request('http://localhost/', { method: 'POST', body: form });
    const res = await ctx.admin({
      method: 'POST',
      url: '/api/admin/tracks',
      payload: Buffer.from(await request.arrayBuffer()),
      headers: { 'content-type': request.headers.get('content-type')! },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: 'validation_error' });
  });
});

describe('DELETE /api/admin/tracks/:id', () => {
  it('deletes a track and cascades to its matchups', async () => {
    const { bravo, charlie, delta } = await ctx.tracks();
    const createMatchup = (left: string, right: string) =>
      ctx.admin({
        method: 'POST',
        url: '/api/admin/matchups',
        payload: { leftTrackId: left, rightTrackId: right },
      });
    await createMatchup(bravo!.id, delta!.id);
    const kept = (await createMatchup(bravo!.id, charlie!.id)).json<{ id: string }>();
    await createMatchup(delta!.id, charlie!.id);

    const res = await ctx.admin({ method: 'DELETE', url: `/api/admin/tracks/${delta!.id}` });
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');

    const matchups = await ctx.admin({ method: 'GET', url: '/api/admin/matchups' });
    expect(matchups.json<Array<{ id: string }>>().map((m) => m.id)).toEqual([kept.id]);
    expect((await ctx.tracks()).delta).toBeUndefined();

    const again = await ctx.admin({ method: 'DELETE', url: `/api/admin/tracks/${delta!.id}` });
    expect(again.statusCode).toBe(404);
  });

  it('keeps catalog media files', async () => {
    const { charlie } = await ctx.tracks();
    await ctx.admin({ method: 'DELETE', url: `/api/admin/tracks/${charlie!.id}` });
    expect(await mediaFiles()).toContain('charlie.mp3');
  });

  it('removes an uploaded file once no track uses it', async () => {
    const data = makeWav(321);
    const fileName = `${sha256(data)}.wav`;
    const first = (await upload(validFields, { name: 'dup.wav', data })).json<{ id: string }>();
    const second = (
      await upload({ ...validFields, title: 'Dup 2' }, { name: 'dup2.wav', data })
    ).json<{ id: string; fileName: string }>();
    expect(second.fileName).toBe(fileName);

    await ctx.admin({ method: 'DELETE', url: `/api/admin/tracks/${first.id}` });
    expect(await mediaFiles()).toContain(fileName);
    await ctx.admin({ method: 'DELETE', url: `/api/admin/tracks/${second.id}` });
    expect(await mediaFiles()).not.toContain(fileName);
    const served = await ctx.app.inject({ method: 'GET', url: `/media/${fileName}` });
    expect(served.statusCode).toBe(404);
  });
});
