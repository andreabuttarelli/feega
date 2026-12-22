import { quiet } from './quiet';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LiveProp, Side } from '@feega/live-edit/live-fields';
import { SettingKey } from '../settings';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { gitWorktrees } from './agent-runs/git-worktrees';
import { WorktreeKind } from './agent-runs/worktrees';
import type { AgentEdit } from './edit-destination/agent-edit';
import { EditConfirm, EditDestination, EditEnding, EditOutcome, type EditView } from './edit-destination/destination';
import { gitEditTrees } from './edit-destination/git-edit-trees';
import { gitRepo } from './git-session/git-cli';
import { nodeGit } from './node-git';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const PADDING = { at: 'src/Page.svelte:1:1', prop: LiveProp.Padding, side: Side.X, value: '24px', rem: 16 };
const PAGE = '<section class="px-4 py-8"></section>\n';
const PAGE_FILE = 'src/Page.svelte';
const SETTLE = { timeout: 20_000 };

type Kept = { key: string; value: unknown }[];

function project() {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-edit-dest-')));
  const dir = join(parent, 'site');
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(dir, PAGE_FILE), PAGE);
  writeFileSync(join(dir, 'src', 'app.css'), ':root {\n  --brand: #1f5bff;\n  --ink: #14161b;\n}\n');
  sh(dir, 'init', '-q', '-b', 'main');
  sh(dir, 'add', '-A');
  sh(dir, 'commit', '-q', '-m', 'first');

  return dir;
}

type Setup = { dir?: string; kept?: Kept; confirm?: boolean; destination?: EditDestination; env?: NodeJS.ProcessEnv };

function open({ dir = project(), kept = [], confirm = true, destination, env = ENV }: Setup = {}) {
  const sent: ViewMessage[] = [];
  const told: string[] = [];
  const opened: string[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  let bridge: { edit?: AgentEdit } = {};
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({ [SettingKey.EditDestination]: destination ?? EditDestination.CurrentBranch }),
    stored: (key: string) => kept.filter((s) => s.key === key).at(-1)?.value,
    store: async (key: string, value: unknown) => void kept.push({ key, value }),
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    git: (root: string) => nodeGit(root, env),
    sessionRepo: (root: string) => gitRepo(root, env),
    editWorktrees: (root: string) => gitWorktrees(root, env, WorktreeKind.Edit),
    editTrees: (root: string) => gitEditTrees(root, env),
    localBridge: async (_root: string, state: { edit?: AgentEdit }) => ((bridge = state), null),
    confirm: async () => confirm,
    notify: (text: string) => void told.push(text),
    openExternal: (url: string) => void opened.push(url),
    warn: async (text: string) => (told.push(text), false)
  } as unknown as Platform;
  inspectSession(platform, dir);
  const view = () => (sent.filter((m) => m.kind === ToView.EditDestination).at(-1) as Extract<ViewMessage, { kind: ToView.EditDestination }> | undefined)?.view as EditView;
  const bar = () => (sent.filter((m) => m.kind === ToView.Session).at(-1) as Extract<ViewMessage, { kind: ToView.Session }> | undefined)?.view;
  const send = async (m: HostMessage) => ((await handle(m)), await quiet(sent));
  const ready = async () => (await send({ kind: ToHost.Ready }), vi.waitFor(() => expect(view()).toBeDefined(), SETTLE));
  const choose = async (next: EditDestination) => (await send({ kind: ToHost.EditDestination, destination: next }), vi.waitFor(() => (expect(view().choice).toBe(next), next === EditDestination.Worktree && expect(view().tree).toBeTruthy()), SETTLE));

  const asks = () => sent.filter((m) => m.kind === ToView.EditAsk) as Extract<ViewMessage, { kind: ToView.EditAsk }>[];
  const agent = () => bridge.edit!;

  return { dir, kept, sent, told, opened, view, bar, send, ready, choose, asks, agent, page: (at = dir) => readFileSync(join(at, PAGE_FILE), 'utf8') };
}

const treeDir = (view: EditView, dir: string) => join(dir, '..', '.feega-worktrees', view.tree!.branch.replace('feega/edit-', ''));

const designed = (s: ReturnType<typeof open>) => (s.sent.filter((m) => m.kind === ToView.Design).at(-1) as Extract<ViewMessage, { kind: ToView.Design }> | undefined)?.items ?? [];

