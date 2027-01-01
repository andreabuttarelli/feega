import { describe, expect, it } from 'vitest';
import { Action, Ask, Phase, SLOW_PHASE_MS, STOPPING_SLOW_MS, bootOf, enterEditor, pollMsOf, capNoticeOf, problemOf, viewOf, type ViewInput } from './sandbox-view';
import { AUTO_RETRIES, Failure, NONE_SPENT, reopensAfterStop, Step, RETRY_WAIT_MS, failureOf, nextStepOf, opensOnArrival, spend, startsByItself } from './sandbox-open';

const MEMBER = { warnInMs: null, member: true } as const;
const SECOND = 1000;

describe('the limit a refusal carries', () => {
  const limit = { limit: 'day', usedMs: 1, allowedMs: 2, machines: null, freesAtMs: 3, top: [], offer: null, viewer: { canBuy: true, askNames: [] } };

  it('turns a limit refusal into the limit screen, keeping its figures', () => {
    const view = problemOf({ status: 200, body: { outcome: 'refused', why: 'limit_daily', limit } }, 'p1', 'shop')!;

    expect(view.phase).toBe(Phase.Blocked);
    expect(view.limit).toEqual(limit);
  });

  it('ignores a limit that is not an object', () => {
    expect(problemOf({ status: 200, body: { outcome: 'refused', why: 'limit_daily', limit: 'x' } }, 'p1', 'shop')!.limit).toBeUndefined();
  });
});

describe('the first render of the sandbox page', () => {
  it.each([null, 'stopped', 'failed', 'deleted', 'running', 'warning'])('shows the opening screen, never paused, while the status of a %s machine is not known', (state) => {
    const view = viewOf({ ...MEMBER, state, settled: false });

    expect(view.phase).toBe(Phase.Opening);
    expect(bootOf(view, 0)).toEqual({ phase: view.message, problem: null });
  });

  it('shows the opening screen from the server-rendered HTML: nothing known yet', () => {
    expect(viewOf({ ...MEMBER, state: null, settled: false }).phase).toBe(Phase.Opening);
  });

  it('shows paused only when the machine is paused and the page has settled', () => {
    expect(viewOf({ ...MEMBER, state: 'stopped', settled: true }).phase).toBe(Phase.Asleep);
  });
});

describe('the phases a person sees from arrival to the editor', () => {
  const phases = (steps: ViewInput[]) => steps.map((step) => viewOf(step).phase);

  it('goes opening, opening, ready without paused in between', () => {
    const sequence = phases([
      { ...MEMBER, state: null, settled: false },
      { ...MEMBER, state: 'stopped', settled: false },
      { ...MEMBER, state: 'stopped', settled: false, opening: true },
      { ...MEMBER, state: 'installing', settled: true },
      { ...MEMBER, state: 'running', settled: true }
    ]);

    expect(sequence).toEqual([Phase.Opening, Phase.Opening, Phase.Opening, Phase.Opening, Phase.Ready]);
    expect(sequence).not.toContain(Phase.Asleep);
  });
});

describe('which machines open by themselves', () => {
  it.each([null, 'stopped', 'failed', 'deleted'])('starts a %s machine for a member as soon as the page opens', (state) => {
    expect(startsByItself({ state, member: true })).toBe(true);
  });

  it.each(['creating', 'installing', 'starting', 'running', 'warning'])('does not start a %s machine', (state) => {
    expect(startsByItself({ state, member: true })).toBe(false);
  });

  it('leaves a machine alone for someone who is not a member', () => {
    expect(startsByItself({ state: 'stopped', member: false })).toBe(false);
  });
});

describe('which machines are checked on arrival', () => {
  it.each(['running', 'warning'])('checks a %s machine for a member, so a share session the relay closed is replaced before the editor opens', (state) => {
    expect(opensOnArrival({ state, member: true })).toBe(true);
    expect(opensOnArrival({ state, member: false })).toBe(false);
  });

  it('leaves a machine that is already starting alone', () => {
    expect(opensOnArrival({ state: 'installing', member: true })).toBe(false);
  });
});

