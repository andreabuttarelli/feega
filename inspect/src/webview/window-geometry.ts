export type Rect = { x: number; y: number; w: number; h: number };
export type Size = { w: number; h: number };

export enum Side {
  None = 'none',
  Left = 'left',
  Right = 'right'
}

export enum Edge {
  N = 'n',
  S = 's',
  E = 'e',
  W = 'w',
  NE = 'ne',
  NW = 'nw',
  SE = 'se',
  SW = 'sw'
}

export const EDGES = Object.values(Edge);
export const EDGE_CURSORS: Record<Edge, string> = {
  [Edge.N]: 'ns-resize',
  [Edge.S]: 'ns-resize',
  [Edge.E]: 'ew-resize',
  [Edge.W]: 'ew-resize',
  [Edge.NE]: 'nesw-resize',
  [Edge.SW]: 'nesw-resize',
  [Edge.NW]: 'nwse-resize',
  [Edge.SE]: 'nwse-resize'
};

export const DEFAULT_WINDOW: Size = { w: 400, h: 560 };
export const MIN_WINDOW: Size = { w: 320, h: 360 };
export const MIN_CANVAS_PX = 360;
export const SNAP_ZONE_PX = 8;
export const OVERLAY_BELOW_PX = 900;
export const DOCK_PX = 420;
const SMALL_HEIGHT_SHARE = 0.7;

const CASCADE_MARGIN_PX = 16;
const CASCADE_STEP_PX = 32;
const CASCADE_STEPS = 6;

const within = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), Math.max(low, high));

export function clampRect(rect: Rect, area: Rect, min: Size = MIN_WINDOW): Rect {
  const w = Math.min(Math.max(rect.w, min.w), area.w);
  const h = Math.min(Math.max(rect.h, min.h), area.h);

  return { x: within(rect.x, area.x, area.x + area.w - w), y: within(rect.y, area.y, area.y + area.h - h), w, h };
}

export const moveBy = (rect: Rect, dx: number, dy: number, area: Rect): Rect => clampRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, area);

export function snapAt(pointerX: number, area: Rect): Side {
  if (pointerX < area.x + SNAP_ZONE_PX) {
    return Side.Left;
  }
  if (pointerX >= area.x + area.w - SNAP_ZONE_PX) {
    return Side.Right;
  }

  return Side.None;
}

export const dockedRect = (side: Side.Left | Side.Right, area: Rect, width: number): Rect => ({ x: side === Side.Left ? area.x : area.x + area.w - width, y: area.y, w: width, h: area.h });

export const clampDock = (width: number, otherDock: number, area: Rect, min: Size = MIN_WINDOW): number => within(width, min.w, area.w - MIN_CANVAS_PX - otherDock);

export function resizeRect(rect: Rect, edge: Edge, dx: number, dy: number, area: Rect, min: Size = MIN_WINDOW): Rect {
  const right = rect.x + rect.w;
  const bottom = rect.y + rect.h;
  const west = edge.includes('w');
  const north = edge.includes('n');
  const east = edge.includes('e');
  const south = edge.includes('s');

  const x = west ? within(rect.x + dx, area.x, right - min.w) : rect.x;
  const y = north ? within(rect.y + dy, area.y, bottom - min.h) : rect.y;
  const farX = east ? within(right + dx, rect.x + min.w, area.x + area.w) : right;
  const farY = south ? within(bottom + dy, rect.y + min.h, area.y + area.h) : bottom;

  return { x, y, w: farX - x, h: farY - y };
}

export const shiftOf = (rect: Rect, shown: Rect): string => `translate(${shown.x - rect.x}px, ${shown.y - rect.y}px)`;

export const raise = (order: string[], id: string): string[] => [...order.filter((one) => one !== id), id];

export const windowSize = (area: Rect): Size => ({ w: DEFAULT_WINDOW.w, h: Math.min(DEFAULT_WINDOW.h, Math.round(area.h * SMALL_HEIGHT_SHARE)) });

export function cascade(index: number, area: Rect, size: Size = windowSize(area)): Rect {
  const offset = (index % CASCADE_STEPS) * CASCADE_STEP_PX;
  const rect = { x: area.x + area.w - size.w - CASCADE_MARGIN_PX - offset, y: area.y + CASCADE_MARGIN_PX + offset, ...size };

  return clampRect(rect, area);
}
