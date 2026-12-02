import { ApiErrorSchema, SessionSchema } from '@beatmatcher/shared';
import type { InjectOptions } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signSessionToken } from '../src/auth/crypto.ts';
import { createTestContext, TEST_MASTER_KEY, type TestContext } from './helpers.ts';

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext({ env: { COOKIE_SECURE: 'true' } });
});

afterAll(async () => {
  await ctx?.close();
});

const login = (key: unknown, remoteAddress: string) =>
  ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { key }, remoteAddress });

const session = async (cookie?: string) => {
  const res = await ctx.app.inject({
    method: 'GET',
    url: '/api/auth/session',
    cookies: cookie ? { bm_admin: cookie } : {},
  });
  expect(res.statusCode).toBe(200);
  return SessionSchema.parse(res.json());
};

describe('POST /api/auth/login', () => {
  it('sets a secure, httpOnly, strict session cookie on success', async () => {
    const res = await login(TEST_MASTER_KEY, '10.1.0.1');
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    const cookie = res.cookies.find((c) => c.name === 'bm_admin');
    expect(cookie).toMatchObject({
      httpOnly: true,
      sameSite: 'Strict',
      path: '/api',
      secure: true,
      maxAge: 12 * 60 * 60,
    });
    expect(await session(cookie!.value)).toEqual({ authenticated: true });
    const admin = await ctx.app.inject({
      method: 'GET',
      url: '/api/admin/settings',
      cookies: { bm_admin: cookie!.value },
    });
    expect(admin.statusCode).toBe(200);
  });

  it('rejects a wrong key with 401 and no cookie', async () => {
    const res = await login('wrong-key-123', '10.1.0.2');
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: 'unauthorized', message: 'Invalid key' });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('validates the body', async () => {
    const res = await login('', '10.1.0.3');
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: 'validation_error' });
    const noBody = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      remoteAddress: '10.1.0.3',
    });
    expect(noBody.statusCode).toBe(400);
  });

  it('rate limits to 5 attempts per minute and IP', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await login(`wrong-${i}-key`, '10.1.0.4')).statusCode).toBe(401);
    }
    const blocked = await login(TEST_MASTER_KEY, '10.1.0.4');
    expect(blocked.statusCode).toBe(429);
    expect(ApiErrorSchema.parse(blocked.json())).toMatchObject({ error: 'rate_limited' });
    expect(blocked.headers['retry-after']).toBeDefined();
    // other IPs are not affected
    expect((await login(TEST_MASTER_KEY, '10.1.0.5')).statusCode).toBe(204);
  });

  it('does not rate limit other routes', async () => {
    for (let i = 0; i < 8; i++) {
      const res = await ctx.app.inject({
        method: 'GET',
        url: '/api/auth/session',
        remoteAddress: '10.1.0.4',
      });
      expect(res.statusCode).toBe(200);
    }
  });
});

describe('session and logout', () => {
  it('reports anonymous sessions', async () => {
    expect(await session()).toEqual({ authenticated: false });
    expect(await session('v1.forged.token')).toEqual({ authenticated: false });
  });

  it('rejects tokens signed with another key or expired', async () => {
    const { deriveSigningKey } = await import('../src/auth/crypto.ts');
    const foreign = signSessionToken(deriveSigningKey('another-secret', TEST_MASTER_KEY), {
      ttlMs: 60_000,
    });
    expect(await session(foreign)).toEqual({ authenticated: false });
    const key = deriveSigningKey(ctx.config.sessionSecret, ctx.config.adminMasterKey);
    const expired = signSessionToken(key, { ttlMs: 1000, now: Date.now() - 2000 });
    expect(await session(expired)).toEqual({ authenticated: false });
    const valid = signSessionToken(key, { ttlMs: 60_000 });
    expect(await session(valid)).toEqual({ authenticated: true });
  });

  it('clears the cookie on logout', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { 'content-type': 'application/json' }, // empty JSON body is accepted
    });
    expect(res.statusCode).toBe(204);
    const cookie = res.cookies.find((c) => c.name === 'bm_admin');
    expect(cookie).toMatchObject({ value: '', path: '/api', httpOnly: true });
    expect(cookie!.expires!.getTime()).toBeLessThan(Date.now());
  });
});

describe('admin routes', () => {
  const id = '6f1c2f6e-8d3b-4c5a-9a7e-2b1d0c9e8f7a';
  const routes: Array<[string, string]> = [
    ['GET', '/api/admin/tracks'],
    ['POST', '/api/admin/tracks'],
    ['PATCH', `/api/admin/tracks/${id}`],
    ['DELETE', `/api/admin/tracks/${id}`],
    ['GET', '/api/admin/matchups'],
    ['POST', '/api/admin/matchups'],
    ['PUT', '/api/admin/matchups/order'],
    ['PATCH', `/api/admin/matchups/${id}`],
    ['DELETE', `/api/admin/matchups/${id}`],
    ['GET', '/api/admin/settings'],
    ['PUT', '/api/admin/settings'],
    ['GET', '/api/admin/media/status'],
    ['POST', '/api/admin/media/sync'],
  ];

  it.each(routes)('%s %s requires a session', async (method, url) => {
    const cookieSets: Array<Record<string, string>> = [{}, { bm_admin: 'v1.invalid.token' }];
    for (const cookies of cookieSets) {
      const res = await ctx.app.inject({
        method: method as InjectOptions['method'],
        url,
        cookies,
        payload: method === 'GET' || method === 'DELETE' ? undefined : {},
      });
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthorized', message: 'Authentication required' });
    }
  });
});
