import { LEASE_REPORT_MS } from './keeper';

export const LEASE_WARN_MS = 60_000;

const MS_PER_SECOND = 1000;

export type LeaseMode = 'use' | 'peek';

type Deadline = { stopsInMs: number | null };

type Ports = {
  now: () => number;
  report: (mode: LeaseMode) => Promise<Deadline>;
  warn: (seconds: number | null) => void;
};

export type LeaseHost = { use: () => void; stay: () => Promise<void>; tick: () => Promise<void> };

export function leaseHost({ now, report, warn }: Ports): LeaseHost {
  let used = false;
  let peeked = false;
  let reportedAt = -Infinity;
  let usedAt = -Infinity;
  let deadlineAt: number | null = null;
  let asking = false;

  async function send(mode: LeaseMode) {
    const at = now();
    if (mode === 'use') {
      reportedAt = at;
      used = false;
    }

    const answer = await report(mode).catch(() => null);
    if (answer) {
      deadlineAt = answer.stopsInMs === null ? null : at + answer.stopsInMs;
    }
    if (mode === 'use' && asking) {
      asking = false;
      warn(null);
    }
  }

  async function ask() {
    if ((deadlineAt === null ? Infinity : deadlineAt - now()) > LEASE_WARN_MS) {
      return;
    }

    await send(used ? 'use' : 'peek');
    const left = deadlineAt === null ? Infinity : deadlineAt - now();
    if (left > LEASE_WARN_MS || now() - usedAt < LEASE_WARN_MS) {
      return;
    }

    asking = true;
    warn(Math.max(0, Math.ceil(left / MS_PER_SECOND)));
  }

  return {
    use: () => {
      used = true;
      usedAt = now();
      if (asking || reportedAt === -Infinity) {
        void send('use');
      }
    },
    stay: () => send('use'),
    tick: async () => {
      if (!peeked) {
        peeked = true;
        await send('peek');
        return;
      }
      if (used && now() - reportedAt >= LEASE_REPORT_MS) {
        await send('use');
        return;
      }

      await ask();
    }
  };
}
