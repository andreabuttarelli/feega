import type { WakePorts } from '../wake/wake';
import type { ProposalRequest } from '../signals/gate';
import { dispatcher } from './dispatch';
import type { Offer } from '../ask-first/starters';
import { Stance, TriggerKind, type Routine, type RoutineEvent } from './routine';
import { runRoutine, stanceOf } from './run';
import { loadHooks, type Hook } from './hooks';
import { appendRun, loadNext, loadProblems, loadRoutines, loadRuns, loadZone, saveNext, saveRoutine, saveZone, usedToday, type Run } from './store';
import { tick, type Schedule } from './ticker';
import { isZone } from './zone';

export const TICK_MS = 30_000;

const HISTORY_SHOWN = 20;

export type RoutineView = { routine: Routine; next: number | null; runsToday: number; hook: Hook | null; history: Run[]; running: boolean };

export type RoutineHostDeps = { root: () => string; wake: (runId?: string) => WakePorts; ask: (offer: Offer) => Promise<unknown>; now?: () => number; changed?: () => void; elsewhere?: () => boolean };

const schedulesOf = (routines: Routine[]): Schedule[] => routines.flatMap((r) => (r.trigger.kind === TriggerKind.Cron ? [{ id: r.id, enabled: r.enabled, schedule: r.trigger.schedule }] : []));

export function routineHost({ root, wake, ask, now = Date.now, changed = () => undefined, elsewhere = () => false }: RoutineHostDeps) {
  const working = new Set<string>();
  const marks = {
    began: (id: string) => void (working.add(id), changed()),
    ended: (id: string) => working.delete(id) && changed()
  };
  const runWith = (routine: Routine, event: RoutineEvent, stance: Stance, runId?: string) => runRoutine({ wake: wake(runId), ask, now, runs: { load: (id) => loadRuns(root(), id), append: (id, one) => appendRun(root(), id, one) }, working: marks }, routine, event, stance);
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
      const planned = tick(kept, schedulesOf(routines), now(), await loadZone(root()));
      if (JSON.stringify(kept) !== JSON.stringify(planned.next) && Object.keys({ ...kept, ...planned.next }).length > 0) {
        await saveNext(root(), planned.next);
      }
      for (const id of elsewhere() ? [] : planned.fire) {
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

    async zoned(zone: string): Promise<void> {
      if (!isZone(zone) || (await loadZone(root())) !== null) {
        return;
      }
      await saveZone(root(), zone);
      const due = Object.entries(await loadNext(root())).filter(([, at]) => at <= now());
      await saveNext(root(), Object.fromEntries(due));
      await tickOnce();
    },

    start(): () => void {
      void tickOnce().catch(() => undefined);
      const timer = setInterval(() => void tickOnce().catch(() => undefined), TICK_MS);
      timer.unref();

      return () => clearInterval(timer);
    },

    async list(): Promise<RoutineView[]> {
      const routines = await loadRoutines(root());
      const { next } = tick(await loadNext(root()), schedulesOf(routines), now(), await loadZone(root()));
      const hooks = await loadHooks(root());

      return Promise.all(
        routines.map(async (routine) => {
          const runs = await loadRuns(root(), routine.id);

          return { routine, next: next[routine.id] ?? null, runsToday: usedToday(runs, now()).runs, hook: hooks[routine.id] ?? null, history: runs.slice(-HISTORY_SHOWN).reverse(), running: working.has(routine.id) };
        })
      );
    },

    running: (): string[] => [...working],

    problems: () => loadProblems(root()),

    async tryOut(id: string): Promise<Run | null> {
      const routine = (await loadRoutines(root())).find((one) => one.id === id);

      return routine ? runWith(routine, { kind: TriggerKind.Manual, routineId: id, at: now() }, Stance.Ask) : null;
    },

    async approved(id: string, event: RoutineEvent): Promise<Run | null> {
      const routine = (await loadRoutines(root())).find((one) => one.id === id);

      return routine ? runWith(routine, event, Stance.Direct) : null;
    },

    automatic: (routine: Routine, event: RoutineEvent, runId: string) => runWith(routine, event, Stance.Direct, runId),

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
