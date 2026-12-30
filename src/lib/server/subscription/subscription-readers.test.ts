import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { viewDb } from '$lib/server/testing/view-db';

const mocks = vi.hoisted(() => ({ env: { STRIPE_PRICE_CLOUD_MONTHLY: 'price_pro' } as Record<string, string> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

import { cloudSeats } from '$lib/server/cloud/plan';
import { orgHasCloud } from '$lib/server/library/cloud-entitlement';
import { orgBillingById } from '$lib/server/org-billing';
import { addOnStore } from '$lib/server/ai-credits/addon-store';
import { AddOnKind } from '$lib/credit-plans';
import { subscriptionStore } from './store';
import { syncedRow } from './testing/synced-row';

enum Means {
  Pro = 'pro',
  CreditsOnly = 'credits_only',
  EverySubscription = 'every_subscription'
}

const SUBSCRIPTION_READERS: Record<string, Means> = {
  'src/lib/server/subscription/store.ts': Means.Pro,
  'src/lib/server/org-billing.ts': Means.Pro,
  'src/lib/server/subscription/manage.ts': Means.Pro,
  'src/lib/server/cloud/plan.ts': Means.Pro,
  'src/lib/server/library/cloud-entitlement.ts': Means.Pro,
  'src/lib/server/team/seat-billing.ts': Means.Pro,
  'src/lib/server/subscription/stripe-subscription.ts': Means.Pro,
  'src/lib/server/ai-credits/addon-store.ts': Means.CreditsOnly,
  'src/lib/server/ai-credits/cloud-plan.ts': Means.CreditsOnly,
  'src/lib/server/cloud/bought-tier.ts': Means.CreditsOnly,
  'src/lib/server/subscription/signals-db.ts': Means.CreditsOnly,
  'src/lib/server/subscription/yearly-credits-db.ts': Means.Pro,
  'src/lib/server/settings/pages/billing.ts': Means.CreditsOnly,
  'src/routes/api/v1/me/credits/+server.ts': Means.CreditsOnly,
  'src/routes/api/v1/billing/credit-plan/+server.ts': Means.CreditsOnly,
  'src/lib/server/ai-credits/paid-plans.ts': Means.CreditsOnly,
  'src/lib/server/ai-credits/plan-deps.ts': Means.CreditsOnly,
  'src/lib/server/ai-credits/stripe-plans.ts': Means.CreditsOnly,
  'src/lib/server/account/delete-account.ts': Means.EverySubscription,
  'src/lib/server/admin/billing-stripe.ts': Means.EverySubscription,
  'src/lib/server/stripe.ts': Means.EverySubscription,
  'src/routes/api/v1/billing/seats/reconcile/+server.ts': Means.Pro,
  'src/lib/server/db/service-role-uses.ts': Means.EverySubscription
};

const READS_SUBSCRIPTIONS = /subscriptionStore\(|addOnStore\(|billing_subscriptions|billing_addon_subscriptions|stripe\(\)\.subscriptions|stripe\.subscriptions|client\.subscriptions|\.subscriptions\.(list|update|retrieve)/;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === 'testing' ? [] : sourceFiles(path);
    }

    return /\.(ts|svelte)$/.test(name) && !/\.test\.ts$|database\.types/.test(name) ? [path] : [];
  });

const ORG = 'org-1';
const PRO = syncedRow({ org_id: ORG, id: 'sub_pro', price_id: 'price_pro', item_quantity: 3, editors: 3, period_end: '2099-01-01T00:00:00+00:00' });
const CREDITS = { org_id: ORG, kind: AddOnKind.AiCredits, id: 'sub_credits', customer_id: 'cus_1', status: 'active', price_id: 'price_credits' };

const bothPresent = () => viewDb({ billing_subscriptions: [PRO], billing_addon_subscriptions: [CREDITS], orgs: [{ id: ORG, name: 'Acme', stripe_customer_id: 'cus_1' }] });

describe('who reads subscriptions', () => {
  it('has every reader of subscriptions in the table above, saying which subscription it means', () => {
    const root = process.cwd();
    const readers = sourceFiles(join(root, 'src')).filter((path) => READS_SUBSCRIPTIONS.test(readFileSync(path, 'utf8'))).map((path) => relative(root, path));

    expect(readers.sort()).toEqual(Object.keys(SUBSCRIPTION_READERS).sort());
  });
});

describe('a team with Pro and a credits subscription', () => {
  it('reads Pro through the Pro store, never the credits one', async () => {
    const db = bothPresent();

    const row = await subscriptionStore(db as never).ofOrg(ORG);

    expect(row?.id).toBe('sub_pro');
    expect(db.read).toEqual(['billing_subscriptions']);
  });

  it('reads the credits subscription through its own store, asking for the kind', async () => {
    const db = bothPresent();

    const row = await addOnStore(db as never).ofOrg(ORG, AddOnKind.AiCredits);

    expect(row?.id).toBe('sub_credits');
  });

  it('bills Pro seats, not the credits subscription', async () => {
    const db = bothPresent();

    expect((await orgBillingById(db, ORG))?.subscriptionId).toBe('sub_pro');
    expect(await cloudSeats(db, ORG)).toBe(3);
    expect(await orgHasCloud(db, ORG)).toBe(true);
    expect(db.read.filter((view) => view === 'billing_addon_subscriptions')).toEqual([]);
  });

  it('has Cloud but no Pro seats when it has only the credits subscription', async () => {
    const db = viewDb({ billing_subscriptions: [], billing_addon_subscriptions: [CREDITS], orgs: [{ id: ORG, name: 'Acme', stripe_customer_id: 'cus_1' }] });

    expect((await orgBillingById(db, ORG))?.subscriptionId).toBeNull();
    expect(await cloudSeats(db, ORG)).toBe(0);
    expect(await orgHasCloud(db, ORG)).toBe(true);
  });
});
