import type { ProposalRequest } from '../signals/gate';
import { TriggerKind, firing, type Routine, type RoutineEvent } from './routine';
import type { Run } from './store';

const MAX_ATTEMPTS = 20;

type Waiting = { routine: Routine; event: RoutineEvent; attempts: number };

export type DispatchDeps = {
  load: () => Promise<Routine[]>;
  run: (routine: Routine, event: RoutineEvent) => Promise<Run | null>;
  now: () => number;
};

export function dispatcher({ load, run, now }: DispatchDeps) {
  let waiting: Waiting[] = [];

  async function attempt(routine: Routine, event: RoutineEvent, attempts: number): Promise<void> {
    if ((await run(routine, event)) === null && attempts < MAX_ATTEMPTS) {
      waiting.push({ routine, event, attempts: attempts + 1 });
    }
  }

  return {
    async event(event: RoutineEvent): Promise<Routine[]> {
      const matched = firing(await load(), event);
      for (const routine of matched) {
        await attempt(routine, event, 0);
      }

      return matched;
    },

    async signals(requests: ProposalRequest[]): Promise<ProposalRequest[]> {
      const handled: ProposalRequest[] = [];
      for (const request of requests) {
        const matched = await this.event({ kind: TriggerKind.Signal, signal: request.signal, at: now() });
        matched.length > 0 && handled.push(request);
      }

      return handled;
    },

    async retry(): Promise<void> {
      const again = waiting;
      waiting = [];
      for (const { routine, event, attempts } of again) {
        await attempt(routine, event, attempts);
      }
    }
  };
}
