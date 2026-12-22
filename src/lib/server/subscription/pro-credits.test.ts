import { describe, expect, it } from 'vitest';
import { PRO_CREDITS_PER_EDITOR, grantProCredits, proGrantOf } from './pro-credits';

const NOW = Date.UTC(2026, 11, 22);
const DAY = 86_400_000;

describe('the credits Pro includes', () => {
  it('gives 300 credits for each editor, keyed by the invoice', () => {
    const grant = proGrantOf({ orgId: 'o', invoiceId: 'in_1', editors: 4, nowMs: NOW, subscriptionEndsAt: new Date(NOW + 20 * DAY) })!;

    expect(PRO_CREDITS_PER_EDITOR).toBe(300);
    expect(grant).toMatchObject({ credits: 1200, key: 'pro:in_1', periodKey: `pro:o:${new Date(NOW + 20 * DAY).getTime()}` });
    expect(grant.periodEnd.getTime()).toBe(NOW + 20 * DAY);
  });

  it('gives nothing to a team without editors', () => {
    expect(proGrantOf({ orgId: 'o', invoiceId: 'in_1', editors: 0, nowMs: NOW, subscriptionEndsAt: null })).toBeNull();
  });

  it('falls back to the calendar month of the invoice when the subscription end is unknown', () => {
    expect(proGrantOf({ orgId: 'o', invoiceId: 'in_1', editors: 1, nowMs: NOW, subscriptionEndsAt: null })!.periodKey).toBe('pro:o:2026-12');
  });

  it('caps the credits at a month when the subscription runs for a year', () => {
    const grant = proGrantOf({ orgId: 'o', invoiceId: 'in_1', editors: 1, nowMs: NOW, subscriptionEndsAt: new Date(NOW + 300 * DAY) })!;

    expect(grant.periodEnd.getTime() - NOW).toBeLessThanOrEqual(31 * DAY);
  });

  it('grants through the monthly ledger so a doubled invoice grants once', async () => {
    const keys: string[] = [];
    const grant = async (_org: string, _credits: number, key: string) => {
      const fresh = !keys.includes(key);
      keys.push(key);

      return fresh;
    };

    expect(await grantProCredits(grant, { orgId: 'o', invoiceId: 'in_1', editors: 2, nowMs: NOW, subscriptionEndsAt: null })).toBe(true);
    expect(await grantProCredits(grant, { orgId: 'o', invoiceId: 'in_1', editors: 2, nowMs: NOW, subscriptionEndsAt: null })).toBe(false);
  });
});
