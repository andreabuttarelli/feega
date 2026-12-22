import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToView, type ViewMessage } from '../../messages';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord } from './ai-chat';
import { AGENT_NOT_STARTED, AGENT_UNREACHABLE, AgentEventKind, type AgentDeps, type AgentSession, type OpenAgent } from './agent-session';
import { imageStore } from './image-store';
import { Policy } from './permission-policy';
import { ItemKind, type Item } from './transcript';

const IMAGE_CAP_BYTES = 1_000_000;
const SETTLE_MS = 50;
const CHATS = ['chat1', 'chat2', 'chat3'];

const STOPPED: Item = { kind: ItemKind.Error, text: 'the agent supervisor stopped' };
const GOOD: Item[] = [
  { kind: ItemKind.User, text: 'one', context: null },
  { kind: ItemKind.Agent, text: 'two' },
  { kind: ItemKind.Agent, text: 'three' }
];

const record = (id: string, items: Item[]): ChatRecord => ({ id, agent: AcpId.Claude, title: id, createdAt: 1, updatedAt: 1, sessionId: 's', mode: null, modes: [], configs: [], chosen: {}, items });

const session = (): AgentSession => ({ id: 's', resumed: true, images: false, working: false, seen: () => 0, send: async () => undefined, cancel: async () => undefined, answer: () => undefined, setMode: async () => undefined, setConfig: async () => undefined, close: () => undefined, stop: () => undefined });

type Opening = (deps: AgentDeps) => Promise<AgentSession>;

const host = (saved: ChatRecord[], opening: Opening) => {
  const sent: ViewMessage[] = [];
  let stored = saved;
  const open: OpenAgent = (_launch, deps) => opening(deps);
  const chat = aiChat({
    root: () => '/work',
    env: () => ({ path: ['/bin'], home: '/h', exists: (path) => path === '/bin/claude', appName: '', extensions: [] }),
    open,
    confirm: async () => true,
    where: () => '',
    view: () => null,
    adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: 'x', args: [] }) },
    post: (message) => void sent.push(message),
    write: async () => undefined,
    record: async () => undefined,
    runs: { begin: async () => null, attach: () => undefined, dirOf: () => '/work', began: () => undefined, ended: async () => undefined, reject: async () => undefined, restored: async () => undefined, working: () => false },
    policy: { get: () => Policy.Auto, set: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: Date.now,
    newId: () => 'new',
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(mkdtempSync(join(tmpdir(), 'ro-')), 'images'), maxBytes: IMAGE_CAP_BYTES }),
    mcp: () => [],
    agents: async () => [],
    idleMs: 60_000
  });
  const opened = (id: string): Item[] => {
    const snapshots = sent.flatMap((message) => (message.kind === ToView.AiChat && message.chat === id ? [message.items] : []));

    return snapshots.at(-1) ?? [];
  };

  return { chat, sent, opened, stored: () => stored };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

const errorsIn = (items: Item[]) => items.filter((item) => item.kind === ItemKind.Error);

const REFUSALS: [string, Opening][] = [
  ['the supervisor does not start', async () => Promise.reject(new Error(AGENT_NOT_STARTED))],
  ['the supervisor is gone before it greets', async () => Promise.reject(new Error(AGENT_UNREACHABLE))],
  ['the runs folder cannot be written', async () => Promise.reject(Object.assign(new Error('EACCES: permission denied, mkdir'), { code: 'EACCES' }))],
  ['the runs folder is full', async () => Promise.reject(Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' }))],
  [
    'the supervisor drops right after greeting an idle chat',
    async (deps) => {
      queueMicrotask(() => deps.lost?.());

      return session();
    }
  ]
];

describe('opening a saved chat', () => {
  it('drops the supervisor errors an idle chat collected', async () => {
    const t = host([record('chat1', [...GOOD, ...Array.from({ length: 39 }, () => STOPPED)])], async () => session());

    t.chat.list();
    await settle();

    expect(t.opened('chat1')).toEqual(GOOD);
  });

  it('drops the one in the middle and keeps the order of the messages', async () => {
    const t = host([record('chat1', [...GOOD.slice(0, 2), STOPPED, GOOD[2]!])], async () => session());

    t.chat.list();
    await settle();

    expect(t.opened('chat1')).toEqual(GOOD);
  });

  it('leaves the same items after five openings', async () => {
    let saved = [record('chat1', [...GOOD, ...Array.from({ length: 39 }, () => STOPPED)])];
    const seen: Item[][] = [];
    for (let time = 0; time < 5; time++) {
      const t = host(saved, async () => session());
      t.chat.list();
      await settle();
      seen.push(t.opened('chat1'));
      saved = t.stored();
    }

    expect(seen).toEqual(Array.from({ length: 5 }, () => GOOD));
  });

  it.each(REFUSALS)('writes no error into the chats when %s', async (_name, opening) => {
    const t = host(
      CHATS.map((id) => record(id, GOOD)),
      opening
    );

    await t.chat.reattach();
    t.chat.list();
    await settle();
    t.chat.list();
    await settle();

    CHATS.forEach((id) => expect(errorsIn(t.opened(id))).toEqual([]));
    t.stored().forEach((each) => expect(each.items).toEqual(GOOD));
  });

  it('saves the same error once, not twice in a row', async () => {
    const t = host([record('chat1', GOOD)], async (deps) => {
      deps.emit({ kind: AgentEventKind.Failed, reason: 'boom' });
      deps.emit({ kind: AgentEventKind.Failed, reason: 'boom' });

      return session();
    });

    t.chat.list();
    await settle();

    expect(errorsIn(t.stored().find((each) => each.id === 'chat1')!.items)).toEqual([{ kind: ItemKind.Error, text: 'boom' }]);
  });
});
