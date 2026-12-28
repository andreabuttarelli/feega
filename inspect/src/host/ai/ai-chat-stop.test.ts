import { mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { ToView, type ChatRow, type ViewMessage } from '../../messages';
import { detachedRuns } from '../agent-runs/detached/client';
import type { RunFiles } from '../agent-runs/detached/run-files';
import { runSupervisor, type Supervisor } from '../agent-runs/detached/supervisor';
import type { SupervisorSpec } from '../agent-runs/detached/wire';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord, type ChatRuns } from './ai-chat';
import { openAcpAgent } from './acp-session';
import { AgentEventKind, type OpenAgent } from './agent-session';
import { Isolation } from './delegate-text';
import { CompactChoice, type CompactSettings } from './auto-compact';
import { HelperVerb } from './helper-control';
import { imageStore } from './image-store';
import { ItemKind } from './transcript';
import { Policy, rulesOf } from './permission-policy';
import { DENIED_TOOLS } from '../governance/confined';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 20_000;
const NOT_STARTED_MS = 80;

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const supervisors = new Map<string, Supervisor>();
const hosts: { close: () => void }[] = [];

afterEach(async () => {
  hosts.splice(0).forEach((host) => host.close());
  await Promise.all([...supervisors.values()].map((each) => each.stop()));
  supervisors.clear();
});

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);

    return true;
  } catch {
    return false;
  }
};

