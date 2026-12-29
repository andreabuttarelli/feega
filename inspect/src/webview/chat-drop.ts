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

export function ghostStyle(side: ChatSide, dockPx: number, barPx = 0): string {
  const width = `min(${dockPx}px, var(--cl-chat-max))`;
  const left = side === ChatSide.Left ? 'var(--rail-gap)' : `calc(100% - var(--sh-gap) - ${width})`;

  const top = barPx > 0 ? `${barPx}px` : 'var(--sh-gap)';

  return `left: ${left}; top: ${top}; width: ${width}; height: calc(100% - ${top} - var(--sh-gap))`;
}

export const LIFT_PX = 4;

export const NOT_DRAG = 'button:not([data-chat-agent]), a, input, textarea, select, [role="button"]';
