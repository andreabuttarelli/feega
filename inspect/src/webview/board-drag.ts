export enum Grip {
  Move = 'move',
  N = 'n',
  NE = 'ne',
  E = 'e',
  SE = 'se',
  S = 's',
  SW = 'sw',
  W = 'w',
  NW = 'nw'
}

export type Box = { x: number; y: number; w: number; h: number };

type Edges = { left: number; top: number; right: number; bottom: number };

export const MIN_SIZE = 24;

const EDGES: Record<Grip, Edges> = {
  [Grip.Move]: { left: 1, top: 1, right: 1, bottom: 1 },
  [Grip.N]: { left: 0, top: 1, right: 0, bottom: 0 },
  [Grip.NE]: { left: 0, top: 1, right: 1, bottom: 0 },
  [Grip.E]: { left: 0, top: 0, right: 1, bottom: 0 },
  [Grip.SE]: { left: 0, top: 0, right: 1, bottom: 1 },
  [Grip.S]: { left: 0, top: 0, right: 0, bottom: 1 },
  [Grip.SW]: { left: 1, top: 0, right: 0, bottom: 1 },
  [Grip.W]: { left: 1, top: 0, right: 0, bottom: 0 },
  [Grip.NW]: { left: 1, top: 1, right: 0, bottom: 0 }
};

export type Resize = Exclude<Grip, Grip.Move>;

export const GRIPS = Object.values(Grip).filter((grip): grip is Resize => grip !== Grip.Move);

const span = (start: number, end: number, startMoves: number): [number, number] => {
  if (end - start >= MIN_SIZE) {
    return [start, end - start];
  }

  return startMoves ? [end - MIN_SIZE, MIN_SIZE] : [start, MIN_SIZE];
};

export function dragged(box: Box, grip: Grip, dx: number, dy: number): Box {
  const edges = EDGES[grip];
  const [x, w] = span(box.x + edges.left * dx, box.x + box.w + edges.right * dx, edges.left);
  const [y, h] = span(box.y + edges.top * dy, box.y + box.h + edges.bottom * dy, edges.top);

  return { x, y, w, h };
}

const LEFT_EDGE = new Set<Grip>([Grip.NW, Grip.W, Grip.SW]);

const TOP_EDGE = new Set<Grip>([Grip.NW, Grip.N, Grip.NE]);

const WIDTH_ONLY = new Set<Grip>([Grip.E, Grip.W]);

const HEIGHT_ONLY = new Set<Grip>([Grip.N, Grip.S]);

export function draggedKeeping(box: Box, grip: Grip, dx: number, dy: number): Box {
  const free = dragged(box, grip, dx, dy);
  const byWidth = free.w / box.w;
  const byHeight = free.h / box.h;
  const wanted = WIDTH_ONLY.has(grip) ? byWidth : HEIGHT_ONLY.has(grip) ? byHeight : Math.max(byWidth, byHeight);
  const scale = Math.max(wanted, MIN_SIZE / Math.min(box.w, box.h));
  const w = box.w * scale;
  const h = box.h * scale;

  return { x: LEFT_EDGE.has(grip) ? box.x + box.w - w : box.x, y: TOP_EDGE.has(grip) ? box.y + box.h - h : box.y, w, h };
}
