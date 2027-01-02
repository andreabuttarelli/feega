import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { connect, type Socket } from 'node:net';
import type { AgentQuota } from '../../usage/quota';
import { AGENT_NOT_STARTED, AGENT_UNREACHABLE, AgentEventKind, INTERRUPTED_LINE, type AgentDeps, type AgentSession, type Launch, type OpenAgent, type Picture } from '../../ai/agent-session';
import { filesOf, type RunFiles } from './run-files';
import { eventsOf, readRecords, type LoggedEvent } from './run-log';
import { readMeta } from './run-meta';
import { eraseRun, standingOf, Standing, sweepRuns, type Survey } from './stale';
import { FileCall, Frame, Op, lines, send, type Command, type Hello, type Message, type SupervisorSpec } from './wire';

const RETRY_MS = 50;
const DIR_MODE = 0o700;
const ATTACH_TRIES = 3;
const GONE_WAIT_MS = 3000;

export type DetachedPorts = {
  dir: string;
  now: () => number;
  readyMs: number;
  stopWaitMs: number;
  alive: (pid: number) => boolean;
  kill: (pid: number) => void;
  spawn: (files: RunFiles) => void;
  keepAwake?: () => boolean;
};

export type DetachedRuns = {
  open: OpenAgent;
  survey: () => Survey;
  collect: (chat: string, from: number) => LoggedEvent[];
  stop: (chat: string) => Promise<void>;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const connected = (path: string): Promise<Socket | null> =>
  new Promise((resolve) => {
    const socket = connect(path);
    socket.once('connect', () => resolve(socket));
    socket.once('error', () => resolve(null));
  });

const forgotten = (path: string) => {
  try {
    rmSync(path, { force: true });
  } catch {
    return;
  }
};

class Dropped extends Error {}

type Answer = { error: string | null; injected: boolean; code?: number; quota?: AgentQuota | null };

type Pending = Map<number, (answer: Answer) => void>;

export const detachedRuns = (ports: DetachedPorts): DetachedRuns => {
  const reach = async (files: RunFiles, within: number): Promise<Socket | null> => {
    const until = ports.now() + within;
    for (let socket = await connected(files.socket); ; socket = await connected(files.socket)) {
      if (socket || ports.now() >= until) {
        return socket;
      }
      await sleep(RETRY_MS);
    }
  };

  const specOf = (launch: Launch, deps: AgentDeps): SupervisorSpec => ({ chat: deps.chat, launch, cwd: deps.cwd, resume: deps.resume, fork: deps.fork, preferred: deps.preferred, mcp: deps.mcp, directories: deps.directories, denied: deps.denied, policy: deps.policy(), keepAwake: ports.keepAwake?.() ?? true });

  const standing = (files: RunFiles): Standing | null => {
    const meta = readMeta(files.meta);

    return meta ? standingOf(meta, files, { alive: ports.alive, now: ports.now }) : null;
  };

  const collect = (chat: string, from: number): LoggedEvent[] => {
    const files = filesOf(ports.dir, chat);
    const found = standing(files);
    if (found === Standing.Live) {
      return [];
    }

    const events = found === Standing.Finished ? eventsOf(readRecords(files.log, from)) : [];
    eraseRun(files);

    return events;
  };

  const running = (files: RunFiles): boolean => standing(files) === Standing.Live;

  const started = async (files: RunFiles, launch: Launch, deps: AgentDeps): Promise<{ socket: Socket | null; from: number }> => {
    if (running(files)) {
      const socket = await reach(files, ports.readyMs);
      if (socket) {
        return { socket, from: deps.from };
      }

      eraseRun(files);
    }

    collect(deps.chat, deps.from).forEach(({ n, event }) => deps.emit(event, n));
    mkdirSync(files.dir, { recursive: true, mode: DIR_MODE });
    writeFileSync(files.spec, JSON.stringify(specOf(launch, deps)), { mode: 0o600 });
    ports.spawn(files);

    return { socket: await reach(files, ports.readyMs), from: 0 };
  };

  const opened = async (launch: Launch, deps: AgentDeps): Promise<AgentSession> => {
    const files = filesOf(ports.dir, deps.chat);
    deps.abort?.addEventListener('abort', () => void stop(deps.chat), { once: true });
    const { socket, from } = await started(files, launch, deps).catch(() => ({ socket: null, from: 0 }));
    if (!socket) {
      forgotten(files.spec);
      throw new Error(AGENT_NOT_STARTED);
    }

    return attach(socket, deps, from);
  };

  const untilGone = async (files: RunFiles) => {
    const until = ports.now() + GONE_WAIT_MS;
    while (running(files) && ports.now() < until) {
      await sleep(RETRY_MS);
    }
  };

  const open: OpenAgent = async (launch, deps) => {
    for (let left = ATTACH_TRIES; ; left--) {
      try {
        return await opened(launch, deps);
      } catch (error) {
        if (!(error instanceof Dropped) || left <= 1) {
          throw error;
        }

        await untilGone(filesOf(ports.dir, deps.chat));
      }
    }
  };

  const attach = (socket: Socket, deps: AgentDeps, from: number): Promise<AgentSession> =>
    new Promise((resolve, reject) => {
      let seen = from;
      let hello: Hello | null = null;
      let closing = false;
      let working = false;
      let counter = 0;
      const pending: Pending = new Map();

      const asked = (build: (rid: number) => Command): Promise<Answer> =>
        new Promise((done) => {
          const rid = ++counter;
          pending.set(rid, done);
          send(socket, build(rid));
        });

      const request = async (build: (rid: number) => Command): Promise<string | null> => (await asked(build)).error;

      const reported = async (work: Promise<string | null>) => {
        const error = await work;
        error !== null && deps.emit({ kind: AgentEventKind.Failed, reason: error });
      };

      const refused = async (work: Promise<string | null>) => {
        const error = await work;
        if (error !== null) {
          throw new Error(error);
        }
      };

      const quota = async (): Promise<AgentQuota | null> => {
        const answer = await asked((rid) => ({ op: Op.Quota, rid }));
        if (answer.error !== null) {
          throw Object.assign(new Error(answer.error), { code: answer.code });
        }

        return answer.quota ?? null;
      };

      const steer = async (prompt: string, images: Picture[] = []): Promise<boolean> => {
        const { error, injected } = await asked((rid) => ({ op: Op.Steer, rid, prompt, images }));

        return error === null && injected;
      };

      const served = async (frame: Extract<Message, { frame: Frame.File }>) => {
        try {
          const content = frame.call === FileCall.Read ? await deps.files.read(frame.path, frame.from, frame.count) : await deps.files.write(frame.path, frame.content ?? '').then(() => '');
          send(socket, { op: Op.FileResult, id: frame.id, content });
        } catch (error) {
          send(socket, { op: Op.FileResult, id: frame.id, error: messageOf(error) });
        }
      };

      const session = (ready: Hello): AgentSession => ({
        id: ready.id,
        resumed: ready.resumed,
        images: ready.images,
        working: ready.working,
        seen: () => seen,
        send: (prompt: string, images: Picture[] = []) => {
          working = true;

          return reported(request((rid) => ({ op: Op.Send, rid, prompt, images, policy: deps.policy() })));
        },
        cancel: () => reported(request((rid) => ({ op: Op.Cancel, rid }))),
        ...(ready.steers && { steer }),
        ...(ready.limits && { quota }),
        answer: (id, optionId) => send(socket, { op: Op.Answer, id, optionId }),
        setMode: (id) => reported(request((rid) => ({ op: Op.Mode, rid, id }))),
        setConfig: (id, value) => refused(request((rid) => ({ op: Op.Config, rid, id, value }))),
        close: () => {
          closing = true;
          send(socket, { op: Op.Detach });
          socket.end();
        },
        stop: () => {
          closing = true;
          send(socket, { op: Op.Stop });
          socket.end();
          void sleep(ports.stopWaitMs).then(() => ports.alive(ready.pid) && ports.kill(ready.pid));
        }
      });

      const heard: { [F in Frame]: (frame: Extract<Message, { frame: F }>) => void } = {
        [Frame.Hello]: (frame) => {
          hello = frame;
          working = frame.working;
          resolve(session(frame));
        },
        [Frame.Record]: (frame) => {
          seen = frame.n;
          working = working && frame.event.kind !== AgentEventKind.Done && frame.event.kind !== AgentEventKind.Failed;
          deps.emit(frame.event, frame.n);
        },
        [Frame.Reply]: (frame) => {
          pending.get(frame.rid)?.({ error: frame.error ?? null, injected: frame.injected === true, code: frame.code, quota: frame.quota });
          pending.delete(frame.rid);
        },
        [Frame.File]: (frame) => void served(frame),
        [Frame.Quota]: (frame) => deps.onQuota?.(frame.quota),
        [Frame.Cost]: (frame) => deps.onCost?.(frame.cost),
        [Frame.Tokens]: (frame) => deps.onTokens?.(frame.turn),
        [Frame.Failed]: (frame) => reject(new Error(frame.reason))
      };

      lines(socket, (value) => {
        const frame = value as Message;
        (heard[frame.frame] as (frame: Message) => void)(frame);
      });

      socket.on('error', () => undefined);
      socket.on('close', () => {
        if (closing) {
          return;
        }

        if (!hello) {
          reject(new Dropped(AGENT_UNREACHABLE));
        } else if (working) {
          deps.emit({ kind: AgentEventKind.Failed, reason: INTERRUPTED_LINE });
        } else {
          deps.lost?.();
        }

        pending.forEach((done) => done({ error: null, injected: false }));
        pending.clear();
      });

      send(socket, { op: Op.Attach, from, policy: deps.policy(), relay: true });
    });

  const stop = async (chat: string): Promise<void> => {
    const files = filesOf(ports.dir, chat);
    const socket = running(files) ? await connected(files.socket) : null;
    if (!socket) {
      eraseRun(files);
      return;
    }

    const gone = new Promise<void>((resolve) => socket.once('close', () => resolve()));
    send(socket, { op: Op.Stop });
    await Promise.race([gone, sleep(ports.stopWaitMs)]);
    socket.destroy();
    eraseRun(files);
  };

  return { open, collect, stop, survey: () => sweepRuns(ports.dir, { alive: ports.alive, now: ports.now }) };
};
