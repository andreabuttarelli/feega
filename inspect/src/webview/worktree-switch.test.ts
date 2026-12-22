import { describe, expect, it } from 'vitest';
import { PreviewState, type TreeActivity, type TreePreview, type TreeRow } from '../messages';
import { Step, followed, isLive, neighbour, stepOf, stripOf, switchable, thumbOf } from './worktree-switch';

const row = (branch: string, over: Partial<TreeRow> = {}): TreeRow => ({ path: `/t/${branch}`, branch, current: false, primary: false, running: false, pr: null, run: null, chats: [], ...over });
const keys = (code: string, over = {}) => ({ altKey: true, metaKey: false, ctrlKey: false, shiftKey: false, code, ...over });
const doing = (over: Partial<TreeActivity> = {}): TreeActivity => ({ chat: 'c', path: '/t/a', what: 'Edit index.html', file: 'index.html', route: '/', at: 100, done: false, ...over });

describe('stepOf', () => {
  it('reads Alt with a bracket as a step through the worktrees', () => {
    expect(stepOf(keys('BracketRight'))).toBe(Step.Forward);
    expect(stepOf(keys('BracketLeft'))).toBe(Step.Back);
  });

  it('leaves other chords alone', () => {
    expect(stepOf(keys('BracketRight', { altKey: false }))).toBeNull();
    expect(stepOf(keys('BracketRight', { metaKey: true }))).toBeNull();
    expect(stepOf(keys('KeyA'))).toBeNull();
  });
});

describe('neighbour', () => {
  const rows = [row('main', { current: true, primary: true }), row('a'), row('b')];

  it('moves forward and wraps around', () => {
    expect(neighbour(rows, Step.Forward)?.branch).toBe('a');
    expect(neighbour(rows.map((each) => ({ ...each, current: each.branch === 'b' })), Step.Forward)?.branch).toBe('main');
  });

  it('moves back and wraps around', () => {
    expect(neighbour(rows, Step.Back)?.branch).toBe('b');
  });

  it('has nowhere to go with a single worktree', () => {
    expect(neighbour([row('main', { current: true })], Step.Forward)).toBeNull();
  });
});

describe('switchable', () => {
  it('drops rows with no checkout', () => {
    const view = { state: 'ready', base: null, trees: [row('a'), row('gone', { path: null })], closed: [], gh: false } as never;

    expect(switchable(view).map((each) => each.branch)).toEqual(['a']);
  });
});

describe('isLive', () => {
  it('is live when the row runs or a chat inside it runs', () => {
    expect(isLive(row('a', { running: true }), [])).toBe(true);
    expect(isLive(row('a'), [{ cwd: '/t/a', running: true }])).toBe(true);
    expect(isLive(row('a'), [{ cwd: '/t/b', running: true }, { cwd: '/t/a', running: false }])).toBe(false);
  });
});

describe('thumbOf', () => {
  const previews: TreePreview[] = [
    { path: '/t/a', state: PreviewState.Ready, url: 'http://127.0.0.1:5400', port: 5400, reason: null },
    { path: '/t/b', state: PreviewState.Starting, url: null, port: 5401, reason: null }
  ];

  it('gives the address of a ready preview only', () => {
    expect(thumbOf(previews, '/t/a')).toBe('http://127.0.0.1:5400');
    expect(thumbOf(previews, '/t/b')).toBeNull();
    expect(thumbOf(previews, '/t/c')).toBeNull();
  });
});

describe('stripOf', () => {
  it('shows the latest step for a short while', () => {
    expect(stripOf({ '/t/a': doing() }, '/t/a', 5_000)?.what).toBe('Edit index.html');
    expect(stripOf({ '/t/a': doing() }, '/t/a', 100 + 60_000)).toBeNull();
    expect(stripOf({ '/t/a': doing() }, '/t/b', 200)).toBeNull();
  });
});

describe('followed', () => {
  it('goes to the route of a step not seen yet when following', () => {
    expect(followed(doing({ route: '/pricing' }), true, 0)).toEqual({ path: '/t/a', route: '/pricing', at: 100 });
  });

  it('stays put when not following, with no route or when the step was already seen', () => {
    expect(followed(doing(), false, 0)).toBeNull();
    expect(followed(doing({ route: null }), true, 0)).toBeNull();
    expect(followed(doing(), true, 100)).toBeNull();
    expect(followed(null, true, 0)).toBeNull();
  });
});