function machine({ idleMs = 60_000, lingerMs = 60_000, worktrees = false, adapterReady = true, records = [] as ChatRecord[], startMs }: { idleMs?: number; lingerMs?: number; worktrees?: boolean; adapterReady?: boolean; records?: ChatRecord[]; startMs?: number } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'acs-'));
  const root = join(dir, 'work');
  mkdirSync(root);
  const pids = join(dir, 'pids');
  mkdirSync(pids);
  const stopped: string[] = [];
  const gone = new Set<number>();
  const sent: ViewMessage[] = [];
  let stored: ChatRecord[] = records;
  let ids = 0;
  const allowedHelpers: Record<string, boolean> = {};
  let compactSettings: CompactSettings = { all: { kind: CompactChoice.Agent }, providers: {} };
  const detached = detachedRuns({
    dir: join(dir, 'runs'),
    now: Date.now,
    readyMs: WAIT_MS,
    stopWaitMs: 50,
    alive: (pid) => !gone.has(pid),
    kill: () => undefined,
    spawn: (files: RunFiles) => {
      const spec = JSON.parse(readFileSync(files.spec, 'utf8')) as SupervisorSpec;
      gone.delete(process.pid);
      void runSupervisor({ files, spec, open: openAcpAgent, now: Date.now, lingerMs }).then((each) => {
        supervisors.set(files.chat, each);
        void each.closed.then(() => gone.add(process.pid));
      });
    }
  });
  const hung: OpenAgent = (_launch, deps) => new Promise((_, reject) => deps.abort?.addEventListener('abort', () => reject(new Error('stopped'))));
  let stuck = false;
  const opened: { chat: string; policy: () => unknown; denied?: string[]; env?: Record<string, string> }[] = [];
  const open: OpenAgent = (launch, deps) => (opened.push({ chat: deps.chat, policy: deps.policy, denied: deps.denied, env: launch.env }), stuck ? hung(launch, deps) : plain(launch, deps));
  const plain: OpenAgent = (_launch, deps) => detached.open({ command: process.execPath, args: [FAKE, `pidfile=${join(pids, deps.chat)}`] }, deps);
  const begun: string[] = [];
  const placed = new Map<string, string>();
  const runs: ChatRuns = {
    begin: async () => {
      if (!worktrees) {
        return null;
      }

      const home = mkdtempSync(join(dir, 'wt-'));
      begun.push(home);

      return { id: String(begun.length), dir: home };
    },
    attach: (run, chat) => void placed.set(chat, begun[Number(run) - 1]!),
    dirOf: (chat) => placed.get(chat) ?? null,
    began: () => undefined,
    ended: async () => undefined,
    reject: async () => undefined,
    stopped: async (chat) => {
      stopped.push(chat);
      worktrees && placed.delete(chat);
    }
  };
  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (path) => path === '/bin/claude' || path === '/bin/codex', appName: '', extensions: [] }),
    open,
    detached,
    confirm: async () => true,
    where: () => '',
    view: () => null,
    adapters: {
      runtime: () => ({ kind: 'private' }),
      ready: () => adapterReady,
      install: async () => undefined,
      launch: () => {
        if (!adapterReady) {
          throw new Error('ENOENT: adapter not installed');
        }

        return { command: process.execPath, args: [FAKE] };
      }
    },
    post: (message) => void sent.push(message),
    write: async () => undefined,
    record: async () => undefined,
    runs,
    policy: { get: () => Policy.Auto, set: () => undefined, stance: (agent) => (agent === AcpId.Claude ? Policy.Ask : Policy.Auto) },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: Date.now,
    newId: () => `chat${++ids}`,
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(dir, 'images'), maxBytes: 1_000_000 }),
    mcp: () => [],
    startMs,
    compact: { get: () => compactSettings, set: (next) => void (compactSettings = next) },
    helpers: { get: () => allowedHelpers, set: (provider, allowed) => void (allowedHelpers[provider] = allowed) },
    loginStatus: async () => 'Logged in using ChatGPT',
    agents: async () => [],
    idleMs
  });
  hosts.push(chat);

  const rows = (): ChatRow[] => sent.flatMap((message) => (message.kind === ToView.AiChats ? [message.chats] : [])).at(-1) ?? [];
  const textIn = (id: string) => sent.flatMap((message) => (message.kind === ToView.AiEvent && message.chat === id && message.event.kind === AgentEventKind.Text ? [message.event.text] : [])).join('');
  const pidOf = (id: string): number => Number(readFileSync(join(pids, id), 'utf8'));
  const spawned = () => readdirSync(pids).length;
  const failures = () => sent.flatMap((message) => (message.kind === ToView.AiEvent && message.event.kind === AgentEventKind.Failed ? [message.event.reason] : []));
  const agents = () => sent.flatMap((message) => (message.kind === ToView.AiAgents ? [message.agents] : [])).at(-1) ?? [];
  const parentChat = async () => {
    await chat.start(AcpId.Claude);

    return rows()[0].id;
  };
  const delegatedWorking = async (task: string) => {
    const parent = await parentChat();
    const out = await chat.delegate({ from: parent, task, isolation: Isolation.Project });
    if (!out.ok) {
      throw new Error(out.error);
    }
    await eventually(() => textIn(out.chat).includes('parked'));

    return { parent, child: out.chat };
  };

  const delegatedIsolated = async (task: string) => {
    const parent = await parentChat();
    const out = await chat.delegate({ from: parent, task, isolation: Isolation.Worktree });
    if (!out.ok) {
      throw new Error(out.error);
    }
    await eventually(() => textIn(out.chat).includes('parked'));

    return out.chat;
  };

  return { chat, opened, recordOf: (id: string) => stored.find((each) => each.id === id),  rows, agents, failures, hang: () => void (stuck = true), textIn, pidOf, spawned, stopped, parentChat, delegatedWorking, delegatedIsolated, begun, placed };
}

