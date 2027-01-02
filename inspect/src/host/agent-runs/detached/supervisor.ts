import { chmodSync, mkdirSync, rmSync } from 'node:fs';
import { createServer, type Socket } from 'node:net';
import { AgentEventKind, type AgentEvent, type AgentFiles, type AgentSession, type OpenAgent } from '../../ai/agent-session';
import type { Stance } from '../../ai/permission-policy';
import type { Keeper } from '../../awake/keeper';
import type { CostReading } from '../../usage/cost-ledger';
import type { TurnUsage } from '../../usage/tokens';
import type { AgentQuota } from '../../usage/quota';
import { directFiles } from './direct-files';
import type { RunFiles } from './run-files';
import { appendRecord, eventsOf, lastOf, readRecords } from './run-log';
import { RunPhase, writeMeta, type RunMeta } from './run-meta';
import { eraseRun } from './stale';
import { FileCall, Frame, Op, lines, send, type Command, type SupervisorSpec } from './wire';

const SOCKET_MODE = 0o600;
const DIR_MODE = 0o700;

export const LINGER_AFTER_END_MS = 60 * 1000;

export enum Exit {
  Lingered = 'lingered',
  Stopped = 'stopped',
  Failed = 'failed'
}

enum Then {
  Rest = 'rest',
  Replaced = 'replaced'
}

export type Awake = Pick<Keeper, 'turns' | 'release'>;

export type SupervisorOptions = { files: RunFiles; spec: SupervisorSpec; open: OpenAgent; now: () => number; lingerMs: number; awake?: Awake };

export type Supervisor = { closed: Promise<Exit>; stop: () => Promise<void> };

type Host = { socket: Socket; relay: boolean };

type Waiting = { call: FileCall; path: string; from?: number; count?: number; content?: string; resolve: (content: string) => void; reject: (error: Error) => void };

