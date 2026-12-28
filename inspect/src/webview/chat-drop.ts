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

export type Spot = { side: ChatSide } | { rect: { x: number; y: number; w: number; h: number } };

export function ghostStyle(spot: Spot, dockPx: number): string {
  if ('rect' in spot) {
    const { x, y, w, h } = spot.rect;

    return `left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px`;
  }

  const width = `min(${dockPx}px, var(--cl-chat-max))`;
  const left = spot.side === ChatSide.Left ? 'var(--rail-gap)' : `calc(100% - var(--sh-gap) - ${width})`;

  return `left: ${left}; top: var(--sh-gap); width: ${width}; height: calc(100% - 2 * var(--sh-gap))`;
}
