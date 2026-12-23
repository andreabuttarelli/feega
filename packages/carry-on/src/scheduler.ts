export const PAUSE_MS = 5_000;
export const BUSY_RETRY_MS = 5_000;
export const FAILURE_RETRY_MS = 30_000;

export type SchedulerPorts = {
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  busy: () => boolean;
  run: (signal: AbortSignal) => Promise<void>;
};

export type CarryScheduler = {
  changed: () => void;
  flush: () => void;
  stop: () => void;
  running: () => boolean;
};

export function carryScheduler(ports: SchedulerPorts): CarryScheduler {
  let timer: unknown = null;
  let current: AbortController | null = null;
  let dirty = false;
  let stopped = false;

  const disarm = (): void => {
    if (timer !== null) {
      ports.clearTimer(timer);
      timer = null;
    }
  };

  const arm = (ms: number): void => {
    disarm();
    timer = ports.setTimer(fire, ms);
  };

  const settled = (controller: AbortController, failed: boolean): void => {
    current = null;
    if (stopped || controller.signal.aborted) {
      if (!stopped && dirty && timer === null) {
        arm(PAUSE_MS);
      }

      return;
    }
    if (failed) {
      arm(FAILURE_RETRY_MS);
    }
  };

  const start = (): void => {
    const controller = new AbortController();
    current = controller;
    dirty = false;
    ports.run(controller.signal).then(
      () => settled(controller, false),
      () => settled(controller, true)
    );
  };

  function fire(): void {
    timer = null;
    if (stopped || current) {
      return;
    }
    if (ports.busy()) {
      arm(BUSY_RETRY_MS);

      return;
    }

    start();
  }

  return {
    changed: () => {
      if (stopped) {
        return;
      }

      dirty = true;
      current?.abort();
      arm(PAUSE_MS);
    },
    flush: () => {
      if (stopped || current) {
        return;
      }

      disarm();
      fire();
    },
    stop: () => {
      stopped = true;
      disarm();
      current?.abort();
    },
    running: () => current !== null
  };
}
