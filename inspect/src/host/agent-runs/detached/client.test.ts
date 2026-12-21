import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { AgentEventKind, type AgentDeps, type AgentEvent, type AgentSession } from '../../ai/agent-session';
import { openAcpAgent } from '../../ai/acp-session';
import { Policy } from '../../ai/permission-policy';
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

afterEach(async () => {
  sessions.splice(0).forEach((session) => session.close());
  await Promise.all([...supervisors.values()].map((each) => each.stop()));
  supervisors.clear();
});

const harness = (lingerMs = 60_000) => {
  const dir = mkdtempSync(join(tmpdir(), 'cl-'));
  const cwd = join(dir, 'work');
  mkdirSync(cwd);
  const spawned: string[] = [];
  const killed: number[] = [];
  const dead = new Set<number>();
  const ports: DetachedPorts = {
    dir,
    now: Date.now,
    readyMs: WAIT_MS,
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

const open = async (runs: ReturnType<typeof detachedRuns>, cwd: string, chat = 'c1', from = 0, policy = Policy.Ask, flags: string[] = []) => {
  const events: AgentEvent[] = [];
  const written: Record<string, string> = {};
  const deps: AgentDeps = {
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