describe('an agent driving the edit destination, through the same controller', () => {
  it('reads the state and switches to a worktree', async () => {
    const s = open();
    await s.ready();

    expect(await s.agent().state()).toMatchObject({ destination: EditDestination.CurrentBranch, branch: 'main', worktree: null });
    expect((await s.agent().choose(EditDestination.Worktree)).outcome).toBe(EditOutcome.Done);

    expect(await s.agent().state()).toMatchObject({ destination: EditDestination.Worktree, base: 'main' });
    expect(s.view().choice).toBe(EditDestination.Worktree);
  });

  it('waits for the user before merging, and merges once they say yes', async () => {
    const s = open();
    await s.ready();
    await s.choose(EditDestination.Worktree);
    await s.send({ kind: ToHost.Edit, ask: PADDING });
    const tree = treeDir(s.view(), s.dir);

    const merging = s.agent().merge();
    await vi.waitFor(() => expect(s.asks()).toHaveLength(1));
    expect(s.asks()[0].confirm).toBe(EditConfirm.Merge);
    expect(existsSync(tree)).toBe(true);
    await s.send({ kind: ToHost.EditAnswer, id: s.asks()[0].id, yes: true });

    expect((await merging).outcome).toBe(EditOutcome.Done);
    expect(s.page()).toContain('px-6');
    expect(existsSync(tree)).toBe(false);
  });

  it('returns cancelled and changes nothing when the user declines', async () => {
    const s = open();
    await s.ready();
    await s.choose(EditDestination.Worktree);
    await s.send({ kind: ToHost.Edit, ask: PADDING });
    const tree = treeDir(s.view(), s.dir);

    const discarding = s.agent().discardWorktree();
    await vi.waitFor(() => expect(s.asks()).toHaveLength(1));
    await s.send({ kind: ToHost.EditAnswer, id: s.asks()[0].id, yes: false });

    expect((await discarding).outcome).toBe(EditOutcome.Cancelled);
    expect(existsSync(tree)).toBe(true);
    expect(s.view().tree).not.toBeNull();
  });

  it('asks before Discard all and restores the files only after a yes', async () => {
    const s = open();
    await s.ready();
    await s.send({ kind: ToHost.Edit, ask: PADDING });

    const discarding = s.agent().discardAll();
    await vi.waitFor(() => expect(s.asks()).toHaveLength(1));
    expect(s.page()).toContain('px-6');
    await s.send({ kind: ToHost.EditAnswer, id: s.asks()[0].id, yes: true });

    expect((await discarding).outcome).toBe(EditOutcome.Done);
    expect(s.page()).toBe(PAGE);
  });
});

