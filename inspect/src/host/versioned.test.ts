import { describe, expect, it } from 'vitest';
import { versioned } from './versioned';

function rig() {
  let version = 0;
  let root = '/a';
  let now = 0;
  let calls = 0;
  let stamp = 'a';
  const get = versioned<string>({ version: () => version, scope: () => root, stamp: async () => stamp, clock: () => now, maxAgeMs: 1000 });
  const compute = async () => (calls += 1, `${root}:${calls}`);

  return { get: () => get(compute), calls: () => calls, bump: () => (version += 1), move: (to: string) => (root = to), restamp: (to: string) => (stamp = to), wait: (ms: number) => (now += ms) };
}

describe('versioned', () => {
  it('computes once while nothing changed', async () => {
    const { get, calls } = rig();

    await get();
    await get();

    expect(calls()).toBe(1);
  });

  it('computes again after a change', async () => {
    const { get, calls, bump } = rig();
    await get();
    bump();

    await get();

    expect(calls()).toBe(2);
  });

  it('computes again for another project', async () => {
    const { get, calls, move } = rig();
    await get();
    move('/b');

    expect(await get()).toBe('/b:2');
    expect(calls()).toBe(2);
  });

  it('computes again when the files on disk changed without a watcher event', async () => {
    const { get, calls, restamp } = rig();
    await get();
    restamp('b');

    await get();

    expect(calls()).toBe(2);
  });

  it('computes again once the result is old', async () => {
    const { get, calls, wait } = rig();
    await get();
    wait(1001);

    await get();

    expect(calls()).toBe(2);
  });

  it('does not keep a failure', async () => {
    let fail = true;
    const get = versioned<number>({ version: () => 0, scope: () => '', clock: () => 0, maxAgeMs: 1000 });
    const compute = async () => (fail ? Promise.reject(new Error('x')) : 1);
    await get(compute).catch(() => undefined);
    fail = false;

    expect(await get(compute)).toBe(1);
  });
});
