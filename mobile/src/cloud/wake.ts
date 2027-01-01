import { Result, type Outcome } from './open';
import type { Transport } from '../transport/types';

export type Waiting = { mid: string; text: string; chat: string | null; at: number; reply?: string; agent?: string };

export type WakeStore = { load: () => Promise<string | null>; save: (text: string) => Promise<unknown> };

export enum Phase {
  Idle = 'idle',
  Waking = 'waking',
  Refused = 'refused'
}

export type Wake = { waiting: Waiting[]; phase: Phase; line: string; result?: Result };

export type WakePorts = {
  store: WakeStore;
  open: (project: string) => Promise<Outcome>;
  enter: (project: string) => Promise<void>;
  deliver: (project: string, message: Waiting) => Promise<string>;
  adopt?: (project: string, messages: Waiting[]) => Promise<string>;
  pause?: (ms: number) => Promise<unknown>;
};

const RETRY_LINE = 'Could not send yet. Try again.';
const HIDDEN_WORDS = /machine|session|sandbox|server|computer/i;
const KNOCKS = 15;
const KNOCK_AGAIN_MS = 2000;

const realPause = (ms: number): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, ms));
export const CLOUD_AGENT = 'feega';
const EMPTY: Wake = { waiting: [], phase: Phase.Idle, line: '' };

export const startInCloud = (transport: Pick<Transport, 'start'>, text: string, mid: string, agent: string = CLOUD_AGENT): Promise<string> => transport.start(text, { provider: agent }, { context: null, files: [], mid });

export const queuedAgent = (waiting: Waiting[], message: Waiting): string => {
  if (message.chat !== null) {
    return message.agent ?? CLOUD_AGENT;
  }

  const first = waiting.find((one) => one.chat === null);

  return first ? (first.agent ?? CLOUD_AGENT) : (message.agent ?? CLOUD_AGENT);
};

const plain = (line: string): string => (!line || HIDDEN_WORDS.test(line) ? RETRY_LINE : line);

const leadingReplied = (list: Waiting[]): Waiting[] => {
  const group: Waiting[] = [];

  for (const one of list) {
    if (one.reply === undefined || one.chat !== null || (one.agent ?? CLOUD_AGENT) !== CLOUD_AGENT) {
      break;
    }

    group.push(one);
  }

  return group;
};

const leadingPending = (list: Waiting[], answering: Map<string, Promise<void>>): Promise<void> | undefined => {
  for (const one of list) {
    if (one.chat !== null) {
      return undefined;
    }

    const pending = answering.get(one.mid);
    if (pending) {
      return pending;
    }

    if (one.reply === undefined) {
      return undefined;
    }
  }

  return undefined;
};

