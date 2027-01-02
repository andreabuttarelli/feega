import { closeSync, mkdirSync, openSync, rmSync, statSync } from 'node:fs';
import { dirname } from 'node:path';

const ABANDONED_MS = 5000;
const RETRY_MS = 5;

const pause = () => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, RETRY_MS);

const releaseAbandoned = (lockPath: string): void => {
  try {
    if (Date.now() - statSync(lockPath).mtimeMs > ABANDONED_MS) {
      rmSync(lockPath, { force: true });
    }
  } catch {
    return;
  }
};

const claim = (lockPath: string): number => {
  for (;;) {
    try {
      return openSync(lockPath, 'wx');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error;
      }
      releaseAbandoned(lockPath);
      pause();
    }
  }
};

export function locked<T>(path: string, run: () => T): T {
  const lockPath = `${path}.lock`;
  mkdirSync(dirname(lockPath), { recursive: true });
  const held = claim(lockPath);
  try {
    return run();
  } finally {
    closeSync(held);
    rmSync(lockPath, { force: true });
  }
}