describe('a machine that is still stopping when the person comes back', () => {
  const stopping = { ...MEMBER, state: 'stopping', settled: true } as const;

  it('says it saves the last changes then opens, never paused, with no tap for a member', () => {
    expect(viewOf(stopping)).toEqual({ phase: Phase.Opening, message: 'saving your last changes, then opening', action: Action.None });
  });

  it.each([null, 'stopped'])('asks often for the address of the editor while an open from %s is on its way', (state) => {
    expect(pollMsOf(state, Ask.Opening)).toBeLessThan(pollMsOf('starting'));
    expect(pollMsOf(state)).toBeGreaterThan(pollMsOf('starting'));
  });

  it('polls as fast as the other steps', () => {
    expect(pollMsOf('stopping')).toBe(pollMsOf('starting'));
  });

  it('keeps waiting past the usual slow time, then says so plainly after three minutes and offers to try again', () => {
    expect(viewOf({ ...stopping, phaseMs: SLOW_PHASE_MS + 1 }).phase).toBe(Phase.Opening);
    expect(viewOf({ ...stopping, phaseMs: STOPPING_SLOW_MS + 1 })).toMatchObject({ phase: Phase.Slow, message: 'Still saving your last changes, then opening. This is taking longer than usual.', action: Action.Retry });
  });

  it.each(['stopped', 'failed', 'deleted', null])('opens by itself once it turns %s, for a member who was waiting', (now) => {
    expect(reopensAfterStop({ was: 'stopping', now, member: true })).toBe(true);
  });

  it('does not open by itself for a viewer, nor when it was not stopping, nor while still stopping or already running', () => {
    expect(reopensAfterStop({ was: 'stopping', now: 'stopped', member: false })).toBe(false);
    expect(reopensAfterStop({ was: 'running', now: 'stopped', member: true })).toBe(false);
    expect(reopensAfterStop({ was: 'stopping', now: 'stopping', member: true })).toBe(false);
    expect(reopensAfterStop({ was: 'stopping', now: 'running', member: true })).toBe(false);
  });

  it('counts the answer busy as waiting: no try is spent', () => {
    expect(nextStepOf({ view: viewOf(stopping), member: true, retries: 0, startedHere: true })).toEqual({ step: Step.Show, waitMs: 0 });
  });
});

