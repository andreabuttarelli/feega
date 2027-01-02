import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BranchOutcome, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { gitWorktrees } from './agent-runs/git-worktrees';
import { AcpId } from './ai/acp-agents';
import type { ChatRecord } from './ai/ai-chat';
import { ItemKind } from './ai/transcript';
import { gitRepo } from './git-session/git-cli';
import { nodeGit } from './node-git';
import { memoryOnboardingStore } from './onboarding';
import { Stored, type Platform } from './platform';
import { EMPTY_WORK } from '../webview/home/work-memory';
import { inspectSession } from './session';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const SWARM = '{"agents":["designer"]}\n';

function setup(chats: ChatRecord[] = []) {
  const sent: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'feega-session-settings-')));
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'feega-session-home-')));
  writeFileSync(join(dir, 'package.json'), '{}');
  writeFileSync(join(dir, 'hero.txt'), 'main\n');
  sh(dir, 'init', '-b', 'main');
  sh(dir, 'add', '-A');
  sh(dir, 'commit', '-m', 'first');
  sh(dir, 'branch', 'feat/hero');
  mkdirSync(join(dir, '.feega'));
  writeFileSync(join(dir, '.feega/swarm.json'), SWARM);
  const stored = new Map<string, unknown>([[Stored.AiChats, chats]]);
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: (key: Stored) => stored.get(key),
    store: async (key: Stored, value: unknown) => void stored.set(key, value),
    notify: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    git: (root: string) => nodeGit(root, ENV),
    peeks: (root: string) => gitWorktrees(root, ENV),
    sessionRepo: (root: string) => gitRepo(root, ENV),
    backupHome: home
  } as unknown as Platform;
  inspectSession(platform, dir);
  const backups = () => sent.filter((m) => m.kind === ToView.SettingsBackups).at(-1) as Extract<ViewMessage, { kind: ToView.SettingsBackups }>;

  return { dir, home, sent, backups, stored, send: (m: HostMessage) => handle(m) };
}

describe('Feega settings through the session', () => {
  it('backs up before Discard all, in the project and in the home folder, and Restore brings the files back', async () => {
    const { dir, home, backups, send } = setup();
    await send({ kind: ToHost.SettingsList });
    writeFileSync(join(dir, '.feega/swarm.json'), `${SWARM}\n`);

    await send({ kind: ToHost.SessionDiscard });
    await send({ kind: ToHost.SettingsList });

    expect(readFileSync(join(dir, '.feega/swarm.json'), 'utf8')).toBe(`${SWARM}\n`);
    expect(backups().snapshots.map((s) => s.reason)).toContain('discard');
    expect(existsSync(join(dir, '.git/feega-backup'))).toBe(true);
    expect(existsSync(join(home, '.feega/backups'))).toBe(true);

    rmSync(join(dir, '.feega'), { recursive: true });
    const newest = backups().snapshots[0];
    await send({ kind: ToHost.SettingsRestore, id: newest.id });

    expect(readFileSync(join(dir, '.feega/swarm.json'), 'utf8')).toBe(`${SWARM}\n`);
  });

  it('keeps a chat of the project listed and saved there after another worktree opens', async () => {
    const chat: ChatRecord = { id: 'one', agent: AcpId.OpenCode, title: 'Blue', createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [{ kind: ItemKind.Note, text: 'make it blue' }] };
    const { dir, sent, send } = setup([chat]);
    const tree = join(realpathSync(mkdtempSync(join(tmpdir(), 'feega-session-tree-'))), 'hero');
    sh(dir, 'worktree', 'add', tree, 'feat/hero');

    await send({ kind: ToHost.TreeOpen, path: tree });
    await send({ kind: ToHost.AiList });
    await send({ kind: ToHost.AiRename, chat: 'one', title: 'Bluer' });

    const index = join(dir, '.feega/chats/index.json');
    await expect.poll(() => (existsSync(index) ? JSON.parse(readFileSync(index, 'utf8')).one?.title : null)).toBe('Bluer');
    expect(existsSync(join(tree, '.feega/chats'))).toBe(false);
    expect(sent.filter((m) => m.kind === ToView.AiChats).at(-1)).toMatchObject({ chats: [{ id: 'one', title: 'Bluer', cwd: dir }] });
  });

  it('backs up before a branch switch', async () => {
    const { dir, backups, send } = setup();
    await send({ kind: ToHost.SettingsList });
    writeFileSync(join(dir, '.feega/swarm.json'), '{"agents":[]}\n');

    await send({ kind: ToHost.GitSwitch, name: 'feat/hero' });
    await send({ kind: ToHost.SettingsList });

    expect(backups().snapshots.map((s) => s.reason)).toContain('switch');
  });

  it('answers a branch choice that opened next to unsaved work', async () => {
    const { dir, sent, send } = setup();
    writeFileSync(join(dir, 'hero.txt'), 'unsaved\n');

    await send({ kind: ToHost.GitSwitch, name: 'feat/hero' });

    expect(sent.filter((m) => m.kind === ToView.GitBranchResult)).toEqual([expect.objectContaining({ outcome: BranchOutcome.Done })]);
    expect(sent.filter((m) => m.kind === ToView.GitBranches).at(-1)).toMatchObject({ view: { branch: 'feat/hero' } });
    expect(readFileSync(join(dir, 'hero.txt'), 'utf8')).toBe('unsaved\n');
  });

  it('shows the commit notice while .feega is untracked', async () => {
    const { backups, send } = setup();

    await send({ kind: ToHost.SettingsList });

    expect(backups().unsafe).toBe(true);
  });

  it('keeps the old chat scene in prefs until work memory holds it', async () => {
    const { stored, send } = setup();
    const wins = { list: [{ slug: 'a', state: 'docked-left', back: 'docked-left', rect: { x: 0, y: 0, w: 400, h: 500 }, dockWidth: 420, chat: null }], order: ['a'] };
    const panels = { panels: [] };
    stored.set(Stored.Prefs, { chatWindows: wins, chatPanels: panels });
    const prefs = { size: 'desktop', custom: null, barClosed: false } as never;

    await send({ kind: ToHost.Prefs, prefs });

    expect(stored.get(Stored.Prefs)).toMatchObject({ chatWindows: wins, chatPanels: panels });

    await send({ kind: ToHost.WorkSave, work: { ...EMPTY_WORK, wins, panels } });
    await send({ kind: ToHost.Prefs, prefs });

    expect(stored.get(Stored.Prefs)).not.toHaveProperty('chatWindows');
    expect(stored.get(Stored.Prefs)).not.toHaveProperty('chatPanels');
  });
});
