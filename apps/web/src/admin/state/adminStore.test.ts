import { DEFAULT_SETTINGS } from '@beatmatcher/shared';
import { describe, expect, it, vi } from 'vitest';
import { adminTrack, matchup } from '../../../test/fixtures.ts';
import { ApiError } from '../../api/client.ts';
import { type AnalysisValue, analysis, deferred } from '../test-utils/analysis.ts';
import { fakeClient } from '../test-utils/fakeClient.tsx';
import { type AnalyseAudio, createAdminStore } from './adminStore.ts';

const unauthorized = () => new ApiError(401, 'unauthorized', 'nope');
const serverError = () => new ApiError(500, 'boom', 'boom');

function fakeAudio() {
  const listeners = new Map<string, () => void>();
  const audio = {
    src: '',
    loop: false,
    preload: '',
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn(),
    addEventListener: vi.fn((type: string, cb: () => void) => listeners.set(type, cb)),
    emit: (type: string) => listeners.get(type)?.(),
  };
  return audio;
}

function setup() {
  const client = fakeClient();
  const audio = fakeAudio();
  const store = createAdminStore({
    client,
    createAudio: () => audio as unknown as HTMLAudioElement,
  });
  return { client, audio, store };
}

const alpha = adminTrack({ title: 'Alpha', bpm: 120 });
const bravo = adminTrack({ title: 'Bravo', bpm: 126 });

async function loaded(tracks = [alpha, bravo], matchups = [matchup({ position: 1 })]) {
  const ctx = setup();
  ctx.client.admin.listTracks.mockResolvedValue(tracks);
  ctx.client.admin.listMatchups.mockResolvedValue(matchups);
  ctx.store.setState({ auth: 'authenticated' });
  await ctx.store.getState().loadAll();
  return ctx;
}

describe('admin store: session', () => {
  it('checks the session', async () => {
    const { client, store } = setup();
    expect(store.getState().auth).toBe('checking');
    await store.getState().checkSession();
    expect(store.getState().auth).toBe('authenticated');

    client.auth.session.mockResolvedValueOnce({ authenticated: false });
    await store.getState().checkSession();
    expect(store.getState().auth).toBe('anonymous');

    client.auth.session.mockRejectedValueOnce(new ApiError(0, 'network_error', 'offline'));
    await store.getState().checkSession();
    expect(store.getState().auth).toBe('offline');
  });

  it('logs in and out', async () => {
    const { client, store } = setup();
    client.auth.login.mockRejectedValueOnce(unauthorized());
    await expect(store.getState().login('bad')).rejects.toThrow();
    expect(store.getState().auth).toBe('checking');
    await store.getState().login('good');
    expect(store.getState().auth).toBe('authenticated');
    await store.getState().logout();
    expect(store.getState()).toMatchObject({ auth: 'anonymous', sessionExpired: false });
  });

  it('returns to the login screen when any admin call answers 401', async () => {
    const { client, store } = await loaded();
    client.admin.deleteTrack.mockRejectedValueOnce(unauthorized());
    await expect(store.getState().deleteTrack(alpha.id)).rejects.toThrow();
    expect(store.getState()).toMatchObject({
      auth: 'anonymous',
      sessionExpired: true,
      tracks: [],
      status: 'idle',
    });
  });
});

