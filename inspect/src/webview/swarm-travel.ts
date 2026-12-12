import type { Point } from './swarm-engine';
import type { Box } from './swarm-run.svelte';

export const FLIGHT_MIN_MS = 800;
export const FLIGHT_MAX_MS = 1200;
const PIXELS_PER_MS = 4;
const BRIDGE_STEPS = 24;
const BRIDGE_REACH_RATIO = 0.4;

export const flightMs = (distance: number): number => Math.min(FLIGHT_MAX_MS, Math.max(FLIGHT_MIN_MS, FLIGHT_MIN_MS + distance / PIXELS_PER_MS - 200));

export const lengthOf = (path: Point[]): number => path.slice(1).reduce((sum, point, i) => sum + Math.hypot(point.x - path[i].x, point.y - path[i].y), 0);

export function pointAlong(path: Point[], t: number): Point {
  const goal = lengthOf(path) * Math.min(1, Math.max(0, t));
  let walked = 0;
  for (let i = 1; i < path.length; i++) {
    const leg = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    if (walked + leg >= goal && leg > 0) {
      const k = (goal - walked) / leg;

      return { x: path[i - 1].x + (path[i].x - path[i - 1].x) * k, y: path[i - 1].y + (path[i].y - path[i - 1].y) * k };
    }
    walked += leg;
  }

  return path.at(-1)!;
}

export function bridgeBetween(from: Box, to: Box): Point[] {
  const rightward = to.x >= from.x;
  const start = { x: rightward ? from.x + from.width : from.x, y: from.y + from.height / 3 };
  const end = { x: rightward ? to.x : to.x + to.width, y: to.y + to.height / 3 };
  const reach = Math.abs(end.x - start.x) * BRIDGE_REACH_RATIO * (rightward ? 1 : -1);
  const c1 = { x: start.x + reach, y: start.y };
  const c2 = { x: end.x - reach, y: end.y };

  return Array.from({ length: BRIDGE_STEPS + 1 }, (_, i) => {
    const t = i / BRIDGE_STEPS;
    const u = 1 - t;

    return { x: u ** 3 * start.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * end.x, y: u ** 3 * start.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t ** 3 * end.y };
  });
}

export const crumbsOf = (routes: string[]): string[] => routes.filter((route, i) => i === 0 || route !== routes[i - 1]);
