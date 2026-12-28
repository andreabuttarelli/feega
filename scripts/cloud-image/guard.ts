import { type Meter } from './budget';

const MINUTE_MS = 60_000;

export class Stopped extends Error {}

export class Interrupted extends Stopped {}

export type Signals = {
  on: (name: string, listener: () => void) => unknown;
  off: (name: string, listener: () => void) => unknown;
};

const SIGNALS = ['SIGINT', 'SIGTERM'];

type Config = { nowMs: () => number; signals: Signals; limitMs: number; maxUsd: number; meter: Meter };

export type Guard = ReturnType<typeof guardOf>;

export function guardOf({ nowMs, signals, limitMs, maxUsd, meter }: Config) {
  const deadlineMs = nowMs() + limitMs;
  const timeUp = () => new Stopped(`time limit of ${limitMs / MINUTE_MS} minutes reached`);
  let stopped: Stopped | null = null;
  let abort: (reason: Stopped) => void = () => {};

  const aborted = new Promise<never>((_, reject) => {
    abort = (reason) => {
      stopped ??= reason;
      reject(stopped);
    };
  });
  aborted.catch(() => {});

  const interrupt = () => abort(new Interrupted('interrupted'));
  SIGNALS.forEach((name) => signals.on(name, interrupt));
  const timer = setTimeout(() => abort(timeUp()), limitMs);

  const check = (): void => {
    if (stopped) {
      throw stopped;
    }
    if (nowMs() >= deadlineMs) {
      throw timeUp();
    }
    if (meter.spentUsd() > maxUsd) {
      throw new Stopped(`spending cap of ${maxUsd} USD reached`);
    }
  };

  return {
    check,
    allowMachine(): void {
      check();
      const worst = meter.worstUsd(deadlineMs);
      if (worst > maxUsd) {
        throw new Stopped(`spending cap: another machine could cost up to ${worst} USD, the cap is ${maxUsd} USD`);
      }
    },
    async step<T>(work: () => Promise<T>): Promise<T> {
      check();
      const done = await Promise.race([work(), aborted]);
      check();

      return done;
    },
    dispose(): void {
      clearTimeout(timer);
      SIGNALS.forEach((name) => signals.off(name, interrupt));
    }
  };
}
