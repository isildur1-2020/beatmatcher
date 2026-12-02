import type { APIRequestContext } from '@playwright/test';
import type { AdminTrack, GameSettingsUpdate, Matchup } from '@beatmatcher/shared';
import { MASTER_KEY } from '../playwright.config.ts';
import { clickLoopWav } from './wav.ts';

/** Admin API helpers used to prepare data (the browser flows are tested separately). */
export async function login(request: APIRequestContext): Promise<void> {
  const res = await request.post('/api/auth/login', { data: { key: MASTER_KEY } });
  if (res.status() !== 204) throw new Error(`login failed: ${res.status()}`);
}

export async function uploadLoop(
  request: APIRequestContext,
  title: string,
  bpm: number,
  category: 'drum' | 'arpeggio' = 'drum',
): Promise<AdminTrack> {
  const res = await request.post('/api/admin/tracks', {
    multipart: {
      title,
      bpm: String(bpm),
      category,
      beatOffsetMs: '0',
      enabled: 'true',
      file: {
        name: `${title.replace(/\W+/g, '-')}.wav`,
        mimeType: 'audio/wav',
        buffer: clickLoopWav(bpm),
      },
    },
  });
  if (res.status() !== 201) throw new Error(`upload failed: ${res.status()} ${await res.text()}`);
  return res.json();
}

export async function listTracks(request: APIRequestContext): Promise<AdminTrack[]> {
  return (await request.get('/api/admin/tracks')).json();
}

export async function createMatchup(
  request: APIRequestContext,
  leftTrackId: string,
  rightTrackId: string,
): Promise<Matchup> {
  const res = await request.post('/api/admin/matchups', { data: { leftTrackId, rightTrackId } });
  if (res.status() !== 201) throw new Error(`matchup failed: ${res.status()} ${await res.text()}`);
  return res.json();
}

export async function clearMatchups(request: APIRequestContext): Promise<void> {
  const matchups: Matchup[] = await (await request.get('/api/admin/matchups')).json();
  for (const m of matchups) await request.delete(`/api/admin/matchups/${m.id}`);
}

export async function updateSettings(
  request: APIRequestContext,
  update: GameSettingsUpdate,
): Promise<void> {
  const res = await request.put('/api/admin/settings', { data: update });
  if (!res.ok()) throw new Error(`settings failed: ${res.status()}`);
}

/** Loops for the levels: 120 / 120 (twin) / 123 / 126 BPM drums. */
export async function ensureLevelLoops(request: APIRequestContext) {
  const { slow, fast } = await ensureLoops(request);
  const existing = await listTracks(request);
  const find = (title: string) => existing.find((t) => t.title === title);
  const twin = find('E2E Kick 120 B') ?? (await uploadLoop(request, 'E2E Kick 120 B', 120));
  const mid = find('E2E Kick 123') ?? (await uploadLoop(request, 'E2E Kick 123', 123));
  for (const track of [slow, fast, twin, mid]) {
    await request.patch(`/api/admin/tracks/${track.id}`, { data: { gridStatus: 'verified' } });
  }
  return { slow, fast, twin, mid };
}

/** Make sure the library contains the two standard loops; returns them. */
export async function ensureLoops(request: APIRequestContext) {
  const existing = await listTracks(request);
  const find = (title: string) => existing.find((t) => t.title === title);
  const slow = find('E2E Kick 120') ?? (await uploadLoop(request, 'E2E Kick 120', 120));
  const fast = find('E2E Kick 126') ?? (await uploadLoop(request, 'E2E Kick 126', 126));
  return { slow, fast };
}
