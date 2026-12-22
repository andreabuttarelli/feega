import type { WakePorts } from '../wake/wake';
import type { ProposalRequest } from '../signals/gate';
import { dispatcher } from './dispatch';
import type { Offer } from '../ask-first/starters';
import { Stance, TriggerKind, type Routine, type RoutineEvent } from './routine';
import { runRoutine, stanceOf } from './run';
import { loadHooks, type Hook } from './hooks';
import { appendRun, loadNext, loadProblems, loadRoutines, loadRuns, saveNext, saveRoutine, usedToday, type Run } from './store';
import { tick } from './ticker';

export const TICK_MS = 30_000;

const HISTORY_SHOWN = 20;

export type RoutineView = { routine: Routine; next: number | null; runsToday: number; hook: Hook | null; history: Run[]; running: boolean };

export type RoutineHostDeps = { root: () => string; wake: () => WakePorts; ask: (offer: Offer) => Promise<unknown>; now?: () => number; changed?: () => void };

export function routineHost({ root, wake, ask, now = Date.now, changed = () => undefined }: RoutineHostDeps) {
  const working = new Set<string>();
  const marks = {
    began: (id: string) => void (working.add(id), changed()),
    ended: (id: string) => working.delete(id) && changed()
  };
  const runWith = (routine: Routine, event: RoutineEvent, stance: Stance) => runRoutine({ wake: wake(), ask, now, runs: { load: (id) => loadRuns(root(), id), append: (id, one) => appendRun(root(), id, one) }, working: marks }, routine, event, stance);
  const run = (routine: Routine, event: RoutineEvent) => runWith(routine, event, stanceOf(routine, event));
  const dispatch = dispatcher({ load: () => loadRoutines(root()), now, run });
  let ticking = false;

  async function tickOnce(): Promise<void> {
    if (ticking) {
      return;
    }
    ticking = true;
    try {
      const routines = await loadRoutines(root());
      const kept = await loadNext(root());
      const planned = tick(kept, routines.flatMap((r) => (r.trigger.kind === TriggerKind.Cron ? [{ id: r.id, enabled: r.enabled, schedule: r.trigger.schedule }] : [])), now());
      if (JSON.stringify(kept) !== JSON.stringify(planned.next) && Object.keys({ ...kept, ...planned.next }).length > 0) {
        await saveNext(root(), planned.next);
      }
      for (const id of planned.fire) {
        await dispatch.event({ kind: TriggerKind.Cron, routineId: id, at: now() });
      }
      await dispatch.retry();
    } finally {
      ticking = false;
    }
  }

  return {
    event: (event: RoutineEvent) => dispatch.event(event),

    signals: (requests: ProposalRequest[]) => dispatch.signals(requests),

    tick: tickOnce,

    start(): () => void {
      void tickOnce().catch(() => undefined);
      const timer = setInterval(() => void tickOnce().catch(() => undefined), TICK_MS);
      timer.unref();

      return () => clearInterval(timer);
    },

    async list(): Promise<RoutineView[]> {
      const next = await loadNext(root());
      const hooks = await loadHooks(root());

      return Promise.all(
        (await loadRoutines(root())).map(async (routine) => {
          const runs = await loadRuns(root(), routine.id);

          return { routine, next: next[routine.id] ?? null, runsToday: usedToday(runs, now()).runs, hook: hooks[routine.id] ?? null, history: runs.slice(-HISTORY_SHOWN).reverse(), running: working.has(routine.id) };
        })
      );
    },

    running: (): string[] => [...working],

    problems: () => loadProblems(root()),

    async runNow(id: string): Promise<Run | null> {
      const routine = (await loadRoutines(root())).find((one) => one.id === id);

      return routine ? run(routine, { kind: TriggerKind.Manual, routineId: id, at: now() }) : null;
    },

    async tryOut(id: string): Promise<Run | null> {
      const routine = (await loadRoutines(root())).find((one) => one.id === id);

      return routine ? runWith(routine, { kind: TriggerKind.Manual, routineId: id, at: now() }, Stance.Ask) : null;
    },

    async approved(id: string, event: RoutineEvent): Promise<Run | null> {
      const routine = (await loadRoutines(root())).find((one) => one.id === id);

      return routine ? runWith(routine, event, Stance.Direct) : null;
    },

    async setEnabled(id: string, enabled: boolean): Promise<boolean> {
      const routine = (await loadRoutines(root())).find((one) => one.id === id);
      if (!routine) {
        return false;
      }
      await saveRoutine(root(), { ...routine, enabled });

      return true;
    }
  };
}

export type RoutineHost = ReturnType<typeof routineHost>;
