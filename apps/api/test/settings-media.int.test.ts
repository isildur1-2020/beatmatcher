import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_SETTINGS,
  GameSettingsSchema,
  MediaStatusSchema,
  type GameSettings,
} from '@beatmatcher/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FetchLike } from '../src/media/sync.ts';
import { createTestContext, type TestContext } from './helpers.ts';

let ctx: TestContext;
const fetchCalls: string[] = [];
let releaseDownloads: () => void = () => {};
let downloadsGate = Promise.resolve();

/** delta.mp3 downloads fine (once released); the others are never requested (already present). */
const fakeFetch: FetchLike = async (url) => {
  fetchCalls.push(url);
  await downloadsGate;
  return new Response(`downloaded ${path.basename(url)}`, {
    headers: { 'content-type': 'audio/mpeg' },
  });
};

beforeAll(async () => {
  ctx = await createTestContext({ fetch: fakeFetch });
});

afterAll(async () => {
  await ctx?.close();
});

const getSettings = async () => {
  const res = await ctx.admin({ method: 'GET', url: '/api/admin/settings' });
  expect(res.statusCode).toBe(200);
  return GameSettingsSchema.parse(res.json());
};
const putSettings = (payload: unknown) =>
  ctx.admin({ method: 'PUT', url: '/api/admin/settings', payload: payload as object });

describe('settings', () => {
  it('returns the defaults initially', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('shallow-merges updates and persists them', async () => {
    const res = await putSettings({
      selectionMode: 'sequence',
      defaultKeymap: { 'deck1.startStop': ['Space'] },
    });
    expect(res.statusCode).toBe(200);
    const expected: GameSettings = {
      ...DEFAULT_SETTINGS,
      selectionMode: 'sequence',
      defaultKeymap: { 'deck1.startStop': ['Space'] },
    };
    expect(res.json()).toEqual(expected);

    const physics = { recordFriction: 0.5, platterInertia: 0.1, platterFriction: 0.8 };
    const second = await putSettings({ pitchRangePercent: 16, physics });
    expect(second.json()).toEqual({ ...expected, pitchRangePercent: 16, physics });
    expect(await getSettings()).toEqual({ ...expected, pitchRangePercent: 16, physics });

    const game = await ctx.app.inject({ method: 'GET', url: '/api/game' });
    expect(game.json().settings).toEqual({ ...expected, pitchRangePercent: 16, physics });
  });

  it.each<[object, string]>([
    [{}, 'empty update'],
    [{ pitchRangePercent: 100 }, 'out of range'],
    [{ selectionMode: 'shuffle' }, 'unknown mode'],
    [{ physics: { recordFriction: 0.5 } }, 'partial physics'],
    [{ defaultKeymap: { 'deck1.power': ['KeyQ'], 'deck2.power': ['KeyQ'] } }, 'duplicate key'],
    [{ defaultKeymap: { 'deck1.nope': ['KeyQ'] } }, 'unknown action'],
  ])('rejects %j (%s)', async (payload) => {
    const before = await getSettings();
    const res = await putSettings(payload);
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: 'validation_error' });
    expect(await getSettings()).toEqual(before);
  });

  it('ignores unknown fields', async () => {
    const res = await putSettings({ selectionMode: 'library', hacker: true });
    expect(res.statusCode).toBe(200);
    expect(res.json()).not.toHaveProperty('hacker');
  });
});

describe('media', () => {
  it('reports the media status', async () => {
    const res = await ctx.admin({ method: 'GET', url: '/api/admin/media/status' });
    expect(res.statusCode).toBe(200);
    expect(MediaStatusSchema.parse(res.json())).toEqual({
      total: 4,
      available: 3,
      missing: 1,
      syncing: false,
      lastError: null,
    });
  });

  it('starts a background sync that downloads missing files', async () => {
    downloadsGate = new Promise((resolve) => {
      releaseDownloads = resolve;
    });
    const res = await ctx.admin({ method: 'POST', url: '/api/admin/media/sync' });
    expect(res.statusCode).toBe(202);
    expect(MediaStatusSchema.parse(res.json())).toMatchObject({ syncing: true, missing: 1 });

    // A second request while running does not start another sync.
    const again = await ctx.admin({ method: 'POST', url: '/api/admin/media/sync' });
    expect(again.statusCode).toBe(202);
    releaseDownloads();
    await ctx.app.mediaSync.run();

    expect(fetchCalls).toEqual(['https://media.example.test/audio/delta.mp3']);
    const content = await readFile(path.join(ctx.mediaDir, 'delta.mp3'), 'utf8');
    expect(content).toBe('downloaded delta.mp3');

    const status = await ctx.admin({ method: 'GET', url: '/api/admin/media/status' });
    expect(status.json()).toEqual({
      total: 4,
      available: 4,
      missing: 0,
      syncing: false,
      lastError: null,
    });
    const { delta } = await ctx.tracks();
    expect(delta).toMatchObject({
      available: true,
      sha256: createHash('sha256').update(content).digest('hex'),
    });
    const game = await ctx.app.inject({ method: 'GET', url: '/api/game' });
    expect(game.json<{ tracks: unknown[] }>().tracks).toHaveLength(4);
  });
});
