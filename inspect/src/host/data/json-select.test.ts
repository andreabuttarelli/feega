import { describe, expect, it } from 'vitest';
import { select } from './json-select';

const data = { data: { items: [{ id: 'a', n: 1, tags: ['x'] }, { id: 'b', n: 2, tags: ['y', 'z'] }], total: 2 }, 'odd key': 7 };

describe('select', () => {
  it('returns the whole document with no path or just $', () => {
    expect(select(data, undefined)).toBe(data);
    expect(select(data, '$')).toBe(data);
  });

  it('follows keys with dots, with or without the leading $', () => {
    expect(select(data, '$.data.total')).toBe(2);
    expect(select(data, 'data.total')).toBe(2);
  });

  it('follows an index and a quoted key', () => {
    expect(select(data, '$.data.items[1].id')).toBe('b');
    expect(select(data, "$['odd key']")).toBe(7);
  });

  it('takes every item with a wildcard', () => {
    expect(select(data, '$.data.items[*].id')).toEqual(['a', 'b']);
    expect(select(data, '$.data.items[*]')).toEqual(data.data.items);
  });

  it('flattens nested wildcards one list', () => {
    expect(select(data, '$.data.items[*].tags[*]')).toEqual(['x', 'y', 'z']);
  });

  it('says where the path stopped', () => {
    expect(() => select(data, '$.data.nope.deeper')).toThrow('Nothing at "$.data.nope.deeper" in the data');
    expect(() => select(data, '$.data.items[5]')).toThrow('Nothing at "$.data.items[5]" in the data');
  });

  it('refuses a path it does not understand, such as a filter or a script', () => {
    expect(() => select(data, '$.data.items[?(@.n>1)]')).toThrow(/Unsupported path/);
    expect(() => select(data, '$..id')).toThrow(/Unsupported path/);
  });
});
