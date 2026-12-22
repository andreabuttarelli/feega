import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ClosedReason, GitState, RunPhase, TreeChatState } from '../../messages';
import { RunStatus, type RunView } from '../agent-runs/run-view';
import { nodeGit } from '../node-git';
import { Depth, openPrs, treesView } from './trees-view';

const ENV = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();

function repo() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'feega-trees-')));
  sh(root, 'init', '-b', 'main');
  writeFileSync(join(root, 'a.txt'), 'a\n');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-m', 'First');
  const wt = join(root, '..', `${root.split('/').pop()}-wt`);
  mkdirSync(wt);
  sh(root, 'worktree', 'add', '-b', 'feega/agent-x', join(wt, 'x'));
  sh(root, 'branch', 'done');
  sh(root, 'branch', 'open-work');
  sh(root, 'switch', 'open-work');
  writeFileSync(join(root, 'b.txt'), 'b\n');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-m', 'Work');
  sh(root, 'switch', 'main');

  return { root, agent: join(realpathSync(wt), 'x') };
}

const run = (branch: string, status: RunStatus): RunView => ({ id: 'x', chat: 'c1', agent: 'claude', branch, prompt: 'p', status, summary: '', plan: [], files: [], conflicts: [], note: null, pr: null });

describe('treesView', () => {
  it('lists worktrees with their chats, runs and PRs, and closes merged branches', async () => {
    const { root, agent } = repo();
    const prs = JSON.stringify([{ headRefName: 'open-work', number: 7, url: 'https://github.com/o/r/pull/7' }]);
    const view = await treesView({
      git: nodeGit(root, ENV),
      prs: await openPrs(async () => ({ code: 0, out: prs, err: '' })),
      here: root,
      chats: () => [
        { id: 'c1', title: 'Fix hero', at: 5, running: true, cwd: agent },
        { id: 'c2', title: 'Release', at: 3, running: false, cwd: root }
      ],
      runs: () => [run('feega/agent-x', RunStatus.Working)]
    });

    expect(view.state).toBe(GitState.Ready);
    expect(view.base).toBe('main');
    const main = view.trees.find((tree) => tree.branch === 'main')!;
    const mine = view.trees.find((tree) => tree.branch === 'feega/agent-x')!;
    const open = view.trees.find((tree) => tree.branch === 'open-work')!;
    expect(main).toMatchObject({ primary: true, current: true, running: false });
    expect(main.chats.map((chat) => chat.title)).toEqual(['Release']);
    expect(mine).toMatchObject({ path: agent, running: true, run: RunPhase.Working });
    expect(mine.chats[0]).toMatchObject({ title: 'Fix hero', state: TreeChatState.Running });
    expect(open).toMatchObject({ path: null, pr: { number: 7 } });
    expect(view.closed).toEqual([{ name: 'done', reason: ClosedReason.Merged }]);
  });

  it('answers the worktrees alone, without PRs or the merged scan, while the rest is still loading', async () => {
    const { root, agent } = repo();
    const calls: string[] = [];
    const git = nodeGit(root, ENV);
    const view = await treesView({
      git: async (args) => (calls.push(args.join(' ')), git(args)),
      prs: null,
      here: root,
      chats: () => [],
      runs: () => [],
      depth: Depth.Worktrees
    });

    expect(view.trees.map((tree) => tree.path)).toContain(agent);
    expect(calls).not.toContain('for-each-ref --format=%(refname:short) refs/heads');
    expect(calls.some((call) => call.startsWith('branch --merged'))).toBe(false);
    expect(calls.filter((call) => call.startsWith('worktree list'))).toHaveLength(1);
  });

  it('keeps temporary compare worktrees out of the list', async () => {
    const { root } = repo();
    const shelf = join(realpathSync(mkdtempSync(join(tmpdir(), 'feega-peek-'))), '.feega-worktrees');
    mkdirSync(shelf);
    sh(root, 'worktree', 'add', '--detach', join(shelf, 'peek-abc'), 'open-work');
    const view = await treesView({ git: nodeGit(root, ENV), prs: null, here: root, chats: () => [], runs: () => [] });

    expect(view.trees.some((tree) => tree.path?.includes('peek-abc'))).toBe(false);
  });

  it('skips pull requests when gh is missing', async () => {
    const { root } = repo();
    const view = await treesView({ git: nodeGit(root, ENV), prs: null, here: root, chats: () => [], runs: () => [] });

    expect(view.gh).toBe(false);
    expect(view.trees.every((tree) => tree.pr === null)).toBe(true);
  });

  it('closes a chat whose worktree was removed', async () => {
    const { root } = repo();
    const view = await treesView({ git: nodeGit(root, ENV), prs: null, here: root, chats: () => [{ id: 'c9', title: 'Old', at: 1, running: false, cwd: join(root, '..', 'gone-wt', 'old') }], runs: () => [] });

    expect(view.closed).toContainEqual({ name: 'old', reason: ClosedReason.Removed });
  });
});
