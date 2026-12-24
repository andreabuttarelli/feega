export const HOLD_MS = 300;
export const MOVE_PX = 8;

export enum Phase {
  Idle = 'idle',
  Waiting = 'waiting',
  Faded = 'faded',
  Scrolling = 'scrolling'
}

export enum Press {
  Down = 'down',
  Move = 'move',
  Timer = 'timer',
  Up = 'up'
}

type Step = { press: Press; dx?: number; dy?: number };

const isScroll = (dx: number, dy: number) => Math.hypot(dx, dy) > MOVE_PX && Math.abs(dy) > Math.abs(dx);

const NEXT: Record<Press, (phase: Phase, step: Step) => Phase> = {
  [Press.Down]: () => Phase.Waiting,
  [Press.Move]: (phase, { dx = 0, dy = 0 }) => (phase === Phase.Waiting && isScroll(dx, dy) ? Phase.Scrolling : phase),
  [Press.Timer]: (phase) => (phase === Phase.Waiting ? Phase.Faded : phase),
  [Press.Up]: () => Phase.Idle
};

export const stepHold = (phase: Phase, step: Step) => NEXT[step.press](phase, step);
