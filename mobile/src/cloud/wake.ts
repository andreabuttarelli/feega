import { Result, type Outcome } from './open';
import type { Transport } from '../transport/types';

export type Waiting = { mid: string; text: string; chat: string | null; at: number };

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
  pause?: (ms: number) => Promise<unknown>;
};

const RETRY_LINE = 'Could not send yet. Try again.';
const HIDDEN_WORDS = /machine|session|sandbox|server|computer/i;
const KNOCKS = 15;
const KNOCK_AGAIN_MS = 2000;

const realPause = (ms: number): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, ms));
export const CLOUD_AGENT = 'feega';
const EMPTY: Wake = { waiting: [], phase: Phase.Idle, line: '' };

export const startInCloud = (transport: Pick<Transport, 'start'>, text: string, mid: string): Promise<string> => transport.start(text, { provider: CLOUD_AGENT }, { context: null, files: [], mid });

const plain = (line: string): string => (!line || HIDDEN_WORDS.test(line) ? RETRY_LINE : line);

export function wakeOf({ store, open, enter, deliver, pause = realPause }: WakePorts) {
  let all: Record<string, Wake> = {};
  let loading: Promise<void> | null = null;
  const running = new Map<string, Promise<void>>();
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

  const flush = async (project: string): Promise<void> => {
    set(project, { phase: Phase.Waking, line: '', result: undefined });
    const outcome = await open(project);
    if (outcome.result !== Result.Ready) {
      set(project, { phase: Phase.Refused, line: outcome.result === Result.NeedsPlan ? '' : plain(outcome.line), result: outcome.result });

      return;
    }

    await knock(project);
    for (let next = of(project).waiting[0]; next; next = of(project).waiting[0]) {
      const chat = await deliver(project, { ...next, chat: next.chat ?? made.get(project) ?? null });
      next.chat ?? made.set(project, chat);
      set(project, { waiting: of(project).waiting.slice(1) });
      await save();
    }

    set(project, { phase: Phase.Idle });
  };

  const run = (project: string): Promise<void> => {
    const current =
      running.get(project) ??
      flush(project)
        .catch((error) => set(project, { phase: Phase.Refused, line: plain(String((error as Error).message ?? '')), result: Result.Failed }))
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
    async send(project: string, message: Waiting): Promise<void> {
      await load();
      set(project, { waiting: [...of(project).waiting, message] });
      await save();
      await run(project);
    },
    async retry(project: string): Promise<void> {
      await load();
      of(project).waiting.length > 0 && (await run(project));
    }
  };
}
