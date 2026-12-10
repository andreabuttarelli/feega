export type SankeyNodeInput = { id: string; column: number; count: number };
export type SankeyLinkInput = { source: string; target: string; value: number };
export type SankeySize = { width: number; height: number; nodeWidth: number; gap: number; minHeight: number };

export type PlacedNode = SankeyNodeInput & { x: number; y: number; width: number; height: number };
export type PlacedLink = SankeyLinkInput & { sourceY: number; targetY: number; thickness: number; path: string };

const MIDPOINT = 2;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function scaleOf(nodes: SankeyNodeInput[], size: SankeySize) {
  const columns = Map.groupBy(nodes, (node) => node.column);
  const scales = [...columns.values()].map((members) => (size.height - size.gap * (members.length - 1)) / sum(members.map((node) => node.count)));

  return Math.min(...scales);
}

function placeNodes(nodes: SankeyNodeInput[], size: SankeySize): PlacedNode[] {
  const scale = scaleOf(nodes, size);
  const columnIds = [...new Set(nodes.map((node) => node.column))].sort((a, b) => a - b);
  const span = columnIds.length > 1 ? (size.width - size.nodeWidth) / (columnIds.length - 1) : 0;
  const cursor = new Map<number, number>();

  return nodes.map((node) => {
    const y = cursor.get(node.column) ?? 0;
    const height = Math.max(size.minHeight, node.count * scale);

    cursor.set(node.column, y + height + size.gap);

    return { ...node, x: columnIds.indexOf(node.column) * span, y, width: size.nodeWidth, height };
  });
}

function ribbon(fromX: number, toX: number, sourceY: number, targetY: number, thickness: number) {
  const middle = (fromX + toX) / MIDPOINT;

  return [
    `M${fromX},${sourceY}`,
    `C${middle},${sourceY} ${middle},${targetY} ${toX},${targetY}`,
    `L${toX},${targetY + thickness}`,
    `C${middle},${targetY + thickness} ${middle},${sourceY + thickness} ${fromX},${sourceY + thickness}`,
    'Z'
  ].join(' ');
}

export function layoutSankey(nodes: SankeyNodeInput[], links: SankeyLinkInput[], size: SankeySize) {
  if (nodes.length === 0) {
    return { nodes: [] as PlacedNode[], links: [] as PlacedLink[] };
  }

  const placed = placeNodes(nodes, size);
  const byId = new Map(placed.map((node) => [node.id, node]));
  const scale = scaleOf(nodes, size);
  const outgoing = new Map<string, number>();
  const incoming = new Map<string, number>();

  const ordered = [...links].sort((a, b) => (byId.get(a.target)?.y ?? 0) - (byId.get(b.target)?.y ?? 0));
  const sourceOffsets = new Map<SankeyLinkInput, number>();

  for (const link of ordered) {
    const from = byId.get(link.source) as PlacedNode;
    const used = outgoing.get(link.source) ?? 0;

    sourceOffsets.set(link, from.y + used);
    outgoing.set(link.source, used + link.value * scale);
  }

  const bySource = [...links].sort((a, b) => (byId.get(a.source)?.y ?? 0) - (byId.get(b.source)?.y ?? 0) || (sourceOffsets.get(a) ?? 0) - (sourceOffsets.get(b) ?? 0));
  const targetOffsets = new Map<SankeyLinkInput, number>();

  for (const link of bySource) {
    const to = byId.get(link.target) as PlacedNode;
    const used = incoming.get(link.target) ?? 0;

    targetOffsets.set(link, to.y + used);
    incoming.set(link.target, used + link.value * scale);
  }

  return {
    nodes: placed,
    links: links.map((link): PlacedLink => {
      const from = byId.get(link.source) as PlacedNode;
      const to = byId.get(link.target) as PlacedNode;
      const thickness = link.value * scale;
      const sourceY = sourceOffsets.get(link) as number;
      const targetY = targetOffsets.get(link) as number;

      return { ...link, sourceY, targetY, thickness, path: ribbon(from.x + from.width, to.x, sourceY, targetY, thickness) };
    })
  };
}
