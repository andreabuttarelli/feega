import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { heldFolder } from '../branches/branch-visit';
import { nodeGit } from '../node-git';
import { gitWorktrees } from './git-worktrees';
import { fileRunStore } from './run-store';
import { agentRuns, type Applied, type RunHost } from './runs';
import { FileKind, RunStatus, type RunView } from './run-view';
import type { Delta } from './worktrees';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const made: string[] = [];

function setup(options: { base?: boolean; outcome?: Applied; host?: RunHost; folderFor?: ((branch: string) => Promise<string>) | null } = {}) {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-runs-')));
  made.push(parent);
  const root = join(parent, 'site');
  mkdirSync(join(root, 'src'), { recursive: true });
  sh(root, 'init', '-q', '-b', 'main');
  writeFileSync(join(root, 'src/card.css'), '.card {\n  border-radius: 4px;\n  color: red;\n}\n');
  writeFileSync(join(root, 'src/page.html'), '<h1>Hi</h1>\n');
  writeFileSync(join(root, '.gitignore'), '.env\n');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-q', '-m', 'first');
  const head = sh(root, 'rev-parse', 'HEAD');
  const saved = join(parent, 'runs');
  const worktrees = gitWorktrees(root, ENV);
  const git = nodeGit(root, ENV);
  const posts: RunView[][] = [];
  const applied: { folder: string; changes: Delta[]; agent: string; summary: string }[] = [];
  const folders: string[] = [];
  let ids = 0;
  const realFolderFor = async (branch: string) => (await heldFolder(git, branch)) ?? worktrees.checkoutOf(branch);
  const open = (withStore = false) =>
    agentRuns({
      worktrees,
      store: withStore ? fileRunStore(saved, root) : undefined,
      base: async () => (options.base === false ? null : head),
      folderFor:
        options.folderFor === null
          ? undefined
          : async (branch) => {
              folders.push(branch);

              return (options.folderFor ?? realFolderFor)(branch);
            },
      working: async (folder, path) => {
        const at = folder ?? root;

        return existsSync(join(at, path)) ? readFileSync(join(at, path)) : null;
      },
      apply: async (folder, changes, by) => {
        const at = folder ?? root;
        applied.push({ folder: at, changes, ...by });
        for (const c of changes) {
          c.after === null ? rmSync(join(at, c.path), { force: true }) : writeFileSync(join(at, c.path), c.after);
        }

        return options.outcome ?? { ok: true };
      },
      host: options.host,
      branch: async () => sh(root, 'branch', '--show-current') || null,
      post: (views) => void posts.push(structuredClone(views)),
      newId: () => `run${++ids}`
    });
  const runs = open();
  const view = (id: string) => posts.at(-1)?.find((r) => r.id === id);

  return { root, saved, runs, open, posts, applied, folders, view, branches: () => sh(root, 'branch', '--list', 'feega/*') };
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('agent runs', () => {
  it('begins in a worktree outside the user tree and refuses without git', async () => {
    const t = setup();
    const checkout = await t.runs.begin('Claude Code', 'make it rounder');

    expect(checkout?.dir.startsWith(t.root)).toBe(false);
    expect(existsSync(join(checkout!.dir, 'src/card.css'))).toBe(true);
    expect(t.runs.dirOf('nope')).toBeNull();
    expect(t.runs.enterable('run1')).toEqual({ dir: checkout!.dir, agent: 'Claude Code', working: true });
    expect(t.runs.enterable('nope')).toBeNull();
    expect(t.view('run1')).toMatchObject({ status: RunStatus.Working, agent: 'Claude Code', prompt: 'make it rounder', branch: 'feega/agent-run1' });

    const off = setup({ base: false });
    expect(await off.runs.begin('Claude Code', 'x')).toBeNull();
  });

  it('turns a finished run into a review with the per-file diff, never touching the user files', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'make it rounder'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  border-radius: 16px;\n  color: red;\n}\n');
    writeFileSync(join(checkout.dir, 'src/new.css'), '.new {}\n');
    rmSync(join(checkout.dir, 'src/page.html'));

    await t.runs.ended('chat-1', { summary: 'Rounded the card.', plan: ['edit card.css'] });

    const view = t.view('run1')!;
    expect(view.status).toBe(RunStatus.Review);
    expect(view.summary).toBe('Rounded the card.');
    expect(view.plan).toEqual(['edit card.css']);
    expect(view.files.map((f) => [f.path, f.kind])).toEqual([['src/card.css', FileKind.Modified], ['src/new.css', FileKind.Added], ['src/page.html', FileKind.Deleted]]);
    expect(view.files[0].diff).toMatchObject({ added: 1, removed: 1 });
    expect(readFileSync(join(t.root, 'src/card.css'), 'utf8')).toContain('4px');
    expect(existsSync(join(t.root, 'src/new.css'))).toBe(false);
    expect(t.applied).toEqual([]);
  });

  it('approve applies the agent diff as one edit, names the agent, and cleans up', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'make it rounder'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  border-radius: 16px;\n  color: red;\n}\n');
    writeFileSync(join(checkout.dir, 'src/new.css'), '.new {}\n');
    await t.runs.ended('chat-1', { summary: 'Rounded the card.', plan: [] });

    await t.runs.approve('run1');

    expect(t.applied).toHaveLength(1);
    expect(t.applied[0].agent).toBe('Claude Code');
    expect(t.applied[0].summary).toBe('make it rounder');
    expect(t.applied[0].changes.map((c) => c.path).sort()).toEqual(['src/card.css', 'src/new.css']);
    expect(readFileSync(join(t.root, 'src/card.css'), 'utf8')).toContain('16px');
    expect(t.view('run1')).toBeUndefined();
    expect(existsSync(checkout.home)).toBe(false);
    expect(t.branches()).toBe('');
  });

  it('shows a conflict when the user changed a file since the run began, applies nothing, and keeps the worktree', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'make it rounder'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  border-radius: 16px;\n  color: red;\n}\n');
    writeFileSync(join(checkout.dir, 'src/new.css'), '.new {}\n');
    await t.runs.ended('chat-1', { summary: 'Rounded the card.', plan: [] });
    writeFileSync(join(t.root, 'src/card.css'), '.card {\n  border-radius: 4px;\n  color: blue;\n}\n');

    await t.runs.approve('run1');

    expect(t.view('run1')).toMatchObject({ status: RunStatus.Conflict, conflicts: ['src/card.css'] });
    expect(t.applied).toEqual([]);
    expect(readFileSync(join(t.root, 'src/card.css'), 'utf8')).toContain('blue');
    expect(existsSync(join(t.root, 'src/new.css'))).toBe(false);
    expect(existsSync(checkout.home)).toBe(true);

    await t.runs.reject('run1');
    expect(existsSync(checkout.home)).toBe(false);
  });

  it('carries the run onto a file the user changed in another place, instead of calling it a conflict', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'make it rounder'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  border-radius: 16px;\n  color: red;\n}\n');
    await t.runs.ended('chat-1', { summary: '', plan: [] });
    writeFileSync(join(t.root, 'src/card.css'), '.card {\n  border-radius: 4px;\n  color: red;\n}\n.mine {\n  margin: 0;\n}\n');

    await t.runs.approve('run1');

    expect(readFileSync(join(t.root, 'src/card.css'), 'utf8')).toBe('.card {\n  border-radius: 16px;\n  color: red;\n}\n.mine {\n  margin: 0;\n}\n');
  });

  it('brings the change into the branch it started from, even after the start folder moved', async () => {
    const t = setup();
    sh(t.root, 'switch', '-qc', 'feature');
    writeFileSync(join(t.root, 'only-feature.txt'), 'feature\n');
    sh(t.root, 'add', '-A');
    sh(t.root, 'commit', '-q', '-m', 'feature');
    sh(t.root, 'switch', '-q', 'main');
    const checkout = (await t.runs.begin('Claude Code', 'make it rounder'))!;
    expect(t.view('run1')?.into).toBe('main');
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  border-radius: 16px;\n  color: red;\n}\n');
    await t.runs.ended('chat-1', { summary: 'Rounded the card.', plan: [] });
    sh(t.root, 'switch', '-q', 'feature');

    await t.runs.approve('run1');

    expect(readFileSync(join(t.root, 'src/card.css'), 'utf8')).toBe('.card {\n  border-radius: 4px;\n  color: red;\n}\n');
    expect(t.applied[0].folder).not.toBe(t.root);
    expect(sh(t.applied[0].folder, 'branch', '--show-current')).toBe('main');
    expect(readFileSync(join(t.applied[0].folder, 'src/card.css'), 'utf8')).toContain('16px');
    expect(t.view('run1')).toBeUndefined();
  });

  it('writes into the folder that already has the branch it started from', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'make it rounder'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  border-radius: 16px;\n  color: red;\n}\n');
    await t.runs.ended('chat-1', { summary: 'Rounded the card.', plan: [] });
    sh(t.root, 'switch', '-qc', 'feature');
    const other = join(dirname(t.root), 'main-copy');
    sh(t.root, 'worktree', 'add', '-q', other, 'main');

    await t.runs.approve('run1');

    expect(t.applied[0].folder).toBe(other);
    expect(readFileSync(join(other, 'src/card.css'), 'utf8')).toContain('16px');
    expect(readFileSync(join(t.root, 'src/card.css'), 'utf8')).toContain('4px');
  });

  it('fails without writing when the original branch has no folder to use', async () => {
    const t = setup({ folderFor: async () => { throw new Error('no copy available'); } });
    const checkout = (await t.runs.begin('Claude Code', 'make it rounder'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  border-radius: 16px;\n  color: red;\n}\n');
    await t.runs.ended('chat-1', { summary: 'Rounded the card.', plan: [] });
    sh(t.root, 'switch', '-qc', 'feature');

    await t.runs.approve('run1');

    expect(t.view('run1')).toMatchObject({ status: RunStatus.Failed });
    expect(t.view('run1')?.note).toContain('main');
    expect(t.view('run1')?.note).toContain('no copy available');
    expect(t.applied).toEqual([]);
    expect(readFileSync(join(t.root, 'src/card.css'), 'utf8')).toContain('4px');
    expect(existsSync(checkout.home)).toBe(true);
  });

  it('applies an old saved run without a remembered branch as before', async () => {
    const t = setup();
    const first = t.open(true);
    const checkout = (await first.begin('Claude Code', 'make it rounder'))!;
    first.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  border-radius: 16px;\n  color: red;\n}\n');
    await first.ended('chat-1', { summary: 'Rounded the card.', plan: [] });
    await first.closeAll(() => true);
    const file = join(t.saved, 'run1.run.json');
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    expect(saved.into).toBe('main');
    delete saved.into;
    writeFileSync(file, JSON.stringify(saved));

    const second = t.open(true);
    await second.restored();
    expect(second.list().find((run) => run.id === 'run1')?.into).toBeNull();
    await second.approve('run1');

    expect(t.applied[0].folder).toBe(t.root);
    expect(readFileSync(join(t.root, 'src/card.css'), 'utf8')).toContain('16px');
    expect(t.folders).toEqual([]);
  });

  it('titles the applied edit with the first line of the request, short', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', `${'round every card corner '.repeat(8)}\nand the buttons`))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), 'x\n');
    await t.runs.ended('chat-1', { summary: 'long\nreply', plan: [] });

    await t.runs.approve('run1');

    expect(t.applied[0].summary.length).toBeLessThanOrEqual(72);
    expect(t.applied[0].summary).not.toContain('\n');
    expect(t.applied[0].summary.startsWith('round every card corner')).toBe(true);
  });

  it('does not call a file a conflict when the user already holds the agent version', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'x'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), 'same\n');
    writeFileSync(join(checkout.dir, 'src/page.html'), '<h1>Agent</h1>\n');
    await t.runs.ended('chat-1', { summary: '', plan: [] });
    writeFileSync(join(t.root, 'src/card.css'), 'same\n');

    await t.runs.approve('run1');

    expect(t.applied[0].changes.map((c) => c.path)).toEqual(['src/page.html']);
  });

  it('reject deletes the worktree and the branch and writes nothing', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'x'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), 'changed\n');
    await t.runs.ended('chat-1', { summary: '', plan: [] });

    await t.runs.reject('run1');

    expect(t.view('run1')).toBeUndefined();
    expect(existsSync(checkout.home)).toBe(false);
    expect(t.branches()).toBe('');
    expect(t.applied).toEqual([]);
  });

  it('removes the worktree of a stopped run that changed nothing', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'x'))!;
    t.runs.attach('run1', 'chat-1');

    await t.runs.stopped('chat-1');

    expect(t.view('run1')).toBeUndefined();
    expect(existsSync(checkout.home)).toBe(false);
    expect(t.branches()).toBe('');
  });

  it('keeps the worktree of a stopped run that changed a file, for review', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'x'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), 'changed\n');

    await t.runs.stopped('chat-1');

    expect(existsSync(checkout.home)).toBe(true);
    expect(t.view('run1')?.files.map((file) => file.path)).toEqual(['src/card.css']);
    expect(t.view('run1')?.status).toBe(RunStatus.Review);
  });

  it('keeps the worktree of a stopped run that only left an ignored file', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'x'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, '.env'), 'SECRET=1\n');

    await t.runs.stopped('chat-1');

    expect(existsSync(join(checkout.dir, '.env'))).toBe(true);
    expect(t.view('run1')).toBeDefined();
  });

  it('tells the review about a file the agent wrote that git ignores', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'x'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), 'changed\n');
    writeFileSync(join(checkout.dir, '.env'), 'SECRET=1\n');

    await t.runs.ended('chat-1', { summary: 'Done.', plan: [] });

    expect(t.view('run1')?.files.map((file) => file.path)).toEqual(['src/card.css']);
    expect(t.view('run1')?.note).toBe('Not in the changes, ignored by git: .env.');
  });

  it('keeps the worktree of a stopped run it cannot inspect', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'x'))!;
    t.runs.attach('run1', 'chat-1');
    rmSync(checkout.home, { recursive: true, force: true });

    await t.runs.stopped('chat-1');

    expect(t.view('run1')).toBeDefined();
  });

  it('does nothing for a chat that has no run', async () => {
    const t = setup();

    await expect(t.runs.stopped('nobody')).resolves.toBeUndefined();
  });

  it('keeps the review open and says why when the edit pipeline refuses', async () => {
    const t = setup({ outcome: { ok: false, reason: 'src/card.css is outside the workspace' } });
    const checkout = (await t.runs.begin('Claude Code', 'x'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), 'changed\n');
    await t.runs.ended('chat-1', { summary: '', plan: [] });

    await t.runs.approve('run1');

    expect(t.view('run1')).toMatchObject({ status: RunStatus.Failed, note: 'src/card.css is outside the workspace' });
    expect(existsSync(checkout.home)).toBe(true);
  });

  it('asking again returns the run to working and the next end reviews the combined diff', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'x'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), 'one\n');
    await t.runs.ended('chat-1', { summary: 'first', plan: [] });

    t.runs.began('chat-1');
    expect(t.view('run1')?.status).toBe(RunStatus.Working);
    writeFileSync(join(checkout.dir, 'src/page.html'), 'two\n');
    await t.runs.ended('chat-1', { summary: 'second', plan: [] });

    expect(t.view('run1')!.files.map((f) => f.path)).toEqual(['src/card.css', 'src/page.html']);
    expect(t.view('run1')!.summary).toBe('second');
  });

  it('marks the run failed instead of throwing when its worktree vanished before the review', async () => {
    const t = setup();
    const checkout = (await t.runs.begin('Claude Code', 'x'))!;
    t.runs.attach('run1', 'chat-1');
    rmSync(checkout.home, { recursive: true });

    await expect(t.runs.ended('chat-1', { summary: '', plan: [] })).resolves.toBeUndefined();

    expect(t.view('run1')).toMatchObject({ status: RunStatus.Failed });
    expect(t.view('run1')!.note).toBeTruthy();
  });

  it('ignores the end of a run that was rejected meanwhile', async () => {
    const t = setup();
    await t.runs.begin('Claude Code', 'x');
    t.runs.attach('run1', 'chat-1');
    await t.runs.reject('run1');

    await expect(t.runs.ended('chat-1', { summary: '', plan: [] })).resolves.toBeUndefined();

    expect(t.view('run1')).toBeUndefined();
  });

  it('runs in parallel without touching each other', async () => {
    const t = setup();
    const one = (await t.runs.begin('Claude Code', 'a'))!;
    const two = (await t.runs.begin('Codex', 'b'))!;
    t.runs.attach('run1', 'chat-1');
    t.runs.attach('run2', 'chat-2');
    writeFileSync(join(one.dir, 'src/card.css'), 'from one\n');
    writeFileSync(join(two.dir, 'src/page.html'), 'from two\n');
    await t.runs.ended('chat-1', { summary: '', plan: [] });
    await t.runs.ended('chat-2', { summary: '', plan: [] });

    expect(t.view('run1')!.files.map((f) => f.path)).toEqual(['src/card.css']);
    expect(t.view('run2')!.files.map((f) => f.path)).toEqual(['src/page.html']);
    await t.runs.approve('run2');
    expect(t.view('run1')).toBeDefined();
    expect(existsSync(one.home)).toBe(true);
  });

  it('cleans every worktree at session end and sweeps leftovers from a crash', async () => {
    const t = setup();
    const one = (await t.runs.begin('Claude Code', 'a'))!;
    await t.runs.begin('Codex', 'b');

    await t.runs.closeAll();

    expect(existsSync(one.home)).toBe(false);
    expect(t.branches()).toBe('');
    expect(t.posts.at(-1)).toEqual([]);

    const crashed = setup();
    await gitWorktrees(crashed.root, ENV).add('old', sh(crashed.root, 'rev-parse', 'HEAD'));
    expect(crashed.branches()).toContain('feega/agent-old');

    await crashed.runs.sweep();

    expect(crashed.branches()).toBe('');
  });
});

