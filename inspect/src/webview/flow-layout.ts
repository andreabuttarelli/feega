import { COLUMN_GAP, COMPACT_HEIGHT, HEIGHT_CAP_FACTOR, ROW_GAP, groupOf, groupWidth, type Bounds, type CanvasFrame, type CanvasPage, type CanvasRow, type Heights } from './canvas-layout';
import type { TreeNode } from './flow-tree';
import { SIZES, Size } from './sizes';

export const FLOW_COLUMN_GAP = 720;
export const CHAIN_GAP = 400;
export const FLOW_ROW_HEAD = 180;
export const BAND_GAP = 640;

const HOME = '/';
export const EXTRA_DEVICES = [Size.Xl, Size.Tablet, Size.Phone];

export type Devices = Record<string, Size[]>;

const STACK_MAX = 6;
const SCREEN_RATIO = 16 / 9;

const topOf = (route: string) => route.split('/')[1] ?? '';

function chunks(routes: string[]): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < routes.length; i += STACK_MAX) {
    out.push(routes.slice(i, i + STACK_MAX));
  }

  return out;
}

export function columnsOfPages(routes: string[]): string[][] {
  const groups = new Map<string, string[]>();
  for (const route of [...routes].sort()) {
    if (route === HOME) {
      continue;
    }
    groups.set(topOf(route), [...(groups.get(topOf(route)) ?? []), route]);
  }
  const loose = [...groups.values()].filter((group) => group.length === 1).flat();
  const families = [...groups.values()].filter((group) => group.length > 1);

  return [...(routes.includes(HOME) ? [[HOME]] : []), ...chunks(loose), ...families.flatMap(chunks)];
}

export const shownDevices = (devices: Devices, route: string): Size[] => [Size.Desktop, ...EXTRA_DEVICES.filter((size) => devices[route]?.includes(size))];

export function toggleDevice(devices: Devices, route: string, size: Size): Devices {
  if (!EXTRA_DEVICES.includes(size)) {
    return devices;
  }
  const now = shownDevices(devices, route);

  return { ...devices, [route]: now.includes(size) ? now.filter((one) => one !== size) : [...now, size] };
}

export function leadFirst<T extends { route: string; size: Size; x: number; y: number; width: number; variant?: unknown }>(frames: T[], lead: Size): T[] {
  if (lead === Size.Desktop) {
    return frames;
  }
  const rows = new Map<string, T[]>();
  for (const frame of frames.filter((f) => !f.variant)) {
    rows.set(`${frame.route}|${frame.y}`, [...(rows.get(`${frame.route}|${frame.y}`) ?? []), frame]);
  }
  const moved = new Map<T, number>();
  for (const row of rows.values()) {
    const ordered = [...row].sort((a, b) => Number(b.size === lead) - Number(a.size === lead) || a.x - b.x);
    let left = Math.min(...row.map((f) => f.x));
    for (const frame of ordered) {
      moved.set(frame, left);
      left += frame.width + COLUMN_GAP;
    }
  }

  return frames.map((frame) => (moved.has(frame) ? { ...frame, x: moved.get(frame)! } : frame));
}

export type Tree = Record<string, TreeNode[]>;

const childHeight = (node: TreeNode, heights: Heights) => Math.min(heights[node.key] ?? node.height ?? COMPACT_HEIGHT, HEIGHT_CAP_FACTOR * SIZES[Size.Desktop].height!);

type Slot = { node: TreeNode; column: number; row: number };

function slotsOf(route: string, nodes: TreeNode[]): Slot[] {
  const slots: Slot[] = [];
  const column = new Map<string, number>([[route, -1]]);
  const taken = new Set<string>();
  let row = -1;

  for (const node of nodes) {
    const depth = column.get(node.parent);
    if (depth === undefined) {
      continue;
    }
    column.set(node.key, depth + 1);
    if (depth < 0 || taken.has(node.parent)) {
      row++;
    }
    taken.add(node.parent);
    slots.push({ node, column: depth + 1, row });
  }

  return slots;
}

type Placed = { frames: CanvasFrame[]; rows: CanvasRow[]; width: number; height: number };
type Offset = { x: number; y: number };

