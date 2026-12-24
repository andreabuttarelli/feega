import type { MapEdge } from './types';

export type Lit = { nodes: Set<string>; edges: Set<string> };

export function litFrom(start: string, edges: MapEdge[]): Lit {
  const nodes = new Set([start]);
  const lit = new Set<string>();
  let layer = [start];

  while (layer.length > 0) {
    const next: string[] = [];
    for (const edge of edges.filter((one) => layer.includes(one.from))) {
      lit.add(edge.id);
      if (!nodes.has(edge.to)) {
        nodes.add(edge.to);
        next.push(edge.to);
      }
    }
    layer = next;
  }

  return { nodes, edges: lit };
}
