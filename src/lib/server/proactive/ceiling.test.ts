import { describe, expect, it } from 'vitest';
import { Reserve, type Ledger } from '$lib/server/ai-credits/ledger';
import { cappedLedger, runLedger } from './capped-ledger';
import { readableApps } from './readable';
import { memoryStore } from './memory-store';
import { RULES, runCredits } from './rules';
import { RunKind, RunState, type Run } from './store';
import { limitsOf } from './tick';

const NOON = Date.parse('2026-12-10T11:00:00Z');
const NEXT_MONTH = Date.parse('2027-01-01T09:00:00Z');
const MILLI = 1000;

async function world() {
  const store = memoryStore();
  let made = 0;
  const waiting = async (projectId: string): Promise<Run> => (await store.addRun({ projectId, orgId: 'org', key: `k${++made}`, kind: RunKind.Work, state: RunState.Waiting, agent: 'a', wokeBy: 'x', routineId: null, content: '', line: '', createdAt: NOON }))!;
  const spend = async (projectId: string, credits: number, at = NOON) => {
    const run = await waiting(projectId);
    await store.move(run.id, RunState.Waiting, { state: RunState.Done, startedAt: at, finishedAt: at, charged: credits * MILLI });
  };
  const claim = async (projectId: string, at = NOON) => store.claimRun(await waiting(projectId), at, limitsOf(RULES.runsPerProjectDay, at));

  return { store, waiting, spend, claim };
}

describe('the monthly ceiling', () => {
  it('refuses a run whose worst case does not fit in the project month', async () => {
    const w = await world();
    await w.spend('p1', RULES.creditsPerProjectMonth - runCredits + 1, NOON - 5 * 86_400_000);

    expect(await w.claim('p1')).toBe(false);
    expect(await w.claim('p2')).toBe(true);
  });

  it('opens again the next month', async () => {
    const w = await world();
    await w.spend('p1', RULES.creditsPerProjectMonth);

    expect(await w.claim('p1', NEXT_MONTH)).toBe(true);
  });

  it('holds the whole team under its own ceiling, also for two runs at once', async () => {
    const w = await world();
    for (const projectId of ['a', 'b', 'c']) {
      await w.spend(projectId, (RULES.creditsPerTeamMonth - runCredits) / 3, NOON - 5 * 86_400_000);
    }

    const claimed = await Promise.all([w.claim('p1'), w.claim('p2')]);

    expect(claimed.filter(Boolean)).toHaveLength(1);
  });

  it('counts what was really charged once a run is settled', async () => {
    const w = await world();
    for (let at = 0; at < 20; at++) {
      await w.spend('p1', 1, NOON - 5 * 86_400_000);
    }

    expect(await w.claim('p1')).toBe(true);
  });
});

const ledger = (): Ledger => ({ reserve: async () => Reserve.Ok, settle: async () => 0, release: async () => undefined, markForwarded: async () => undefined, progress: async () => undefined }) as unknown as Ledger;

const hold = (requestId: string, credits: number) => ({ orgId: 'org', userId: null, requestId, model: 'm', credits, limits: { orgMinute: 1, orgDay: 1, userMinute: 1, userDay: 1 } });

describe('the AI requests of a run', () => {
  it('are refused past the reserve of the run, also when two ask at once', async () => {
    const w = await world();
    const run = await w.waiting('p1');
    const capped = cappedLedger(ledger(), w.store, run.id);
    const half = RULES.aiCreditsPerRun / 2 + 1;

    const asked = await Promise.all([capped.reserve(hold('r1', half)), capped.reserve(hold('r2', half))]);

    expect(asked.sort()).toEqual([Reserve.Insufficient, Reserve.Ok]);
  });

  it('count what was really charged, which frees room', async () => {
    const w = await world();
    const run = await w.waiting('p1');
    const capped = cappedLedger(ledger(), w.store, run.id);
    await capped.reserve(hold('r1', RULES.aiCreditsPerRun));

    await capped.settle('r1', 2 * MILLI);

    expect(await capped.reserve(hold('r2', RULES.aiCreditsPerRun - 2))).toBe(Reserve.Ok);
    expect((await w.store.run(run.id))!.aiSpent).toBe(2 * MILLI);
  });
});

describe('whose AI requests are capped', () => {
  it('is never a person, also while a run is open', async () => {
    const w = await world();
    const run = await w.waiting('p1');
    await w.store.move(run.id, RunState.Waiting, { state: RunState.Running });
    const own = ledger();

    expect(await runLedger(own, w.store, 'p1', null)).toBe(own);
  });

  it('is a request marked with the open run of the project', async () => {
    const w = await world();
    const run = await w.waiting('p1');
    await w.store.move(run.id, RunState.Waiting, { state: RunState.Running });

    const capped = await runLedger(ledger(), w.store, 'p1', run.id);

    expect(await capped.reserve(hold('r1', RULES.aiCreditsPerRun + 1))).toBe(Reserve.Insufficient);
  });

  it.each([['of a run that ended or never was', 'run99', 'p1'], ['of another project', 'run1', 'p2']])('refuses a mark %s', async (_what, mark, projectId) => {
    const w = await world();
    const run = await w.waiting('p1');
    await w.store.move(run.id, RunState.Waiting, { state: RunState.Running });

    const capped = await runLedger(ledger(), w.store, projectId, mark);

    expect(await capped.reserve(hold('r1', 1))).toBe(Reserve.Insufficient);
  });
});

describe('a machine reading a connected app', () => {
  const project = { orgId: 'org', projectId: 'p1', userId: 'ada', followed: ['zorblax'] };

  it('may, only while a run of its project is open', async () => {
    const w = await world();
    const run = await w.waiting('p1');
    const store = { ...w.store, project: async () => project as never };

    expect(await readableApps(store, 'p1')).toBeNull();
    await w.store.move(run.id, RunState.Waiting, { state: RunState.Running });
    expect(await readableApps(store, 'p1')).toEqual(['zorblax']);
  });
});
