import { LEASE_REPORT_MS } from './keeper';

export const LEASE_WARN_MS = 60_000;

const MS_PER_SECOND = 1000;

export type LeaseMode = 'use' | 'peek';

export type StopBecause = 'idle' | 'cap';

type Deadline = { stopsInMs: number | null; because?: StopBecause };

type Ports = {
  now: () => number;
  report: (mode: LeaseMode) => Promise<Deadline>;
  warn: (seconds: number | null, because: StopBecause) => void;
};

export type LeaseHost = { use: () => void; stay: () => Promise<void>; tick: () => Promise<void> };

export function leaseHost({ now, report, warn }: Ports): LeaseHost {
  let used = false;
  let peeked = false;
  let reportedAt = -Infinity;
  let usedAt = -Infinity;
  let deadlineAt: number | null = null;
  let because: StopBecause = 'idle';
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
      because = answer.because ?? 'idle';
    }
    if (mode === 'use' && asking && because !== 'cap') {
      asking = false;
      warn(null, because);
    }
  }

  async function ask() {
    if (because !== 'cap' && (deadlineAt === null ? Infinity : deadlineAt - now()) > LEASE_WARN_MS) {
      return;
    }

    await send(used ? 'use' : 'peek');
    const left = deadlineAt === null ? Infinity : deadlineAt - now();
    const spared = because !== 'cap' && (left > LEASE_WARN_MS || now() - usedAt < LEASE_WARN_MS);
    if (spared || left === Infinity) {
      return;
    }

    asking = true;
    warn(Math.max(0, Math.ceil(left / MS_PER_SECOND)), because);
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
