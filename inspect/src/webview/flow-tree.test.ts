import { describe, expect, it } from 'vitest';
import { StateKind, StateWay } from '../host/route-state-types';
import type { BranchSnap } from './canvas-snaps';
import { Act } from './branch-path';
import { NodeKind, chipOf, toggleAll, treeEdgesOf, treeOf } from './flow-tree';

const branch = (id: string, parent: string | null, label = id, extra: Partial<BranchSnap> = {}): BranchSnap => ({ id, parent, label, kind: 'menu', src: null, step: { src: `${id}.svelte:1:1`, nth: 0, act: Act.Click }, x: 10, y: 20, w: 30, h: 40, url: `data:${id}`, height: 700, capped: false, ...extra });

describe('treeOf', () => {
  it('has nothing for a page with no states and no branches', () => {
    expect(treeOf('/', undefined, undefined)).toEqual([]);
  });

  it('lists the states first, then the branches', () => {
    const nodes = treeOf('/a', [{ kind: StateKind.Loading, way: StateWay.None }], [branch('b1', null, 'Products')]);

    expect(nodes.map((n) => [n.key, n.kind, n.label, n.parent])).toEqual([
      ['/a::state:loading', NodeKind.State, 'Loading', '/a'],
      ['/a::branch:b1', NodeKind.Branch, "1 Click 'Products'", '/a']
    ]);
  });

  it('hangs a submenu under the menu it opened from', () => {
    const nodes = treeOf('/a', undefined, [branch('b1', null), branch('b2', 'b1')]);

    expect(nodes[1].parent).toBe('/a::branch:b1');
  });

  it('says how a state is drawn, and draws none it cannot force', () => {
    const nodes = treeOf('/a', [{ kind: StateKind.NotFound, way: StateWay.Visit }, { kind: StateKind.Error, way: StateWay.None }], undefined);

    expect(nodes.map((n) => n.way)).toEqual([StateWay.Visit, null]);
  });

  it('keeps the trigger box and the picture of a branch', () => {
    const [node] = treeOf('/a', undefined, [branch('b1', null, 'M', { src: 'a.svelte:3:1' })]);

    expect(node).toMatchObject({ box: { x: 10, y: 20, w: 30, h: 40 }, src: 'a.svelte:3:1', url: 'data:b1', height: 700 });
  });
});

describe('step labels', () => {
  it('numbers each step of a chain and says how it was reached', () => {
    const nodes = treeOf('/a', undefined, [branch('b1', null, 'Add'), branch('b2', 'b1', 'New event', { step: { src: 'x:1:1', nth: 0, act: Act.Hover } })]);

    expect(nodes.map((n) => n.label)).toEqual(["1 Click 'Add'", "2 Hover 'New event'"]);
  });
});

describe('chipOf', () => {
  const states = (n: number) => Array.from({ length: n }, (_, i) => ({ kind: Object.values(StateKind)[i], way: StateWay.None }));

  it('counts states and branches', () => {
    expect(chipOf(treeOf('/a', states(5), [branch('b1', null), branch('b2', null), branch('b3', 'b1')]))).toBe('5 states · 3 branches');
  });

  it('speaks of one in the singular', () => {
    expect(chipOf(treeOf('/a', states(1), [branch('b1', null)]))).toBe('1 state · 1 branch');
  });

  it('leaves out what is not there', () => {
    expect(chipOf(treeOf('/a', states(2), undefined))).toBe('2 states');
    expect(chipOf(treeOf('/a', undefined, [branch('b1', null)]))).toBe('1 branch');
  });

  it('has no chip for a page with nothing under it', () => {
    expect(chipOf([])).toBeNull();
  });
});

describe('treeEdgesOf', () => {
  it('joins each node to its parent card, from the trigger when there is one', () => {
    const nodes = treeOf('/a', [{ kind: StateKind.Empty, way: StateWay.None }], [branch('b1', null)]);

    expect(treeEdgesOf(nodes)).toEqual([
      { from: '/a', to: '/a::state:empty', tree: true },
      { from: '/a', to: '/a::branch:b1', tree: true, box: { x: 10, y: 20, w: 30, h: 40 } }
    ]);
  });
});

describe('toggleAll', () => {
  it('opens every page that has something under it', () => {
    expect(toggleAll(['/a'], ['/a', '/b', '/c'])).toEqual(['/a', '/b', '/c']);
  });

  it('closes them all once they are all open', () => {
    expect(toggleAll(['/a', '/b'], ['/a', '/b'])).toEqual([]);
  });

  it('opens them when nothing has anything under it, as a no-op', () => {
    expect(toggleAll([], [])).toEqual([]);
  });

  it('gives each branch the gestures that reach it, through its parents', () => {
    const nodes = treeOf('/a', undefined, [branch('b1', null, 'Add', { step: { src: 'a:1:1', nth: 0, act: Act.Click } }), branch('b2', 'b1', 'Event', { step: { src: 'a:2:2', nth: 0, act: Act.Click } })]);

    expect(nodes.map((n) => n.path?.map((p) => p.src))).toEqual([['a:1:1'], ['a:1:1', 'a:2:2']]);
  });

  it('gives a state no path', () => {
    expect(treeOf('/a', [{ kind: StateKind.Empty, way: StateWay.None }], undefined)[0].path).toBeNull();
  });
});
