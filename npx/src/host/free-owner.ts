import { join } from 'node:path';
import { processAlive } from '../../../inspect/src/host/process-tree';
import { linkLease } from './link-lease';

const OWNER_FILE = join('.feega', 'phone-free.lock');
const WAITING_FILE = join('.feega', 'phone-free.want');
const LOOK_MS = 1_000;
const RENEW_MS = 5_000;

export function freeOwner(home: string, pid = process.pid, alive = processAlive) {
  const owner = linkLease(home, pid, alive, OWNER_FILE);
  const waiting = linkLease(home, pid, alive, WAITING_FILE);

  const take = async (sleep: (ms: number) => Promise<unknown>): Promise<void> => {
    while (!owner.tryClaim()) {
      waiting.claim();
      await sleep(LOOK_MS);
    }

    waiting.release();
    setInterval(owner.renew, RENEW_MS).unref();
  };

  return { tryClaim: owner.tryClaim, renew: owner.renew, release: owner.release, wanted: waiting.taken, take };
}
