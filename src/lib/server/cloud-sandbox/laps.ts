export type Clock = () => number;

export type Laps = {
  mark: (name: string) => void;
  span: <T>(name: string, work: () => Promise<T>) => Promise<T>;
  add: (name: string, ms: number) => void;
  report: () => Record<string, number>;
};

const elapsed = (from: number, to: number): number => Math.max(0, Math.round(to - from));

export function laps(clock: Clock = () => performance.now()): Laps {
  const started = clock();
  let last = started;
  const steps: Record<string, number> = {};

  const add = (name: string, ms: number): void => {
    steps[name] = (steps[name] ?? 0) + Math.max(0, Math.round(ms));
  };

  return {
    mark: (name) => {
      const now = clock();
      steps[name] = elapsed(last, now);
      last = now;
    },
    span: async (name, work) => {
      const from = clock();
      try {
        return await work();
      } finally {
        add(name, clock() - from);
      }
    },
    add,
    report: () => ({ ...steps, totalMs: elapsed(started, clock()) })
  };
}
