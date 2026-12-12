import type { FlowLayout, FrameBox } from '../host/flow-layout-file';
import type { CanvasFrame } from './canvas-layout';
import { SIZES, Size } from './sizes';

export const MIN_SIDE = 320;
export const NEIGHBOUR_GAP = 160;

export const DEVICE_SIZES = [Size.Desktop, Size.Tablet, Size.Phone];

export enum Handle {
  North = 'n',
  South = 's',
  East = 'e',
  West = 'w',
  NorthEast = 'ne',
  NorthWest = 'nw',
  SouthEast = 'se',
  SouthWest = 'sw'
}

export enum GestureKind {
  Move = 'move',
  Resize = 'resize'
}

export enum PickKind {
  Select = 'select',
  Create = 'create',
  Snap = 'snap'
}

export type Pick = { kind: PickKind; key: string; size: Size };

export const presetOf = (size: Size): { w: number; h: number } => ({ w: SIZES[size].width!, h: SIZES[size].height! });

export const sizeOfBox = (box: { w: number; h: number }): Size | null => DEVICE_SIZES.find((size) => presetOf(size).w === box.w && presetOf(size).h === box.h) ?? null;

export const frameKey = (route: string, size: Size) => `${route}::${size}`;

export const boxOfFrame = (frame: CanvasFrame): FrameBox => ({ x: frame.x, y: frame.y, w: frame.width, h: frame.height });

export const isPage = (frame: CanvasFrame) => frame.variant === undefined;

export function placedFrames(frames: CanvasFrame[], boxes: Record<string, FrameBox>, hidden: string[]): CanvasFrame[] {
  const gone = new Set(hidden);

  return frames
    .filter((frame) => !isPage(frame) || !gone.has(frame.key))
    .map((frame) => {
      const box = isPage(frame) ? boxes[frame.key] : undefined;

      return box ? { ...frame, x: box.x, y: box.y, width: box.w, height: box.h, pageHeight: box.h } : frame;
    });
}

export function resizedBox(box: FrameBox, handle: Handle, dx: number, dy: number): FrameBox {
  let { x, y, w, h } = box;
  if (handle.includes('e')) {
    w = Math.max(MIN_SIDE, box.w + dx);
  }
  if (handle.includes('w')) {
    w = Math.max(MIN_SIDE, box.w - dx);
    x = box.x + box.w - w;
  }
  if (handle.includes('s')) {
    h = Math.max(MIN_SIDE, box.h + dy);
  }
  if (handle.includes('n')) {
    h = Math.max(MIN_SIDE, box.h - dy);
    y = box.y + box.h - h;
  }

  return { x, y, w, h };
}

export const movedBox = (box: FrameBox, dx: number, dy: number): FrameBox => ({ ...box, x: box.x + dx, y: box.y + dy });

const meets = (a: FrameBox, b: FrameBox) => a.x < b.x + b.w + NEIGHBOUR_GAP && b.x < a.x + a.w + NEIGHBOUR_GAP && a.y < b.y + b.h + NEIGHBOUR_GAP && b.y < a.y + a.h + NEIGHBOUR_GAP;

const SCAN_LIMIT = 200;

export function freeBox(source: FrameBox, size: Size, others: FrameBox[]): FrameBox {
  const dims = presetOf(size);
  const right = { x: source.x + source.w + NEIGHBOUR_GAP, y: source.y };
  const spots = [right, { x: source.x, y: source.y + source.h + NEIGHBOUR_GAP }, { x: source.x - dims.w - NEIGHBOUR_GAP, y: source.y }];
  for (const spot of spots) {
    const box = { ...spot, ...dims };
    if (!others.some((one) => meets(box, one))) {
      return box;
    }
  }
  let box = { ...right, ...dims };
  for (let i = 0; i < SCAN_LIMIT; i++) {
    const blocker = others.find((one) => meets(box, one));
    if (!blocker) {
      return box;
    }
    box = { ...box, x: blocker.x + blocker.w + NEIGHBOUR_GAP };
  }

  return box;
}

export const snappedBox = (box: FrameBox, size: Size): FrameBox => ({ x: box.x, y: box.y, ...presetOf(size) });

type Sibling = { key: string; box: FrameBox };

export function pickDevice(source: Sibling, siblings: Sibling[], size: Size, taken: string[], route: string): Pick {
  const atSize = [source, ...siblings].find((one) => sizeOfBox(one.box) === size);
  if (atSize) {
    return { kind: PickKind.Select, key: atSize.key, size };
  }
  const key = frameKey(route, size);
  const primary = source.key === frameKey(route, Size.Desktop);
  if (primary && size !== Size.Desktop) {
    return taken.includes(key) ? { kind: PickKind.Select, key, size } : { kind: PickKind.Create, key, size };
  }

  return { kind: PickKind.Snap, key: source.key, size };
}

export const layoutOf = (boxes: Record<string, FrameBox>, devices: Record<string, string[]>, hidden: string[]): FlowLayout => ({ v: 1, boxes, devices, hidden });
