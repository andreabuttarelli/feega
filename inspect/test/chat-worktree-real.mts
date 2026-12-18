import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../src/messages.ts';
import { memoryAccountStore } from '../src/host/account.ts';
import { memoryOnboardingStore } from '../src/host/onboarding.ts';
import { gitRepo } from '../src/host/git-session/git-cli.ts';
import { gitWorktrees } from '../src/host/agent-runs/git-worktrees.ts';
import { nodeGit } from '../src/host/node-git.ts';
import { AgentCheckout } from '../src/host/agent-runs/checkout.ts';
import { SettingKey } from '../src/settings.ts';
import { AgentEventKind } from '../src/host/ai/agent-session.ts';
import { inspectSession } from '../src/host/session.ts';

const agent = process.argv[2];
const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev' };
const ENV = { ...process.env, ...IDENTITY };
const parent = realpathSync(mkdtempSync(join(tmpdir(), 'chat-worktree-real-')));
const dir = join(parent, 'site');
mkdirSync(dir);
writeFileSync(join(dir, 'package.json'), '{}');
writeFileSync(join(dir, 'index.html'), '<h1>hi</h1>\n');
const sh = (...args: string[]) => execFileSync('git', args, { cwd: dir, env: ENV, encoding: 'utf8' }).trim();
sh('init', '-q', '-b', 'main');
sh('add', '-A');
sh('commit', '-q', '-m', 'first');

const sent: ViewMessage[] = [];
let handle: (m: HostMessage) => unknown = () => undefined;
const platform = {
  version: '1',
  launcher: '',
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
  chatImagesDir: join(parent, 'images'),
  git: (root: string) => nodeGit(root, ENV),
  sessionRepo: (root: string) => gitRepo(root, ENV),
  agentWorktrees: (root: string) => gitWorktrees(root, ENV)
} as never;

const session = inspectSession(platform, dir);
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

const turn = async (text: string, chat: string) => {
  const before = events().length;
  await send({ kind: ToHost.AiSend, text, context: null, images: [], chat });
  await until(() => events().slice(before).some(({ event }) => event.kind === AgentEventKind.Done || event.kind === AgentEventKind.Failed), 240_000);
  const failed = events().slice(before).find(({ event }) => event.kind === AgentEventKind.Failed);
  assert.equal(failed, undefined, `failed: ${JSON.stringify(failed)}`);
};

await send({ kind: ToHost.AiStart, agent: agent as never });
await until(() => chats().length === 1, 120_000);
const [chat] = chats();
await sleep(1500);

await turn('Create a file hello.txt containing hi. Reply in one word.', chat);
const [run] = runs();
const trees = join(parent, '.feega-worktrees');
const tree = join(trees, readdirSync(trees)[0]);
await until(() => existsSync(join(tree, 'hello.txt')), 240_000);
await sleep(5000);
assert.equal(readFileSync(join(tree, 'hello.txt'), 'utf8').trim(), 'hi');
assert.equal(existsSync(join(dir, 'hello.txt')), false, 'main checkout untouched');

await turn('Now write bye in it. Reply in one word.', chat);
await until(() => readFileSync(join(tree, 'hello.txt'), 'utf8').trim() === 'bye', 240_000);
assert.equal(readFileSync(join(tree, 'hello.txt'), 'utf8').trim(), 'bye');
assert.equal(existsSync(join(dir, 'hello.txt')), false, 'main checkout untouched');
assert.deepEqual(chats(), [chat]);
assert.equal(runs().length, 1);
assert.equal(runs()[0].id, run.id);
assert.equal(runs()[0].chat, chat);
assert.equal(events().every((m) => m.chat === chat), true, 'every reply is in the same chat');

await until(() => runs()[0]?.status === 'review', 240_000);
await send({ kind: ToHost.AgentRunEnter, id: run.id });
await sleep(500);
const entered = sent.flatMap((m) => (m.kind === ToView.AgentEntered ? [m.entered] : [])).at(-1);
assert.equal(entered?.run, run.id);
await send({ kind: ToHost.AgentRunLeave });
await sleep(300);
assert.equal(sent.flatMap((m) => (m.kind === ToView.AgentEntered ? [m.entered] : [])).at(-1), null);

console.log(agent, 'OK', JSON.stringify({ chat, run: run.id, status: runs()[0].status }));
clearInterval(answer);
await session.stop();
process.exit(0);
