import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const LOCK_FILE_NAME = '.beatmatcher.lock';

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * PGlite has no cross-process locking: two processes opening the same data directory would
 * corrupt it. Take a pid lock file inside the directory (stale locks of dead processes are
 * replaced). Returns the release function.
 */
export async function lockDataDir(dir: string): Promise<() => Promise<void>> {
  const lockPath = path.join(dir, LOCK_FILE_NAME);
  try {
    await writeFile(lockPath, String(process.pid), { flag: 'wx' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const owner = Number.parseInt(await readFile(lockPath, 'utf8').catch(() => ''), 10);
    if (Number.isInteger(owner) && owner !== process.pid && isProcessAlive(owner)) {
      throw new Error(
        `PGlite data directory ${dir} is already in use by process ${owner}. ` +
          'An embedded database can only be opened by one process: stop it first ' +
          '(or use POST /api/admin/media/sync while the API runs).',
        { cause: error },
      );
    }
    await writeFile(lockPath, String(process.pid));
  }
  return async () => {
    const owner = await readFile(lockPath, 'utf8').catch(() => '');
    if (owner.trim() === String(process.pid)) await rm(lockPath, { force: true });
  };
}
