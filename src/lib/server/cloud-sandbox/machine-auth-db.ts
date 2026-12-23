import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { openOrg } from '$lib/server/cli-auth';
import { Caller, machineCallerOf, type MachineAuth } from './machine-auth';
import { sandboxStore } from './ledger-db';
import { sandboxDb } from './service-db';

const HTTP_UNAUTHORIZED = 401;

export type Billed = { orgId: string; userId: string | null; db: SupabaseClient };

export const machineAuth = (): MachineAuth => ({
  secret: env.RELAY_SIGNING_SECRET,
  nowMs: Date.now,
  live: async (sandboxId) => (await sandboxStore(sandboxDb()).live()).find((row) => row.id === sandboxId) ?? null
});

export async function billedCaller(request: Request): Promise<Billed | Response> {
  const caller = await machineCallerOf(request, machineAuth());

  if (caller.kind === Caller.Refused) {
    return json({ error: 'invalid_token' }, { status: HTTP_UNAUTHORIZED });
  }
  if (caller.kind === Caller.Machine) {
    return { orgId: caller.orgId, userId: caller.userId, db: sandboxDb() };
  }

  const { call, error } = await openOrg(request);

  return error ?? { orgId: call.orgId, userId: call.user?.id ?? null, db: call.supabase };
}
