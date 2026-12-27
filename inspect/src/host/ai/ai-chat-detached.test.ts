import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { afterEach, describe, expect, it } from 'vitest';
import { AiState, ToView, type ViewMessage } from '../../messages';
import { detachedRuns } from '../agent-runs/detached/client';
import { pidAlive } from '../agent-runs/detached/stale';
import { filesOf, type RunFiles } from '../agent-runs/detached/run-files';
import { readMeta } from '../agent-runs/detached/run-meta';
import { Exit, runSupervisor, type Supervisor } from '../agent-runs/detached/supervisor';
import type { SupervisorSpec } from '../agent-runs/detached/wire';
import { AcpId } from './acp-agents';
import { aiChat, type ChatRecord } from './ai-chat';
import { openAcpAgent } from './acp-session';
import { AgentEventKind, INTERRUPTED_LINE, type OpenAgent } from './agent-session';
import { imageStore } from './image-store';
import { Policy } from './permission-policy';
import { cutOffAsk, ItemKind } from './transcript';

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

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const realSupervisor = async (lingerMs: number): Promise<string> => {
  const dir = mkdtempSync(join(tmpdir(), 'rs-'));
  const entry = join(dir, 'entry.ts');
  writeFileSync(
    entry,
    `import { readFileSync } from 'node:fs';
import { openAcpAgent } from '${here('./acp-session.ts')}';
import { filesOf } from '${here('../agent-runs/detached/run-files.ts')}';
import { Exit, runSupervisor } from '${here('../agent-runs/detached/supervisor.ts')}';
const [dir, chat] = process.argv.slice(2);
const files = filesOf(dir, chat);
const spec = JSON.parse(readFileSync(files.spec, 'utf8'));
runSupervisor({ files, spec, open: openAcpAgent, now: Date.now, lingerMs: ${lingerMs} }).then((supervisor) => {
  process.on('SIGTERM', () => void supervisor.stop());
  void supervisor.closed.then((exit) => process.exit(exit === Exit.Failed ? 1 : 0));
});
`
  );
  const out = join(dir, 'supervisor.cjs');
  await build({ entryPoints: [entry], outfile: out, bundle: true, platform: 'node', format: 'cjs', target: 'node20', logLevel: 'silent' });

  return out;
};

const supervisors = new Map<string, Supervisor>();
const hosts: { close: () => void }[] = [];

afterEach(async () => {
  hosts.splice(0).forEach((host) => host.close());
  await Promise.all([...supervisors.values()].map((each) => each.stop()));
  supervisors.clear();
});

