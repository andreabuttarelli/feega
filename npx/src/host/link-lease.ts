import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { processAlive } from '../../../inspect/src/host/process-tree';

export type LinkLease = { tryClaim: () => boolean; claim: () => void; holds: () => boolean; release: () => void };

const LEASE_FILE = join('.feega', 'phone-link.lock');

export function linkLease(home: string, pid = process.pid, alive = processAlive): LinkLease {
  const path = join(home, LEASE_FILE);

  const holder = (): number | null => {
    try {
      return Number(readFileSync(path, 'utf8')) || null;
    } catch {
      return null;
    }
  };

  const write = (flag: 'w' | 'wx') => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, String(pid), { flag });
  };

  const tryClaim = (): boolean => {
    const current = holder();
    if (current === pid) {
      return true;
    }

    if (current !== null && alive(current)) {
      return false;
    }

    try {
      rmSync(path, { force: true });
      write('wx');

      return true;
    } catch {
      return false;
    }
  };

  return {
    tryClaim,
    claim: () => write('w'),
    holds: () => holder() === pid,
    release: () => void (holder() === pid && rmSync(path, { force: true }))
  };
}