describe('stopping a delegated agent', () => {
  it('ends its agent process and its supervisor', async () => {
    const m = machine();
    const { child } = await m.delegatedWorking('park');
    const pid = m.pidOf(child);
    expect(alive(pid)).toBe(true);

    await m.chat.cancel(child);

    await eventually(() => !alive(pid));
    await eventually(() => !m.rows().find((row) => row.id === child)?.running);
  });

  it('answers again after its process ended, in the same conversation', async () => {
    const m = machine();
    const { child } = await m.delegatedWorking('park');
    const first = m.pidOf(child);
    await m.chat.cancel(child);
    await eventually(() => !alive(first));

    await m.chat.send('hello', null, [], child);

    await eventually(() => m.textIn(child).endsWith('Hello'));
    expect(m.pidOf(child)).not.toBe(first);
  });

  it('gets a new worktree when written to after its empty one was removed', async () => {
    const m = machine({ worktrees: true });
    const child = await m.delegatedIsolated('park');
    await m.chat.cancel(child);
    await eventually(() => m.stopped.includes(child));
    expect(m.placed.has(child)).toBe(false);

    await m.chat.send('hello', null, [], child);

    await eventually(() => m.textIn(child).endsWith('Hello'));
    expect(m.begun).toHaveLength(2);
    expect(m.placed.get(child)).toBe(m.begun[1]);
  });

  it('tells the run of its worktree that the agent stopped', async () => {
    const m = machine();
    const { child } = await m.delegatedWorking('park');

    await m.chat.cancel(child);

    await eventually(() => m.stopped.includes(child));
  });

  it('keeps the agent of a normal chat alive when only its turn is cancelled', async () => {
    const m = machine();
    const parent = await m.parentChat();
    void m.chat.send('park', null, [], parent);
    await eventually(() => m.textIn(parent).includes('parked'));
    const pid = m.pidOf(parent);

    await m.chat.cancel(parent);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(alive(pid)).toBe(true);
    expect(m.stopped).toEqual([]);
  });
});

describe('an agent that finished and sits idle', () => {
  it('ends its process after the quiet time and goes on with the same conversation when written to', async () => {
    const m = machine({ idleMs: 100, lingerMs: 100 });
    const parent = await m.parentChat();
    await m.chat.send('hello', null, [], parent);
    await eventually(() => m.textIn(parent) === 'Hello');
    const first = m.pidOf(parent);

    await eventually(() => !alive(first));
    await m.chat.send('hello', null, [], parent);

    await eventually(() => m.textIn(parent) === 'HelloHello');
    expect(m.pidOf(parent)).not.toBe(first);
  });
});

describe('choosing the helper', () => {
  it('refuses an unknown provider and lists the valid ones', async () => {
    const m = machine();
    const parent = await m.parentChat();

    const out = await m.chat.delegate({ from: parent, task: 'x', isolation: Isolation.Project, provider: 'nope' });

    expect(out).toEqual({ ok: false, error: expect.stringMatching(/Unknown provider "nope"\. Valid providers: .*claude/) });
  });

  it('starts nothing when the model is wrong', async () => {
    const m = machine();
    const parent = await m.parentChat();

    const out = await m.chat.delegate({ from: parent, task: 'x', isolation: Isolation.Project, provider: 'claude', model: 'nope' });

    expect(out).toEqual({ ok: false, error: expect.stringContaining('has no model "nope"') });
    expect(m.spawned()).toBe(1);
  });
});

describe('probing providers', () => {
  it('starts no extra process for a plain delegation', async () => {
    const m = machine();
    await m.delegatedWorking('park');

    expect(m.spawned()).toBe(2);
  });
});

describe('listing agents on a new computer', () => {
  it('shows them before their adapters are downloaded', async () => {
    const m = machine({ adapterReady: false });

    await m.chat.list();

    expect(m.agents().find((agent) => agent.id === AcpId.Claude)?.installed).toBe(true);
  });
});

describe('listing providers', () => {
  it('says checking until the billing check ends', async () => {
    const m = machine();
    const parent = await m.parentChat();

    const first = await m.chat.choices(parent);
    await new Promise((done) => setTimeout(done, 20));
    const second = await m.chat.choices(parent);

    expect(first.ok && first.providers.find((each) => each.provider === 'claude')?.billing).toBe('checking');
    expect(second.ok && second.providers.find((each) => each.provider === 'claude')?.billing).toBe('subscription');
  });
});

