import { ChatSide } from '../view-places';

const EDGE_SHARE = 0.2;
const EDGE_MAX_PX = 200;

export function dropSide(x: number, box: { x: number; w: number }): ChatSide | null {
  const zone = Math.min(box.w * EDGE_SHARE, EDGE_MAX_PX);
  if (x < box.x + zone) {
    return ChatSide.Left;
  }

  return x > box.x + box.w - zone ? ChatSide.Right : null;
}
