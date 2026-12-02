import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MediaLibrary } from './library.ts';
import {
  isAcceptedContentType,
  MediaSyncService,
  type DownloadTarget,
  type FetchLike,
  type MediaSyncOptions,
  type SyncProgressEvent,
} from './sync.ts';

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

const audio = (body: string | Uint8Array | ReadableStream<Uint8Array>, headers = {}) =>
  new Response(body, { status: 200, headers: { 'content-type': 'audio/mpeg', ...headers } });

const target = (name: string): DownloadTarget => ({
  fileName: name,
  sourceUrl: `https://cdn.example.test/audio/${name}`,
});

let dir: string;
let library: MediaLibrary;
let hashes: Map<string, string>;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'bm-sync-test-'));
  library = new MediaLibrary(dir);
  hashes = new Map();
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

function createSync(
  targets: DownloadTarget[],
  fetch: FetchLike,
  options: Partial<MediaSyncOptions> = {},
) {
  const events: SyncProgressEvent[] = [];
  const sync = new MediaSyncService({
    library,
    store: {
      listDownloadable: async () => targets,
      setSha256: async (fileName, hash) => {
        hashes.set(fileName, hash);
      },
    },
    fetch,
    retryDelayMs: 0,
    onProgress: (event) => events.push(event),
    ...options,
  });
  return { sync, events };
}

/** Files in the media dir, temp files included. */
const listDir = async () => (await readdir(dir)).sort();

