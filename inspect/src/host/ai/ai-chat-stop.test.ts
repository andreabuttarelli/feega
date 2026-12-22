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
import { imageStore } from './image-store';
import { Policy } from './permission-policy';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 8000;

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

function machine({ idleMs = 60_000, lingerMs = 60_000, worktrees = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'acs-'));
  const root = join(dir, 'work');
  mkdirSync(root);
  const pids = join(dir, 'pids');
  mkdirSync(pids);
  const stopped: string[] = [];
  const gone = new Set<number>();
  const sent: ViewMessage[] = [];
  let stored: ChatRecord[] = [];
  let ids = 0;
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
  const open: OpenAgent = (_launch, deps) => detached.open({ command: process.execPath, args: [FAKE, `pidfile=${join(pids, deps.chat)}`] }, deps);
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
    env: () => ({ path: ['/bin'], home: '/h', exists: (path) => path === '/bin/claude', appName: '', extensions: [] }),
    open,
    detached,
    confirm: async () => true,
    where: () => '',
    view: () => null,
    adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: process.execPath, args: [FAKE] }) },
    post: (message) => void sent.push(message),
    write: async () => undefined,
    record: async () => undefined,
    runs,
    policy: { get: () => Policy.Auto, set: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: Date.now,
    newId: () => `chat${++ids}`,
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(dir, 'images'), maxBytes: 1_000_000 }),
    mcp: () => [],
    agents: async () => [],
    idleMs
  });
  hosts.push(chat);

  const rows = (): ChatRow[] => sent.flatMap((message) => (message.kind === ToView.AiChats ? [message.chats] : [])).at(-1) ?? [];
  const textIn = (id: string) => sent.flatMap((message) => (message.kind === ToView.AiEvent && message.chat === id && message.event.kind === AgentEventKind.Text ? [message.event.text] : [])).join('');
  const pidOf = (id: string): number => Number(readFileSync(join(pids, id), 'utf8'));
  const spawned = () => readdirSync(pids).length;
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

  return { chat, rows, textIn, pidOf, spawned, stopped, parentChat, delegatedWorking, delegatedIsolated, begun, placed };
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
