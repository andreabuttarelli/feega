import { describe, expect, it } from 'vitest';
import { nextRun, parseCron } from './cron';
import { tick } from './ticker';

const at = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo - 1, d, h, mi).getTime();

const spec = (expr: string) => {
  const parsed = parseCron(expr);
  if (!parsed) {
    throw new Error(`bad cron ${expr}`);
  }

  return parsed;
};

describe('cron next run', () => {
  it.each([
    ['*/15 * * * *', at(2026, 1, 5, 9, 7), at(2026, 1, 5, 9, 15)],
    ['0 9 * * *', at(2026, 1, 5, 9, 0), at(2026, 1, 6, 9, 0)],
    ['0 9 * * 1', at(2026, 1, 5, 10, 0), at(2026, 1, 12, 9, 0)],
    ['30 2 1 * *', at(2026, 1, 5, 0, 0), at(2026, 2, 1, 2, 30)],
    ['0 8,20 * * *', at(2026, 1, 5, 9, 0), at(2026, 1, 5, 20, 0)],
    ['0 9-11 * * *', at(2026, 1, 5, 11, 0), at(2026, 1, 6, 9, 0)]
  ])('%s after %s', (expr, after, expected) => {
    expect(nextRun(spec(expr), after)).toBe(expected);
  });

  it('refuses expressions it cannot read', () => {
    expect(parseCron('every day')).toBeNull();
    expect(parseCron('61 * * * *')).toBeNull();
    expect(parseCron('* * * *')).toBeNull();
  });
});

describe('scheduler tick', () => {
  const daily = { id: 'daily', enabled: true, schedule: '0 9 * * *' };

  it('plans a new routine without running it', () => {
    const out = tick({}, [daily], at(2026, 1, 5, 12, 0));

    expect(out.fire).toEqual([]);
    expect(out.next.daily).toBe(at(2026, 1, 6, 9, 0));
  });

  it('runs once when the time arrives and plans the following one', () => {
    const out = tick({ daily: at(2026, 1, 6, 9, 0) }, [daily], at(2026, 1, 6, 9, 0));

    expect(out.fire).toEqual(['daily']);
    expect(out.next.daily).toBe(at(2026, 1, 7, 9, 0));
  });

  it('catches up once after days of downtime, not once per missed run', () => {
    const out = tick({ daily: at(2026, 1, 6, 9, 0) }, [daily], at(2026, 1, 10, 15, 0));

    expect(out.fire).toEqual(['daily']);
    expect(out.next.daily).toBe(at(2026, 1, 11, 9, 0));
  });

  it('forgets a routine that is off, so turning it on does not catch up', () => {
    const out = tick({ daily: at(2026, 1, 6, 9, 0) }, [{ ...daily, enabled: false }], at(2026, 1, 10, 15, 0));

    expect(out).toEqual({ fire: [], next: {} });
  });
});
