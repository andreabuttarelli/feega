import { describe, expect, it } from 'vitest';
import { PRO_TRY_CREDITS, PRO_TRY_HOURS } from '$lib/pro-credits';
import { grantProCredits, grantProTry, proGrantOf } from './pro-credits';

const NOW = Date.UTC(2026, 11, 22);
const DAY = 86_400_000;

describe('Pro includes no monthly credits', () => {
  it('grants nothing for any number of editors', async () => {
    const grants: unknown[] = [];

    expect(proGrantOf({ orgId: 'o', invoiceId: 'in_1', editors: 4, nowMs: NOW, subscriptionEndsAt: new Date(NOW + 20 * DAY) })).toBeNull();
    expect(await grantProCredits(async (...args) => (grants.push(args), true), { orgId: 'o', invoiceId: 'in_1', editors: 4, nowMs: NOW, subscriptionEndsAt: null })).toBe(false);
    expect(grants).toHaveLength(0);
  });
});

describe('the hours Pro gives to try Cloud', () => {
  it('are five hours of machine, once per team, under the key pro-try:<org>', async () => {
    const calls: { fn: string; args: Record<string, unknown> }[] = [];
    const db = { rpc: async (fn: string, args: Record<string, unknown>) => (calls.push({ fn, args }), { data: 'saved', error: null }) };

    await grantProTry(db, 'org-1', NOW);

    expect(PRO_TRY_HOURS).toBe(5);
    expect(calls).toHaveLength(1);
    expect(calls[0].fn).toBe('grant_store_trial_credits');
    expect(calls[0].args).toMatchObject({ _org_id: 'org-1', _credits: PRO_TRY_CREDITS, _transaction_id: 'pro-try:org-1' });
  });

  it('says false when the team already had them', async () => {
    const db = { rpc: async () => ({ data: 'trial_used', error: null }) };

    expect(await grantProTry(db, 'org-1', NOW)).toBe(false);
  });
});
