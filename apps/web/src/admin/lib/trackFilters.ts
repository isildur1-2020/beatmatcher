import {
  type AdminTrack,
  BPM_MAX,
  BPM_MIN,
  GRID_STATUSES,
  type GridStatus,
  type TrackCategory,
} from '@beatmatcher/shared';

export type CategoryFilter = 'all' | TrackCategory;
export type StatusFilter = 'all' | 'enabled' | 'disabled' | 'missing';
export type GridFilter = 'all' | GridStatus;

export interface TrackFilters {
  query: string;
  category: CategoryFilter;
  status: StatusFilter;
  grid: GridFilter;
}

export const DEFAULT_FILTERS: TrackFilters = {
  query: '',
  category: 'all',
  status: 'all',
  grid: 'all',
};
export const STATUS_FILTERS: readonly StatusFilter[] = ['all', 'enabled', 'disabled', 'missing'];
export const GRID_FILTERS: readonly GridFilter[] = ['all', ...GRID_STATUSES];
/** Tracks rendered per "page" in the library table. */
export const PAGE_SIZE = 50;

/** Lower case, accents removed: "Café" and "cafe" match each other. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export function tokenize(query: string): string[] {
  return normalizeText(query).split(/\s+/).filter(Boolean);
}

/** Every token of the query appears somewhere in the text. */
export function matchesQuery(text: string, query: string): boolean {
  const tokens = tokenize(query);
  if (tokens.length === 0) return true;
  const haystack = normalizeText(text);
  return tokens.every((token) => haystack.includes(token));
}

export function matchesStatus(track: AdminTrack, status: StatusFilter): boolean {
  switch (status) {
    case 'enabled':
      return track.enabled;
    case 'disabled':
      return !track.enabled;
    case 'missing':
      return !track.available;
    default:
      return true;
  }
}

export function filterTracks(tracks: readonly AdminTrack[], filters: TrackFilters): AdminTrack[] {
  return tracks.filter(
    (track) =>
      (filters.category === 'all' || track.category === filters.category) &&
      matchesStatus(track, filters.status) &&
      (filters.grid === 'all' || track.gridStatus === filters.grid) &&
      matchesQuery(track.title, filters.query),
  );
}

export function hasActiveFilters(filters: TrackFilters): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.category !== 'all' ||
    filters.status !== 'all' ||
    filters.grid !== 'all'
  );
}

export function compareTitles(a: { title: string }, b: { title: string }): number {
  return a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' });
}

export function sortByTitle<T extends { title: string }>(tracks: readonly T[]): T[] {
  return [...tracks].sort(compareTitles);
}

/** Track picker search: matches the title or the BPM ("drum 120"). */
export function searchTracks<T extends { title: string; bpm: number }>(
  tracks: readonly T[],
  query: string,
): T[] {
  return tracks.filter((track) => matchesQuery(`${track.title} ${track.bpm}`, query));
}

/** Insert keeping the list ordered by title (like the API does). */
export function insertSorted(tracks: readonly AdminTrack[], track: AdminTrack): AdminTrack[] {
  const index = tracks.findIndex((t) => compareTitles(track, t) < 0);
  if (index === -1) return [...tracks, track];
  return [...tracks.slice(0, index), track, ...tracks.slice(index)];
}

export function fileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(dot + 1).toLowerCase() : '';
}

/** "funky_drums.loop.wav" → "funky drums loop" */
export function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '');
  return base.replace(/[_.]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

/** "breaks_128bpm.wav" → 128 (only plausible tempos). */
export function bpmFromFileName(fileName: string): number | null {
  const match = /(\d{2,3}(?:[.,]\d+)?)\s*-?\s*bpm/i.exec(fileName);
  if (!match?.[1]) return null;
  const bpm = Number(match[1].replace(',', '.'));
  return bpm >= BPM_MIN && bpm <= BPM_MAX ? bpm : null;
}

export function formatMegabytes(bytes: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(bytes / (1024 * 1024));
}
