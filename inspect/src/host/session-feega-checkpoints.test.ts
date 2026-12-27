import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { LiveProp, Side } from '@feega/live-edit/live-fields';
import { LayoutChoice, SettingKey } from '../settings';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import { type Platform } from './platform';
import { inspectSession } from './session';
import { AgentEventKind, type OpenAgent } from './ai/agent-session';
import { openAcpAgent } from './ai/acp-session';
import type { AgentEnv } from './agents';
import { AcpId } from './ai/acp-agents';

const FAKE = fileURLToPath(new URL('./ai/fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 15_000;
const PAGE = '<section class="px-4 py-8"><h1>Hi</h1></section>\n';
const PADDING = { at: 'src/Page.svelte:1:1', prop: LiveProp.Padding, side: Side.X, value: '24px', rem: 16 };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' });
const CHECKPOINTS = 'refs/feega/checkpoints';
const cleanups: string[] = [];

const eventually = async (check: () => boolean, label = 'condition') => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error(`timed out: ${label}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
};

const gitState = (cwd: string) =>
  ['rev-parse HEAD', 'symbolic-ref HEAD', 'ls-files -s', 'stash list', 'for-each-ref --format=%(refname)%20%(objectname) refs/heads refs/tags refs/remotes', 'config --local --list']
    .map((line) => sh(cwd, ...line.split(' ')))
    .join('|');

const digest = (file: string) => createHash('sha1').update(readFileSync(file)).digest('hex');

function open(layout: LayoutChoice) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'feega-session-ck-')));
  cleanups.push(dir);
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(dir, 'src/Page.svelte'), PAGE);
  writeFileSync(join(dir, 'README.md'), 'readme\n');
  writeFileSync(join(dir, '.env'), 'SECRET=1\n');
  sh(dir, 'init', '-q', '-b', 'main');
  sh(dir, 'config', 'user.email', 'a@b.c');
  sh(dir, 'config', 'user.name', 'A');
  sh(dir, 'add', '-A');
  sh(dir, 'commit', '-q', '-m', 'first');
  const startedFile = join(dir, '..', `${dir.split('/').pop()}-started`);
  cleanups.push(startedFile);
  process.env.FAKE_STARTED_FILE = startedFile;
  const sent: ViewMessage[] = [];
  const stored: string[] = [];
  let handle: (message: HostMessage) => unknown = () => undefined;
  const env: AgentEnv = { path: ['/bin'], home: '/home/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] };
  const present = new Set<AcpId>();
  const adapters = { ready: (id: AcpId) => present.has(id), install: async (id: AcpId) => void present.add(id), launch: () => ({ command: '/node', args: ['/adapter.js'] }) };
  const openAgent: OpenAgent = (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps);
  const platform = {
    version: '1',
    launcher: '/ext/dist/launcher',
    send: (message: ViewMessage) => void sent.push(message),
    receive: (h: (message: HostMessage) => unknown) => void (handle = h),
    settings: () => ({ [SettingKey.Layout]: layout }),
    stored: () => undefined,
    store: async (_key: string, value: unknown) => void stored.push(JSON.stringify(value)),
    log: () => undefined,
    confirm: async () => true,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    chatImagesDir: join(dir, '..', `${dir.split('/').pop()}-images`),
    awakeHolder: { hold: () => () => undefined },
    ai: { env: () => env, open: openAgent, adapters, home: mkdtempSync(join(tmpdir(), 'session-ck-home-')) }
  } as unknown as Platform;
  const session = inspectSession(platform, dir);
  const refs = () => sh(dir, 'for-each-ref', '--format=%(refname)', CHECKPOINTS).split('\n').filter(Boolean);
  const last = <K extends ToView>(kind: K) => sent.filter((m) => m.kind === kind).at(-1) as Extract<ViewMessage, { kind: K }> | undefined;

  return { dir, sent, stored, session, send: (m: HostMessage) => handle(m), refs, last, startedFile };
}

afterEach(() => {
  delete process.env.FEEGA_CHECKPOINT_PAUSE_MS;
  cleanups.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true }));
});

describe('checkpoints in a real session', () => {
  it('chat layout: baseline, hand edit, turn with a hidden title, pause, undo one, going back, close', async () => {
    process.env.FEEGA_CHECKPOINT_PAUSE_MS = '2500';
    const app = open(LayoutChoice.Chat);
    const readme = digest(join(app.dir, 'README.md'));
    const env = digest(join(app.dir, '.env'));
    const git = gitState(app.dir);

    await eventually(() => app.refs().length === 1 && app.last(ToView.Checkpoints) !== undefined, 'baseline');
    const baseline = app.last(ToView.Checkpoints)!.checkpoints.at(0)!;
    expect(baseline.title).toBe('Where you started');
    expect(gitState(app.dir)).toBe(git);

    await app.send({ kind: ToHost.Edit, ask: PADDING });
    await eventually(() => app.last(ToView.History) !== undefined, 'history');
    const handEdited = readFileSync(join(app.dir, 'src/Page.svelte'), 'utf8');
    expect(handEdited).not.toBe(PAGE);

    const sentAt = Date.now();
    await app.send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await app.send({ kind: ToHost.AiSend, text: 'titled src/Page.svelte', context: null, images: [] });
    await eventually(() => existsSync(app.startedFile), 'agent started');
    const startMs = Number(readFileSync(app.startedFile, 'utf8')) - sentAt;
    console.log(`send to agent start: ${startMs} ms`);
    await eventually(() => app.sent.some((m) => m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Done), 'turn done');

    const shown = app.sent.flatMap((m) => (m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Text ? [m.event.text] : [])).join('');
    expect(shown).toContain('Made the heading bigger.');
    expect(shown).not.toMatch(/feega-title|<!--|-->/);
    expect(app.stored.join('')).not.toContain('feega-title');
    expect(app.refs().length).toBe(2);
    const beforeTurn = app.last(ToView.Checkpoints)!.checkpoints.find((one) => one.reason === 'big turn')!;
    expect(sh(app.dir, 'show', `${beforeTurn.ref.replace(/^/, '')}:src/Page.svelte`)).toBe(handEdited);

    await eventually(() => app.refs().length >= 3, 'pause checkpoint');
    await app.send({ kind: ToHost.Checkpoints });
    await new Promise((resolve) => setTimeout(resolve, 300));
    console.log('history rows', app.last(ToView.History)?.changes.length, 'checkpoint msgs', app.sent.filter((m) => m.kind === ToView.Checkpoints).map((m) => (m as { entries: unknown[] }).entries.length).join());
    const entries = app.last(ToView.Checkpoints)!.entries;
    expect(entries.length).toBeGreaterThan(0);

    const hand = entries.find((one) => one.who === 'you')!;
    await app.send({ kind: ToHost.ChangeUndoOne, id: hand.id });
    await eventually(() => app.last(ToView.ChangeUndone) !== undefined, 'undone');

    const refsBack = app.last(ToView.Checkpoints)!.checkpoints;
    await app.send({ kind: ToHost.CheckpointBack, ref: refsBack.at(-1)!.ref });
    await eventually(() => app.last(ToView.CheckpointBack)?.ok === true, 'going back');
    expect(readFileSync(join(app.dir, 'src/Page.svelte'), 'utf8')).toBe(PAGE);
    const undoRef = app.last(ToView.CheckpointBack)!.undo!;
    await app.send({ kind: ToHost.CheckpointBack, ref: undoRef });
    await eventually(() => app.sent.filter((m) => m.kind === ToView.CheckpointBack).length === 2, 'undo going back');

    await app.session.stop();
    await new Promise((resolve) => setTimeout(resolve, 1500));

    expect(gitState(app.dir)).toBe(git);
    expect(digest(join(app.dir, 'README.md'))).toBe(readme);
    expect(digest(join(app.dir, '.env'))).toBe(env);
    expect(existsSync(join(app.dir, '.git', 'index.lock'))).toBe(false);
    expect(sh(app.dir, 'status', '--porcelain')).not.toContain('feega');
  }, 60_000);

  it('an edit sent at once waits for the baseline, so the baseline keeps the original', async () => {
    const app = open(LayoutChoice.Chat);
    await app.send({ kind: ToHost.Edit, ask: PADDING });
    await eventually(() => app.refs().length >= 1, 'baseline');
    const [oldest] = sh(app.dir, 'for-each-ref', '--sort=refname', '--format=%(refname)', CHECKPOINTS).split('\n');

    expect(sh(app.dir, 'show', `${oldest}:src/Page.svelte`)).toBe(PAGE);
    expect(readFileSync(join(app.dir, 'src/Page.svelte'), 'utf8')).not.toBe(PAGE);
    await app.session.stop();
  }, 60_000);

  it('classic layout: no ref ever appears', async () => {
    process.env.FEEGA_CHECKPOINT_PAUSE_MS = '300';
    const app = open(LayoutChoice.Classic);
    await app.send({ kind: ToHost.Edit, ask: PADDING });
    await app.send({ kind: ToHost.AiStart, agent: AcpId.OpenCode });
    await app.send({ kind: ToHost.AiSend, text: 'titled src/Page.svelte', context: null, images: [] });
    await eventually(() => app.sent.some((m) => m.kind === ToView.AiEvent && m.event.kind === AgentEventKind.Done), 'turn done');
    await app.send({ kind: ToHost.CheckpointNow });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await app.session.stop();
    await new Promise((resolve) => setTimeout(resolve, 800));

    expect(app.refs()).toEqual([]);
    expect(app.sent.some((m) => m.kind === ToView.Checkpoints)).toBe(false);
  }, 60_000);
});
