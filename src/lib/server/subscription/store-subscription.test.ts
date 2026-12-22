import { describe, expect, it } from 'vitest';
import { StripeStatus } from './entitlements';
import {
  applyStoreEvent,
  PutResult,
  storeFactsOf,
  WebhookOutcome,
  type StoreSubscriptionPort,
  type StoreSubscriptionRow
} from './store-subscription';

const ORG = '0b1f6a52-7c1e-4b0e-9d58-3b0a8d9c1e11';
const OTHER_ORG = '5d3f2b9e-1c44-4c33-8a67-9e2f1a0b7c22';
const NOW = Date.parse('2026-12-20T12:00:00Z');
const DAY = 86_400_000;

function memory(seed: StoreSubscriptionRow[] = [], unknownOrgs: string[] = []): StoreSubscriptionPort & { rows: Map<string, StoreSubscriptionRow> } {
  const rows = new Map(seed.map((row) => [row.org_id, row]));

  return {
    rows,
    get: async (orgId) => rows.get(orgId) ?? null,
    put: async (row) => {
      if (unknownOrgs.includes(row.org_id)) {
        return PutResult.UnknownOrg;
      }
      rows.set(row.org_id, row);

      return PutResult.Saved;
    },
    remove: async (orgId) => void rows.delete(orgId)
  };
}

const event = (over: Record<string, unknown> = {}) => ({
  api_version: '1.0',
  event: {
    id: 'evt-1',
    type: 'INITIAL_PURCHASE',
    app_user_id: ORG,
    event_timestamp_ms: NOW,
    store: 'APP_STORE',
    product_id: 'feega_pro_month',
    original_transaction_id: 'tx-1',
    period_type: 'NORMAL',
    purchased_at_ms: NOW,
    expiration_at_ms: NOW + 30 * DAY,
    entitlement_ids: ['pro'],
    ...over
  }
});

const row = (over: Partial<StoreSubscriptionRow> = {}): StoreSubscriptionRow => ({
  org_id: ORG,
  store: 'APP_STORE',
  product_id: 'feega_pro_month',
  original_transaction_id: 'tx-1',
  status: StripeStatus.Active,
  period_type: 'NORMAL',
  expires_at: new Date(NOW + 30 * DAY).toISOString(),
  cancel_at_period_end: false,
  billing_issue_at: null,
  last_event_id: 'evt-0',
  last_event_at_ms: NOW - DAY,
  ...over
});

