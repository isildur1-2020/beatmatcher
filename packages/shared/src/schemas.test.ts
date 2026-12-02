import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  GamePayloadSchema,
  GameSettingsSchema,
  GameSettingsUpdateSchema,
  LoginSchema,
  MatchupCreateSchema,
  MatchupOrderSchema,
  MatchupUpdateSchema,
  TrackCreateSchema,
  TrackUpdateSchema,
} from './index.ts';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('tracks', () => {
  it('coerces multipart fields when creating', () => {
    const parsed = TrackCreateSchema.parse({
      title: '  Deep loop ',
      bpm: '124.5',
      category: 'drum',
      beatOffsetMs: '20',
      enabled: 'false',
    });
    expect(parsed).toEqual({
      title: 'Deep loop',
      bpm: 124.5,
      category: 'drum',
      beatOffsetMs: 20,
      gridStatus: 'unchecked',
      enabled: false,
    });
    expect(TrackCreateSchema.parse({ title: 'x', bpm: 120, category: 'arpeggio' })).toMatchObject({
      beatOffsetMs: 0,
      enabled: true,
    });
  });

  it('rejects invalid values', () => {
    expect(TrackCreateSchema.safeParse({ title: '', bpm: 120, category: 'drum' }).success).toBe(
      false,
    );
    expect(TrackCreateSchema.safeParse({ title: 'a', bpm: 20, category: 'drum' }).success).toBe(
      false,
    );
    expect(TrackCreateSchema.safeParse({ title: 'a', bpm: 120, category: 'bass' }).success).toBe(
      false,
    );
  });

  it('grid status: defaults to unchecked, accepts the four states only', () => {
    expect(TrackCreateSchema.parse({ title: 'x', bpm: 120, category: 'drum' }).gridStatus).toBe(
      'unchecked',
    );
    expect(TrackUpdateSchema.parse({ gridStatus: 'doubtful' })).toEqual({ gridStatus: 'doubtful' });
    expect(TrackUpdateSchema.safeParse({ gridStatus: 'maybe' }).success).toBe(false);
    expect(TrackUpdateSchema.parse({ bpm: 136.991 })).toEqual({ bpm: 136.991 });
  });

  it('updates need at least one field', () => {
    expect(TrackUpdateSchema.safeParse({}).success).toBe(false);
    expect(TrackUpdateSchema.parse({ enabled: false })).toEqual({ enabled: false });
    expect(TrackUpdateSchema.safeParse({ beatOffsetMs: -1 }).success).toBe(false);
  });
});

describe('matchups', () => {
  it('requires two different tracks', () => {
    expect(
      MatchupCreateSchema.safeParse({ leftTrackId: uuid(1), rightTrackId: uuid(1) }).success,
    ).toBe(false);
    expect(MatchupCreateSchema.parse({ leftTrackId: uuid(1), rightTrackId: uuid(2) })).toEqual({
      leftTrackId: uuid(1),
      rightTrackId: uuid(2),
      enabled: true,
    });
  });

  it('validates updates and order', () => {
    expect(MatchupUpdateSchema.safeParse({}).success).toBe(false);
    expect(MatchupUpdateSchema.parse({ enabled: false })).toEqual({ enabled: false });
    expect(MatchupOrderSchema.safeParse({ ids: [uuid(1), uuid(1)] }).success).toBe(false);
    expect(MatchupOrderSchema.parse({ ids: [uuid(2), uuid(1)] }).ids).toHaveLength(2);
  });
});

describe('settings', () => {
  it('defaults are valid and keep the original game behaviour', () => {
    expect(GameSettingsSchema.parse(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.selectionMode).toBe('random');
    expect(DEFAULT_SETTINGS.pitchRangePercent).toBe(10);
  });

  it('rejects out-of-range physics and unknown modes', () => {
    expect(
      GameSettingsSchema.safeParse({
        ...DEFAULT_SETTINGS,
        physics: { ...DEFAULT_SETTINGS.physics, platterInertia: 1 },
      }).success,
    ).toBe(false);
    expect(GameSettingsUpdateSchema.safeParse({ selectionMode: 'shuffle' }).success).toBe(false);
    expect(GameSettingsUpdateSchema.safeParse({}).success).toBe(false);
    expect(GameSettingsUpdateSchema.parse({ pitchRangePercent: 8 })).toEqual({
      pitchRangePercent: 8,
    });
  });
});

describe('api payloads', () => {
  it('validates the game payload and login body', () => {
    const payload = {
      settings: DEFAULT_SETTINGS,
      tracks: [
        {
          id: uuid(1),
          title: 'A',
          bpm: 120,
          category: 'drum',
          beatOffsetMs: 0,
          gridStatus: 'verified',
          url: '/media/a.mp3',
        },
      ],
      matchups: [{ id: uuid(9), leftTrackId: uuid(1), rightTrackId: uuid(2) }],
    };
    expect(GamePayloadSchema.parse(payload)).toEqual(payload);
    expect(LoginSchema.safeParse({ key: '' }).success).toBe(false);
  });
});