function machine(lingerMs = 60_000, bundle: string | null = null) {
  const dir = mkdtempSync(join(tmpdir(), 'acd-'));
  const root = join(dir, 'work');
  mkdirSync(root);
  const runsDir = join(dir, 'runs');
  const dead = new Set<number>();
  const detached = detachedRuns({
    dir: runsDir,
    now: Date.now,
    readyMs: WAIT_MS,
    stopWaitMs: 50,
    alive: (pid) => (bundle ? pidAlive(pid) : !dead.has(pid)),
    kill: () => undefined,
    spawn: (files: RunFiles) => {
      if (bundle) {
        spawn(process.execPath, [bundle, files.dir, files.chat], { detached: true, stdio: 'ignore' }).unref();
        return;
      }
      const spec = JSON.parse(readFileSync(files.spec, 'utf8')) as SupervisorSpec;
      void runSupervisor({ files, spec, open: openAcpAgent, now: Date.now, lingerMs }).then((each) => void supervisors.set(files.chat, each));
    }
  });
  let stored: ChatRecord[] = [];
  const launches: Record<string, string>[] = [];

  const host = (saved: ChatRecord[] = stored, restoredWorking: string[] = [], at: string = root, feega = false) => {
    stored = saved;
    const sent: ViewMessage[] = [];
    const ended: { chat: string; summary: string }[] = [];
    const working = new Set<string>(restoredWorking);
    const open: OpenAgent = (launch, deps) => (launches.push(launch.env ?? {}), detached.open({ command: process.execPath, args: [FAKE], env: launch.env }, deps));
    const chat = aiChat({
      root: () => at,
      env: () => ({ path: ['/bin'], home: '/h', exists: (path) => path === '/bin/claude', appName: '', extensions: [], feega }),
      gateway: async () => (feega ? { url: 'https://oh.test/api/v1/ai', token: 'jwt-fresh' } : null),
      open,
      detached,
      confirm: async () => true,
      where: () => '',
      view: () => null,
      adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: process.execPath, args: [FAKE] }), runtime: () => ({ kind: 'private' }) },
      post: (message) => void sent.push(message),
      write: async () => undefined,
      record: async () => undefined,
      runs: {
        begin: async () => null,
        attach: () => undefined,
        dirOf: () => root,
        began: (id) => void working.add(id),
        ended: async (id, ending) => void (working.delete(id), ended.push({ chat: id, summary: ending.summary })),
        reject: async () => undefined,
        restored: async () => undefined,
        working: (id) => working.has(id)
      },
      policy: { get: () => Policy.Auto, set: () => undefined },
      store: { load: () => stored, save: (records) => void (stored = records) },
      now: Date.now,
      newId: () => 'chat1',
      created: () => undefined,
      configured: () => undefined,
      alerts: { raise: async () => undefined, clear: () => undefined },
      images: imageStore({ dir: join(dir, 'images'), maxBytes: 1_000_000 }),
      mcp: () => [],
      agents: async () => [],
      idleMs: 60_000
    });
    hosts.push(chat);
    const events = () => sent.flatMap((message) => (message.kind === ToView.AiEvent ? [message.event] : []));
    const texts = () => (stored.find((record) => record.id === 'chat1')?.items ?? []).flatMap((item) => (item.kind === ItemKind.Agent ? [item.text] : []));
    const states = () => sent.flatMap((message) => (message.kind === ToView.AiState ? [message.state] : []));

    return { chat, sent, ended, events, texts, states };
  };

  return { dir, runsDir, detached, host, dead, launches, stored: () => stored };
}

