export const QUIET_MS = 60_000;
export const RESTART_MS = 180_000;
export const TOOL_PATIENCE_MS = 600_000;
export const TICK_MS = 5_000;

export type StallLimits = { quietMs: number; restartMs: number; toolPatienceMs: number; tickMs: number };

export const DEFAULT_LIMITS: StallLimits = { quietMs: QUIET_MS, restartMs: RESTART_MS, toolPatienceMs: TOOL_PATIENCE_MS, tickMs: TICK_MS };

export enum Stall {
  None = 'none',
  Quiet = 'quiet',
  Restart = 'restart',
  Stuck = 'stuck'
}

export type Pulse = { silentMs: number; toolRunning: boolean; restarted: boolean };

export const stallOf = ({ silentMs, toolRunning, restarted }: Pulse, limits: StallLimits): Stall => {
  const felt = silentMs - (toolRunning ? limits.toolPatienceMs : 0);
  if (felt < limits.quietMs) {
    return Stall.None;
  }
  if (felt < limits.restartMs) {
    return Stall.Quiet;
  }

  return restarted ? Stall.Stuck : Stall.Restart;
};

export type TurnNow = { waiting: boolean; toolRunning: boolean; doing: string };

export type GuardDeps = {
  limits: StallLimits;
  clock: () => number;
  turn: () => TurnNow;
  quiet: (doing: string) => void;
  restart: () => Promise<boolean>;
  stuck: () => void;
};

export function stallGuard({ limits, clock, turn, quiet, restart, stuck }: GuardDeps) {
  let heardAt = clock();
  let restarted = false;
  let told = false;
  let working = false;

  const heard = () => {
    heardAt = clock();
    told = false;
  };

  const check = async () => {
    const now = turn();
    if (working || now.waiting) {
      heard();

      return;
    }
    const stage = stallOf({ silentMs: clock() - heardAt, toolRunning: now.toolRunning, restarted }, limits);
    if (stage === Stall.Quiet && !told) {
      told = true;
      quiet(now.doing);
    }
    if (stage === Stall.Stuck) {
      stop();
      stuck();
    }
    if (stage === Stall.Restart) {
      restarted = true;
      working = true;
      const again = await restart();
      working = false;
      heard();
      if (!again) {
        stop();
        stuck();
      }
    }
  };

  const timer = setInterval(() => void check(), limits.tickMs);

  function stop() {
    clearInterval(timer);
  }

  return { heard, stop };
}
