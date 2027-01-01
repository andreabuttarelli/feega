import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { OrgAction } from '$lib/org-roles';
import type { Signed } from '$lib/server/cli-auth';
import { Http, reject } from '$lib/server/cloud/access';
import { openProject } from '$lib/server/cloud/project-access';
import { allowanceOf, CreditsSwitch, creditsSwitchOf, PlanState, planOf, TIER_LADDER } from '$lib/server/cloud/plan';
import { boughtTierOf } from '$lib/server/cloud/bought-tier';
import { env } from '$env/dynamic/private';
import type { LedgerRpc } from '$lib/server/ai-credits/ledger';
import { trialModeFor } from '$lib/server/ai-credits/trial-state';
import type { CloudCall } from '$lib/server/cloud-vm/api';
import type { Account } from './abuse';
import { sandboxDeps } from './deps';
import { EMPTY_TREE, ownProjectsOn, ownRepoOf } from './own-files';
import { limitReplyOf } from './limit-reply';
import { githubFactsOf } from './github-facts';
import { appsOfRepo, type RepoPort } from './repo-apps';
import { savedViewOf } from '$lib/cloud/client/saved-view';
import { saveOrCopy } from './backstop';
import { Few } from './collect';
import { Pull, saveRow } from './save-row';
import { SaveOutcome } from './save-out';
import { chosenAppOf } from './bootstrap';
import { change } from './saved-claim';
import { settle } from './settled';
import { Access, type AccessPort } from './write-access';
import { checkWrite, markAsked, NO_WRITE, NO_WRITE_ASKED } from './write-check';
import { StopCause, StopResult, Switched, activity, msSince, openSandbox, statusOf, stopSandbox, switchApp, unsavedOf, type Deps, type Opened } from './service';
import { activityHosted, isHosted, statusHosted, stopHosted, type HostedDeps } from './hosted-project';
import { savingOfHosted } from './neighbours';
import { placeOf } from './places';
import { SandboxState } from './states';

const STOP_FAILURE: Record<StopResult, { error: string; status: number } | null> = {
  [StopResult.Kept]: null,
  [StopResult.Stopped]: null,
  [StopResult.Unverified]: { error: 'stop_unverified', status: Http.BadGateway },
  [StopResult.Unsaved]: { error: 'unsaved_changes', status: Http.Conflict }
};

type Call = Pick<CloudCall, 'userId' | 'hub'> & { sessionToken?: string };

type Installations = { writeInstallations?: AccessPort['installations']; installationRepos?: AccessPort['repos'] };

const portOf = (hub: Installations | null): AccessPort | null => (hub?.writeInstallations && hub.installationRepos ? { installations: hub.writeInstallations, repos: hub.installationRepos } : null);

type Known = { canEdit: boolean; deps: Deps; project: { id: string; orgId: string; name: string; repo: string | null; branch: string | null; personalOf?: string | null }; userId: string; user: Signed; supabase: SupabaseClient };

async function hostedFor(found: Known): Promise<{ deps: HostedDeps; personalId: string } | null> {
  const { deps, project, userId } = found;
  if (!deps.machineProjects || !deps.alone || !deps.personalSpace) {
    return null;
  }
  if (!(await isHosted({ env: deps.env, store: deps.store, projectId: project.id, orgId: project.orgId, personalOf: project.personalOf, alone: deps.alone, userId, machineProjects: deps.machineProjects, personalSpace: deps.personalSpace }))) {
    return null;
  }

  return { deps: deps as HostedDeps, personalId: await deps.personalSpace(project.orgId, userId) };
}

