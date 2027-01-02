import type { Box } from './model';

export enum Side {
  N = 'n',
  E = 'e',
  S = 's',
  W = 'w'
}

export enum Route {
  Elbow = 'elbow',
  Straight = 'straight'
}

export type Point = { x: number; y: number };

export type ConnectorEnd = { item: string | null; side: Side | null; x: number; y: number };

export type ConnectorContent = { from: ConnectorEnd; to: ConnectorEnd; route: Route; label: string; startArrow: boolean; endArrow: boolean };

export type Boxes = Readonly<Record<string, Box>>;

export type ConnectorPath = { d: string; box: Box; labelAt: Point };

export const MAX_CONNECTOR_LABEL = 120;

const SIDES = new Set<string>(Object.values(Side));
const ROUTES = new Set<string>(Object.values(Route));
const MAX_ITEM_ID = 64;
const CORNER_RADIUS = 14;
const EPSILON = 0.01;

type Axis = 'h' | 'v';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const round = (value: number): number => Math.round(value * 100) / 100;

const p = (point: Point): string => `${round(point.x)} ${round(point.y)}`;

const SIDE_POINT: Record<Side, (box: Box) => Point> = {
  [Side.N]: (box) => ({ x: box.x + box.w / 2, y: box.y }),
  [Side.E]: (box) => ({ x: box.x + box.w, y: box.y + box.h / 2 }),
  [Side.S]: (box) => ({ x: box.x + box.w / 2, y: box.y + box.h }),
  [Side.W]: (box) => ({ x: box.x, y: box.y + box.h / 2 })
};

function endOf(raw: unknown): ConnectorEnd | null {
  if (!isRecord(raw)) {
    return null;
  }
  const item = raw.item === undefined || raw.item === null ? null : typeof raw.item === 'string' ? raw.item.slice(0, MAX_ITEM_ID) : null;
  if (raw.item !== undefined && raw.item !== null && typeof raw.item !== 'string') {
    return null;
  }
  const side = raw.side === undefined || raw.side === null ? null : typeof raw.side === 'string' && SIDES.has(raw.side) ? (raw.side as Side) : null;
  if (raw.side !== undefined && raw.side !== null && !(typeof raw.side === 'string' && SIDES.has(raw.side))) {
    return null;
  }
  const x = raw.x === undefined ? 0 : raw.x;
  const y = raw.y === undefined ? 0 : raw.y;
  if (!finite(x) || !finite(y)) {
    return null;
  }

  return { item, side, x, y };
}

export function parseConnector(content: string): ConnectorContent | null {
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    return null;
  }
  if (!isRecord(raw)) {
    return null;
  }
  const from = endOf(raw.from);
  const to = endOf(raw.to);
  if (!from || !to) {
    return null;
  }
  const route = raw.route === undefined ? Route.Elbow : raw.route;
  if (typeof route !== 'string' || !ROUTES.has(route)) {
    return null;
  }
  if (raw.startArrow !== undefined && typeof raw.startArrow !== 'boolean') {
    return null;
  }
  if (raw.endArrow !== undefined && typeof raw.endArrow !== 'boolean') {
    return null;
  }
  if (raw.label !== undefined && typeof raw.label !== 'string') {
    return null;
  }
  const label = typeof raw.label === 'string' ? raw.label.slice(0, MAX_CONNECTOR_LABEL) : '';

  return { from, to, route: route as Route, label, startArrow: raw.startArrow === true, endArrow: raw.endArrow === true };
}

export function serializeConnector(content: ConnectorContent): string {
  const ordered = { from: content.from, to: content.to, route: content.route, label: content.label, startArrow: content.startArrow, endArrow: content.endArrow };

  return `${JSON.stringify(ordered, null, 2)}\n`;
}

export function blankConnector(): ConnectorContent {
  return { from: { item: null, side: null, x: 0, y: 0 }, to: { item: null, side: null, x: 240, y: 0 }, route: Route.Elbow, label: '', startArrow: false, endArrow: false };
}

const SIDE_ENDS: Record<Side, [Point, Point]> = {
  [Side.N]: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
  [Side.E]: [{ x: 1, y: 0 }, { x: 1, y: 1 }],
  [Side.S]: [{ x: 0, y: 1 }, { x: 1, y: 1 }],
  [Side.W]: [{ x: 0, y: 0 }, { x: 0, y: 1 }]
};

const segmentDistance = (a: Point, b: Point, point: Point): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length));
  const closest = { x: a.x + dx * t, y: a.y + dy * t };

  return Math.hypot(point.x - closest.x, point.y - closest.y);
};

export function nearestSide(box: Box, point: Point): Side {
  const sides = Object.keys(SIDE_ENDS) as Side[];
  const scored = sides.map((side) => {
    const [start, end] = SIDE_ENDS[side];
    const a = { x: box.x + start.x * box.w, y: box.y + start.y * box.h };
    const b = { x: box.x + end.x * box.w, y: box.y + end.y * box.h };

    return [side, segmentDistance(a, b, point)] as const;
  });

  return scored.reduce((best, one) => (one[1] < best[1] ? one : best))[0];
}

const boxOf = (end: ConnectorEnd, boxes: Boxes): Box | undefined => (end.item === null ? undefined : boxes[end.item]);

const sidePoint = (box: Box, side: Side): Point => SIDE_POINT[side](box);

