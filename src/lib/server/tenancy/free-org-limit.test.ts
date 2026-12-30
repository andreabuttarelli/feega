import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { isOrgFree } from './free-org-limit';

const ORG = 'org-1';

const orgWith = (source: string) => fakeDb({ credit_ledger: [{ org_id: ORG, source }] });

describe('isOrgFree', () => {
  it.each([
    ['promo', true],
    ['monthly_credits', false],
    ['subscription_renewal', false],
    ['one_time_purchase', false]
  ])('an org credited by %s is free: %s', async (source, free) => {
    expect(await isOrgFree(orgWith(source) as never, ORG)).toBe(free);
  });
});
