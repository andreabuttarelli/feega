import { isPurplish, paletteOf } from '../../../../packages/swipe-model/src';
import { FACE_COLORS, FEEGO_COLOR } from '../../../../packages/faces/src';
import type { Look } from '../../../../packages/faces/src';

const paletteAt = (color: number): string[] => paletteOf(FACE_COLORS[color].ramp);

export function paletteFor(look: Look): string[] {
  const own = paletteAt(look.color);

  return own.some(isPurplish) ? paletteAt(FEEGO_COLOR) : own;
}
