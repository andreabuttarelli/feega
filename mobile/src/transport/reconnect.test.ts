import { describe, expect, it } from 'vitest';
import { ConnectionKind } from './connect';
import { OwnerRefused } from './owner-claim';
import { PairingLost } from './phone-auth';
import { Keeper, LinkState, MAY_BE_ASLEEP, Recovery, STATE_LINE, recoveryOf, retryDelay, stateAfter } from './reconnect';

describe('recoveryOf', () => {
  it('retries remote and Cloud links by itself', () => {
    expect(recoveryOf(ConnectionKind.Remote)).toBe(Recovery.Retry);
    expect(recoveryOf(ConnectionKind.Cloud)).toBe(Recovery.Retry);
  });

  it('retries a paired computer on the local network by itself: its key is still good', () => {
    expect(recoveryOf(ConnectionKind.Lan)).toBe(Recovery.Retry);
  });

  it('asks for a new scan only for a pasted relay link', () => {
    expect(recoveryOf(ConnectionKind.Link)).toBe(Recovery.Repair);
  });
});

describe('retryDelay', () => {
  it('doubles from one second and stops at five, so a computer that returns is found at once', () => {
    expect([0, 1, 2, 3, 20].map(retryDelay)).toEqual([1000, 2000, 4000, 5000, 5000]);
  });
});

describe('stateAfter', () => {
  it('says reconnecting at first, then that the computer cannot be reached, while it keeps trying', () => {
    expect([0, 1, 2].map(stateAfter)).toEqual([LinkState.Reconnecting, LinkState.Reconnecting, LinkState.Reconnecting]);
    expect([3, 4, 50].map(stateAfter)).toEqual([LinkState.Unreachable, LinkState.Unreachable, LinkState.Unreachable]);
  });
});

const keeperOf = (attempts: (n: number) => Promise<void>) => {
  const states: [LinkState, string][] = [];
  const waits: number[] = [];
  let stopped = false;
  let calls = 0;
  const keeper = new Keeper({
    attempt: () => attempts(++calls),
    sleep: async (ms) => void waits.push(ms),
    onState: (state, note) => void states.push([state, note]),
    stopped: () => stopped
  });

  return { keeper, states, waits, stop: () => (stopped = true), calls: () => calls };
};

describe('the keeper of a paired computer', () => {
  it('connects at once, with no waiting', async () => {
    const k = keeperOf(async () => undefined);
    await k.keeper.run();

    expect(k.states).toEqual([[LinkState.Connected, '']]);
    expect(k.waits).toEqual([]);
  });

  it('says reconnecting, then that the computer cannot be reached, while it keeps trying until it is back', async () => {
    const k = keeperOf(async (n) => (n < 7 ? Promise.reject(new Error('no route')) : undefined));
    await k.keeper.run();

    expect(k.states.map(([state]) => state)).toEqual([LinkState.Reconnecting, LinkState.Reconnecting, LinkState.Reconnecting, LinkState.Unreachable, LinkState.Unreachable, LinkState.Unreachable, LinkState.Connected]);
    expect(k.waits).toEqual([1000, 2000, 4000, 5000, 5000, 5000]);
  });

  it('stops and says why in one line when the computer no longer knows this phone', async () => {
    const k = keeperOf(async () => Promise.reject(new PairingLost('removed')));
    await k.keeper.run();

    expect(k.states).toEqual([[LinkState.Repair, 'This computer removed this phone. Scan its code again.']]);
    expect(k.calls()).toBe(1);
  });

  it('stops and asks for a new scan when the computer removed this phone from outside', async () => {
    const k = keeperOf(async () => Promise.reject(new OwnerRefused('unknown-device')));
    await k.keeper.run();

    expect(k.states).toEqual([[LinkState.Repair, 'This computer removed this phone. Scan its code again.']]);
    expect(k.calls()).toBe(1);
  });

  it('keeps trying when the owner check is refused for a reason that may pass', async () => {
    const k = keeperOf(async (n) => (n < 2 ? Promise.reject(new OwnerRefused('replayed')) : undefined));
    await k.keeper.run();

    expect(k.states.at(-1)).toEqual([LinkState.Connected, '']);
  });

  it('stops when the computer was removed from the phone', async () => {
    const k = keeperOf(async () => Promise.reject(new Error('no route')));
    k.stop();
    await k.keeper.run();

    expect(k.calls()).toBe(0);
  });
});

describe('an unreachable computer', () => {
  it('says it may be asleep and where the switch is', () => {
    expect(STATE_LINE[LinkState.Unreachable]).toContain('It may be asleep');
    expect(MAY_BE_ASLEEP).toContain('Stay reachable from my phone');
    expect(MAY_BE_ASLEEP).toContain('Feega settings on the computer');
  });

  it('says nothing about sleep while connected or reconnecting', () => {
    expect(STATE_LINE[LinkState.Connected]).not.toContain('asleep');
    expect(STATE_LINE[LinkState.Reconnecting]).not.toContain('asleep');
  });
});
