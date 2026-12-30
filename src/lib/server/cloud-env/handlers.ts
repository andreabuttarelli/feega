import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { checkVars } from '$lib/cloud-env/vars';
import { can, OrgAction } from '$lib/org-roles';
import { openOrg } from '$lib/server/cli-auth';
import { bodyOf, Http, orgRoleOf, reject } from '$lib/server/cloud/access';
import { isProjectId } from '$lib/server/projects/validate';
import { Caller, machineCallerOf, type MachineAuth } from '$lib/server/cloud-sandbox/machine-auth';
import type { TicketStore } from '$lib/server/cloud-sandbox/tarball-ticket';
import { TicketRefusal } from '$lib/server/cloud-sandbox/tarball-ticket';
import { isNames, issueSend, readSend, spendSend, SEND_TTL_MS } from './send';
import { listEnv, putEnv, removeEnv } from './store';

export type Context = { db: () => SupabaseClient; machine?: () => MachineAuth };

type Opened = { db: SupabaseClient; userId: string; orgId: string; repo: string | null; name: string };

export type SendContext = Context & { tickets: () => TicketStore; enabled: boolean; secret: string | undefined; nowMs: () => number };

const KEY = 'key';
const FULL = 'too_many';
const API_KEY = 'api_key_not_allowed';
const NO_STORE = { 'cache-control': 'no-store' };

async function open(request: Request, projectId: string, ctx: Context, action: OrgAction): Promise<Opened | Response> {
  if (!isProjectId(projectId)) {
    return reject('project_not_found', Http.NotFound);
  }

  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  if (opened.call.apiKey) {
    return reject(API_KEY, Http.Forbidden);
  }

  const { supabase, user } = opened.call;
  const { data } = await supabase.from('team_projects').select('org_id, repo, name').eq('id', projectId).maybeSingle();
  const row = data as { org_id: string; repo: string | null; name: string } | null;
  const orgId = row?.org_id;
  if (!row || !orgId) {
    return reject('project_not_found', Http.NotFound);
  }

  const role = await orgRoleOf(supabase, orgId, user.id);
  if (!role || !can(role, action)) {
    return reject('view_only', Http.Forbidden);
  }

  return { db: ctx.db(), userId: user.id, orgId, repo: row.repo, name: row.name };
}

const answer = (body: unknown, status = Http.Ok): Response => json(body, { status, headers: NO_STORE });

export async function listHandler(request: Request, projectId: string, ctx: Context): Promise<Response> {
  const found = await open(request, projectId, ctx, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  return answer({ vars: await listEnv(found.db, projectId) });
}

async function openPut(request: Request, projectId: string, ctx: Context): Promise<Pick<Opened, 'db' | 'userId' | 'orgId'> | Response> {
  if (!isProjectId(projectId)) {
    return reject('project_not_found', Http.NotFound);
  }
  if (!ctx.machine) {
    return open(request, projectId, ctx, OrgAction.ManageSecrets);
  }

  const caller = await machineCallerOf(request, ctx.machine());
  if (caller.kind === Caller.NotMachine) {
    return open(request, projectId, ctx, OrgAction.ManageSecrets);
  }
  if (caller.kind === Caller.Refused) {
    return reject('invalid_token', Http.Unauthorized);
  }
  if (!caller.projectId || caller.projectId !== projectId) {
    return reject('wrong_project', Http.Forbidden);
  }

  const db = ctx.db();
  const role = await orgRoleOf(db, caller.orgId, caller.userId);
  if (!role || !can(role, OrgAction.ManageSecrets)) {
    return reject('view_only', Http.Forbidden);
  }

  return { db, userId: caller.userId, orgId: caller.orgId };
}

export async function putHandler(request: Request, projectId: string, ctx: Context): Promise<Response> {
  const found = await openPut(request, projectId, ctx);
  if (found instanceof Response) {
    return found;
  }

  const checked = checkVars((await bodyOf(request)).vars);
  if (checked.rejection) {
    return answer({ error: checked.rejection, key: checked.key }, Http.BadRequest);
  }

  const written = await putEnv(found.db, { projectId, userId: found.userId }, checked.vars);
  if ('full' in written) {
    return answer({ error: FULL }, Http.BadRequest);
  }

  return answer({ vars: await listEnv(found.db, projectId) });
}

export async function deleteHandler(request: Request, projectId: string, ctx: Context): Promise<Response> {
  const found = await open(request, projectId, ctx, OrgAction.ManageSecrets);
  if (found instanceof Response) {
    return found;
  }

  const name = new URL(request.url).searchParams.get(KEY);
  if (!name) {
    return answer({ error: 'invalid_key' }, Http.BadRequest);
  }

  await removeEnv(found.db, projectId, name);

  return answer({ vars: await listEnv(found.db, projectId) });
}

const NOT_CONFIGURED = 'not_configured';
const INVALID_CODE = 'invalid_code';
const WRONG_PROJECT = 'wrong_project';
const UNKNOWN_KEY = 'unknown_key';
const CODE_USED = 'code_used';

export async function mintHandler(request: Request, projectId: string, ctx: SendContext): Promise<Response> {
  const found = await open(request, projectId, ctx, OrgAction.ManageSecrets);
  if (found instanceof Response) {
    return found;
  }
  if (!ctx.secret || !ctx.enabled) {
    return answer({ error: NOT_CONFIGURED }, Http.Unavailable);
  }

  const { names } = await bodyOf(request);
  if (!isNames(names)) {
    return answer({ error: 'invalid_names' }, Http.BadRequest);
  }

  const now = ctx.nowMs();

  return answer({ code: await issueSend(ctx.tickets(), { claims: { project: projectId, names }, orgId: found.orgId }, ctx.secret, now), expiresAtMs: now + SEND_TTL_MS });
}

export async function sendHandler(request: Request, ctx: SendContext): Promise<Response> {
  const body = await bodyOf(request);
  const claims = ctx.secret && ctx.enabled && typeof body.code === 'string' ? await readSend(body.code, ctx.secret, ctx.nowMs()) : null;
  if (!claims) {
    return answer({ error: INVALID_CODE }, Http.BadRequest);
  }

  const found = await open(request, claims.project, ctx, OrgAction.ManageSecrets);
  if (found instanceof Response) {
    return found;
  }
  if (typeof body.repo !== 'string' || found.repo?.toLowerCase() !== body.repo.toLowerCase()) {
    return answer({ error: WRONG_PROJECT }, Http.Forbidden);
  }
  if (body.vars === undefined) {
    return answer({ project: found.name, names: claims.names });
  }

  const checked = checkVars(body.vars);
  if (checked.rejection) {
    return answer({ error: checked.rejection, key: checked.key }, Http.BadRequest);
  }

  const stranger = checked.vars.find(({ key }) => !claims.names.includes(key));
  if (stranger) {
    return answer({ error: UNKNOWN_KEY, key: stranger.key }, Http.BadRequest);
  }

  const spent = await spendSend(ctx.tickets(), body.code as string, claims.project, ctx.nowMs());
  if (!spent.ok) {
    return answer({ error: spent.refusal === TicketRefusal.Used ? CODE_USED : INVALID_CODE }, Http.BadRequest);
  }

  const written = await putEnv(found.db, { projectId: claims.project, userId: found.userId }, checked.vars);
  if ('full' in written) {
    return answer({ error: FULL }, Http.BadRequest);
  }

  return answer({ names: checked.vars.map(({ key }) => key) });
}
