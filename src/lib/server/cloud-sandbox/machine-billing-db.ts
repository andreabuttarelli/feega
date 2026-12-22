import type { SupabaseClient } from '@supabase/supabase-js';
import { machineProviderOf } from '$lib/machine-rates';
import { Reserve, type Ledger } from '$lib/server/ai-credits/ledger';
import type { PlanLedger } from '$lib/server/ai-credits/plan-ledger';
import type { Charging } from './machine-billing';
import { SandboxState } from './states';

const COLUMN_MISSING = '42703';
const DUPLICATE_HOLD = /duplicate key/i;
const MACHINE_MODEL = 'machine';
const NO_LIMIT = 1_000_000;
const ONE_CREDIT = 1;
const BILLED_STATES = [SandboxState.Running, SandboxState.Warning];

export function machineCharging(db: SupabaseClient, ledger: Ledger, plans: Pick<PlanLedger, 'buckets'>): Charging {
  const sandboxes = () => db.from('cloud_sandboxes');

  return {
    running: async () => {
      const { data, error } = await sandboxes().select('id, org_id, provider, started_at, charged_minutes').in('state', BILLED_STATES).not('started_at', 'is', null);
      if (error?.code === COLUMN_MISSING) {
        return [];
      }
      if (error) {
        throw new Error(`machine charges unreadable: ${error.message}`);
      }

      return (data ?? []).flatMap((row) => {
        const provider = machineProviderOf(row.provider);
        if (!provider) {
          console.error(JSON.stringify({ event: 'machine_provider_unknown', sandboxId: row.id, provider: row.provider }));

          return [];
        }

        return [{ id: row.id as string, orgId: row.org_id as string, provider, startedAtMs: Date.parse(row.started_at as string), chargedMinutes: row.charged_minutes as number }];
      });
    },
    markCharged: async (id, minutes) => {
      const { error } = await sandboxes().update({ charged_minutes: minutes }).eq('id', id);
      if (error) {
        throw new Error(`machine charge not saved for ${id}: ${error.message}`);
      }
    },
    reserve: async (requestId, orgId) => {
      try {
        const limits = { orgMinute: NO_LIMIT, orgDay: NO_LIMIT, userMinute: NO_LIMIT, userDay: NO_LIMIT };

        return (await ledger.reserve({ orgId, userId: null, requestId, model: MACHINE_MODEL, credits: ONE_CREDIT, limits })) === Reserve.Ok;
      } catch (error) {
        if (error instanceof Error && DUPLICATE_HOLD.test(error.message)) {
          return true;
        }
        throw error;
      }
    },
    settle: async (requestId, millicredits) => void (await ledger.settle(requestId, millicredits)),
    level: async (orgId) => {
      const buckets = await plans.buckets(orgId);

      return { left: buckets.monthly, total: buckets.monthlyTotal };
    },
    note: (event, fields) => console.warn(JSON.stringify({ event, ...fields }))
  };
}
