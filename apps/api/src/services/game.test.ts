import {
  AdminTrackSchema,
  DEFAULT_SETTINGS,
  GamePayloadSchema,
  MatchupSchema,
} from '@beatmatcher/shared';
import { describe, expect, it } from 'vitest';
import type { MatchupRow, TrackRow } from '../db/schema.ts';
import { buildGamePayload, mediaUrl, toAdminTrack, toMatchup } from './game.ts';

let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;

function track(overrides: Partial<TrackRow> = {}): TrackRow {
  return {
    id: uuid(),
    title: 'Loop',
    bpm: 120,
    category: 'drum',
    beatOffsetMs: 0,
    gridStatus: 'unchecked',
    enabled: true,
    fileName: `file-${seq}.mp3`,
    origin: 'catalog',
    sourceUrl: null,
    sha256: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-02T00:00:00Z'),
    ...overrides,
  };
}

function matchup(left: TrackRow, right: TrackRow, overrides: Partial<MatchupRow> = {}): MatchupRow {
  return {
    id: uuid(),
    leftTrackId: left.id,
    rightTrackId: right.id,
    position: 0,
    enabled: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('buildGamePayload', () => {
  const a = track({ title: 'A', fileName: 'a.mp3' });
  const b = track({
    title: 'B',
    fileName: 'b.mp3',
    category: 'arpeggio',
    bpm: 136.991,
    beatOffsetMs: 42,
    gridStatus: 'corrected',
  });
  // Doubtful tracks are still delivered: the game itself excludes them from levels.
  const c = track({ title: 'C', fileName: 'c.mp3', gridStatus: 'doubtful' });
  const disabled = track({ title: 'Disabled', fileName: 'd.mp3', enabled: false });
  const missing = track({ title: 'Missing', fileName: 'missing.mp3' });
  const available = new Set(['a.mp3', 'b.mp3', 'c.mp3', 'd.mp3']);

  const m1 = matchup(a, b, { position: 2 });
  const m2 = matchup(b, c, { position: 1 });
  const mDisabled = matchup(a, c, { position: 0, enabled: false });
  const mWithDisabledTrack = matchup(a, disabled, { position: 3 });
  const mWithMissingTrack = matchup(missing, c, { position: 4 });
  const m3 = matchup(c, a, { position: 1, createdAt: new Date('2026-02-01T00:00:00Z') });

  const payload = buildGamePayload({
    settings: DEFAULT_SETTINGS,
    tracks: [a, b, c, disabled, missing],
    matchups: [m1, m2, mDisabled, mWithDisabledTrack, mWithMissingTrack, m3],
    isAvailable: (fileName) => available.has(fileName),
  });

  it('matches the contract', () => {
    expect(GamePayloadSchema.parse(payload)).toEqual(payload);
    expect(payload.settings).toBe(DEFAULT_SETTINGS);
  });

  it('only exposes enabled tracks whose file is available', () => {
    expect(payload.tracks.map((t) => t.title)).toEqual(['A', 'B', 'C']);
    expect(payload.tracks[1]).toEqual({
      id: b.id,
      title: 'B',
      bpm: 136.991,
      category: 'arpeggio',
      beatOffsetMs: 42,
      gridStatus: 'corrected',
      url: '/media/b.mp3',
    });
    expect(payload.tracks.map((t) => t.gridStatus)).toEqual(['unchecked', 'corrected', 'doubtful']);
  });

  it('only exposes enabled matchups whose two tracks are public, by position', () => {
    expect(payload.matchups).toEqual([
      { id: m2.id, leftTrackId: b.id, rightTrackId: c.id },
      { id: m3.id, leftTrackId: c.id, rightTrackId: a.id },
      { id: m1.id, leftTrackId: a.id, rightTrackId: b.id },
    ]);
  });

  it('handles an empty library', () => {
    expect(
      buildGamePayload({
        settings: DEFAULT_SETTINGS,
        tracks: [],
        matchups: [],
        isAvailable: () => true,
      }),
    ).toEqual({ settings: DEFAULT_SETTINGS, tracks: [], matchups: [] });
  });
});

describe('mappers', () => {
  it('maps an admin track exactly to the contract', () => {
    const row = track({
      origin: 'upload',
      sha256: 'f'.repeat(64),
      fileName: 'x y.wav',
      gridStatus: 'verified',
    });
    const admin = toAdminTrack(row, false);
    expect(Object.keys(admin).sort()).toEqual(Object.keys(AdminTrackSchema.shape).sort());
    expect(AdminTrackSchema.parse(admin)).toEqual(admin);
    expect(admin).toMatchObject({
      gridStatus: 'verified',
      available: false,
      url: '/media/x%20y.wav',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    });
  });

  it('maps a matchup exactly to the contract', () => {
    const row = matchup(track(), track(), { position: 7 });
    const result = toMatchup(row);
    expect(Object.keys(result).sort()).toEqual(Object.keys(MatchupSchema.shape).sort());
    expect(MatchupSchema.parse(result)).toEqual(result);
  });

  it('builds media URLs', () => {
    expect(mediaUrl('abc.mp3')).toBe('/media/abc.mp3');
  });
});
