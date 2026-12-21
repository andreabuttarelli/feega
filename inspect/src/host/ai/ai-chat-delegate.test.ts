import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AiState, ToView, type ChatRow, type ViewMessage } from '../../messages';
import { AcpId } from './acp-agents';
import { aiChat, MAX_LIVE, type ChatRecord, type ChatRuns } from './ai-chat';
import { imageStore } from './image-store';
import { AgentEventKind, type OpenAgent } from './agent-session';
import { openAcpAgent } from './acp-session';
import { ItemKind } from './transcript';
import { Isolation } from './delegate-text';
import { Policy } from './permission-policy';
import { startBridge, type Bridge } from '../local-bridge/server';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 6000;
const IMAGE_CAP_BYTES = 1024 * 1024;

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

type Run = { id: string; dir: string };

function setup(worktrees = true) {
  const root = mkdtempSync(join(tmpdir(), 'ai-delegate-'));
  const sent: ViewMessage[] = [];
  const begun: { agent: string; prompt: string }[] = [];
  const attached = new Map<string, string>();
  const dirs = new Map<string, string>();
  let stored: ChatRecord[] = [];
  let clock = 1000;
  let ids = 0;
  let bridge: Bridge | null = null;
  const flags = (chat: string) => (bridge ? [`chat=${chat}`, `bridge=${bridge.host}:${bridge.port}`, `token=${bridge.token}`] : []);
  const open: OpenAgent = (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE, ...flags(deps.chat)] }, deps);
  const runs: ChatRuns = {
    begin: async (agent, prompt) => {
      begun.push({ agent, prompt });
      const run: Run = { id: `run-${begun.length}`, dir: join(root, `tree-${begun.length}`) };
      mkdirSync(run.dir);
      dirs.set(run.id, run.dir);
      return run;
    },
    attach: (run, chat) => void attached.set(chat, run),
    dirOf: (chat) => dirs.get(attached.get(chat) ?? '') ?? null,
    began: () => undefined,
    ended: async () => undefined,
    reject: async () => undefined
  };
  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
    open,
    confirm: async () => true,
    where: () => 'project: /work/app',
    adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [] }) },
    post: (message) => void sent.push(message),
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => Policy.Ask, set: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: () => ++clock,
    newId: () => `chat-${++ids}`,
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(root, 'images'), maxBytes: IMAGE_CAP_BYTES }),
    mcp: () => [],
    agents: async () => [],
    view: () => null,
    runs: worktrees ? runs : undefined,
    idleMs: 60_000
  });
  const rows = (): ChatRow[] => sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : [])).at(-1) ?? [];
  const record = (id: string) => stored.find((one) => one.id === id)!;
  const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m] : []));
  const doneIn = (id: string) => events().filter((m) => m.chat === id && m.event.kind === AgentEventKind.Done).length;
  const textIn = (id: string) => events().flatMap((m) => (m.chat === id && m.event.kind === AgentEventKind.Text ? [m.event.text] : [])).join('');
  const parentChat = async () => {
    await chat.start(AcpId.OpenCode);
    return rows()[0].id;
  };

  const bridged = async () => {
    bridge = await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, delegate: { start: (ask) => chat.delegate(ask) } });

    return bridge;
  };

  return { chat, rows, record, doneIn, textIn, parentChat, begun, attached, sent, bridged };
}

type Rig = ReturnType<typeof setup>;

const delegated = async (t: Rig, from: string, task: string, isolation = Isolation.Worktree) => {
  const out = await t.chat.delegate({ from, task, isolation });
  if (!out.ok) {
    throw new Error(out.error);
  }

  return out.chat;
};

const peerItems = (t: Rig, id: string) => t.record(id).items.filter((item) => item.kind === ItemKind.Peer);