export function wakeOf({ store, open, enter, deliver, adopt, pause = realPause }: WakePorts) {
  let all: Record<string, Wake> = {};
  let loading: Promise<void> | null = null;
  const running = new Map<string, Promise<void>>();
  const answering = new Map<string, Promise<void>>();
  const made = new Map<string, string>();
  const listeners = new Set<() => void>();

  const of = (project: string): Wake => all[project] ?? EMPTY;

  const set = (project: string, next: Partial<Wake>): void => {
    all = { ...all, [project]: { ...of(project), ...next } };
    listeners.forEach((listener) => listener());
  };

  const save = (): Promise<unknown> => store.save(JSON.stringify(Object.fromEntries(Object.entries(all).map(([project, wake]) => [project, wake.waiting])))).catch(() => undefined);

  const load = (): Promise<void> => {
    loading ??= store.load().then(
      (text) => Object.entries(text ? (JSON.parse(text) as Record<string, Waiting[]>) : {}).forEach(([project, waiting]) => set(project, { waiting: [...waiting, ...of(project).waiting] })),
      () => undefined
    );

    return loading;
  };

  const track = (project: string, mid: string, answer: Promise<string | null>): void => {
    const done = answer
      .then(
        async (text) => {
          if (text === null) {
            return;
          }

          const current = of(project).waiting;
          if (!current.some((one) => one.mid === mid)) {
            return;
          }

          set(project, { waiting: current.map((one) => (one.mid === mid ? { ...one, reply: text } : one)) });
          await save();
        },
        () => undefined
      )
      .finally(() => answering.delete(mid));
    answering.set(mid, done);
  };

  const knock = async (project: string): Promise<void> => {
    for (let left = KNOCKS; ; left--) {
      try {
        return await enter(project);
      } catch (error) {
        if (left <= 1) {
          throw error;
        }

        await pause(KNOCK_AGAIN_MS);
      }
    }
  };

  const fail = (project: string, line: string, result: Result): void => {
    if (of(project).waiting.length === 0) {
      set(project, { phase: Phase.Idle, line: '', result: undefined });

      return;
    }

    set(project, { phase: Phase.Refused, line, result });
  };

  const flush = async (project: string): Promise<void> => {
    const quiet = of(project).waiting.length === 0;
    set(project, { phase: quiet ? Phase.Idle : Phase.Waking, line: '', result: undefined });
    const outcome = await open(project);
    if (outcome.result !== Result.Ready) {
      fail(project, outcome.result === Result.NeedsPlan ? '' : plain(outcome.line), outcome.result);

      return;
    }

    await knock(project);
    while (of(project).waiting.length > 0) {
      const head = of(project).waiting[0];
      const pending = answering.get(head.mid);
      if (pending) {
        await pending;
        continue;
      }

      if (adopt && (head.agent ?? CLOUD_AGENT) === CLOUD_AGENT && !made.get(project) && head.chat === null && head.reply !== undefined) {
        const nextPending = leadingPending(of(project).waiting, answering);
        if (nextPending) {
          await nextPending;
          continue;
        }

        const group = leadingReplied(of(project).waiting);
        const chat = await adopt(project, group);
        made.set(project, chat);
        set(project, { waiting: of(project).waiting.slice(group.length) });
        await save();
        continue;
      }

      const chat = await deliver(project, { ...head, chat: head.chat ?? made.get(project) ?? null });
      head.chat ?? made.set(project, chat);
      set(project, { waiting: of(project).waiting.slice(1) });
      await save();
    }

    set(project, { phase: Phase.Idle });
  };

  const run = (project: string): Promise<void> => {
    const current =
      running.get(project) ??
      flush(project)
        .catch((error) => fail(project, plain(String((error as Error).message ?? '')), Result.Failed))
        .finally(() => running.delete(project));
    running.set(project, current);

    return current;
  };

  return {
    of,
    load,
    sentAs: (project: string): string | undefined => made.get(project),
    settle(project: string): void {
      const chat = made.get(project);
      if (!chat) {
        return;
      }

      made.delete(project);
      set(project, { waiting: of(project).waiting.map((one) => ({ ...one, chat: one.chat ?? chat })) });
    },
    watch: (listener: () => void): (() => void) => (listeners.add(listener), () => void listeners.delete(listener)),
    async warm(project: string): Promise<void> {
      await load();
      await run(project);
    },
    async send(project: string, message: Waiting, answer?: Promise<string | null>): Promise<void> {
      await load();
      const queued = message.chat === null ? { ...message, agent: queuedAgent(of(project).waiting, message) } : message;
      set(project, { waiting: [...of(project).waiting, queued], ...(running.has(project) && { phase: Phase.Waking }) });
      if (answer) {
        track(project, queued.mid, answer);
      }
      await save();
      await run(project);
      if (of(project).phase === Phase.Idle && of(project).waiting.length > 0) {
        await run(project);
      }
    },
    async retry(project: string): Promise<void> {
      await load();
      if (of(project).waiting.length > 0) {
        await run(project);
      }
    }
  };
}

export const startsIn = (wake: Pick<ReturnType<typeof wakeOf>, 'of' | 'sentAs'>, project: string): boolean => wake.sentAs(project) !== undefined || wake.of(project).waiting.some((one) => one.chat === null);