function fakeHost(opens = true) {
  const log: string[] = [];
  const host: RunHost = {
    open: async (checkout, base, title, body) => (log.push(`open ${checkout.branch} -> ${base}: ${title} | ${body}`), opens ? { ok: true, pr: { number: 7, url: 'https://github.com/o/r/pull/7' } } : { ok: false, reason: 'no remote' }),
    push: async (checkout) => void log.push(`push ${checkout.branch}`),
    merge: async (_checkout, pr) => (log.push(`merge ${pr.number}`), { ok: true }),
    close: async (_checkout, pr) => void log.push(`close ${pr.number}`)
  };

  return { host, log };
}

describe('agent runs with a git host', () => {
  async function finished(t: ReturnType<typeof setup>) {
    const checkout = (await t.runs.begin('Claude Code', 'make it rounder'))!;
    t.runs.attach('run1', 'chat-1');
    writeFileSync(join(checkout.dir, 'src/card.css'), '.card {\n  border-radius: 16px;\n}\n');
    await t.runs.ended('chat-1', { summary: 'Rounded the card', plan: [] });
  }

  it('ends a run with a pull request carrying the summary and the files', async () => {
    const { host, log } = fakeHost();
    const t = setup({ host });
    await finished(t);

    expect(t.view('run1')).toMatchObject({ status: RunStatus.Review, pr: { number: 7, url: 'https://github.com/o/r/pull/7' } });
    expect(log[0]).toContain('open feega/agent-run1 -> main: Rounded the card');
    expect(log[0]).toContain('src/card.css');
  });

  it('merges the pull request on approve and removes the worktree and branch', async () => {
    const { host, log } = fakeHost();
    const t = setup({ host });
    await finished(t);
    await t.runs.approve('run1');

    expect(log).toContain('merge 7');
    expect(t.applied).toEqual([]);
    expect(t.view('run1')).toBeUndefined();
    expect(t.branches()).toBe('');
  });

  it('closes the pull request on reject and removes the worktree and branch', async () => {
    const { host, log } = fakeHost();
    const t = setup({ host });
    await finished(t);
    await t.runs.reject('run1');

    expect(log).toContain('close 7');
    expect(t.branches()).toBe('');
  });

  it('falls back to a local review when no pull request can be opened', async () => {
    const { host, log } = fakeHost(false);
    const t = setup({ host });
    await finished(t);

    expect(t.view('run1')).toMatchObject({ status: RunStatus.Review, pr: null });
    await t.runs.approve('run1');

    expect(log.some((line) => line.startsWith('merge'))).toBe(false);
    expect(t.applied).toHaveLength(1);
    expect(t.branches()).toBe('');
  });
});
