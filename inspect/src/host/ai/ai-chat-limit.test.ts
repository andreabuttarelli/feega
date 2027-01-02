import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord } from './ai-chat';
import { AgentEventKind, type AgentEvent } from './agent-session';
import { imageStore } from './image-store';
import { MAX_LIMIT_TRIES, pauseOf } from './limit-pause';
import { Policy } from './permission-policy';
import { ItemKind } from './transcript';

const HOUR = 3_600_000;
const START = new Date(2027, 0, 2, 12, 0).getTime();
const LIMITED = '429 rate limit exceeded';
const open: { close: () => void }[] = [];

afterEach(() => open.splice(0).forEach((chat) => chat.close()));

function machine(kept: ChatRecord[] = []) {
  const root = mkdtempSync(join(tmpdir(), 'ai-chat-limit-'));
  const seen = { now: START, prompts: [] as string[], opened: [] as string[], answer: { kind: AgentEventKind.Failed, reason: LIMITED } as AgentEvent, resetsAt: null as number | null };
  let stored = kept;
  let ids = 0;
  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => ['/bin/opencode', '/bin/claude'].includes(p), appName: '', extensions: [] }),
    open: async (_launch, deps) => {
      seen.opened.push(deps.chat);

      return {
        id: 's1',
        resumed: true,
        images: false,
        working: false,
        seen: () => 0,
        send: async (prompt) => {
          seen.prompts.push(prompt);
          seen.resetsAt && deps.onQuota?.({ windows: [{ percent: 100, resetsAt: new Date(seen.resetsAt).toISOString() }] });
          deps.emit({ kind: AgentEventKind.Text, text: 'half of the work' });
          deps.emit(seen.answer);
        },
        cancel: async () => undefined,
        answer: () => undefined,
        setMode: async () => undefined,
        setConfig: async () => undefined,
        close: () => undefined,
        stop: () => undefined
      };
    },
    confirm: async () => true,
    where: () => '',
    view: () => null,
    adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [], env: {} }), runtime: () => ({}) as never },
    post: () => undefined,
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => Policy.Ask, set: () => undefined, runnerAuto: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = structuredClone(records)) },
    now: () => seen.now,
    newId: () => `c${++ids}`,
    limitTickMs: 5,
    created: () => undefined,
    configured: () => undefined,
    mcp: () => [],
    images: imageStore({ dir: join(root, 'images'), maxBytes: 1024 * 1024 }),
    alerts: { raise: async () => undefined, clear: () => undefined },
    agents: async () => [],
    idleMs: 60_000
  });
  open.push(chat);
  const items = (id: string) => stored.find((record) => record.id === id)!.items;

  return { chat, seen, items, stored: () => stored };
}

const ticks = () => new Promise((resolve) => setTimeout(resolve, 60));

async function limited(resetsAt: number | null = START + HOUR) {
  const made = machine();
  made.seen.resetsAt = resetsAt;
  const id = (await made.chat.start(AcpId.OpenCode))!;
  await made.chat.send('fix the header', null, [], id);

  return { ...made, id };
}

const done: AgentEvent = { kind: AgentEventKind.Done, reason: 'end_turn' };

it('pauses at the limit and goes on by itself after the reset, without asking twice', async () => {
  const { chat, seen, items, id } = await limited();
  expect(pauseOf(items(id))).toMatchObject({ known: true });
  seen.now = START + HOUR - 1;
  await ticks();
  expect(seen.prompts).toHaveLength(1);

  seen.answer = done;
  seen.now = START + 2 * HOUR;
  await expect.poll(() => seen.prompts.length).toBe(2);
  await ticks();

  expect(seen.prompts).toHaveLength(2);
  expect(seen.prompts[1]).not.toContain('fix the header');
  expect(items(id).filter((item) => item.kind === ItemKind.User && item.text === 'fix the header')).toHaveLength(1);
  expect(items(id).some((item) => item.kind === ItemKind.Agent && item.text.includes('half of the work'))).toBe(true);
  expect(pauseOf(items(id))).toBeNull();
  expect(chat.rows()[0]!.running).toBe(false);
});

it('does not go on after the person cancels', async () => {
  const { chat, seen, items, id } = await limited();
  await chat.cancel(id);
  seen.now = START + 2 * HOUR;
  await ticks();

  expect(pauseOf(items(id))).toBeNull();
  expect(seen.prompts).toHaveLength(1);
});

it('goes on at once when the person asks', async () => {
  const { chat, seen, id } = await limited();
  seen.answer = done;
  await chat.retry(id);

  expect(seen.prompts).toHaveLength(2);
});

it('drops the planned resume when the person writes or switches provider', async () => {
  const written = await limited();
  written.seen.answer = done;
  await written.chat.send('something else', null, [], written.id);
  const switched = await limited();
  await switched.chat.switchAgent(AcpId.Claude, switched.id);
  written.seen.now = switched.seen.now = START + 2 * HOUR;
  await ticks();

  expect(written.seen.prompts).toHaveLength(2);
  expect(switched.seen.prompts).toHaveLength(1);
});

it('keeps the pause across a restart of Feega', async () => {
  const before = await limited();
  before.chat.close();
  const after = machine(before.stored());
  after.seen.answer = done;
  after.seen.now = START + 2 * HOUR;
  after.chat.rows();

  await expect.poll(() => after.seen.prompts.length).toBe(1);
  await ticks();
  expect(after.seen.prompts).toHaveLength(1);
});

it('stops trying when the reset is unknown and the limit stays', async () => {
  const { seen, items, id } = await limited(null);
  for (let tries = 1; tries <= MAX_LIMIT_TRIES; tries++) {
    await expect.poll(() => pauseOf(items(id))?.tries).toBe(tries - 1);
    seen.now += 24 * HOUR;
    await expect.poll(() => seen.prompts.length).toBe(tries + 1);
  }
  await expect.poll(() => pauseOf(items(id))?.until).toBeNull();
  seen.now += 24 * HOUR;
  await ticks();

  expect(seen.prompts).toHaveLength(MAX_LIMIT_TRIES + 1);
});
