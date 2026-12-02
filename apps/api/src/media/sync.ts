import { setTimeout as delay } from 'node:timers/promises';
import { MAX_UPLOAD_BYTES } from '@beatmatcher/shared';
import { silentLogger, type Logger } from '../logger.ts';
import { isSafeMediaFileName, type MediaLibrary } from './library.ts';
import {
  commitTempMediaFile,
  discardTempMediaFile,
  FileTooLargeError,
  writeTempMediaFile,
} from './store.ts';

/** A media file that can be downloaded. */
export interface DownloadTarget {
  fileName: string;
  sourceUrl: string;
}

/** Persistence needed by the sync (implemented on top of the DB in services/media.ts). */
export interface MediaSyncStore {
  /** Every track file that has a source URL (one entry per file name). */
  listDownloadable(): Promise<DownloadTarget[]>;
  /** Record the content hash of a downloaded file on every track using it. */
  setSha256(fileName: string, sha256: string): Promise<void>;
}

/** Subset of `fetch` used by the sync, injectable in tests. */
export type FetchLike = (url: string, init: { signal: AbortSignal }) => Promise<Response>;

export type SyncProgressEvent =
  | { type: 'start'; total: number }
  | { type: 'retry'; fileName: string; attempt: number; error: string }
  | { type: 'downloaded'; fileName: string; bytes: number; done: number; total: number }
  | { type: 'failed'; fileName: string; error: string; done: number; total: number };

export interface SyncSummary {
  total: number;
  downloaded: number;
  failed: number;
  aborted: boolean;
  errors: Array<{ fileName: string; error: string }>;
}

export interface MediaSyncOptions {
  library: MediaLibrary;
  store: MediaSyncStore;
  fetch?: FetchLike;
  logger?: Logger;
  /** Parallel downloads (default 6). */
  concurrency?: number;
  /** Timeout of each download attempt, body included (default 60 s). */
  timeoutMs?: number;
  /** Extra attempts after a retryable failure (default 2). */
  retries?: number;
  /** Base backoff between attempts, doubled each time (default 1 s). */
  retryDelayMs?: number;
  /** Maximum file size (default MAX_UPLOAD_BYTES). */
  maxBytes?: number;
  onProgress?: (event: SyncProgressEvent) => void;
}

export class DownloadError extends Error {
  readonly retryable: boolean;

  constructor(message: string, retryable: boolean, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'DownloadError';
    this.retryable = retryable;
  }
}

