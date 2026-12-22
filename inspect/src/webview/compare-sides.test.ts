import { describe, expect, it } from 'vitest';
import type { TreeRow, TreesView } from '../messages';
import { SideKind, choicesOf, discardable, kindOf, mergeOf, reviewOf, swapped } from './compare-sides';

const row = (branch: string, over: Partial<TreeRow> = {}): TreeRow => ({ path: `/t/${branch}`, branch, current: false, primary: false, running: false, pr: null, run: null, chats: [], ...over });
const main = row('main', { primary: true, current: true });
const a = row('a');
const b = row('b');
const loose = row('idea', { path: null });
const viewOf = (trees: TreeRow[], peek = true): TreesView => ({ state: 'ready', base: 'main', trees, closed: [], gh: false, peek }) as unknown as TreesView;

describe('kindOf', () => {
  it('tells main, worktree, temporary and bare branch apart', () => {
    expect(kindOf(main, [])).toBe(SideKind.Main);
    expect(kindOf(a, [])).toBe(SideKind.Worktree);
    expect(kindOf(a, ['/t/a'])).toBe(SideKind.Temporary);
    expect(kindOf(loose, [])).toBe(SideKind.Branch);
  });
});

describe('choicesOf', () => {
  it('lists every worktree and branch, disabling a bare branch when temporary worktrees are unavailable', () => {
    const found = choicesOf(viewOf([main, a, loose], false), []);
    expect(found.map((each) => [each.row.branch, each.reason !== null])).toEqual([['main', false], ['a', false], ['idea', true]]);
  });

  it('lets a bare branch be chosen when temporary worktrees are available', () => {
    expect(choicesOf(viewOf([main, loose]), []).every((each) => each.reason === null)).toBe(true);
  });
});

describe('swapped', () => {
  it('puts each side on the other', () => {
    const open = swapped({ base: main, tree: a, route: '/x' });
    expect([open.base.branch, open.tree.branch, open.route]).toEqual(['a', 'main', '/x']);
  });
});

describe('mergeOf', () => {
  it('merges the non-main side into main', () => {
    expect(mergeOf(main, a, [])).toEqual({ source: a, into: main });
    expect(mergeOf(a, main, [])).toEqual({ source: a, into: main });
  });

  it('is not offered between two worktrees, for a temporary side, or without a path', () => {
    expect(mergeOf(a, b, [])).toBeNull();
    expect(mergeOf(main, a, ['/t/a'])).toBeNull();
    expect(mergeOf(main, loose, [])).toBeNull();
  });
});

describe('discardable', () => {
  it('never offers the main worktree, the one you are in or a temporary one', () => {
    expect(discardable(main, [])).toBe(false);
    expect(discardable({ ...a, current: true }, [])).toBe(false);
    expect(discardable(a, ['/t/a'])).toBe(false);
    expect(discardable(loose, [])).toBe(false);
    expect(discardable(a, [])).toBe(true);
  });
});

describe('reviewOf', () => {
  it('reads the non-main side against main', () => {
    expect(reviewOf(main, a)).toEqual({ base: 'main', path: '/t/a' });
    expect(reviewOf(a, main)).toEqual({ base: 'main', path: '/t/a' });
  });

  it('reads the right side against the left when neither is main', () => {
    expect(reviewOf(a, b)).toEqual({ base: 'a', path: '/t/b' });
  });
});
