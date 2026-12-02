import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { TrackCategorySchema, type TrackCategory } from '@beatmatcher/shared';
import { z } from 'zod';
import { isSafeMediaFileName } from './media/library.ts';

/** One entry of the legacy `audio.json` list (now `data/catalog.json`). */
export const LegacyCatalogEntrySchema = z.object({
  file: z.string().min(1),
  bpm: z.number(),
  category: z.string(),
  title: z.string(),
});
export type LegacyCatalogEntry = z.infer<typeof LegacyCatalogEntrySchema>;

export const LegacyCatalogSchema = z.array(LegacyCatalogEntrySchema);

export interface CatalogTrack {
  title: string;
  bpm: number;
  category: TrackCategory;
  fileName: string;
  sourceUrl: string;
  origin: 'catalog';
}

/**
 * `{ file: "//static.codebox.net/audio/<hash>.mp3", bpm, category: "Drum", title }` becomes a
 * catalog track: category lowercased, fileName = basename, sourceUrl = "https:" + file.
 * (The hash in the file name is NOT the sha256 of the content.)
 */
export function catalogEntryToTrack(entry: LegacyCatalogEntry): CatalogTrack {
  const sourceUrl = entry.file.startsWith('//') ? `https:${entry.file}` : entry.file;
  const url = new URL(sourceUrl);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`Unsupported catalog URL ${entry.file}`);
  }
  const fileName = path.posix.basename(decodeURIComponent(url.pathname));
  if (!isSafeMediaFileName(fileName)) {
    throw new Error(`Unsafe catalog file name "${fileName}"`);
  }
  return {
    title: entry.title.trim(),
    bpm: entry.bpm,
    category: TrackCategorySchema.parse(entry.category.toLowerCase()),
    fileName,
    sourceUrl,
    origin: 'catalog',
  };
}

export function transformCatalog(raw: unknown): CatalogTrack[] {
  return LegacyCatalogSchema.parse(raw).map((entry, index) => {
    try {
      return catalogEntryToTrack(entry);
    } catch (error) {
      throw new Error(`Invalid catalog entry #${index}: ${(error as Error).message}`, {
        cause: error,
      });
    }
  });
}

export async function loadCatalog(catalogPath: string): Promise<CatalogTrack[]> {
  const raw: unknown = JSON.parse(await readFile(catalogPath, 'utf8'));
  return transformCatalog(raw);
}
