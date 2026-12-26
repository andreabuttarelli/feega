import type { BringAsk, Brought } from '../bring';
import type { Agents, BuildLine, BuildPlan, BuildResult, Builder, DetectedAgent, Look, LookMaker, LookRequest, MakerEvent } from '../../../../../packages/home-ui/src/new-project/model';

export type NewProjectPush = { id: number; event: MakerEvent | { kind: 'line'; line: BuildLine } | { kind: 'end' } };

export type HostBridge = {
  agents: () => Promise<DetectedAgent[]>;
  make: (id: number, request: LookRequest, round: number, slots: number[]) => Promise<void>;
  change: (id: number, look: Look, words: string, slot: number) => Promise<void>;
  build: (id: number, plan: BuildPlan | BringAsk) => Promise<BuildResult | Brought>;
  cancel: (id: number) => Promise<void>;
  onEvent: (listener: (message: NewProjectPush) => void) => void;
};

type Listener = (event: NewProjectPush['event']) => void;

export type Bringer = { bring: (ask: BringAsk, onLine: (line: string) => void, signal: AbortSignal) => Promise<Brought> };

type Ports = { maker: LookMaker; builder: Builder; agents: Agents; bringer: Bringer };

const wired = new WeakMap<HostBridge, Ports>();

export function hostPorts(bridge: HostBridge): Ports {
  const known = wired.get(bridge) ?? wire(bridge);
  wired.set(bridge, known);

  return known;
}

function wire(bridge: HostBridge): Ports {
  const listeners = new Map<number, Listener>();
  let next = 0;

  const ends = new Map<number, () => void>();

  bridge.onEvent(({ id, event }) => (event.kind === 'end' ? ends.get(id)?.() : listeners.get(id)?.(event)));

  const call = async <T>(signal: AbortSignal, listener: Listener, run: (id: number) => Promise<T>): Promise<T> => {
    next += 1;
    const id = next;
    const cancel = () => void bridge.cancel(id);
    listeners.set(id, listener);
    signal.addEventListener('abort', cancel);

    const ended = new Promise<void>((resolve) => ends.set(id, resolve));

    try {
      const result = await run(id);
      await ended;

      return result;
    } finally {
      signal.removeEventListener('abort', cancel);
      listeners.delete(id);
      ends.delete(id);
    }
  };

  const heard = (onEvent: (event: MakerEvent) => void): Listener => (event) => event.kind !== 'line' && event.kind !== 'end' && onEvent(event);

  const lines = (onLine: (line: BuildLine) => void): Listener => (event) => event.kind === 'line' && onLine(event.line);

  return {
    agents: { installed: () => bridge.agents() },
    maker: {
      make: (request, round, slots, onEvent, signal) => call(signal, heard(onEvent), (id) => bridge.make(id, request, round, slots)),
      change: (look, words, slot, onEvent, signal) => call(signal, heard(onEvent), (id) => bridge.change(id, look, words, slot))
    },
    builder: { build: (plan, onLine, signal) => call(signal, lines(onLine), (id) => bridge.build(id, plan) as Promise<BuildResult>) },
    bringer: { bring: (ask, onLine, signal) => call(signal, lines((line) => onLine(line.detail)), (id) => bridge.build(id, ask) as Promise<Brought>) }
  };
}
