import { MatchupSchema, type AdminTrack, type Matchup } from '@beatmatcher/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestContext, keysOf, type TestContext } from './helpers.ts';

let ctx: TestContext;
let a: AdminTrack;
let b: AdminTrack;
let c: AdminTrack;
const UNKNOWN = '6f1c2f6e-8d3b-4c5a-9a7e-2b1d0c9e8f7a';

beforeAll(async () => {
  ctx = await createTestContext();
  const tracks = await ctx.tracks();
  a = tracks.alpha!;
  b = tracks.bravo!;
  c = tracks.charlie!;
});

afterAll(async () => {
  await ctx?.close();
});

const create = (payload: unknown) =>
  ctx.admin({ method: 'POST', url: '/api/admin/matchups', payload: payload as object });
const list = async () =>
  MatchupSchema.array().parse(
    (await ctx.admin({ method: 'GET', url: '/api/admin/matchups' })).json(),
  );
const patch = (id: string, payload: unknown) =>
  ctx.admin({ method: 'PATCH', url: `/api/admin/matchups/${id}`, payload: payload as object });
const reorder = (ids: string[]) =>
  ctx.admin({ method: 'PUT', url: '/api/admin/matchups/order', payload: { ids } });

let first: Matchup;
let second: Matchup;
let third: Matchup;

describe('POST /api/admin/matchups', () => {
  it('creates matchups appended at the end', async () => {
    const res = await create({ leftTrackId: a.id, rightTrackId: b.id });
    expect(res.statusCode).toBe(201);
    expect(Object.keys(res.json()).sort()).toEqual(keysOf(MatchupSchema));
    first = MatchupSchema.parse(res.json());
    expect(first).toMatchObject({
      leftTrackId: a.id,
      rightTrackId: b.id,
      position: 0,
      enabled: true,
    });

    second = MatchupSchema.parse(
      (await create({ leftTrackId: b.id, rightTrackId: c.id, enabled: false })).json(),
    );
    third = MatchupSchema.parse((await create({ leftTrackId: c.id, rightTrackId: a.id })).json());
    expect([second.position, third.position]).toEqual([1, 2]);
    expect(second.enabled).toBe(false);
  });

  it('rejects the same track twice', async () => {
    const res = await create({ leftTrackId: a.id, rightTrackId: a.id });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      error: 'validation_error',
      details: [expect.objectContaining({ path: ['rightTrackId'] })],
    });
  });

  it('rejects unknown tracks', async () => {
    const res = await create({ leftTrackId: UNKNOWN, rightTrackId: b.id });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({
      error: 'validation_error',
      message: 'Unknown track',
      details: [{ path: ['leftTrackId'], message: `Track ${UNKNOWN} does not exist` }],
    });
  });

  it.each([{}, { leftTrackId: 'x', rightTrackId: 'y' }, { leftTrackId: UNKNOWN }])(
    'rejects invalid body %j',
    async (payload) => {
      const res = await create(payload);
      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ error: 'validation_error' });
    },
  );
});

describe('GET /api/admin/matchups', () => {
  it('lists matchups by position', async () => {
    expect(await list()).toEqual([first, second, third]);
  });
});

describe('PATCH /api/admin/matchups/:id', () => {
  it('updates fields', async () => {
    const res = await patch(second.id, { enabled: true });
    expect(res.statusCode).toBe(200);
    expect(MatchupSchema.parse(res.json())).toEqual({ ...second, enabled: true });

    const swapped = await patch(second.id, { leftTrackId: c.id, rightTrackId: b.id });
    expect(swapped.json()).toMatchObject({ leftTrackId: c.id, rightTrackId: b.id });
    second = MatchupSchema.parse(swapped.json());
  });

  it('rejects a merged result with the same track twice', async () => {
    // first is a -> b; setting left to b only conflicts once merged
    const res = await patch(first.id, { leftTrackId: b.id });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      error: 'validation_error',
      message: 'A matchup needs two different tracks',
    });
  });

  it('rejects unknown tracks, empty updates and unknown matchups', async () => {
    expect((await patch(first.id, { rightTrackId: UNKNOWN })).statusCode).toBe(400);
    expect((await patch(first.id, {})).statusCode).toBe(400);
    const missing = await patch(UNKNOWN, { enabled: false });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: 'not_found', message: 'Matchup not found' });
  });
});

describe('PUT /api/admin/matchups/order', () => {
  it('reorders every matchup', async () => {
    const res = await reorder([third.id, first.id, second.id]);
    expect(res.statusCode).toBe(200);
    const ordered = MatchupSchema.array().parse(res.json());
    expect(ordered.map((m) => [m.id, m.position])).toEqual([
      [third.id, 0],
      [first.id, 1],
      [second.id, 2],
    ]);
    expect(await list()).toEqual(ordered);
  });

  it('rejects an order that misses an id', async () => {
    const res = await reorder([third.id, first.id]);
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      error: 'validation_error',
      details: { missing: [second.id], unknown: [] },
    });
  });

  it('rejects unknown and duplicated ids', async () => {
    const unknown = await reorder([third.id, first.id, second.id, UNKNOWN]);
    expect(unknown.statusCode).toBe(400);
    expect(unknown.json()).toMatchObject({ details: { missing: [], unknown: [UNKNOWN] } });
    expect((await reorder([third.id, third.id, first.id, second.id])).statusCode).toBe(400);
    expect((await reorder(['nope'])).statusCode).toBe(400);
  });

  it('keeps the previous order after a rejected request', async () => {
    expect((await list()).map((m) => m.id)).toEqual([third.id, first.id, second.id]);
  });
});

describe('DELETE /api/admin/matchups/:id', () => {
  it('deletes a matchup', async () => {
    const res = await ctx.admin({ method: 'DELETE', url: `/api/admin/matchups/${first.id}` });
    expect(res.statusCode).toBe(204);
    expect((await list()).map((m) => m.id)).toEqual([third.id, second.id]);
    const again = await ctx.admin({ method: 'DELETE', url: `/api/admin/matchups/${first.id}` });
    expect(again.statusCode).toBe(404);
  });

  it('appends after the highest position, even with gaps', async () => {
    const res = await create({ leftTrackId: a.id, rightTrackId: c.id });
    expect(res.json()).toMatchObject({ position: 3 });
  });

  it('accepts an empty order once every matchup is gone', async () => {
    for (const m of await list()) {
      await ctx.admin({ method: 'DELETE', url: `/api/admin/matchups/${m.id}` });
    }
    const res = await reorder([]);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
  });
});
