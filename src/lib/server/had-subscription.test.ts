import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { on, startFakeStripe, type FakeStripe } from '$lib/server/subscription/testing/fake-stripe';

const mocks = vi.hoisted(() => ({ env: { STRIPE_SECRET_KEY: 'sk_test_fake' } as Record<string, string> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('./supabase-admin', () => ({ createAdminClient: () => ({}) }));

import { hadSubscription } from './stripe';
import { AddOnKind, plansOf } from '$lib/credit-plans';

const CREDITS = plansOf(AddOnKind.AiCredits)[0].lookupKeys.eur;

const subscription = (id: string, lookupKey: string | null, metadata: Record<string, string> = {}) => ({
  object: 'subscription',
  id,
  metadata,
  items: { object: 'list', data: [{ object: 'subscription_item', id: `si_${id}`, price: { object: 'price', id: `price_${id}`, lookup_key: lookupKey } }] }
});

let fake: FakeStripe;

beforeAll(async () => {
  fake = await startFakeStripe();
  mocks.env.STRIPE_API_URL = fake.url;
});

afterAll(() => fake.close());

beforeEach(() => fake.routes.clear());

const listing = (...subscriptions: unknown[]) => on(fake, 'GET', '/v1/subscriptions', { object: 'list', data: subscriptions, has_more: false });

describe('whether a customer has had a Pro subscription, so as to offer the trial once', () => {
  it('is no for a customer who only ever bought AI credits', async () => {
    listing(subscription('sub_credits', CREDITS, { feega_kind: 'ai_credits' }));

    expect(await hadSubscription('cus_1')).toBe(false);
  });

  it('is yes for a customer who had Pro, with or without credits beside it', async () => {
    listing(subscription('sub_credits', CREDITS), subscription('sub_pro', 'feega_pro_bands_monthly_eur_v2'));

    expect(await hadSubscription('cus_1')).toBe(true);
  });

  it('is no for a customer who never subscribed', async () => {
    listing();

    expect(await hadSubscription('cus_1')).toBe(false);
  });
});
