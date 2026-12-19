import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../src/messages.ts';
import { memoryAccountStore } from '../src/host/account.ts';
import { memoryOnboardingStore } from '../src/host/onboarding.ts';
import { gitRepo } from '../src/host/git-session/git-cli.ts';
import { gitWorktrees } from '../src/host/agent-runs/git-worktrees.ts';
import { nodeGit } from '../src/host/node-git.ts';
import { AgentCheckout } from '../src/host/agent-runs/checkout.ts';
import { publishLocal } from '../src/host/local-bridge/publish.ts';
import { SettingKey } from '../src/settings.ts';
import { AgentEventKind } from '../src/host/ai/agent-session.ts';
import { inspectSession } from '../src/host/session.ts';
import { siblingWorkspace } from './workspace-fixture.mts';

process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

const agent = process.argv[2] ?? 'claude';
const PROJECT = 'landing';
const OTHER = 'app';
const OLD_TEXT = 'Sign in';
const NEW_TEXT = 'Welcome back';
const TURN_MS = 420_000;
const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev' };
const ENV = { ...process.env, ...IDENTITY };

const folder = realpathSync(siblingWorkspace());
const launcher = mkdtempSync(join(tmpdir(), 'ws-agent-launcher-'));
await build({ entryPoints: [fileURLToPath(new URL('../../npx/src/mcp/local-run.ts', import.meta.url))], outfile: join(launcher, 'mcp.cjs'), bundle: true, platform: 'node', format: 'cjs', target: 'node20', logLevel: 'error' });

const sent: ViewMessage[] = [];
let handle: (m: HostMessage) => unknown = () => undefined;
const platform = {
  version: '1',
  launcher,
  send: (m: ViewMessage) => void sent.push(m),
  receive: (h: typeof handle) => void (handle = h),
  settings: () => ({ [SettingKey.AgentCheckout]: AgentCheckout.Worktree }),
  stored: () => undefined,
  store: async () => undefined,
  log: () => undefined,
  confirm: async () => true,
  notify: () => undefined,
  warn: async () => false,
  account: memoryAccountStore(),
  onboarding: memoryOnboardingStore(),
  chatImagesDir: join(folder, '..', `images-${Date.now()}`),
  git: (root: string) => nodeGit(root, ENV),
  sessionRepo: (root: string) => gitRepo(root, ENV),
  agentWorktrees: (root: string) => gitWorktrees(root, ENV),
  localBridge: publishLocal
} as never;

const session = inspectSession(platform, folder, PROJECT);
const send = (m: HostMessage) => handle(m);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (check: () => boolean, ms: number) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) {
      throw new Error('timed out');
    }
    await sleep(100);
  }
};
const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m] : []));
const runs = () => sent.flatMap((m) => (m.kind === ToView.AgentRuns ? [m.runs] : [])).at(-1) ?? [];
const chats = () => (sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : [])).at(-1) ?? []).map((row) => row.id);
const answer = setInterval(() => {
  for (const { event } of events()) {
    if (event.kind === AgentEventKind.Permission && !(event as { done?: boolean }).done) {
      (event as { done?: boolean }).done = true;
      void send({ kind: ToHost.AiAnswer, id: event.id, optionId: event.options.find((o) => o.allows)?.id ?? null });
    }
  }
}, 100);

const finish = async (code: number) => {
  clearInterval(answer);
  await session.stop();
  process.exit(code);
};

try {
  await send({ kind: ToHost.AiStart, agent: agent as never });
  await until(() => chats().length === 1, 120_000);
  const [chat] = chats();
  await sleep(1500);

  const prompt = [
    'First, list the projects of this workspace exactly as Feega told you: name, root path, dev server URL, and the hosts map. Say how many repos there are.',
    `Then, in the ${OTHER} project, change the heading text "${OLD_TEXT}" on the login page to "${NEW_TEXT}". Reply "done" when finished.`
  ].join(' ');
  const before = events().length;
  await send({ kind: ToHost.AiSend, text: prompt, context: null, images: [], chat });
  await until(() => events().slice(before).some(({ event }) => event.kind === AgentEventKind.Done || event.kind === AgentEventKind.Failed), TURN_MS);
  await sleep(3000);

  const turn = events().slice(before).map(({ event }) => event);
  const failed = turn.find((event) => event.kind === AgentEventKind.Failed);
  const reply = turn.flatMap((event) => (event.kind === AgentEventKind.Text ? [event.text] : [])).join('');
  const tools = turn.flatMap((event) => (event.kind === AgentEventKind.Tool ? [`${event.tool.title} [${event.tool.status}]`] : []));
  console.log('REPLY\n' + reply);
  console.log('TOOLS\n' + [...new Set(tools)].join('\n'));
  assert.equal(failed, undefined, `failed: ${JSON.stringify(failed)}`);

  const shelf = join(folder, '.feega-worktrees');
  const trees = existsSync(shelf) ? readdirSync(shelf).filter((name) => existsSync(join(shelf, name, '.git'))) : [];
  const found = trees.flatMap((name) => {
    const dir = join(shelf, name);
    const branch = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: dir, env: ENV, encoding: 'utf8' }).trim();
    const origin = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: dir, env: ENV, encoding: 'utf8' }).trim();
    const login = join(dir, 'src/routes/login/+page.svelte');
    return [{ dir, top: branch, origin, edited: existsSync(login) && readFileSync(login, 'utf8').includes(NEW_TEXT) }];
  });
  console.log('WORKTREES\n' + JSON.stringify(found, null, 2));
  console.log('RUNS\n' + JSON.stringify(runs().map((run) => ({ id: run.id, branch: run.branch, status: run.status, files: run.files.map((file) => file.path) })), null, 2));

  const realLogin = readFileSync(join(folder, OTHER, 'src/routes/login/+page.svelte'), 'utf8');
  assert.equal(realLogin.includes(NEW_TEXT), false, 'the real app checkout is untouched until approval');
  assert.equal(found.some((tree) => tree.edited && tree.origin.includes(`${OTHER}/.git`)), true, 'the edit landed in a worktree of the app repo');
  console.log('OK', agent);
  await finish(0);
} catch (error) {
  console.error('FAIL', error);
  await finish(1);
}
