import type { PageRoute } from '../host/page-route';
import { matchRoute } from '../route-match';
import type { CanvasFrame } from './canvas-layout';
import { Size } from './sizes';

export type FlowEdge = { from: string; to: string };

export type Point = { x: number; y: number };

export type Arrow = { key: string; from: Point; to: Point; d: string; head: string };

export const ARROW_HEAD = 18;
const HEAD_HALF_WIDTH_RATIO = 0.4;
const MIN_REACH = 80;
const CARD_SIZE = Size.Desktop;

const targetOf = (pages: PageRoute[], path: string): string | null => {
  const exact = pages.find((page) => page.route === path);
  if (exact) {
    return exact.route;
  }

  return pages.find((page) => page.dynamic && matchRoute(page.route, path))?.route ?? null;
};

export function edgesOf(pages: PageRoute[]): FlowEdge[] {
  const edges = new Map<string, FlowEdge>();

  for (const page of pages) {
    for (const link of page.links ?? []) {
      const to = targetOf(pages, link);
      if (to !== null && to !== page.route) {
        edges.set(`${page.route}>${to}`, { from: page.route, to });
      }
    }
  }

  return [...edges.values()];
}

type Side = { point: Point; out: Point };

const sidesOf = (a: CanvasFrame, b: CanvasFrame): { from: Side; to: Side } => {
  const mid = (f: CanvasFrame) => ({ x: f.x + f.width / 2, y: f.y + f.height / 2 });
  const right = (f: CanvasFrame): Side => ({ point: { x: f.x + f.width, y: mid(f).y }, out: { x: 1, y: 0 } });
  const left = (f: CanvasFrame): Side => ({ point: { x: f.x, y: mid(f).y }, out: { x: -1, y: 0 } });
  const bottom = (f: CanvasFrame): Side => ({ point: { x: mid(f).x, y: f.y + f.height }, out: { x: 0, y: 1 } });
  const top = (f: CanvasFrame): Side => ({ point: { x: mid(f).x, y: f.y }, out: { x: 0, y: -1 } });

  if (b.x >= a.x + a.width) {
    return { from: right(a), to: left(b) };
  }
  if (b.x + b.width <= a.x) {
    return { from: left(a), to: right(b) };
  }

  return b.y >= a.y ? { from: bottom(a), to: top(b) } : { from: top(a), to: bottom(b) };
};

const along = (p: Point, dir: Point, by: number): Point => ({ x: p.x + dir.x * by, y: p.y + dir.y * by });

function headOf(tip: Point, travel: Point, size: number): string {
  const base = along(tip, travel, -size);
  const side = { x: -travel.y, y: travel.x };
  const a = along(base, side, size * HEAD_HALF_WIDTH_RATIO);
  const b = along(base, side, -size * HEAD_HALF_WIDTH_RATIO);

  return `M ${tip.x} ${tip.y} L ${a.x} ${a.y} L ${b.x} ${b.y} Z`;
}

export function arrowsOf(edges: FlowEdge[], frames: CanvasFrame[], scale: number): Arrow[] {
  const cards = new Map(frames.filter((f) => f.size === CARD_SIZE).map((f) => [f.route, f]));
  const arrows: Arrow[] = [];

  for (const { from, to } of edges) {
    const a = cards.get(from);
    const b = cards.get(to);
    if (!a || !b) {
      continue;
    }
    const sides = sidesOf(a, b);
    const reach = Math.max(MIN_REACH, Math.hypot(sides.to.point.x - sides.from.point.x, sides.to.point.y - sides.from.point.y) / 2);
    const c1 = along(sides.from.point, sides.from.out, reach);
    const c2 = along(sides.to.point, sides.to.out, reach);
    const { point: start } = sides.from;
    const { point: end } = sides.to;
    const travel = { x: -sides.to.out.x, y: -sides.to.out.y };

    arrows.push({ key: `${from}>${to}`, from: start, to: end, d: `M ${start.x} ${start.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${end.x} ${end.y}`, head: headOf(end, travel, ARROW_HEAD / scale) });
  }

  return arrows;
}
