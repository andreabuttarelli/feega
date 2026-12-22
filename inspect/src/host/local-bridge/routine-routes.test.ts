import { describe, expect, it } from 'vitest';
import { Outcome } from '../routines/outcome';
import { TriggerKind } from '../routines/routine';
import { routineRoutes } from './routine-routes';

const asked = { at: '2026-12-22T10:00:00.000Z', trigger: TriggerKind.Manual, digest: 'd', agent: 'designer', outcome: Outcome.Asked, proposals: [] };

describe('the routines route', () => {
  it('asks the routine and answers with what happened', async () => {
    const route = routineRoutes({ tryOut: async (id) => (id === 'weekly' ? asked : null) })['/routines/try'];

    expect(await route(new URLSearchParams(), { id: 'weekly' })).toEqual({ ok: true, outcome: Outcome.Asked, note: undefined });
    expect(await route(new URLSearchParams(), { id: 'nope' })).toEqual({ ok: false, error: 'No routine has that id.' });
    expect(await route(new URLSearchParams(), {})).toEqual({ ok: false, error: 'Trying a routine needs its id.' });
  });
});
