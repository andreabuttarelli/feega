import type { LayerNode, Pick, Source } from '../messages';

export type LayerFlag = 'hidden' | 'locked';

export type SavedLayers = Record<string, Record<LayerFlag, string[]>>;

type RouteLayers = Record<LayerFlag, Set<string>>;

const HIDDEN_DISPLAY = 'none';

export const hiddenHere = (node: { display: string }): boolean => node.display === HIDDEN_DISPLAY;

const keyOf = (s: Source) => `${s.file}:${s.line}:${s.col}`;

const nodeAt = (nodes: LayerNode[], key: string): LayerNode | null => {
  for (const node of nodes) {
    const found = node.source && keyOf(node.source) === key ? node : nodeAt(node.children, key);
    if (found) {
      return found;
    }
  }

  return null;
};

export function hiddenAfterToggle(nodes: LayerNode[], source: string, flagged: boolean): boolean {
  const node = nodeAt(nodes, source);

  return node ? !hiddenHere(node) : !flagged;
}

export function passThrough(pick: Pick, locked: Set<string>): Source | null {
  const chain = [pick.source, ...[...pick.ancestors].reverse().map((a) => a.source)];
  return chain.find((s) => !locked.has(keyOf(s))) ?? null;
}

export function layerState(saved: SavedLayers) {
  const routes = new Map<string, RouteLayers>(Object.entries(saved).map(([route, flags]) => [route, { hidden: new Set(flags.hidden), locked: new Set(flags.locked) }]));

  const of = (route: string): RouteLayers => {
    if (!routes.has(route)) {
      routes.set(route, { hidden: new Set(), locked: new Set() });
    }
    return routes.get(route)!;
  };

  return {
    of,
    toggle(flag: LayerFlag, route: string, source: string): boolean {
      const set = of(route)[flag];
      const on = !set.has(source);
      if (on) {
        set.add(source);
      } else {
        set.delete(source);
      }
      return on;
    },
    set(flag: LayerFlag, route: string, source: string, on: boolean) {
      const set = of(route)[flag];
      on ? set.add(source) : set.delete(source);
    },
    saved: (): SavedLayers => Object.fromEntries([...routes].map(([route, flags]) => [route, { hidden: [...flags.hidden], locked: [...flags.locked] }]))
  };
}