describe('delegating work to a background agent', () => {
  it('returns at once, while the delegated run still works', async () => {
    const t = setup();
    const parent = await t.parentChat();

    const child = await delegated(t, parent, 'slow 500');

    expect(t.rows().find((row) => row.id === child)?.running).toBe(true);
    expect(t.doneIn(child)).toBe(0);
    expect(peerItems(t, parent)).toEqual([]);
    await eventually(() => peerItems(t, parent).length === 1);
    t.chat.close();
  });

  it('keeps the parent free to answer while the delegated run works', async () => {
    const t = setup();
    const parent = await t.parentChat();
    const child = await delegated(t, parent, 'slow 600');

    await t.chat.send('hello', null, [], parent);
    await eventually(() => t.doneIn(parent) >= 1);

    expect(t.textIn(parent)).toBe('Hello');
    expect(t.doneIn(child)).toBe(0);
    await eventually(() => t.doneIn(child) >= 1);
    t.chat.close();
  });

  it('gives the parent the result as a new prompt when it is idle', async () => {
    const t = setup();
    const parent = await t.parentChat();

    const child = await delegated(t, parent, 'hello');
    await eventually(() => t.doneIn(parent) >= 1);

    const [peer] = peerItems(t, parent);
    expect(peer).toMatchObject({ kind: ItemKind.Peer, text: expect.stringContaining('Hello'), from: { chat: child } });
    expect(t.textIn(parent)).toBe('Hello');
    t.chat.close();
  });

  it('holds the result until the parent finishes its turn when it is busy', async () => {
    const t = setup();
    const parent = await t.parentChat();
    void t.chat.send('slow 700', null, [], parent);
    await eventually(() => t.rows().find((row) => row.id === parent)?.running === true);

    const child = await delegated(t, parent, 'hello');
    await eventually(() => t.doneIn(child) >= 1);

    expect(peerItems(t, parent)).toEqual([]);
    await eventually(() => peerItems(t, parent).length === 1);
    const items = t.record(parent).items;
    const answered = items.findIndex((item) => item.kind === ItemKind.Agent && item.text.includes('end'));
    expect(answered).toBeGreaterThanOrEqual(0);
    expect(items.findIndex((item) => item.kind === ItemKind.Peer)).toBeGreaterThan(answered);
    t.chat.close();
  });

  it('reports a run that failed instead of staying silent', async () => {
    const t = setup();
    const parent = await t.parentChat();

    const child = await delegated(t, parent, 'park');
    await eventually(() => t.textIn(child) === 'parked');
    await t.chat.cancel(child);

    await eventually(() => peerItems(t, parent).length === 1);
    expect(peerItems(t, parent)[0]).toMatchObject({ text: expect.stringContaining('stopped') });
    t.chat.close();
  });

  it('works in a worktree bound to the delegated chat', async () => {
    const t = setup();
    const parent = await t.parentChat();

    const child = await delegated(t, parent, 'hello');

    await eventually(() => t.attached.get(child) === 'run-1');
    expect(t.begun).toEqual([{ agent: AcpId.OpenCode, prompt: 'hello' }]);
    t.chat.close();
  });

  it('works in the project folder when asked to or when no worktree can be made', async () => {
    const t = setup(false);
    const parent = await t.parentChat();

    const child = await delegated(t, parent, 'hello', Isolation.Project);

    await eventually(() => t.doneIn(child) >= 1);
    expect(t.attached.size).toBe(0);
    t.chat.close();
  });

  it('marks the delegated chat with the chat that started it', async () => {
    const t = setup();
    const parent = await t.parentChat();

    const child = await delegated(t, parent, 'hello');

    expect(t.rows().find((row) => row.id === child)?.parent).toBe(parent);
    t.chat.close();
  });
});

describe('the limits of delegation', () => {
  it('refuses a chat it does not know', async () => {
    const t = setup();

    expect(await t.chat.delegate({ from: 'nobody', task: 'x', isolation: Isolation.Worktree })).toMatchObject({ ok: false });
    t.chat.close();
  });

  it('refuses a delegated run that delegates again', async () => {
    const t = setup();
    const parent = await t.parentChat();
    const child = await delegated(t, parent, 'hello');

    expect(await t.chat.delegate({ from: child, task: 'x', isolation: Isolation.Worktree })).toMatchObject({ ok: false, error: expect.stringContaining('cannot delegate again') });
    t.chat.close();
  });

  it('refuses a run beyond the live chat limit while the others still work', async () => {
    const t = setup();
    const parent = await t.parentChat();
    for (let at = 0; at < MAX_LIVE - 1; at++) {
      await delegated(t, parent, 'park');
    }

    expect(await t.chat.delegate({ from: parent, task: 'x', isolation: Isolation.Worktree })).toMatchObject({ ok: false, error: expect.stringContaining(`${MAX_LIVE - 1} delegated runs`) });
    for (const row of t.rows().filter((one) => one.running)) {
      await t.chat.cancel(row.id);
    }
    t.chat.close();
  });
});

describe('the parent state while it waits', () => {
  it('is never busy because of the delegated run', async () => {
    const t = setup();
    const parent = await t.parentChat();

    await delegated(t, parent, 'slow 300');

    expect(t.sent.filter((m) => m.kind === ToView.AiState && m.chat === parent && m.state === AiState.Busy)).toEqual([]);
    await eventually(() => peerItems(t, parent).length === 1);
    t.chat.close();
  });
});

describe('from the agent, through the editor bridge', () => {
  it('lets the agent start a run, answer the user, and hear back when the run is done', async () => {
    const t = setup();
    const bridge = await t.bridged();
    const parent = await t.parentChat();

    await t.chat.send('delegate Audit+footer|report+700', null, [], parent);
    await eventually(() => t.doneIn(parent) >= 1);
    const [child] = t.rows().filter((row) => row.parent === parent);

    expect(t.textIn(parent)).toBe('Started Audit footer in the background. Carrying on.');
    expect(child).toMatchObject({ title: 'Audit footer', running: true });
    await t.chat.send('hello', null, [], parent);
    await eventually(() => t.textIn(parent).endsWith('Hello'));
    expect(t.doneIn(child.id)).toBe(0);

    await eventually(() => peerItems(t, parent).length === 1);
    expect(peerItems(t, parent)[0]).toMatchObject({ text: expect.stringContaining('two contrast issues'), from: { chat: child.id, name: 'Audit footer' } });
    await bridge.close();
    t.chat.close();
  });
});
