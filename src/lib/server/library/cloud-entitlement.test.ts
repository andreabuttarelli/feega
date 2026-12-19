import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: { STRIPE_PRICE_CLOUD_MONTHLY: 'price_m', STRIPE_PRICE_CLOUD_ANNUAL: 'price_a' } }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { syncedRow } from '$lib/server/subscription/testing/synced-row';
import { orgHasCloud } from './cloud-entitlement';

const ORG = 'org-1';

const dbWith = (...rows: ReturnType<typeof syncedRow>[]) => fakeDb({ billing_subscriptions: rows });

describe('orgHasCloud', () => {
  it('is true for an active subscription on a Cloud price, read from the synced tables', async () => {
    expect(await orgHasCloud(dbWith(syncedRow({ org_id: ORG, status: 'active' })), ORG)).toBe(true);
  });

  it('is true while the Cloud trial runs', async () => {
    expect(await orgHasCloud(dbWith(syncedRow({ org_id: ORG, status: 'trialing' })), ORG)).toBe(true);
  });

  it('is false when the subscription is past due or on a price outside Cloud', async () => {
    expect(await orgHasCloud(dbWith(syncedRow({ org_id: ORG, status: 'past_due' })), ORG)).toBe(false);
    expect(await orgHasCloud(dbWith(syncedRow({ org_id: ORG, price_id: 'price_old' })), ORG)).toBe(false);
  });

  it('is false for an org that never subscribed', async () => {
    expect(await orgHasCloud(dbWith(), ORG)).toBe(false);
  });
});
