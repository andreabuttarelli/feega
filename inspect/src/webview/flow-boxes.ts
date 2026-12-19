import type { FlowLayout, FrameBox } from '../host/flow-layout-file';
import type { CanvasFrame } from './canvas-layout';
import { SIZES, Size } from './sizes';

export const MIN_SIDE = 320;
export const NEIGHBOUR_GAP = 360;

export const DEVICE_SIZES = [Size.Desktop, Size.Xl, Size.Tablet, Size.Phone];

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

export const presetOf = (size: Size): { w: number; h: number } => ({ w: SIZES[size].width!, h: SIZES[size].height! });

export const sizeOfBox = (box: { w: number; h: number }): Size | null => DEVICE_SIZES.find((size) => presetOf(size).w === box.w && presetOf(size).h === box.h) ?? null;

export const frameKey = (route: string, size: Size) => `${route}::${size}`;

export const boxOfFrame = (frame: CanvasFrame): FrameBox => ({ x: frame.x, y: frame.y, w: frame.width, h: frame.height });

export const isPage = (frame: CanvasFrame) => frame.variant === undefined;

const COPY_MARK = '::copy-';
const DEVICE_MARK = '::device-';

const markOf = (key: string) => [COPY_MARK, DEVICE_MARK].find((mark) => key.includes(mark));

export const isCopy = (key: string) => markOf(key) !== undefined;

export const variantKey = (route: string, id: string) => `${route}${COPY_MARK}${id}`;

export const variantIdOf = (key: string) => (key.includes(COPY_MARK) ? key.split(COPY_MARK)[1] : null);

export const deviceKey = (route: string, copies: string[]) => `${route}${DEVICE_MARK}${Math.max(0, ...copies.filter((key) => key.startsWith(`${route}${DEVICE_MARK}`)).map((key) => Number(key.split(DEVICE_MARK)[1]))) + 1}`;

const withBox = (frame: CanvasFrame, box: FrameBox): CanvasFrame => ({ ...frame, x: box.x, y: box.y, width: box.w, height: box.h, pageHeight: box.h });

const overlapsColumn = (a: CanvasFrame, b: CanvasFrame) => a.x < b.x + b.width && b.x < a.x + a.width;

function expanded(frames: CanvasFrame[], full: string[], heights: Record<string, number>): CanvasFrame[] {
  let result = frames;
  const top = (key: string) => frames.find((one) => one.key === key)?.y ?? 0;
  for (const key of [...full].sort((a, b) => top(a) - top(b))) {
    const frame = result.find((one) => one.key === key);
    const target = heights[key];
    if (!frame || !target || target <= frame.height) {
      continue;
    }
    const delta = target - frame.height;
    const floor = frame.y + frame.height;
    result = result.map((one) => {
      if (one.key === key) {
        return { ...one, height: target, pageHeight: target };
      }

      return one.y >= floor && overlapsColumn(one, frame) ? { ...one, y: one.y + delta } : one;
    });
  }

  return result;
}

const apart = (a: CanvasFrame, b: CanvasFrame, gap: number) => a.x >= b.x + b.width + gap || b.x >= a.x + a.width + gap || a.y >= b.y + b.height + gap || b.y >= a.y + a.height + gap;

const MAX_PUSHES = 400;

export function cleared(frames: CanvasFrame[], grown: string[], gap: number = NEIGHBOUR_GAP): CanvasFrame[] {
  const result = frames.map((frame) => ({ ...frame }));
  const queue = result.filter((frame) => grown.includes(frame.key));
  for (let pushes = 0; queue.length > 0 && pushes < MAX_PUSHES; pushes++) {
    const anchor = queue.shift()!;
    for (const other of result) {
      if (other === anchor || apart(anchor, other, gap)) {
        continue;
      }
      const below = other.y + other.height / 2 - (anchor.y + anchor.height / 2);
      const beside = other.x + other.width / 2 - (anchor.x + anchor.width / 2);
      if (Math.abs(below) * anchor.width >= Math.abs(beside) * anchor.height) {
        other.y = below >= 0 ? anchor.y + anchor.height + gap : anchor.y - other.height - gap;
      } else {
        other.x = beside >= 0 ? anchor.x + anchor.width + gap : anchor.x - other.width - gap;
      }
      queue.push(other);
    }
  }

  return result;
}

export const restHeight = (key: string, boxes: Record<string, FrameBox>, frames: CanvasFrame[]) => boxes[key]?.h ?? frames.find((frame) => frame.key === key)?.height ?? MIN_SIDE;

export function placedFrames(frames: CanvasFrame[], boxes: Record<string, FrameBox>, hidden: string[], copies: string[] = [], full: string[] = [], heights: Record<string, number> = {}, gap: number = NEIGHBOUR_GAP): CanvasFrame[] {
  const gone = new Set(hidden);
  const own = frames
    .filter((frame) => !isPage(frame) || !gone.has(frame.key))
    .map((frame) => {
      const box = isPage(frame) ? boxes[frame.key] : undefined;

      return box ? withBox(frame, box) : frame;
    });
  const made = copies.flatMap((key) => {
    const route = key.split(markOf(key)!)[0];
    const base = frames.find((frame) => isPage(frame) && frame.key === frameKey(route, Size.Desktop));
    const box = boxes[key];

    return base && box ? [withBox({ ...base, key }, box)] : [];
  });

  const auto = new Map(frames.map((frame) => [frame.key, frame]));
  const grown = [...full, ...Object.keys(boxes).filter((key) => auto.has(key) && auto.get(key)!.width * auto.get(key)!.height < boxes[key].w * boxes[key].h)];

  return cleared(expanded([...own, ...made], full, heights), grown, gap);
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

export function freeBox(source: FrameBox, dims: { w: number; h: number }, others: FrameBox[]): FrameBox {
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

export const layoutOf = (boxes: Record<string, FrameBox>, devices: Record<string, string[]>, hidden: string[], copies: string[], full: string[] = []): FlowLayout => ({ v: 1, boxes, devices, hidden, copies, full });
