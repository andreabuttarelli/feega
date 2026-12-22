import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Offer } from '../ask-first/starters';
import type { Proposal } from '../proposals/proposal';
import { DEFAULTS } from '../wake/settings';
import type { Job, WakePorts } from '../wake/wake';
import { routineHost } from './host';
import { TriggerKind, type Routine } from './routine';
import { ROUTINES_DIR, Outcome, deleteRoutine, loadNext, loadRuns, saveRoutine } from './store';

const at = (d: number, h: number) => new Date(2026, 0, d, h, 0).getTime();

const daily: Routine = { id: 'daily', name: 'Daily', enabled: true, trigger: { kind: TriggerKind.Cron, schedule: '0 9 * * *' }, agent: 'growth', prompt: 'p', scope: ['/'], limits: { runsPerDay: 5, tokensPerDay: 1000 } };

function host(root: string, clock: { now: number }, extra: { work?: () => Promise<string>; changed?: () => void } = {}) {
  const offers: Offer[] = [];
  const jobs: Job[] = [];
  const wake = {
    project: 'app',
    lock: { take: async () => true, free: async () => undefined },
    server: { start: async () => () => undefined },
    variants: { create: async () => 'v1', changed: async () => true, discard: async () => undefined },
    tree: async () => 'clean',
    agent: { run: async (job: Job) => (jobs.push(job), extra.work ? extra.work() : 'Done.') },
    run: { set: async () => undefined },
    save: async (_proposal: Proposal) => undefined,
    now: () => new Date(clock.now).toISOString(),
    newId: () => 'p1',
    settings: { load: async () => DEFAULTS, save: async () => undefined }
  } as unknown as WakePorts;

  return { routines: routineHost({ root: () => root, wake: () => wake, ask: async (offer) => void offers.push(offer), now: () => clock.now, changed: extra.changed }), jobs, offers };
}

describe('routine host', () => {
  it('lists a routine file it cannot read, with the reason, next to the good ones', async () => {
    const root = mkdtempSync(join(tmpdir(), 'routines-'));
    await saveRoutine(root, daily);
    mkdirSync(join(root, ROUTINES_DIR), { recursive: true });
    writeFileSync(join(root, ROUTINES_DIR, 'broken.json'), JSON.stringify({ name: 'Broken', trigger: { kind: 'cron', schedule: 'soon' }, agent: 'growth', prompt: 'p' }));

    const { routines } = host(root, { now: at(5, 12) });

    expect((await routines.list()).map((one) => one.routine.id)).toEqual(['daily']);
    expect(await routines.problems()).toEqual([{ id: 'broken', problem: expect.stringMatching(/trigger/) }]);
  });

  it('writes nothing into a project that has no routines', async () => {
    const root = mkdtempSync(join(tmpdir(), 'routines-'));

    await host(root, { now: at(5, 12) }).routines.tick();

    expect(existsSync(join(root, ROUTINES_DIR))).toBe(false);
  });

  it('keeps next-run times across a restart and catches up once after downtime', async () => {
    const root = mkdtempSync(join(tmpdir(), 'routines-'));
    await saveRoutine(root, daily);
    const clock = { now: at(5, 12) };

    await host(root, clock).routines.tick();
    expect((await loadNext(root)).daily).toBe(at(6, 9));

    clock.now = at(9, 15);
    const restarted = host(root, clock);
    await restarted.routines.tick();
    await restarted.routines.tick();

    expect(restarted.offers).toHaveLength(1);
    expect(restarted.jobs).toEqual([]);
    expect((await loadNext(root)).daily).toBe(at(10, 9));
    expect((await loadRuns(root, 'daily')).map((run) => run.trigger)).toEqual([TriggerKind.Cron]);
    expect((await loadRuns(root, 'daily')).map((run) => run.outcome)).toEqual([Outcome.Asked]);
  });

  it('run now runs a routine whatever its trigger, even when it is off', async () => {
    const root = mkdtempSync(join(tmpdir(), 'routines-'));
    await saveRoutine(root, { ...daily, enabled: false });
    const { routines, jobs } = host(root, { now: at(5, 12) });

    const run = await routines.runNow('daily');

    expect(run?.trigger).toBe(TriggerKind.Manual);
    expect(jobs).toHaveLength(1);
    expect(await routines.runNow('missing')).toBeNull();
  });

  it('try leaves the question with the estimate and runs nothing, even when the routine is off', async () => {
    const root = mkdtempSync(join(tmpdir(), 'routines-'));
    await saveRoutine(root, { ...daily, enabled: false });
    const { routines, jobs, offers } = host(root, { now: at(5, 12) });

    const run = await routines.tryOut('daily');

    expect(run?.outcome).toBe(Outcome.Asked);
    expect(offers).toHaveLength(1);
    expect(jobs).toEqual([]);
    expect(await routines.tryOut('missing')).toBeNull();
  });

  it('forgets the next run of a routine whose file was deleted', async () => {
    const root = mkdtempSync(join(tmpdir(), 'routines-'));
    await saveRoutine(root, daily);
    const { routines } = host(root, { now: at(5, 12) });
    await routines.tick();

    await deleteRoutine(root, 'daily');
    await routines.tick();

    expect(await loadNext(root)).toEqual({});
  });

  it('enables and disables a routine in its file', async () => {
    const root = mkdtempSync(join(tmpdir(), 'routines-'));
    await saveRoutine(root, daily);
    const { routines } = host(root, { now: at(5, 12) });

    await routines.setEnabled('daily', false);

    expect((await routines.list())[0].routine.enabled).toBe(false);
  });

  it('lists a routine as running while its agent works, and tells the host when that changes', async () => {
    const root = mkdtempSync(join(tmpdir(), 'routines-'));
    await saveRoutine(root, daily);
    let finish: (reply: string) => void = () => undefined;
    const changes: string[][] = [];
    const ref: { routines?: ReturnType<typeof host>['routines'] } = {};
    const slow = host(root, { now: at(5, 12) }, { work: () => new Promise<string>((resolve) => (finish = resolve)), changed: () => changes.push(ref.routines!.running()) });
    ref.routines = slow.routines;

    const done = slow.routines.runNow('daily');
    await vi.waitFor(() => expect(slow.routines.running()).toEqual(['daily']));
    expect((await slow.routines.list())[0].running).toBe(true);
    finish('Done.');
    await done;

    expect(slow.routines.running()).toEqual([]);
    expect((await slow.routines.list())[0].running).toBe(false);
    expect(changes).toEqual([['daily'], []]);
  });

  it('does not list a routine as running when the run was only asked about', async () => {
    const root = mkdtempSync(join(tmpdir(), 'routines-'));
    await saveRoutine(root, daily);
    const changes: number[] = [];
    const { routines } = host(root, { now: at(9, 15) }, { changed: () => changes.push(1) });

    await routines.tick();

    expect(routines.running()).toEqual([]);
    expect(changes).toEqual([]);
  });
});
