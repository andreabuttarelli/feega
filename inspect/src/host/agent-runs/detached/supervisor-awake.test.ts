import { mkdirSync, mkdtempSync } from 'node:fs';
import { connect, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { AgentEventKind } from '../../ai/agent-session';
import { openAcpAgent } from '../../ai/acp-session';
import { Policy } from '../../ai/permission-policy';
import type { Turning } from '../../awake/turn-counter';
import { filesOf, type RunFiles } from './run-files';
import { runSupervisor, type Supervisor } from './supervisor';
import { Frame, Op, lines, send, type Message, type SupervisorSpec } from './wire';

const FAKE = fileURLToPath(new URL('../../ai/fake-acp-agent.mjs', import.meta.url));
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

const running: Supervisor[] = [];
const sockets: Socket[] = [];

afterEach(async () => {
  sockets.splice(0).forEach((socket) => socket.destroy());
  await Promise.all(running.splice(0).map((each) => each.stop()));
});

const spec = (cwd: string): SupervisorSpec => ({ chat: 'c1', launch: { command: process.execPath, args: [FAKE] }, cwd, resume: null, preferred: {}, mcp: [], directories: [], policy: Policy.Ask });

const start = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sva-'));
  const cwd = join(dir, 'work');
  mkdirSync(cwd);
  const seen: Turning[][] = [];
  const state = { released: 0 };
  const files = filesOf(dir, 'c1');
  const supervisor = await runSupervisor({ files, spec: spec(cwd), open: openAcpAgent, now: Date.now, lingerMs: 60_000, awake: { turns: (chats) => void seen.push(chats), release: () => void state.released++ } });
  running.push(supervisor);

  return { files, supervisor, seen, state };
};

const attach = async (files: RunFiles) => {
  const socket = connect(files.socket);
  sockets.push(socket);
  const frames: Message[] = [];
  lines(socket, (value) => frames.push(value as Message));
  await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
  send(socket, { op: Op.Attach, from: 0, policy: Policy.Ask, relay: false });
  await eventually(() => frames.some((frame) => frame.frame === Frame.Hello));

  return { socket, frames };
};

const last = (seen: Turning[][]) => seen.at(-1)![0]!;

describe('the supervisor keeps the computer awake', () => {
  it('reports a turn while the agent works and none after it ends', async () => {
    const { files, seen } = await start();
    const { socket, frames } = await attach(files);
    send(socket, { op: Op.Send, rid: 1, prompt: 'slow 300', images: [], policy: Policy.Ask });
    await eventually(() => seen.some((chats) => chats[0]?.running));

    expect(last(seen)).toMatchObject({ id: 'c1', running: true, waiting: false });

    await eventually(() => frames.some((frame) => frame.frame === Frame.Record && frame.event.kind === AgentEventKind.Done));
    await eventually(() => seen.at(-1)![0]!.running === false);

    expect(last(seen).running).toBe(false);
  });

  it('reports that the agent waits for an answer, and that it is answered', async () => {
    const { files, seen } = await start();
    const { socket, frames } = await attach(files);
    send(socket, { op: Op.Send, rid: 1, prompt: 'exec ls', images: [], policy: Policy.Ask });
    await eventually(() => frames.some((frame) => frame.frame === Frame.Record && frame.event.kind === AgentEventKind.Permission));

    expect(last(seen)).toMatchObject({ running: true, waiting: true });

    const asked = frames.flatMap((frame) => (frame.frame === Frame.Record && frame.event.kind === AgentEventKind.Permission ? [frame.event] : []));
    send(socket, { op: Op.Answer, id: asked[0]!.id, optionId: 'allow' });
    await eventually(() => seen.at(-1)![0]!.waiting === false);

    expect(last(seen)).toMatchObject({ running: true, waiting: false });
  });

  it('lets go when the supervisor stops in the middle of a turn', async () => {
    const { files, supervisor, state } = await start();
    const { socket } = await attach(files);
    send(socket, { op: Op.Send, rid: 1, prompt: 'slow 5000', images: [], policy: Policy.Ask });
    await new Promise((resolve) => setTimeout(resolve, 200));

    await supervisor.stop();

    expect(state.released).toBe(1);
  });
});
