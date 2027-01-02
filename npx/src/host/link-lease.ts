import { mkdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { processAlive } from '../../../inspect/src/host/process-tree';

export type LinkLease = { tryClaim: () => boolean; claim: () => void; holds: () => boolean; renew: () => void; release: () => void };

const LEASE_FILE = join('.feega', 'phone-link.lock');
const FORGOTTEN_AFTER_MS = 30_000;

export function linkLease(home: string, pid = process.pid, alive = processAlive): LinkLease {
  const path = join(home, LEASE_FILE);

  const holder = (): number | null => {
    try {
      return Number(readFileSync(path, 'utf8')) || null;
    } catch {
      return null;
    }
  };

  const fresh = (): boolean => {
    try {
      return Date.now() - statSync(path).mtimeMs < FORGOTTEN_AFTER_MS;
    } catch {
      return false;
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

    if (current !== null && alive(current) && fresh()) {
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
    renew: () => {
      if (holder() !== pid) {
        return;
      }

      const now = new Date();
      try {
        utimesSync(path, now, now);
      } catch {
        return;
      }
    },
    release: () => void (holder() === pid && rmSync(path, { force: true }))
  };
}