describe('an agent run that outlives the editor', () => {
  it('shows the whole transcript once and ends the run after the host went away mid-turn', async () => {
    const m = machine();
    const first = m.host();
    await first.chat.start(AcpId.Claude);
    void first.chat.send('slow 500', null);
    await eventually(() => first.events().some((event) => event.kind === AgentEventKind.Text));
    first.chat.close();

    const second = m.host(m.stored());
    await second.chat.reattach();
    await eventually(() => second.ended.length === 1);

    const saved = m.stored().find((record) => record.id === 'chat1')!;
    const said = saved.items.flatMap((item) => (item.kind === ItemKind.Agent ? [item.text] : []));
    expect(said.join('')).toBe('startend');
    expect(second.ended[0]).toMatchObject({ chat: 'chat1', summary: 'startend' });
  });

  it('replays the run once even when the panel asks to list chats while reattaching', async () => {
    const m = machine();
    const first = m.host();
    await first.chat.start(AcpId.Claude);
    void first.chat.send('slow 500', null);
    await eventually(() => first.events().some((event) => event.kind === AgentEventKind.Text));
    first.chat.close();

    const second = m.host(m.stored());
    const reattaching = second.chat.reattach();
    second.chat.list();
    await reattaching;
    await eventually(() => second.ended.length === 1);

    const said = m.stored().find((record) => record.id === 'chat1')!.items.flatMap((item) => (item.kind === ItemKind.Agent ? [item.text] : []));
    expect(said.join('')).toBe('startend');
    expect(second.events().filter((event) => event.kind === AgentEventKind.Failed)).toEqual([]);
  });

  it('shows the chat busy while the reattached run is still going', async () => {
    const m = machine();
    const first = m.host();
    await first.chat.start(AcpId.Claude);
    void first.chat.send('slow 700', null);
    await eventually(() => first.events().some((event) => event.kind === AgentEventKind.Text));
    first.chat.close();

    const second = m.host(m.stored());
    await second.chat.reattach();

    expect(second.states()).toContain(AiState.Busy);
    expect(second.ended).toEqual([]);
    await eventually(() => second.ended.length === 1);
  });

  it('ends the run of a supervisor that exited after finishing, from its log', async () => {
    const m = machine(100);
    const first = m.host();
    await first.chat.start(AcpId.Claude);
    await first.chat.send('hello', null);
    first.chat.close();
    expect(await supervisors.get('chat1')!.closed).toBe(Exit.Lingered);
    m.dead.add(process.pid);
    const record = m.stored().find((each) => each.id === 'chat1')!;
    const behind = { ...record, items: record.items.slice(0, 1), logSeen: 0 };

    const second = m.host([behind], ['chat1']);
    await second.chat.reattach();

    expect(second.texts().join('')).toBe('Hello');
    expect(second.ended).toHaveLength(1);
    expect(existsSync(filesOf(m.runsDir, 'chat1').log)).toBe(false);
  });

  it('opens the chat as it was when its supervisor ends the moment the editor attaches', async () => {
    const m = machine(60_000, await realSupervisor(400));
    const first = m.host();
    await first.chat.start(AcpId.Claude);
    await first.chat.send('hello', null);
    first.chat.close();
    const { pid } = JSON.parse(readFileSync(filesOf(m.runsDir, 'chat1').meta, 'utf8')) as { pid: number };
    process.kill(pid, 'SIGSTOP');
    await new Promise((resolve) => setTimeout(resolve, 700));

    const second = m.host();
    const reattached = second.chat.reattach();
    await new Promise((resolve) => setTimeout(resolve, 200));
    process.kill(pid, 'SIGCONT');
    await reattached;
    await new Promise((resolve) => setTimeout(resolve, 500));

    expect(second.events().filter((event) => event.kind === AgentEventKind.Failed)).toEqual([]);
  });

  it('says nothing when the supervisor of an idle chat dies, and starts another when the person writes', async () => {
    const m = machine(60_000, await realSupervisor(60_000));
    const first = m.host();
    await first.chat.start(AcpId.Claude);
    await first.chat.send('hello', null);
    const { pid } = JSON.parse(readFileSync(filesOf(m.runsDir, 'chat1').meta, 'utf8')) as { pid: number };

    process.kill(pid, 'SIGKILL');
    await eventually(() => !pidAlive(pid));
    await new Promise((resolve) => setTimeout(resolve, 200));
    await first.chat.send('again', null);

    expect(first.events().filter((event) => event.kind === AgentEventKind.Failed)).toEqual([]);
    expect(first.texts().join('')).toBe('HelloHello');
  });

  it('still says so when the supervisor dies in the middle of a turn', async () => {
    const m = machine(60_000, await realSupervisor(60_000));
    const first = m.host();
    await first.chat.start(AcpId.Claude);
    void first.chat.send('slow 2000', null);
    await eventually(() => first.events().some((event) => event.kind === AgentEventKind.Text));
    const { pid } = JSON.parse(readFileSync(filesOf(m.runsDir, 'chat1').meta, 'utf8')) as { pid: number };

    process.kill(pid, 'SIGKILL');

    await eventually(() => first.events().some((event) => event.kind === AgentEventKind.Failed));
    const reasons = first.events().flatMap((event) => (event.kind === AgentEventKind.Failed ? [event.reason] : []));
    expect(reasons).toEqual([INTERRUPTED_LINE]);
  });

  it('marks the chat interrupted when the agent died with the host, and never starts the turn again', async () => {
    const m = machine();
    const first = m.host();
    await first.chat.start(AcpId.Claude);
    void first.chat.send('slow 30000', null);
    await eventually(() => first.events().some((event) => event.kind === AgentEventKind.Text));
    first.chat.close();
    const gone = readMeta(filesOf(m.runsDir, 'chat1').meta)!.pid;
    m.dead.add(gone);

    const second = m.host(m.stored());
    await second.chat.reattach();

    const items = m.stored().find((record) => record.id === 'chat1')!.items;
    const notes = items.flatMap((item) => (item.kind === ItemKind.Note ? [item.text] : []));
    expect(notes).toEqual([expect.stringMatching(/interrupted/i)]);
    expect(cutOffAsk(items)).not.toBeNull();
    expect(second.ended).toEqual([]);
    expect(second.states()).not.toContain(AiState.Busy);
    expect(items.filter((item) => item.kind === ItemKind.User)).toHaveLength(1);
  });

  it('stops a supervisor whose chat no longer exists', async () => {
    const m = machine();
    const first = m.host();
    await first.chat.start(AcpId.Claude);
    first.chat.close();

    const second = m.host([]);
    await second.chat.reattach();

    expect(await supervisors.get('chat1')!.closed).toBe(Exit.Stopped);
  });

  it('leaves alone the run of a chat that belongs to another project', async () => {
    const m = machine();
    const first = m.host();
    await first.chat.start(AcpId.Claude);
    void first.chat.send('slow 30000', null);
    await eventually(() => first.events().some((event) => event.kind === AgentEventKind.Text));
    first.chat.close();
    const elsewhere = join(m.dir, 'elsewhere');
    mkdirSync(elsewhere);

    const other = m.host([], [], elsewhere);
    await other.chat.reattach();

    const outcome = await Promise.race([supervisors.get('chat1')!.closed, new Promise((resolve) => setTimeout(() => resolve('running'), 300))]);
    expect(outcome).toBe('running');
  });

  it('does nothing when no supervisor is left', async () => {
    const m = machine();
    const host = m.host([]);

    await host.chat.reattach();

    expect(host.events()).toEqual([]);
  });
});

