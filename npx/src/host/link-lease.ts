import { mkdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { processAlive } from '../../../inspect/src/host/process-tree';

export type LinkLease = { tryClaim: () => boolean; taken: () => boolean; claim: () => void; holds: () => boolean; renew: () => void; release: () => void };

const LEASE_FILE = join('.feega', 'phone-link.lock');
const FORGOTTEN_AFTER_MS = 30_000;

export function linkLease(home: string, pid = process.pid, alive = processAlive, file = LEASE_FILE): LinkLease {
  const path = join(home, file);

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

  const taken = (): boolean => {
    const current = holder();

    return current !== null && current !== pid && alive(current) && fresh();
  };

  const tryClaim = (): boolean => {
    if (holder() === pid) {
      return true;
    }

    if (taken()) {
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
    taken,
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
