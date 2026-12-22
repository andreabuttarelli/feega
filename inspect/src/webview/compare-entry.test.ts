import { describe, expect, it } from 'vitest';
import type { TreeActivity, TreeRow, TreesView } from '../messages';
import { BarCompare, barCompareOf, isCompareKey, pairOf, restoreOf } from './compare-entry';

const row = (branch: string, over: Partial<TreeRow> = {}): TreeRow => ({ path: `/t/${branch}`, branch, current: false, primary: false, running: false, pr: null, run: null, chats: [], ...over });
const viewOf = (trees: TreeRow[]): TreesView => ({ state: 'ready', base: 'main', trees, closed: [], gh: false }) as unknown as TreesView;
const keys = (code: string, over = {}) => ({ altKey: true, metaKey: false, ctrlKey: false, shiftKey: false, code, ...over });
const doing = (path: string, at: number): TreeActivity => ({ chat: 'c', path, what: 'Edit', file: null, route: '/', at, done: false });

describe('isCompareKey', () => {
  it('reads Alt+C', () => {
    expect(isCompareKey(keys('KeyC'))).toBe(true);
  });

  it('leaves other chords alone', () => {
    expect(isCompareKey(keys('KeyC', { altKey: false }))).toBe(false);
    expect(isCompareKey(keys('KeyC', { metaKey: true }))).toBe(false);
    expect(isCompareKey(keys('KeyS'))).toBe(false);
  });
});

describe('pairOf', () => {
  const main = row('main', { primary: true });
  const a = row('a');
  const b = row('b');

  it('puts main on the base side', () => {
    expect(pairOf({ ...a, current: true }, main)?.base.branch).toBe('main');
    expect(pairOf({ ...main, current: true }, a)?.base.branch).toBe('main');
  });

  it('puts the row you are on at the base when neither is main', () => {
    const pair = pairOf({ ...a, current: true }, b);
    expect([pair?.base.branch, pair?.tree.branch]).toEqual(['a', 'b']);
  });

  it('refuses a branch without a worktree and the same row twice', () => {
    expect(pairOf(main, row('c', { path: null }))).toBeNull();
    expect(pairOf(main, main)).toBeNull();
  });
});

describe('barCompareOf', () => {
  it('is hidden without worktrees', () => {
    expect(barCompareOf(viewOf([row('main', { primary: true, current: true })]), {}).kind).toBe(BarCompare.Hidden);
    expect(barCompareOf(null, {}).kind).toBe(BarCompare.Hidden);
  });

  it('compares a worktree with main directly', () => {
    const found = barCompareOf(viewOf([row('main', { primary: true }), row('a', { current: true }), row('b')]), {});
    expect(found.kind === BarCompare.Direct && found.target.base.branch).toBe('main');
    expect(found.kind === BarCompare.Direct && found.target.tree.branch).toBe('a');
  });

  it('compares main with the only other worktree directly', () => {
    const found = barCompareOf(viewOf([row('main', { primary: true, current: true }), row('a')]), {});
    expect(found.kind === BarCompare.Direct && found.target.tree.branch).toBe('a');
  });

  it('offers a menu with the most recently active first', () => {
    const view = viewOf([row('main', { primary: true, current: true }), row('a'), row('b'), row('c')]);
    const found = barCompareOf(view, { '/t/b': doing('/t/b', 200), '/t/a': doing('/t/a', 100) });
    expect(found.kind).toBe(BarCompare.Menu);
    expect(found.kind === BarCompare.Menu && found.rows.map((each) => each.branch)).toEqual(['b', 'a', 'c']);
  });
});

describe('restoreOf', () => {
  const was = { mode: 'design', route: '/about', scrollY: 480 };

  it('asks for nothing when nothing moved', () => {
    expect(restoreOf(was, { ...was })).toEqual({});
  });

  it('asks for what moved', () => {
    expect(restoreOf(was, { mode: 'flows', route: '/', scrollY: 0 })).toEqual(was);
  });
});
