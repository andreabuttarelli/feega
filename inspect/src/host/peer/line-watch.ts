export const HEARTBEAT_MS = 15_000;
export const SILENT_DROP_MS = 45_000;
export const PHONE_PING = 'phone-ping';

const CLOCK_JUMP_MS = 60_000;

export enum LineLoss {
  Silent = 'silent',
  Jumped = 'jumped',
  Unsent = 'unsent'
}

export type LineWatchDeps = {
  now: () => number;
  later: (ms: number, run: () => void) => () => void;
  say: () => boolean;
  lost: (loss: LineLoss) => void;
};

export type LineWatch = {
  heard: () => void;
  stop: () => void;
};

export function watchLine(deps: LineWatchDeps): LineWatch {
  let heardAt = deps.now();
  let seenAt = heardAt;
  let stopBeat = () => undefined as void;
  let stopped = false;

  const stop = () => {
    stopped = true;
    stopBeat();
    stopBeat = () => undefined as void;
  };

  const lose = (loss: LineLoss) => {
    if (stopped) {
      return;
    }
    stop();
    deps.lost(loss);
  };

  const beat = (dueAt: number) => {
    stopBeat = () => undefined as void;
    if (stopped) {
      return;
    }
    const at = deps.now();
    const jumped = at - seenAt >= CLOCK_JUMP_MS || at - dueAt >= CLOCK_JUMP_MS;
    seenAt = at;
    if (jumped) {
      lose(LineLoss.Jumped);
      return;
    }
    if (at - heardAt >= SILENT_DROP_MS) {
      lose(LineLoss.Silent);
      return;
    }
    if (!deps.say()) {
      lose(LineLoss.Unsent);
      return;
    }
    const next = deps.now() + HEARTBEAT_MS;
    stopBeat = deps.later(HEARTBEAT_MS, () => beat(next));
  };

  const first = deps.now() + HEARTBEAT_MS;
  stopBeat = deps.later(HEARTBEAT_MS, () => beat(first));

  return {
    heard: () => {
      if (stopped) {
        return;
      }
      const at = deps.now();
      seenAt = at;
      heardAt = at;
    },
    stop
  };
}
