import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PrState, ToView, type PrView, type ViewMessage } from '../messages';
import type { PullState } from './github-account';
import { nodeGit } from './node-git';
import { githubRepoOf, prConflicts } from './pr-conflicts';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };

const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const tmp = (name: string) => realpathSync(mkdtempSync(join(tmpdir(), `feega-${name}-`)));
const commit = (cwd: string, file: string, text: string, message: string) => {
  writeFileSync(join(cwd, file), text);
  sh(cwd, 'add', '-A');
  sh(cwd, 'commit', '-m', message);
};

const CONFLICTING: PullState = { number: 7, url: 'https://github.com/ada/shop/pull/7', base: 'main', mergeable: false, state: 'dirty' };

function setup() {
  const remote = tmp('remote');
  sh(remote, 'init', '--bare', '-b', 'main');
  const work = tmp('work');
  sh(work, 'init', '-b', 'main');
  sh(work, 'remote', 'add', 'origin', remote);
  commit(work, 'Hero.svelte', '<h1>a</h1>\n', 'first');
  commit(work, 'Other.svelte', '<p>a</p>\n', 'second');
  sh(work, 'push', '-u', 'origin', 'main');
  sh(work, 'checkout', '-b', 'feat');
  commit(work, 'Hero.svelte', '<h1>mine</h1>\n', 'Mine');
  commit(work, 'Other.svelte', '<p>mine</p>\n', 'Mine other');
  sh(work, 'push', '-u', 'origin', 'feat');
  sh(work, 'config', `url.${remote}.insteadOf`, 'https://github.com/ada/shop.git');
  sh(work, 'remote', 'set-url', 'origin', 'https://github.com/ada/shop.git');

  return { remote, work };
}

const moveBase = (remote: string, file: string, text: string) => {
  const other = tmp('other');
  sh(other, 'clone', remote, '.');
  commit(other, file, text, 'base moved');
  sh(other, 'push', 'origin', 'main');
};

function rig(work: string, pull: (repo: string, branch: string) => Promise<PullState | null>) {
  const sent: ViewMessage[] = [];
  const asked: string[][] = [];
  const watch = prConflicts({ run: nodeGit(work, ENV), pull: async (repo, branch) => (asked.push([repo, branch]), pull(repo, branch)), post: (m) => void sent.push(m) });
  const view = () => (sent.filter((m) => m.kind === ToView.GitPr).at(-1) as { view: PrView }).view;

  return { watch, view, asked };
}

describe('reading the repository from a remote url', () => {
  it.each([
    ['https://github.com/ada/shop.git', 'ada/shop'],
    ['git@github.com:ada/shop.git', 'ada/shop'],
    ['ssh://git@github.com/ada/shop', 'ada/shop'],
    ['https://gitlab.com/ada/shop.git', null],
    ['/srv/git/shop.git', null]
  ])('%s is %s', (url, repo) => {
    expect(githubRepoOf(url)).toBe(repo);
  });
});

describe('pull request conflicts in the editor', () => {
  it('lists the conflicting files when GitHub says the pull request cannot merge', async () => {
    const { remote, work } = setup();
    moveBase(remote, 'Hero.svelte', '<h1>theirs</h1>\n');
    const { watch, view, asked } = rig(work, async () => CONFLICTING);
    await watch.refresh();

    expect(asked).toEqual([['ada/shop', 'feat']]);
    expect(view()).toEqual({ state: PrState.Conflicts, number: 7, url: CONFLICTING.url, base: 'main', files: ['Hero.svelte'] });
  });

  it('leaves the working tree and the branch untouched while it looks', async () => {
    const { remote, work } = setup();
    moveBase(remote, 'Hero.svelte', '<h1>theirs</h1>\n');
    const before = sh(work, 'rev-parse', 'HEAD');
    const { watch } = rig(work, async () => CONFLICTING);
    await watch.refresh();

    expect(sh(work, 'rev-parse', 'HEAD')).toBe(before);
    expect(sh(work, 'status', '--porcelain')).toBe('');
  });

  it('lists every conflicting file', async () => {
    const { remote, work } = setup();
    const other = tmp('other');
    sh(other, 'clone', remote, '.');
    writeFileSync(join(other, 'Hero.svelte'), '<h1>theirs</h1>\n');
    commit(other, 'Other.svelte', '<p>theirs</p>\n', 'base moved');
    sh(other, 'push', 'origin', 'main');
    const { watch, view } = rig(work, async () => CONFLICTING);
    await watch.refresh();

    expect(view().files.sort()).toEqual(['Hero.svelte', 'Other.svelte']);
  });

  it('shows nothing when the pull request merges cleanly', async () => {
    const { work } = setup();
    const { watch, view } = rig(work, async () => ({ ...CONFLICTING, mergeable: true, state: 'clean' }));
    await watch.refresh();

    expect(view().state).toBe(PrState.Clean);
  });

  it('shows nothing while GitHub has not computed the state yet', async () => {
    const { work } = setup();
    const { watch, view } = rig(work, async () => ({ ...CONFLICTING, mergeable: null, state: 'unknown' }));
    await watch.refresh();

    expect(view().state).toBe(PrState.None);
  });

  it('shows nothing for a branch without a pull request', async () => {
    const { work } = setup();
    const { watch, view } = rig(work, async () => null);
    await watch.refresh();

    expect(view()).toMatchObject({ state: PrState.None, files: [] });
  });

  it('keeps quiet and shows nothing when GitHub cannot be reached', async () => {
    const { work } = setup();
    const { watch, view } = rig(work, async () => {
      throw new Error('offline');
    });
    await watch.refresh();

    expect(view().state).toBe(PrState.None);
  });

  it('does not ask GitHub about a remote that is not on GitHub', async () => {
    const { remote, work } = setup();
    sh(work, 'remote', 'set-url', 'origin', remote);
    const { watch, view, asked } = rig(work, async () => CONFLICTING);
    await watch.refresh();

    expect(asked).toEqual([]);
    expect(view().state).toBe(PrState.None);
  });

  it('hands the agent the pull request, the base and the files to resolve', async () => {
    const { remote, work } = setup();
    moveBase(remote, 'Hero.svelte', '<h1>theirs</h1>\n');
    const { watch } = rig(work, async () => CONFLICTING);
    await watch.refresh();
    const prompt = watch.prompt();

    expect(prompt).toContain('#7');
    expect(prompt).toContain('main');
    expect(prompt).toContain('Hero.svelte');
    expect(prompt).toMatch(/never force push/i);
  });

  it('has no prompt without conflicts', async () => {
    const { work } = setup();
    const { watch } = rig(work, async () => null);
    await watch.refresh();

    expect(watch.prompt()).toBeNull();
  });
});
