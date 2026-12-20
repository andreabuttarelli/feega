import { describe, expect, it } from 'vitest';
import { diffTree } from './tree-patch.js';

const node = (name: string, text: string, children: unknown[] = []) => ({ name, seen: { width: 10, text }, children });

describe('diffTree', () => {
  it('finds nothing in an unchanged tree', () => {
    const tree = [node('a', 'x', [node('b', 'y')])];

    expect(diffTree(tree, structuredClone(tree))).toEqual([]);
  });

  it('names only the field that changed, so an animated counter costs one op', () => {
    const before = [node('a', 'x', [node('b', '1'), node('c', 'z')])];
    const after = [node('a', 'x', [node('b', '2'), node('c', 'z')])];

    expect(diffTree(before, after)).toEqual([{ at: [0, 'children', 0, 'seen', 'text'], set: '2' }]);
  });

  it('replaces a list whose length changed', () => {
    const before = [node('a', 'x', [node('b', '1')])];
    const after = [node('a', 'x', [node('b', '1'), node('c', '2')])];

    expect(diffTree(before, after)).toEqual([{ at: [0, 'children'], set: after[0].children }]);
  });

  it('replaces a value whose shape changed', () => {
    const before = [{ name: 'a', seen: { text: 'x' } }];
    const after = [{ name: 'a', seen: { text: 'x', src: '/p.png' } }];

    expect(diffTree(before, after)).toEqual([{ at: [0, 'seen'], set: { text: 'x', src: '/p.png' } }]);
  });
});