describe('trying again by itself after a failed start', () => {
  const failed = viewOf({ ...MEMBER, state: 'failed', settled: true });

  it('waits a moment and tries again, up to two more times', () => {
    expect(nextStepOf({ view: failed, member: true, retries: 0, startedHere: true })).toEqual({ step: Step.Retry, waitMs: RETRY_WAIT_MS });
    expect(nextStepOf({ view: failed, member: true, retries: AUTO_RETRIES - 1, startedHere: true })).toEqual({ step: Step.Retry, waitMs: RETRY_WAIT_MS });
  });

  it('shows the error with the retry button after the last try', () => {
    expect(nextStepOf({ view: failed, member: true, retries: AUTO_RETRIES, startedHere: true })).toEqual({ step: Step.Show, waitMs: 0 });
    expect(failed.action).toBe(Action.Retry);
  });

  it('says it is trying again while it waits', () => {
    const view = viewOf({ ...MEMBER, state: 'failed', settled: true, tryingAgain: true });

    expect(view.phase).toBe(Phase.Opening);
    expect(view.message).toBe('trying again');
  });

  it.each(['needs_plan', 'not_allowed', 'killed', 'cap_daily', 'cap_monthly', 'email_unconfirmed', 'no_commit', 'env_unreadable', 'unsaved_changes', 'too_many_starts', 'limit_concurrent'])('never tries again after the refusal %s', (why) => {
    const refusal = problemOf({ status: 200, body: { outcome: 'refused', why, detail: 'TOKEN' } }, 'p1', 'shop')!;

    expect(refusal.phase).toBe(Phase.Blocked);
    expect(nextStepOf({ view: refusal, member: true, retries: 0, startedHere: true })).toEqual({ step: Step.Show, waitMs: 0 });
  });

  it('tells a Pro team without credits so, with a way to buy more', () => {
    const refusal = problemOf({ status: 200, body: { outcome: 'refused', why: 'out_of_credits' } }, 'p1', 'shop')!;

    expect(refusal).toMatchObject({ phase: Phase.Blocked, message: "You used this month's credits.", action: Action.BuyCredits, href: '/app/settings/billing' });
    expect(bootOf(refusal, 0)!.problem!.action).toEqual({ kind: 'link', label: 'See plans', href: '/app/settings/billing' });
  });

  it('tries again after a server error, which a retry can fix', () => {
    const broken = problemOf({ status: 500, body: {} }, 'p1')!;

    expect(nextStepOf({ view: broken, member: true, retries: 0, startedHere: true }).step).toBe(Step.Retry);
  });

  it('never restarts a machine the page did not start: a tab left open cannot revive a paused or failed one', () => {
    expect(nextStepOf({ view: failed, member: true, retries: 0, startedHere: false })).toEqual({ step: Step.Show, waitMs: 0 });
  });

  it('a request cut by a server restart does not use the try kept for the machine failing', () => {
    const cut = failureOf({ problem: problemOf(null, 'p1')!, opening: false });
    const spent = spend(NONE_SPENT, cut);
    const machine = failureOf({ problem: null, opening: false });

    expect(cut).toBe(Failure.Request);
    expect(machine).toBe(Failure.Machine);
    expect(nextStepOf({ view: failed, member: true, retries: spent[machine], startedHere: true }).step).toBe(Step.Retry);
  });

  it('shows the error after one try for each kind of failure', () => {
    const spent = spend(spend(NONE_SPENT, Failure.Request), Failure.Machine);

    expect(nextStepOf({ view: failed, member: true, retries: spent[Failure.Machine], startedHere: true }).step).toBe(Step.Show);
    expect(nextStepOf({ view: failed, member: true, retries: spent[Failure.Request], startedHere: true }).step).toBe(Step.Show);
  });

  it('never tries again for someone who is not a member', () => {
    expect(nextStepOf({ view: failed, member: false, retries: 0, startedHere: true }).step).toBe(Step.Show);
  });
});

describe('a phase that takes too long', () => {
  const slow = (state: string, phaseMs: number) => viewOf({ ...MEMBER, state, settled: true, phaseMs });

  it('keeps saying what it does within the limit', () => {
    expect(slow('installing', SLOW_PHASE_MS).phase).toBe(Phase.Opening);
  });

  it.each([
    ['creating', 'creating your cloud project'],
    ['installing', 'fetching the repository'],
    ['starting', 'installing and starting']
  ])('says in plain words what is slow in %s, and offers a retry', (state, doing) => {
    const view = slow(state, SLOW_PHASE_MS + SECOND);

    expect(view).toMatchObject({ phase: Phase.Slow, action: Action.Retry });
    expect(view.message).toContain(doing);
    expect(view.message).toContain('longer than usual');
  });

  it('shows the slow phase with a retry button on the opening screen', () => {
    const boot = bootOf(slow('installing', SLOW_PHASE_MS + SECOND), 0);

    expect(boot?.problem).toMatchObject({ title: 'Taking longer than usual', action: { label: 'Try again' } });
  });

  it('says the app start is slow too', () => {
    const view = viewOf({ ...MEMBER, state: 'running', settled: true, phaseMs: SLOW_PHASE_MS * 2, app: { state: 'starting', reason: null } });

    expect(view.phase).toBe(Phase.Slow);
    expect(view.message).toContain('starting the app');
  });
});

