import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { can, OrgAction } from '$lib/org-roles';
import { openOrg, type Signed } from '$lib/server/cli-auth';
import { Http, orgRoleOf, reject } from '$lib/server/cloud/access';
import { allowanceOf, CreditsSwitch, creditsSwitchOf, PlanState, planOf } from '$lib/server/cloud/plan';
import { env } from '$env/dynamic/private';
import { grantProTry } from '$lib/server/subscription/pro-credits';
import type { LedgerRpc } from '$lib/server/ai-credits/ledger';
import { trialModeFor } from '$lib/server/ai-credits/trial-state';
import type { CloudCall } from '$lib/server/cloud-vm/api';
import { asBearer } from '$lib/server/projects/handlers';
import { isProjectId } from '$lib/server/projects/validate';
import type { Account } from './abuse';
import { sandboxDeps } from './deps';
import { githubFactsOf } from './github-facts';
import { savedViewOf } from '$lib/cloud/client/saved-view';
import { saveOrCopy } from './backstop';
import { Few } from './collect';
import { Pull, saveRow } from './save-row';
import { SaveOutcome } from './save-out';
import { chosenAppOf } from './bootstrap';
import { settle } from './settled';
import { Access, type AccessPort } from './write-access';
import { checkWrite, markAsked, NO_WRITE, NO_WRITE_ASKED } from './write-check';
import { StopCause, StopResult, Switched, activity, openSandbox, statusOf, stopSandbox, switchApp, unsavedOf, type Deps, type Opened } from './service';
import { SandboxState } from './states';

const STOP_FAILURE: Record<StopResult, { error: string; status: number } | null> = {
  [StopResult.Stopped]: null,
  [StopResult.Unverified]: { error: 'stop_unverified', status: Http.BadGateway },
  [StopResult.Unsaved]: { error: 'unsaved_changes', status: Http.Conflict }
};

type Call = Pick<CloudCall, 'userId' | 'hub'> & { sessionToken?: string };

type Installations = { writeInstallations?: AccessPort['installations']; installationRepos?: AccessPort['repos'] };

const portOf = (hub: Installations | null): AccessPort | null => (hub?.writeInstallations && hub.installationRepos ? { installations: hub.writeInstallations, repos: hub.installationRepos } : null);

type Known = { canEdit: boolean; deps: Deps; project: { id: string; orgId: string; name: string; repo: string | null; branch: string | null }; userId: string; user: Signed; supabase: SupabaseClient };

async function known(call: Call, body: Record<string, unknown>, action: OrgAction): Promise<Known | Response> {
  const id = typeof body.project === 'string' ? body.project : '';
  if (!isProjectId(id)) {
    return reject('invalid_project', Http.BadRequest);
  }

  const opened = await openOrg(asBearer(call.sessionToken ?? '', {}));
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user } = opened.call;
  const { data } = await supabase.from('team_projects').select('id, org_id, name, repo, branch').eq('id', id).maybeSingle();
  const row = data as { id: string; org_id: string; name: string; repo: string | null; branch: string | null } | null;
  if (!row) {
    return reject('project_not_found', Http.NotFound);
  }

  const role = await orgRoleOf(supabase, row.org_id, user.id);
  if (!role || !can(role, action)) {
    return reject('view_only', Http.Forbidden);
  }

  const deps = sandboxDeps();
  if (!deps) {
    return reject('sandbox_not_configured', Http.Unavailable);
  }

  return { canEdit: can(role, OrgAction.Edit), deps, userId: user.id, user, supabase, project: { id: row.id, orgId: row.org_id, name: row.name, repo: row.repo, branch: row.branch } };
}

const accountOf = (user: Signed): Account => ({ emailConfirmed: Boolean(user.email_confirmed_at), createdAtMs: Date.parse(user.created_at ?? '') || Date.now() });

type Named = { id: string; name: string };

async function namedOf(supabase: SupabaseClient, id: string | undefined): Promise<Named | undefined> {
  if (!id) {
    return undefined;
  }

  const { data } = await supabase.from('team_projects').select('name').eq('id', id).maybeSingle();

  return { id, name: (data as { name: string } | null)?.name ?? id };
}

async function withNames(supabase: SupabaseClient, opened: Opened) {
  const { rival, paused, ...rest } = opened as Opened & { rival?: string; paused?: string };
  const [rivalNamed, pausedNamed] = await Promise.all([namedOf(supabase, rival), namedOf(supabase, paused)]);

  return { ...rest, ...(rivalNamed && { rival: rivalNamed }), ...(pausedNamed && { paused: pausedNamed }) };
}

