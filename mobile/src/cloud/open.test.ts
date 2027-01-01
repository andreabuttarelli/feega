import { describe, expect, it, vi } from 'vitest';
import type { Api } from '../transport/relay';
import { AUTO_RETRIES, OPEN_LIMIT_MS, RETRY_WAIT_MS, SLOW_AFTER_MS, SLOW_LINE, OFFLINE_LINE, CALL_LIMIT_MS, Result, Until, openCloud, type Clock } from './open';

type Answer = { status: number; body?: unknown } | 'offline';

const PROJECT = 'p-1';

function rig(script: { open?: Answer[]; status?: Answer[] }) {
  const calls: { method: string; path: string; authorization: string | undefined }[] = [];
  const queues = { open: [...(script.open ?? [])], status: [...(script.status ?? [])] };
  const pick = (queue: Answer[]): Answer => (queue.length > 1 ? queue.shift()! : (queue[0] ?? { status: 404 }));

  const api: Api = {
    base: 'https://oh.test',
    token: 'phone-token',
    send: async (url, init) => {
      const path = url.replace('https://oh.test', '');
      calls.push({ method: init.method ?? 'GET', path, authorization: init.headers.authorization });
      const key = path.startsWith('/api/cloud/sandbox/open') ? 'open' : path.startsWith('/api/cloud/sandbox/status') ? 'status' : 'stop';
      const answer = key === 'stop' ? { status: 200, body: { ok: true } } : pick(queues[key]);
      if (answer === 'offline') {
        throw new Error('offline');
      }

      return { ok: answer.status < 400, status: answer.status, headers: new Headers(), json: async () => answer.body ?? {} };
    }
  };

  let nowMs = 0;
  const slept: number[] = [];
  const clock: Clock = { now: () => nowMs, sleep: async (ms) => void (slept.push(ms), (nowMs += ms)) };
  const said: string[] = [];

  const stages: (string | null)[] = [];
  const stop = { now: false };

  return { api, calls, slept, said, stages, stop, clock, run: (until?: Until) => openCloud({ until, api, projectId: PROJECT, say: (line) => said.push(line), stage: (value) => stages.push(value), cancelled: () => stop.now, clock }) };
}

const started = { status: 200, body: { outcome: 'started', sid: null, state: 'creating' } };
const state = (value: string | null, extra: Record<string, unknown> = {}) => ({ status: 200, body: { state: value, sid: 's-1', ...extra } });
const callsTo = (r: ReturnType<typeof rig>, part: string) => r.calls.filter((call) => call.path.includes(part));

