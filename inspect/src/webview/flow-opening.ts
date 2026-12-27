import type { Placement } from '../flow-map/types';
import type { CanvasView, Viewport } from './canvas-view';

export const HEADING_TOP = 28;
export const HEADING_PAD = 16;
export const OPEN_MARGIN = 60;
const MENU_OPEN_MIN_SCALE = 0.7;
const OPEN_DROP = 30;

export function openingView(placements: Placement[], viewport: Viewport): CanvasView | null {
  const first = placements.filter((one) => !one.id.startsWith('in:')).sort((a, b) => a.box.x - b.box.x || a.box.y - b.box.y)[0];
  if (!first) {
    return null;
  }
  const left = Math.min(...placements.map((one) => one.box.x));
  const span = first.box.x + first.box.w - left + 2 * OPEN_MARGIN;
  const wide = Math.min(1, viewport.w / Math.max(span, 1));
  const withMenu = wide >= MENU_OPEN_MIN_SCALE;
  const scale = withMenu ? wide : 1;
  const y = OPEN_MARGIN - first.box.y * scale + OPEN_DROP;

  return { scale, x: OPEN_MARGIN - (withMenu ? left : first.box.x) * scale, y: Math.max(y, HEADING_PAD - HEADING_TOP * scale) };
}
