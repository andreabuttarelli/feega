import { Kind, segmentsOf } from '../route-match';
import { HOLE } from './refs';

const parts = (path: string): string[] => path.split('/').filter(Boolean);

function score(route: string, path: string[]): number | null {
  const segments = segmentsOf(route);
  let points = 0;

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const part = path[i];
    if (segment.kind === Kind.CatchAll || segment.kind === Kind.OptionalCatchAll) {
      return part !== undefined || segment.kind === Kind.OptionalCatchAll ? points : null;
    }
    if (part === undefined) {
      return segment.kind === Kind.Optional ? points : null;
    }
    if (segment.kind === Kind.Static) {
      if (part !== segment.name) {
        return null;
      }
      points += 2;
    }
  }

  return path.length === segments.length ? points : null;
}

export function resolve(routes: string[], path: string): string | null {
  const target = parts(path);
  if (target.every((part) => part === HOLE)) {
    return target.length === 0 ? routes.find((route) => route === '/') ?? null : null;
  }
  let best: { route: string; points: number } | null = null;

  for (const route of routes) {
    const points = score(route, target);
    if (points !== null && (best === null || points > best.points)) {
      best = { route, points };
    }
  }

  return best?.route ?? null;
}
