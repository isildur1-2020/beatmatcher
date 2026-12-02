import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

const SAFE_FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;

/** Plain file name (no directories, no leading dot, no `..`) usable inside MEDIA_DIR. */
export function isSafeMediaFileName(name: string): boolean {
  return SAFE_FILE_NAME.test(name) && !name.includes('..');
}

/** Temporary files are dot-files, so they are never listed as media nor served statically. */
export function isTempFileName(name: string): boolean {
  return name.startsWith('.') && name.endsWith('.tmp');
}

export interface MediaLibraryOptions {
  /** Re-read the directory when the last scan is older than this (picks up external changes). */
  maxAgeMs?: number;
  now?: () => number;
}

/**
 * In-memory set of the audio files present in MEDIA_DIR. Uploads, deletions and the media sync
 * update it directly; `ensureFresh()` rescans the directory when the snapshot gets stale (e.g. a
 * `media:sync` run from another process).
 */
export class MediaLibrary {
  readonly dir: string;
  readonly #maxAgeMs: number;
  readonly #now: () => number;
  #names = new Set<string>();
  #scannedAt = Number.NEGATIVE_INFINITY;
  #scan: Promise<void> | null = null;
  /** Changes made while a scan is in flight, re-applied on top of its snapshot. */
  #pending = new Map<string, boolean>();

  constructor(dir: string, options: MediaLibraryOptions = {}) {
    this.dir = dir;
    this.#maxAgeMs = options.maxAgeMs ?? 5_000;
    this.#now = options.now ?? Date.now;
  }

  get size(): number {
    return this.#names.size;
  }

  has(fileName: string): boolean {
    return this.#names.has(fileName);
  }

  add(fileName: string): void {
    this.#names.add(fileName);
    if (this.#scan) this.#pending.set(fileName, true);
  }

  delete(fileName: string): void {
    this.#names.delete(fileName);
    if (this.#scan) this.#pending.set(fileName, false);
  }

  names(): string[] {
    return [...this.#names];
  }

  /** Absolute path of a media file; throws for names that could escape MEDIA_DIR. */
  pathFor(fileName: string): string {
    if (!isSafeMediaFileName(fileName)) throw new Error(`Unsafe media file name "${fileName}"`);
    return path.join(this.dir, fileName);
  }

  /** Create MEDIA_DIR if needed and read its content. Concurrent calls share the same scan. */
  refresh(): Promise<void> {
    this.#scan ??= this.#doScan().finally(() => {
      this.#scan = null;
      this.#pending.clear();
    });
    return this.#scan;
  }

  async ensureFresh(): Promise<void> {
    if (this.#now() - this.#scannedAt >= this.#maxAgeMs) await this.refresh();
  }

  /** Remove temp files left behind by an interrupted download/upload. */
  async removeStaleTempFiles(olderThanMs = 60 * 60 * 1000): Promise<number> {
    await mkdir(this.dir, { recursive: true });
    let removed = 0;
    for (const entry of await readdir(this.dir, { withFileTypes: true })) {
      if (!entry.isFile() || !isTempFileName(entry.name)) continue;
      const file = path.join(this.dir, entry.name);
      const info = await stat(file).catch(() => null);
      if (info && this.#now() - info.mtimeMs >= olderThanMs) {
        await rm(file, { force: true });
        removed++;
      }
    }
    return removed;
  }

  async #doScan(): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const entries = await readdir(this.dir, { withFileTypes: true });
    const names = new Set(
      entries
        .filter((entry) => entry.isFile() && isSafeMediaFileName(entry.name))
        .map((entry) => entry.name),
    );
    for (const [name, present] of this.#pending) {
      if (present) names.add(name);
      else names.delete(name);
    }
    this.#names = names;
    this.#scannedAt = this.#now();
  }
}