async function known(call: Call, body: Record<string, unknown>, action: OrgAction): Promise<Known | Response> {
  const opened = await openProject(call.sessionToken ?? '', body.project, action);
  if (opened instanceof Response) {
    return opened;
  }

  const deps = sandboxDeps();
  if (!deps) {
    return reject('sandbox_not_configured', Http.Unavailable);
  }

  const { supabase, user, project, canEdit } = opened;

  return { canEdit, deps, userId: user.id, user, supabase, project };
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
  const totalStart = performance.now();
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const { deps, project, userId, user, supabase } = found;
  const own = project.repo === null && ownProjectsOn(env);
  if (!own && !call.hub) {
    return reject('github_not_connected', Http.Unauthorized);
  }
  if (!own && !project.repo) {
    return reject('project_has_no_repo', Http.BadRequest);
  }

  const appDir = typeof body.app === 'string' ? chosenAppOf(body.app) : null;
  if (body.app !== undefined && appDir === null) {
    return reject('invalid_app', Http.BadRequest);
  }

  const credits = creditsSwitchOf(env);
  const hub = call.hub;
  const repo = own ? ownRepoOf(project.id) : (project.repo as string);

  const accountCheck = async () => {
    const start = performance.now();
    const { state } = await planOf(supabase, project.orgId);
    if (state === PlanState.TeamPaid && credits === CreditsSwitch.On) {
      await deps.proTry?.(project.orgId).catch((error) => console.error('[cloud] pro hours not granted', error));
    }
    const trial = await trialModeFor(supabase as unknown as LedgerRpc, project.orgId, credits);

    return { state, trial, accountMs: msSince(start) };
  };

  const githubCheck = async () => {
    const start = performance.now();
    if (own) {
      const saved = (await deps.saved?.get(project.id)) ?? null;

      return { facts: { sha: EMPTY_TREE, githubToken: null }, saved, githubMs: msSince(start) };
    }

    const facts = await githubFactsOf(hub, repo, project.branch);
    if (deps.saved) {
      await checkWrite({ port: portOf(hub as Installations | null), repo, store: deps.saved, project, baseSha: facts?.sha ?? null, nowMs: deps.nowMs() });
    }
    const saved = (await deps.saved?.get(project.id)) ?? null;

    return { facts, saved, githubMs: msSince(start) };
  };

  const checksStart = performance.now();
  const [accountRes, githubRes, tierRes] = await Promise.allSettled([
    accountCheck(),
    githubCheck(),
    boughtTierOf(supabase, project.orgId)
  ]);
  const checksMs = msSince(checksStart);
  if (accountRes.status === 'rejected') {
    throw accountRes.reason;
  }
  if (githubRes.status === 'rejected') {
    throw githubRes.reason;
  }
  if (tierRes.status === 'rejected') {
    throw tierRes.reason;
  }

  const { state, trial, accountMs } = accountRes.value;
  const { facts, saved, githubMs } = githubRes.value;
  const allowance = allowanceOf(state, trial, credits, tierRes.value);
  const openStart = performance.now();
  const opened = await openSandbox(deps, {
    userId,
    orgId: project.orgId,
    project: { id: project.id, name: project.name, repo },
    sha: facts?.sha ?? saved?.baseSha ?? null,
    githubToken: facts?.githubToken ?? null,
    account: accountOf(user),
    allowance,
    appDir,
    personalOf: project.personalOf
  });
  const openMs = msSince(openStart);
  const limit = await limitReplyOf({ db: supabase, opened, orgId: project.orgId, userId, current: allowance, ladder: TIER_LADDER });

  const { recap: _recap, ...reply } = (await withNames(supabase, opened)) as Opened & { recap?: unknown };
  console.log(JSON.stringify({ event: 'sandbox_open_times', accountMs, githubMs, checksMs, openMs, totalMs: msSince(totalStart) }));

  return json({ ...reply, ...(limit && { limit }) });
}

export async function appsHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.View);
  if (found instanceof Response) {
    return found;
  }

  const { project } = found;
  const facts = project.repo ? await githubFactsOf(call.hub, project.repo, project.branch).catch(() => null) : null;
  if (!project.repo || !facts?.sha) {
    return json({ apps: [] });
  }

  const apps = await appsOfRepo(call.hub as unknown as RepoPort, project.repo, facts.sha).catch(() => []);

  return json({ apps });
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

  const hosted = await hostedFor(found);
  if (hosted) {
    return reject('not_running', Http.Conflict);
  }

  const { deps, project, userId } = found;
  const switched = await switchApp(deps, { projectId: project.id, projectName: project.name, orgId: project.orgId, userId, appDir });

  return switched === Switched.Restarted ? json({ outcome: switched }) : reject('not_running', Http.Conflict);
}

async function recheckAccess(call: Call, found: Known): Promise<void> {
  const { deps, project } = found;
  const row = await deps.saved?.get(project.id);
  if (!deps.saved || !project.repo || (row?.lastError !== NO_WRITE && row?.lastError !== NO_WRITE_ASKED)) {
    return;
  }

  const access = await checkWrite({ port: portOf(call.hub as Installations | null), repo: project.repo, store: deps.saved, project, baseSha: row.baseSha, nowMs: deps.nowMs() });
  const hosted = await hostedFor(found);
  if (hosted) {
    const machine = await hosted.deps.store.byProject(hosted.personalId);
    const proj = machine ? await hosted.deps.machineProjects.find(machine.id, project.id) : null;
    if (access === Access.Allowed && machine?.state === SandboxState.Running && proj?.state === SandboxState.Running && deps.github) {
      await settle({ store: deps.store, provider: deps.provider, saved: deps.saved, copies: deps.copies, github: deps.github, nowMs: deps.nowMs, machineProjects: hosted.deps.machineProjects, repoOf: deps.repoOf }, machine.id, project.id);
    }

    return;
  }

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

  const hosted = await hostedFor(found);
  if (hosted) {
    const repo = found.project.repo ?? ownRepoOf(found.project.id);
    const status = await statusHosted(hosted.deps, { personalId: hosted.personalId, project: { id: found.project.id, name: found.project.name, repo }, userId: found.userId, orgId: found.project.orgId, sha: null });

    return json({ ...status, bar: savedViewOf(status.saved, { nowMs: found.deps.nowMs(), member: found.canEdit }) });
  }

  await recheckAccess(call, found);
  const status = await statusOf(found.deps, { projectId: found.project.id });

  return json({ ...status, bar: savedViewOf(status.saved, { nowMs: found.deps.nowMs(), member: found.canEdit }) });
}

