import { describe, expect, it } from 'vitest';
import { leaseKeeper } from '../lease/keeper';
import { LEASE_EVENTS, USE_EVENT, bindLeaseSignals } from './lease-signals';

function clocked() {
  const clock = { nowMs: 1_000_000 };
  const reports: number[] = [];
  const keeper = leaseKeeper({ now: () => clock.nowMs, report: () => void reports.push(clock.nowMs) });

  return { keeper, reports };
}

describe('what counts as use', () => {
  it('counts a pointer press, a key, a wheel, a touch and a use announced by the page, not a hover alone or a timer', () => {
    const target = new EventTarget();
    const { keeper, reports } = clocked();
    const stop = bindLeaseSignals(target, keeper);

    for (const name of ['pointerenter', 'mouseover', 'visibilitychange', 'focus', 'online']) {
      target.dispatchEvent(new Event(name));
    }
    keeper.tick();
    expect(reports).toEqual([]);

    for (const name of [...LEASE_EVENTS, USE_EVENT]) {
      const fresh = clocked();
      const own = new EventTarget();
      const release = bindLeaseSignals(own, fresh.keeper);
      own.dispatchEvent(new Event(name));
      fresh.keeper.tick();
      expect({ name, reports: fresh.reports.length }).toEqual({ name, reports: 1 });
      release();
    }
    stop();
  });

  it('stops listening when released', () => {
    const target = new EventTarget();
    const { keeper, reports } = clocked();

    bindLeaseSignals(target, keeper)();
    target.dispatchEvent(new Event('keydown'));
    keeper.tick();

    expect(reports).toEqual([]);
  });
});