function placeColumn(column: string[], byRoute: Map<string, CanvasPage>, devices: Devices, heights: Heights, tree: Tree): Placed {
  const frames: CanvasFrame[] = [];
  const rows: CanvasRow[] = [];
  const groups = column.map((route) => groupOf(byRoute.get(route)!, shownDevices(devices, route), heights));
  const widthOf = (group: (typeof groups)[number]) => {
    const deepest = Math.max(-1, ...slotsOf(group.page.route, tree[group.page.route] ?? []).map((slot) => slot.column));

    return Math.max(groupWidth(group.frames.map((frame) => frame.size)), (deepest + 1) * group.frames[0].width + deepest * CHAIN_GAP);
  };
  const width = Math.max(...groups.map(widthOf));
  let y = 0;

  for (const { page, example, target, frames: shown } of groups) {
    let height = FLOW_ROW_HEAD + Math.max(...shown.map((frame) => frame.height));
    const desktop = shown[0];
    const rowTops: number[] = [];
    const slots = slotsOf(page.route, tree[page.route] ?? []);
    const rowHeights = slots.reduce((all, { node, row }) => (all[row] = Math.max(all[row] ?? 0, childHeight(node, heights)), all), [] as number[]);
    for (const { node, column: depth, row } of slots) {
      const tall = childHeight(node, heights);
      if (rowTops[row] === undefined) {
        rowTops[row] = y + height + ROW_GAP;
        height += ROW_GAP + rowHeights[row];
      }
      frames.push({ key: node.key, route: page.route, size: Size.Desktop, dynamic: page.dynamic, target, x: depth * (desktop.width + CHAIN_GAP), y: rowTops[row], width: desktop.width, height: tall, pageHeight: tall, variant: node });
    }
    let left = 0;
    for (const frame of shown) {
      frames.push({ ...frame, route: page.route, dynamic: page.dynamic, target, x: left, y: y + FLOW_ROW_HEAD });
      left += frame.width + COLUMN_GAP;
    }
    rows.push({ route: page.route, dynamic: page.dynamic, example, x: 0, y, height });
    y += height + ROW_GAP;
  }

  return { frames, rows, width, height: y - ROW_GAP };
}

function shapeOf(placed: Placed[], perBand: number) {
  const offsets: Offset[] = [];
  let width = 0;
  let y = 0;

  for (let start = 0; start < placed.length; start += perBand) {
    const band = placed.slice(start, start + perBand);
    let x = 0;
    for (const column of band) {
      offsets.push({ x, y });
      x += column.width + FLOW_COLUMN_GAP;
    }
    width = Math.max(width, x - FLOW_COLUMN_GAP);
    y += Math.max(...band.map((column) => column.height)) + BAND_GAP;
  }

  return { offsets, width, height: y - BAND_GAP };
}

function bestShape(placed: Placed[]) {
  const shapes = placed.map((_, index) => shapeOf(placed, index + 1));
  const miss = (shape: { width: number; height: number }) => Math.abs(Math.log(shape.width / shape.height / SCREEN_RATIO));

  return shapes.reduce((best, shape) => (miss(shape) < miss(best) ? shape : best));
}

export function layoutFlows(pages: CanvasPage[], columns: string[][], devices: Devices, heights: Heights, tree: Tree = {}) {
  const byRoute = new Map(pages.map((page) => [page.route, page]));
  const placed = columns.map((column) => placeColumn(column, byRoute, devices, heights, tree));
  const frames: CanvasFrame[] = [];
  const rows: CanvasRow[] = [];

  if (placed.length > 0) {
    const { offsets } = bestShape(placed);
    for (const [index, column] of placed.entries()) {
      const { x, y } = offsets[index];
      frames.push(...column.frames.map((frame) => ({ ...frame, x: frame.x + x, y: frame.y + y })));
      rows.push(...column.rows.map((row) => ({ ...row, x: row.x + x, y: row.y + y })));
    }
  }
  const bounds: Bounds = frames.length === 0 ? { x: 0, y: 0, width: 0, height: 0 } : { x: 0, y: 0, width: Math.max(...frames.map((f) => f.x + f.width)), height: Math.max(...frames.map((f) => f.y + f.height)) };

  return { frames, rows, bounds };
}
