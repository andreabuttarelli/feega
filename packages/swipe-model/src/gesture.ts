import { Decision } from './kind-rules';

export const DRAG_COMMIT_PX = 140;
export const WHEEL_COMMIT_PX = 260;
export const WHEEL_IDLE_MS = 180;
const AXIS_DOMINANCE = 1.5;
const RESISTANCE = 0.55;

export type Pull = { x: number; y: number; decision: Decision | null; progress: number };

enum Axis {
  Right = 'right',
  Left = 'left',
  Up = 'up',
  Down = 'down'
}

const AXIS_DECISION: Record<Axis, Decision> = {
  [Axis.Right]: Decision.Yes,
  [Axis.Left]: Decision.No,
  [Axis.Up]: Decision.Change,
  [Axis.Down]: Decision.Later
};

function axisOf(dx: number, dy: number): Axis | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax >= ay * AXIS_DOMINANCE) {
    return dx > 0 ? Axis.Right : Axis.Left;
  }
  if (ay >= ax * AXIS_DOMINANCE) {
    return dy > 0 ? Axis.Down : Axis.Up;
  }

  return null;
}

const reachOf = (dx: number, dy: number): number => Math.max(Math.abs(dx), Math.abs(dy));

export function pullOf(dx: number, dy: number): Pull {
  const axis = axisOf(dx, dy);
  const reach = reachOf(dx, dy);

  return {
    x: dx * RESISTANCE,
    y: dy * RESISTANCE,
    decision: axis && reach >= DRAG_COMMIT_PX ? AXIS_DECISION[axis] : null,
    progress: Math.min(reach / DRAG_COMMIT_PX, 1)
  };
}

export const decisionOfRelease = (dx: number, dy: number): Decision | null => pullOf(dx, dy).decision;

const KEY_DECISION: Record<string, Decision> = {
  ArrowRight: Decision.Yes,
  ArrowLeft: Decision.No,
  ArrowUp: Decision.Change,
  ArrowDown: Decision.Later
};

export enum KeyAct {
  Undo = 'undo',
  Confirm = 'confirm',
  Cancel = 'cancel'
}

export type KeyPress = { key: string; meta: boolean; ctrl: boolean; alt: boolean; editing: boolean };

export function actOfKey(press: KeyPress): Decision | KeyAct | null {
  if (press.editing || press.alt) {
    return null;
  }
  if (press.key.toLowerCase() === 'z') {
    return KeyAct.Undo;
  }
  if (press.meta || press.ctrl) {
    return null;
  }
  if (press.key === 'Enter') {
    return KeyAct.Confirm;
  }
  if (press.key === 'Escape') {
    return KeyAct.Cancel;
  }

  return KEY_DECISION[press.key] ?? null;
}

export type Wheel = { dx: number; dy: number; at: number };

export const WHEEL_START: Wheel = { dx: 0, dy: 0, at: Number.NEGATIVE_INFINITY };

export function wheelStep(wheel: Wheel, deltaX: number, deltaY: number, at: number): { wheel: Wheel; decision: Decision | null } {
  const quiet = at - wheel.at > WHEEL_IDLE_MS;
  const dx = (quiet ? 0 : wheel.dx) - deltaX;
  const dy = (quiet ? 0 : wheel.dy) - deltaY;
  const axis = axisOf(dx, dy);
  if (axis && reachOf(dx, dy) >= WHEEL_COMMIT_PX) {
    return { wheel: { dx: 0, dy: 0, at }, decision: AXIS_DECISION[axis] };
  }

  return { wheel: { dx, dy, at }, decision: null };
}
