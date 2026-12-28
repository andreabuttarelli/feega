import { FACE_COLORS } from './face-colors';
import { isPurplish, paletteOf } from './field';
import { actOfKey, KeyAct, type KeyPress } from './gesture';
import { Decision } from './kind-rules';

export const TINT_FULL_PX = 130;
export const TINT_MAX = 0.5;

export enum StageAct {
  HoldNow = 'hold-now',
  Details = 'details',
  Close = 'close',
  Confirm = 'confirm'
}

export function tintOfDrag(x: number): { yes: number; no: number } {
  const reach = (distance: number) => Math.min(Math.max(distance / TINT_FULL_PX, 0), 1) * TINT_MAX;

  return { yes: reach(x), no: reach(-x) };
}

const HASH_STEP = 31;

const CALM_RAMPS = FACE_COLORS.map((color) => paletteOf(color.ramp)).filter((colors) => !colors.some(isPurplish));

export function projectPalette(project: string): string[] {
  const hash = [...project].reduce((sum, char) => (sum * HASH_STEP + char.charCodeAt(0)) >>> 0, 0);

  return CALM_RAMPS[hash % CALM_RAMPS.length];
}

export function stageAct(press: KeyPress, { asking }: { asking: boolean }): Decision | KeyAct.Undo | StageAct | null {
  const plain = !press.editing && !press.alt && !press.meta && !press.ctrl;
  if (plain && press.key === ' ') {
    return StageAct.HoldNow;
  }

  const act = actOfKey(press);
  if (act === KeyAct.Confirm) {
    return asking ? StageAct.Confirm : StageAct.Details;
  }
  if (act === KeyAct.Cancel) {
    return StageAct.Close;
  }

  return act;
}