describe('a chat that never starts', () => {
  it('fails with a clear message after the limit and offers another provider', async () => {
    const m = machine({ startMs: NOT_STARTED_MS });
    m.hang();

    await m.chat.start(AcpId.Claude);
    await eventually(() => m.failures().length > 0);

    expect(m.failures()).toEqual([expect.stringMatching(/did not start in .*Choose another provider/)]);
  });

  it('is not the default provider next time', async () => {
    const m = machine({ startMs: NOT_STARTED_MS });
    m.hang();
    await m.chat.start(AcpId.Claude);
    await eventually(() => m.failures().length > 0);

    expect(m.agents().find((agent) => agent.id === 'claude')?.failing).toBe(true);
  });
});

describe('helper permissions', () => {
  it('a helper never has looser rules than its parent, whatever its provider', async () => {
    const m = machine();
    const parent = await m.parentChat();
    m.chat.setHelper('codex', true);
    const out = await m.chat.delegate({ from: parent, task: 'park', provider: AcpId.Codex, isolation: Isolation.Project });
    if (!out.ok) {
      throw new Error(out.error);
    }
    await eventually(() => m.opened.some((each) => each.chat === out.chat));

    const rules = (id: string) => m.opened.find((each) => each.chat === id)!.policy();

    expect(rulesOf(rules(out.chat) as Policy).table).toEqual(rulesOf(rules(parent) as Policy).table);
  });
});

describe('helper permissions, the stricter wins', () => {
  it('a helper whose own provider is set tighter than its parent keeps its own setting', async () => {
    const m = machine();
    m.chat.setHelper('claude', true);
    await m.chat.start(AcpId.Codex);
    const parent = m.rows()[0].id;
    const out = await m.chat.delegate({ from: parent, task: 'park', provider: AcpId.Claude, isolation: Isolation.Project });
    if (!out.ok) {
      throw new Error(out.error);
    }
    await eventually(() => m.opened.some((each) => each.chat === out.chat));

    const rules = (id: string) => m.opened.find((each) => each.chat === id)!.policy() as { table: Record<string, string> };

    expect(rulesOfAsk(rules(out.chat))).toBe(true);
  });
});

const rulesOfAsk = (stance: { table: Record<string, string> } | string): boolean => (typeof stance === 'string' ? stance === Policy.Ask : Object.values(stance.table).includes('ask'));

describe('stopping a chat that has helpers', () => {
  it('stops its working helpers too', async () => {
    const m = machine();
    const { parent, child } = await m.delegatedWorking('park');
    const pid = m.pidOf(child);

    await m.chat.cancel(parent);

    await eventually(() => !alive(pid));
    await eventually(() => !m.rows().find((row) => row.id === child)?.running);
    expect(m.recordOf(parent)?.items).toContainEqual({ kind: ItemKind.Note, text: 'Stopped 1 helper.' });
  });

  it('does not wake the stopped parent with a reply', async () => {
    const m = machine();
    const { parent, child } = await m.delegatedWorking('park');

    await m.chat.cancel(parent);
    await eventually(() => !m.rows().find((row) => row.id === child)?.running);
    await new Promise((done) => setTimeout(done, 100));

    expect(m.recordOf(parent)?.items.some((item) => item.kind === ItemKind.Peer)).toBe(false);
  });

  it('says nothing when there were none', async () => {
    const m = machine();
    const parent = await m.parentChat();

    await m.chat.cancel(parent);

    expect(m.recordOf(parent)?.items.some((item) => item.kind === ItemKind.Note)).toBe(false);
  });
});