describe('MediaSyncService', () => {
  it('downloads missing files, stores their sha256 and updates the library', async () => {
    const calls: string[] = [];
    const { sync, events } = createSync([target('a.mp3'), target('b.mp3')], async (url) => {
      calls.push(url);
      return audio(`content of ${path.basename(url)}`);
    });

    const summary = await sync.run();

    expect(summary).toEqual({ total: 2, downloaded: 2, failed: 0, aborted: false, errors: [] });
    expect(calls.sort()).toEqual([
      'https://cdn.example.test/audio/a.mp3',
      'https://cdn.example.test/audio/b.mp3',
    ]);
    expect(await listDir()).toEqual(['a.mp3', 'b.mp3']);
    expect(await readFile(path.join(dir, 'a.mp3'), 'utf8')).toBe('content of a.mp3');
    expect(hashes.get('a.mp3')).toBe(sha256('content of a.mp3'));
    expect(hashes.get('b.mp3')).toBe(sha256('content of b.mp3'));
    expect(library.has('a.mp3') && library.has('b.mp3')).toBe(true);
    expect(sync.lastError).toBeNull();
    expect(sync.syncing).toBe(false);
    expect(sync.lastSummary).toBe(summary);
    expect(events[0]).toEqual({ type: 'start', total: 2 });
    expect(events.filter((e) => e.type === 'downloaded')).toHaveLength(2);
  });

  it('skips files already present and duplicated targets', async () => {
    await writeFile(path.join(dir, 'present.mp3'), 'already here');
    let calls = 0;
    const { sync } = createSync(
      [target('present.mp3'), target('new.mp3'), target('new.mp3')],
      async () => {
        calls++;
        return audio('new');
      },
    );
    const summary = await sync.run();
    expect(summary.total).toBe(1);
    expect(calls).toBe(1);
    expect(await readFile(path.join(dir, 'present.mp3'), 'utf8')).toBe('already here');
  });

  it('retries a failed download then succeeds', async () => {
    const statuses = [503, 429];
    let calls = 0;
    const { sync, events } = createSync([target('flaky.mp3')], async () => {
      calls++;
      const status = statuses.shift();
      return status ? new Response('busy', { status }) : audio('finally');
    });
    const summary = await sync.run();
    expect(calls).toBe(3);
    expect(summary.downloaded).toBe(1);
    expect(hashes.get('flaky.mp3')).toBe(sha256('finally'));
    expect(events.filter((e) => e.type === 'retry')).toEqual([
      { type: 'retry', fileName: 'flaky.mp3', attempt: 1, error: 'HTTP 503' },
      { type: 'retry', fileName: 'flaky.mp3', attempt: 2, error: 'HTTP 429' },
    ]);
  });

  it('gives up after 2 retries on network errors', async () => {
    let calls = 0;
    const { sync } = createSync([target('down.mp3')], async () => {
      calls++;
      throw new TypeError('fetch failed');
    });
    const summary = await sync.run();
    expect(calls).toBe(3);
    expect(summary).toMatchObject({ total: 1, downloaded: 0, failed: 1 });
    expect(summary.errors[0]?.error).toMatch(/request failed: fetch failed/);
    expect(sync.lastError).toMatch(/1 of 1 downloads failed.*down\.mp3/);
  });

  it('does not retry a 404', async () => {
    let calls = 0;
    const { sync } = createSync([target('gone.mp3')], async () => {
      calls++;
      return new Response('nope', { status: 404 });
    });
    const summary = await sync.run();
    expect(calls).toBe(1);
    expect(summary.errors).toEqual([{ fileName: 'gone.mp3', error: 'HTTP 404' }]);
  });

  it('rejects a non-audio content-type without retrying', async () => {
    let calls = 0;
    const { sync } = createSync([target('page.mp3')], async () => {
      calls++;
      return new Response('<html>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
    });
    const summary = await sync.run();
    expect(calls).toBe(1);
    expect(summary.failed).toBe(1);
    expect(sync.lastError).toMatch(/unexpected content-type "text\/html; charset=utf-8"/);
    expect(await listDir()).toEqual([]);
    expect(hashes.size).toBe(0);
  });

  it('rejects a file whose declared size exceeds the limit', async () => {
    let calls = 0;
    const { sync } = createSync(
      [target('big.mp3')],
      async () => {
        calls++;
        return audio('x'.repeat(11), { 'content-length': '11' });
      },
      { maxBytes: 10 },
    );
    const summary = await sync.run();
    expect(calls).toBe(1);
    expect(summary.errors[0]?.error).toMatch(/too large \(11 bytes > 10\)/);
    expect(await listDir()).toEqual([]);
  });

  it('aborts a streamed file that grows beyond the limit and cleans the temp file', async () => {
    const stream = () =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(6));
          controller.enqueue(new Uint8Array(6));
          controller.close();
        },
      });
    const { sync } = createSync([target('sneaky.mp3')], async () => audio(stream()), {
      maxBytes: 10,
    });
    const summary = await sync.run();
    expect(summary.errors[0]?.error).toMatch(/too large/);
    expect(await listDir()).toEqual([]);
  });

  it('accepts application/octet-stream and rejects empty files', async () => {
    const { sync } = createSync(
      [target('bin.mp3'), target('empty.mp3')],
      async (url) =>
        url.endsWith('bin.mp3')
          ? new Response('binary', { headers: { 'content-type': 'application/octet-stream' } })
          : audio(''),
      { retries: 0 },
    );
    const summary = await sync.run();
    expect(summary.downloaded).toBe(1);
    expect(summary.errors).toEqual([{ fileName: 'empty.mp3', error: 'empty file' }]);
    expect(await listDir()).toEqual(['bin.mp3']);
  });

  it('rejects unsafe file names and non-http sources', async () => {
    const { sync } = createSync(
      [
        { fileName: '../escape.mp3', sourceUrl: 'https://x.test/escape.mp3' },
        { fileName: 'local.mp3', sourceUrl: 'file:///etc/passwd' },
      ],
      async () => audio('never'),
    );
    const summary = await sync.run();
    expect(summary.failed).toBe(2);
    expect(summary.errors.map((e) => e.error)).toEqual([
      'unsafe file name "../escape.mp3"',
      'unsupported source URL "file:///etc/passwd"',
    ]);
  });

  it('times out slow downloads', async () => {
    const { sync } = createSync(
      [target('slow.mp3')],
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(init.signal.reason));
        }),
      { timeoutMs: 20, retries: 1 },
    );
    const summary = await sync.run();
    expect(summary.failed).toBe(1);
    expect(summary.errors[0]?.error).toMatch(/request failed/);
  });

  it('limits concurrency', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const targets = Array.from({ length: 7 }, (_, i) => target(`f${i}.mp3`));
    const { sync } = createSync(
      targets,
      async () => {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight--;
        return audio('data');
      },
      { concurrency: 3 },
    );
    const summary = await sync.run();
    expect(summary.downloaded).toBe(7);
    expect(maxInFlight).toBe(3);
  });

  it('runs one sync at a time and can be stopped', async () => {
    const { sync } = createSync(
      [target('a.mp3'), target('b.mp3')],
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
      { concurrency: 1 },
    );
    expect(sync.start()).toBe(true);
    expect(sync.start()).toBe(false);
    expect(sync.syncing).toBe(true);
    const joined = sync.run();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await sync.stop();
    const summary = await joined;
    expect(summary.aborted).toBe(true);
    expect(summary.downloaded).toBe(0);
    expect(sync.syncing).toBe(false);
  });

  it('never throws when the store fails', async () => {
    const sync = new MediaSyncService({
      library,
      store: {
        listDownloadable: async () => {
          throw new Error('db down');
        },
        setSha256: async () => {},
      },
      fetch: async () => audio('x'),
    });
    const summary = await sync.run();
    expect(summary.total).toBe(0);
    expect(sync.lastError).toBe('db down');
  });

  it('survives a throwing progress callback', async () => {
    const { sync } = createSync([target('a.mp3')], async () => audio('a'), {
      onProgress: () => {
        throw new Error('boom');
      },
    });
    expect((await sync.run()).downloaded).toBe(1);
  });
});

describe('isAcceptedContentType', () => {
  it.each([
    ['audio/mpeg', true],
    ['audio/wav; codecs=1', true],
    ['AUDIO/OGG', true],
    ['audio/x-m4a', true],
    ['application/octet-stream', true],
    ['text/html', false],
    ['application/json', false],
    ['audio/', false],
    ['', false],
    [null, false],
  ])('%s -> %s', (header, expected) => {
    expect(isAcceptedContentType(header)).toBe(expected);
  });
});