describe('admin store: data', () => {
  it('loads everything and sorts matchups by position', async () => {
    const m0 = matchup({ position: 0 });
    const m1 = matchup({ position: 1 });
    const { store, client } = await loaded([alpha], [m1, m0]);
    expect(store.getState()).toMatchObject({
      status: 'ready',
      tracks: [alpha],
      matchups: [m0, m1],
      settings: DEFAULT_SETTINGS,
    });
    expect(client.admin.mediaStatus).toHaveBeenCalled();
  });

  it('marks the load as failed (but not on 401)', async () => {
    const { client, store } = setup();
    client.admin.listTracks.mockRejectedValueOnce(serverError());
    await expect(store.getState().loadAll()).rejects.toThrow();
    expect(store.getState().status).toBe('error');
  });

  it('updates a track optimistically and keeps the server answer', async () => {
    const { client, store } = await loaded();
    let resolve!: (value: unknown) => void;
    client.admin.updateTrack.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    const pending = store.getState().updateTrack(alpha.id, { bpm: 130 });
    expect(store.getState().tracks[0]?.bpm).toBe(130);
    resolve({ ...alpha, bpm: 130, updatedAt: 'later' });
    await pending;
    expect(store.getState().tracks[0]).toMatchObject({ bpm: 130, updatedAt: 'later' });
    expect(client.admin.updateTrack).toHaveBeenCalledWith(alpha.id, { bpm: 130 });
  });

  it('rolls back only the fields of a failed track update', async () => {
    const { client, store } = await loaded();
    client.admin.updateTrack.mockRejectedValueOnce(serverError());
    await expect(store.getState().updateTrack(alpha.id, { enabled: false })).rejects.toThrow();
    expect(store.getState().tracks[0]).toEqual(alpha);
  });

  it('removes the matchups of a deleted track', async () => {
    const used = matchup({ leftTrackId: alpha.id, position: 0 });
    const other = matchup({ position: 1 });
    const { store } = await loaded([alpha, bravo], [used, other]);
    await store.getState().deleteTrack(alpha.id);
    expect(store.getState().tracks).toEqual([bravo]);
    expect(store.getState().matchups).toEqual([other]);
  });

  it('inserts uploaded tracks in title order', async () => {
    const { client, store } = await loaded();
    const uploaded = adminTrack({ title: 'Ambient' });
    client.admin.uploadTrack.mockResolvedValueOnce(uploaded);
    await store.getState().uploadTrack(new FormData());
    expect(store.getState().tracks.map((t) => t.title)).toEqual(['Alpha', 'Ambient', 'Bravo']);
  });

  it('reorders optimistically and rolls back on failure', async () => {
    const a = matchup({ position: 0 });
    const b = matchup({ position: 1 });
    const { client, store } = await loaded([alpha], [a, b]);

    client.admin.reorderMatchups.mockRejectedValueOnce(serverError());
    const failing = store.getState().reorderMatchups([b.id, a.id]);
    expect(store.getState().matchups.map((m) => m.id)).toEqual([b.id, a.id]);
    await expect(failing).rejects.toThrow();
    expect(store.getState().matchups).toEqual([a, b]);

    client.admin.reorderMatchups.mockResolvedValueOnce([
      { ...b, position: 0 },
      { ...a, position: 1 },
    ]);
    await store.getState().reorderMatchups([b.id, a.id]);
    expect(store.getState().matchups.map((m) => [m.id, m.position])).toEqual([
      [b.id, 0],
      [a.id, 1],
    ]);
  });

  it('ignores the answer of an older reorder when a newer one is pending', async () => {
    const a = matchup({ position: 0 });
    const b = matchup({ position: 1 });
    const c = matchup({ position: 2 });
    const { client, store } = await loaded([alpha], [a, b, c]);
    let first!: (value: unknown) => void;
    client.admin.reorderMatchups
      .mockReturnValueOnce(new Promise((r) => (first = r)))
      .mockReturnValueOnce(new Promise(() => {}));
    const p1 = store.getState().reorderMatchups([b.id, a.id, c.id]);
    void store.getState().reorderMatchups([b.id, c.id, a.id]);
    first([b, a, c].map((m, position) => ({ ...m, position })));
    await p1;
    expect(store.getState().matchups.map((m) => m.id)).toEqual([b.id, c.id, a.id]);
  });

  it('updates matchups optimistically with rollback', async () => {
    const m = matchup({ position: 0 });
    const { client, store } = await loaded([alpha], [m]);
    client.admin.updateMatchup.mockRejectedValueOnce(serverError());
    await expect(store.getState().updateMatchup(m.id, { enabled: false })).rejects.toThrow();
    expect(store.getState().matchups[0]).toEqual(m);

    client.admin.updateMatchup.mockResolvedValueOnce({ ...m, enabled: false });
    await store.getState().updateMatchup(m.id, { enabled: false });
    expect(store.getState().matchups[0]?.enabled).toBe(false);
  });

  it('creates and deletes matchups and saves settings', async () => {
    const { client, store } = await loaded([alpha, bravo], []);
    const created = matchup({ leftTrackId: alpha.id, rightTrackId: bravo.id, position: 0 });
    client.admin.createMatchup.mockResolvedValueOnce(created);
    await store
      .getState()
      .createMatchup({ leftTrackId: alpha.id, rightTrackId: bravo.id, enabled: true });
    expect(store.getState().matchups).toEqual([created]);
    await store.getState().deleteMatchup(created.id);
    expect(store.getState().matchups).toEqual([]);

    const saved = { ...DEFAULT_SETTINGS, pitchRangePercent: 8 };
    client.admin.updateSettings.mockResolvedValueOnce(saved);
    await store.getState().saveSettings(saved);
    expect(store.getState().settings).toEqual(saved);
  });
});

