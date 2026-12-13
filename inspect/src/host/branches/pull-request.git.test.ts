import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BranchOutcome, PullDraft, PullPush, PullRoute, PullStatus } from '../../messages';
import { nodeGit } from '../node-git';
import { pullRequests } from './pull-request';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const tmp = (name: string) => realpathSync(mkdtempSync(join(tmpdir(), `feega-${name}-`)));
const PR_URL = 'https://github.com/acme/shop/pull/3';

function repo() {
  const root = tmp('pr');
  const bare = tmp('bare');
  sh(bare, 'init', '--bare', '-b', 'main');
  sh(root, 'init', '-b', 'main');
  writeFileSync(join(root, 'hero.txt'), 'main\n');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-m', 'First');
  sh(root, 'remote', 'add', 'origin', 'git@github.com:acme/shop.git');
  sh(root, 'remote', 'set-url', '--push', 'origin', bare);
  sh(root, 'push', 'origin', 'main');
  sh(root, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  sh(root, 'switch', '-c', 'feat/hero');
  writeFileSync(join(root, 'hero.txt'), 'hero\n');
  sh(root, 'commit', '-am', 'Hero copy');
  const made: string[][] = [];
  const gh = async (args: string[]) => (args[0] === 'pr' && args[1] === 'create' ? (made.push(args), { code: 0, out: `${PR_URL}\n`, err: '' }) : { code: 0, out: args[0] === 'pr' ? '[]' : '', err: '' });

  return { root, bare, made, pulls: pullRequests({ run: nodeGit(root, ENV), gh }) };
}

describe('a real repository with a bare origin', () => {
  it('is ready and not pushed for a new branch, with the commit list as the body', async () => {
    const { pulls } = repo();

    expect(await pulls.view()).toMatchObject({ status: PullStatus.Ready, branch: 'feat/hero', base: 'main', pushed: false, title: 'Hero copy', body: '- Hero copy', route: PullRoute.Gh });
  });

  it('refuses without a push, pushes with upstream when asked, then creates', async () => {
    const { root, bare, made, pulls } = repo();
    const form = { base: 'main', title: 'Hero copy', body: '- Hero copy', draft: PullDraft.No, push: PullPush.Skip };

    expect((await pulls.create(form)).outcome).toBe(BranchOutcome.Failed);
    expect(sh(bare, 'branch', '--list', 'feat/hero')).toBe('');

    const out = await pulls.create({ ...form, push: PullPush.Push });

    expect(out).toEqual({ outcome: BranchOutcome.Done, text: `Opened pull request: ${PR_URL}`, url: PR_URL });
    expect(sh(bare, 'rev-parse', 'feat/hero')).toBe(sh(root, 'rev-parse', 'HEAD'));
    expect(sh(root, 'rev-parse', '--abbrev-ref', 'feat/hero@{u}')).toBe('origin/feat/hero');
    expect(made).toHaveLength(1);
    expect((await pulls.view()).pushed).toBe(true);
  });

  it('does not rewrite the remote when it moved on, because a push never forces', async () => {
    const { root, bare, pulls } = repo();
    sh(root, 'push', '-u', 'origin', 'feat/hero');
    const other = tmp('other');
    sh(other, 'clone', '-q', '-b', 'feat/hero', bare, '.');
    writeFileSync(join(other, 'other.txt'), 'x\n');
    sh(other, 'add', '-A');
    sh(other, 'commit', '-m', 'Other work');
    sh(other, 'push', '-q', 'origin', 'feat/hero');
    sh(root, 'commit', '--allow-empty', '-m', 'Mine');

    const out = await pulls.create({ base: 'main', title: 'T', body: '', draft: PullDraft.No, push: PullPush.Push });

    expect(out.outcome).toBe(BranchOutcome.Failed);
    expect(sh(bare, 'log', '-1', '--format=%s', 'feat/hero')).toBe('Other work');
  });

  it('refuses a branch with nothing ahead of the base', async () => {
    const { root, pulls } = repo();
    sh(root, 'switch', '-c', 'empty', 'main');

    expect(await pulls.view()).toMatchObject({ status: PullStatus.Refused, reason: 'empty has no commits ahead of main. Commit your changes first.' });
  });

  it('refuses on the default branch', async () => {
    const { root, pulls } = repo();
    sh(root, 'switch', 'main');

    expect((await pulls.view()).status).toBe(PullStatus.Refused);
  });
});
