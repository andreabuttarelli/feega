import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { connect, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { AgentEventKind } from '../../ai/agent-session';
import { openAcpAgent } from '../../ai/acp-session';
import { Policy } from '../../ai/permission-policy';
import { filesOf, type RunFiles } from './run-files';
import { RunPhase, readMeta } from './run-meta';
import { Exit, LINGER_AFTER_END_MS, runSupervisor, type Supervisor } from './supervisor';
import { Frame, Op, lines, send, type Message, type SupervisorSpec } from './wire';

const FAKE = fileURLToPath(new URL('../../ai/fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 8000;
const LINGER_MS = 150;

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const running: Supervisor[] = [];
const sockets: Socket[] = [];

afterEach(async () => {
  sockets.splice(0).forEach((socket) => socket.destroy());
  await Promise.all(running.splice(0).map((each) => each.stop()));
});

const specOf = (chat: string, cwd: string, policy = Policy.Ask): SupervisorSpec => ({ chat, launch: { command: process.execPath, args: [FAKE] }, cwd, resume: null, preferred: {}, mcp: [], directories: [], policy });

const start = async (lingerMs = 60_000, policy = Policy.Ask) => {
  const dir = mkdtempSync(join(tmpdir(), 'sv-'));
  const cwd = join(dir, 'work');
  mkdirSync(cwd);
  const files = filesOf(dir, 'c1');
  const supervisor = await runSupervisor({ files, spec: specOf('c1', cwd, policy), open: openAcpAgent, now: Date.now, lingerMs });
  running.push(supervisor);

  return { dir, cwd, files, supervisor };
};

const attach = async (files: RunFiles, from = 0, policy = Policy.Ask) => {
  const socket = connect(files.socket);
  sockets.push(socket);
  const frames: Message[] = [];
  lines(socket, (value) => frames.push(value as Message));
  await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
  send(socket, { op: Op.Attach, from, policy, relay: false });
  await eventually(() => frames.some((frame) => frame.frame === Frame.Hello));

  return { socket, frames };
};

const textsOf = (frames: Message[]) => frames.flatMap((frame) => (frame.frame === Frame.Record && frame.event.kind === AgentEventKind.Text ? [frame.event.text] : []));

const ended = (frames: Message[]) => frames.some((frame) => frame.frame === Frame.Record && (frame.event.kind === AgentEventKind.Done || frame.event.kind === AgentEventKind.Failed));

describe('the supervisor lifecycle', () => {
  it('listens on the chat socket and records its pid, ready for a first prompt', async () => {
    const { files } = await start();

    const meta = readMeta(files.meta)!;

    expect(existsSync(files.socket)).toBe(true);
    expect(meta.pid).toBe(process.pid);
    expect(meta.chat).toBe('c1');
  });

  it('says hello with the agent session once the agent is open', async () => {
    const { files } = await start();

    const { frames } = await attach(files);
    const hello = frames.find((frame) => frame.frame === Frame.Hello);

    expect(hello).toMatchObject({ frame: Frame.Hello, id: 'fake-session', working: false });
  });

  it('keeps working and logs the turn when the host goes away mid-run', async () => {
    const { files } = await start();
    const first = await attach(files);
    send(first.socket, { op: Op.Send, rid: 1, prompt: 'slow 400', images: [], policy: Policy.Ask });
    await eventually(() => textsOf(first.frames).includes('start'));

    first.socket.destroy();
    await eventually(() => readMeta(files.meta)?.phase === RunPhase.Idle && readMeta(files.meta)?.endedAt !== null);

    const logged = readFileSync(files.log, 'utf8');

    expect(logged).toContain('"end"');
    expect(logged).toContain(AgentEventKind.Done);
  });

  it('shows the whole run on reattach, from the point the host had reached', async () => {
    const { files } = await start();
    const first = await attach(files);
    send(first.socket, { op: Op.Send, rid: 1, prompt: 'slow 300', images: [], policy: Policy.Ask });
    await eventually(() => textsOf(first.frames).includes('start'));
    first.socket.destroy();
    await eventually(() => readMeta(files.meta)?.endedAt !== null);

    const again = await attach(files, 0);
    const startRecord = again.frames.find((frame) => frame.frame === Frame.Record && frame.event.kind === AgentEventKind.Text) as Extract<Message, { frame: Frame.Record }>;
    const later = await attach(files, startRecord.n);

    expect(textsOf(again.frames)).toEqual(['start', 'end']);
    expect(ended(again.frames)).toBe(true);
    expect(textsOf(later.frames)).toEqual(['end']);
  });

  it('holds a permission asked while nobody is attached and offers it on reattach', async () => {
    const { files, cwd } = await start();
    const first = await attach(files);
    send(first.socket, { op: Op.Send, rid: 1, prompt: 'write out.txt', images: [], policy: Policy.Ask });
    await eventually(() => first.frames.some((frame) => frame.frame === Frame.Record && frame.event.kind === AgentEventKind.Permission));
    first.socket.destroy();

    const again = await attach(files, 0);
    const asked = again.frames.flatMap((frame) => (frame.frame === Frame.Record && frame.event.kind === AgentEventKind.Permission ? [frame.event] : []));
    expect(asked).toHaveLength(1);

    send(again.socket, { op: Op.Answer, id: asked[0]!.id, optionId: 'allow' });
    await eventually(() => ended(again.frames));

    expect(readFileSync(join(cwd, 'out.txt'), 'utf8')).toContain('written by the agent');
  });

  it('writes a file the agent asks for itself when nobody is attached', async () => {
    const { files, cwd } = await start(60_000, Policy.Auto);
    const first = await attach(files, 0, Policy.Auto);
    send(first.socket, { op: Op.Send, rid: 1, prompt: 'write auto.txt', images: [], policy: Policy.Auto });
    await eventually(() => first.frames.some((frame) => frame.frame === Frame.Record && frame.event.kind === AgentEventKind.Done));

    expect(readFileSync(join(cwd, 'auto.txt'), 'utf8')).toContain('written by the agent');
  });

  it('exits some time after the run ends with nobody attached, keeping its log', async () => {
    const { files, supervisor } = await start(LINGER_MS);
    const first = await attach(files);
    send(first.socket, { op: Op.Send, rid: 1, prompt: 'hello', images: [], policy: Policy.Ask });
    await eventually(() => ended(first.frames));
    first.socket.destroy();

    expect(await supervisor.closed).toBe(Exit.Lingered);
    expect(existsSync(files.socket)).toBe(false);
    expect(existsSync(files.log)).toBe(true);
    expect(readMeta(files.meta)!.phase).toBe(RunPhase.Idle);
  });

  it('stops at once when the host leaves an agent that never took a turn', async () => {
    const { files, supervisor } = await start(LINGER_AFTER_END_MS);
    const first = await attach(files);

    first.socket.destroy();

    expect(await supervisor.closed).toBe(Exit.Stopped);
  });

  it('lets go at once when the host leaves after seeing the run end', async () => {
    const { files, supervisor } = await start(LINGER_AFTER_END_MS);
    const first = await attach(files);
    send(first.socket, { op: Op.Send, rid: 1, prompt: 'hello', images: [], policy: Policy.Ask });
    await eventually(() => ended(first.frames));

    first.socket.destroy();
    const outcome = await Promise.race([supervisor.closed, new Promise((resolve) => setTimeout(() => resolve('open'), WAIT_MS / 2))]);

    expect(outcome).toBe(Exit.Lingered);
    expect(existsSync(files.log)).toBe(true);
  });

  it('waits for the host when the run ended with nobody attached', async () => {
    const { files, supervisor } = await start(LINGER_MS * 4);
    const first = await attach(files);
    send(first.socket, { op: Op.Send, rid: 1, prompt: 'slow 100', images: [], policy: Policy.Ask });
    await eventually(() => textsOf(first.frames).includes('start'));
    first.socket.destroy();
    await eventually(() => readMeta(files.meta)?.phase === RunPhase.Idle);

    const outcome = await Promise.race([supervisor.closed, new Promise((resolve) => setTimeout(() => resolve('open'), LINGER_MS))]);

    expect(outcome).toBe('open');
  });

  it('lets go of an idle run within a minute of the host leaving', () => {
    expect(LINGER_AFTER_END_MS).toBeLessThanOrEqual(60_000);
  });

  it('does not exit while a host stays attached', async () => {
    const { files, supervisor } = await start(LINGER_MS);
    const first = await attach(files);
    send(first.socket, { op: Op.Send, rid: 1, prompt: 'hello', images: [], policy: Policy.Ask });
    await eventually(() => ended(first.frames));

    const outcome = await Promise.race([supervisor.closed, new Promise((resolve) => setTimeout(() => resolve('open'), LINGER_MS * 3))]);

    expect(outcome).toBe('open');
  });

  it('stop ends the agent and erases the run', async () => {
    const { files, supervisor } = await start();
    const first = await attach(files);
    send(first.socket, { op: Op.Send, rid: 1, prompt: 'park', images: [], policy: Policy.Ask });
    await eventually(() => textsOf(first.frames).includes('parked'));

    send(first.socket, { op: Op.Stop });

    expect(await supervisor.closed).toBe(Exit.Stopped);
    expect([files.socket, files.log, files.meta, files.spec].some((path) => existsSync(path))).toBe(false);
  });

  it('reports a failure to open the agent to the attaching host and erases the run', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sv-'));
    const files = filesOf(dir, 'c1');
    const supervisor = await runSupervisor({ files, spec: specOf('c1', dir), open: async () => Promise.reject(new Error('no agent here')), now: Date.now, lingerMs: LINGER_MS });
    running.push(supervisor);
    const socket = connect(files.socket);
    sockets.push(socket);
    const frames: Message[] = [];
    lines(socket, (value) => frames.push(value as Message));
    await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
    send(socket, { op: Op.Attach, from: 0, policy: Policy.Ask, relay: false });

    await eventually(() => frames.some((frame) => frame.frame === Frame.Failed));

    expect(frames.find((frame) => frame.frame === Frame.Failed)).toMatchObject({ reason: 'no agent here' });
    expect(await supervisor.closed).toBe(Exit.Failed);
  });

  it('lets go of the run when the host left while the agent was still opening', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sv-'));
    const files = filesOf(dir, 'c1');
    let finishOpening: () => void = () => undefined;
    const slow = new Promise<void>((resolve) => (finishOpening = resolve));
    const open: typeof openAcpAgent = async (launch, deps) => {
      await slow;

      return openAcpAgent(launch, deps);
    };
    const supervisor = await runSupervisor({ files, spec: specOf('c1', dir), open, now: Date.now, lingerMs: LINGER_MS });
    running.push(supervisor);
    const socket = connect(files.socket);
    sockets.push(socket);
    await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
    send(socket, { op: Op.Attach, from: 0, policy: Policy.Ask, relay: false });
    socket.destroy();
    await new Promise((resolve) => setTimeout(resolve, 100));

    finishOpening();

    expect(await supervisor.closed).toBe(Exit.Stopped);
  });
});
