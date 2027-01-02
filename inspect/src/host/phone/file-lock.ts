import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, rmdirSync, statSync } from 'node:fs';
import { dirname } from 'node:path';

const STALE_MS = 5000;
const NAP_MS = 10;

const nap = () => void Atomics.wait(new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT)), 0, 0, NAP_MS);

const claimed = (lock: string): boolean => {
  try {
    mkdirSync(lock);

    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw error;
    }

    return false;
  }
};

const dropStale = (lock: string): void => {
  try {
    Date.now() - statSync(lock).mtimeMs > STALE_MS && rmSync(lock, { recursive: true, force: true });
  } catch {
    return;
  }
};

const release = (lock: string, mine: string): void => {
  try {
    rmdirSync(mine);
    rmdirSync(lock);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
};

export function fileLock(path: string): <T>(run: () => T) => T {
  const lock = `${path}.lock`;
  let depth = 0;
  let mine = '';

  return <T>(run: () => T): T => {
    if (depth === 0) {
      mkdirSync(dirname(path), { recursive: true });
      while (!claimed(lock)) {
        dropStale(lock);
        nap();
      }
      mine = `${lock}/${randomUUID()}`;
      mkdirSync(mine);
    }

    depth++;
    try {
      return run();
    } finally {
      --depth === 0 && release(lock, mine);
    }
  };
}
