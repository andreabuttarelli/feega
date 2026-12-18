import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { gitWorktrees } from './agent-runs/git-worktrees';
import { serializeFlow, StepKind, type Flow } from './flow-record';
import { AgentCheckout } from './agent-runs/checkout';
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

const projectScans = vi.hoisted(() => ({ count: 0 }));

vi.mock('./project-scan', async (original) => {
  const real = await original<typeof import('./project-scan')>();

  return { ...real, scanProject: (...args: Parameters<typeof real.scanProject>) => (projectScans.count++, real.scanProject(...args)) };
});

const FAKE = fileURLToPath(new URL('./ai/fake-acp-agent.mjs', import.meta.url));
const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const WAIT_MS = 8000;
const PAGE = '<h1>Hi</h1>\n';
const AGENT_TEXT = 'written by the agent\n';
const SCANNED_SOURCES = 4000;
const SETTLE_MS = 3000;

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

function setup({ git = true, leftover = false, checkout = AgentCheckout.Worktree, sources = 0 } = {}) {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-session-runs-')));
  const dir = join(parent, 'site');
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{}');
  writeFileSync(join(dir, 'src/Page.svelte'), PAGE);
  writeFileSync(join(dir, 'src/Other.svelte'), '<p>other</p>\n');
  for (let n = 0; n < sources; n++) {
    writeFileSync(join(dir, `src/Gen${n}.svelte`), `<p>${n}</p>\n`);
  }
  if (git) {
    sh(dir, 'init', '-q', '-b', 'main');
    sh(dir, 'add', '-A');
    sh(dir, 'commit', '-q', '-m', 'first');
  }
  if (leftover) {
    execFileSync('git', ['worktree', 'add', '-q', '-b', 'feega/agent-stale', join(parent, '.feega-worktrees/stale'), 'HEAD'], { cwd: dir, env: ENV });
  }
  const mode = { checkout };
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
    settings: () => ({ [SettingKey.AgentCheckout]: mode.checkout }),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    confirm: async () => true,
    notify: (text: string) => void told.push(text),
    warn: async () => false,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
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

  return { mode, parent, dir, sent, told, session, runs, history, chats, ask, reviewed, worktrees, entered, send: (m: HostMessage) => handle(m), read: (p: string) => readFileSync(join(dir, p), 'utf8'), exists: (p: string) => existsSync(join(dir, p)) };
}

