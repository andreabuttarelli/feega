import { describe, expect, it } from 'vitest';
import { ItemKind, type Item, type Queued } from '../transport/types';
import { NEXT_STEP, WAITING, left, rowsOf, withSent } from './queue';

const a: Queued = { id: 'a', text: 'first', atNextStep: true };
const b: Queued = { id: 'b', text: 'second', atNextStep: false };

describe('the waiting messages', () => {
  it('says when each one will go', () => {
    expect(rowsOf([a, b]).map((row) => row.when)).toEqual([NEXT_STEP, WAITING]);
  });
});

describe('left', () => {
  it('finds the messages that went out', () => {
    expect(left([a, b], [b], new Set())).toEqual([a]);
  });

  it('ignores the ones the person removed', () => {
    expect(left([a, b], [b], new Set(['a']))).toEqual([]);
  });

  it('ignores a change of text', () => {
    expect(left([a], [{ ...a, text: 'edited' }], new Set())).toEqual([]);
  });
});

describe('withSent', () => {
  it('puts what went out at the end of the thread as one message', () => {
    const items: Item[] = [{ kind: ItemKind.Agent, text: 'working' }];

    expect(withSent(items, [a, b])).toEqual([...items, { kind: ItemKind.User, text: 'first\n\nsecond' }]);
  });

  it('adds nothing when nothing went out', () => {
    const items: Item[] = [{ kind: ItemKind.Agent, text: 'x' }];

    expect(withSent(items, [])).toBe(items);
  });
});
