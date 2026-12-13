import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LiveProp, Side } from '@feega/live-edit/live-fields';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { gitRepo } from './git-session/git-cli';
import { SessionState } from './git-session/view';
import { nodeGit } from './node-git';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const PADDING = { at: 'src/Page.svelte:1:1', prop: LiveProp.Padding, side: Side.X, value: '24px', rem: 16 };
const PAGE = '<section class="px-4 py-8"></section>\n';

function setup({ git = true, confirm = true } = {}) {
  const sent: ViewMessage[] = [];
  const told: string[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'feega-session-bar-')));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(dir, 'src/Page.svelte'), PAGE);
  if (git) {
    sh(dir, 'init', '-q', '-b', 'main');
    sh(dir, 'add', '-A');
    sh(dir, 'commit', '-q', '-m', 'first');
  }
  const stored: { key: string; value: unknown }[] = [];
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: (key: string) => stored.filter((s) => s.key === key).at(-1)?.value,
    store: async (key: string, value: unknown) => void stored.push({ key, value }),
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    git: (root: string) => nodeGit(root, ENV),
    sessionRepo: (root: string) => gitRepo(root, ENV),
    confirm: async () => confirm,
    notify: (text: string) => void told.push(text),
    warn: async (text: string) => (told.push(text), false)
  } as unknown as Platform;
  inspectSession(platform, dir);
  const bar = () => (sent.filter((m) => m.kind === ToView.Session).at(-1) as Extract<ViewMessage, { kind: ToView.Session }> | undefined)?.view;

  return { dir, sent, told, bar, send: (m: HostMessage) => handle(m), page: () => readFileSync(join(dir, 'src/Page.svelte'), 'utf8') };
}

describe('the Feega session from the editor to git', () => {
  it('shows the branch and an empty session when the editor opens', async () => {
    const { send, bar } = setup();
    await send({ kind: ToHost.Ready });
    await vi.waitFor(() => expect(bar()).toBeDefined());

    expect(bar()).toMatchObject({ state: SessionState.Idle, branch: 'main', changes: 0, files: 0 });
  });

  it('counts an edit, checkpoints it on the session ref and leaves the branch alone', async () => {
    const { send, bar, dir } = setup();
    const head = sh(dir, 'rev-parse', 'HEAD');
    await send({ kind: ToHost.Edit, ask: PADDING });

    expect(bar()).toMatchObject({ state: SessionState.Active, label: 'On Feega session', branch: 'main', changes: 1, files: 1, canApply: true, canDiscard: true });
    expect(sh(dir, 'for-each-ref', 'refs/feega/sessions')).toContain('refs/feega/sessions/');
    expect(sh(dir, 'rev-parse', 'HEAD')).toBe(head);
  });

  it('applies the session onto the branch from the bar', async () => {
    const { send, bar, dir, told } = setup();
    await send({ kind: ToHost.Edit, ask: PADDING });
    await send({ kind: ToHost.SessionApply });

    expect(sh(dir, 'log', '-1', '--format=%s')).toBe('Feega: 1 change in 1 file');
    expect(sh(dir, 'status', '--porcelain')).toBe('');
    expect(bar()).toMatchObject({ state: SessionState.Applied, label: 'Applied' });
    expect(told.at(-1)).toContain('Applied 1 file');
  });

  it('discards every touched file after a confirmation', async () => {
    const { send, bar, page, dir } = setup();
    await send({ kind: ToHost.Edit, ask: PADDING });
    await send({ kind: ToHost.SessionDiscard });

    expect(page()).toBe(PAGE);
    expect(sh(dir, 'status', '--porcelain')).toBe('');
    expect(bar()).toMatchObject({ files: 0, canDiscard: false });
  });

  it('keeps everything when the discard is not confirmed', async () => {
    const { send, page } = setup({ confirm: false });
    await send({ kind: ToHost.Edit, ask: PADDING });
    await send({ kind: ToHost.SessionDiscard });

    expect(page()).toContain('px-6');
  });

  it('says it is not a git repository once and keeps editing', async () => {
    const { send, bar, told, page } = setup({ git: false });
    await send({ kind: ToHost.Edit, ask: PADDING });
    await send({ kind: ToHost.Edit, ask: { ...PADDING, side: Side.Y, value: '8px' } });

    expect(page()).toContain('px-6');
    expect(told.filter((t) => t.includes('not a git repository'))).toHaveLength(1);
    expect(bar()).toMatchObject({ state: SessionState.Off, label: 'No git', canApply: false });
  });
});
