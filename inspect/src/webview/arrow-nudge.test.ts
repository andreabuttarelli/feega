import { describe, expect, it } from 'vitest';
import { Place } from '@feega/live-edit/move-node';
import { OffsetSide } from './position-box';
import { Arrow, NudgeKind, netStep, nudgeOf } from './arrow-nudge';

const none = { top: false, right: false, bottom: false, left: false };

const flow = (display: string, direction = '') => ({ parent: { display, 'flex-direction': direction }, position: 'static', offsets: none });

describe('nudgeOf in a layout', () => {
  it('moves along a row among the siblings', () => {
    expect(nudgeOf(Arrow.Right, flow('flex', 'row'))).toEqual({ kind: NudgeKind.Reorder, place: Place.After });
    expect(nudgeOf(Arrow.Left, flow('flex'))).toEqual({ kind: NudgeKind.Reorder, place: Place.Before });
  });

  it('ignores the cross axis', () => {
    expect(nudgeOf(Arrow.Up, flow('flex', 'row'))).toBeNull();
  });

  it('moves along a column', () => {
    expect(nudgeOf(Arrow.Down, flow('flex', 'column'))).toEqual({ kind: NudgeKind.Reorder, place: Place.After });
    expect(nudgeOf(Arrow.Up, flow('inline-flex', 'column'))).toEqual({ kind: NudgeKind.Reorder, place: Place.Before });
  });

  it('flips a reversed axis', () => {
    expect(nudgeOf(Arrow.Right, flow('flex', 'row-reverse'))).toEqual({ kind: NudgeKind.Reorder, place: Place.Before });
  });

  it('moves along the grid rows', () => {
    expect(nudgeOf(Arrow.Right, flow('grid'))).toEqual({ kind: NudgeKind.Reorder, place: Place.After });
    expect(nudgeOf(Arrow.Down, flow('grid'))).toBeNull();
  });
});

describe('nudgeOf with offsets', () => {
  const placed = (position: string, offsets: Partial<typeof none>) => ({ parent: { display: 'block' }, position, offsets: { ...none, ...offsets } });

  it('changes the authored offset', () => {
    expect(nudgeOf(Arrow.Left, placed('absolute', { left: true, top: true }))).toEqual({ kind: NudgeKind.Offset, side: OffsetSide.Left, sign: -1 });
    expect(nudgeOf(Arrow.Down, placed('relative', { left: true, top: true }))).toEqual({ kind: NudgeKind.Offset, side: OffsetSide.Top, sign: 1 });
  });

  it('pushes the opposite side the other way', () => {
    expect(nudgeOf(Arrow.Right, placed('fixed', { right: true }))).toEqual({ kind: NudgeKind.Offset, side: OffsetSide.Right, sign: -1 });
    expect(nudgeOf(Arrow.Up, placed('absolute', { bottom: true }))).toEqual({ kind: NudgeKind.Offset, side: OffsetSide.Bottom, sign: 1 });
  });

  it('never invents an offset', () => {
    expect(nudgeOf(Arrow.Left, placed('absolute', {}))).toBeNull();
    expect(nudgeOf(Arrow.Up, placed('absolute', { left: true }))).toBeNull();
  });

  it('wins over the parent layout', () => {
    expect(nudgeOf(Arrow.Left, { parent: { display: 'flex' }, position: 'absolute', offsets: { ...none, left: true } })?.kind).toBe(NudgeKind.Offset);
  });
});

describe('nudgeOf in plain flow', () => {
  it('does nothing in a block parent', () => {
    expect(nudgeOf(Arrow.Down, flow('block'))).toBeNull();
  });
});

describe('netStep', () => {
  it('turns a burst into one move of several steps', () => {
    expect(netStep([Place.After, Place.After, Place.After])).toEqual({ place: Place.After, count: 3 });
  });

  it('cancels opposite presses', () => {
    expect(netStep([Place.After, Place.Before, Place.Before])).toEqual({ place: Place.Before, count: 1 });
  });

  it('does nothing when they cancel out', () => {
    expect(netStep([Place.After, Place.Before])).toBeNull();
  });
});
