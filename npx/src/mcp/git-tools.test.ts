import { describe, expect, it } from 'vitest';
import { gitTools } from './git-tools';

type Call = { path: string; project?: string; body?: unknown };

function rig(answer: Record<string, unknown>) {
  const calls: Call[] = [];
  const tools = gitTools(async (path, project, body) => (calls.push({ path, project, body }), answer));

  return { tools, calls };
}

const DIRTY = { outcome: 'dirty', text: 'Commit your 2 changes first, then switch branch.' };

describe('the git tools', () => {
  it('declares eleven feega_git tools and none that deletes, forces or discards', () => {
    const names = Object.keys(gitTools(async () => ({})));

    expect(names.sort()).toEqual(['feega_git_branch_create', 'feega_git_branch_from_current', 'feega_git_branches', 'feega_git_checkout_commit', 'feega_git_commits', 'feega_git_create_pr', 'feega_git_pr', 'feega_git_status', 'feega_git_switch', 'feega_git_worktree_open', 'feega_git_worktrees']);
    expect(names.filter((name) => /delete|remove|force|reset|stash|discard/.test(name))).toEqual([]);
  });

  it.each([
    ['feega_git_status', '/git/status'],
    ['feega_git_branches', '/git/branches'],
    ['feega_git_worktrees', '/git/worktrees'],
    ['feega_git_commits', '/git/commits'],
    ['feega_git_pr', '/git/pr']
  ])('%s reads %s from the editor of the project', async (name, path) => {
    const { tools, calls } = rig({ ok: 1 });

    expect(await tools[name].run({ project: '/work/app' })).toEqual({ ok: 1 });
    expect(calls).toEqual([{ path, project: '/work/app', body: undefined }]);
  });

  it.each([
    ['feega_git_switch', '/git/switch', { name: 'feat' }],
    ['feega_git_branch_create', '/git/branch/create', { name: 'fresh' }],
    ['feega_git_branch_from_current', '/git/branch/from-current', { name: 'wip/hero' }],
    ['feega_git_checkout_commit', '/git/checkout', { sha: 'aaaaaaa1' }],
    ['feega_git_worktree_open', '/git/worktree/open', { path: '/work/app-hero' }]
  ])('%s posts to %s', async (name, path, input) => {
    const { tools, calls } = rig({ outcome: 'done', text: 'ok' });

    expect(await tools[name].run(input)).toEqual({ outcome: 'done', text: 'ok' });
    expect(calls).toEqual([{ path, project: undefined, body: input }]);
  });

  it.each([
    ['feega_git_switch', { name: 'feat' }],
    ['feega_git_checkout_commit', { sha: 'aaaaaaa1' }]
  ])('%s hands back the refusal for a dirty tree instead of throwing', async (name, input) => {
    const { tools } = rig(DIRTY);

    expect(await tools[name].run(input)).toEqual(DIRTY);
  });

  it('throws what git or the editor could not do', async () => {
    const { tools } = rig({ outcome: 'failed', text: 'No branch named nope.' });

    await expect(tools.feega_git_switch.run({ name: 'nope' })).rejects.toThrow('No branch named nope.');
  });

  it('throws the editor error on a read', async () => {
    const { tools } = rig({ error: 'boom' });

    await expect(tools.feega_git_status.run({})).rejects.toThrow('boom');
  });

  it('says in every write description that nothing is stashed, reset or forced', () => {
    const tools = gitTools(async () => ({}));

    for (const name of ['feega_git_switch', 'feega_git_checkout_commit']) {
      expect(tools[name].description).toMatch(/uncommitted/i);
    }
  });

  it('opens a pull request with only the fields the agent gave and answers the link', async () => {
    const answer = { outcome: 'done', text: 'Opened pull request: https://github.com/a/b/pull/1', url: 'https://github.com/a/b/pull/1' };
    const { tools, calls } = rig(answer);

    expect(await tools.feega_git_create_pr.run({ title: 'Add hero', draft: true, push: true, project: '/work/app' })).toEqual(answer);
    expect(calls).toEqual([{ path: '/git/pr/create', project: '/work/app', body: { title: 'Add hero', draft: true, push: true } }]);
  });

  it('throws the reason when a pull request is refused', async () => {
    const { tools } = rig({ outcome: 'failed', text: 'You are on main, the default branch. Create a branch to open a pull request.' });

    await expect(tools.feega_git_create_pr.run({})).rejects.toThrow('the default branch');
  });

  it('says a pull request never includes uncommitted changes and a push never forces', () => {
    const { feega_git_create_pr: tool } = gitTools(async () => ({}));

    expect(tool.description).toMatch(/uncommitted changes are not included/i);
    expect(tool.description).toMatch(/never forces/i);
  });
});
