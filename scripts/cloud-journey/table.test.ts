import { describe, expect, it } from 'vitest';
import { Verdict, tableOf, type Result } from './table';

const result = (over: Partial<Result>): Result => ({ id: 1, name: 'first open', verdict: Verdict.Pass, ms: 12_300, shot: 'shots/1.png', note: '', ...over });

describe('the journey table', () => {
  it('shows the time and the shot of a journey that ran', () => {
    const table = tableOf([result({})], 0.02, 1.5);

    expect(table).toContain('12.3 s');
    expect(table).toContain('shots/1.png');
  });

  it('never shows a journey that did not run as green, and says why', () => {
    const table = tableOf([result({ verdict: Verdict.NotRun, ms: 0, shot: null, note: 'needs a relay' })], 0, 1.5);

    expect(table).toContain('not run');
    expect(table).toContain('needs a relay');
    expect(table.split('\n')[2]).not.toContain('pass');
    expect(table).toContain('0 pass, 0 fail, 1 not run');
  });

  it('counts each verdict and shows the cost against the cap', () => {
    const table = tableOf([result({}), result({ id: 2, verdict: Verdict.Fail }), result({ id: 3, verdict: Verdict.NotRun })], 0.4567, 1.5);

    expect(table).toContain('1 pass, 1 fail, 1 not run');
    expect(table).toContain('cost 0.457 USD of 1.50 USD');
  });
});
