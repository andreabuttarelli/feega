import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gitWorktrees } from './git-worktrees';
import { agentRuns } from './runs';
import { runRouter } from './run-router';
import { RunStatus, type RunView } from './run-view';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const made: string[] = [];

function setup() {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'feega-router-')));
  made.push(folder);
  const repos = ['landing', 'app'].map((name) => {
    const root = join(folder, name);
    mkdirSync(join(root, 'src'), { recursive: true });
    sh(root, 'init', '-q', '-b', 'main');
    writeFileSync(join(root, 'src/page.html'), `<h1>${name}</h1>\n`);
    sh(root, 'add', '-A');
    sh(root, 'commit', '-q', '-m', 'first');

    return root;
  });
  const [landing, app] = repos;
  let now = landing;
  let ids = 0;
  const posts: RunView[][] = [];
  const applied: string[] = [];
  const router = runRouter({
    current: () => now,
    post: (runs) => void posts.push(structuredClone(runs)),
    make: (project, post) =>
      agentRuns({
        worktrees: gitWorktrees(project, ENV),
        base: async () => sh(project, 'rev-parse', 'HEAD'),
        working: async (folder, path) => {
          const at = folder ?? project;

          return existsSync(join(at, path)) ? readFileSync(join(at, path)) : null;
        },
        apply: async (folder, changes) => {
          const at = folder ?? project;
          for (const change of changes) {
            applied.push(`${at}:${change.path}`);
            writeFileSync(join(at, change.path), change.after ?? '');
          }

          return { ok: true };
        },
        branch: async () => 'main',
        post,
        newId: () => `run${++ids}`
      })
  });

  return { landing, app, router, posts, applied, switchTo: (root: string) => void (now = root), shown: () => posts.at(-1) ?? [] };
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('runs across the repos of a workspace', () => {
  it('opens the worktree in the repo of the project that is current', async () => {
    const t = setup();
    t.switchTo(t.app);

    const checkout = await t.router.begin('Claude Code', 'fix the api');

    expect(sh(t.app, 'branch', '--list', 'feega/*')).toContain(checkout!.branch);
    expect(sh(t.landing, 'branch', '--list', 'feega/*')).toBe('');
  });

  it('still removes the worktree from its own repo after the user moves to another project', async () => {
    const t = setup();
    const checkout = await t.router.begin('Claude Code', 'change the hero');
    t.router.attach(checkout!.id, 'chat1');
    t.switchTo(t.app);

    await t.router.reject(checkout!.id);

    expect(existsSync(checkout!.dir)).toBe(false);
    expect(sh(t.landing, 'branch', '--list', 'feega/*')).toBe('');
  });

  it('gives a chat a second worktree in another repo, while the first stays its own directory', async () => {
    const t = setup();
    const first = await t.router.begin('Claude Code', 'api and page');
    t.router.attach(first!.id, 'chat1');

    const second = await t.router.extend('chat1', t.app);

    expect(t.router.dirOf('chat1')).toBe(first!.dir);
    expect(t.router.dirsOf('chat1')).toEqual([first!.dir, second!.dir]);
    expect(sh(t.app, 'branch', '--list', 'feega/*')).toContain(second!.branch);
    expect(t.shown().map((run) => run.branch).sort()).toEqual([first!.branch, second!.branch].sort());
  });

  it('hands the first worktree back when the chat asks for the repo it already runs in', async () => {
    const t = setup();
    const first = await t.router.begin('Claude Code', 'both');
    t.router.attach(first!.id, 'chat1');

    const again = await t.router.extend('chat1', t.landing);

    expect(again!.dir).toBe(first!.dir);
    expect(t.router.dirsOf('chat1')).toEqual([first!.dir]);
  });

  it('hands out the same worktree when the chat asks for a repo twice', async () => {
    const t = setup();
    const first = await t.router.begin('Claude Code', 'both');
    t.router.attach(first!.id, 'chat1');

    const a = await t.router.extend('chat1', t.app);
    const b = await t.router.extend('chat1', t.app);

    expect(b!.dir).toBe(a!.dir);
  });

  it('offers each repo its own changes for review, and drops the worktree nothing was written in', async () => {
    const t = setup();
    const first = await t.router.begin('Claude Code', 'both');
    t.router.attach(first!.id, 'chat1');
    const second = await t.router.extend('chat1', t.app);
    writeFileSync(join(second!.dir, 'src/page.html'), '<h1>new</h1>\n');

    await t.router.ended('chat1', { summary: 'api changed', plan: [] });

    expect(t.shown().map((run) => [run.branch, run.status])).toEqual([[second!.branch, RunStatus.Review]]);
    expect(existsSync(first!.dir)).toBe(false);
  });

  it('forgets the worktree of a stopped run that wrote nothing, and keeps the one that did', async () => {
    const t = setup();
    const first = await t.router.begin('Claude Code', 'both');
    t.router.attach(first!.id, 'chat1');
    const second = await t.router.extend('chat1', t.app);
    writeFileSync(join(second!.dir, 'src/page.html'), '<h1>new</h1>\n');

    await t.router.stopped('chat1');

    expect(existsSync(first!.dir)).toBe(false);
    expect(existsSync(second!.dir)).toBe(true);
    expect(t.router.dirsOf('chat1')).toEqual([second!.dir]);
  });

  it('applies approved changes to the repo they belong to', async () => {
    const t = setup();
    const first = await t.router.begin('Claude Code', 'both');
    t.router.attach(first!.id, 'chat1');
    const second = await t.router.extend('chat1', t.app);
    writeFileSync(join(second!.dir, 'src/page.html'), '<h1>new</h1>\n');
    await t.router.ended('chat1', { summary: 'api changed', plan: [] });
    t.switchTo(t.landing);

    await t.router.approve(second!.id);

    expect(readFileSync(join(t.app, 'src/page.html'), 'utf8')).toBe('<h1>new</h1>\n');
    expect(readFileSync(join(t.landing, 'src/page.html'), 'utf8')).toBe('<h1>landing</h1>\n');
  });
});
