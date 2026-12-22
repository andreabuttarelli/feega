import type { SupabaseClient } from '@supabase/supabase-js';
import { GrantResult, type StoreCreditsPort } from './store-credits';

const FOREIGN_KEY_VIOLATION = '23503';
const STORE_REF = 'rc:';
const WHOLE_REFUND = 1;

export function storeCreditsPort(client: SupabaseClient): StoreCreditsPort {
  return {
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
    revoke: async (transactionId) => {
      const { data, error } = await client.rpc('revoke_monthly_credits', { _invoice_id: `${STORE_REF}${transactionId}`, _refunded: WHOLE_REFUND, _paid: WHOLE_REFUND });
      if (error) {
        throw new Error(`store credits unrevokable for ${transactionId}: ${error.message}`);
      }

      return (data as number | null) ?? 0;
    }
  };
}