describe('opening a project in Feega Cloud from the phone', () => {
  it('starts a stopped machine, shows each real stage, and returns the machine once it is on', async () => {
    const r = rig({ open: [started], status: [state('creating'), state('installing'), state('starting'), state('running')] });

    const outcome = await r.run();

    expect(outcome).toEqual({ result: Result.Ready, sid: 's-1' });
    expect(r.said).toEqual(expect.arrayContaining(['Getting the project ready', 'Getting your files', 'Almost there']));
    expect(callsTo(r, 'sandbox/open')).toHaveLength(1);
    expect(r.calls.every((call) => call.authorization === 'Bearer phone-token')).toBe(true);
  });

  it('hands over the address while the project still opens, when that is enough', async () => {
    const r = rig({ open: [started], status: [state('creating', { sid: null }), state('creating')] });

    expect(await r.run(Until.Address)).toEqual({ result: Result.Ready, sid: 's-1' });
  });

  it('never hands over the address of a project that is stopping', async () => {
    const r = rig({ open: [started], status: [state('stopping'), state('stopped'), state('creating')] });

    expect(await r.run(Until.Address)).toEqual({ result: Result.Ready, sid: 's-1' });
    expect(callsTo(r, 'sandbox/open')).toHaveLength(2);
  });

  it('goes into the session of a computer that shares the project, instead of waiting for a machine', async () => {
    const r = rig({ open: [{ status: 200, body: { outcome: 'joined', sid: 'laptop', state: null } }], status: [state(null, { sid: null })] });

    expect(await r.run()).toEqual({ result: Result.Ready, sid: 'laptop' });
    expect(callsTo(r, 'sandbox/stop')).toHaveLength(0);
  });

  it('never says paused while a machine that was off is starting', async () => {
    const r = rig({ open: [started], status: [state('stopped'), state('stopped'), state('running')] });

    await r.run();

    expect(r.said.some((line) => /paused/i.test(line))).toBe(false);
    expect(r.said).toContain('Opening the project');
  });

  it('waits while the last machine is stopping, then opens again by itself without spending a retry', async () => {
    const busy = { status: 200, body: { outcome: 'busy', sid: null, state: 'stopping' } };
    const r = rig({ open: [busy, started], status: [state('stopping'), state('stopping'), state('stopped'), state('creating'), state('running')] });

    const outcome = await r.run();

    expect(outcome).toEqual({ result: Result.Ready, sid: 's-1' });
    expect(callsTo(r, 'sandbox/open')).toHaveLength(2);
    expect(r.said).toContain('Saving your last changes, then opening');
    expect(r.said).not.toContain('Trying again');
    expect(r.said.some((line) => /paused/i.test(line))).toBe(false);
  });

  it('sends a team with no plan to the paywall, without polling', async () => {
    const r = rig({ open: [{ status: 200, body: { outcome: 'refused', why: 'needs_plan' } }] });

    expect(await r.run()).toMatchObject({ result: Result.NeedsPlan });
    expect(callsTo(r, 'sandbox/status')).toHaveLength(0);
  });

  it('stops with a plain reason when the server refuses', async () => {
    const r = rig({ open: [{ status: 200, body: { outcome: 'refused', why: 'cap_daily' } }] });

    expect(await r.run()).toEqual({ result: Result.Blocked, line: 'Your team reached its daily Cloud limit. Try again tomorrow.' });
  });

  it.each([
    ['no_machines', 'Cloud is busy right now. Your work is saved. Try again in a few minutes.'],
    ['out_of_credits', "You used this month's credits."]
  ])('says %s in plain words', async (why, line) => {
    const r = rig({ open: [{ status: 200, body: { outcome: 'refused', why } }] });

    expect(await r.run()).toEqual({ result: Result.Blocked, line });
  });

  it('hands the limit recap to the screen, with the refusal', async () => {
    const limit = { limit: 'day', usedMs: 1, allowedMs: 2, machines: null, freesAtMs: 3, top: [], offer: null, viewer: { canBuy: true, askNames: [] } };
    const r = rig({ open: [{ status: 200, body: { outcome: 'refused', why: 'limit_daily', limit } }] });

    expect(await r.run()).toMatchObject({ result: Result.Blocked, limit });
  });

  it('answers a known error with its sentence, not a status code', async () => {
    const r = rig({ open: [{ status: 400, body: { error: 'project_has_no_repo' } }] });

    expect(await r.run()).toEqual({ result: Result.Blocked, line: 'This project has no repository to open.' });
  });

  it('retries by itself when the server fails, within the same cap as the site', async () => {
    const r = rig({ open: [{ status: 500 }, 'offline', started], status: [state('running')] });

    expect(await r.run()).toMatchObject({ result: Result.Ready });
    expect(callsTo(r, 'sandbox/open')).toHaveLength(AUTO_RETRIES + 1);
    expect(r.slept.filter((ms) => ms === RETRY_WAIT_MS)).toHaveLength(AUTO_RETRIES);
  });

  it('gives up with a plain reason after the retries are spent', async () => {
    const r = rig({ open: [{ status: 500 }] });

    const outcome = await r.run();

    expect(outcome).toEqual({ result: Result.Failed, line: 'The project could not open. Try again in a moment.' });
    expect(callsTo(r, 'sandbox/open')).toHaveLength(AUTO_RETRIES + 1);
  });

  it('opens again when the machine fails while starting, then gives its own reason', async () => {
    const r = rig({ open: [started], status: [state('failed', { failedReason: 'The repository could not be cloned.' })] });

    const outcome = await r.run();

    expect(outcome).toMatchObject({ result: Result.Failed });
    expect(callsTo(r, 'sandbox/open')).toHaveLength(AUTO_RETRIES + 1);
  });

  it('keeps waiting past the time limit while the stages keep moving', async () => {
    const stages = ['creating', 'installing', 'starting'].flatMap((stage) => Array.from({ length: 100 }, () => state(stage)));
    const r = rig({ open: [started], status: [...stages, state('running')] });

    expect(await r.run()).toEqual({ result: Result.Ready, sid: 's-1' });
    expect(r.slept.reduce((sum, ms) => sum + ms, 0)).toBeGreaterThan(OPEN_LIMIT_MS);
  });

  it('says plain words, never sandbox, for a reason it has no line for', async () => {
    const r = rig({ open: [{ status: 200, body: { outcome: 'refused', why: 'too_many_new_starts' } }] });

    expect(await r.run()).toEqual({ result: Result.Blocked, line: 'Not available right now (too many new starts).' });
  });

  it('never stops a machine that is still starting, it asks the person when the time limit passes', async () => {
    const r = rig({ open: [started], status: [state('starting')] });

    const outcome = await r.run();

    expect(outcome).toEqual({ result: Result.Failed, line: 'This is taking longer than expected. The project is still opening. Try again to keep waiting.' });
    expect(callsTo(r, 'sandbox/stop')).toHaveLength(0);
    expect(r.slept.reduce((sum, ms) => sum + ms, 0)).toBeGreaterThanOrEqual(OPEN_LIMIT_MS);
  });

  it('says it takes longer than usual when the stage does not change for a minute', async () => {
    const r = rig({ open: [started], status: [state('starting')] });

    await r.run();

    expect(r.said).toContain(SLOW_LINE);
    expect(r.said.indexOf(SLOW_LINE)).toBeGreaterThan(r.said.length / 2 - SLOW_AFTER_MS);
  });

  it('does not say it is slow while the stages keep moving', async () => {
    const r = rig({ open: [started], status: [state('creating'), state('installing'), state('starting'), state('running')] });

    await r.run();

    expect(r.said).not.toContain(SLOW_LINE);
  });

  it('fails with a plain offline line when the network is gone, without waiting three minutes', async () => {
    const r = rig({ open: ['offline'], status: ['offline'] });

    const outcome = await r.run();

    expect(outcome).toMatchObject({ result: Result.Failed });
    expect(r.slept.reduce((sum, ms) => sum + ms, 0)).toBeLessThan(OPEN_LIMIT_MS);
  });

  it('fails with the offline line when the status stops answering', async () => {
    const r = rig({ open: [started], status: ['offline'] });

    expect(await r.run()).toEqual({ result: Result.Failed, line: OFFLINE_LINE });
    expect(r.slept.reduce((sum, ms) => sum + ms, 0)).toBeLessThan(OPEN_LIMIT_MS);
  });

  it('reports each stage it sees so the bar can follow the server', async () => {
    const r = rig({ open: [started], status: [state('creating'), state('installing'), state('running')] });

    await r.run();

    expect(r.stages.slice(0, 3)).toEqual(['creating', 'installing', 'running']);
  });

  it('stops asking the server once the person leaves', async () => {
    const r = rig({ open: [started], status: [state('starting')] });
    r.stop.now = true;

    expect(await r.run()).toEqual({ result: Result.Cancelled, line: '' });
    expect(callsTo(r, 'sandbox/status')).toHaveLength(0);
    expect(callsTo(r, 'sandbox/stop')).toHaveLength(0);
  });

  it('waits for the share session to exist after the machine runs, without stopping it', async () => {
    const r = rig({ open: [started], status: [state('running', { sid: null }), state('running', { sid: null }), state('running')] });

    expect(await r.run()).toEqual({ result: Result.Ready, sid: 's-1' });
    expect(callsTo(r, 'sandbox/stop')).toHaveLength(0);
  });

  it('never wins a session id it was not given', async () => {
    const r = rig({ open: [started], status: [state('running', { sid: null })] });

    expect(await r.run()).toMatchObject({ result: Result.Failed });
    expect(callsTo(r, 'sandbox/stop')).toHaveLength(0);
  });
});

describe('a reply that never comes', () => {
  it('counts as a failed try after the limit of one call, instead of waiting for ever', async () => {
    vi.useFakeTimers();
    const hang: Api = { base: 'https://oh.test', token: 't', send: () => new Promise(() => undefined) };
    const clock: Clock = { now: () => Date.now(), sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };
    const run = openCloud({ api: hang, projectId: PROJECT, say: () => undefined, clock });

    await vi.advanceTimersByTimeAsync(CALL_LIMIT_MS * 10);

    expect(await run).toEqual({ result: Result.Failed, line: OFFLINE_LINE });
    vi.useRealTimers();
  });
});