describe('admin store: media sync', () => {
  it('marks the sync as running and reloads tracks when it finishes', async () => {
    const { client, store } = await loaded([{ ...alpha, available: false }]);
    store.setState({ media: null });
    await store.getState().startMediaSync();
    expect(client.admin.mediaSync).toHaveBeenCalled();
    expect(store.getState().media).toEqual({
      total: 1,
      available: 0,
      missing: 1,
      syncing: true,
      lastError: null,
    });

    client.admin.mediaStatus.mockResolvedValueOnce({
      total: 1,
      available: 0,
      missing: 1,
      syncing: true,
      lastError: null,
    });
    await store.getState().refreshMedia();
    expect(client.admin.listTracks).toHaveBeenCalledTimes(1);

    client.admin.listTracks.mockResolvedValueOnce([alpha]);
    client.admin.mediaStatus.mockResolvedValueOnce({
      total: 1,
      available: 1,
      missing: 0,
      syncing: false,
      lastError: null,
    });
    await store.getState().refreshMedia();
    expect(client.admin.listTracks).toHaveBeenCalledTimes(2);
    expect(store.getState().tracks).toEqual([alpha]);
  });
});

describe('admin store: preview player', () => {
  it('plays one track at a time on a single audio element', async () => {
    const { audio, store } = setup();
    await store.getState().togglePreview(alpha);
    expect(audio.src).toBe(alpha.url);
    expect(audio.loop).toBe(true);
    expect(store.getState().previewId).toBe(alpha.id);

    await store.getState().togglePreview(bravo);
    expect(audio.src).toBe(bravo.url);
    expect(audio.play).toHaveBeenCalledTimes(2);
    expect(store.getState().previewId).toBe(bravo.id);

    await store.getState().togglePreview(bravo);
    expect(audio.pause).toHaveBeenCalled();
    expect(store.getState().previewId).toBeNull();
  });

  it('clears the preview when playback fails, ignoring aborted plays', async () => {
    const { audio, store } = setup();
    audio.play.mockRejectedValueOnce(
      Object.assign(new Error('nope'), { name: 'NotSupportedError' }),
    );
    await expect(store.getState().togglePreview(alpha)).rejects.toThrow('nope');
    expect(store.getState().previewId).toBeNull();

    audio.play.mockRejectedValueOnce(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    await expect(store.getState().togglePreview(alpha)).resolves.toBeUndefined();

    await store.getState().togglePreview(bravo);
    audio.emit('error');
    expect(store.getState().previewId).toBeNull();
  });
});

describe('admin store: beat-grid analysis', () => {
  async function withAnalyser(tracks: ReturnType<typeof adminTrack>[]) {
    const client = fakeClient();
    const analyse = vi.fn<AnalyseAudio>();
    const store = createAdminStore({ client, analyse, createAudio: () => fakeAudio() as never });
    client.admin.listTracks.mockResolvedValue(tracks);
    client.admin.updateTrack.mockImplementation(async (id: string, update: object) => ({
      ...(store.getState().tracks.find((t) => t.id === id) as object),
      ...update,
    }));
    store.setState({ auth: 'authenticated' });
    await store.getState().loadAll();
    return { client, analyse, store };
  }

  const unchecked = adminTrack({ title: 'Raw', bpm: 137, gridStatus: 'unchecked' });
  const verified = adminTrack({ title: 'Fine', bpm: 120, gridStatus: 'verified' });

  it('analyses one track and patches only what differs', async () => {
    const { client, analyse, store } = await withAnalyser([unchecked]);
    const pending = deferred<AnalysisValue>();
    analyse.mockReturnValueOnce(pending.promise);

    const running = store.getState().analyseTrack(unchecked.id);
    expect(store.getState().analysingIds.has(unchecked.id)).toBe(true);
    expect(analyse).toHaveBeenCalledWith(unchecked.url, 137, expect.any(Function));
    pending.resolve(analysis('corrected', 136.991, 0.012, { confidence: 0.8 }));
    const outcome = await running;

    expect(outcome).toMatchObject({ status: 'corrected', bpm: 136.991, beatOffsetMs: 12 });
    expect(client.admin.updateTrack).toHaveBeenCalledWith(unchecked.id, {
      bpm: 136.991,
      beatOffsetMs: 12,
      gridStatus: 'corrected',
    });
    expect(store.getState().tracks[0]).toMatchObject({ bpm: 136.991, gridStatus: 'corrected' });
    expect(store.getState().analysingIds.size).toBe(0);
    expect(store.getState().gridReports[unchecked.id]).toEqual({
      status: 'corrected',
      measuredBpm: 136.991,
      confidence: 0.8,
    });
  });

  it('does not patch when the analysis confirms the stored grid', async () => {
    const { client, analyse, store } = await withAnalyser([verified]);
    analyse.mockResolvedValueOnce(analysis('verified', 120, 0));
    await store.getState().analyseTrack(verified.id);
    expect(client.admin.updateTrack).not.toHaveBeenCalled();
  });

  it('analyses tracks one after the other with progress, counting failures', async () => {
    const doubtful = adminTrack({ title: 'Wobbly', bpm: 100, gridStatus: 'verified' });
    const broken = adminTrack({ title: 'Broken', bpm: 110 });
    const { analyse, store } = await withAnalyser([unchecked, doubtful, broken]);
    const first = deferred<AnalysisValue>();
    analyse
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(analysis('doubtful', 100))
      .mockRejectedValueOnce(new Error('cannot decode'));

    const run = store.getState().analyseTracks([unchecked.id, doubtful.id, broken.id]);
    expect(store.getState().analysis).toMatchObject({
      running: true,
      total: 3,
      done: 0,
      currentId: unchecked.id,
    });
    expect(analyse).toHaveBeenCalledTimes(1); // sequential
    first.resolve(analysis('verified', 137));
    const result = await run;

    expect(analyse).toHaveBeenCalledTimes(3);
    expect(result).toMatchObject({
      running: false,
      cancelled: false,
      done: 3,
      currentId: null,
      counts: { verified: 1, corrected: 0, doubtful: 1, failed: 1 },
    });
    expect(store.getState().tracks.map((t) => t.gridStatus)).toEqual([
      'verified',
      'doubtful',
      'verified',
    ]);
  });

  it('cancels after the current track and aborts its download', async () => {
    const other = adminTrack({ title: 'Other', bpm: 120 });
    const { analyse, store } = await withAnalyser([unchecked, other]);
    let signal: AbortSignal | null | undefined;
    analyse.mockImplementationOnce(async (url, _bpm, fetchImpl) => {
      // the store hands a fetch bound to the run's abort signal
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_u, init) => {
        signal = init?.signal;
        throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      });
      store.getState().cancelAnalysis();
      expect(store.getState().analysis?.cancelling).toBe(true);
      try {
        return await (fetchImpl as typeof fetch)(url).then(() => analysis('verified', 137));
      } finally {
        fetchSpy.mockRestore();
      }
    });

    const result = await store.getState().analyseTracks([unchecked.id, other.id]);
    expect(signal?.aborted).toBe(true);
    expect(analyse).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ running: false, cancelled: true, done: 0, total: 2 });
  });

  it('ignores a second "analyse all" while one is running and stops on 401', async () => {
    const { client, analyse, store } = await withAnalyser([unchecked, verified]);
    analyse.mockResolvedValue(analysis('corrected', 136.5, 0));
    client.admin.updateTrack.mockRejectedValueOnce(unauthorized());
    const run = store.getState().analyseTracks([unchecked.id, verified.id]);
    expect(await store.getState().analyseTracks([verified.id])).toMatchObject({ running: true });
    expect(await run).toBeNull();
    expect(analyse).toHaveBeenCalledTimes(1);
    expect(store.getState()).toMatchObject({ auth: 'anonymous', analysis: null });
  });
});
