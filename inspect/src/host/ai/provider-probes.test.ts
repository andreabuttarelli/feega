import { describe, expect, it } from 'vitest';
import { ProbeState, providerProbes, type ProbeOutcome, type SavedProbes } from './provider-probes';

const configs = [{ id: 'model', name: 'Model', category: 'model' as never, current: 'a', values: [{ id: 'a', name: 'A', description: '' }] }];
const never = (): Promise<ProbeOutcome> => new Promise(() => undefined);
const ready = async (): Promise<ProbeOutcome> => ({ configs });
const failing = async (): Promise<ProbeOutcome> => ({ error: 'boom' });
const tick = () => new Promise((done) => setTimeout(done, 5));

const memoryStore = () => {
  let saved: SavedProbes = { ready: {}, failed: {} };

  return { load: () => saved, save: (next: SavedProbes) => void (saved = next) };
};

const make = (run: (id: string) => Promise<ProbeOutcome>, store = memoryStore(), clock = { at: 0 }) => ({ clock, store, probes: providerProbes({ run, store, now: () => clock.at, oneMs: 60, abandonMs: 150, parallel: 2, freshMs: 1000, pauseMs: 100, pauseMaxMs: 400 }) });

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

  it('shows what is on disk after a restart with its age, without probing', async () => {
    const first = make(ready);
    await first.probes.list(['x']);
    await tick();
    first.clock.at = 5000;
    let calls = 0;

    const out = await make(async () => (calls++, { configs }), first.store, first.clock).probes.list(['x']);

    expect(out.x).toMatchObject({ state: ProbeState.Ready, ageMs: 5000 });
    expect(calls).toBe(1);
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

  it('waits longer before retrying a provider that keeps failing', async () => {
    let calls = 0;
    const { probes, clock } = make(async () => (calls++, { error: 'boom' }));
    await probes.list(['x']);
    await tick();
    await probes.list(['x']);
    expect(calls).toBe(1);

    clock.at = 100;
    await probes.list(['x']);
    await tick();
    expect(calls).toBe(2);

    clock.at = 250;
    await probes.list(['x']);
    expect(calls).toBe(2);

    clock.at = 300;
    await probes.list(['x']);
    expect(calls).toBe(3);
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

  it('warms one provider at a time and skips what is fresh or paused', async () => {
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

  it('does not record a probe that was skipped because the computer is busy', async () => {
    let calls = 0;
    const { probes } = make(async () => (calls++, calls === 1 ? { busy: true } : { configs }));
    await probes.list(['x']);
    await tick();

    expect((await probes.list(['x'])).x.state).toBe(ProbeState.Starting);
    await tick();

    expect((await probes.list(['x'])).x.state).toBe(ProbeState.Ready);
  });
});
