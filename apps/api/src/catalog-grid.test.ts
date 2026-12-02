import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadCatalog, type CatalogTrack } from './catalog.ts';
import { applyCatalogGrid, loadCatalogGrid, parseCatalogGrid } from './catalog-grid.ts';
import type { Logger } from './logger.ts';
import { defaultCatalogGridPath, defaultCatalogPath } from './paths.ts';

const spyLogger = () => ({
  debug: vi.fn<Logger['debug']>(),
  info: vi.fn<Logger['info']>(),
  warn: vi.fn<Logger['warn']>(),
  error: vi.fn<Logger['error']>(),
});

const track: CatalogTrack = {
  title: 'Loop',
  bpm: 137,
  category: 'drum',
  fileName: 'loop.mp3',
  sourceUrl: 'https://x.test/loop.mp3',
  origin: 'catalog',
};

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'bm-grid-test-'));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('parseCatalogGrid', () => {
  it('keeps valid analysed entries, including non-integer BPMs', () => {
    const grid = parseCatalogGrid({
      description: 'x',
      generatedAt: '2026-12-02',
      tracks: {
        'a.mp3': { bpm: 136.991, beatOffsetMs: 12, gridStatus: 'corrected' },
        'b.mp3': { bpm: 120, beatOffsetMs: 0, gridStatus: 'verified' },
      },
    });
    expect([...grid.entries()]).toEqual([
      ['a.mp3', { bpm: 136.991, beatOffsetMs: 12, gridStatus: 'corrected' }],
      ['b.mp3', { bpm: 120, beatOffsetMs: 0, gridStatus: 'verified' }],
    ]);
  });

  it('skips invalid and unchecked entries with a warning', () => {
    const log = spyLogger();
    const grid = parseCatalogGrid(
      {
        tracks: {
          'ok.mp3': { bpm: 120, beatOffsetMs: 0, gridStatus: 'doubtful' },
          'unchecked.mp3': { bpm: 120, beatOffsetMs: 0, gridStatus: 'unchecked' },
          'bad-bpm.mp3': { bpm: 999, beatOffsetMs: 0, gridStatus: 'verified' },
          'bad-status.mp3': { bpm: 120, beatOffsetMs: 0, gridStatus: 'maybe' },
          'bad-offset.mp3': { bpm: 120, beatOffsetMs: 1.5, gridStatus: 'verified' },
        },
      },
      log,
    );
    expect([...grid.keys()]).toEqual(['ok.mp3']);
    expect(log.warn).toHaveBeenCalledWith(
      { invalid: 3, examples: ['bad-bpm.mp3', 'bad-status.mp3', 'bad-offset.mp3'] },
      'Skipped invalid catalog grid entries',
    );
  });

  it('rejects a file without a tracks object', () => {
    expect(() => parseCatalogGrid({ description: 'x' })).toThrow();
    expect(() => parseCatalogGrid([])).toThrow();
  });
});

describe('loadCatalogGrid', () => {
  it('returns null with a warning when the file is missing', async () => {
    const log = spyLogger();
    expect(await loadCatalogGrid(path.join(dir, 'nope.json'), log)).toBeNull();
    expect(log.warn).toHaveBeenCalledWith(
      expect.objectContaining({ file: path.join(dir, 'nope.json') }),
      'Catalog grid file unavailable: beat-grid data not applied',
    );
  });

  it('returns null with a warning when the file is not JSON or has the wrong shape', async () => {
    const log = spyLogger();
    await writeFile(path.join(dir, 'broken.json'), '{ nope');
    await writeFile(path.join(dir, 'shape.json'), '{"tracks": []}');
    expect(await loadCatalogGrid(path.join(dir, 'broken.json'), log)).toBeNull();
    expect(await loadCatalogGrid(path.join(dir, 'shape.json'), log)).toBeNull();
    expect(log.warn).toHaveBeenCalledTimes(2);
    expect(log.warn).toHaveBeenLastCalledWith(
      expect.objectContaining({ file: path.join(dir, 'shape.json') }),
      'Catalog grid file invalid: beat-grid data not applied',
    );
  });

  it('loads the real analysis: one entry per catalogue loop (396 / 7 / 17)', async () => {
    const log = spyLogger();
    const grid = await loadCatalogGrid(defaultCatalogGridPath(), log);
    expect(log.warn).not.toHaveBeenCalled();
    expect(grid?.size).toBe(420);
    const counts: Record<string, number> = {};
    for (const entry of grid!.values()) {
      counts[entry.gridStatus] = (counts[entry.gridStatus] ?? 0) + 1;
    }
    expect(counts).toEqual({ verified: 396, corrected: 7, doubtful: 17 });
    const catalog = await loadCatalog(defaultCatalogPath());
    expect(catalog.every((t) => grid!.has(t.fileName))).toBe(true);
  });
});

describe('applyCatalogGrid', () => {
  it('applies the analysed BPM, offset and status', () => {
    const grid = new Map([
      ['loop.mp3', { bpm: 136.991, beatOffsetMs: 8, gridStatus: 'corrected' as const }],
    ]);
    expect(applyCatalogGrid(track, grid)).toEqual({
      ...track,
      bpm: 136.991,
      beatOffsetMs: 8,
      gridStatus: 'corrected',
    });
  });

  it('defaults to unchecked without data', () => {
    const expected = { ...track, beatOffsetMs: 0, gridStatus: 'unchecked' };
    expect(applyCatalogGrid(track, null)).toEqual(expected);
    expect(applyCatalogGrid(track, new Map())).toEqual(expected);
  });
});
