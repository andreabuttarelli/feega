import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gitWorktrees } from './git-worktrees';
import { agentRuns } from './runs';
import { fileRunStore } from './run-store';
import { RunStatus, type RunView } from './run-view';

const everything = () => true;
const nothing = () => false;
const made: string[] = [];

function project() {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-keep-')));
  made.push(parent);
  const home = join(parent, 'home');
  mkdirSync(home);
  const env = { ...process.env, HOME: home, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
  const root = join(parent, 'site');
  mkdirSync(join(root, 'src'), { recursive: true });
  sh(root, 'init', '-q', '-b', 'main');
  writeFileSync(join(root, 'src/card.css'), '.card {\n  color: red;\n}\n');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-q', '-m', 'first');
  const head = sh(root, 'rev-parse', 'HEAD');
  const saved = join(parent, 'runs');
  const posts: RunView[][] = [];
  let ids = 0;
  const open = (store = true) =>
    agentRuns({
      worktrees: gitWorktrees(root, env),
      store: store ? fileRunStore(saved, root) : undefined,
      base: async () => head,
      working: async () => null,
      apply: async () => ({ ok: true }),
      post: (views) => void posts.push(structuredClone(views)),
      newId: () => `run${++ids}`
    });

  return { root, saved, posts, open, head, sh, worktrees: gitWorktrees(root, env), branches: () => sh(root, 'branch', '--list', 'feega/*'), view: (id: string) => posts.at(-1)?.find((run) => run.id === id) };
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('work waiting for review is never removed on its own', () => {
  it('survives the editor closing with "only while the editor is open"', async () => {
    const t = project();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'blue'))!;
    first.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  color: blue;\n}\n');
    await first.ended('chat-1', { summary: 'Made it blue.', plan: [] });

    await first.closeAll(nothing);

    expect(existsSync(checkout.dir)).toBe(true);
    expect(t.branches()).toContain(checkout.branch);
    const second = t.open();
    await second.restored();
    expect(t.view('run1')).toMatchObject({ status: RunStatus.Review });
    expect(t.view('run1')!.files.map((file) => file.path)).toEqual(['src/card.css']);
  });

  it('survives when the agent was still writing and nothing was committed', async () => {
    const t = project();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'blue'))!;
    first.attach('run1', 'chat-1');
    first.began('chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  color: blue;\n}\n');

    await first.closeAll(nothing);

    expect(readFileSync(join(checkout.dir, 'src/card.css'), 'utf8')).toContain('blue');
    expect(t.branches()).toContain(checkout.branch);
  });

  it('is found again from git when the store of saved runs reads empty', async () => {
    const t = project();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'blue'))!;
    first.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  color: blue;\n}\n');
    await first.ended('chat-1', { summary: 'Made it blue.', plan: [] });
    await first.closeAll(everything);
    rmSync(t.saved, { recursive: true, force: true });

    const second = t.open();
    await second.sweep();

    expect(existsSync(checkout.dir)).toBe(true);
    expect(t.branches()).toContain(checkout.branch);
    expect(second.list().map((run) => [run.id, run.status])).toEqual([['run1', RunStatus.Review]]);
    expect(second.list()[0].files.map((file) => file.path)).toEqual(['src/card.css']);
  });

  it('is found again after a crash that left no store at all', async () => {
    const t = project();
    const checkout = await t.worktrees.add('old', t.head);
    writeFileSync(join(checkout.dir, 'src/new.txt'), 'new\n');

    const runs = t.open(false);
    await runs.sweep();

    expect(existsSync(checkout.dir)).toBe(true);
    expect(runs.list().map((run) => run.id)).toEqual(['old']);
  });

  it('still cleans an empty worktree left behind', async () => {
    const t = project();
    const checkout = await t.worktrees.add('old', t.head);

    await t.open().sweep();

    expect(existsSync(checkout.dir)).toBe(false);
    expect(t.branches()).toBe('');
  });

  it('is removed only when the person rejects it', async () => {
    const t = project();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'blue'))!;
    first.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), 'x\n');
    await first.ended('chat-1', { summary: 'x', plan: [] });

    await first.reject('run1');

    expect(existsSync(checkout.dir)).toBe(false);
    expect(t.branches()).toBe('');
  });
});

describe('held', () => {
  it('reports nothing for an untouched worktree and its changes once there are any', async () => {
    const t = project();
    const checkout = await t.worktrees.add('one', t.head);

    expect(await t.worktrees.held(checkout)).toBeNull();

    writeFileSync(join(checkout.dir, 'src/a.txt'), 'a\n');

    expect(await t.worktrees.held(checkout)).toMatchObject({ id: 'one', base: t.head });
  });

  it('keeps a branch that holds commits even when its folder is gone', async () => {
    const t = project();
    const checkout = await t.worktrees.add('one', t.head);
    writeFileSync(join(checkout.dir, 'src/a.txt'), 'a\n');
    t.sh(checkout.dir, 'add', '-A');
    t.sh(checkout.dir, 'commit', '-q', '-m', 'work');
    rmSync(checkout.home, { recursive: true, force: true });

    expect(await t.worktrees.held(checkout)).not.toBeNull();
  });

  it('lets go of a branch whose commits already live elsewhere', async () => {
    const t = project();
    const checkout = await t.worktrees.add('one', t.head);
    writeFileSync(join(checkout.dir, 'src/a.txt'), 'a\n');
    t.sh(checkout.dir, 'add', '-A');
    t.sh(checkout.dir, 'commit', '-q', '-m', 'work');
    t.sh(t.root, 'merge', '-q', '--ff-only', checkout.branch);

    expect(await t.worktrees.held(checkout)).toBeNull();
  });
});
