import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isSafeMediaFileName, isTempFileName, MediaLibrary } from './library.ts';
import {
  commitTempMediaFile,
  discardTempMediaFile,
  FileTooLargeError,
  writeTempMediaFile,
} from './store.ts';

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'bm-library-test-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('isSafeMediaFileName', () => {
  it.each([
    ['abc.mp3', true],
    ['0f3a-b_c.d.wav', true],
    ['.hidden.mp3', false],
    ['../x.mp3', false],
    ['a/b.mp3', false],
    ['a\\b.mp3', false],
    ['a..b.mp3', false],
    ['', false],
    ['x'.repeat(201), false],
  ])('%s -> %s', (name, expected) => {
    expect(isSafeMediaFileName(name)).toBe(expected);
  });

  it('recognises temp files', () => {
    expect(isTempFileName('.abc.tmp')).toBe(true);
    expect(isTempFileName('abc.tmp')).toBe(false);
  });
});

describe('MediaLibrary', () => {
  it('creates the directory and lists media files only', async () => {
    const mediaDir = path.join(dir, 'nested', 'media');
    const library = new MediaLibrary(mediaDir);
    await library.refresh();
    expect(library.size).toBe(0);

    await writeFile(path.join(mediaDir, 'a.mp3'), 'a');
    await writeFile(path.join(mediaDir, '.partial.tmp'), 'tmp');
    await mkdir(path.join(mediaDir, 'subdir.mp3'));
    await library.refresh();
    expect(library.names()).toEqual(['a.mp3']);
    expect(library.has('a.mp3')).toBe(true);
    expect(library.has('.partial.tmp')).toBe(false);
  });

  it('tracks additions and deletions', async () => {
    const library = new MediaLibrary(dir);
    await library.refresh();
    library.add('x.mp3');
    expect(library.has('x.mp3')).toBe(true);
    library.delete('x.mp3');
    expect(library.has('x.mp3')).toBe(false);
  });

  it('keeps changes made while a scan is in flight', async () => {
    await writeFile(path.join(dir, 'old.mp3'), 'old');
    const library = new MediaLibrary(dir);
    await library.refresh();
    const scan = library.refresh();
    expect(library.refresh()).toBe(scan); // concurrent calls share the scan
    library.add('added.mp3');
    library.delete('old.mp3');
    await scan;
    expect(library.has('added.mp3')).toBe(true);
    expect(library.has('old.mp3')).toBe(false);
  });

  it('rescans only when the snapshot is stale', async () => {
    let now = 0;
    const library = new MediaLibrary(dir, { maxAgeMs: 1000, now: () => now });
    await library.ensureFresh();
    await writeFile(path.join(dir, 'late.mp3'), 'x');
    now = 999;
    await library.ensureFresh();
    expect(library.has('late.mp3')).toBe(false);
    now = 1000;
    await library.ensureFresh();
    expect(library.has('late.mp3')).toBe(true);
  });

  it('resolves safe paths only', () => {
    const library = new MediaLibrary(dir);
    expect(library.pathFor('a.mp3')).toBe(path.join(dir, 'a.mp3'));
    expect(() => library.pathFor('../a.mp3')).toThrow(/Unsafe/);
  });

  it('removes stale temp files', async () => {
    const library = new MediaLibrary(dir);
    await writeFile(path.join(dir, '.old.tmp'), 'x');
    await writeFile(path.join(dir, '.fresh.tmp'), 'x');
    await writeFile(path.join(dir, 'keep.mp3'), 'x');
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await utimes(path.join(dir, '.old.tmp'), old, old);
    expect(await library.removeStaleTempFiles()).toBe(1);
    expect((await readdir(dir)).sort()).toEqual(['.fresh.tmp', 'keep.mp3']);
  });
});

describe('media store', () => {
  it('writes, hashes and commits a file atomically', async () => {
    const temp = await writeTempMediaFile(dir, Readable.from([Buffer.from('hello')]), {
      maxBytes: 10,
    });
    expect(temp).toMatchObject({
      size: 5,
      sha256: '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
    });
    expect(path.basename(temp.tempPath)).toMatch(/^\..+\.tmp$/);
    await commitTempMediaFile(temp, path.join(dir, 'hello.mp3'));
    expect(await readdir(dir)).toEqual(['hello.mp3']);
  });

  it('keeps an existing file when asked to', async () => {
    await writeFile(path.join(dir, 'same.mp3'), 'original');
    const temp = await writeTempMediaFile(dir, Readable.from([Buffer.from('copy')]), {
      maxBytes: 10,
    });
    await commitTempMediaFile(temp, path.join(dir, 'same.mp3'), { keepExisting: true });
    expect(await readdir(dir)).toEqual(['same.mp3']);
  });

  it('removes the temp file when the limit is exceeded', async () => {
    await expect(
      writeTempMediaFile(dir, Readable.from([Buffer.alloc(6), Buffer.alloc(6)]), { maxBytes: 10 }),
    ).rejects.toBeInstanceOf(FileTooLargeError);
    expect(await readdir(dir)).toEqual([]);
  });

  it('discards temp files', async () => {
    const temp = await writeTempMediaFile(dir, Readable.from([Buffer.from('x')]), { maxBytes: 10 });
    await discardTempMediaFile(temp);
    await discardTempMediaFile(null);
    expect(await readdir(dir)).toEqual([]);
  });
});
