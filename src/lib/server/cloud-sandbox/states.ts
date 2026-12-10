export enum SandboxState {
  Creating = 'creating',
  Installing = 'installing',
  Starting = 'starting',
  Running = 'running',
  Warning = 'warning',
  Stopping = 'stopping',
  Stopped = 'stopped',
  Failed = 'failed',
  Deleted = 'deleted'
}

const { Creating, Installing, Starting, Running, Warning, Stopping, Stopped, Failed, Deleted } = SandboxState;

const MOVES: Record<SandboxState, readonly SandboxState[]> = {
  [Creating]: [Installing, Failed, Stopping, Stopped],
  [Installing]: [Starting, Running, Failed, Stopping, Stopped],
  [Starting]: [Running, Failed, Stopping, Stopped],
  [Running]: [Warning, Stopping, Failed, Stopped],
  [Warning]: [Running, Stopping, Failed, Stopped],
  [Stopping]: [Stopped, Failed],
  [Stopped]: [Creating, Starting, Deleted],
  [Failed]: [Creating, Deleted],
  [Deleted]: [Creating]
};

const LIVE: ReadonlySet<SandboxState> = new Set([Creating, Installing, Starting, Running, Warning, Stopping]);

export const canMove = (from: SandboxState, to: SandboxState): boolean => MOVES[from].includes(to);

export const isLive = (state: SandboxState): boolean => LIVE.has(state);

export const statesFrom = (to: SandboxState): SandboxState[] => Object.values(SandboxState).filter((from) => canMove(from, to));