describe('a helper cut off by a restart', () => {
  const parent = { id: 'p', agent: AcpId.Claude, title: 'main', createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [] } as ChatRecord;
  const kid = { ...parent, id: 'kid', parent: 'p', title: 'Read title', delegated: true, working: true } as ChatRecord;

  it('is reported as interrupted to its parent and never run again', async () => {
    const m = machine({ records: [parent, kid] });

    await m.chat.start(AcpId.Claude);

    expect(m.recordOf('kid')?.items).toContainEqual({ kind: ItemKind.Note, text: 'Interrupted by a restart. It was not run again.' });
    expect(m.recordOf('p')?.items).toContainEqual({ kind: ItemKind.Note, text: 'Read title was interrupted by a restart and not run again.' });
    expect(m.recordOf('kid')?.delegated).toBeUndefined();
    expect(m.opened.some((each) => each.chat === 'kid')).toBe(false);
  });
});

describe('a helper created under a confined parent', () => {
  const kid = { id: 'kid', agent: AcpId.Claude, parent: 'p', title: 'kid', createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [], confined: true } as ChatRecord;

  it('stays confined after a restart, denied tools included', async () => {
    const m = machine({ records: [kid] });
    await m.chat.start(AcpId.Claude);

    await m.chat.send('hello', null, [], 'kid');

    const opening = m.opened.find((each) => each.chat === 'kid')!;
    expect(opening.denied).toEqual(DENIED_TOOLS);
    expect(opening.policy()).toMatchObject({ confined: true });
  });

  it('is marked confined when it is created while its parent is', async () => {
    const m = machine({ records: [{ ...kid, id: 'p', parent: undefined }] });

    const out = await m.chat.delegate({ from: 'p', task: 'park', isolation: Isolation.Project });
    if (!out.ok) {
      throw new Error(out.error);
    }

    expect(m.recordOf(out.chat)?.confined).toBe(true);
  });
});

describe('controlling a helper', () => {
  it('stops its own helper by id and never another chat\'s', async () => {
    const m = machine();
    const { parent, child } = await m.delegatedWorking('park');
    const pid = m.pidOf(child);
    const other = await m.chat.start(AcpId.Claude);

    const refused = await m.chat.helper({ from: other!, helper: child, verb: HelperVerb.Stop });
    const stopped = await m.chat.helper({ from: parent, helper: child, verb: HelperVerb.Stop });

    expect(refused).toEqual({ ok: false, error: 'That is not one of your helpers.' });
    expect(stopped).toMatchObject({ ok: true });
    await eventually(() => !alive(pid));
    await new Promise((done) => setTimeout(done, 100));
    expect(m.recordOf(parent)?.items.some((item) => item.kind === ItemKind.Peer)).toBe(false);
  });

  it('gives the whole result in pages by id', async () => {
    const m = machine();
    const parent = await m.parentChat();
    const out = await m.chat.delegate({ from: parent, task: 'hello', isolation: Isolation.Project });
    if (!out.ok) {
      throw new Error(out.error);
    }
    await eventually(() => !m.rows().find((row) => row.id === out.chat)?.running && m.textIn(out.chat).length > 0);

    const first = await m.chat.helper({ from: parent, helper: out.chat, verb: HelperVerb.Result });
    const past = await m.chat.helper({ from: parent, helper: out.chat, verb: HelperVerb.Result, page: 99 });

    expect(first).toMatchObject({ ok: true, page: 1, pages: 1, text: expect.stringContaining('Hello') });
    expect(past).toMatchObject({ ok: false });
  });

  it('continues the same helper in the same chat', async () => {
    const m = machine();
    const parent = await m.parentChat();
    const out = await m.chat.delegate({ from: parent, task: 'hello', isolation: Isolation.Project });
    if (!out.ok) {
      throw new Error(out.error);
    }
    await eventually(() => !m.rows().find((row) => row.id === out.chat)?.running && m.textIn(out.chat).length > 0);

    const again = await m.chat.helper({ from: parent, helper: out.chat, verb: HelperVerb.Continue, task: 'park' });

    expect(again).toMatchObject({ ok: true, chat: out.chat });
    await eventually(() => m.textIn(out.chat).includes('parked'));
    expect(m.spawned()).toBe(2);
  });

  it('refuses to continue a helper whose provider is unknown here', async () => {
    const base = { createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [] };
    const m = machine({ records: [{ ...base, agent: AcpId.Claude, id: 'p', title: 'main' }, { ...base, agent: 'zzz', id: 'kid', parent: 'p', title: 'kid' }] as ChatRecord[] });
    await m.chat.start(AcpId.Claude);

    const out = await m.chat.helper({ from: 'p', helper: 'kid', verb: HelperVerb.Continue, task: 'hello' });

    expect(out).toMatchObject({ ok: false });
  });

  it('continues under the parent\'s permissions of that moment', async () => {
    const base = { agent: AcpId.Claude, createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [] };
    const m = machine({ records: [{ ...base, id: 'p', title: 'main', confined: true }, { ...base, id: 'kid', parent: 'p', title: 'kid' }] as ChatRecord[] });
    await m.chat.start(AcpId.Claude);

    await m.chat.helper({ from: 'p', helper: 'kid', verb: HelperVerb.Continue, task: 'hello' });

    expect(m.recordOf('kid')?.confined).toBe(true);
  });
});

