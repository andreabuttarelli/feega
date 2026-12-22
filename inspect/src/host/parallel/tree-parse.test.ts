import { describe, expect, it } from 'vitest';
import { parseNumstat, parseTrees } from './tree-parse';

describe('parseTrees', () => {
  it('reads main, a branch worktree and a detached one', () => {
    const out = ['worktree /p', 'HEAD aaa', 'branch refs/heads/main', '', 'worktree /p-wt/a', 'HEAD bbb', 'branch refs/heads/feega/agent-a', '', 'worktree /p-wt/d', 'HEAD ccc', 'detached', ''].join('\n');

    expect(parseTrees(out)).toEqual([
      { path: '/p', head: 'aaa', branch: 'main', prunable: false },
      { path: '/p-wt/a', head: 'bbb', branch: 'feega/agent-a', prunable: false },
      { path: '/p-wt/d', head: 'ccc', branch: null, prunable: false }
    ]);
  });

  it('flags a worktree whose folder is gone', () => {
    const out = ['worktree /p/x', 'HEAD a', 'branch refs/heads/x', 'prunable gitdir file points to non-existent location', ''].join('\n');

    expect(parseTrees(out)[0].prunable).toBe(true);
  });
});

describe('parseNumstat', () => {
  it('reads counts and marks binary files', () => {
    expect(parseNumstat('12\t3\tsrc/a.ts\n-\t-\timg/b.png\n')).toEqual([
      { path: 'src/a.ts', added: 12, removed: 3 },
      { path: 'img/b.png', added: null, removed: null }
    ]);
  });
});
