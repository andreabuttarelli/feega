import type { MapEdge } from './types';

export type Lit = { nodes: Set<string>; strong: Set<string>; weak: Set<string> };

export function litFrom(start: string, edges: MapEdge[]): Lit {
  const nodes = new Set([start]);
  const strong = new Set<string>();
  let layer = [start];

  while (layer.length > 0) {
    const next: string[] = [];
    for (const edge of edges.filter((one) => layer.includes(one.from) && !nodes.has(one.to))) {
      if (nodes.has(edge.to)) {
        continue;
      }
      strong.add(edge.id);
      nodes.add(edge.to);
      next.push(edge.to);
    }
    layer = next;
  }
  const weak = new Set(edges.filter((edge) => nodes.has(edge.from) && nodes.has(edge.to) && !strong.has(edge.id)).map((edge) => edge.id));

  return { nodes, strong, weak };
}

export function litAlong(path: string[], edges: MapEdge[]): Lit {
  const nodes = new Set<string>();
  const strong = new Set<string>();
  if (path.length === 0) {
    return { nodes, strong, weak: new Set() };
  }
  nodes.add(path[0]);
  const door = edges.find((edge) => edge.from.startsWith('in:') && edge.to === path[0]);
  if (door) {
    nodes.add(door.from);
    strong.add(door.id);
  }
  let last = path[0];
  for (const route of path.slice(1)) {
    const edge = edges.find((one) => one.from === last && one.to === route);
    if (!edge) {
      break;
    }
    strong.add(edge.id);
    nodes.add(route);
    last = route;
  }

  return { nodes, strong, weak: new Set() };
}