describe('an @ mention', () => {
  it('leaves the message as the user wrote it and still runs it', async () => {
    const m = machine();
    const parent = await m.parentChat();

    await m.chat.send('@codex hello', null, [], parent);

    await eventually(() => m.textIn(parent).includes('Hello'));
  });
});

describe('automatic compaction', () => {
  const base = { agent: AcpId.Claude, createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [], usage: { used: 10, size: 1_000_000 } };

  it('passes the chosen threshold to the provider at start', async () => {
    const m = machine({ records: [{ ...base, id: 'c', title: 'c' }] as ChatRecord[] });
    m.chat.setCompact({ scope: 'all' }, { kind: CompactChoice.Tokens, tokens: 400_000 });
    await m.chat.start(AcpId.Claude);

    await m.chat.send('hello', null, [], 'c');

    expect(m.opened.find((each) => each.chat === 'c')?.env).toMatchObject({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '400000' });
  });

  it('sets nothing by default', async () => {
    const m = machine({ records: [{ ...base, id: 'c', title: 'c' }] as ChatRecord[] });
    await m.chat.start(AcpId.Claude);

    await m.chat.send('hello', null, [], 'c');

    expect(m.opened.find((each) => each.chat === 'c')?.env?.CLAUDE_CODE_AUTO_COMPACT_WINDOW).toBeUndefined();
  });

  it('a chat\'s own choice wins over the provider\'s and the general one', async () => {
    const m = machine({ records: [{ ...base, id: 'c', title: 'c', compact: { kind: CompactChoice.Tokens, tokens: 300_000 } }] as ChatRecord[] });
    m.chat.setCompact({ scope: 'all' }, { kind: CompactChoice.Tokens, tokens: 500_000 });
    m.chat.setCompact({ scope: 'provider', provider: 'claude' }, { kind: CompactChoice.Tokens, tokens: 400_000 });
    await m.chat.start(AcpId.Claude);

    await m.chat.send('hello', null, [], 'c');

    expect(m.opened.find((each) => each.chat === 'c')?.env).toMatchObject({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '300000' });
  });

  it('a helper starts with its parent\'s choice', async () => {
    const m = machine({ records: [{ ...base, id: 'p', title: 'p', compact: { kind: CompactChoice.Tokens, tokens: 300_000 } }] as ChatRecord[] });
    await m.chat.start(AcpId.Claude);

    const out = await m.chat.delegate({ from: 'p', task: 'hello', isolation: Isolation.Project });

    expect(out.ok && m.recordOf(out.chat)?.compact).toEqual({ kind: CompactChoice.Tokens, tokens: 300_000 });
  });
});
