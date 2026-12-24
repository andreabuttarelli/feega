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
