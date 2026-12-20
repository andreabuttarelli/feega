export const POLL_MS = 60_000;
export const BACKOFF_MAX_MS = 15 * 60_000;
const BACKOFF_FACTOR = 2;

export type WatchPorts = {
  tick: () => Promise<boolean>;
  later: (ms: number, run: () => void) => () => void;
};

export function remoteWatch({ tick, later }: WatchPorts) {
  let cancel: (() => void) | null = null;
  let running = false;

  async function round(delay: number) {
    const ok = await tick().catch(() => false);
    if (!running) {
      return;
    }
    const next = ok ? POLL_MS : Math.min(delay * BACKOFF_FACTOR, BACKOFF_MAX_MS);
    cancel = later(next, () => void round(next));
  }

  function start() {
    if (running) {
      return;
    }
    running = true;
    void round(POLL_MS / BACKOFF_FACTOR);
  }

  function stop() {
    running = false;
    cancel?.();
    cancel = null;
  }

  return { start, stop };
}
