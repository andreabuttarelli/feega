import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { gitWorktrees } from './agent-runs/git-worktrees';
import { serializeFlow, StepKind, type Flow } from './flow-record';
import { RunStatus, type RunView } from './agent-runs/run-view';
import { SettingKey } from '../settings';
import type { AgentEnv } from './agents';
import { AcpId } from './ai/acp-agents';
import { openAcpAgent } from './ai/acp-session';
import { AgentEventKind, type OpenAgent } from './ai/agent-session';
import { gitRepo } from './git-session/git-cli';
import { nodeGit } from './node-git';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const FAKE = fileURLToPath(new URL('./ai/fake-acp-agent.mjs', import.meta.url));
const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const WAIT_MS = 8000;
const PAGE = '<h1>Hi</h1>\n';
const AGENT_TEXT = 'written by the agent\n';

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

function setup({ git = true, leftover = false } = {}) {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-session-runs-')));
  const dir = join(parent, 'site');
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{}');
  writeFileSync(join(dir, 'src/Page.svelte'), PAGE);
  writeFileSync(join(dir, 'src/Other.svelte'), '<p>other</p>\n');
  if (git) {
    sh(dir, 'init', '-q', '-b', 'main');
    sh(dir, 'add', '-A');
    sh(dir, 'commit', '-q', '-m', 'first');
  }
  if (leftover) {
    execFileSync('git', ['worktree', 'add', '-q', '-b', 'feega/agent-stale', join(parent, '.feega-worktrees/stale'), 'HEAD'], { cwd: dir, env: ENV });
  }
  const sent: ViewMessage[] = [];
  const told: string[] = [];
  let handle: (message: HostMessage) => unknown = () => undefined;
  const env: AgentEnv = { path: ['/bin'], home: '/home/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] };
  const open: OpenAgent = (launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps);
  const platform = {
    version: '1',
    launcher: '/ext/dist/launcher',
    send: (message: ViewMessage) => void sent.push(message),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    confirm: async () => true,
    notify: (text: string) => void told.push(text),
    warn: async () => false,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    awakeHolder: { hold: () => () => undefined },
    chatImagesDir: join(parent, 'images'),
    git: (root: string) => nodeGit(root, ENV),
    ...(git ? { sessionRepo: (root: string) => gitRepo(root, ENV), agentWorktrees: (root: string) => gitWorktrees(root, ENV) } : {}),
    ai: { env: () => env, open, adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [] }) } }
  } as unknown as Platform;
  const session = inspectSession(platform, dir);
  const runs = (): RunView[] => sent.flatMap((m) => (m.kind === ToView.AgentRuns ? [m.runs] : [])).at(-1) ?? [];
  const history = () => sent.flatMap((m) => (m.kind === ToView.History ? [m.changes] : [])).at(-1) ?? [];
  const ask = (text: string, extra: Partial<Extract<HostMessage, { kind: ToHost.AiSend }>> = {}) => handle({ kind: ToHost.AiSend, text, context: null, images: [], run: AcpId.OpenCode, ...extra });
  const reviewed = (count = 1) => eventually(() => runs().filter((r) => r.status === RunStatus.Review).length >= count);
  const chats = () => (sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : [])).at(-1) ?? []).map((row) => row.id);
  const entered = () => sent.flatMap((m) => (m.kind === ToView.AgentEntered ? [m.entered] : [])).at(-1) ?? null;
  const worktrees = () => (existsSync(join(parent, '.feega-worktrees')) ? readdirSync(join(parent, '.feega-worktrees')) : []);

  return { parent, dir, sent, told, session, runs, history, chats, ask, reviewed, worktrees, entered, send: (m: HostMessage) => handle(m), read: (p: string) => readFileSync(join(dir, p), 'utf8'), exists: (p: string) => existsSync(join(dir, p)) };
}

describe('a message from the panel', () => {
  it('a message from the panel runs in the project folder by default: no worktree, no run to follow', async () => {
    const t = setup();

    await t.ask('disk src/Page.svelte');
    await eventually(() => t.history().length === 1);

    expect(t.read('src/Page.svelte')).toBe(AGENT_TEXT);
    expect(t.runs()).toEqual([]);
    expect(t.worktrees()).toEqual([]);
    expect(t.told).toEqual([]);
    await t.session.stop();
  });

  it('removes worktrees a crashed session left behind when it opens', async () => {
    const t = setup({ leftover: true });

    await eventually(() => t.worktrees().length === 0 && sh(t.dir, 'branch', '--list', 'feega/agent-*') === '');

    await t.session.stop();
  });
});