describe('edit destination, from the bar to git', () => {
  it('reads the design system from the worktree it is editing', async () => {
    const s = open();
    await s.ready();
    await s.choose(EditDestination.Worktree);
    s.sent.length = 0;

    await s.send({ kind: ToHost.DesignRead });

    await vi.waitFor(() => expect(designed(s).length).toBeGreaterThan(0), SETTLE);
  });

  it('reads personas and flows again from the new root when the destination changes', async () => {
    const s = open();
    await s.ready();
    s.sent.length = 0;

    await s.choose(EditDestination.Worktree);

    await vi.waitFor(() => expect(s.sent.some((m) => m.kind === ToView.Personas)).toBe(true));
    expect(s.sent.some((m) => m.kind === ToView.Flows)).toBe(true);
  });

  it('refreshes the design system by itself when the destination changes', async () => {
    const s = open();
    await s.ready();
    await s.send({ kind: ToHost.DesignRead });
    await vi.waitFor(() => expect(designed(s).length).toBeGreaterThan(0), SETTLE);
    s.sent.length = 0;

    await s.choose(EditDestination.Worktree);

    await vi.waitFor(() => expect(designed(s).length).toBeGreaterThan(0), SETTLE);
  });

  it('shows the current branch by default and edits the working files', async () => {
    const s = open();
    await s.ready();

    await s.send({ kind: ToHost.Edit, ask: PADDING });

    expect(s.view()).toMatchObject({ choice: EditDestination.CurrentBranch, where: 'main', tree: null });
    expect(s.page()).toContain('px-6');
  });

  it('sends edits to a worktree on feega/edit-<id> and never touches the user branch or its uncommitted work', async () => {
    const s = open();
    writeFileSync(join(s.dir, 'notes.txt'), 'mine\n');
    const before = sh(s.dir, 'status', '--porcelain');
    await s.ready();

    await s.choose(EditDestination.Worktree);
    await s.send({ kind: ToHost.Edit, ask: PADDING });
    await vi.waitFor(() => expect(s.bar()).toMatchObject({ changes: 1, files: 1 }), SETTLE);

    const tree = treeDir(s.view(), s.dir);
    expect(s.view().where).toMatch(/^worktree feega\/edit-/);
    expect(readFileSync(join(tree, PAGE_FILE), 'utf8')).toContain('px-6');
    expect(s.page()).toBe(PAGE);
    expect(sh(s.dir, 'status', '--porcelain')).toBe(before);
    expect(sh(s.dir, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main');
    expect(s.bar()).toMatchObject({ branch: s.view().tree!.branch, changes: 1, files: 1 });
  });

  it('merges the worktree into the current branch and removes it', async () => {
    const s = open();
    await s.ready();
    await s.choose(EditDestination.Worktree);
    await s.send({ kind: ToHost.Edit, ask: PADDING });
    const tree = treeDir(s.view(), s.dir);
    const branch = s.view().tree!.branch;

    await s.send({ kind: ToHost.EditEnd, ending: EditEnding.Merge });

    await vi.waitFor(() => expect(s.view().tree).toBeNull());
    expect(s.page()).toContain('px-6');
    expect(existsSync(tree)).toBe(false);
    expect(sh(s.dir, 'branch', '--list', branch)).toBe('');
    expect(sh(s.dir, 'log', '-1', '--format=%s')).toBe(`Merge ${branch}`);
    expect(s.view().choice).toBe(EditDestination.CurrentBranch);
  });

  it('leaves the worktree intact and the user branch as it was when the merge conflicts', async () => {
    const s = open();
    await s.ready();
    await s.choose(EditDestination.Worktree);
    await s.send({ kind: ToHost.Edit, ask: PADDING });
    const tree = treeDir(s.view(), s.dir);
    writeFileSync(join(s.dir, PAGE_FILE), '<section class="p-0"></section>\n');
    sh(s.dir, 'commit', '-qam', 'user change');

    await s.send({ kind: ToHost.EditEnd, ending: EditEnding.Merge });

    expect(s.told.at(-1)).toMatch(/Merge conflict in src\/Page\.svelte/);
    expect(s.view().tree).not.toBeNull();
    expect(existsSync(tree)).toBe(true);
    expect(s.page()).toBe('<section class="p-0"></section>\n');
    expect(sh(s.dir, 'status', '--porcelain')).toBe('');
  });

  it('discards the worktree and branch after a confirmation', async () => {
    const s = open();
    await s.ready();
    await s.choose(EditDestination.Worktree);
    await s.send({ kind: ToHost.Edit, ask: PADDING });
    const tree = treeDir(s.view(), s.dir);
    const branch = s.view().tree!.branch;

    await s.send({ kind: ToHost.EditEnd, ending: EditEnding.Discard });

    expect(existsSync(tree)).toBe(false);
    expect(sh(s.dir, 'branch', '--list', branch)).toBe('');
    expect(s.page()).toBe(PAGE);
    expect(s.view()).toMatchObject({ choice: EditDestination.CurrentBranch, tree: null });
  });

  it('resumes the same worktree after a restart', async () => {
    const first = open();
    await first.ready();
    await first.choose(EditDestination.Worktree);
    await first.send({ kind: ToHost.Edit, ask: PADDING });
    const branch = first.view().tree!.branch;

    const second = open({ dir: first.dir, kept: first.kept });
    await second.ready();

    expect(second.view()).toMatchObject({ choice: EditDestination.Worktree, where: `worktree ${branch}` });
    expect(sh(first.dir, 'branch', '--list', 'feega/edit-*').split('\n')).toHaveLength(1);
    await second.send({ kind: ToHost.Ready });
    await vi.waitFor(() => expect(second.bar()?.branch).toBe(branch));
    expect(second.bar()).toMatchObject({ changes: 1, files: 1 });
  });

  it('keeps pending worktree edits where they are when switching back, and asks first', async () => {
    const s = open();
    await s.ready();
    await s.choose(EditDestination.Worktree);
    await s.send({ kind: ToHost.Edit, ask: PADDING });
    const tree = treeDir(s.view(), s.dir);

    await s.choose(EditDestination.CurrentBranch);

    expect(readFileSync(join(tree, PAGE_FILE), 'utf8')).toContain('px-6');
    expect(s.page()).toBe(PAGE);
    expect(s.view().tree).not.toBeNull();
    await s.send({ kind: ToHost.Edit, ask: { ...PADDING, value: '8px' } });
    expect(s.page()).toContain('px-2');
    expect(readFileSync(join(tree, PAGE_FILE), 'utf8')).toContain('px-6');
  });

  it('does not switch when the confirmation is declined', async () => {
    const s = open({ confirm: false });
    await s.ready();
    await s.send({ kind: ToHost.Edit, ask: PADDING });

    await s.send({ kind: ToHost.EditDestination, destination: EditDestination.Worktree });

    expect(s.view().choice).toBe(EditDestination.CurrentBranch);
    expect(sh(s.dir, 'branch', '--list', 'feega/edit-*')).toBe('');
  });

  it('starts in a worktree when the setting says so', async () => {
    const s = open({ destination: EditDestination.Worktree });
    await s.ready();

    expect(s.view().choice).toBe(EditDestination.Worktree);
    expect(s.view().tree).not.toBeNull();
  });
});
