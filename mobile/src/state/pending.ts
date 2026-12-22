import type { Queued } from '../transport/types';

export type Pending = { local: string; text: string; sentAt: number };

export const GRACE_MS = 1500;

export function afterQueue(pending: Pending[], queue: Queued[]): Pending[] {
  const open = [...queue];

  return pending.filter((one) => {
    const at = open.findIndex((row) => row.text === one.text);
    if (at === -1) {
      return true;
    }

    open.splice(at, 1);

    return false;
  });
}

export function injected(pending: Pending[], now: number): { delivered: Pending[]; waiting: Pending[] } {
  return { delivered: pending.filter((one) => now - one.sentAt >= GRACE_MS), waiting: pending.filter((one) => now - one.sentAt < GRACE_MS) };
}
