import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { RefType } from '../../git-ref';
import { runnerOf, type Runner } from '../git-runner';
import { gitRefs } from './git-refs';

const STUBS = fileURLToPath(new URL('../../../test/stubs', import.meta.url));
const PULL = { type: 'PullRequest', number: 12, title: 'Fix login', state: 'OPEN', author: { login: 'ana' }, files: [{ path: 'src/a.ts' }, { path: 'src/b.ts' }], url: 'https://github.com/acme/site/pull/12', headRefName: 'feat/login', isCrossRepository: false, headRepositoryOwner: { login: 'acme' } };
const FORK = { ...PULL, number: 13, title: 'Patch from a fork', author: { login: 'mallory' }, headRefName: 'patch-1', isCrossRepository: true, headRepositoryOwner: { login: 'mallory' }, url: 'https://github.com/acme/site/pull/13' };
const ISSUE = { type: 'Issue', number: 14, title: 'Crash on start', state: 'CLOSED', author: { login: 'bo' }, url: 'https://github.com/acme/site/issues/14' };
const ITEMS = { 12: PULL, 13: FORK, 14: ISSUE };

type Fixture = { root: string; first: string; second: string; tree: string; data: string };

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'Ana', GIT_AUTHOR_EMAIL: 'a@x.dev', GIT_COMMITTER_NAME: 'Ana', GIT_COMMITTER_EMAIL: 'a@x.dev' } }).trim();

let fixture: Fixture;

beforeAll(() => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'refs-')));
  const root = join(home, 'site');
  const bare = join(home, 'bare.git');
  mkdirSync(root);
  git(root, 'init', '-q', '-b', 'main');
  writeFileSync(join(root, 'a.txt'), 'a\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'First commit');
  const first = git(root, 'rev-parse', 'HEAD');
  git(root, 'switch', '-q', '-c', 'feat/login');
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/a.ts'), 'x\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'Add login');
  const second = git(root, 'rev-parse', 'HEAD');
  git(root, 'switch', '-q', 'main');
  git(root, 'branch', 'release-2');
  const tree = join(home, 'site-wt');
  git(root, 'worktree', 'add', '-q', '-b', 'wt-branch', tree);
  git(home, 'init', '-q', '--bare', bare);
  git(root, 'push', '-q', bare, 'feat/login:refs/pull/12/head', 'feat/login:refs/pull/13/head');
  git(root, 'remote', 'add', 'origin', 'https://github.com/acme/site.git');
  git(root, 'config', `url.${bare}.insteadOf`, 'https://github.com/acme/site.git');
  const data = join(home, 'gh.json');
  writeFileSync(data, JSON.stringify({ items: ITEMS }));
  fixture = { root, first, second, tree, data };
});

const envOf = (mode = 'ok') => ({ ...process.env, PATH: `${STUBS}:${process.env.PATH}`, STUB_GH_DATA: fixture.data, STUB_GH_MODE: mode });

type Calls = { git: string[][]; gh: string[][] };

function refs(options: { mode?: string; env?: NodeJS.ProcessEnv; now?: () => number; remote?: boolean } = {}) {
  const calls: Calls = { git: [], gh: [] };
  const counted = (runner: Runner, log: string[][]): Runner => ({ ...runner, run: (cwd, args, env, input) => (log.push(args), runner.run(cwd, args, env, input)) });
  const env = options.env ?? envOf(options.mode);
  const host = gitRefs({ root: () => fixture.root, git: counted(runnerOf('git', env), calls.git), gh: counted(runnerOf('gh', env), calls.gh), now: options.now ?? Date.now });

  return { host, calls };
}