/** `audio/*` or `application/octet-stream` (parameters such as `; charset=` are ignored). */
export function isAcceptedContentType(header: string | null): boolean {
  const mediaType = header?.split(';')[0]?.trim().toLowerCase() ?? '';
  return /^audio\/[a-z0-9.+-]+$/.test(mediaType) || mediaType === 'application/octet-stream';
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Downloads every track file that has a `sourceUrl` but is missing from MEDIA_DIR. Only one run
 * happens at a time; `start()` runs it in the background without ever throwing.
 */
export class MediaSyncService {
  readonly #library: MediaLibrary;
  readonly #store: MediaSyncStore;
  readonly #fetch: FetchLike;
  readonly #log: Logger;
  readonly #concurrency: number;
  readonly #timeoutMs: number;
  readonly #retries: number;
  readonly #retryDelayMs: number;
  readonly #maxBytes: number;
  readonly #onProgress: ((event: SyncProgressEvent) => void) | undefined;
  #running: Promise<SyncSummary> | null = null;
  #abort: AbortController | null = null;
  #lastError: string | null = null;
  #lastSummary: SyncSummary | null = null;

  constructor(options: MediaSyncOptions) {
    this.#library = options.library;
    this.#store = options.store;
    this.#fetch = options.fetch ?? ((url, init) => fetch(url, init));
    this.#log = options.logger ?? silentLogger;
    this.#concurrency = Math.max(1, options.concurrency ?? 6);
    this.#timeoutMs = options.timeoutMs ?? 60_000;
    this.#retries = Math.max(0, options.retries ?? 2);
    this.#retryDelayMs = options.retryDelayMs ?? 1_000;
    this.#maxBytes = options.maxBytes ?? MAX_UPLOAD_BYTES;
    this.#onProgress = options.onProgress;
  }

  get syncing(): boolean {
    return this.#running !== null;
  }

  get lastError(): string | null {
    return this.#lastError;
  }

  get lastSummary(): SyncSummary | null {
    return this.#lastSummary;
  }

  /** Start a background run unless one is already in progress. Returns whether it started. */
  start(): boolean {
    if (this.#running) return false;
    void this.run();
    return true;
  }

  /** Run a sync (or join the one in progress). Never rejects: failures end up in the summary. */
  run(): Promise<SyncSummary> {
    this.#running ??= this.#run().finally(() => {
      this.#running = null;
    });
    return this.#running;
  }

  /** Abort the current run (if any) and wait for it to settle. */
  async stop(): Promise<void> {
    this.#abort?.abort();
    await this.#running;
  }

  async #run(): Promise<SyncSummary> {
    const controller = new AbortController();
    this.#abort = controller;
    this.#lastError = null;
    const summary: SyncSummary = { total: 0, downloaded: 0, failed: 0, aborted: false, errors: [] };
    try {
      await this.#library.refresh();
      const seen = new Set<string>();
      const targets = (await this.#store.listDownloadable()).filter((target) => {
        if (seen.has(target.fileName) || this.#library.has(target.fileName)) return false;
        seen.add(target.fileName);
        return true;
      });
      summary.total = targets.length;
      this.#emit({ type: 'start', total: targets.length });
      if (targets.length > 0) {
        this.#log.info({ missing: targets.length }, 'Media sync started');
      }

      let next = 0;
      let done = 0;
      const worker = async () => {
        while (!controller.signal.aborted) {
          const target = targets[next++];
          if (!target) return;
          try {
            const bytes = await this.#downloadWithRetries(target, controller.signal);
            summary.downloaded++;
            done++;
            this.#emit({
              type: 'downloaded',
              fileName: target.fileName,
              bytes,
              done,
              total: summary.total,
            });
            this.#log.debug({ fileName: target.fileName, bytes }, 'Media file downloaded');
          } catch (error) {
            if (controller.signal.aborted) return;
            const message = errorMessage(error);
            summary.failed++;
            done++;
            summary.errors.push({ fileName: target.fileName, error: message });
            this.#lastError = `${target.fileName}: ${message}`;
            this.#emit({
              type: 'failed',
              fileName: target.fileName,
              error: message,
              done,
              total: summary.total,
            });
            this.#log.warn({ fileName: target.fileName, err: message }, 'Media download failed');
          }
        }
      };
      await Promise.all(
        Array.from({ length: Math.min(this.#concurrency, targets.length) }, () => worker()),
      );

      summary.aborted = controller.signal.aborted;
      if (summary.failed > 0) {
        const last = summary.errors[summary.errors.length - 1];
        this.#lastError = `${summary.failed} of ${summary.total} downloads failed (last: ${last?.fileName}: ${last?.error})`;
      }
      if (summary.total > 0) {
        this.#log.info(
          { downloaded: summary.downloaded, failed: summary.failed, aborted: summary.aborted },
          'Media sync finished',
        );
      }
    } catch (error) {
      this.#lastError = errorMessage(error);
      this.#log.error({ err: error }, 'Media sync crashed');
    } finally {
      this.#abort = null;
      this.#lastSummary = summary;
    }
    return summary;
  }

  async #downloadWithRetries(target: DownloadTarget, signal: AbortSignal): Promise<number> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.#download(target, signal);
      } catch (error) {
        const retryable = error instanceof DownloadError && error.retryable;
        if (signal.aborted || !retryable || attempt >= this.#retries) throw error;
        this.#emit({
          type: 'retry',
          fileName: target.fileName,
          attempt: attempt + 1,
          error: errorMessage(error),
        });
        await delay(this.#retryDelayMs * 2 ** attempt, undefined, { signal });
      }
    }
  }

  async #download(target: DownloadTarget, signal: AbortSignal): Promise<number> {
    if (!isSafeMediaFileName(target.fileName)) {
      throw new DownloadError(`unsafe file name "${target.fileName}"`, false);
    }
    if (!/^https?:\/\//i.test(target.sourceUrl)) {
      throw new DownloadError(`unsupported source URL "${target.sourceUrl}"`, false);
    }
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(this.#timeoutMs)]);

    let response: Response;
    try {
      response = await this.#fetch(target.sourceUrl, { signal: requestSignal });
    } catch (error) {
      throw new DownloadError(`request failed: ${errorMessage(error)}`, true, { cause: error });
    }

    const reject = async (message: string, retryable: boolean): Promise<never> => {
      await response.body?.cancel().catch(() => {});
      throw new DownloadError(message, retryable);
    };
    if (!response.ok) {
      const status = response.status;
      await reject(`HTTP ${status}`, status >= 500 || status === 408 || status === 429);
    }
    const contentType = response.headers.get('content-type');
    if (!isAcceptedContentType(contentType)) {
      await reject(`unexpected content-type "${contentType ?? ''}"`, false);
    }
    const declaredLength = Number(response.headers.get('content-length') ?? Number.NaN);
    if (Number.isFinite(declaredLength) && declaredLength > this.#maxBytes) {
      await reject(`file too large (${declaredLength} bytes > ${this.#maxBytes})`, false);
    }
    if (!response.body) return reject('empty response body', true);

    let temp;
    try {
      temp = await writeTempMediaFile(this.#library.dir, response.body, {
        maxBytes: this.#maxBytes,
        signal: requestSignal,
      });
    } catch (error) {
      if (error instanceof FileTooLargeError) {
        throw new DownloadError(`file too large (> ${this.#maxBytes} bytes)`, false);
      }
      throw new DownloadError(`download interrupted: ${errorMessage(error)}`, true, {
        cause: error,
      });
    }
    if (temp.size === 0) {
      await discardTempMediaFile(temp);
      throw new DownloadError('empty file', true);
    }
    await commitTempMediaFile(temp, this.#library.pathFor(target.fileName));
    this.#library.add(target.fileName);
    await this.#store.setSha256(target.fileName, temp.sha256);
    return temp.size;
  }

  #emit(event: SyncProgressEvent): void {
    try {
      this.#onProgress?.(event);
    } catch {
      // progress callbacks must never break the sync
    }
  }
}
