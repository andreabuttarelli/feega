import type { Box } from '../../../packages/boards/src/model';

export enum Align {
  Left = 'left',
  Centre = 'centre',
  Right = 'right',
  Top = 'top',
  Middle = 'middle',
  Bottom = 'bottom'
}

export enum Axis {
  Horizontal = 'horizontal',
  Vertical = 'vertical'
}

export enum Layer {
  Front = 'front',
  Back = 'back'
}

type Placed = { id: string } & Box;

const MIN_TO_DISTRIBUTE = 3;
const NUDGE_PX = 1;
const NUDGE_BIG_PX = 10;
const STEP: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export const isNudgeKey = (key: string): boolean => key in STEP;

export function align(boxes: Placed[], to: Align): Placed[] {
  if (boxes.length < 2) {
    return boxes;
  }
  const left = Math.min(...boxes.map((one) => one.x));
  const right = Math.max(...boxes.map((one) => one.x + one.w));
  const top = Math.min(...boxes.map((one) => one.y));
  const bottom = Math.max(...boxes.map((one) => one.y + one.h));
  const MOVE: Record<Align, (one: Placed) => Partial<Box>> = {
    [Align.Left]: () => ({ x: left }),
    [Align.Centre]: (one) => ({ x: (left + right) / 2 - one.w / 2 }),
    [Align.Right]: (one) => ({ x: right - one.w }),
    [Align.Top]: () => ({ y: top }),
    [Align.Middle]: (one) => ({ y: (top + bottom) / 2 - one.h / 2 }),
    [Align.Bottom]: (one) => ({ y: bottom - one.h })
  };

  return boxes.map((one) => ({ ...one, ...MOVE[to](one) }));
}

export function distribute(boxes: Placed[], axis: Axis): Placed[] {
  if (boxes.length < MIN_TO_DISTRIBUTE) {
    return boxes;
  }
  const at = axis === Axis.Horizontal ? 'x' : 'y';
  const size = axis === Axis.Horizontal ? 'w' : 'h';
  const sorted = [...boxes].sort((a, b) => a[at] - b[at]);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const free = last[at] + last[size] - first[at] - sorted.reduce((sum, one) => sum + one[size], 0);
  const gap = free / (sorted.length - 1);
  const placed = new Map<string, number>();
  let cursor = first[at];
  for (const one of sorted) {
    placed.set(one.id, cursor);
    cursor += one[size] + gap;
  }

  return boxes.map((one) => ({ ...one, [at]: placed.get(one.id)! }));
}

export function layered(all: string[], chosen: string[], to: Layer): string[] {
  const kept = all.filter((id) => chosen.includes(id));
  const rest = all.filter((id) => !chosen.includes(id));

  return to === Layer.Front ? [...rest, ...kept] : [...kept, ...rest];
}

export function nudged(box: Placed, key: string, big: boolean): Placed {
  const [dx, dy] = STEP[key];
  const by = big ? NUDGE_BIG_PX : NUDGE_PX;

  return { ...box, x: box.x + dx * by, y: box.y + dy * by };
}
