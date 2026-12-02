import { describe, expect, it } from 'vitest';
import { catalogEntryToTrack, loadCatalog, transformCatalog } from './catalog.ts';
import { defaultCatalogPath } from './paths.ts';

const HASH = '1958d17bad9c1a7c80bae331faf51406e104ba8d71c51bf751a655c06ffb86d9';

describe('catalogEntryToTrack', () => {
  it('maps a legacy entry', () => {
    expect(
      catalogEntryToTrack({
        file: `//static.codebox.net/audio/${HASH}.mp3`,
        bpm: 149,
        category: 'Drum',
        title: '  FUtuRE X DRaKE TYPE DruMZz ',
      }),
    ).toEqual({
      title: 'FUtuRE X DRaKE TYPE DruMZz',
      bpm: 149,
      category: 'drum',
      fileName: `${HASH}.mp3`,
      sourceUrl: `https://static.codebox.net/audio/${HASH}.mp3`,
      origin: 'catalog',
    });
  });

  it('keeps absolute URLs and lowercases the category', () => {
    const track = catalogEntryToTrack({
      file: 'https://cdn.example.com/a/b/loop.mp3',
      bpm: 100,
      category: 'ARPEGGIO',
      title: 'x',
    });
    expect(track).toMatchObject({
      category: 'arpeggio',
      fileName: 'loop.mp3',
      sourceUrl: 'https://cdn.example.com/a/b/loop.mp3',
    });
  });

  it('rejects unknown categories, unsafe names and other protocols', () => {
    const entry = { file: '//x.test/a.mp3', bpm: 100, category: 'Drum', title: 't' };
    expect(() => catalogEntryToTrack({ ...entry, category: 'Vocal' })).toThrow();
    expect(() => catalogEntryToTrack({ ...entry, file: '//x.test/.hidden.mp3' })).toThrow(/Unsafe/);
    expect(() => catalogEntryToTrack({ ...entry, file: 'ftp://x.test/a.mp3' })).toThrow(
      /Unsupported/,
    );
  });
});

describe('transformCatalog', () => {
  it('validates the shape and reports the faulty entry', () => {
    expect(() => transformCatalog({})).toThrow();
    expect(() =>
      transformCatalog([
        { file: '//x.test/a.mp3', bpm: 100, category: 'Drum', title: 'ok' },
        { file: '//x.test/b.mp3', bpm: 100, category: 'Nope', title: 'bad' },
      ]),
    ).toThrow(/entry #1/);
  });

  it('loads the real catalog: 420 loops with unique files', async () => {
    const tracks = await loadCatalog(defaultCatalogPath());
    expect(tracks).toHaveLength(420);
    expect(new Set(tracks.map((t) => t.fileName)).size).toBe(420);
    expect(new Set(tracks.map((t) => t.category))).toEqual(new Set(['drum', 'arpeggio']));
    for (const track of tracks) {
      expect(track.sourceUrl).toBe(`https://static.codebox.net/audio/${track.fileName}`);
      expect(track.fileName).toMatch(/^[0-9a-f]{40,64}\.mp3$/);
      expect(track.title).toBe(track.title.trim());
    }
  });
});
