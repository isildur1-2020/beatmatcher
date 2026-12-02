import {
  type AdminTrack,
  DEFAULT_SETTINGS,
  type GamePayload,
  type Matchup,
  type PublicTrack,
} from '@beatmatcher/shared';

let counter = 0;
export const uuid = (n = ++counter) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export function publicTrack(overrides: Partial<PublicTrack> = {}): PublicTrack {
  const id = overrides.id ?? uuid();
  return {
    id,
    title: `Loop ${id.slice(-4)}`,
    bpm: 120,
    category: 'drum',
    beatOffsetMs: 0,
    gridStatus: 'verified',
    url: `/media/${id}.mp3`,
    ...overrides,
  };
}

export function adminTrack(overrides: Partial<AdminTrack> = {}): AdminTrack {
  const base = publicTrack(overrides);
  return {
    ...base,
    enabled: true,
    available: true,
    origin: 'catalog',
    fileName: `${base.id}.mp3`,
    sourceUrl: null,
    sha256: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

export function matchup(overrides: Partial<Matchup> = {}): Matchup {
  return {
    id: uuid(),
    leftTrackId: uuid(),
    rightTrackId: uuid(),
    position: 0,
    enabled: true,
    ...overrides,
  };
}

export const TRACKS = {
  a: publicTrack({ id: uuid(101), title: 'Alpha Drums', bpm: 120 }),
  b: publicTrack({ id: uuid(102), title: 'Bravo Drums', bpm: 126 }),
  c: publicTrack({ id: uuid(103), title: 'Charlie Arp', bpm: 124, category: 'arpeggio' }),
};

export function gamePayload(overrides: Partial<GamePayload> = {}): GamePayload {
  return {
    settings: DEFAULT_SETTINGS,
    tracks: Object.values(TRACKS),
    matchups: [],
    ...overrides,
  };
}

/** A library rich enough for every level (incl. a doubtful loop that levels must skip). */
export const LEVEL_TRACKS = {
  ref120: publicTrack({ id: uuid(201), title: 'Ref 120', bpm: 120 }),
  twin120: publicTrack({ id: uuid(202), title: 'Twin 120', bpm: 120 }),
  up123: publicTrack({ id: uuid(203), title: 'Up 123', bpm: 123 }),
  up126: publicTrack({ id: uuid(204), title: 'Up 126', bpm: 126 }),
  far131: publicTrack({ id: uuid(205), title: 'Far 131', bpm: 131 }),
  far138: publicTrack({ id: uuid(206), title: 'Far 138', bpm: 138 }),
  arp123: publicTrack({ id: uuid(207), title: 'Arp 123', bpm: 123, category: 'arpeggio' }),
  doubtful122: publicTrack({
    id: uuid(208),
    title: 'Doubtful 122',
    bpm: 122,
    gridStatus: 'doubtful',
  }),
};

export function levelPayload(overrides: Partial<GamePayload> = {}): GamePayload {
  return gamePayload({ tracks: Object.values(LEVEL_TRACKS), ...overrides });
}
