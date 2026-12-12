import type { Action, LivePersona, Result, Turn } from './types';
import { ActionKind } from './types';

export enum Next {
  NoRun = 'no-run',
  Waiting = 'waiting',
  Turn = 'turn',
  Finished = 'finished'
}

export type NextReply = { kind: Next.NoRun } | { kind: Next.Waiting } | { kind: Next.Turn; turn: Turn } | { kind: Next.Finished; results: Result[] };

export type ActReply = { ok: true } | { ok: false; error: string };

export type MailboxDeps = { send: (persona: string, action: Action) => void; waitMs: number };

const NOT_HANDED = 'No turn is waiting for that persona. Call feega_swarm_next and act on the turn it returns.';

type Run = { personas: LivePersona[]; pending: Map<string, Turn>; handed: Set<string>; results: Result[]; cursor: number };

export function mailbox({ send, waitMs }: MailboxDeps) {
  let run: Run | null = null;
  let wake: (() => void) | null = null;

  function take(): Turn | null {
    if (!run) {
      return null;
    }
    const { personas, pending, handed } = run;
    for (let i = 0; i < personas.length; i++) {
      const persona = personas[(run.cursor + i) % personas.length];
      const turn = pending.get(persona.id);
      if (turn && !handed.has(persona.id)) {
        run.cursor = (run.cursor + i + 1) % personas.length;
        handed.add(persona.id);

        return turn;
      }
    }

    return null;
  }

  const finished = (): boolean => run !== null && run.results.length === run.personas.length;

  const reply = (): NextReply | null => {
    if (!run) {
      return { kind: Next.NoRun };
    }
    const turn = take();
    if (turn) {
      return { kind: Next.Turn, turn };
    }

    return finished() ? { kind: Next.Finished, results: run.results } : null;
  };

  return {
    begin(personas: LivePersona[]) {
      run = { personas, pending: new Map(), handed: new Set(), results: [], cursor: 0 };
    },
    offer(turn: Turn) {
      run?.pending.set(turn.persona.id, turn);
      run?.handed.delete(turn.persona.id);
      wake?.();
    },
    async next(): Promise<NextReply> {
      const now = reply();
      if (now) {
        return now;
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, waitMs);
        wake = () => (clearTimeout(timer), resolve());
      });
      wake = null;

      return reply() ?? { kind: Next.Waiting };
    },
    act(persona: string, action: Action): ActReply {
      if (!run?.handed.has(persona) || !run.pending.has(persona)) {
        return { ok: false, error: NOT_HANDED };
      }
      if (action.kind !== ActionKind.Note) {
        run.pending.delete(persona);
        run.handed.delete(persona);
      }
      send(persona, action);

      return { ok: true };
    },
    finish(result: Result) {
      run?.results.push(result);
      run?.pending.delete(result.persona);
      wake?.();
    },
    stop() {
      run = null;
      wake?.();
    }
  };
}
