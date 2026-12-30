import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined>, teams: null as unknown }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/subscription/store', () => ({ subscriptionStore: () => ({ ofOrg: async () => mocks.teams }) }));

import { syncedRow } from '$lib/server/subscription/testing/synced-row';
import { accessFor } from '$lib/server/cloud-sandbox/edit-gate';
import { orgHasCloud } from '$lib/server/library/cloud-entitlement';
import { editorSeatGate, SeatGate } from '$lib/server/team/seat-billing';
import { Access } from '$lib/credits-view';
import { fakeDb } from './testing/fake-db';
import { allows, CloudAction, paidSeats, planOf, PlanState } from './plan';

const ORG = 'org-1';
const DAY_MS = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString();

const webPlan = (row: Record<string, unknown> = {}) => ({ org_id: ORG, kind: 'ai_credits', status: 'active', price_lookup_key: 'feega_credits_20_eur', payment_failed_at: null, ...row });
const storeGrant = (days: number) => ({ id: 'g1', org_id: ORG, kind: 'grant', source: 'monthly_credits', stripe_invoice_id: 'rc:tx-1', amount: 1300, expires_at: inDays(days) });

const editors = ['owner', 'developer', 'developer'].map((role, i) => ({ org_id: ORG, user_id: `u${i}`, role, created_at: `2026-01-0${i + 1}` }));

const world = (tables: { web?: Record<string, unknown>[]; store?: Record<string, unknown>[] } = {}) => fakeDb({ orgs: [{ id: ORG }], orgs_members: editors, billing_addon_subscriptions: tables.web ?? [], credit_ledger: tables.store ?? [] });

beforeEach(() => {
  mocks.env.FREE_CLOUD_UNTIL = '';
  mocks.env.STRIPE_PRICE_CLOUD_MONTHLY = 'price_m';
  mocks.teams = null;
});

describe('a team on a monthly Cloud plan', () => {
  it.each([
    ['bought on the web', { web: [webPlan()] }],
    ['bought in the App Store', { store: [storeGrant(10)] }],
    ['whose payment failed two days ago', { web: [webPlan({ status: 'past_due', payment_failed_at: inDays(-2) })] }]
  ])('%s shares with any number of editors', async (_name, tables) => {
    const db = world(tables);
    const plan = await planOf(db, ORG);

    expect(plan.state).toBe(PlanState.CloudPaid);
    expect([CloudAction.ShareLink, CloudAction.ShareOrg, CloudAction.UseCloud, CloudAction.ClientPreview].every((action) => allows(plan, action, 'developer'))).toBe(true);
    expect(paidSeats(plan)).toBe(Infinity);
    expect(await editorSeatGate(db as never, ORG)).toBe(SeatGate.Included);
    expect(await orgHasCloud(db, ORG)).toBe(true);
  });

  it.each([
    ['no plan', {}],
    ['an expired App Store plan', { store: [storeGrant(-1)] }],
    ['a canceled web plan', { web: [webPlan({ status: 'canceled' })] }],
    ['a payment that failed past the grace days', { web: [webPlan({ status: 'past_due', payment_failed_at: inDays(-8) })] }]
  ])('stops sharing with %s', async (_name, tables) => {
    const db = world(tables);
    const plan = await planOf(db, ORG);

    expect(plan.state).toBe(PlanState.TeamUnpaid);
    expect(allows(plan, CloudAction.ShareLink, 'owner')).toBe(false);
    expect(await editorSeatGate(db as never, ORG)).toBe(SeatGate.Free);
    expect(await orgHasCloud(db, ORG)).toBe(false);
  });
});

describe('a team that still has Feega Teams', () => {
  it('stays on it, seat by seat, also with a Cloud plan', async () => {
    mocks.teams = syncedRow({ price_id: 'price_m', item_quantity: 3 });
    const db = world({ web: [webPlan()] });

    expect((await planOf(db, ORG)).state).toBe(PlanState.TeamPaid);
    expect(await editorSeatGate(db as never, ORG)).toBe(SeatGate.Charged);
  });

  it('keeps editing on its Cloud plan when the Teams payment fails', async () => {
    mocks.teams = syncedRow({ price_id: 'price_m', item_quantity: 3, status: 'unpaid' });
    const db = world({ web: [webPlan()] });

    expect((await planOf(db, ORG)).state).toBe(PlanState.CloudPaid);
    expect(await accessFor(db, ORG, 'u2')).toBe(Access.Full);
    expect(await accessFor(world(), ORG, 'u2')).toBe(Access.ReadAndExport);
  });
});
