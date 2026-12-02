import { readFile } from 'node:fs/promises';
import {
  BeatOffsetMsSchema,
  BpmSchema,
  GridStatusSchema,
  type GridStatus,
} from '@beatmatcher/shared';
import { z } from 'zod';
import type { CatalogTrack } from './catalog.ts';
import { silentLogger, type Logger } from './logger.ts';

/** Beat-grid analysis of one catalogue loop (`data/catalog-grid.json`). */
export const CatalogGridEntrySchema = z.object({
  bpm: BpmSchema,
  beatOffsetMs: BeatOffsetMsSchema,
  gridStatus: GridStatusSchema,
});
export type CatalogGridEntry = z.infer<typeof CatalogGridEntrySchema>;

const CatalogGridFileSchema = z.object({
  description: z.string().optional(),
  generatedAt: z.string().optional(),
  tracks: z.record(z.string(), z.unknown()),
});

/** Analysed grid by file name. */
export type CatalogGrid = ReadonlyMap<string, CatalogGridEntry>;

/**
 * Validate the grid file. A wrong overall shape throws; individual invalid entries are skipped
 * (with a warning), as are 'unchecked' entries, which carry no analysis result.
 */
export function parseCatalogGrid(raw: unknown, log: Logger = silentLogger): CatalogGrid {
  const file = CatalogGridFileSchema.parse(raw);
  const grid = new Map<string, CatalogGridEntry>();
  const invalid: string[] = [];
  for (const [fileName, value] of Object.entries(file.tracks)) {
    const entry = CatalogGridEntrySchema.safeParse(value);
    if (!entry.success) invalid.push(fileName);
    else if (entry.data.gridStatus !== 'unchecked') grid.set(fileName, entry.data);
  }
  if (invalid.length > 0) {
    log.warn(
      { invalid: invalid.length, examples: invalid.slice(0, 5) },
      'Skipped invalid catalog grid entries',
    );
  }
  return grid;
}

/** Load the grid file; a missing or invalid file is logged and yields `null` (never throws). */
export async function loadCatalogGrid(
  file: string,
  log: Logger = silentLogger,
): Promise<CatalogGrid | null> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    log.warn(
      { file, err: (error as Error).message },
      'Catalog grid file unavailable: beat-grid data not applied',
    );
    return null;
  }
  try {
    return parseCatalogGrid(raw, log);
  } catch (error) {
    log.warn(
      { file, err: (error as Error).message },
      'Catalog grid file invalid: beat-grid data not applied',
    );
    return null;
  }
}

export interface GriddedCatalogTrack extends CatalogTrack {
  beatOffsetMs: number;
  gridStatus: GridStatus;
}

/** Catalogue track with its analysed BPM, first downbeat and grid status (if any). */
export function applyCatalogGrid(
  track: CatalogTrack,
  grid: CatalogGrid | null,
): GriddedCatalogTrack {
  const entry = grid?.get(track.fileName);
  return entry ? { ...track, ...entry } : { ...track, beatOffsetMs: 0, gridStatus: 'unchecked' };
}
