import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { AGENT_NOT_STARTED, AGENT_UNREACHABLE, AgentEventKind, type AgentDeps, type AgentEvent, type AgentSession } from '../../ai/agent-session';
import { openAcpAgent } from '../../ai/acp-session';
import { Policy } from '../../ai/permission-policy';
import type { TurnUsage } from '../../usage/tokens';
import { detachedRuns, type DetachedPorts } from './client';
import { filesOf, type RunFiles } from './run-files';
import { RunPhase, writeMeta } from './run-meta';
import { Exit, runSupervisor, type Supervisor } from './supervisor';
import type { SupervisorSpec } from './wire';

const FAKE = fileURLToPath(new URL('../../ai/fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 8000;
const DEAD_PID = 2_000_000_000;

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
const sessions: AgentSession[] = [];
const servers: Server[] = [];

afterEach(async () => {
  servers.splice(0).forEach((server) => server.close());
  sessions.splice(0).forEach((session) => session.close());
  await Promise.all([...supervisors.values()].map((each) => each.stop()));
  supervisors.clear();
});

const harness = (lingerMs = 60_000, readyMs = WAIT_MS, runsAt?: (base: string) => string) => {
  const base = mkdtempSync(join(tmpdir(), 'cl-'));
  const dir = runsAt ? runsAt(base) : base;
  const cwd = join(base, 'work');
  mkdirSync(cwd);
  const spawned: string[] = [];
  const killed: number[] = [];
  const dead = new Set<number>();
  const ports: DetachedPorts = {
    dir,
    now: Date.now,
    readyMs,
    stopWaitMs: 100,
    alive: (pid) => !dead.has(pid),
    kill: (pid) => void killed.push(pid),
    spawn: (files: RunFiles) => {
      spawned.push(files.chat);
      const spec = JSON.parse(readFileSync(files.spec, 'utf8')) as SupervisorSpec;
      void runSupervisor({ files, spec, open: openAcpAgent, now: Date.now, lingerMs }).then((each) => void supervisors.set(files.chat, each));
    }
  };

  return { dir, cwd, spawned, killed, dead, runs: detachedRuns(ports) };
};

const open = async (runs: ReturnType<typeof detachedRuns>, cwd: string, chat = 'c1', from = 0, policy = Policy.Ask, flags: string[] = [], meters: Pick<AgentDeps, 'onQuota' | 'onCost' | 'onTokens'> = {}) => {
  const events: AgentEvent[] = [];
  const written: Record<string, string> = {};
  const deps: AgentDeps = {
    ...meters,
    chat,
    from,
    cwd,
    resume: null,
    preferred: {},
    mcp: [],
    directories: [],
    policy: () => policy,
    emit: (event) => void events.push(event),
    files: { read: async (path) => readFileSync(path, 'utf8'), write: async (path, content) => void (written[path] = content) }
  };
  const session = await runs.open({ command: process.execPath, args: [FAKE, ...flags] }, deps);
  sessions.push(session);

  return { session, events, written };
};

const texts = (events: AgentEvent[]) => events.flatMap((event) => (event.kind === AgentEventKind.Text ? [event.text] : []));

const done = (events: AgentEvent[]) => events.some((event) => event.kind === AgentEventKind.Done);

describe('opening an agent through a supervisor', () => {
  it('steers a running turn through the supervisor, as it would directly', async () => {
    const { runs, cwd } = harness();
    const { session, events } = await open(runs, cwd, 'c1', 0, Policy.Ask, ['steering']);

    const turn = session.send('slow 400');
    await eventually(() => texts(events).includes('start'));
    const taken = await session.steer?.('add a footer');
    await turn;

    expect(taken).toBe(true);
    expect(texts(events).join('')).toContain('steered: add a footer');
  });

  it('refuses a steer when no turn is running, so the host can prompt instead', async () => {
    const { runs, cwd } = harness();
    const { session } = await open(runs, cwd, 'c1', 0, Policy.Ask, ['steering']);

    expect(await session.steer?.('add a footer')).toBe(false);
  });

  it('offers no steering when the agent does not take it', async () => {
    const { runs, cwd } = harness();
    const { session } = await open(runs, cwd);

    expect(session.steer).toBeUndefined();
  });

  it('starts a supervisor for the chat on first open and talks through it', async () => {
    const { runs, cwd, spawned } = harness();

    const { session, events } = await open(runs, cwd);
    await session.send('hello');

    expect(spawned).toEqual(['c1']);
    expect(texts(events).join('')).toBe('Hello');
    expect(done(events)).toBe(true);
  });

  it('reattaches by chat id to the supervisor still running, replaying what it missed', async () => {
    const { runs, cwd, spawned } = harness();
    const first = await open(runs, cwd);
    void first.session.send('slow 400');
    await eventually(() => texts(first.events).includes('start'));
    first.session.close();

    const again = await open(runs, cwd, 'c1', 0);

    expect(spawned).toEqual(['c1']);
    expect(again.session.working).toBe(true);
    expect(texts(again.events)).toContain('start');
    await eventually(() => done(again.events));
    expect(texts(again.events)).toEqual(['start', 'end']);
  });

  it('picks the stream up after the last record the host had read', async () => {
    const { runs, cwd } = harness();
    const first = await open(runs, cwd);
    void first.session.send('slow 400');
    await eventually(() => texts(first.events).includes('start'));
    const seen = first.session.seen();
    first.session.close();

    const again = await open(runs, cwd, 'c1', seen);
    await eventually(() => done(again.events));

    expect(texts(again.events)).toEqual(['end']);
  });

  it('does not tell a reattached host about a run that is still working as finished', async () => {
    const { runs, cwd } = harness();
    const first = await open(runs, cwd);
    void first.session.send('park');
    await eventually(() => texts(first.events).includes('parked'));
    first.session.close();

    const again = await open(runs, cwd, 'c1', first.session.seen());

    expect(again.session.working).toBe(true);
    expect(done(again.events)).toBe(false);
  });

  it('keeps one chat apart from another', async () => {
    const { runs, cwd, spawned } = harness();

    const one = await open(runs, cwd, 'c1');
    const two = await open(runs, cwd, 'c2');
    await one.session.send('echo first');
    await two.session.send('echo second');

    expect(spawned).toEqual(['c1', 'c2']);
    expect(texts(one.events)).toEqual(['echo first']);
    expect(texts(two.events)).toEqual(['echo second']);
  });

  it('hands file writes to the host while it is attached', async () => {
    const { runs, cwd } = harness();
    const { session, written } = await open(runs, cwd, 'c1', 0, Policy.Auto);

    await session.send('write note.txt');

    expect(written['note.txt']).toContain('written by the agent');
  });

  it('removes the files of a dead supervisor before starting a new one', async () => {
    const { runs, cwd, dir, dead } = harness();
    const files = filesOf(dir, 'c1');
    writeMeta(files.meta, { chat: 'c1', pid: DEAD_PID, cwd, startedAt: 1, phase: RunPhase.Working, endedAt: null, sessionId: null });
    writeFileSync(files.log, `${JSON.stringify({ n: 1, event: { kind: AgentEventKind.Text, text: 'ghost' } })}\n`);
    dead.add(DEAD_PID);

    const { session, events } = await open(runs, cwd);
    await session.send('hello');

    expect(texts(events)).not.toContain('ghost');
  });
});

describe('finishing while the editor is closed', () => {
  it('lists a run that ended with nobody attached and hands over its transcript once', async () => {
    const { runs, cwd, dir, dead } = harness(120);
    const first = await open(runs, cwd);
    await first.session.send('hello');
    const seen = first.session.seen();
    first.session.close();
    const lingered = supervisors.get('c1')!;
    expect(await lingered.closed).toBe(Exit.Lingered);
    dead.add(process.pid);

    expect(runs.survey().finished.map((meta) => meta.chat)).toEqual(['c1']);
    const collected = runs.collect('c1', seen - 1);

    expect(collected.map(({ event }) => event.kind)).toEqual([AgentEventKind.Done]);
    expect(existsSync(filesOf(dir, 'c1').log)).toBe(false);
    expect(runs.collect('c1', 0)).toEqual([]);
  });

  it('lists a supervisor that is still running as live', async () => {
    const { runs, cwd } = harness();
    const first = await open(runs, cwd);
    first.session.close();

    expect(runs.survey().live.map((meta) => meta.chat)).toEqual(['c1']);
  });
});

describe('stopping a run', () => {
  it('stops only that chat', async () => {
    const { runs, cwd, dir } = harness();
    const one = await open(runs, cwd, 'c1');
    const two = await open(runs, cwd, 'c2');
    void one.session.send('park');
    await eventually(() => texts(one.events).includes('parked'));

    one.session.stop();

    expect(await supervisors.get('c1')!.closed).toBe(Exit.Stopped);
    expect(existsSync(filesOf(dir, 'c1').meta)).toBe(false);
    await two.session.send('echo still here');
    expect(texts(two.events)).toEqual(['echo still here']);
  });

  it('stops a run nobody is attached to', async () => {
    const { runs, cwd, dir } = harness();
    const first = await open(runs, cwd);
    void first.session.send('park');
    await eventually(() => texts(first.events).includes('parked'));
    first.session.close();

    await runs.stop('c1');

    expect(await supervisors.get('c1')!.closed).toBe(Exit.Stopped);
    expect(existsSync(filesOf(dir, 'c1').meta)).toBe(false);
  });

  it('leaves nothing to kill when the supervisor stops by itself', async () => {
    const { runs, cwd, killed, dead } = harness();
    const first = await open(runs, cwd);

    first.session.stop();
    await supervisors.get('c1')!.closed;
    dead.add(process.pid);
    await new Promise((resolve) => setTimeout(resolve, 250));

    expect(killed).toEqual([]);
  });

  it('kills the supervisor tree, and only that pid, when it is still there after the grace period', async () => {
    const { runs, cwd, killed } = harness();
    const first = await open(runs, cwd);

    first.session.stop();
    await new Promise((resolve) => setTimeout(resolve, 250));

    expect(killed).toEqual([process.pid]);
  });
});

const failures = (events: AgentEvent[]) => events.filter((event) => event.kind === AgentEventKind.Failed);

const liveMeta = (dir: string, cwd: string, pid: number, chat = 'c1') => {
  const files = filesOf(dir, chat);
  mkdirSync(dir, { recursive: true });
  writeMeta(files.meta, { chat, pid, cwd, startedAt: 1, phase: RunPhase.Idle, endedAt: null, sessionId: null });

  return files;
};

describe('opening never writes an error by itself', () => {
  it('starts again over a stale socket and a run file of a dead pid', async () => {
    const { runs, cwd, dir, dead } = harness();
    const files = liveMeta(dir, cwd, DEAD_PID);
    writeFileSync(files.socket, '');
    dead.add(DEAD_PID);

    const { events } = await open(runs, cwd);

    expect(failures(events)).toEqual([]);
  });

  it('starts again when the pid of the run file now belongs to another process', async () => {
    const { runs, cwd, dir, spawned } = harness(60_000, 200);
    liveMeta(dir, cwd, process.pid);

    const { events } = await open(runs, cwd);

    expect(spawned).toEqual(['c1']);
    expect(failures(events)).toEqual([]);
  });

  it('says plainly that it could not reach a supervisor that speaks another protocol', async () => {
    const { runs, cwd, dir } = harness();
    const files = liveMeta(dir, cwd, process.pid);
    const server = createServer((socket) => {
      socket.write(`${JSON.stringify({ frame: 'hello-v2', version: 2 })}\n`);
      socket.end();
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(files.socket, resolve));
    const events: AgentEvent[] = [];

    const opening = runs.open({ command: process.execPath, args: [FAKE] }, { chat: 'c1', from: 0, cwd, resume: null, preferred: {}, mcp: [], directories: [], policy: () => Policy.Ask, emit: (event) => void events.push(event), files: { read: async () => '', write: async () => undefined } });

    await expect(opening).rejects.toThrow(AGENT_UNREACHABLE);
    expect(failures(events)).toEqual([]);
  }, 20_000);

  it('says plainly what to do when the runs folder cannot be used', async () => {
    const { runs, cwd } = harness(60_000, WAIT_MS, (base) => {
      const blocked = join(base, 'runs');
      writeFileSync(blocked, '');

      return blocked;
    });

    await expect(open(runs, cwd)).rejects.toThrow(AGENT_NOT_STARTED);
  });

  it('says plainly what to do when no supervisor ever answers', async () => {
    const { cwd, dir } = harness();
    const never = detachedRuns({ dir, now: Date.now, readyMs: 100, stopWaitMs: 100, alive: () => false, kill: () => undefined, spawn: () => undefined });

    await expect(open(never, cwd)).rejects.toThrow(AGENT_NOT_STARTED);
  });
});

describe('what an agent says about its use, through a supervisor', () => {
  it('asks for its limits and passes on what it sends by itself', async () => {
    const { runs, cwd } = harness();
    const heard: unknown[] = [];
    const { session } = await open(runs, cwd, 'c1', 0, Policy.Ask, ['quota'], { onQuota: (quota) => heard.push(quota) });

    expect(await session.quota?.()).toEqual({ windows: [{ window: 'PT5H', percent: 41 }] });
    await session.send('limits');
    await eventually(() => heard.length > 0);

    expect(heard).toEqual([{ windows: [{ window: 'PT5H', percent: 90 }] }]);
  });

  it('offers no limits when the agent has none to give', async () => {
    const { runs, cwd } = harness();
    const { session } = await open(runs, cwd);

    expect(session.quota).toBeUndefined();
  });

  it('tells a host that comes back what a session cost while it was gone', async () => {
    const { runs, cwd } = harness();
    const { session } = await open(runs, cwd);
    void session.send('priced 300');
    await new Promise((resolve) => setTimeout(resolve, 100));
    session.close();
    await new Promise((resolve) => setTimeout(resolve, 500));

    const heard: unknown[] = [];
    await open(runs, cwd, 'c1', 0, Policy.Ask, [], { onCost: (cost) => heard.push(cost) });
    await eventually(() => heard.length > 0);

    expect(heard).toEqual([{ session: session.id, amount: 0.4, currency: 'USD', carried: false }]);
  });

  it('tells a host that comes back what the answers it missed used', async () => {
    const { runs, cwd } = harness();
    const { session } = await open(runs, cwd);
    void session.send('billed 300');
    await new Promise((resolve) => setTimeout(resolve, 100));
    session.close();
    await new Promise((resolve) => setTimeout(resolve, 500));

    const heard: TurnUsage[] = [];
    await open(runs, cwd, 'c1', 0, Policy.Ask, [], { onTokens: (turn) => heard.push(turn) });
    await eventually(() => heard.length > 0);

    expect(heard[0]!.usage).toEqual({ inputTokens: 100, outputTokens: 20, cachedReadTokens: 900 });
  });
});