const ANSWERS_KEPT = 50;

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export const runSupervisor = async ({ files, spec, open, now, lingerMs, awake }: SupervisorOptions): Promise<Supervisor> => {
  mkdirSync(files.dir, { recursive: true, mode: DIR_MODE });
  rmSync(files.socket, { force: true });
  rmSync(files.spec, { force: true });

  let meta: RunMeta = { chat: spec.chat, pid: process.pid, cwd: spec.cwd, startedAt: now(), phase: RunPhase.Starting, endedAt: null, sessionId: null };
  let last = lastOf(files.log);
  let policy: Stance = spec.policy;
  let host: Host | null = null;
  let session: AgentSession | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let finishing = false;
  let tookTurn = false;
  let unseenEnd = false;
  let asked = 0;
  let spent: CostReading | null = null;
  let answered: TurnUsage[] = [];
  let settle: (exit: Exit) => void = () => undefined;
  const closed = new Promise<Exit>((resolve) => (settle = resolve));
  const waiting = new Map<number, Waiting>();
  const sockets = new Set<Socket>();
  const direct = directFiles(spec.cwd, spec.directories);

  const asking = new Set<string>();

  const breathe = () => awake?.turns([{ id: spec.chat, running: meta.phase === RunPhase.Working, waiting: asking.size > 0 }]);

  const saveMeta = (next: Partial<RunMeta>) => {
    meta = { ...meta, ...next };
    writeMeta(files.meta, meta);
    breathe();
  };

  const unrest = () => {
    timer && clearTimeout(timer);
    timer = null;
  };

  const rest = () => {
    unrest();
    if (host || finishing || meta.phase === RunPhase.Working) {
      return;
    }

    if (!tookTurn) {
      void shutdown(Exit.Stopped);
      return;
    }

    if (!unseenEnd) {
      void shutdown(Exit.Lingered);
      return;
    }

    timer = setTimeout(() => void shutdown(Exit.Lingered), lingerMs);
    timer.unref();
  };

  const logged = (event: AgentEvent) => {
    const n = ++last;
    appendRecord(files.log, { n, event });
    host && send(host.socket, { frame: Frame.Record, n, event });
    if (event.kind === AgentEventKind.Permission) {
      asking.add(event.id);
      breathe();
    }

    if (event.kind === AgentEventKind.Done || event.kind === AgentEventKind.Failed) {
      asking.clear();
      unseenEnd = host === null;
      saveMeta({ phase: RunPhase.Idle, endedAt: now() });
      rest();
    }
  };

  const metered = {
    onQuota: (quota: AgentQuota) => void (host && send(host.socket, { frame: Frame.Quota, quota })),
    onCost: (cost: CostReading) => {
      spent = cost;
      host && send(host.socket, { frame: Frame.Cost, cost });
    },
    onTokens: (turn: TurnUsage) => {
      answered = [...answered, turn].slice(-ANSWERS_KEPT);
      host && send(host.socket, { frame: Frame.Tokens, turn });
    }
  };

  const viaHost = (call: FileCall, path: string, extra: { from?: number; count?: number; content?: string }): Promise<string> =>
    new Promise((resolve, reject) => {
      const request = { call, path, ...extra, resolve, reject };
      if (!host?.relay) {
        void answerDirect(request);
        return;
      }

      const id = ++asked;
      waiting.set(id, request);
      send(host.socket, { frame: Frame.File, id, call, path, ...extra });
    });

  const answerDirect = async (request: Waiting) => {
    try {
      const done = request.call === FileCall.Read ? await direct.read(request.path, request.from, request.count) : await direct.write(request.path, request.content ?? '').then(() => '');
      request.resolve(done);
    } catch (error) {
      request.reject(error instanceof Error ? error : new Error(String(error)));
    }
  };

  const relayed: AgentFiles = {
    read: (path, from, count) => viaHost(FileCall.Read, path, { from, count }),
    write: async (path, content) => void (await viaHost(FileCall.Write, path, { content }))
  };

  const lost = (socket: Socket, then: Then = Then.Rest) => {
    sockets.delete(socket);
    if (host?.socket !== socket) {
      return;
    }

    host = null;
    [...waiting.values()].forEach((request) => void answerDirect(request));
    waiting.clear();
    then === Then.Rest && rest();
  };

  async function shutdown(exit: Exit) {
    if (finishing) {
      return;
    }

    finishing = true;
    awake?.release();
    unrest();
    session?.stop();
    [...waiting.values()].forEach((request) => request.reject(new Error('the run was stopped')));
    server.close();
    sockets.forEach((socket) => socket.destroy());
    rmSync(files.socket, { force: true });
    exit === Exit.Lingered ? saveMeta({}) : eraseRun(files);
    settle(exit);
  }

  const opened = open(spec.launch, { chat: spec.chat, from: 0, cwd: spec.cwd, resume: spec.resume, fork: spec.fork, preferred: spec.preferred, mcp: spec.mcp, directories: spec.directories, denied: spec.denied, files: relayed, policy: () => policy, emit: logged, ...metered }).then(
    (agent) => {
      session = agent;
      saveMeta({ phase: RunPhase.Idle, sessionId: agent.id });

      return agent;
    },
    (error: unknown) => new Error(messageOf(error))
  );

  const attach = async (socket: Socket, command: Extract<Command, { op: Op.Attach }>) => {
    const ready = await opened;
    if (ready instanceof Error) {
      send(socket, { frame: Frame.Failed, reason: ready.message });
      void shutdown(Exit.Failed);
      return;
    }

    if (socket.destroyed) {
      rest();
      return;
    }

    if (host) {
      const previous = host.socket;
      lost(previous, Then.Replaced);
      previous.destroy();
    }

    policy = command.policy;
    eventsOf(readRecords(files.log, command.from)).forEach(({ n, event }) => send(socket, { frame: Frame.Record, n, event }));
    host = { socket, relay: command.relay };
    unseenEnd = false;
    unrest();
    send(socket, { frame: Frame.Hello, pid: process.pid, id: ready.id, resumed: ready.resumed, images: ready.images, steers: ready.steer !== undefined, limits: ready.quota !== undefined, working: meta.phase === RunPhase.Working, last });
    spent && send(socket, { frame: Frame.Cost, cost: spent });
    answered.forEach((turn) => send(socket, { frame: Frame.Tokens, turn }));
  };

  const reply = (socket: Socket, rid: number, work: Promise<unknown>) =>
    work.then(
      () => send(socket, { frame: Frame.Reply, rid }),
      (error: unknown) => send(socket, { frame: Frame.Reply, rid, error: messageOf(error) })
    );

  const handlers: { [K in Op]: (socket: Socket, command: Extract<Command, { op: K }>) => unknown } = {
    [Op.Attach]: (socket, command) => attach(socket, command),
    [Op.Send]: (socket, command) => {
      policy = command.policy;
      tookTurn = true;
      unrest();
      saveMeta({ phase: RunPhase.Working, endedAt: null });

      return reply(socket, command.rid, session!.send(command.prompt, command.images));
    },
    [Op.Cancel]: (socket, command) => reply(socket, command.rid, session!.cancel()),
    [Op.Steer]: (socket, command) => void session!.steer?.(command.prompt, command.images).then(
      (injected) => send(socket, { frame: Frame.Reply, rid: command.rid, injected }),
      (error: unknown) => send(socket, { frame: Frame.Reply, rid: command.rid, error: messageOf(error) })
    ),
    [Op.Answer]: (_socket, command) => {
      appendRecord(files.log, { n: ++last, answered: command.id });
      asking.delete(command.id);
      breathe();
      session!.answer(command.id, command.optionId);
    },
    [Op.Mode]: (socket, command) => reply(socket, command.rid, session!.setMode(command.id)),
    [Op.Config]: (socket, command) => reply(socket, command.rid, session!.setConfig(command.id, command.value)),
    [Op.Policy]: (_socket, command) => void (policy = command.policy),
    [Op.Quota]: (socket, command) => void session!.quota?.().then(
      (quota) => send(socket, { frame: Frame.Reply, rid: command.rid, quota }),
      (error: unknown) => send(socket, { frame: Frame.Reply, rid: command.rid, error: messageOf(error), code: (error as { code?: number }).code })
    ),
    [Op.Detach]: (socket) => lost(socket),
    [Op.Stop]: () => shutdown(Exit.Stopped),
    [Op.FileResult]: (_socket, command) => {
      const request = waiting.get(command.id);
      waiting.delete(command.id);
      command.error === undefined ? request?.resolve(command.content ?? '') : request?.reject(new Error(command.error));
    }
  };

  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => lost(socket));
    socket.on('error', () => undefined);
    lines(socket, (value) => {
      const command = value as Command;
      const handler = handlers[command.op] as (socket: Socket, command: Command) => unknown;
      void (async () => handler(socket, command))().catch(() => undefined);
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(files.socket, () => resolve());
  });

  process.platform !== 'win32' && chmodSync(files.socket, SOCKET_MODE);
  saveMeta({});

  return { closed, stop: () => shutdown(Exit.Stopped) };
};
