import { describe, expect, it } from 'vitest';
import { applyChange, changeBetween, changesSince, stillLocal, type Change, type Mirror } from '.';

type Row = { kind: string; text: string; mids?: string[]; local?: true };

const user = (text: string, extra: Partial<Row> = {}): Row => ({ kind: 'user', text, ...extra });

const follow = (steps: Row[][]): Mirror<Row> =>
  steps.slice(1).reduce<Mirror<Row>>((held, next, at) => applyChange(held, 'e', { seq: at + 1, ...changeBetween(steps[at], next)! })!, { epoch: 'e', seq: 0, items: steps[0] });

describe('chat mirror', () => {
  it('follows appends, streamed text, removals and replacements', () => {
    const asked = user('hi');
    const reply = { kind: 'agent', text: 'he' };
    const grown = { kind: 'agent', text: 'hello' };
    const steps = [[], [asked], [asked, reply], [asked, grown], [asked, { kind: 'note', text: 'x' }, grown], [grown]];

    expect(follow(steps).items).toEqual([grown]);
    expect(changeBetween(steps[2], steps[3])).toEqual({ at: 1, grow: 'llo' });
  });

  it('ignores an old number, refuses a gap and another epoch', () => {
    const held: Mirror<Row> = { epoch: 'e', seq: 3, items: [] };
    const change = (seq: number): Change<Row> => ({ seq, at: 0, remove: 0, add: [user('a')] });

    expect(applyChange(held, 'e', change(3))).toBe(held);
    expect(applyChange(held, 'e', change(5))).toBeNull();
    expect(applyChange(held, 'other', change(4))).toBeNull();
  });

  it('gives what follows a number only while the log still holds it', () => {
    const log = [4, 5].map((seq): Change<Row> => ({ seq, at: 0, remove: 0, add: [] }));

    expect(changesSince(log, 5, 4)?.map((change) => change.seq)).toEqual([5]);
    expect(changesSince(log, 5, 5)).toEqual([]);
    expect(changesSince(log, 5, 1)).toBeNull();
    expect(changesSince(log, 5, 9)).toBeNull();
  });

  it('drops a pending bubble once the host holds its mid', () => {
    const pending = user('hi', { local: true, mids: ['m1'] });

    expect(stillLocal([pending], [])).toEqual([pending]);
    expect(stillLocal([pending], [user('hi', { mids: ['m1'] })])).toEqual([]);
  });
});
