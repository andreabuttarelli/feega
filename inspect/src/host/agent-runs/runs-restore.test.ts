import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gitWorktrees } from './git-worktrees';
import { agentRuns } from './runs';
import { fileRunStore, savedProjects } from './run-store';
import { RunStatus, type RunView } from './run-view';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const made: string[] = [];

const everything = () => true;
const nothing = () => false;

function project() {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-restore-')));
  made.push(parent);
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
  const open = (alive?: (chat: string) => boolean) =>
    agentRuns({
      alive,
      worktrees: gitWorktrees(root, ENV),
      store: fileRunStore(saved, root),
      base: async () => head,
      working: async () => null,
      apply: async () => ({ ok: true }),
      post: (views) => void posts.push(structuredClone(views)),
      newId: () => `run${++ids}`
    });

  return { root, saved, posts, open, view: (id: string) => posts.at(-1)?.find((run) => run.id === id) };
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('runs that outlive the editor', () => {
  it('comes back as a review row with its files when the run finished while nobody was attached', async () => {
    const t = project();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'redden'))!;
    first.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  color: blue;\n}\n');
    await first.ended('chat-1', { summary: 'Made it blue.', plan: [] });
    await first.closeAll(everything);

    const second = t.open();
    await second.restored();

    expect(t.view('run1')).toMatchObject({ status: RunStatus.Review, chat: 'chat-1', summary: 'Made it blue.', branch: checkout.branch });
    expect(t.view('run1')!.files.map((file) => file.path)).toEqual(['src/card.css']);
    expect(existsSync(checkout.dir)).toBe(true);
    expect(second.dirOf('chat-1')).toBe(checkout.dir);
  });

  it('comes back working while the agent still is, then turns into a review when it ends', async () => {
    const t = project();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'redden'))!;
    first.attach('run1', 'chat-1');
    first.began('chat-1');
    await first.closeAll(everything);
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  color: green;\n}\n');

    const second = t.open();
    await second.restored();
    expect(t.view('run1')!.status).toBe(RunStatus.Working);
    await second.ended('chat-1', { summary: 'Green.', plan: [] });

    expect(t.view('run1')).toMatchObject({ status: RunStatus.Review, summary: 'Green.' });
    expect(t.view('run1')!.files).toHaveLength(1);
  });

  it('comes back interrupted when the agent did not survive the restart, and nothing starts it again', async () => {
    const t = project();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'redden'))!;
    first.attach('run1', 'chat-1');
    first.began('chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  color: green;\n}\n');
    await first.closeAll(everything);

    const second = t.open(() => false);
    await second.restored();

    expect(t.view('run1')).toMatchObject({ status: RunStatus.Interrupted, chat: 'chat-1', prompt: 'redden', branch: checkout.branch });
    expect(t.view('run1')!.note).toMatch(/host restarted.*nothing was started again/i);
    expect(existsSync(checkout.dir)).toBe(true);
    expect(readFileSync(join(checkout.dir, 'src/card.css'), 'utf8')).toContain('green');
  });

  it('stays interrupted across a second restart, and can be discarded but not applied', async () => {
    const t = project();
    const first = t.open();
    await first.begin('Claude Code', 'redden');
    first.attach('run1', 'chat-1');
    first.began('chat-1');
    await first.closeAll(everything);
    const second = t.open(() => false);
    await second.restored();
    await second.closeAll(everything);

    const third = t.open(() => true);
    await third.restored();
    await third.approve('run1');

    expect(t.view('run1')!.status).toBe(RunStatus.Interrupted);

    await third.reject('run1');

    expect(third.list()).toEqual([]);
  });

  it('keeps a run working when its agent is still alive after the restart', async () => {
    const t = project();
    const first = t.open();
    await first.begin('Claude Code', 'redden');
    first.attach('run1', 'chat-1');
    first.began('chat-1');
    await first.closeAll(everything);

    const second = t.open((chat) => chat === 'chat-1');
    await second.restored();

    expect(t.view('run1')!.status).toBe(RunStatus.Working);
  });

  it('is not swept away as a leftover worktree', async () => {
    const t = project();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'redden'))!;
    first.attach('run1', 'chat-1');
    await first.closeAll(everything);

    const second = t.open();
    await second.sweep();

    expect(existsSync(checkout.dir)).toBe(true);
  });

  it('forgets a run it was not asked to keep, and removes its worktree', async () => {
    const t = project();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'redden'))!;
    first.attach('run1', 'chat-1');
    await first.closeAll(nothing);

    const second = t.open();
    await second.restored();

    expect(t.view('run1')).toBeUndefined();
    expect(existsSync(checkout.dir)).toBe(false);
    expect(savedProjects(t.saved)).toEqual([]);
  });

  it('forgets a saved run whose worktree is gone', async () => {
    const t = project();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'redden'))!;
    first.attach('run1', 'chat-1');
    await first.closeAll(everything);
    rmSync(checkout.dir, { recursive: true, force: true });
    sh(t.root, 'worktree', 'prune');

    const second = t.open();
    await second.restored();

    expect(second.list()).toEqual([]);
    expect(savedProjects(t.saved)).toEqual([]);
    expect(readFileSync(join(t.root, 'src/card.css'), 'utf8')).toContain('red');
  });

  it('rejecting a restored run removes its worktree for good', async () => {
    const t = project();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'redden'))!;
    first.attach('run1', 'chat-1');
    await first.closeAll(everything);
    const second = t.open();
    await second.restored();

    await second.reject('run1');

    expect(existsSync(checkout.dir)).toBe(false);
    expect(savedProjects(t.saved)).toEqual([]);
  });
});
