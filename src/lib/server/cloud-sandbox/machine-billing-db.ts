import type { SupabaseClient } from '@supabase/supabase-js';
import { machineProviderOf, machineSizeOf } from '$lib/machine-rates';
import { Reserve, type Ledger } from '$lib/server/ai-credits/ledger';
import { tagHolds } from '$lib/server/ai-credits/ledger-db';
import type { PlanLedger } from '$lib/server/ai-credits/plan-ledger';
import { billedMinutes, type Charging, type RunningMachine } from './machine-billing';
import { SandboxState } from './states';

const COLUMN_MISSING = '42703';
const DUPLICATE_HOLD = /duplicate key/i;
const MACHINE_MODEL = 'machine';
const NO_LIMIT = 1_000_000;
const ONE_CREDIT = 1;
const BILLED_STATES = [SandboxState.Running, SandboxState.Warning];
const CATCH_UP_WINDOW_MS = 24 * 60 * 60 * 1000;
const COLUMNS = 'id, org_id, project_id, created_by, provider, state, started_at, stopped_at, charged_minutes, size';

type Raw = Record<string, unknown>;

export function machinesOf(rows: Raw[], nowMs: number): RunningMachine[] {
  return rows.flatMap((row) => {
    const provider = machineProviderOf(row.provider as string);
    if (!provider) {
      console.error(JSON.stringify({ event: 'machine_provider_unknown', sandboxId: row.id, provider: row.provider }));

      return [];
    }
    if (typeof row.started_at !== 'string') {
      return [];
    }

    const live = BILLED_STATES.includes(row.state as SandboxState);
    if (!live && typeof row.stopped_at !== 'string') {
      return [];
    }

    const endedAtMs = live ? null : Date.parse(row.stopped_at as string);
    const machine: RunningMachine = {
      id: row.id as string,
      orgId: row.org_id as string,
      provider,
      startedAtMs: Date.parse(row.started_at),
      chargedMinutes: row.charged_minutes as number,
      endedAtMs,
      size: machineSizeOf(row.size),
      ...(typeof row.project_id === 'string' && { projectId: row.project_id }),
      ...(typeof row.created_by === 'string' && { createdBy: row.created_by })
    };

    return endedAtMs !== null && billedMinutes(machine, nowMs) <= machine.chargedMinutes ? [] : [machine];
  });
}

export function machineCharging(db: SupabaseClient, ledger: Ledger, plans: Pick<PlanLedger, 'buckets'>): Charging {
  const sandboxes = () => db.from('cloud_sandboxes');

  return {
    running: async (nowMs) => {
      const since = new Date(nowMs - CATCH_UP_WINDOW_MS).toISOString();
      const live = BILLED_STATES.join(',');
      const { data, error } = await sandboxes().select(COLUMNS).not('started_at', 'is', null).or(`state.in.(${live}),and(state.eq.${SandboxState.Stopped},stopped_at.gte.${since})`);
      if (error?.code === COLUMN_MISSING) {
        return [];
      }
      if (error) {
        throw new Error(`machine charges unreadable: ${error.message}`);
      }

      return machinesOf(data ?? [], nowMs);
    },
    markCharged: async (id, minutes) => {
      const { error } = await sandboxes().update({ charged_minutes: minutes }).eq('id', id);
      if (error) {
        throw new Error(`machine charge not saved for ${id}: ${error.message}`);
      }
    },
    tag: (requestIds, meta) => tagHolds(db, requestIds, meta),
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