export async function openHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  if (!call.hub) {
    return reject('github_not_connected', Http.Unauthorized);
  }

  const { deps, project, userId, user, supabase } = found;
  if (!project.repo) {
    return reject('project_has_no_repo', Http.BadRequest);
  }

  const { state } = await planOf(supabase, project.orgId);
  if (state === PlanState.TeamPaid && creditsSwitchOf(env) === CreditsSwitch.On) {
    await grantProTry(supabase, project.orgId, deps.nowMs());
  }
  const facts = await githubFactsOf(call.hub, project.repo, project.branch);
  if (deps.saved) {
    await checkWrite({ port: portOf(call.hub as Installations | null), repo: project.repo, store: deps.saved, project, baseSha: facts?.sha ?? null, nowMs: deps.nowMs() });
  }
  const saved = (await deps.saved?.get(project.id)) ?? null;
  const opened = await openSandbox(deps, {
    userId,
    orgId: project.orgId,
    project: { id: project.id, name: project.name, repo: project.repo },
    sha: facts?.sha ?? saved?.baseSha ?? null,
    githubToken: facts?.githubToken ?? null,
    account: accountOf(user),
    allowance: allowanceOf(state, await trialModeFor(supabase as unknown as LedgerRpc, project.orgId, creditsSwitchOf(env)), creditsSwitchOf(env))
  });

  return json(await withNames(supabase, opened));
}

export async function appHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }


  const sameApp = body.app === undefined;
  const appDir = typeof body.app === 'string' ? chosenAppOf(body.app) : null;
  if (!sameApp && appDir === null) {
    return reject('invalid_app', Http.BadRequest);
  }

  const { deps, project, userId } = found;
  const switched = await switchApp(deps, { projectId: project.id, projectName: project.name, orgId: project.orgId, userId, appDir });

  return switched === Switched.Restarted ? json({ outcome: switched }) : reject('not_running', Http.Conflict);
}

async function recheckAccess(call: Call, { deps, project }: Known): Promise<void> {
  const row = await deps.saved?.get(project.id);
  if (!deps.saved || !project.repo || (row?.lastError !== NO_WRITE && row?.lastError !== NO_WRITE_ASKED)) {
    return;
  }

  const access = await checkWrite({ port: portOf(call.hub as Installations | null), repo: project.repo, store: deps.saved, project, baseSha: row.baseSha, nowMs: deps.nowMs() });
  const sandbox = await deps.store.byProject(project.id);
  if (access === Access.Allowed && sandbox?.state === SandboxState.Running && deps.github) {
    await settle({ store: deps.store, provider: deps.provider, saved: deps.saved, copies: deps.copies, github: deps.github, nowMs: deps.nowMs }, sandbox.id);
  }
}

export async function askedHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const { deps, project } = found;
  if (deps.saved) {
    await markAsked(deps.saved, project, null, deps.nowMs());
  }

  return json({ ok: true });
}

export async function statusHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.View);

  if (found instanceof Response) {
    return found;
  }

  await recheckAccess(call, found);
  const status = await statusOf(found.deps, { projectId: found.project.id });

  return json({ ...status, bar: savedViewOf(status.saved, { nowMs: found.deps.nowMs(), member: found.canEdit }) });
}

export async function activityHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);

  return found instanceof Response ? found : json(await activity(found.deps, { projectId: found.project.id, userId: found.userId }));
}

export async function stayHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const { deps, project, userId } = found;
  const row = await deps.store.byProject(project.id);
  if (row?.state !== SandboxState.Running) {
    return reject('not_running', Http.Conflict);
  }

  return json(await activity(deps, { projectId: project.id, userId }));
}

export async function stopHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const row = await found.deps.store.byProject(found.project.id);
  const stopped = row ? await stopSandbox(found.deps, row, body.discard === true ? StopCause.Confirmed : StopCause.User) : StopResult.Stopped;
  const failure = STOP_FAILURE[stopped];

  if (stopped === StopResult.Unsaved && row) {
    const files = await unsavedOf(found.deps, row);

    return json({ ok: false, error: failure!.error, files, message: lossMessage(files) }, { status: failure!.status });
  }

  return failure ? json({ ok: false, error: failure.error }, { status: failure.status }) : json({ ok: true });
}

const lossMessage = (files: number): string => `Stopping now loses ${files} ${files === 1 ? 'file' : 'files'} changed since the last save.`;

export async function copyHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const { deps } = found;
  const saved = await deps.saved?.get(found.project.id);
  if (!saved?.copy || !deps.copies || !deps.saved) {
    return reject('no_copy', Http.NotFound);
  }

  const url = await deps.copies.link(saved.copy.path);
  await deps.saved.put(found.project.id, { ...saved, copy: { ...saved.copy, downloadedAtMs: deps.nowMs() } });

  return json({ ok: true, url });
}

const GITHUB_WEB = 'https://github.com';

export async function saveHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const { deps, project } = found;
  const row = await deps.store.byProject(project.id);
  if (row?.state !== SandboxState.Running) {
    return reject('not_running', Http.Conflict);
  }

  if (body.retry === true || body.meant === true) {
    return json({ ok: (await saveOrCopy(deps, row, body.meant === true ? Few.Meant : Few.Doubted)).stop });
  }

  const result = await saveRow(deps, row, body.pull === true ? Pull.Open : Pull.Skip);
  if (result.outcome === SaveOutcome.Saved) {
    return json({ ok: true, branch: result.branch, branchUrl: `${GITHUB_WEB}/${row.repo}/tree/${result.branch}`, pullUrl: result.pullUrl, pullError: result.pullError });
  }

  return json({ ok: result.outcome === SaveOutcome.Nothing, error: result.outcome, message: result.message }, { status: result.outcome === SaveOutcome.Nothing ? Http.Ok : Http.Conflict });
}
