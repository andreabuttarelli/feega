import type { SupabaseClient } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';
import { sendEmail } from '$lib/server/email';
import { captureForOrg } from '$lib/server/core-usage';
import { ProductEvent } from '$lib/server/product-events/track';
import { OrgRoleName } from '$lib/org-roles';
import { BILLING_PATH } from '$lib/billing-path';
import { appOrigin } from '$lib/server/app-url';
import { PAST_DUE_GRACE_DAYS } from './entitlements';
import { grantProCredits, type MonthlyGrant } from './pro-credits';
import type { NoticePort } from '$lib/server/ai-credits/credit-notices';
import type { PlanLedger } from '$lib/server/ai-credits/plan-ledger';
import { Signal, type SignalEffects, type SignalRow, type SignalStore } from './signals';

const SIGNALS_VIEW = 'billing_signals';
const SENT_TABLE = 'billing_signals_sent';
const UNIQUE_VIOLATION = '23505';
const TRIAL_NOTICE_DAYS = 3;
const YEARLY_INTERVAL = 'year';

type Notice = { subject: string; text: string };

const NOTICES: Record<Signal.PaymentFailed | Signal.TrialEnding, (billingUrl: string) => Notice> = {
  [Signal.PaymentFailed]: (billingUrl) => ({
    subject: 'Your Feega payment failed',
    text: `Your last payment failed. Paid features stay on for ${PAST_DUE_GRACE_DAYS} days. Update your card at ${billingUrl}.`
  }),
  [Signal.TrialEnding]: (billingUrl) => ({
    subject: 'Your Feega trial ends soon',
    text: `Your trial ends in ${TRIAL_NOTICE_DAYS} days. Add a card at ${billingUrl} to keep paid features.`
  })
};

type OwnerRow = { profiles?: { email?: string | null } | null };

const client = (db: Db) => db as unknown as SupabaseClient;

async function ownerEmail(db: Db, orgId: string): Promise<string | null> {
  const { data } = await client(db).from('orgs_members').select('profiles!inner(email)').eq('org_id', orgId).eq('role', OrgRoleName.Owner);

  return ((data ?? []) as OwnerRow[]).map((row) => row.profiles?.email).find((email): email is string => !!email) ?? null;
}

export function signalStore(db: Db): SignalStore {
  const sql = client(db);

  return {
    due: async () => {
      const { data, error } = await sql.from(SIGNALS_VIEW).select('org_id, kind, ref, amount, currency');
      if (error) {
        throw new Error(`billing signals unreadable: ${error.message}`);
      }

      return (data ?? []) as SignalRow[];
    },
    claim: async (row) => {
      const { error } = await sql.from(SENT_TABLE).insert({ kind: row.kind, ref: row.ref, org_id: row.org_id });
      if (error && error.code !== UNIQUE_VIOLATION) {
        throw new Error(`billing signal not recorded: ${error.message}`);
      }

      return !error;
    },
    release: async (row) => {
      await sql.from(SENT_TABLE).delete().eq('kind', row.kind).eq('ref', row.ref);
    }
  };
}

type ProPeriod = { endsAt: Date | null; yearly: boolean };

async function proPeriod(db: Db, orgId: string): Promise<ProPeriod> {
  const { data } = await client(db).from('billing_subscriptions').select('period_end, billing_interval').eq('org_id', orgId).maybeSingle();
  const row = data as { period_end: string | null; billing_interval: string | null } | null;

  return { endsAt: row?.period_end ? new Date(row.period_end) : null, yearly: row?.billing_interval === YEARLY_INTERVAL };
}

async function paidEditors(db: Db, orgId: string): Promise<number> {
  const { data } = await client(db).from('orgs').select('seats_paid').eq('id', orgId).maybeSingle();

  return Number((data as { seats_paid: number | null } | null)?.seats_paid) || 0;
}

export function signalEffects(db: Db, url: URL, grant: MonthlyGrant | null = null): SignalEffects {
  const tellOwner = (kind: Signal.PaymentFailed | Signal.TrialEnding) => async (row: SignalRow) => {
    const to = await ownerEmail(db, row.org_id);
    if (!to) {
      return;
    }

    const { subject, text } = NOTICES[kind](`${appOrigin(url)}${BILLING_PATH}`);
    await sendEmail({ to, subject, html: `<p>${text}</p>`, text });
  };

  return {
    [Signal.PaymentFailed]: tellOwner(Signal.PaymentFailed),
    [Signal.TrialEnding]: tellOwner(Signal.TrialEnding),
    [Signal.Revenue]: async (row) => {
      captureForOrg(row.org_id, ProductEvent.RevenueRecognized, { amount: row.amount, currency: row.currency ?? '', plan: null, invoice_id: row.ref });

      if (!grant) {
        return;
      }

      const period = await proPeriod(db, row.org_id);
      if (period.yearly) {
        return;
      }

      await grantProCredits(grant, { orgId: row.org_id, invoiceId: row.ref, editors: await paidEditors(db, row.org_id), nowMs: Date.now(), subscriptionEndsAt: period.endsAt });
    }
  };
}

const ADDON_VIEW = 'billing_addon_subscriptions';

export function creditNoticePort(db: Db, plans: Pick<PlanLedger, 'buckets'>): NoticePort {
  const sql = client(db);

  return {
    teams: async () => {
      const { data, error } = await sql.from(ADDON_VIEW).select('org_id');
      if (error) {
        throw new Error(`credit plans unreadable: ${error.message}`);
      }

      const orgIds = [...new Set(((data ?? []) as { org_id: string }[]).map((row) => row.org_id))];

      return Promise.all(
        orgIds.map(async (orgId) => {
          const buckets = await plans.buckets(orgId);

          return { orgId, left: buckets.monthly, total: buckets.monthlyTotal, balance: buckets.monthly + buckets.extra };
        })
      );
    },
    claim: async (kind, ref, orgId) => {
      const { error } = await sql.from(SENT_TABLE).insert({ kind, ref, org_id: orgId });
      if (error && error.code !== UNIQUE_VIOLATION) {
        throw new Error(`credit notice not recorded: ${error.message}`);
      }

      return !error;
    },
    mailOwner: async (orgId, subject, text) => {
      const to = await ownerEmail(db, orgId);
      if (to) {
        await sendEmail({ to, subject, html: `<p>${text}</p>`, text });
      }
    }
  };
}
