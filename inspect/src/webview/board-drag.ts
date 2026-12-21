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