describe('a Feega chat that outlives the editor', () => {
  const lastEnv = (m: ReturnType<typeof machine>) => m.launches[m.launches.length - 1];
  const answers = async (env: Record<string, string>) => {
    try {
      return (await fetch(`${env.ANTHROPIC_BASE_URL}/v1/messages`, { method: 'POST', body: '{}' })).status;
    } catch {
      return 0;
    }
  };

  it('gives an idle chat a live relay after the editor restarts, keeping the conversation', async () => {
    const m = machine();
    const first = m.host(undefined, [], undefined, true);
    await first.chat.start(AcpId.Feega);
    await first.chat.send('slow 50', null);
    await eventually(() => first.texts().join('').includes('end'));
    const before = lastEnv(m);
    first.chat.close();
    expect(await answers(before)).toBe(0);

    const second = m.host(m.stored(), [], undefined, true);
    await second.chat.reattach();
    await second.chat.open('chat1');
    await second.chat.send('slow 50', null);
    await eventually(() => m.launches.length === 2);
    const after = lastEnv(m);

    expect(after.ANTHROPIC_BASE_URL).not.toBe(before.ANTHROPIC_BASE_URL);
    expect(await answers(after)).toBe(401);
    expect(JSON.stringify(after)).not.toContain('jwt-fresh');
    expect(m.stored().find((record) => record.id === 'chat1')!.items.length).toBeGreaterThan(0);
  });

  it('ends a turn cut by the editor closing and offers to send it again', async () => {
    const m = machine();
    const first = m.host(undefined, [], undefined, true);
    await first.chat.start(AcpId.Feega);
    void first.chat.send('slow 2000', null);
    await eventually(() => first.events().some((event) => event.kind === AgentEventKind.Text));
    first.chat.close();

    const second = m.host(m.stored(), ['chat1'], undefined, true);
    await second.chat.reattach();
    const notes = m.stored().find((record) => record.id === 'chat1')!.items.flatMap((item) => (item.kind === ItemKind.Note ? [item.text] : []));

    expect(notes.join(' ')).toMatch(/interrupted: Feega closed/);
    expect(second.ended).toHaveLength(1);

    await second.chat.open('chat1');
    await second.chat.send('slow 50', null);
    await eventually(() => second.texts().join('').includes('end'));
    expect(await answers(lastEnv(m))).toBe(401);
  });
});
