import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { openOrg } from '$lib/server/cli-auth';
import { Caller, machineCallerOf, type MachineAuth } from './machine-auth';
import { sandboxStore } from './ledger-db';
import { machineProjectsDb } from './machine-projects';
import { sandboxDb } from './service-db';
import { isLive } from './states';

const HTTP_UNAUTHORIZED = 401;

export type Billed = { orgId: string; userId: string | null; projectId: string | null; db: SupabaseClient };

export async function liveFrom(db: SupabaseClient, sandboxId: string, projectId?: string): Promise<{ orgId: string; projectId?: string } | null> {
  const row = (await sandboxStore(db).live()).find((entry) => entry.id === sandboxId);
  if (!row) {
    return null;
  }
  if (projectId === undefined) {
    return row;
  }

  const hosted = await machineProjectsDb(db).find(row.id, projectId);
  if (!hosted || !isLive(hosted.state) || hosted.orgId !== row.orgId) {
    return null;
  }

  return { orgId: hosted.orgId, projectId: hosted.projectId };
}

export const machineAuth = (): MachineAuth => ({
  secret: env.RELAY_SIGNING_SECRET,
  nowMs: Date.now,
  live: (sandboxId, projectId) => liveFrom(sandboxDb(), sandboxId, projectId)
});

export async function billedCaller(request: Request): Promise<Billed | Response> {
  const caller = await machineCallerOf(request, machineAuth());

  if (caller.kind === Caller.Refused) {
    return json({ error: 'invalid_token' }, { status: HTTP_UNAUTHORIZED });
  }
  if (caller.kind === Caller.Machine) {
    return { orgId: caller.orgId, userId: caller.userId, projectId: caller.projectId ?? null, db: sandboxDb() };
  }

  const { call, error } = await openOrg(request);

  return error ?? { orgId: call.orgId, userId: call.user?.id ?? null, projectId: null, db: call.supabase };
}
