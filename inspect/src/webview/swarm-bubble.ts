import type { Box } from './swarm-run.svelte';

export type Spot = { x: number; y: number };
export type Size = { width: number; height: number };

const GAP = 28;
const NOTE_PX = { width: 230, height: 84 };
const NOTE_SCALE = 0.72;

export const bubbleSize = (zoom: number): Size => ({ width: (NOTE_PX.width * NOTE_SCALE) / zoom, height: (NOTE_PX.height * NOTE_SCALE) / zoom });

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const centreOf = (box: Box): Spot => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

export type Placement = { anchor: Spot; size: Size; card: Box; taken: Box[] };

export function placeBubble({ anchor, size, card, taken }: Placement): Box {
  const right = card.x + card.width;
  const below = card.y + card.height;
  const alongY = clamp(anchor.y - size.height / 2, card.y, below - size.height);
  const alongX = clamp(anchor.x - size.width / 2, card.x, right - size.width);
  const candidates: Box[] = [
    { x: right + GAP, y: alongY, ...size },
    { x: card.x - GAP - size.width, y: alongY, ...size },
    { x: alongX, y: card.y - GAP - size.height, ...size },
    { x: alongX, y: below + GAP, ...size }
  ];
  const free = candidates.filter((one) => !taken.some((other) => overlaps(one, other))).sort((a, b) => distance(centreOf(a), anchor) - distance(centreOf(b), anchor));

  return free[0] ?? candidates[0];
}