export async function activityHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const hosted = await hostedFor(found);
  if (hosted) {
    return json(await activityHosted(hosted.deps, { personalId: hosted.personalId, projectId: found.project.id, userId: found.userId }));
  }

  return json(await activity(found.deps, { projectId: found.project.id, userId: found.userId }));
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

export async function leaveHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const { deps, project } = found;
  const hosted = await hostedFor(found);
  if (hosted) {
    const machine = await hosted.deps.store.byProject(hosted.personalId);
    const proj = machine ? await hosted.deps.machineProjects.find(machine.id, project.id) : null;
    if (machine?.state !== SandboxState.Running || proj?.state !== SandboxState.Running) {
      return reject('not_running', Http.Conflict);
    }
    if (!deps.saved || !deps.github) {
      return json({ ok: true, saved: null });
    }

    const saved = await settle({ store: deps.store, provider: deps.provider, saved: deps.saved, copies: deps.copies, github: deps.github, nowMs: deps.nowMs, machineProjects: hosted.deps.machineProjects, repoOf: deps.repoOf }, machine.id, project.id);

    return json({ ok: true, saved });
  }

  const row = await deps.store.byProject(project.id);
  if (row?.state !== SandboxState.Running) {
    return reject('not_running', Http.Conflict);
  }
  if (!deps.saved || !deps.github) {
    return json({ ok: true, saved: null });
  }

  const saved = await settle({ store: deps.store, provider: deps.provider, saved: deps.saved, copies: deps.copies, github: deps.github, nowMs: deps.nowMs }, row.id);

  return json({ ok: true, saved });
}

export async function stopHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const hosted = await hostedFor(found);
  if (hosted) {
    const machine = await hosted.deps.store.byProject(hosted.personalId);
    const proj = machine ? await hosted.deps.machineProjects.find(machine.id, found.project.id) : null;
    const stopped = machine && proj ? await stopHosted(hosted.deps, machine, proj, body.discard === true ? StopCause.Confirmed : StopCause.User) : StopResult.Stopped;
    const failure = STOP_FAILURE[stopped];
    if (stopped === StopResult.Unsaved && machine && proj) {
      const files = await unsavedOf(found.deps, machine, placeOf(proj.projectId, proj.port));

      return json({ ok: false, error: failure!.error, files, message: lossMessage(files) }, { status: failure!.status });
    }

    return failure ? json({ ok: false, error: failure.error }, { status: failure.status }) : json({ ok: true });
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
  const copy = saved.copy;
  await change(deps.saved, found.project.id, (now) => (now?.copy?.path === copy.path ? { ...now, copy: { ...now.copy, downloadedAtMs: deps.nowMs() } } : null));

  return json({ ok: true, url });
}

const GITHUB_WEB = 'https://github.com';

export async function saveHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const { deps, project } = found;
  const hosted = await hostedFor(found);
  if (hosted) {
    const machine = await hosted.deps.store.byProject(hosted.personalId);
    const proj = machine ? await hosted.deps.machineProjects.find(machine.id, project.id) : null;
    if (machine?.state !== SandboxState.Running || proj?.state !== SandboxState.Running) {
      return reject('not_running', Http.Conflict);
    }

    const target = await savingOfHosted(hosted.deps, machine, proj);
    if (body.retry === true || body.meant === true) {
      return json({ ok: (await saveOrCopy(deps, target, body.meant === true ? Few.Meant : Few.Doubted)).stop });
    }

    const result = await saveRow(deps, target, body.pull === true ? Pull.Open : Pull.Skip);
    if (result.outcome === SaveOutcome.Saved) {
      return json({ ok: true, branch: result.branch, branchUrl: `${GITHUB_WEB}/${target.repo}/tree/${result.branch}`, pullUrl: result.pullUrl, pullError: result.pullError });
    }

    return json({ ok: result.outcome === SaveOutcome.Nothing, error: result.outcome, message: result.message }, { status: result.outcome === SaveOutcome.Nothing ? Http.Ok : Http.Conflict });
  }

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