describe('applyStoreEvent', () => {
  it('an initial purchase opens an active subscription for the org in app_user_id', async () => {
    const port = memory();

    const outcome = await applyStoreEvent(port, event());

    expect(outcome).toBe(WebhookOutcome.Applied);
    expect(port.rows.get(ORG)).toMatchObject({ status: StripeStatus.Active, store: 'APP_STORE', original_transaction_id: 'tx-1', last_event_id: 'evt-1', cancel_at_period_end: false });
  });

  it('an initial purchase in a trial period is trialing', async () => {
    const port = memory();

    await applyStoreEvent(port, event({ period_type: 'TRIAL' }));

    expect(port.rows.get(ORG)?.status).toBe(StripeStatus.Trialing);
  });

  it('the same event delivered twice changes nothing the second time', async () => {
    const port = memory();
    await applyStoreEvent(port, event());

    const outcome = await applyStoreEvent(port, event());

    expect(outcome).toBe(WebhookOutcome.Duplicate);
  });

  it('an event older than the stored one does not roll the subscription back', async () => {
    const port = memory([row({ last_event_at_ms: NOW, last_event_id: 'evt-9' })]);

    const outcome = await applyStoreEvent(port, event({ id: 'evt-late', type: 'EXPIRATION', event_timestamp_ms: NOW - 1000 }));

    expect(outcome).toBe(WebhookOutcome.Duplicate);
    expect(port.rows.get(ORG)?.status).toBe(StripeStatus.Active);
  });

  it('a renewal extends the period, clears the cancel flag and a past billing issue', async () => {
    const port = memory([row({ cancel_at_period_end: true, status: StripeStatus.PastDue, billing_issue_at: new Date(NOW - DAY).toISOString() })]);

    await applyStoreEvent(port, event({ id: 'evt-2', type: 'RENEWAL', expiration_at_ms: NOW + 60 * DAY }));

    expect(port.rows.get(ORG)).toMatchObject({ status: StripeStatus.Active, cancel_at_period_end: false, billing_issue_at: null, expires_at: new Date(NOW + 60 * DAY).toISOString() });
  });

  it('a cancellation keeps access until the period ends', async () => {
    const port = memory([row()]);

    await applyStoreEvent(port, event({ id: 'evt-2', type: 'CANCELLATION', cancel_reason: 'UNSUBSCRIBE' }));

    expect(port.rows.get(ORG)).toMatchObject({ status: StripeStatus.Active, cancel_at_period_end: true });
  });

  it('a cancellation that already expired the subscription, like a refund, ends it now', async () => {
    const port = memory([row()]);

    await applyStoreEvent(port, event({ id: 'evt-2', type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT', expiration_at_ms: NOW }));

    expect(port.rows.get(ORG)?.status).toBe(StripeStatus.Canceled);
  });

  it('an uncancellation turns auto-renew back on', async () => {
    const port = memory([row({ cancel_at_period_end: true })]);

    await applyStoreEvent(port, event({ id: 'evt-2', type: 'UNCANCELLATION' }));

    expect(port.rows.get(ORG)?.cancel_at_period_end).toBe(false);
  });

  it('a billing issue marks the subscription past due from the event time', async () => {
    const port = memory([row()]);

    await applyStoreEvent(port, event({ id: 'evt-2', type: 'BILLING_ISSUE' }));

    expect(port.rows.get(ORG)).toMatchObject({ status: StripeStatus.PastDue, billing_issue_at: new Date(NOW).toISOString() });
  });

  it('an expiration ends the subscription', async () => {
    const port = memory([row()]);

    await applyStoreEvent(port, event({ id: 'evt-2', type: 'EXPIRATION', expiration_at_ms: NOW }));

    expect(port.rows.get(ORG)?.status).toBe(StripeStatus.Canceled);
  });

  it('the expiration of an older purchase does not end the current one', async () => {
    const port = memory([row({ original_transaction_id: 'tx-2' })]);

    const outcome = await applyStoreEvent(port, event({ id: 'evt-2', type: 'EXPIRATION', original_transaction_id: 'tx-1' }));

    expect(outcome).toBe(WebhookOutcome.Ignored);
    expect(port.rows.get(ORG)?.status).toBe(StripeStatus.Active);
  });

  it('a product change swaps the product and keeps the subscription active', async () => {
    const port = memory([row()]);

    await applyStoreEvent(port, event({ id: 'evt-2', type: 'PRODUCT_CHANGE', product_id: 'feega_pro_year', expiration_at_ms: NOW + 365 * DAY }));

    expect(port.rows.get(ORG)).toMatchObject({ product_id: 'feega_pro_year', status: StripeStatus.Active });
  });

  it('an extension moves the end date', async () => {
    const port = memory([row()]);

    await applyStoreEvent(port, event({ id: 'evt-2', type: 'SUBSCRIPTION_EXTENDED', expiration_at_ms: NOW + 90 * DAY }));

    expect(port.rows.get(ORG)?.expires_at).toBe(new Date(NOW + 90 * DAY).toISOString());
  });

  it('a pause does not revoke access', async () => {
    const port = memory([row()]);

    const outcome = await applyStoreEvent(port, event({ id: 'evt-2', type: 'SUBSCRIPTION_PAUSED' }));

    expect(outcome).toBe(WebhookOutcome.Ignored);
    expect(port.rows.get(ORG)?.status).toBe(StripeStatus.Active);
  });

  it('a transfer moves the subscription to the org that received it', async () => {
    const port = memory([row({ org_id: OTHER_ORG })]);

    await applyStoreEvent(port, event({ id: 'evt-2', type: 'TRANSFER', app_user_id: undefined, transferred_from: [OTHER_ORG], transferred_to: [ORG] }));

    expect(port.rows.has(OTHER_ORG)).toBe(false);
    expect(port.rows.get(ORG)).toMatchObject({ org_id: ORG, original_transaction_id: 'tx-1', last_event_id: 'evt-2' });
  });

  it('events that Stripe produced are ignored: Stripe is read from its own tables', async () => {
    const port = memory();

    const outcome = await applyStoreEvent(port, event({ store: 'STRIPE' }));

    expect(outcome).toBe(WebhookOutcome.Ignored);
    expect(port.rows.size).toBe(0);
  });

  it('an event for another entitlement is ignored', async () => {
    const outcome = await applyStoreEvent(memory(), event({ entitlement_ids: ['other'] }));

    expect(outcome).toBe(WebhookOutcome.Ignored);
  });

  it('an anonymous app_user_id is ignored', async () => {
    const outcome = await applyStoreEvent(memory(), event({ app_user_id: '$RCAnonymousID:abc' }));

    expect(outcome).toBe(WebhookOutcome.Ignored);
  });

  it('an org that does not exist is ignored so the retries stop', async () => {
    const outcome = await applyStoreEvent(memory([], [ORG]), event());

    expect(outcome).toBe(WebhookOutcome.Ignored);
  });

  it('a body that is not a RevenueCat event is invalid', async () => {
    expect(await applyStoreEvent(memory(), { hello: 'world' })).toBe(WebhookOutcome.Invalid);
  });

  it('the dashboard test event is acknowledged without a write', async () => {
    const port = memory();

    const outcome = await applyStoreEvent(port, event({ type: 'TEST', app_user_id: 'test-user' }));

    expect(outcome).toBe(WebhookOutcome.Ignored);
    expect(port.rows.size).toBe(0);
  });
});

describe('storeFactsOf', () => {
  it('an active row that passed its end date no longer grants access, even if the expiration never arrived', () => {
    const facts = storeFactsOf(row({ expires_at: new Date(NOW - DAY).toISOString() }), NOW);

    expect(facts.status).toBe(StripeStatus.Canceled);
  });

  it('a cancelled-at-period-end row carries the end date', () => {
    const facts = storeFactsOf(row({ cancel_at_period_end: true }), NOW);

    expect(facts).toMatchObject({ status: StripeStatus.Active, endsAt: row().expires_at, editors: 1 });
  });
});