describe('entering the editor while the app starts', () => {
  it.each(['running', 'warning'])('enters the editor when %s, app is starting and a sid exists', (state) => {
    const view = viewOf({ ...MEMBER, state, settled: true, app: { state: 'starting', reason: null, early: true }, sid: 'sid-1' });
    const entered: string[] = [];

    expect(view.phase).toBe(Phase.Ready);
    expect(enterEditor({ view, sid: 'sid-1', replace: (href) => entered.push(href) })).toBe(true);
    expect(entered).toEqual(['/s/sid-1']);
  });

  it('keeps the warning phase when warnInMs is set and app is starting with a sid', () => {
    const view = viewOf({ state: 'warning', warnInMs: 5000, member: true, settled: true, app: { state: 'starting', reason: null, early: true }, sid: 'sid-1' });
    const entered: string[] = [];

    expect(view.phase).toBe(Phase.Warning);
    expect(enterEditor({ view, sid: 'sid-1', replace: (href) => entered.push(href) })).toBe(true);
    expect(entered).toEqual(['/s/sid-1']);
  });

  it('stays on the loader when the Feega on the machine is too old to pick an app or name missing keys', () => {
    const view = viewOf({ ...MEMBER, state: 'running', settled: true, app: { state: 'starting', reason: null, early: false }, sid: 'sid-1' });

    expect(view.phase).toBe(Phase.Opening);
  });

  it.each([null, undefined, ''])('stays on the loader when app is starting and sid is %j', (sid) => {
    const view = viewOf({ ...MEMBER, state: 'running', settled: true, app: { state: 'starting', reason: null, early: true }, sid });
    const entered: string[] = [];

    expect(view.phase).toBe(Phase.Opening);
    expect(enterEditor({ view, sid: sid ?? null, replace: (href) => entered.push(href) })).toBe(false);
    expect(entered).toEqual([]);
  });

  it.each(['installing', 'starting'])('enters the editor during %s when the host opened before the files', (state) => {
    const view = viewOf({ ...MEMBER, state, settled: true, app: { state: 'starting', reason: null, early: true }, sid: 'sid-1' });
    const entered: string[] = [];

    expect(view.phase).toBe(Phase.Ready);
    expect(enterEditor({ view, sid: 'sid-1', replace: (href) => entered.push(href) })).toBe(true);
    expect(entered).toEqual(['/s/sid-1']);
  });

  it.each(['installing', 'starting'])('stays on the loader during %s for an older host', (state) => {
    const view = viewOf({ ...MEMBER, state, settled: true, app: { state: 'starting', reason: null }, sid: 'sid-1' });

    expect(view.phase).toBe(Phase.Opening);
  });
});

describe('telling the person their team reached its limit', () => {
  const NOW = Date.UTC(2026, 11, 24, 10, 0, 0);

  it('warns a running machine with the time it will sleep', () => {
    const notice = capNoticeOf({ state: 'running', capStopsAtMs: NOW + 8 * 60_000, stoppedByCap: false, nowMs: NOW });

    expect(notice).toContain('Your team reached its usage limit');
    expect(notice).toContain('stays on until');
    expect(notice).toContain('once your work is safe');
  });

  it('says why a stopped machine is stopped', () => {
    const notice = capNoticeOf({ state: 'stopped', capStopsAtMs: null, stoppedByCap: true, nowMs: NOW });

    expect(notice).toContain('stopped because your team reached its usage limit');
  });

  it('says nothing about a machine the limit did not touch', () => {
    expect(capNoticeOf({ state: 'running', capStopsAtMs: null, stoppedByCap: false, nowMs: NOW })).toBeNull();
    expect(capNoticeOf({ state: 'stopped', capStopsAtMs: null, stoppedByCap: false, nowMs: NOW })).toBeNull();
  });
});
