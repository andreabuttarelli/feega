import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { SIGNALS_DIR } from '../signals/signal-store';

export const LOCK_FILE = join(SIGNALS_DIR, 'wake.lock');

export const RUN_LIMIT_MS = 10 * 60 * 1000;

export const LOCK_STALE_MS = RUN_LIMIT_MS * 2;

const EXISTS = 'EEXIST';

export function fileLock(root: string, now: () => number) {
  const path = join(root, LOCK_FILE);

  const abandoned = async (): Promise<boolean> => {
    const found = await stat(path).catch(() => null);

    return found !== null && now() - found.mtimeMs > LOCK_STALE_MS;
  };

  async function take(): Promise<boolean> {
    await mkdir(dirname(path), { recursive: true });
    try {
      await writeFile(path, String(process.pid), { flag: 'wx' });

      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== EXISTS) {
        throw error;
      }
    }
    if (!(await abandoned())) {
      return false;
    }
    await rm(path, { force: true });

    return take();
  }

  const free = () => rm(path, { force: true });

  return { take, free };
}
