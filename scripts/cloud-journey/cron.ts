import { reapOnce, untilNextTickMs } from './stage';

export type Cron = { stop: () => Promise<void>; ticks: () => number };

export function startCron(): Cron {
  let running = true;
  let count = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const schedule = (): void => {
    timer = setTimeout(async () => {
      if (!running) {
        return;
      }
      await reapOnce().catch(() => undefined);
      count += 1;
      schedule();
    }, untilNextTickMs(Date.now()));
  };
  schedule();

  return {
    ticks: () => count,
    stop: async () => {
      running = false;
      timer && clearTimeout(timer);
    }
  };
}
