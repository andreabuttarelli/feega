import { Place } from '@feega/live-edit/move-node';
import { OFFSET_SIDES, OffsetSide, type Offsets } from './position-box';

export enum Arrow {
  Left = 'ArrowLeft',
  Right = 'ArrowRight',
  Up = 'ArrowUp',
  Down = 'ArrowDown'
}

export enum NudgeKind {
  Reorder = 'reorder',
  Offset = 'offset'
}

export type Nudge = { kind: NudgeKind.Reorder; place: Place } | { kind: NudgeKind.Offset; side: OffsetSide; sign: 1 | -1 };

export type Surroundings = { parent: Record<string, string>; position: string; offsets: Offsets };

type Axis = 'x' | 'y';

const FORWARD: Record<Arrow, 1 | -1> = { [Arrow.Left]: -1, [Arrow.Right]: 1, [Arrow.Up]: -1, [Arrow.Down]: 1 };

const AXIS: Record<Arrow, Axis> = { [Arrow.Left]: 'x', [Arrow.Right]: 'x', [Arrow.Up]: 'y', [Arrow.Down]: 'y' };

const PLACED = new Set(['absolute', 'fixed', 'relative', 'sticky']);

const OFFSETS_OF: Record<Axis, { near: OffsetSide; far: OffsetSide }> = {
  x: { near: OffsetSide.Left, far: OffsetSide.Right },
  y: { near: OffsetSide.Top, far: OffsetSide.Bottom }
};

function flowAxis(parent: Record<string, string>): { axis: Axis; sign: 1 | -1 } | null {
  const display = parent['display'] ?? '';
  const direction = parent['flex-direction'] ?? 'row';
  const reversed = direction.endsWith('reverse') ? -1 : 1;
  if (display.includes('grid')) {
    return { axis: 'x', sign: 1 };
  }
  if (!display.includes('flex')) {
    return null;
  }

  return { axis: direction.startsWith('column') ? 'y' : 'x', sign: reversed };
}

function offsetNudge(arrow: Arrow, offsets: Offsets): Nudge | null {
  const { near, far } = OFFSETS_OF[AXIS[arrow]];
  if (offsets[near]) {
    return { kind: NudgeKind.Offset, side: near, sign: FORWARD[arrow] };
  }

  return offsets[far] ? { kind: NudgeKind.Offset, side: far, sign: (FORWARD[arrow] * -1) as 1 | -1 } : null;
}

function reorderNudge(arrow: Arrow, parent: Record<string, string>): Nudge | null {
  const flow = flowAxis(parent);
  if (!flow || flow.axis !== AXIS[arrow]) {
    return null;
  }

  return { kind: NudgeKind.Reorder, place: FORWARD[arrow] * flow.sign > 0 ? Place.After : Place.Before };
}

export function nudgeOf(arrow: Arrow, around: Surroundings): Nudge | null {
  if (PLACED.has(around.position) && OFFSET_SIDES.some((side) => around.offsets[side])) {
    return offsetNudge(arrow, around.offsets);
  }

  return reorderNudge(arrow, around.parent);
}

export function netStep(places: Place[]): { place: Place; count: number } | null {
  const net = places.reduce((sum, place) => sum + (place === Place.After ? 1 : -1), 0);

  return net === 0 ? null : { place: net > 0 ? Place.After : Place.Before, count: Math.abs(net) };
}
