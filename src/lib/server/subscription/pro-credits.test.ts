import { describe, expect, it } from 'vitest';
import { PRO_CREDITS_PER_EDITOR, grantProCredits, proGrantOf } from './pro-credits';

const NOW = Date.UTC(2026, 11, 22);
const DAY = 86_400_000;

describe('the credits Pro includes', () => {
  it('gives 300 credits for each editor, keyed by the invoice', () => {
    const grant = proGrantOf({ invoiceId: 'in_1', editors: 4, nowMs: NOW })!;

    expect(PRO_CREDITS_PER_EDITOR).toBe(300);
    expect(grant).toMatchObject({ credits: 1200, key: 'pro:in_1' });
    expect(grant.periodEnd.getTime() - NOW).toBeGreaterThanOrEqual(28 * DAY);
  });

  it('gives nothing to a team without editors', () => {
    expect(proGrantOf({ invoiceId: 'in_1', editors: 0, nowMs: NOW })).toBeNull();
  });

  it('grants through the monthly ledger so a doubled invoice grants once', async () => {
    const keys: string[] = [];
    const grant = async (_org: string, _credits: number, key: string) => {
      const fresh = !keys.includes(key);
      keys.push(key);

      return fresh;
    };

    expect(await grantProCredits(grant, { orgId: 'o', invoiceId: 'in_1', editors: 2, nowMs: NOW })).toBe(true);
    expect(await grantProCredits(grant, { orgId: 'o', invoiceId: 'in_1', editors: 2, nowMs: NOW })).toBe(false);
  });
});
