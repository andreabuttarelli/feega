import { COLUMN_GAP, COMPACT_HEIGHT, HEIGHT_CAP_FACTOR, ROW_GAP, ROW_HEAD, groupOf, groupWidth, type Bounds, type CanvasFrame, type CanvasPage, type CanvasRow, type Heights } from './canvas-layout';
import type { FlowEdge } from './flows';
import type { TreeNode } from './flow-tree';
import { SIZES, Size } from './sizes';

export const FLOW_COLUMN_GAP = 640;

const HOME = '/';
const EXTRA_DEVICES = [Size.Tablet, Size.Phone];

export type Devices = Record<string, Size[]>;

export function columnsOfPages(routes: string[], edges: FlowEdge[]): string[][] {
  const root = routes.includes(HOME) ? HOME : routes[0];
  if (root === undefined) {
    return [];
  }
  const depth = new Map<string, number>([[root, 0]]);
  const queue = [root];

  for (const route of queue) {
    for (const { from, to } of edges) {
      if (from === route && !depth.has(to) && routes.includes(to)) {
        depth.set(to, depth.get(route)! + 1);
        queue.push(to);
      }
    }
  }
  const columns: string[][] = [];
  for (const route of queue) {
    (columns[depth.get(route)!] ??= []).push(route);
  }
  const lost = routes.filter((route) => !depth.has(route));

  return lost.length > 0 ? [...columns, lost] : columns;
}

export const shownDevices = (devices: Devices, route: string): Size[] => [Size.Desktop, ...EXTRA_DEVICES.filter((size) => devices[route]?.includes(size))];

export function toggleDevice(devices: Devices, route: string, size: Size): Devices {
  if (!EXTRA_DEVICES.includes(size)) {
    return devices;
  }
  const now = shownDevices(devices, route);

  return { ...devices, [route]: now.includes(size) ? now.filter((one) => one !== size) : [...now, size] };
}

export type Tree = Record<string, TreeNode[]>;

const childHeight = (node: TreeNode, heights: Heights) => Math.min(heights[node.key] ?? node.height ?? COMPACT_HEIGHT, HEIGHT_CAP_FACTOR * SIZES[Size.Desktop].height!);

export function layoutFlows(pages: CanvasPage[], columns: string[][], devices: Devices, heights: Heights, tree: Tree = {}) {
  const byRoute = new Map(pages.map((page) => [page.route, page]));
  const frames: CanvasFrame[] = [];
  const rows: CanvasRow[] = [];
  let x = 0;

  for (const column of columns) {
    const groups = column.map((route) => groupOf(byRoute.get(route)!, shownDevices(devices, route), heights));
    const width = Math.max(...groups.map((group) => groupWidth(group.frames.map((frame) => frame.size))));
    let y = 0;

    for (const { page, example, target, frames: shown } of groups) {
      let height = ROW_HEAD + Math.max(...shown.map((frame) => frame.height));
      const desktop = shown[0];
      for (const node of tree[page.route] ?? []) {
        const tall = childHeight(node, heights);
        frames.push({ key: node.key, route: page.route, size: Size.Desktop, dynamic: page.dynamic, target, x, y: y + height + ROW_GAP, width: desktop.width, height: tall, pageHeight: tall, variant: node });
        height += ROW_GAP + tall;
      }
      let left = x;
      for (const frame of shown) {
        frames.push({ ...frame, route: page.route, dynamic: page.dynamic, target, x: left, y: y + ROW_HEAD });
        left += frame.width + COLUMN_GAP;
      }
      rows.push({ route: page.route, dynamic: page.dynamic, example, x, y, height });
      y += height + ROW_GAP;
    }
    x += width + FLOW_COLUMN_GAP;
  }
  const bounds: Bounds = frames.length === 0 ? { x: 0, y: 0, width: 0, height: 0 } : { x: 0, y: 0, width: Math.max(...frames.map((f) => f.x + f.width)), height: Math.max(...frames.map((f) => f.y + f.height)) };

  return { frames, rows, bounds };
}
