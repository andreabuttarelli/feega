import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../src/messages.ts';
import { memoryAccountStore } from '../src/host/account.ts';
import { memoryOnboardingStore } from '../src/host/onboarding.ts';
import { gitRepo } from '../src/host/git-session/git-cli.ts';
import { gitWorktrees } from '../src/host/agent-runs/git-worktrees.ts';
import { nodeGit } from '../src/host/node-git.ts';
import { AgentCheckout } from '../src/host/agent-runs/checkout.ts';
import { SettingKey } from '../src/settings.ts';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { inspectSession } from '../src/host/session.ts';

process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const LAUNCHER = fileURLToPath(new URL('../dist/launcher/', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev' };
const ENV = { ...process.env, ...IDENTITY };
const POLL_MS = 50;
const LONG_MS = 120_000;
const PREWAIT_MS = Number(process.env.PREWAIT_MS ?? 0);

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'follow-real-')));
const dir = join(parent, 'site');
mkdirSync(dir);
cpSync(SOURCE, dir, { recursive: true });
symlinkSync(MODULES, join(dir, 'node_modules'));
writeFileSync(join(dir, '.gitignore'), 'node_modules\n.svelte-kit\n');
const sh = (...args: string[]) => execFileSync('git', args, { cwd: dir, env: ENV, encoding: 'utf8' }).trim();
sh('init', '-q', '-b', 'main');
sh('add', '-A');
sh('commit', '-q', '-m', 'first');

const sent: { at: number; m: ViewMessage }[] = [];
let handle: (m: HostMessage) => unknown = () => undefined;
const platform = {
  version: '1',
  launcher: LAUNCHER,
  send: (m: ViewMessage) => void sent.push({ at: Date.now(), m }),
  receive: (h: typeof handle) => void (handle = h),
  settings: () => ({ [SettingKey.AgentCheckout]: AgentCheckout.Worktree, [SettingKey.DevCommand]: '' }),
  stored: () => undefined,
  store: async () => undefined,
  log: () => undefined,
  confirm: async () => true,
  notify: () => undefined,
  warn: async () => false,
  account: memoryAccountStore(),
  onboarding: memoryOnboardingStore(),
  chatImagesDir: join(parent, 'images'),
  git: (root: string) => nodeGit(root, ENV),
  sessionRepo: (root: string) => gitRepo(root, ENV),
  agentWorktrees: (root: string) => gitWorktrees(root, ENV),
  ai: { env: () => ({ path: ['/bin'], home: '/none', exists: (p: string) => p === '/bin/opencode', appName: '', extensions: [] }), open: (_launch: unknown, deps: never) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps) }
} as never;

const session = inspectSession(platform, dir);
const booted = Date.now();
await session.start();
const send = (m: HostMessage) => handle(m);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (check: () => boolean, ms: number) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) {
      throw new Error('timed out');
    }
    await sleep(POLL_MS);
  }
};
const kinds = <K extends ToView>(kind: K) => sent.filter((s) => s.m.kind === kind);
const runs = () => ((kinds(ToView.AgentRuns).at(-1)?.m as { runs: { id: string; status: string }[] } | undefined)?.runs ?? []);
const chats = () => (((kinds(ToView.AiChats).at(-1)?.m as { chats: { id: string }[] } | undefined)?.chats) ?? []).map((row) => row.id);

await until(() => kinds(ToView.App).length > 0, LONG_MS);
const mainUrl = (kinds(ToView.App).at(-1)!.m as { url: string }).url;
console.log('RESULT main app url posted', kinds(ToView.App).at(-1)!.at - booted, 'ms');
const mainProbe = Date.now();
await (await fetch(mainUrl)).text();
console.log('RESULT main first page', Date.now() - mainProbe, 'ms');
await send({ kind: ToHost.AiStart, agent: 'opencode' as never });
await until(() => chats().length === 1, LONG_MS);
const [chat] = chats();
await sleep(1500);
await send({ kind: ToHost.AiSend, text: 'park', context: null, images: [], chat });
await until(() => runs().length === 1 && runs()[0].status === 'working', LONG_MS);
await sleep(PREWAIT_MS);

const apps = kinds(ToView.App).length;
const clicked = Date.now();
await send({ kind: ToHost.AgentRunEnter, id: runs()[0].id });
const entered = kinds(ToView.AgentEntered).find((s) => s.at >= clicked && (s.m as { entered: unknown }).entered);
console.log('RESULT enter resolved', Date.now() - clicked, 'ms', entered ? `entered posted +${entered.at - clicked}` : 'no entered');
await until(() => kinds(ToView.App).length > apps, LONG_MS);
console.log('RESULT app url posted', kinds(ToView.App).at(-1)!.at - clicked, 'ms');
const url = (kinds(ToView.App).at(-1)!.m as { url: string }).url;
const probe = Date.now();
const res = await fetch(url);
await res.text();
console.log('RESULT first page fetch', res.status, Date.now() - probe, 'ms; click to first page', Date.now() - clicked, 'ms', readdirSync(join(parent, '.feega-worktrees')).length);
const backAt = Date.now();
await send({ kind: ToHost.AgentRunLeave });
console.log('RESULT back to main', Date.now() - backAt, 'ms');
sh('branch', 'other');
await until(() => true, 0);
const idleAfter = (from: number) => kinds(ToView.TreeSwitch).find((s) => s.at >= from && (s.m as { state: { phase: string } }).state.phase === 'idle');
const switchAt = Date.now();
await send({ kind: ToHost.GitSwitch, name: 'other' });
await until(() => idleAfter(switchAt) !== undefined, LONG_MS);
console.log('RESULT branch switch', Date.now() - switchAt, 'ms');
await session.stop();
process.exit(0);
