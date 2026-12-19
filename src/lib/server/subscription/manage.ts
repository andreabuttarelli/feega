import type { SupabaseClient } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';
import type { OrgBilling } from '$lib/server/org-billing';
import { CloudInterval } from '$lib/cloud-pricing';
import { SubscriptionChange } from '$lib/subscription';
import { bandLines, type BandLine } from '../../../../packages/pricing/src/bands';
import { cancelSubscriptionAtPeriodEnd } from '$lib/server/stripe';
import { SEAT_ROLES, type OrgRole } from '$lib/org-roles';
import { freeWindowOpen } from '$lib/server/cloud/free-window';
import { entitlementsOf, type Entitlements, type SubscriptionFacts } from './entitlements';
import { invoiceOnInterval, nextInvoice, planIntervalChange, readSubscription, resumeSubscription, type InvoicePreview, type SubscriptionView } from './stripe-subscription';

export { SubscriptionChange };

export type ChangeRequest = { change: SubscriptionChange; interval?: CloudInterval };

export type ChangePreview = { from: number; to: number; currency: string; effectiveAt: string | null };

export type EditorRow = { userId: string; email: string; name: string | null; role: OrgRole };

export type SubscriptionOverview = {
  entitlements: Entitlements;
  currency: string | null;
  interval: CloudInterval | null;
  pendingInterval: CloudInterval | null;
  renewsAt: string | null;
  editorsBilled: number;
  editors: EditorRow[];
  bands: BandLine[];
  invoice: InvoicePreview | null;
};

export enum ChangeRefusal {
  NoSubscription = 'no_subscription',
  NoPrice = 'no_price',
  BadChange = 'bad_change'
}

export class ChangeRefused extends Error {
  constructor(readonly refusal: ChangeRefusal) {
    super(refusal);
  }
}

type MemberRow = { user_id: string; role: OrgRole; profiles: { email: string; name: string | null } };

async function editorsOf(db: Db, orgId: string): Promise<EditorRow[]> {
  const { data, error } = await (db as unknown as SupabaseClient)
    .from('orgs_members')
    .select('user_id, role, profiles!inner(email, name)')
    .eq('org_id', orgId)
    .in('role', [...SEAT_ROLES]);
  if (error) {
    throw error;
  }

  return ((data ?? []) as unknown as MemberRow[]).map((row) => ({ userId: row.user_id, role: row.role, email: row.profiles.email, name: row.profiles.name }));
}

export function entitlementsOfFacts(facts: SubscriptionFacts | null, nowMs: number): Entitlements {
  return entitlementsOf({ facts, freeWindowOpen: freeWindowOpen(nowMs), nowMs });
}

async function invoiceOrNull(view: SubscriptionView): Promise<InvoicePreview | null> {
  try {
    return await nextInvoice(view);
  } catch (e) {
    console.error('[subscription] next invoice unreadable', view.id, e);
    return null;
  }
}

export async function overviewOf(db: Db, orgId: string, subscriptionId: string | null, nowMs: number = Date.now()): Promise<SubscriptionOverview> {
  const editors = await editorsOf(db, orgId);
  if (!subscriptionId) {
    return { entitlements: entitlementsOfFacts(null, nowMs), currency: null, interval: null, pendingInterval: null, renewsAt: null, editorsBilled: 0, editors, bands: [], invoice: null };
  }

  const view = await readSubscription(subscriptionId);

  return {
    entitlements: entitlementsOfFacts(view.facts, nowMs),
    currency: view.currency,
    interval: view.interval,
    pendingInterval: view.pendingInterval,
    renewsAt: view.facts.periodEndsAt,
    editorsBilled: view.facts.editors,
    editors,
    bands: bandLines(view.facts.editors, view.interval ?? CloudInterval.Monthly),
    invoice: await invoiceOrNull(view)
  };
}

async function viewOf(billing: OrgBilling): Promise<SubscriptionView> {
  if (!billing.subscriptionId) {
    throw new ChangeRefused(ChangeRefusal.NoSubscription);
  }

  return readSubscription(billing.subscriptionId);
}

const PREVIEWERS: Record<SubscriptionChange, (view: SubscriptionView, request: ChangeRequest) => Promise<ChangePreview>> = {
  [SubscriptionChange.Interval]: async (view, { interval }) => {
    if (!interval) {
      throw new ChangeRefused(ChangeRefusal.BadChange);
    }
    const [current, next] = await Promise.all([nextInvoice(view), invoiceOnInterval(view, interval)]);

    return { from: current.total, to: next.total, currency: current.currency, effectiveAt: view.facts.periodEndsAt };
  },
  [SubscriptionChange.Cancel]: async (view) => {
    const current = await nextInvoice(view);

    return { from: current.total, to: 0, currency: current.currency, effectiveAt: view.facts.periodEndsAt };
  },
  [SubscriptionChange.Resume]: async (view) => {
    const resumed = await nextInvoice(view, { cancelAtPeriodEnd: false });

    return { from: 0, to: resumed.total, currency: resumed.currency, effectiveAt: view.facts.periodEndsAt };
  }
};

export async function previewChange(billing: OrgBilling, request: ChangeRequest): Promise<ChangePreview> {
  return PREVIEWERS[request.change](await viewOf(billing), request);
}

const APPLIERS: Record<SubscriptionChange, (view: SubscriptionView, request: ChangeRequest) => Promise<void>> = {
  [SubscriptionChange.Interval]: async (view, { interval }) => {
    if (!interval) {
      throw new ChangeRefused(ChangeRefusal.BadChange);
    }
    await planIntervalChange(view, interval);
  },
  [SubscriptionChange.Cancel]: async (view) => {
    await cancelSubscriptionAtPeriodEnd(view.id, {});
  },
  [SubscriptionChange.Resume]: async (view) => {
    await resumeSubscription(view.id);
  }
};

export async function applyChange(billing: OrgBilling, request: ChangeRequest): Promise<void> {
  await APPLIERS[request.change](await viewOf(billing), request);
}
