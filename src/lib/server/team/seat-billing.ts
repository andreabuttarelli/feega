import type { Db } from '$lib/server/db/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SEAT_ROLES } from '$lib/org-roles';
import type { CloudInterval } from '$lib/cloud-pricing';
import type { Currency } from '../../../../packages/pricing/src/currency';
import { PLAN } from '$lib/credit-ladder';
import { SeatProration, seatSubscriptionOf, type SeatSubscription } from '$lib/server/subscription/synced-subscription';
import { cloudPlanActive } from '$lib/server/ai-credits/cloud-plan';
import { subscriptionStore } from '$lib/server/subscription/store';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';

export enum SeatSync {
  Unbilled = 'unbilled',
  Legacy = 'legacy',
  Unchanged = 'unchanged',
  Synced = 'synced',
  Charged = 'charged',
  Busy = 'busy',
  Failed = 'failed'
}

export enum SeatGate {
  Free = 'free',
  Charged = 'charged',
  Included = 'included',
  PastDue = 'past_due'
}

export enum SeatBilling {
  Free = 'free',
  PerEditor = 'per_editor',
  Legacy = 'legacy'
}

export type SeatStatus = {
  editors: number;
  paid: boolean;
  billing: SeatBilling;
  pastDue: boolean;
  unpaid: boolean;
  grandfathered: boolean;
  endsAt: string | null;
  renewsAt: string | null;
  interval: CloudInterval | null;
  currency: Currency | null;
  pricePerEditor: number;
  seatsPaid: number | null;
  seatsPaidUntil: string | null;
};

export type SeatCounts = { quantity: number; paid: number; editors: number };

export type SeatStep = { quantity: number; proration: SeatProration };

type OrgSeats = {
  editor_seats_grandfathered_at?: string | null;
  seats_paid?: number | null;
  seats_paid_until?: string | null;
};

export const RECONCILE_BATCH = 40;

const NONE = SeatProration.None;
const INVOICE = SeatProration.Invoice;

const PAID_SEATS_USE = 'src/lib/server/team/seat-billing.ts — recordPaidSeats';

const client = (db: Db) => db as unknown as SupabaseClient;

const stripeApi = () => import('$lib/server/stripe');

type SyncedSeats = { subscriptionId: string; sub: SeatSubscription };

async function syncedSeats(db: Db, orgId: string): Promise<SyncedSeats | null> {
  const row = await subscriptionStore(db).ofOrg(orgId);

  return row ? { subscriptionId: row.id, sub: seatSubscriptionOf(row, Date.now()) } : null;
}

export async function editorCount(db: Db, orgId: string): Promise<number> {
  const { data, error } = await client(db).from('orgs_members').select('role').eq('org_id', orgId).in('role', [...SEAT_ROLES]);
  if (error) {
    throw error;
  }
  return (data ?? []).length;
}

async function orgSeats(db: Db, orgId: string): Promise<OrgSeats> {
  const { data, error } = await client(db)
    .from('orgs')
    .select('editor_seats_grandfathered_at, seats_paid, seats_paid_until')
    .eq('id', orgId)
    .maybeSingle();
  if (error) {
    throw new Error(`seat state unreadable for ${orgId}: ${error.message}`);
  }
  return (data as OrgSeats | null) ?? {};
}

const samePeriod = (org: OrgSeats, sub: SeatSubscription) =>
  !!org.seats_paid_until && !!sub.periodEnd && new Date(org.seats_paid_until).getTime() === new Date(sub.periodEnd).getTime();

function paidThisPeriod(org: OrgSeats, sub: SeatSubscription): number {
  const recorded = org.seats_paid != null && (samePeriod(org, sub) || !sub.periodEnd);
  return recorded ? Math.max(org.seats_paid ?? 0, sub.quantity) : sub.quantity;
}

const LOCK_MS = 30_000;
const LOCK_TRIES = 20;
const LOCK_WAIT_MS = 100;

type SeatRpc = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };

const seatRpc = (): SeatRpc => createServiceRoleDb(SERVICE_ROLE_USES.find((u) => u.path.startsWith(PAID_SEATS_USE))!) as unknown as SeatRpc;

async function called(rpc: SeatRpc, name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await rpc.rpc(name, args);
  if (error) {
    throw new Error(`${name}: ${error.message}`);
  }
  return data;
}

async function claimed(rpc: SeatRpc, orgId: string): Promise<boolean> {
  for (let i = 0; i < LOCK_TRIES; i++) {
    if ((await called(rpc, 'claim_seat_sync', { p_org_id: orgId, p_ms: LOCK_MS })) === true) {
      return true;
    }
    await new Promise((done) => setTimeout(done, LOCK_WAIT_MS));
  }
  return false;
}