export function endPoint(end: ConnectorEnd, boxes: Boxes): Point {
  const box = boxOf(end, boxes);
  if (!box) {
    return { x: end.x, y: end.y };
  }
  const side = end.side ?? nearestSide(box, { x: end.x, y: end.y });

  return sidePoint(box, side);
}

const refPoint = (end: ConnectorEnd, boxes: Boxes): Point => {
  const box = boxOf(end, boxes);

  return box ? { x: box.x + box.w / 2, y: box.y + box.h / 2 } : { x: end.x, y: end.y };
};

const resolveSide = (end: ConnectorEnd, boxes: Boxes, other: ConnectorEnd): Side | null => {
  if (end.side !== null) {
    return end.side;
  }
  const box = boxOf(end, boxes);

  return box ? nearestSide(box, refPoint(other, boxes)) : null;
};

const axisOf = (side: Side | null, delta: Point): Axis => {
  if (side === Side.E || side === Side.W) {
    return 'h';
  }
  if (side === Side.N || side === Side.S) {
    return 'v';
  }

  return Math.abs(delta.x) >= Math.abs(delta.y) ? 'h' : 'v';
};

const same = (a: Point, b: Point): boolean => Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON;

function simplify(points: Point[]): Point[] {
  const distinct: Point[] = [];
  for (const point of points) {
    if (distinct.length === 0 || !same(distinct[distinct.length - 1], point)) {
      distinct.push(point);
    }
  }
  const out: Point[] = [];
  for (let i = 0; i < distinct.length; i++) {
    if (i > 0 && i < distinct.length - 1) {
      const prev = out[out.length - 1];
      const next = distinct[i + 1];
      if (Math.abs((prev.x - distinct[i].x) * (next.y - distinct[i].y) - (prev.y - distinct[i].y) * (next.x - distinct[i].x)) < EPSILON) {
        continue;
      }
    }
    out.push(distinct[i]);
  }

  return out;
}

function elbowPoints(p1: Point, p2: Point, startSide: Side | null, endSide: Side | null): Point[] {
  const delta = { x: p2.x - p1.x, y: p2.y - p1.y };
  const startAxis = axisOf(startSide, delta);
  const endAxis = axisOf(endSide, delta);
  if (startAxis === 'h' && endAxis === 'h') {
    if (Math.abs(p1.y - p2.y) < EPSILON) {
      return [p1, p2];
    }
    const midX = (p1.x + p2.x) / 2;

    return [p1, { x: midX, y: p1.y }, { x: midX, y: p2.y }, p2];
  }
  if (startAxis === 'v' && endAxis === 'v') {
    if (Math.abs(p1.x - p2.x) < EPSILON) {
      return [p1, p2];
    }
    const midY = (p1.y + p2.y) / 2;

    return [p1, { x: p1.x, y: midY }, { x: p2.x, y: midY }, p2];
  }
  if (startAxis === 'h') {
    return [p1, { x: p2.x, y: p1.y }, p2];
  }

  return [p1, { x: p1.x, y: p2.y }, p2];
}

const distance = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);

const toward = (from: Point, to: Point, length: number): Point => {
  const full = distance(from, to);
  if (full < EPSILON) {
    return from;
  }
  const ratio = length / full;

  return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
};

function roundedPath(points: Point[]): string {
  if (points.length === 0) {
    return '';
  }
  let d = `M${p(points[0])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const corner = points[i];
    const next = points[i + 1];
    const radius = Math.min(CORNER_RADIUS, distance(corner, prev) / 2, distance(corner, next) / 2);
    if (radius <= EPSILON) {
      d += ` L${p(corner)}`;
      continue;
    }
    const before = toward(corner, prev, radius);
    const after = toward(corner, next, radius);
    d += ` L${p(before)} Q${p(corner)} ${p(after)}`;
  }
  d += ` L${p(points[points.length - 1])}`;

  return d;
}

function boundsOf(points: Point[]): Box {
  const xs = points.map((one) => one.x);
  const ys = points.map((one) => one.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);

  return { x: round(x), y: round(y), w: round(Math.max(...xs) - x), h: round(Math.max(...ys) - y) };
}

function middleOf(points: Point[]): Point {
  const lengths = points.slice(1).map((one, at) => distance(points[at], one));
  let left = lengths.reduce((sum, one) => sum + one, 0) / 2;
  for (let i = 0; i < lengths.length; i++) {
    if (lengths[i] >= left) {
      const ratio = lengths[i] < EPSILON ? 0 : left / lengths[i];
      const a = points[i];
      const b = points[i + 1];

      return { x: round(a.x + (b.x - a.x) * ratio), y: round(a.y + (b.y - a.y) * ratio) };
    }
    left -= lengths[i];
  }

  return points[points.length - 1];
}

export function connectorPath(content: ConnectorContent, boxes: Boxes): ConnectorPath {
  const startSide = resolveSide(content.from, boxes, content.to);
  const endSide = resolveSide(content.to, boxes, content.from);
  const p1 = endPoint({ ...content.from, side: startSide }, boxes);
  const p2 = endPoint({ ...content.to, side: endSide }, boxes);
  const points = content.route === Route.Straight ? [p1, p2] : simplify(elbowPoints(p1, p2, startSide, endSide));

  return { d: roundedPath(points), box: boundsOf(points), labelAt: middleOf(points) };
}
