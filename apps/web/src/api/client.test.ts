import { DEFAULT_SETTINGS } from '@beatmatcher/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, request } from './client.ts';

const mockFetch = (impl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(impl);

afterEach(() => vi.restoreAllMocks());

describe('request', () => {
  it('parses JSON with the schema', async () => {
    const fetchSpy = mockFetch(async () => Response.json({ authenticated: true }));
    await expect(api.auth.session()).resolves.toEqual({ authenticated: true });
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/auth/session',
      expect.objectContaining({ method: 'GET', credentials: 'same-origin' }),
    );
  });

  it('sends JSON bodies', async () => {
    const fetchSpy = mockFetch(async () => new Response(null, { status: 204 }));
    await api.auth.login('secret');
    const [, init] = fetchSpy.mock.calls[0]!;
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ key: 'secret' }));
    expect(init?.headers).toEqual({ 'content-type': 'application/json' });
  });

  it('turns error responses into ApiError', async () => {
    mockFetch(async () =>
      Response.json({ error: 'unauthorized', message: 'Bad key' }, { status: 401 }),
    );
    const error = await api.auth.login('x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, code: 'unauthorized', message: 'Bad key' });
  });

  it('handles non-JSON errors', async () => {
    mockFetch(async () => new Response('boom', { status: 500, statusText: 'Server Error' }));
    await expect(request('/api/x')).rejects.toMatchObject({ status: 500, code: 'http_500' });
  });

  it('reports network failures', async () => {
    mockFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(request('/api/x')).rejects.toMatchObject({ status: 0, code: 'network_error' });
  });

  it('rethrows aborts', async () => {
    mockFetch(async () => {
      throw new DOMException('aborted', 'AbortError');
    });
    await expect(request('/api/x')).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('rejects payloads that break the contract', async () => {
    mockFetch(async () => Response.json({ settings: DEFAULT_SETTINGS, tracks: 'nope' }));
    await expect(api.getGame()).rejects.toThrow();
  });

  it('admin endpoints hit the documented routes', async () => {
    const calls: string[] = [];
    mockFetch(async (input, init) => {
      calls.push(`${init?.method} ${String(input)}`);
      return new Response(null, { status: 204 });
    });
    await api.admin.deleteTrack('t1');
    await api.admin.deleteMatchup('m1');
    await api.admin.mediaSync();
    await api.auth.logout();
    expect(calls).toEqual([
      'DELETE /api/admin/tracks/t1',
      'DELETE /api/admin/matchups/m1',
      'POST /api/admin/media/sync',
      'POST /api/auth/logout',
    ]);
  });
});
