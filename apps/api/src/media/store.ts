import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { access, mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export class FileTooLargeError extends Error {
  readonly maxBytes: number;

  constructor(maxBytes: number) {
    super(`File exceeds the maximum size of ${maxBytes} bytes`);
    this.name = 'FileTooLargeError';
    this.maxBytes = maxBytes;
  }
}

export interface TempMediaFile {
  tempPath: string;
  sha256: string;
  size: number;
}

/**
 * Stream `source` into a temporary dot-file inside `dir` (same filesystem, so the final rename is
 * atomic) while computing its SHA-256. The temp file is removed on any failure.
 */
export async function writeTempMediaFile(
  dir: string,
  source: Readable | AsyncIterable<Uint8Array>,
  options: { maxBytes: number; signal?: AbortSignal },
): Promise<TempMediaFile> {
  await mkdir(dir, { recursive: true });
  const tempPath = path.join(dir, `.${randomUUID()}.tmp`);
  const hash = createHash('sha256');
  let size = 0;
  const meter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      size += chunk.length;
      if (size > options.maxBytes) {
        callback(new FileTooLargeError(options.maxBytes));
        return;
      }
      hash.update(chunk);
      callback(null, chunk);
    },
  });
  try {
    await pipeline(source, meter, createWriteStream(tempPath, { flags: 'wx' }), {
      signal: options.signal,
    });
  } catch (error) {
    await rm(tempPath, { force: true });
    throw error;
  }
  return { tempPath, sha256: hash.digest('hex'), size };
}

/** Atomically move a temp file to its final location (keeping an existing identical file). */
export async function commitTempMediaFile(
  temp: TempMediaFile,
  finalPath: string,
  options: { keepExisting?: boolean } = {},
): Promise<void> {
  if (options.keepExisting && (await fileExists(finalPath))) {
    await rm(temp.tempPath, { force: true });
    return;
  }
  await rename(temp.tempPath, finalPath);
}

export async function discardTempMediaFile(temp: TempMediaFile | null): Promise<void> {
  if (temp) await rm(temp.tempPath, { force: true });
}

export async function fileExists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}
