import type { Point, Rect } from './flows';

export const ROUTE_MARGIN = 40;
export const OBSTACLE_HEAD = 100;

const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

const straight = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - b.y) === (b.y - a.y) * (c.x - b.x);

function simplify(points: Point[]): Point[] {
  const kept: Point[] = [];

  for (const point of points) {
    if (kept.length > 0 && same(kept[kept.length - 1], point)) {
      continue;
    }
    while (kept.length >= 2 && straight(kept[kept.length - 2], kept[kept.length - 1], point)) {
      kept.pop();
    }
    kept.push(point);
  }

  return kept;
}

const length = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

const toward = (from: Point, to: Point, by: number): Point => {
  const span = length(from, to);

  return { x: from.x + ((to.x - from.x) * by) / span, y: from.y + ((to.y - from.y) * by) / span };
};

const lineTo = (from: Point, to: Point) => (from.y === to.y ? `H ${to.x}` : from.x === to.x ? `V ${to.y}` : `L ${to.x} ${to.y}`);

export function roundedPath(points: Point[], radius: number): string {
  const path = simplify(points);
  const parts = [`M ${path[0].x} ${path[0].y}`];

  for (let i = 1; i < path.length - 1; i++) {
    const [before, corner, after] = [path[i - 1], path[i], path[i + 1]];
    const r = Math.min(radius, length(before, corner) / 2, length(corner, after) / 2);
    const enter = toward(corner, before, r);
    const leave = toward(corner, after, r);
    parts.push(`${lineTo(before, enter)} Q ${corner.x} ${corner.y} ${leave.x} ${leave.y}`);
  }
  parts.push(lineTo(path[path.length - 2], path[path.length - 1]));

  return parts.join(' ');
}

const inside = (y: number, card: Rect, margin: number) => y > card.y - margin && y < card.y + card.h + margin;

export function clearRow(cards: Rect[], wanted: number, margin: number): number {
  const free = (y: number) => !cards.some((card) => inside(y, card, margin));
  if (free(wanted)) {
    return wanted;
  }
  const edges = cards.flatMap((card) => [card.y - margin, card.y + card.h + margin]).filter(free);

  return edges.reduce((best, y) => (Math.abs(y - wanted) < Math.abs(best - wanted) ? y : best), edges[0] ?? wanted);
}
