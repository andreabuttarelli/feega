import type { SupabaseClient } from '@supabase/supabase-js';
import { GrantResult, type StoreCreditsPort } from './store-credits';

const FOREIGN_KEY_VIOLATION = '23503';
const STORE_REF = 'rc:';
const WHOLE_REFUND = 1;
const SANDBOX_REF = 'sandbox:';

const TRIAL_USED = 'trial_used';
const ALREADY_SAVED = 'already_saved';

export function storeCreditsPort(client: SupabaseClient): StoreCreditsPort {
  return {
    grantTrial: async ({ orgId, credits, transactionId, periodEnd }) => {
      const { data, error } = await client.rpc('grant_store_trial_credits', { _org_id: orgId, _credits: credits, _transaction_id: transactionId, _period_end: periodEnd.toISOString() });
      if (error?.code === FOREIGN_KEY_VIOLATION) {
        return GrantResult.UnknownOrg;
      }
      if (error) {
        throw new Error(`store trial credits ungrantable for ${orgId}: ${error.message}`);
      }

      if (data === TRIAL_USED) {
        return GrantResult.TrialUsed;
      }

      return data === ALREADY_SAVED ? GrantResult.AlreadySaved : GrantResult.Saved;
    },
    grant: async ({ orgId, credits, transactionId, periodEnd, purchasedAt }) => {
      const { data, error } = await client.rpc('grant_store_credits', { _org_id: orgId, _credits: credits, _transaction_id: transactionId, _period_end: periodEnd.toISOString(), _purchased_at: purchasedAt.toISOString() });
      if (error?.code === FOREIGN_KEY_VIOLATION) {
        return GrantResult.UnknownOrg;
      }
      if (error) {
        throw new Error(`store credits ungrantable for ${orgId}: ${error.message}`);
      }

      return data ? GrantResult.Saved : GrantResult.AlreadySaved;
    },
    sandboxCredits: async (orgId, since) => {
      const { data, error } = await client.from('credit_ledger').select('amount').eq('org_id', orgId).eq('kind', 'grant').like('stripe_invoice_id', `${STORE_REF}${SANDBOX_REF}%`).gte('created_at', since.toISOString());
      if (error) {
        throw new Error(`sandbox credits unreadable for ${orgId}: ${error.message}`);
      }

      return (data ?? []).reduce((sum, row) => sum + Number((row as { amount: number }).amount), 0);
    },
    revoke: async (transactionId) => {
      const { data, error } = await client.rpc('revoke_monthly_credits', { _invoice_id: `${STORE_REF}${transactionId}`, _refunded: WHOLE_REFUND, _paid: WHOLE_REFUND });
      if (error) {
        throw new Error(`store credits unrevokable for ${transactionId}: ${error.message}`);
      }

      return (data as number | null) ?? 0;
    }
  };
}
