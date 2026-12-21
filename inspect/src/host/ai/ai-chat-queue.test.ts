import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ToView, type ViewMessage } from '../../messages';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord } from './ai-chat';
import { imageStore } from './image-store';
import { placeFiles } from './attachment-files';
import type { Adapters } from './adapters';
import { AgentEventKind, type OpenAgent } from './agent-session';
import { openAcpAgent } from './acp-session';
import { ItemKind } from './transcript';
import { Policy } from './permission-policy';
import type { QueuedView } from './message-queue';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 5000;
const IMAGE_CAP_BYTES = 200 * 1024 * 1024;
const TURN_MS = 400;
const TURN = `slow ${TURN_MS}`;

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

function setup(flags: string[] = []) {
  const root = mkdtempSync(join(tmpdir(), 'ai-chat-queue-'));
  writeFileSync(join(root, 'a.txt'), 'x');
  const sent: ViewMessage[] = [];
  const prompts = join(root, 'prompts.log');
  let stored: ChatRecord[] = [];
  let clock = 1000;
  let ids = 0;
  const adapters: Adapters = { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [], env: {} }) };
  const open: OpenAgent = (launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE, `log=${prompts}`, ...flags] }, deps);
  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
    open,
    confirm: async () => true,
    where: () => 'project: /work/app',
    view: () => null,
    review: async () => null,
    adapters,
    post: (message) => void sent.push(message),
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => Policy.Ask, set: () => undefined, runnerAuto: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: () => ++clock,
    newId: () => `chat-${++ids}`,
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(root, 'images'), maxBytes: IMAGE_CAP_BYTES }),
    attachments: (dir, id, files) => placeFiles({ root: dir, chat: id, files }),
    mcp: () => [],
    agents: async () => [],
    idleMs: 60_000
  });
  const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m.event] : []));
  const queues = (): QueuedView[][] => sent.flatMap((m) => (m.kind === ToView.AiQueue ? [m.queue] : []));
  const queued = (): QueuedView[] => queues().at(-1) ?? [];
  const said = () => events().flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
  const dones = () => events().filter((e) => e.kind === AgentEventKind.Done).length;
  const users = () => (stored[0]?.items ?? []).flatMap((i) => (i.kind === ItemKind.User ? [i.text] : []));
  const received = (): string[] => {
    try {
      return readFileSync(prompts, 'utf8').split('\n').filter(Boolean).map((line: string) => (JSON.parse(line) as { text: string }[]).map((b) => b.text).join('\n'));
    } catch {
      return [];
    }
  };

  return { chat, sent, events, queued, queues, said, dones, users, received, saved: () => stored };
}

const busyOn = async (t: ReturnType<typeof setup>, text = TURN) => {
  await t.chat.start(AcpId.OpenCode);
  void t.chat.send(text, null);
  await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Text));
};

describe('messages sent while the agent works', () => {
  it('shows a message sent mid-turn as queued, not in the thread', async () => {
    const t = setup();
    await busyOn(t);

    await t.chat.send('and then echo second', null);

    expect(t.queued().map((q) => q.text)).toEqual(['and then echo second']);
    expect(t.saved()[0]!.items.filter((i) => i.kind === ItemKind.User)).toHaveLength(1);
    await eventually(() => t.dones() >= 2);
  });

  it('delivers queued messages together as the next prompt when the turn ends', async () => {
    const t = setup();
    await busyOn(t);

    await t.chat.send('echo first', null);
    await t.chat.send('and second', null);
    await eventually(() => t.dones() >= 2);

    const last = t.received().at(-1)!;
    expect(last).toContain('echo first\n\nand second');
    expect(t.received()).toHaveLength(2);
    expect(t.queued()).toEqual([]);
  });

  it('keeps the order of the messages in the delivered prompt', async () => {
    const t = setup();
    await busyOn(t);

    await t.chat.send('echo b-one', null);
    await t.chat.send('b-two', null);
    await t.chat.send('b-three', null);
    await eventually(() => t.dones() >= 2);

    expect(t.received().at(-1)!).toContain('b-one\n\nb-two\n\nb-three');
  });

  it('lets the user edit a queued message before it is delivered', async () => {
    const t = setup();
    await busyOn(t);
    await t.chat.send('echo first', null);
    const [id] = t.queued().map((q) => q.id);

    t.chat.editQueued(id!, 'echo edited');
    await eventually(() => t.dones() >= 2);

    expect(t.received().at(-1)!).toContain('echo edited');
    expect(t.received().at(-1)!).not.toContain('echo first');
  });

  it('lets the user remove a queued message, and delivers the rest', async () => {
    const t = setup();
    await busyOn(t);
    await t.chat.send('echo gone', null);
    await t.chat.send('echo kept', null);
    const [gone] = t.queued().map((q) => q.id);

    t.chat.removeQueued(gone!);
    await eventually(() => t.dones() >= 2);

    expect(t.received().at(-1)!).toContain('echo kept');
    expect(t.received().at(-1)!).not.toContain('echo gone');
  });

  it('delivers nothing when every queued message was removed', async () => {
    const t = setup();
    await busyOn(t);
    await t.chat.send('echo gone', null);

    t.chat.removeQueued(t.queued()[0]!.id);
    await eventually(() => t.dones() >= 1);
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(t.received()).toHaveLength(1);
  });

  it('keeps the queue after Stop and delivers it once the turn has stopped', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);
    void t.chat.send('park', null);
    await eventually(() => t.events().some((e) => e.kind === AgentEventKind.Text));
    await t.chat.send('echo after the stop', null);

    await t.chat.cancel();
    await eventually(() => t.dones() >= 2);

    expect(t.received().at(-1)!).toContain('echo after the stop');
    expect(t.queued()).toEqual([]);
  });

  it('sends straight away when the agent is idle', async () => {
    const t = setup();
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('echo now', null);

    expect(t.queues().flat()).toEqual([]);
    expect(t.users()).toEqual(['echo now']);
  });

  it('shows the delivered messages in the thread once they are delivered', async () => {
    const t = setup();
    await busyOn(t);
    await t.chat.send('echo late', null);

    await eventually(() => t.dones() >= 2);

    expect(t.users()).toEqual([TURN, 'echo late']);
  });
});

describe('an agent that takes input mid-turn', () => {
  it('gets the message into the running turn, not after it', async () => {
    const t = setup(['steering']);
    await busyOn(t);

    await t.chat.send('please also do this', null);
    await eventually(() => t.said().includes('steered:'));

    expect(t.said()).toContain('steered: please also do this');
    expect(t.queued()).toEqual([]);
    expect(t.users()).toEqual([TURN, 'please also do this']);
    await eventually(() => t.dones() >= 1);
    expect(t.received()).toHaveLength(1);
  });

  it('sends straight away when the steering agent is idle', async () => {
    const t = setup(['steering']);
    await t.chat.start(AcpId.OpenCode);

    await t.chat.send('echo idle', null);
    await eventually(() => t.dones() >= 1);

    expect(t.users()).toEqual(['echo idle']);
  });
});
