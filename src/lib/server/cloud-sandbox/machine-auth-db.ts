import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { OrgAction } from '$lib/org-roles';
import { openOrg } from '$lib/server/cli-auth';
import { openProject } from '$lib/server/cloud/project-access';
import { Caller, machineCallerOf, type MachineAuth } from './machine-auth';
import { sandboxStore } from './ledger-db';
import { machineProjectsDb } from './machine-projects';
import { sandboxDb } from './service-db';
import { isLive } from './states';

const HTTP_UNAUTHORIZED = 401;
const BEARER = /^Bearer\s+/i;

export const PROJECT_HEADER = 'x-feega-project';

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

async function billedProject(request: Request, projectId: string): Promise<Billed | Response> {
  const token = (request.headers.get('authorization') ?? '').replace(BEARER, '');
  const opened = await openProject(token, projectId, OrgAction.Edit);
  if (opened instanceof Response) {
    return opened;
  }

  return { orgId: opened.project.orgId, userId: opened.user.id, projectId: opened.project.id, db: opened.supabase };
}

export async function billedCaller(request: Request): Promise<Billed | Response> {
  const caller = await machineCallerOf(request, machineAuth());

  if (caller.kind === Caller.Refused) {
    return json({ error: 'invalid_token' }, { status: HTTP_UNAUTHORIZED });
  }
  if (caller.kind === Caller.Machine) {
    return { orgId: caller.orgId, userId: caller.userId, projectId: caller.projectId ?? null, db: sandboxDb() };
  }

  const named = request.headers.get(PROJECT_HEADER);
  if (named) {
    return billedProject(request, named);
  }

  const { call, error } = await openOrg(request);

  return error ?? { orgId: call.orgId, userId: call.user?.id ?? null, projectId: null, db: call.supabase };
}