describe('what exists in the repository', () => {
  it('finds branches, worktrees, commits, pull requests and issues', async () => {
    const found = await refs().host.lookup(['feat/login', 'release-2', 'site-wt', fixture.second.slice(0, 9), '#12', '#14']);

    expect(found['feat/login']?.type).toBe(RefType.Branch);
    expect(found['release-2']?.type).toBe(RefType.Branch);
    expect(found['site-wt']?.type).toBe(RefType.Worktree);
    expect(found[fixture.second.slice(0, 9)]?.type).toBe(RefType.Commit);
    expect(found['#12']).toEqual({ type: RefType.Pull, title: 'Fix login' });
    expect(found['#14']).toEqual({ type: RefType.Issue, title: 'Crash on start' });
  });

  it('leaves what does not exist as text', async () => {
    const found = await refs().host.lookup(['nope/branch', 'deadbeef1', '#1', '#99']);

    expect(found).toEqual({ 'nope/branch': null, deadbeef1: null, '#1': null, '#99': null });
  });

  it('asks one git process for all the commits and one gh process for all the numbers', async () => {
    const { host, calls } = refs();
    await host.lookup([fixture.first.slice(0, 8), fixture.second.slice(0, 8), 'abcdef0', '#12', '#13', '#14', '#15']);

    expect(calls.git.filter((args) => args[0] === 'cat-file')).toHaveLength(1);
    expect(calls.gh).toHaveLength(1);
  });

  it('remembers for a short time, then asks again', async () => {
    let at = 1000;
    const { host, calls } = refs({ now: () => at });
    await host.lookup(['#12', 'feat/login']);
    const before = calls.git.length + calls.gh.length;
    await host.lookup(['#12', 'feat/login']);

    expect(calls.git.length + calls.gh.length).toBe(before);

    at += 120_000;
    await host.lookup(['#12', 'feat/login']);

    expect(calls.git.length + calls.gh.length).toBeGreaterThan(before);
  });

  it('keeps branches and commits when gh is missing, and leaves numbers as text', async () => {
    const { host, calls } = refs({ env: { ...process.env, PATH: '/usr/bin:/bin' } });
    const found = await host.lookup(['feat/login', '#12']);

    expect(found['feat/login']?.type).toBe(RefType.Branch);
    expect(found['#12']).toBeNull();
    expect(calls.gh.length).toBeLessThanOrEqual(1);
  });

  it.each(['signedout', 'offline'])('keeps the local ones when gh is %s', async (mode) => {
    const found = await refs({ mode }).host.lookup(['feat/login', '#12']);

    expect(found['feat/login']?.type).toBe(RefType.Branch);
    expect(found['#12']).toBeNull();
  });

  it('leaves numbers as text when the repository has no GitHub remote', async () => {
    const other = realpathSync(mkdtempSync(join(tmpdir(), 'refs-local-')));
    git(other, 'init', '-q', '-b', 'main');
    writeFileSync(join(other, 'a'), 'a');
    git(other, 'add', '-A');
    git(other, 'commit', '-q', '-m', 'x');
    const env = envOf();
    const calls: string[][] = [];
    const gh = runnerOf('gh', env);
    const host = gitRefs({ root: () => other, git: runnerOf('git', env), gh: { ...gh, run: (cwd, args, e, input) => (calls.push(args), gh.run(cwd, args, e, input)) }, now: Date.now });

    expect((await host.lookup(['#12', 'main']))['#12']).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe('what may reach git and gh', () => {
  it('never passes a value that is not a plain reference', async () => {
    const { host, calls } = refs();
    const hostile = ['--upload-pack=touch /tmp/pwned', '-rf', 'a;b', '$(id)', '`id`', '#12; rm -rf', 'a b', '../x'];
    const found = await host.lookup(hostile);

    expect(Object.values(found).every((one) => one === null)).toBe(true);
    for (const value of hostile) {
      expect(JSON.stringify([...calls.git, ...calls.gh])).not.toContain(JSON.stringify(value).slice(1, -1));
    }
  });

  it('refuses a hostile token for a card and for seeing it', async () => {
    const { host } = refs();

    expect(await host.card('--output=x')).toBeNull();
    expect((await host.see('--output=x', true)).rev).toBeNull();
  });
});

describe('the card', () => {
  it('describes a pull request', async () => {
    expect(await refs().host.card('#12')).toEqual({ token: '#12', type: RefType.Pull, title: 'Fix login', state: 'OPEN', author: 'ana', files: ['src/a.ts', 'src/b.ts'], url: 'https://github.com/acme/site/pull/12', fork: null });
  });

  it('says when a pull request comes from a fork', async () => {
    expect((await refs().host.card('#13'))?.fork).toBe('mallory');
  });

  it('describes an issue', async () => {
    const card = await refs().host.card('#14');

    expect(card).toMatchObject({ type: RefType.Issue, title: 'Crash on start', state: 'CLOSED', author: 'bo', files: [] });
  });

  it('describes a commit from local git', async () => {
    const card = await refs().host.card(fixture.second.slice(0, 9));

    expect(card).toMatchObject({ type: RefType.Commit, title: 'Add login', author: 'Ana', files: ['src/a.ts'], url: `https://github.com/acme/site/commit/${fixture.second}` });
  });

  it('describes a branch from local git', async () => {
    expect(await refs().host.card('feat/login')).toMatchObject({ type: RefType.Branch, title: 'feat/login', author: 'Ana', url: 'https://github.com/acme/site/tree/feat/login' });
  });

  it('has no url for a branch when there is no GitHub remote', async () => {
    const env = envOf();
    const other = realpathSync(mkdtempSync(join(tmpdir(), 'refs-nourl-')));
    git(other, 'init', '-q', '-b', 'main');
    writeFileSync(join(other, 'a'), 'a');
    git(other, 'add', '-A');
    git(other, 'commit', '-q', '-m', 'x');
    const host = gitRefs({ root: () => other, git: runnerOf('git', env), gh: runnerOf('gh', env), now: Date.now });

    expect((await host.card('main'))?.url).toBeNull();
  });
});

describe('seeing it in Feega', () => {
  it('gives the branch to open next to the current one', async () => {
    expect(await refs().host.see('feat/login', false)).toEqual({ token: 'feat/login', rev: 'feat/login', path: null, reason: null });
  });

  it('gives the folder of a worktree', async () => {
    expect(await refs().host.see('site-wt', false)).toMatchObject({ rev: null, path: fixture.tree });
  });

  it('gives a commit as it is', async () => {
    expect((await refs().host.see(fixture.second.slice(0, 9), false)).rev).toBe(fixture.second.slice(0, 9));
  });

  it('uses the local branch of a pull request', async () => {
    const seen = await refs().host.see('#12', false);

    expect(seen.rev).toBe('feat/login');
  });

  it('will not show a pull request from a fork before the person confirms', async () => {
    const { host, calls } = refs();
    const refused = await host.see('#13', false);

    expect(refused.rev).toBeNull();
    expect(refused.reason).toContain('fork');
    expect(calls.git.some((args) => args[0] === 'fetch')).toBe(false);

    const allowed = await host.see('#13', true);

    expect(allowed.rev).toBe('refs/feega/pr-13');
    expect(git(fixture.root, 'rev-parse', '--verify', 'refs/feega/pr-13')).toBe(fixture.second);
  });

  it('has nothing to show for an issue', async () => {
    expect((await refs().host.see('#14', false)).rev).toBeNull();
  });
});
