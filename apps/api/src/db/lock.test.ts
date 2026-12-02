import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCK_FILE_NAME, lockDataDir } from './lock.ts';

let dir: string;
const lockFile = () => path.join(dir, LOCK_FILE_NAME);
const exists = (file: string) =>
  readFile(file).then(
    () => true,
    () => false,
  );

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'bm-lock-test-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('lockDataDir', () => {
  it('creates and releases a pid lock', async () => {
    const release = await lockDataDir(dir);
    expect(await readFile(lockFile(), 'utf8')).toBe(String(process.pid));
    await release();
    expect(await exists(lockFile())).toBe(false);
  });

  it('refuses a directory locked by another live process', async () => {
    // The parent process (vitest / pnpm) is alive and is not us.
    await writeFile(lockFile(), String(process.ppid));
    await expect(lockDataDir(dir)).rejects.toThrow(/already in use by process/);
  });

  it('replaces a stale lock', async () => {
    await writeFile(lockFile(), '2147483646');
    const release = await lockDataDir(dir);
    expect(await readFile(lockFile(), 'utf8')).toBe(String(process.pid));
    await release();
  });

  it('does not delete a lock taken over by someone else', async () => {
    const release = await lockDataDir(dir);
    await writeFile(lockFile(), String(process.ppid));
    await release();
    expect(await exists(lockFile())).toBe(true);
  });
});
