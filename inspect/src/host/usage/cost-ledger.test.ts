import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { costStore } from './cost-ledger';

const setup = () => {
  const path = join(mkdtempSync(join(tmpdir(), 'costs-')), '.feega', 'agent-costs.json');
  let day = '2027-01-02';
  const open = () => costStore(path, () => day);

  return { open, on: (next: string) => (day = next) };
};

const reading = (amount: number, over: Record<string, unknown> = {}) => ({ session: 's1', amount, currency: 'USD', carried: false, ...over });

describe('what each agent said a session cost', () => {
  it('counts only what is new in a running total, across restarts', () => {
    const { open, on } = setup();

    open().add('opencode', reading(1));
    open().add('opencode', reading(1.5));
    on('2027-01-03');
    open().add('opencode', reading(1.5, { carried: true }));
    open().add('opencode', reading(2, { carried: true }));

    expect(open().totals()).toEqual({ opencode: { since: '2027-01-02', amounts: { USD: 2 } } });
  });

  it('starts counting a chat from before it was watched without its past', () => {
    const { open } = setup();

    open().add('opencode', reading(9, { carried: true }));
    open().add('opencode', reading(9.25, { carried: true }));

    expect(open().totals().opencode!.amounts).toEqual({ USD: 0.25 });
  });

  it('counts a total that started over from zero', () => {
    const { open } = setup();

    open().add('claude', reading(3));
    open().add('claude', reading(0.5, { carried: true }));

    expect(open().totals().claude!.amounts).toEqual({ USD: 3.5 });
  });

  it('keeps agents and currencies apart, and says nothing before the first cost', () => {
    const { open } = setup();

    expect(open().totals()).toEqual({});
    open().add('opencode', reading(1));
    open().add('goose', reading(2, { currency: 'EUR' }));
    open().add('goose', reading(3, { currency: 'not money', session: 's2' }));

    expect(open().totals()).toEqual({ opencode: { since: '2027-01-02', amounts: { USD: 1 } }, goose: { since: '2027-01-02', amounts: { EUR: 2 } } });
  });
});
