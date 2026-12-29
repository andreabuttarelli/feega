import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MergeMode, BranchOutcome } from '../../messages';
import { nodeGit } from '../node-git';
import { treeReview } from '../parallel/review';
import { ghHost } from './gh-host';
import { gitWorktrees } from './git-worktrees';
import { keptLocal, missingIn, missingNote, shellEnvOf, unsavedBase } from './unsaved-base';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const made: string[] = [];

function repo(sub = '') {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-unsaved-')));
  made.push(parent);
  const top = join(parent, 'site');
  const root = join(top, sub);
  mkdirSync(join(root, 'src'), { recursive: true });
  sh(top, 'init', '-q', '-b', 'main');
  writeFileSync(join(root, 'src/a.txt'), 'a\n');
  writeFileSync(join(root, 'src/b.txt'), 'b\n');
  writeFileSync(join(root, 'src/gone.txt'), 'gone\n');
  writeFileSync(join(top, '.gitignore'), 'ignored.txt\n');
  sh(top, 'add', '-A');
  sh(top, 'commit', '-q', '-m', 'first');

  return { top, root, head: sh(top, 'rev-parse', 'HEAD') };
}

function midEdit(root: string) {
  writeFileSync(join(root, 'src/a.txt'), 'person\n');
  writeFileSync(join(root, 'src/new.txt'), 'person new\n');
  writeFileSync(join(root, 'src/b.txt'), 'staged\n');
  sh(root, 'add', 'src/b.txt');
  rmSync(join(root, 'src/gone.txt'));
  writeFileSync(join(root, 'ignored.txt'), 'ignored\n');
  writeFileSync(join(root, '.env'), 'KEY=1\n');
}

const stateOf = (top: string) => ({ status: sh(top, 'status', '--porcelain'), index: sh(top, 'ls-files', '-s'), head: sh(top, 'rev-parse', 'HEAD'), branch: sh(top, 'branch', '--show-current'), branches: sh(top, 'branch', '--list'), stash: sh(top, 'stash', 'list') });

