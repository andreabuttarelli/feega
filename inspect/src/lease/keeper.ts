export const LEASE_REPORT_MS = 60_000;

type Deps = { now: () => number; report: () => void | Promise<unknown> };

export type LeaseKeeper = { use: () => void; tick: () => void };

export function leaseKeeper({ now, report }: Deps): LeaseKeeper {
  let usedAt = -Infinity;
  let reportedAt = -Infinity;

  return {
    use: () => {
      usedAt = now();
    },
    tick: () => {
      const at = now();
      if (usedAt <= reportedAt || at - reportedAt < LEASE_REPORT_MS) {
        return;
      }

      reportedAt = at;
      void report();
    }
  };
}
