import { describe, expect, it } from 'vitest';
import { mergeJson } from './json-merge';

const merged = (base: unknown, here: unknown, there: unknown) => {
  const result = mergeJson(base, here, there);

  return result.merged ? { value: result.value } : null;
};

describe('merging a board or flow changed in two places', () => {
  it('takes the side that changed when the other did not', () => {
    expect(merged({ a: 1 }, { a: 1 }, { a: 2 })).toEqual({ value: { a: 2 } });
    expect(merged({ a: 1 }, { a: 2 }, { a: 1 })).toEqual({ value: { a: 2 } });
  });

  it('keeps the changes of both when different fields changed', () => {
    expect(merged({ a: 1, b: 1 }, { a: 2, b: 1 }, { a: 1, b: 3 })).toEqual({ value: { a: 2, b: 3 } });
  });

  it('merges lists of elements by id, keeping what each side added', () => {
    const base = { cards: [{ id: 'x', text: 'one' }] };
    const here = { cards: [{ id: 'x', text: 'one' }, { id: 'h', text: 'here' }] };
    const there = { cards: [{ id: 'x', text: 'two' }, { id: 't', text: 'there' }] };

    expect(merged(base, here, there)).toEqual({ value: { cards: [{ id: 'x', text: 'two' }, { id: 'h', text: 'here' }, { id: 't', text: 'there' }] } });
  });

  it('drops an element one side deleted and the other left alone', () => {
    const base = { cards: [{ id: 'x' }, { id: 'y' }] };

    expect(merged(base, { cards: [{ id: 'x' }] }, base)).toEqual({ value: { cards: [{ id: 'x' }] } });
  });

  it('gives up when both changed the same value', () => {
    expect(merged({ a: 1 }, { a: 2 }, { a: 3 })).toBeNull();
  });

  it('gives up when one side deleted what the other changed', () => {
    const base = { cards: [{ id: 'x', text: 'one' }] };

    expect(merged(base, { cards: [] }, { cards: [{ id: 'x', text: 'two' }] })).toBeNull();
  });

  it('gives up on lists that have no ids', () => {
    expect(merged({ a: [1] }, { a: [1, 2] }, { a: [1, 3] })).toBeNull();
  });

  it('treats a missing base as empty', () => {
    expect(merged(undefined, { a: 1 }, { b: 2 })).toEqual({ value: { a: 1, b: 2 } });
  });
});
