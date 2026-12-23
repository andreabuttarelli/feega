import { describe, expect, it } from 'vitest';
import { LEASE_REPORT_MS } from './keeper';
import { LEASE_WARN_MS, leaseHost } from './host';

const IDLE_MS = 5 * 60_000;

function rig(stopsInMs: number | null = IDLE_MS) {
  let clock = 0;
  const calls: string[] = [];
  const warned: (number | null)[] = [];
  const host = leaseHost({
    now: () => clock,
    report: async (mode) => {
      calls.push(mode);

      return { stopsInMs };
    },
    warn: (seconds) => void warned.push(seconds)
  });

  return {
    calls,
    warned,
    host,
    advance: async (ms: number) => {
      clock += ms;
      await host.tick();
    }
  };
}

describe('the host side of the machine lease', () => {
  it('peeks once at the start to learn the deadline, without reporting use', async () => {
    const { host, calls } = rig();

    await host.tick();
    await host.tick();

    expect(calls).toEqual(['peek']);
  });

  it('reports use at most once a minute, and only after use', async () => {
    const { host, calls, advance } = rig();
    await host.tick();

    host.use();
    host.use();
    await advance(LEASE_REPORT_MS);
    await advance(10_000);
    host.use();
    await advance(10_000);
    await advance(LEASE_REPORT_MS);

    expect(calls).toEqual(['peek', 'use', 'use']);
  });

  it('an open tab nobody uses reports nothing after the first peek', async () => {
    const { host, calls, advance } = rig();
    await host.tick();

    for (let minute = 0; minute < 3; minute += 1) {
      await advance(LEASE_REPORT_MS);
    }

    expect(calls).toEqual(['peek']);
  });

  it('asks "still there?" a minute before the deadline and counts the seconds down', async () => {
    const { host, warned, advance } = rig();
    await host.tick();

    await advance(IDLE_MS - LEASE_WARN_MS - 1_000);
    expect(warned).toEqual([]);

    await advance(1_000);
    await advance(15_000);

    expect(warned).toEqual([60, 45]);
  });

  it('one click on stay reports use at once and clears the question', async () => {
    const { host, warned, calls, advance } = rig();
    await host.tick();
    await advance(IDLE_MS - LEASE_WARN_MS);

    await host.stay();

    expect(calls.slice(-1)).toEqual(['use']);
    expect(warned.slice(-1)).toEqual([null]);
  });

  it('real use after the question clears it too', async () => {
    const { host, warned, advance } = rig();
    await host.tick();
    await advance(IDLE_MS - LEASE_WARN_MS);

    host.use();
    await advance(LEASE_REPORT_MS);

    expect(warned.slice(-1)).toEqual([null]);
  });

  it('never asks when the machine has no deadline', async () => {
    const { host, warned, advance } = rig(null);
    await host.tick();

    await advance(60 * 60_000);

    expect(warned).toEqual([]);
  });
});
