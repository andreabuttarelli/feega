import { describe, expect, it } from 'vitest';
import { SignalKind } from '../signals/signal';
import { TriggerKind, firing, parseRoutine, routineProblem, type Routine, type RoutineEvent, type Trigger } from './routine';

const routineOf = (trigger: Trigger, enabled = true): Routine => ({ id: 'r1', name: 'R', enabled, trigger, agent: 'growth', prompt: 'look', scope: ['/'], limits: { runsPerDay: 3, tokensPerDay: 100 } });

const CASES: { name: string; trigger: Trigger; event: RoutineEvent; fires: boolean }[] = [
  { name: 'cron for this routine', trigger: { kind: TriggerKind.Cron, schedule: '0 9 * * *' }, event: { kind: TriggerKind.Cron, routineId: 'r1', at: 1 }, fires: true },
  { name: 'cron for another routine', trigger: { kind: TriggerKind.Cron, schedule: '0 9 * * *' }, event: { kind: TriggerKind.Cron, routineId: 'r2', at: 1 }, fires: false },
  { name: 'the signal it watches', trigger: { kind: TriggerKind.Signal, signal: SignalKind.ScoreDrop }, event: { kind: TriggerKind.Signal, signal: { kind: SignalKind.ScoreDrop, project: 'p', route: '/', fingerprint: 'x' }, at: 1 }, fires: true },
  { name: 'another signal', trigger: { kind: TriggerKind.Signal, signal: SignalKind.ScoreDrop }, event: { kind: TriggerKind.Signal, signal: { kind: SignalKind.NewCommits, project: 'p', route: '/', fingerprint: 'x' }, at: 1 }, fires: false },
  { name: 'a webhook for this routine', trigger: { kind: TriggerKind.Webhook }, event: { kind: TriggerKind.Webhook, routineId: 'r1', payload: {}, at: 1 }, fires: true },
  { name: 'a webhook for another routine', trigger: { kind: TriggerKind.Webhook }, event: { kind: TriggerKind.Webhook, routineId: 'r2', payload: {}, at: 1 }, fires: false },
  { name: 'a github event it names', trigger: { kind: TriggerKind.Github, event: 'pull_request' }, event: { kind: TriggerKind.Github, routineId: 'r1', event: 'pull_request', payload: {}, at: 1 }, fires: true },
  { name: 'a github event with its action', trigger: { kind: TriggerKind.Github, event: 'pull_request.opened' }, event: { kind: TriggerKind.Github, routineId: 'r1', event: 'pull_request', action: 'opened', payload: {}, at: 1 }, fires: true },
  { name: 'a github event it does not name', trigger: { kind: TriggerKind.Github, event: 'issues' }, event: { kind: TriggerKind.Github, routineId: 'r1', event: 'pull_request', payload: {}, at: 1 }, fires: false },
  { name: 'a manual run of this routine', trigger: { kind: TriggerKind.Manual }, event: { kind: TriggerKind.Manual, routineId: 'r1', at: 1 }, fires: true },
  { name: 'a webhook on a cron routine', trigger: { kind: TriggerKind.Cron, schedule: '0 9 * * *' }, event: { kind: TriggerKind.Webhook, routineId: 'r1', payload: {}, at: 1 }, fires: false }
];

describe('trigger table', () => {
  it.each(CASES)('$name', ({ trigger, event, fires }) => {
    expect(firing([routineOf(trigger)], event).length).toBe(fires ? 1 : 0);
  });

  it('a disabled routine ignores everything but a manual run', () => {
    const off = routineOf({ kind: TriggerKind.Webhook }, false);

    expect(firing([off], { kind: TriggerKind.Webhook, routineId: 'r1', payload: {}, at: 1 })).toEqual([]);
    expect(firing([{ ...off, trigger: { kind: TriggerKind.Manual } }], { kind: TriggerKind.Manual, routineId: 'r1', at: 1 }).length).toBe(1);
  });
});

describe('routineProblem', () => {
  const file = (patch: Record<string, unknown>) => JSON.stringify({ name: 'Weekly', enabled: true, trigger: { kind: 'cron', schedule: '0 9 * * 1' }, agent: 'growth', prompt: 'p', scope: ['/pricing'], ...patch });

  it('is null for a good routine', () => {
    expect(routineProblem('weekly', file({}))).toBeNull();
  });

  it.each([
    ['text that is not json', 'nope', /not valid JSON/],
    ['an id that is not the file name', file({ id: 'other' }), /id "other".*weekly/],
    ['a cron it cannot read', file({ trigger: { kind: 'cron', schedule: 'soon' } }), /trigger/],
    ['an unknown trigger', file({ trigger: { kind: 'telepathy' } }), /trigger/],
    ['no agent', file({ agent: '' }), /agent/],
    ['no name', file({ name: '' }), /name/],
    ['a scope that is not a route', file({ scope: ['pricing'] }), /scope/]
  ])('says what is wrong with %s', (_name, text, reason) => {
    expect(routineProblem('weekly', text)).toMatch(reason);
  });
});

describe('parseRoutine', () => {
  const file = (patch: Record<string, unknown>) => JSON.stringify({ id: 'weekly', name: 'Weekly', enabled: true, trigger: { kind: 'cron', schedule: '0 9 * * 1' }, agent: 'growth', prompt: 'p', scope: ['/pricing'], ...patch });

  it('reads a routine and fills the limits', () => {
    expect(parseRoutine('weekly', file({}))).toMatchObject({ id: 'weekly', scope: ['/pricing'], limits: { runsPerDay: 3 } });
  });

  it('takes the id from the file name when the file has none', () => {
    const { id: _id, ...documented } = JSON.parse(file({}));

    expect(parseRoutine('weekly', JSON.stringify(documented))).toMatchObject({ id: 'weekly' });
  });

  it.each([
    ['an id that is not the file name', file({ id: 'other' })],
    ['a cron it cannot read', file({ trigger: { kind: 'cron', schedule: 'soon' } })],
    ['an unknown trigger', file({ trigger: { kind: 'telepathy' } })],
    ['no agent', file({ agent: '' })],
    ['a scope that is not a route', file({ scope: ['pricing'] })],
    ['text that is not json', 'nope']
  ])('refuses %s', (_name, text) => {
    expect(parseRoutine('weekly', text)).toBeNull();
  });
});
