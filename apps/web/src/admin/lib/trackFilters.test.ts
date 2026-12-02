import { describe, expect, it } from 'vitest';
import { adminTrack } from '../../../test/fixtures.ts';
import {
  DEFAULT_FILTERS,
  bpmFromFileName,
  fileExtension,
  filterTracks,
  hasActiveFilters,
  insertSorted,
  matchesQuery,
  normalizeText,
  searchTracks,
  sortByTitle,
  titleFromFileName,
} from './trackFilters.ts';

const alpha = adminTrack({ title: 'Alpha Drums', bpm: 120 });
const cafe = adminTrack({ title: 'Café Breaks', bpm: 98, enabled: false });
const arp = adminTrack({ title: 'Night Arp', bpm: 124, category: 'arpeggio', available: false });
const tracks = [alpha, cafe, arp];

describe('text matching', () => {
  it('normalizes case and accents', () => {
    expect(normalizeText('  Café ÉLAN ')).toBe('cafe elan');
  });

  it('requires every word of the query, in any order', () => {
    expect(matchesQuery('Alpha Drums', 'drums alp')).toBe(true);
    expect(matchesQuery('Alpha Drums', 'drums beta')).toBe(false);
    expect(matchesQuery('Café Breaks', 'cafe')).toBe(true);
    expect(matchesQuery('anything', '   ')).toBe(true);
  });
});

describe('filterTracks', () => {
  it('returns everything with the default filters', () => {
    expect(filterTracks(tracks, DEFAULT_FILTERS)).toEqual(tracks);
  });

  it('filters by title, category and status', () => {
    expect(filterTracks(tracks, { ...DEFAULT_FILTERS, query: 'cafe' })).toEqual([cafe]);
    expect(filterTracks(tracks, { ...DEFAULT_FILTERS, category: 'arpeggio' })).toEqual([arp]);
    expect(filterTracks(tracks, { ...DEFAULT_FILTERS, category: 'drum' })).toEqual([alpha, cafe]);
    expect(filterTracks(tracks, { ...DEFAULT_FILTERS, status: 'enabled' })).toEqual([alpha, arp]);
    expect(filterTracks(tracks, { ...DEFAULT_FILTERS, status: 'disabled' })).toEqual([cafe]);
    expect(filterTracks(tracks, { ...DEFAULT_FILTERS, status: 'missing' })).toEqual([arp]);
    expect(filterTracks(tracks, { ...DEFAULT_FILTERS, query: 'night', category: 'drum' })).toEqual(
      [],
    );
  });

  it('filters by beat-grid status', () => {
    const doubtful = adminTrack({ title: 'Wobbly', gridStatus: 'doubtful' });
    const unchecked = adminTrack({ title: 'New', gridStatus: 'unchecked' });
    const all = [...tracks, doubtful, unchecked];
    expect(filterTracks(all, { ...DEFAULT_FILTERS, grid: 'doubtful' })).toEqual([doubtful]);
    expect(filterTracks(all, { ...DEFAULT_FILTERS, grid: 'unchecked' })).toEqual([unchecked]);
    expect(filterTracks(all, { ...DEFAULT_FILTERS, grid: 'verified' })).toEqual(tracks);
    expect(hasActiveFilters({ ...DEFAULT_FILTERS, grid: 'doubtful' })).toBe(true);
  });

  it('does not search the BPM in the library (titles only)', () => {
    expect(filterTracks(tracks, { ...DEFAULT_FILTERS, query: '120' })).toEqual([]);
  });

  it('knows when filters are active', () => {
    expect(hasActiveFilters(DEFAULT_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_FILTERS, query: ' ' })).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_FILTERS, query: 'a' })).toBe(true);
    expect(hasActiveFilters({ ...DEFAULT_FILTERS, status: 'missing' })).toBe(true);
    expect(hasActiveFilters({ ...DEFAULT_FILTERS, category: 'drum' })).toBe(true);
  });
});

describe('track picker helpers', () => {
  it('searches titles and BPMs', () => {
    expect(searchTracks(tracks, '124')).toEqual([arp]);
    expect(searchTracks(tracks, 'arp 124')).toEqual([arp]);
    expect(searchTracks(tracks, '')).toEqual(tracks);
  });

  it('sorts titles naturally and inserts in order', () => {
    const loops = ['Loop 10', 'loop 2', 'Loop 1'].map((title) => adminTrack({ title }));
    expect(sortByTitle(loops).map((t) => t.title)).toEqual(['Loop 1', 'loop 2', 'Loop 10']);
    const sorted = sortByTitle(tracks);
    const inserted = insertSorted(sorted, adminTrack({ title: 'Bravo' }));
    expect(inserted.map((t) => t.title)).toEqual([
      'Alpha Drums',
      'Bravo',
      'Café Breaks',
      'Night Arp',
    ]);
    expect(insertSorted(sorted, adminTrack({ title: 'Zulu' })).at(-1)?.title).toBe('Zulu');
  });
});

describe('file name helpers', () => {
  it('extracts the extension in lower case', () => {
    expect(fileExtension('Loop.WAV')).toBe('wav');
    expect(fileExtension('a.b.flac')).toBe('flac');
    expect(fileExtension('noext')).toBe('');
    expect(fileExtension('.hidden')).toBe('');
  });

  it('builds a readable title from the file name', () => {
    expect(titleFromFileName('funky_drums.loop.wav')).toBe('funky drums loop');
    expect(titleFromFileName('Hip-Hop  Beat.mp3')).toBe('Hip-Hop Beat');
    expect(titleFromFileName(`${'x'.repeat(200)}.mp3`)).toHaveLength(120);
  });

  it('guesses a plausible BPM from the file name', () => {
    expect(bpmFromFileName('breaks_128bpm.wav')).toBe(128);
    expect(bpmFromFileName('Deep 122 BPM.mp3')).toBe(122);
    expect(bpmFromFileName('slow-95,5-bpm.ogg')).toBe(95.5);
    expect(bpmFromFileName('fast 999bpm.wav')).toBeNull();
    expect(bpmFromFileName('track 2.wav')).toBeNull();
  });
});
