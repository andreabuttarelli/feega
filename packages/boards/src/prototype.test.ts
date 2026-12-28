import { describe, expect, it } from 'vitest';
import { ItemKind, Device, parseLayout, serializeLayout, type Board, type Item } from './model';
import { DirectionState, SourceKind, prototypeOf } from './prototype';

const frame = (over: Partial<Item>): Item => ({ id: 'f1', kind: ItemKind.Frame, x: 0, y: 0, w: 390, h: 844, author: null, source: 'f1.tsx', content: 'x', ...over });

describe('prototype', () => {
  it('a board of plain frames is no prototype', () => {
    expect(prototypeOf({ id: 'b', title: 'B', items: [frame({})] })).toBeNull();
  });

  it('frames with an idea are directions, now comes first in the list as given', () => {
    const board: Board = { id: 'b', title: 'Music', items: [frame({ id: 'now', name: 'now', now: true }), frame({ id: 'a', name: 'A', idea: 'dark', content: 'x data-feega-empty="1"' }), frame({ id: 'b', idea: 'x', content: 'y' })] };
    const proto = prototypeOf(board)!;

    expect(proto.directions.map((d) => [d.id, d.isNow, d.state, d.source.kind])).toEqual([['now', true, DirectionState.Ready, SourceKind.Frame], ['a', false, DirectionState.Drawing, SourceKind.Frame], ['b', false, DirectionState.Ready, SourceKind.Frame]]);
  });

  it('a frame that failed to load is broken', () => {
    const board: Board = { id: 'b', title: 'M', items: [frame({ id: 'a', idea: 'x' })] };

    expect(prototypeOf(board, new Set(['a']))!.directions[0].state).toBe(DirectionState.Broken);
  });

  it('idea, now and device survive the layout file', () => {
    const text = serializeLayout({ title: 'T', items: [{ ...frame({}), idea: 'dark', device: Device.Phone }] });

    expect(parseLayout(text, 'T').items[0]).toMatchObject({ idea: 'dark', device: Device.Phone });
  });
});
