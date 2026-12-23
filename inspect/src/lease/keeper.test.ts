import { describe, expect, it } from 'vitest';
import { LEASE_REPORT_MS, leaseKeeper } from './keeper';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

function clocked() {
  const clock = { nowMs: 1_000_000 };
  const reports: number[] = [];
  const keeper = leaseKeeper({ now: () => clock.nowMs, report: () => void reports.push(clock.nowMs) });
  const run = (seconds: number, every: (second: number) => void) => {
    for (let second = 1; second <= seconds; second++) {
      clock.nowMs += SECOND;
      every(second);
      keeper.tick();
    }
  };

  return { keeper, reports, run, clock };
}

describe('the editor telling its machine that somebody is using it', () => {
  it('says nothing while nobody uses the editor, however long it stays open', () => {
    const { reports, run } = clocked();

    run(30 * 60, () => undefined);

    expect(reports).toEqual([]);
  });

  it('reports once a minute at most while input keeps arriving', () => {
    const { keeper, reports, run } = clocked();

    run(30 * 60, () => keeper.use());

    expect(reports.length).toBeGreaterThanOrEqual(29);
    expect(reports.length).toBeLessThanOrEqual(30);
    reports.slice(1).forEach((at, index) => expect(at - reports[index]).toBeGreaterThanOrEqual(LEASE_REPORT_MS));
  });

  it('reports a single use once, then stays quiet', () => {
    const { keeper, reports, run } = clocked();

    run(5, (second) => second === 2 && keeper.use());
    run(10 * 60, () => undefined);

    expect(reports).toHaveLength(1);
  });

  it('reports a use that came inside the minute after the last report as soon as the minute is over', () => {
    const { keeper, reports, run, clock } = clocked();
    keeper.use();
    keeper.tick();
    const first = clock.nowMs;

    run(10, (second) => second === 5 && keeper.use());
    expect(reports).toEqual([first]);

    run(60, () => undefined);
    expect(reports).toHaveLength(2);
  });
});
