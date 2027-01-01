import { describe, expect, it } from 'vitest';
import { ProbeState, ProbeWhy, providerProbes, type ProbeOutcome, type SavedProbes } from './provider-probes';

const configs = [{ id: 'model', name: 'Model', category: 'model' as never, current: 'a', values: [{ id: 'a', name: 'A', description: '' }] }];
const never = (): Promise<ProbeOutcome> => new Promise(() => undefined);
const ready = async (): Promise<ProbeOutcome> => ({ configs });
const failing = async (): Promise<ProbeOutcome> => ({ error: 'boom' });
const tick = () => new Promise((done) => setTimeout(done, 5));
const HOUR = 60 * 60 * 1000;

const memoryStore = () => {
  let saved: SavedProbes = { ready: {}, failed: {} };

  return { load: () => saved, save: (next: SavedProbes) => void (saved = next), saved: () => saved };
};

const make = (run: (id: string) => Promise<ProbeOutcome>, store = memoryStore(), clock = { at: 0 }, extra: { version?: (id: string) => string | undefined } = {}) => ({ clock, store, probes: providerProbes({ run, store, now: () => clock.at, oneMs: 60, abandonMs: 150, parallel: 2, ...extra }) });

describe('provider probes', () => {
  it('answers a listing at once with nothing known, and probes in the background', async () => {
    let calls = 0;
    const { probes } = make(() => (calls++, never()));
    const started = Date.now();

    const out = await probes.list(['x', 'y']);

    expect(Date.now() - started).toBeLessThan(20);
    expect(out.x.state).toBe(ProbeState.Starting);
    expect(calls).toBe(2);
  });

  it('shows what is on disk after a restart with its age, without probing again', async () => {
    const first = make(ready);
    await first.probes.list(['x']);
    await tick();
    first.clock.at = 5000;
    let calls = 0;

    const out = await make(async () => (calls++, { configs }), first.store, first.clock).probes.list(['x']);

    expect(out.x).toMatchObject({ state: ProbeState.Ready, ageMs: 5000 });
    expect(calls).toBe(0);
  });

  it('shows a late result on the next listing', async () => {
    let finish: (outcome: ProbeOutcome) => void = () => undefined;
    const { probes } = make(() => new Promise((done) => (finish = done)));
    await probes.list(['x']);
    finish({ configs });
    await tick();

    expect((await probes.list(['x'])).x.state).toBe(ProbeState.Ready);
  });

  it('does not start the same probe twice', async () => {
    let calls = 0;
    const { probes } = make(() => (calls++, never()));

    await probes.list(['x']);
    await probes.list(['x']);

    expect(calls).toBe(1);
  });

  it('starts a failed agent once in the background and keeps the answer', async () => {
    let calls = 0;
    const { probes, clock } = make(async () => (calls++, { error: 'boom' }));
    await probes.list(['x']);
    await tick();
    clock.at = 5 * HOUR;
    await probes.list(['x']);
    await tick();

    expect(calls).toBe(1);
    expect((await probes.list(['x'])).x).toMatchObject({ state: ProbeState.Failed, note: 'boom' });
  });

  it('starts a signed out agent once across projects and hours', async () => {
    let calls = 0;
    const first = make(async () => (calls++, { signedOut: true }));
    await first.probes.list(['x']);
    await tick();
    first.clock.at = 8 * HOUR;

    const out = await make(async () => (calls++, { signedOut: true }), first.store, first.clock).probes.list(['x']);

    expect(calls).toBe(1);
    expect(out.x.state).toBe(ProbeState.SignedOut);
  });

  it('starts once more after a sign in, then keeps the new answer', async () => {
    let calls = 0;
    let answer: ProbeOutcome = { signedOut: true };
    const { probes, clock } = make(async () => (calls++, answer));
    await probes.list(['x']);
    await tick();
    answer = { configs };
    clock.at = HOUR;

    await probes.signedIn(['x']);

    expect(calls).toBe(2);
    expect((await probes.list(['x'])).x.state).toBe(ProbeState.Ready);
    await probes.signedIn(['x']);
    await tick();
    expect(calls).toBe(2);
  });

  it('retries a still signed out agent only once after a sign in', async () => {
    let calls = 0;
    const { probes } = make(async () => (calls++, { signedOut: true }));
    await probes.list(['x']);
    await tick();
    await probes.signedIn(['x']);
    await probes.signedIn(['x']);
    await tick();

    expect(calls).toBe(2);
  });

  it('starts a signed out agent once more on focus, not on every focus', async () => {
    let calls = 0;
    const { probes } = make(async () => (calls++, { signedOut: true }));
    await probes.list(['x']);
    await tick();
    await probes.list(['x'], ProbeWhy.Focus);
    await tick();
    await probes.list(['x'], ProbeWhy.Focus);
    await tick();
    await probes.list(['x'], ProbeWhy.Focus);
    await tick();

    expect(calls).toBe(2);
  });

  it('never starts a ready or failed agent on focus, even after a CLI change', async () => {
    let readyCalls = 0;
    let version = '1';
    const readyProbe = make(async () => (readyCalls++, { configs }), memoryStore(), { at: 0 }, { version: () => version });
    await readyProbe.probes.list(['x']);
    await tick();
    version = '2';
    await readyProbe.probes.list(['x'], ProbeWhy.Focus);
    await tick();
    let failedCalls = 0;
    const failedProbe = make(async () => (failedCalls++, { error: 'boom' }));
    await failedProbe.probes.list(['x']);
    await tick();
    await failedProbe.probes.list(['x'], ProbeWhy.Focus);
    await tick();

    expect(readyCalls).toBe(1);
    expect(failedCalls).toBe(1);
  });

  it('remembers a failure across a restart', async () => {
    const first = make(failing);
    await first.probes.list(['x']);
    await tick();
    let calls = 0;

    const out = await make(async () => (calls++, { configs }), first.store, first.clock).probes.list(['x']);

    expect(out.x).toMatchObject({ state: ProbeState.Failed, note: 'boom' });
    expect(calls).toBe(0);
  });

  it('checks again when its CLI changes version', async () => {
    let calls = 0;
    let version = '1';
    const { probes, clock } = make(async () => (calls++, { configs }), memoryStore(), { at: 0 }, { version: () => version });
    await probes.list(['x']);
    await tick();
    version = '2';
    clock.at = HOUR;
    await probes.list(['x']);
    await tick();
    await probes.list(['x']);
    await tick();

    expect(calls).toBe(2);
  });

  it('checks a ready agent again only when the user asks to check again', async () => {
    let calls = 0;
    const { probes } = make(async () => (calls++, { configs }));
    await probes.list(['x']);
    await tick();
    await probes.one('x');
    await tick();
    const picked = calls;
    await probes.list(['x'], ProbeWhy.Again);
    await tick();

    expect(picked).toBe(1);
    expect(calls).toBe(2);
  });

  it('checks a signed out or failed agent when picked', async () => {
    let calls = 0;
    let answer: ProbeOutcome = { signedOut: true };
    const { probes } = make(async () => (calls++, answer));
    await probes.list(['x']);
    await tick();
    answer = { error: 'boom' };
    await probes.one('x');
    await tick();
    await probes.one('x');
    await tick();

    expect(calls).toBe(3);
  });

  it('takes the models of a real chat without starting the agent', async () => {
    let calls = 0;
    const { probes } = make(async () => (calls++, { configs }));
    probes.seed('x', configs);
    const out = await probes.list(['x']);
    await tick();

    expect(out.x).toMatchObject({ state: ProbeState.Ready, configs });
    expect(calls).toBe(0);
  });

  it('does not let an old chat seed replace a known answer', async () => {
    let calls = 0;
    const { probes } = make(async () => (calls++, { configs }));
    await probes.list(['x']);
    await tick();
    probes.seedOld('x', [{ ...configs[0]!, current: 'old', values: [{ id: 'old', name: 'Old', description: '' }] }], 1);
    const out = await probes.list(['x']);

    expect(out.x).toMatchObject({ state: ProbeState.Ready, configs });
    expect(calls).toBe(1);
  });

  it('seeds an old chat without a version so a CLI change is still checked', async () => {
    let calls = 0;
    let version = '1';
    const old = [{ ...configs[0]!, current: 'old', values: [{ id: 'old', name: 'Old', description: '' }] }];
    const { probes } = make(async () => (calls++, { configs }), memoryStore(), { at: 0 }, { version: () => version });
    probes.seedOld('x', old, 1);
    await probes.list(['x']);
    await tick();
    version = '2';
    await probes.list(['x']);
    await tick();

    expect(calls).toBe(2);
  });

  it('tells not signed in from slow', async () => {
    const { probes } = make(async () => ({ signedOut: true }));
    await probes.list(['x']);
    await tick();

    expect((await probes.list(['x'])).x.state).toBe(ProbeState.SignedOut);
  });

  it('answers a direct call from what is known without probing the others', async () => {
    const asked: string[] = [];
    const { probes } = make(async (id) => (asked.push(id), { configs }));

    expect((await probes.one('codex')).state).toBe(ProbeState.Ready);
    expect(asked).toEqual(['codex']);
  });

  it('gives a direct call its own deadline', async () => {
    const { probes } = make(never);
    const started = Date.now();

    expect((await probes.one('x')).state).toBe(ProbeState.Starting);
    expect(Date.now() - started).toBeGreaterThanOrEqual(50);
  });

  it('gives up on a probe that never ends and frees its place', async () => {
    const { probes } = make((id) => (id.startsWith('hung') ? never() : ready()));
    await probes.list(['hung1', 'hung2']);
    await new Promise((done) => setTimeout(done, 200));

    expect((await probes.list(['hung1'])).hung1.state).toBe(ProbeState.Failed);
    expect((await probes.one('next')).state).toBe(ProbeState.Ready);
  });

  it('warms one provider at a time and skips what is already answered', async () => {
    let running = 0;
    let most = 0;
    const seen: string[] = [];
    const { probes } = make(async (id) => {
      most = Math.max(most, ++running);
      seen.push(id);
      await tick();
      running--;

      return id === 'bad' ? { error: 'x' } : { configs };
    });
    await probes.warm(['a', 'b', 'bad']);
    await probes.warm(['a', 'b', 'bad']);

    expect(most).toBe(1);
    expect(seen).toEqual(['a', 'b', 'bad']);
  });

  it('does not keep a probe that was skipped because the computer is busy', async () => {
    let calls = 0;
    const store = memoryStore();
    const { probes } = make(async () => (calls++, calls === 1 ? { busy: true } : { configs }), store);
    await probes.list(['x']);
    await tick();

    expect((await probes.list(['x'])).x.state).toBe(ProbeState.Starting);
    await tick();

    expect((await probes.list(['x'])).x.state).toBe(ProbeState.Ready);
    expect(calls).toBe(2);
  });

  it('does not keep a probe whose adapter is not downloaded', async () => {
    let calls = 0;
    const store = memoryStore();
    const { probes } = make(async () => (calls++, calls === 1 ? { skipped: true } : { configs }), store);
    await probes.list(['x']);
    await tick();

    expect(store.saved().failed).toEqual({});
    await probes.list(['x']);
    await tick();

    expect((await probes.list(['x'])).x.state).toBe(ProbeState.Ready);
    expect(calls).toBe(2);
  });
});