const recordPaidSeats = (rpc: SeatRpc, orgId: string, seats: number, until: string | null) =>
  called(rpc, 'record_paid_seats', { p_org_id: orgId, p_seats: seats, p_until: until });

export function seatSteps({ quantity, paid, editors }: SeatCounts): SeatStep[] {
  if (editors === quantity) {
    return [];
  }
  if (editors < quantity) {
    return [{ quantity: editors, proration: NONE }];
  }

  const steps: SeatStep[] = [];
  const restored = Math.min(editors, paid);
  if (restored > quantity) {
    steps.push({ quantity: restored, proration: NONE });
  }
  if (editors > Math.max(quantity, paid)) {
    steps.push({ quantity: editors, proration: INVOICE });
  }
  return steps;
}

export async function syncSeats(db: Db, orgId: string): Promise<SeatSync> {
  if (!(await syncedSeats(db, orgId))) {
    return SeatSync.Unbilled;
  }

  const rpc = seatRpc();
  if (!(await claimed(rpc, orgId))) {
    console.error('[seats] another seat change is still running, the reconcile cron retries', orgId);
    return SeatSync.Busy;
  }
  try {
    return await syncLocked(db, rpc, orgId);
  } finally {
    await called(rpc, 'release_seat_sync', { p_org_id: orgId }).catch((e) => console.error('[seats] lock not released, it expires on its own', orgId, e));
  }
}

async function syncLocked(db: Db, rpc: SeatRpc, orgId: string): Promise<SeatSync> {
  const synced = await syncedSeats(db, orgId);
  if (!synced) {
    return SeatSync.Unbilled;
  }
  const { subscriptionId, sub } = synced;
  const org = await orgSeats(db, orgId);
  const editors = await editorCount(db, orgId);

  try {
    const { setSeatQuantity } = await stripeApi();
    if (!sub.perEditor) {
      return SeatSync.Legacy;
    }

    const paid = paidThisPeriod(org, sub);
    const steps = seatSteps({ quantity: sub.quantity, paid, editors });
    if (!steps.length) {
      return SeatSync.Unchanged;
    }

    await recordPaidSeats(rpc, orgId, paid, sub.periodEnd);
    for (const step of steps) {
      const charge = step.proration === INVOICE && step.quantity > sub.quantity;
      await setSeatQuantity(subscriptionId, sub.itemId, step.quantity, charge ? INVOICE : NONE);
    }
    await recordPaidSeats(rpc, orgId, Math.max(paid, ...steps.map((s) => s.quantity)), sub.periodEnd);
    return steps.some((s) => s.proration === INVOICE) ? SeatSync.Charged : SeatSync.Synced;
  } catch (e) {
    console.error('[seats] quantity not synced, the reconcile cron retries', orgId, e);
    return SeatSync.Failed;
  }
}

const GATE_OF = (sub: SeatSubscription): SeatGate => (sub.perEditor ? SeatGate.Charged : SeatGate.Included);

export async function editorSeatGate(db: Db, orgId: string): Promise<SeatGate> {
  const synced = await syncedSeats(db, orgId);
  if (synced?.sub.paid) {
    return GATE_OF(synced.sub);
  }
  if (await cloudPlanActive(db, orgId)) {
    return SeatGate.Included;
  }

  return synced ? SeatGate.PastDue : SeatGate.Free;
}

export async function seatStatus(db: Db, orgId: string): Promise<SeatStatus> {
  const [org, editors, synced] = await Promise.all([orgSeats(db, orgId), editorCount(db, orgId), syncedSeats(db, orgId)]);
  const sub = synced?.sub ?? null;
  const billing = !synced ? SeatBilling.Free : sub!.perEditor ? SeatBilling.PerEditor : SeatBilling.Legacy;

  return {
    editors,
    paid: !!synced,
    billing,
    pastDue: sub?.status === 'past_due',
    unpaid: sub?.status === 'unpaid',
    grandfathered: !!org.editor_seats_grandfathered_at,
    endsAt: sub?.endsAt ?? null,
    renewsAt: sub?.periodEnd ?? null,
    interval: sub?.interval ?? null,
    currency: sub?.currency ?? null,
    pricePerEditor: PLAN.price,
    seatsPaid: org.seats_paid ?? null,
    seatsPaidUntil: org.seats_paid_until ?? null
  };
}

export async function syncedOrLogged(db: Db, orgId: string): Promise<SeatSync> {
  try {
    return await syncSeats(db, orgId);
  } catch (e) {
    console.error('[seats] seat state unreadable after a member change, the reconcile cron retries', orgId, e);
    return SeatSync.Failed;
  }
}
