import { Verdict } from '../transport/types';

export const DRAG_COMMIT_PX = 90;

export function verdictOfDrag(dx: number, dy: number): Verdict | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_COMMIT_PX) {
    return null;
  }

  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? Verdict.Accept : Verdict.Discard;
  }

  return dy < 0 ? Verdict.Tweak : Verdict.Another;
}