describe('an agent run from the panel to the working tree', () => {
  it('answers a message in the chat it was sent to, and moves that chat into a worktree when checkout switches to it', async () => {
    const t = setup({ checkout: AgentCheckout.Main });
    await t.ask('hello');
    await eventually(() => t.sent.some((m) => m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Done));
    const chat = t.sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : [])).at(-1)![0]!.id;
    t.mode.checkout = AgentCheckout.Worktree;
    const before = t.sent.length;

    await t.send({ kind: ToHost.AiSend, text: 'again', context: null, images: [], chat });
    await eventually(() => t.sent.slice(before).some((m) => m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Done));

    const heard = t.sent.slice(before).flatMap((m) => (m.kind === ToView.AiEvent ? [m.chat] : []));
    expect(new Set(heard)).toEqual(new Set([chat]));
    expect(t.runs().map((run) => run.chat)).toEqual([chat]);
    await t.session.stop();
  });

  it('keeps one chat and one worktree across turns and leaves the main checkout alone', async () => {
    const t = setup();
    await t.send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await eventually(() => t.chats().length === 1);
    const [chat] = t.chats();

    await t.send({ kind: ToHost.AiSend, text: 'disk src/Page.svelte', context: null, images: [], chat });
    await t.reviewed();
    const [first] = t.runs();
    await t.send({ kind: ToHost.AiSend, text: 'disk src/Other.svelte', context: null, images: [], chat });
    await eventually(() => t.runs()[0]?.files.length === 2);

    expect(t.chats()).toEqual([chat]);
    expect(t.runs().map((run) => run.chat)).toEqual([chat]);
    expect(t.runs()[0].id).toBe(first.id);
    expect(t.worktrees()).toHaveLength(1);
    expect(readFileSync(join(t.parent, '.feega-worktrees', t.worktrees()[0], 'src/Page.svelte'), 'utf8')).toBe(AGENT_TEXT);
    expect(t.read('src/Page.svelte')).toBe(PAGE);
    expect(sh(t.dir, 'status', '--porcelain')).toBe('');
    await t.session.stop();
  });

  it('runs the agent of a chat inside that chat worktree, and tells it the worktree path, not the project', async () => {
    const t = setup();
    await t.send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await eventually(() => t.chats().length === 1);

    await t.send({ kind: ToHost.AiSend, text: 'echo', context: 'picked <h1>', images: [], chat: t.chats()[0] });
    await t.reviewed();

    const tree = join(t.parent, '.feega-worktrees', t.worktrees()[0]);
    const said = t.sent.flatMap((m) => (m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Text ? [m.event.text] : [])).join('');
    expect(said).toContain(`project: ${tree}`);
    expect(said).not.toContain(`project: ${t.dir}`);
    await t.session.stop();
  });

  it('works in a worktree beside the project and leaves the working tree and branch alone until approved', async () => {
    const t = setup();
    const head = sh(t.dir, 'rev-parse', 'HEAD');

    await t.ask('disk src/Page.svelte');
    await t.reviewed();

    expect(t.read('src/Page.svelte')).toBe(PAGE);
    expect(sh(t.dir, 'status', '--porcelain')).toBe('');
    expect(sh(t.dir, 'rev-parse', 'HEAD')).toBe(head);
    expect(t.worktrees()).toHaveLength(1);
    expect(sh(t.dir, 'branch', '--list', 'feega/agent-*')).toContain('feega/agent-');
    const [run] = t.runs();
    expect(run).toMatchObject({ agent: 'OpenCode', prompt: 'disk src/Page.svelte', status: RunStatus.Review });
    expect(run.files).toMatchObject([{ path: 'src/Page.svelte', kind: 'modified', diff: { added: 1, removed: 1 } }]);
    expect(t.history()).toEqual([]);
    await t.session.stop();
  });

  it('branches from the session checkpoint, so the agent sees the Feega edits made before it', async () => {
    const t = setup();
    await t.send({ kind: ToHost.Edit, ask: { at: 'src/Page.svelte:1:1', prop: 'text', value: 'Hello', was: 'Hi' } as never });
    const edited = t.read('src/Page.svelte');

    await t.ask('read src/Page.svelte');
    await eventually(() => t.sent.some((m) => m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Text && m.event.text === edited));

    expect(edited).not.toBe(PAGE);
    await t.session.stop();
  });

  it('approve lands the diff as one undoable edit marked by agent, then removes the worktree and branch', async () => {
    const t = setup();
    await t.ask('disk src/Page.svelte');
    await t.reviewed();
    const [run] = t.runs();

    await t.send({ kind: ToHost.AgentRunApprove, id: run.id });
    await eventually(() => t.runs().length === 0);

    expect(t.read('src/Page.svelte')).toBe(AGENT_TEXT);
    expect(t.history()).toMatchObject([{ prop: 'agent', value: 'OpenCode', agent: true, files: ['src/Page.svelte'] }]);
    const [ref] = sh(t.dir, 'for-each-ref', '--format=%(refname)', 'refs/feega/sessions').split('\n');
    expect(sh(t.dir, 'log', '-1', '--format=%B', ref)).toContain('Feega by agent: disk src/Page.svelte');
    expect(sh(t.dir, 'log', '-1', '--format=%B', ref)).toContain('Co-authored-by: OpenCode (via Feega)');
    expect(t.worktrees()).toEqual([]);
    expect(sh(t.dir, 'branch', '--list', 'feega/agent-*')).toBe('');

    await t.send({ kind: ToHost.Undo });
    expect(t.read('src/Page.svelte')).toBe(PAGE);
    await t.session.stop();
  });

  it('reject deletes the worktree and branch and the files stay as they were', async () => {
    const t = setup();
    await t.ask('disk src/Page.svelte');
    await t.reviewed();

    await t.send({ kind: ToHost.AgentRunReject, id: t.runs()[0].id });
    await eventually(() => t.runs().length === 0);

    expect(t.read('src/Page.svelte')).toBe(PAGE);
    expect(t.worktrees()).toEqual([]);
    expect(sh(t.dir, 'branch', '--list', 'feega/agent-*')).toBe('');
    expect(t.history()).toEqual([]);
    await t.session.stop();
  });

  it('shows a conflict instead of overwriting a file the user changed meanwhile', async () => {
    const t = setup();
    await t.ask('disk src/Page.svelte');
    await t.reviewed();
    writeFileSync(join(t.dir, 'src/Page.svelte'), '<h1>User edit</h1>\n');

    await t.send({ kind: ToHost.AgentRunApprove, id: t.runs()[0].id });

    expect(t.runs()[0]).toMatchObject({ status: RunStatus.Conflict, conflicts: ['src/Page.svelte'] });
    expect(t.read('src/Page.svelte')).toBe('<h1>User edit</h1>\n');
    expect(t.history()).toEqual([]);
    await t.session.stop();
  });

  it('shows the flow and the page an approved run adds, without leaving the view', async () => {
    const t = setup();
    await t.ask('disk src/Page.svelte');
    await t.reviewed();
    const [run] = t.runs();
    const tree = join(t.parent, '.feega-worktrees', readdirSync(join(t.parent, '.feega-worktrees'))[0]);
    const flow: Flow = { name: 'Signup', slug: 'signup', start: '/', viewport: { w: 1280, h: 800 }, steps: [{ url: '/', kind: StepKind.Click, label: "Click 'go'", src: null, rect: null, image: 'signup/01.webp' }] };
    mkdirSync(join(tree, '.feega/flows'), { recursive: true });
    writeFileSync(join(tree, '.feega/flows/signup.json'), serializeFlow(flow));
    mkdirSync(join(tree, 'src/routes/pricing'), { recursive: true });
    writeFileSync(join(tree, 'src/routes/pricing/+page.svelte'), '<h1>Pricing</h1>\n');
    const before = t.sent.length;

    await t.send({ kind: ToHost.AgentRunApprove, id: run.id });

    await eventually(() => t.sent.slice(before).some((m) => m.kind === ToView.Flows && m.flows.some((one) => one.flow.slug === 'signup')));
    await eventually(() => t.sent.slice(before).some((m) => m.kind === ToView.FilesChanged && m.files.includes('src/routes/pricing/+page.svelte')));
    await t.session.stop();
  });

  it('keeps parallel runs apart and approves one without the other', async () => {
    const t = setup();
    await t.ask('disk src/Page.svelte');
    await t.ask('disk src/Other.svelte');
    await t.reviewed(2);

    expect(t.worktrees()).toHaveLength(2);
    const first = t.runs().find((r) => r.files[0].path === 'src/Page.svelte')!;
    await t.send({ kind: ToHost.AgentRunApprove, id: first.id });
    await eventually(() => t.runs().length === 1);

    expect(t.read('src/Page.svelte')).toBe(AGENT_TEXT);
    expect(t.read('src/Other.svelte')).toBe('<p>other</p>\n');
    expect(t.worktrees()).toHaveLength(1);
    await t.session.stop();
    expect(t.worktrees()).toEqual([]);
  });

  it('asks again in the same worktree and reviews the combined result', async () => {
    const t = setup();
    await t.ask('disk src/Page.svelte');
    await t.reviewed();
    const [run] = t.runs();

    await t.send({ kind: ToHost.AiSend, text: 'disk src/Other.svelte', context: null, images: [], chat: run.chat! });
    await eventually(() => t.runs()[0]?.files.length === 2);

    expect(t.runs()[0].files.map((f) => f.path)).toEqual(['src/Other.svelte', 'src/Page.svelte']);
    expect(t.worktrees()).toHaveLength(1);
    await t.session.stop();
  });

  it('points the agent MCP server at the worktree, and an ordinary chat at the project', async () => {
    const t = setup();
    await t.ask('mcp');
    await t.reviewed();
    const text = (t.sent.flatMap((m) => (m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Text ? [m.event.text] : [])).at(-1) ?? '[]');
    const project = (JSON.parse(text) as { env: { name: string; value: string }[] }[])[0].env.find((e) => e.name === 'FEEGA_PROJECT')!.value;

    expect(project.startsWith(t.dir)).toBe(false);
    expect(dirname(dirname(project))).toBe(t.parent);
    await t.session.stop();
  });

  it('falls back to the ordinary chat and says so when the folder is not a git repository', async () => {
    const t = setup({ git: false });
    await t.send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });

    await t.ask('disk src/Page.svelte');
    await eventually(() => t.history().length === 1);

    expect(t.read('src/Page.svelte')).toBe(AGENT_TEXT);
    expect(t.told.some((text) => text.includes('not a git repository'))).toBe(true);
    expect(t.runs()).toEqual([]);
    await t.session.stop();
  });

  it('rejecting a run that is still working stops its agent and removes the worktree', async () => {
    const t = setup();
    await t.ask('park');
    await eventually(() => t.runs().length === 1 && t.sent.some((m) => m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Text && m.event.text === 'parked'));

    await t.send({ kind: ToHost.AgentRunReject, id: t.runs()[0].id });
    await eventually(() => t.runs().length === 0 && t.worktrees().length === 0);

    expect(sh(t.dir, 'branch', '--list', 'feega/agent-*')).toBe('');
    await t.session.stop();
  });

  it('removes worktrees a crashed session left behind when it opens', async () => {
    const t = setup({ leftover: true });

    await eventually(() => t.worktrees().length === 0 && sh(t.dir, 'branch', '--list', 'feega/agent-*') === '');

    await t.session.stop();
  });

  it('works in the main checkout when asked to: an ordinary chat, no worktree', async () => {
    const t = setup({ checkout: AgentCheckout.Main });

    await t.ask('disk src/Page.svelte');
    await eventually(() => t.history().length === 1);

    expect(t.read('src/Page.svelte')).toBe(AGENT_TEXT);
    expect(t.runs()).toEqual([]);
    expect(t.worktrees()).toEqual([]);
    expect(t.told).toEqual([]);
    await t.session.stop();
  });

  it('enters the worktree of a run, edits land there, and going back returns to the main checkout', async () => {
    const t = setup();
    await t.ask('disk src/Other.svelte');
    await t.reviewed();
    const [run] = t.runs();
    const tree = join(t.parent, '.feega-worktrees', t.worktrees()[0]);

    await t.send({ kind: ToHost.AgentRunEnter, id: run.id });
    await t.send({ kind: ToHost.Edit, ask: { at: 'src/Page.svelte:1:1', prop: 'text', value: 'Hello', was: 'Hi' } as never });

    expect(t.entered()).toMatchObject({ run: run.id, agent: 'OpenCode' });
    expect(readFileSync(join(tree, 'src/Page.svelte'), 'utf8')).not.toBe(PAGE);
    expect(t.read('src/Page.svelte')).toBe(PAGE);

    await t.send({ kind: ToHost.AgentRunLeave });
    await t.send({ kind: ToHost.Edit, ask: { at: 'src/Page.svelte:1:1', prop: 'text', value: 'Hey', was: 'Hi' } as never });

    expect(t.entered()).toBeNull();
    expect(t.read('src/Page.svelte')).not.toBe(PAGE);
    await t.session.stop();
  });

  it('shows the worktree before the design scan of the new tree is done', async () => {
    const t = setup({ sources: SCANNED_SOURCES });
    await t.ask('disk src/Other.svelte');
    await t.reviewed();
    const [run] = t.runs();
    await t.send({ kind: ToHost.DesignRead });
    await eventually(() => t.sent.some((m) => m.kind === ToView.Typography));
    const start = t.sent.length;

    await t.send({ kind: ToHost.AgentRunEnter, id: run.id });

    const enteredAt = t.sent.findIndex((m, at) => at >= start && m.kind === ToView.AgentEntered && m.entered !== null);
    const designAt = t.sent.findIndex((m, at) => at >= start && m.kind === ToView.Design);
    expect(enteredAt).toBeGreaterThan(-1);
    expect(designAt === -1 || designAt > enteredAt).toBe(true);
    await eventually(() => t.sent.findIndex((m, at) => at >= start && m.kind === ToView.Design) > -1);
    await t.session.stop();
  });

  it('reads the project once for the whole design view of a new tree', async () => {
    const t = setup({ sources: SCANNED_SOURCES });
    await t.ask('disk src/Other.svelte');
    await t.reviewed();
    const [run] = t.runs();
    await t.send({ kind: ToHost.DesignRead });
    await eventually(() => t.sent.some((m) => m.kind === ToView.Typography));
    const start = t.sent.length;
    projectScans.count = 0;

    await t.send({ kind: ToHost.AgentRunEnter, id: run.id });
    await eventually(() => t.sent.slice(start).some((m) => m.kind === ToView.Typography));

    expect(projectScans.count).toBe(1);
    await t.session.stop();
  });

  it('drops the design view of a tree that was left before it finished', async () => {
    const t = setup({ sources: SCANNED_SOURCES });
    await t.ask('disk src/Other.svelte');
    await t.reviewed();
    const [run] = t.runs();
    await t.send({ kind: ToHost.DesignRead });
    await eventually(() => t.sent.some((m) => m.kind === ToView.Typography));
    const start = t.sent.length;

    await t.send({ kind: ToHost.AgentRunEnter, id: run.id });
    await t.send({ kind: ToHost.AgentRunLeave });
    await eventually(() => t.sent.slice(start).some((m) => m.kind === ToView.Typography));
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

    expect(t.sent.slice(start).filter((m) => m.kind === ToView.Typography)).toHaveLength(1);
    await t.session.stop();
  });

  it('goes back to the main checkout before approving the run it is inside', async () => {
    const t = setup();
    await t.ask('disk src/Page.svelte');
    await t.reviewed();
    const [run] = t.runs();
    await t.send({ kind: ToHost.AgentRunEnter, id: run.id });

    await t.send({ kind: ToHost.AgentRunApprove, id: run.id });
    await eventually(() => t.runs().length === 0);

    expect(t.entered()).toBeNull();
    expect(t.read('src/Page.svelte')).toBe(AGENT_TEXT);
    await t.session.stop();
  });
});