async function copyOf(root: string, id = 'one') {
  const worktrees = gitWorktrees(root, ENV);
  const checkout = await worktrees.add(id, await unsavedBase(root));

  return { worktrees, checkout };
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('an agent copy of a folder with unsaved work', () => {
  it.each(['', 'apps/web'])('holds the work as it is on disk and leaves the person untouched (project in "%s")', async (sub) => {
    const { top, root } = repo(sub);
    midEdit(root);
    const before = stateOf(top);

    const { checkout } = await copyOf(root);

    expect(readFileSync(join(checkout.dir, 'src/a.txt'), 'utf8')).toBe('person\n');
    expect(readFileSync(join(checkout.dir, 'src/b.txt'), 'utf8')).toBe('staged\n');
    expect(readFileSync(join(checkout.dir, 'src/new.txt'), 'utf8')).toBe('person new\n');
    expect(['src/gone.txt', 'ignored.txt', '.env'].filter((path) => existsSync(join(checkout.dir, path)))).toEqual([]);
    expect({ ...stateOf(top), branches: before.branches }).toEqual(before);
    expect(readFileSync(join(root, '.env'), 'utf8')).toBe('KEY=1\n');
  });

  it('starts from the last commit when nothing is unsaved', async () => {
    const { root, head } = repo();

    expect(await unsavedBase(root)).toBe(head);
  });

  it('reports only what the agent changed, never the work of the person', async () => {
    const { root } = repo();
    midEdit(root);
    const { worktrees, checkout } = await copyOf(root);
    writeFileSync(join(checkout.dir, 'src/a.txt'), 'person\nagent\n');

    const delta = await worktrees.delta(checkout);

    expect(delta.map((one) => [one.path, one.before?.toString(), one.after?.toString()])).toEqual([['src/a.txt', 'person\n', 'person\nagent\n']]);
  });

  it('is nothing to keep when the agent changed nothing', async () => {
    const { root } = repo();
    midEdit(root);
    const { worktrees, checkout } = await copyOf(root);

    expect(await worktrees.held(checkout)).toBeNull();
    await worktrees.remove(checkout);
    expect(sh(root, 'for-each-ref', 'refs/feega')).toBe('');
  });

  it('is found again after a restart with the work of the agent only', async () => {
    const { root } = repo();
    midEdit(root);
    const { worktrees, checkout } = await copyOf(root);
    writeFileSync(join(checkout.dir, 'src/agent.txt'), 'agent\n');
    await worktrees.delta(checkout);

    const { base: _lost, ...left } = checkout;
    const found = await gitWorktrees(root, ENV).held(left);

    expect((await worktrees.delta(found!)).map((one) => one.path)).toEqual(['src/agent.txt']);
  });

  it('keeps untracked project skills shared with the project', async () => {
    const { root } = repo();
    mkdirSync(join(root, '.claude/skills/mine'), { recursive: true });
    writeFileSync(join(root, '.claude/skills/mine/SKILL.md'), 'mine\n');
    midEdit(root);
    const { checkout } = await copyOf(root);

    writeFileSync(join(checkout.dir, '.claude/skills/mine/SKILL.md'), 'better\n');

    expect(readFileSync(join(root, '.claude/skills/mine/SKILL.md'), 'utf8')).toBe('better\n');
  });

  it('works beside a nested repository that has no commit', async () => {
    const { root } = repo();
    midEdit(root);
    mkdirSync(join(root, 'inner'));
    sh(join(root, 'inner'), 'init', '-q');
    writeFileSync(join(root, 'inner/x.txt'), 'x\n');

    const { checkout } = await copyOf(root);

    expect(readFileSync(join(checkout.dir, 'src/a.txt'), 'utf8')).toBe('person\n');
  });

  function remoteOf(top: string) {
    const remote = join(top, '../remote.git');
    const bin = join(top, '../bin');
    sh(top, 'init', '-q', '--bare', remote);
    sh(top, 'remote', 'add', 'origin', remote);
    mkdirSync(bin);
    writeFileSync(join(bin, 'gh'), '#!/bin/sh\necho https://github.com/a/b/pull/1\n', { mode: 0o755 });

    return { remote, host: (root: string) => ghHost(root, { ...ENV, PATH: `${bin}:${process.env.PATH}` }) };
  }

  it('opens a pull request that holds only the work of the agent, and keeps doing so on later turns', async () => {
    const { top, root, head } = repo();
    const { remote, host } = remoteOf(top);
    midEdit(root);
    const { worktrees, checkout } = await copyOf(root);
    writeFileSync(join(checkout.dir, 'src/agent.txt'), 'agent\n');
    await worktrees.delta(checkout);

    expect((await host(root).open(checkout, 'main', 'title', 'body')).ok).toBe(true);
    writeFileSync(join(checkout.dir, 'src/later.txt'), 'later\n');
    await worktrees.delta(checkout);
    await host(root).push(checkout);

    expect(sh(remote, 'diff', '--name-only', head, checkout.branch)).toBe('src/agent.txt\nsrc/later.txt');
    expect(sh(remote, 'log', '--format=%s', checkout.branch)).not.toContain('Unsaved');
    expect(sh(remote, 'rev-list', '--count', `${head}..${checkout.branch}`)).toBe('2');
  });

  it('opens no pull request when the work needs changes that are not committed, and names the files', async () => {
    const { top, root } = repo();
    const { remote, host } = remoteOf(top);
    midEdit(root);
    const { worktrees, checkout } = await copyOf(root);
    writeFileSync(join(checkout.dir, 'src/new.txt'), 'person new\nagent\n');
    await worktrees.delta(checkout);

    const opened = await host(root).open(checkout, 'main', 'title', 'body');

    expect(opened).toMatchObject({ ok: false, reason: expect.stringContaining('src/new.txt') });
    expect(sh(remote, 'for-each-ref')).toBe('');
  });

  it('opens no pull request when the agent renames a file with changes that are not committed, and names it', async () => {
    const { top, root } = repo();
    const { remote, host } = remoteOf(top);
    midEdit(root);
    const { worktrees, checkout } = await copyOf(root);
    renameSync(join(checkout.dir, 'src/a.txt'), join(checkout.dir, 'src/renamed.txt'));
    await worktrees.delta(checkout);

    expect(await host(root).open(checkout, 'main', 'title', 'body')).toMatchObject({ ok: false, reason: expect.stringContaining('src/a.txt') });
    expect(sh(remote, 'for-each-ref')).toBe('');
  });

  async function pushedCopy() {
    const { top, root, head } = repo();
    const { remote, host } = remoteOf(top);
    midEdit(root);
    const { worktrees, checkout } = await copyOf(root);
    const work = async (name: string) => {
      writeFileSync(join(checkout.dir, 'src', name), `${name}\n`);
      await worktrees.delta(checkout);
    };
    await work('agent.txt');

    return { top, root, head, remote, host: host(root), checkout, work };
  }

  it('shows only the work of the agent after it merges newer commits', async () => {
    const { head, remote, host, checkout } = await pushedCopy();
    const tree = sh(checkout.dir, 'rev-parse', `${head}^{tree}`);
    const newer = sh(checkout.dir, 'commit-tree', tree, '-p', head, '-m', 'newer');
    sh(checkout.dir, 'merge', '-q', '--no-edit', newer);

    expect((await host.open(checkout, 'main', 'title', 'body')).ok).toBe(true);
    expect(sh(remote, 'merge-base', newer, checkout.branch)).toBe(newer);
    expect(sh(remote, 'diff', '--name-only', newer, checkout.branch)).toBe('src/agent.txt');
  });

  it('sends nothing new when the agent did nothing new', async () => {
    const { remote, host, checkout } = await pushedCopy();
    await host.open(checkout, 'main', 'title', 'body');
    const first = sh(remote, 'rev-parse', checkout.branch);
    await host.push(checkout);

    expect(sh(remote, 'rev-parse', checkout.branch)).toBe(first);
  });

  it('never undoes a commit that somebody else added to the pull request', async () => {
    const { remote, host, checkout, work } = await pushedCopy();
    await host.open(checkout, 'main', 'title', 'body');
    const first = sh(remote, 'rev-parse', checkout.branch);
    const theirs = sh(remote, 'commit-tree', `${first}^{tree}`, '-p', first, '-m', 'theirs');
    sh(remote, 'update-ref', `refs/heads/${checkout.branch}`, theirs);
    sh(checkout.dir, 'fetch', '-q', 'origin');
    await work('later.txt');
    await host.push(checkout);

    expect(sh(remote, 'rev-parse', checkout.branch)).toBe(theirs);
  });

  it('sends nothing when the copy took in the unsaved work of another copy', async () => {
    const { root, remote, host, checkout } = await pushedCopy();
    writeFileSync(join(root, 'src/private.txt'), 'private\n');
    const other = await gitWorktrees(root, ENV).add('other', await unsavedBase(root));
    sh(checkout.dir, 'merge', '-q', '--no-edit', '-X', 'ours', other.branch);

    expect((await host.open(checkout, 'main', 'title', 'body')).ok).toBe(false);
    expect(sh(remote, 'for-each-ref')).toBe('');
  });

  it.each(['a clean copy', 'a copy with its own unsaved work'])('sends nothing from %s that took in unsaved work of a copy since removed', async (kind) => {
    const { top, root, head } = repo();
    const { remote, host } = remoteOf(top);
    const worktrees = gitWorktrees(root, ENV);
    const mine = await worktrees.add('mine', kind === 'a clean copy' ? head : (midEdit(root), await unsavedBase(root)));
    writeFileSync(join(root, 'src/private.txt'), 'private\n');
    const other = await worktrees.add('other', await unsavedBase(root));
    sh(mine.dir, 'merge', '-q', '--no-ff', '--no-edit', '-X', 'ours', other.branch);
    await worktrees.remove(other);

    expect((await host(root).open(mine, 'main', 'title', 'body')).ok).toBe(false);
    await host(root).push(mine);
    expect(sh(remote, 'for-each-ref')).toBe('');
  });

  it('never undoes a newer commit to a file with changes that are not committed', async () => {
    const { top, root, head } = repo();
    const { remote, host } = remoteOf(top);
    midEdit(root);
    const { worktrees, checkout } = await copyOf(root);
    sh(checkout.dir, 'checkout', '-q', '-b', 'theirs', head);
    writeFileSync(join(checkout.dir, 'src/a.txt'), 'theirs\n');
    sh(checkout.dir, 'commit', '-qam', 'theirs');
    sh(checkout.dir, 'checkout', '-q', checkout.branch);
    sh(checkout.dir, 'merge', '-q', '--no-edit', '-X', 'ours', 'theirs');
    writeFileSync(join(checkout.dir, 'src/agent.txt'), 'agent\n');
    await worktrees.delta(checkout);

    expect(await host(root).open(checkout, 'main', 'title', 'body')).toMatchObject({ ok: false, reason: expect.stringContaining('src/a.txt') });
    expect(sh(remote, 'for-each-ref')).toBe('');
  });

  it('leaves no mark when the copy cannot be made', async () => {
    const { root } = repo();
    midEdit(root);
    sh(root, 'branch', 'feega/agent-taken');

    await expect(gitWorktrees(root, ENV).add('taken', await unsavedBase(root))).rejects.toThrow();
    expect(sh(root, 'for-each-ref', 'refs/feega')).toBe('');
  });

  it.each([null, 'explicit'])('cannot be pushed from the shell of the agent (push address: %s)', async (address) => {
    const { top, root } = repo();
    const { remote } = remoteOf(top);
    address && sh(top, 'remote', 'set-url', '--push', 'origin', remote);
    midEdit(root);
    const { checkout } = await copyOf(root);
    const env = { ...ENV, ...(await shellEnvOf(checkout.dir, checkout.branch)) };

    expect(() => execFileSync('git', ['push', '-u', 'origin', 'HEAD'], { cwd: checkout.dir, env, stdio: 'pipe' })).toThrow(/unsaved-changes-stay-on-this-computer/);
    expect(sh(remote, 'for-each-ref')).toBe('');
  });

  it.each(['a shorter push rule of the person', 'another branch in the copy', 'a rebased copy'])('stays blocked with %s', async (how) => {
    const { top, root } = repo();
    const { remote } = remoteOf(top);
    sh(top, 'config', `url.${join(remote, '..')}/.pushInsteadOf`, `${join(remote, '..')}/`);
    midEdit(root);
    const { checkout } = await copyOf(root);
    how.startsWith('another') && sh(checkout.dir, 'checkout', '-q', '-b', 'mine');
    how.includes('rebased') && sh(checkout.dir, 'commit', '-q', '--amend', '--no-edit', '-m', 'rewritten');
    let env: Record<string, string> = {};
    const open = keptLocal(async (launch) => ((env = launch.env ?? {}), {} as never), () => checkout.branch);
    await open({ command: 'agent', args: [] }, { chat: 'one', cwd: checkout.dir } as never);

    expect(() => execFileSync('git', ['push', 'origin', 'HEAD:refs/heads/x'], { cwd: checkout.dir, env: { ...ENV, ...env }, stdio: 'pipe' })).toThrow(/unsaved-changes-stay-on-this-computer/);
    expect(sh(remote, 'for-each-ref')).toBe('');
  });

  it('leaves the shell alone in a copy that started from a commit', async () => {
    const { root } = repo();
    const { checkout } = await copyOf(root);

    expect(await shellEnvOf(checkout.dir, checkout.branch)).toEqual({});
  });

  it('protects two copies that start from the same work in the same second', async () => {
    const { root } = repo();
    midEdit(root);
    const base = await unsavedBase(root);
    await gitWorktrees(root, ENV).add('one', base);
    await gitWorktrees(root, ENV).add('two', base);

    expect(sh(root, 'for-each-ref', '--format=%(refname)', 'refs/feega/unsaved')).toBe('refs/feega/unsaved/feega/agent-one\nrefs/feega/unsaved/feega/agent-two');
  });

  it('leaves out staged files that never travel', async () => {
    const { root } = repo();
    midEdit(root);
    writeFileSync(join(root, '.mcp.json'), '{}\n');
    sh(root, 'add', '.mcp.json');

    expect(sh(root, 'ls-tree', '-r', '--name-only', await unsavedBase(root))).not.toContain('.mcp.json');
  });

  it('starts without a file it cannot read, and tells the agent what is missing by name', async () => {
    const { root } = repo();
    midEdit(root);
    writeFileSync(join(root, 'src/closed.txt'), 'closed\n', { mode: 0o000 });
    writeFileSync(join(root, '.gitignore'), 'ignored.txt\n.env.local\n');
    writeFileSync(join(root, '.env.local'), 'KEY=2\n');

    const { checkout } = await copyOf(root);
    const said = await missingIn(root, checkout.dir);

    expect(readFileSync(join(checkout.dir, 'src/a.txt'), 'utf8')).toBe('person\n');
    expect(said.sort()).toEqual(['.env', '.env.local', 'src/closed.txt']);
    expect(await missingNote(root, checkout.dir)).toContain('.env.local');
  });

  it('forgets the mark when the copy is discarded from the review', async () => {
    const { top, root } = repo();
    midEdit(root);
    const { checkout } = await copyOf(root);

    await treeReview(nodeGit(top, ENV)).discard(checkout.home, true);

    expect(sh(root, 'for-each-ref', 'refs/feega')).toBe('');
  });

  it('is not merged as a branch, which would bring back work the person threw away', async () => {
    const { top, root } = repo();
    writeFileSync(join(root, 'src/a.txt'), 'person\n');
    const { worktrees, checkout } = await copyOf(root);
    writeFileSync(join(checkout.dir, 'src/b.txt'), 'agent\n');
    await worktrees.delta(checkout);
    sh(top, 'checkout', '-q', '--', 'src/a.txt');
    const review = treeReview(nodeGit(top, ENV));

    expect((await review.show('main', checkout.home))?.files.map((file) => file.path)).toEqual(['src/b.txt']);
    expect((await review.merge('main', checkout.home, MergeMode.Commit)).outcome).toBe(BranchOutcome.Failed);
    expect(readFileSync(join(root, 'src/a.txt'), 'utf8')).toBe('a\n');
  });
});
