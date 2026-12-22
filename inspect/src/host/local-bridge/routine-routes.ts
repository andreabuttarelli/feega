import type { Run } from '../routines/store';

export type RoutineState = { tryOut: (id: string) => Promise<Run | null> };

const NO_ID = 'Trying a routine needs its id.';
const NO_SUCH = 'No routine has that id.';

type Body = { id?: unknown };

export const routineRoutes = (state: RoutineState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/routines/try': async (_query, raw) => {
    const { id } = (raw ?? {}) as Body;
    if (typeof id !== 'string' || !id) {
      return { ok: false, error: NO_ID };
    }
    const run = await state.tryOut(id);

    return run ? { ok: true, outcome: run.outcome, note: run.note } : { ok: false, error: NO_SUCH };
  }
});
