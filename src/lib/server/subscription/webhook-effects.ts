import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb, type Db } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { syncSeats } from '$lib/server/team/seat-billing';
import { sendEmail } from '$lib/server/email';
import { OrgRoleName } from '$lib/org-roles';
import { BILLING_PATH } from '$lib/billing-path';
import { appOrigin } from '$lib/server/app-url';
import { OwnerNotice, type WebhookDeps } from './webhook';
import { PAST_DUE_GRACE_DAYS } from './entitlements';

const USE_PATH = 'src/lib/server/subscription/webhook-effects.ts';
const UNIQUE_VIOLATION = '23505';

type Notice = { subject: string; text: string };

const NOTICES: Record<OwnerNotice, (billingUrl: string) => Notice> = {
  [OwnerNotice.PaymentFailed]: (billingUrl) => ({
    subject: 'Your Feega payment failed',
    text: `Your last payment failed. Paid features stay on for ${PAST_DUE_GRACE_DAYS} days. Update your card at ${billingUrl}.`
  }),
  [OwnerNotice.TrialEnding]: (billingUrl) => ({
    subject: 'Your Feega trial ends soon',
    text: `Your trial ends in 3 days. Add a card at ${billingUrl} to keep paid features.`
  })
};

type OwnerRow = { profiles?: { email?: string | null } | null };

const client = (db: Db) => db as unknown as SupabaseClient;

async function ownerEmail(db: Db, orgId: string): Promise<string | null> {
  const { data } = await client(db).from('orgs_members').select('profiles!inner(email)').eq('org_id', orgId).eq('role', OrgRoleName.Owner);

  return ((data ?? []) as OwnerRow[]).map((row) => row.profiles?.email).find((email): email is string => !!email) ?? null;
}

export function webhookDeps(url: URL, db: Db = serviceDb()): WebhookDeps {
  const sql = client(db);

  return {
    store: {
      claim: async (eventId, type, orgId) => {
        const { error } = await sql.from('stripe_webhook_events').insert({ id: eventId, type, org_id: orgId });
        if (error && error.code !== UNIQUE_VIOLATION) {
          throw new Error(`webhook event not recorded: ${error.message}`);
        }

        return !error;
      },
      release: async (eventId) => {
        await sql.from('stripe_webhook_events').delete().eq('id', eventId);
      }
    },
    effects: {
      link: async (orgId, subscriptionId) => {
        const { error } = await sql.from('orgs').update({ stripe_subscription_id: subscriptionId }).eq('id', orgId);
        if (error) {
          throw new Error(`org not linked to its subscription: ${error.message}`);
        }
      },
      unlink: async (orgId, subscriptionId) => {
        const { error } = await sql.from('orgs').update({ stripe_subscription_id: null, seats_paid: null, seats_paid_until: null }).eq('id', orgId).eq('stripe_subscription_id', subscriptionId);
        if (error) {
          throw new Error(`org not unlinked from its subscription: ${error.message}`);
        }
      },
      syncSeats: async (orgId) => {
        await syncSeats(db, orgId);
      },
      tellOwner: async (orgId, notice) => {
        const to = await ownerEmail(db, orgId);
        if (!to) {
          return;
        }

        const { subject, text } = NOTICES[notice](`${appOrigin(url)}${BILLING_PATH}`);
        await sendEmail({ to, subject, html: `<p>${text}</p>`, text });
      }
    }
  };
}

function serviceDb(): Db {
  return createServiceRoleDb(SERVICE_ROLE_USES.find((use) => use.path.startsWith(USE_PATH))!);
}
