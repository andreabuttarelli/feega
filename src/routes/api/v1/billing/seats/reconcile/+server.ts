import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cronAuthorized } from '$lib/server/cron-auth';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { RECONCILE_BATCH, SeatSync, syncSeats } from '$lib/server/team/seat-billing';
import { tellOwnerOfSeat } from '$lib/server/team/seat-mail';
import { processSignals } from '$lib/server/subscription/signals';
import { sendCreditNotices } from '$lib/server/ai-credits/credit-notices';
import { creditNoticePort, signalEffects, signalStore } from '$lib/server/subscription/signals-db';
import { env } from '$env/dynamic/private';
import { aiOffered } from '$lib/server/ai-credits/abuse-policy';
import { planLedger } from '$lib/server/ai-credits/ledger-db';
import { reconcilePaidCheckouts } from '$lib/server/ai-credits/paid-checkouts';
import { closeStaleHolds } from '$lib/server/ai-credits/stale-holds';
import { reconcilePlanInvoices } from '$lib/server/ai-credits/paid-plans';
import { grantYearlyMonths } from '$lib/server/subscription/yearly-credits-db';

const USE_PATH = 'src/routes/api/v1/billing/seats/reconcile';
const HTTP_BAD_GATEWAY = 502;

export const GET: RequestHandler = async ({ request, url }) => {
  if (!cronAuthorized(request)) {
    return new Response('Unauthorized', { status: 401 });
  }

  const use = SERVICE_ROLE_USES.find((u) => u.path.startsWith(USE_PATH))!;
  const db = createServiceRoleDb(use);
  const client = db as unknown as SupabaseClient;
  const subscribed = await client.from('billing_subscriptions').select('org_id');
  if (subscribed.error) {
    throw subscribed.error;
  }

  const { data, error } = await client
    .from('orgs')
    .select('id')
    .in('id', ((subscribed.data ?? []) as { org_id: string }[]).map((row) => row.org_id))
    .order('seats_checked_at', { ascending: true, nullsFirst: true })
    .limit(RECONCILE_BATCH);
  if (error) {
    throw error;
  }

  const outcomes: Partial<Record<SeatSync, number>> = {};
  const failed: string[] = [];
  for (const { id } of (data ?? []) as { id: string }[]) {
    const outcome = await syncSeats(db, id).catch(() => SeatSync.Failed);
    if (outcome === SeatSync.Charged) {
      await tellOwnerOfSeat(db, { orgId: id });
    }
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
    if (outcome === SeatSync.Failed) {
      failed.push(id);
    }
    await client.from('orgs').update({ seats_checked_at: new Date().toISOString() }).eq('id', id);
  }

  const signals = await processSignals(signalStore(db), signalEffects(db, url, aiOffered(env) ? planLedger().grantMonthly : null));
  const yearly = aiOffered(env) ? await grantYearlyMonths(db, planLedger().grantMonthly, Date.now()).catch(() => -1) : 0;
  const notices = aiOffered(env) ? await sendCreditNotices(creditNoticePort(db, planLedger()), Date.now()).catch(() => -1) : 0;
  const credits = await reconcilePaidCheckouts();
  const plans = await reconcilePlanInvoices(db);
  const holds = await closeStaleHolds();
  const broken = failed.length > 0 || 'error' in credits || 'error' in plans || 'error' in holds;

  return json({ checked: (data ?? []).length, outcomes, failed, signals, yearly, notices, credits, plans, holds }, { status: broken ? HTTP_BAD_GATEWAY : 200 });
};
