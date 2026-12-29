import { env } from '$env/dynamic/private';
import { OrgAction, can } from '$lib/org-roles';
import { appOrigin } from '$lib/server/app-url';
import { appDb, appStoreOf } from '$lib/server/app-events/app-db';
import { triggerPort, eventsAvailable } from '$lib/server/app-events/instance';
import { Check, syncOrg } from '$lib/server/app-events/sync';
import { forwardMessages } from '$lib/server/ai-credits/messages-proxy';
import { proxyDeps } from '$lib/server/ai-credits/proxy-env';
import { creditLedger } from '$lib/server/ai-credits/ledger-db';
import { trialModeFor } from '$lib/server/ai-credits/trial-state';
import type { LedgerRpc } from '$lib/server/ai-credits/ledger';
import { boughtTierOf } from '$lib/server/cloud/bought-tier';
import { pushToUsers, vapidFromEnv } from '$lib/server/cloud/notify';
import { dbNotifyStore } from '$lib/server/cloud/notify-db';
import { allowanceOf, creditsSwitchOf, planOf } from '$lib/server/cloud/plan';
import { sandboxDeps } from '$lib/server/cloud-sandbox/deps';
import { githubFactsOf } from '$lib/server/cloud-sandbox/github-facts';
import { machineAuth } from '$lib/server/cloud-sandbox/machine-auth-db';
import { Outcome, openSandbox } from '$lib/server/cloud-sandbox/service';
import { sandboxStore } from '$lib/server/cloud-sandbox/ledger-db';
import { hubForOrg } from '$lib/server/site-edit/live-hub';
import { MachineProvider, MachineSize, machineProviderOf, millicreditsPerMinute } from '$lib/machine-rates';
import type { ProxyDeps } from '$lib/server/ai-credits/messages-proxy';
import { Caller, machineCallerOf } from '$lib/server/cloud-sandbox/machine-auth';
import { SandboxState } from '$lib/server/cloud-sandbox/states';
import { runLedger } from './capped-ledger';
import { readForRun, readerOf, type Reader } from './reading';
import { RUN_HEADER } from '../../../../inspect/src/host/ai/credits-relay';
import type { Ask } from './decide';
import { proactiveDb, proactiveStoreOf } from './db-store';
import type { Home, MachinePorts } from './machine-api';
import { namedOf, pushOf } from './notice';
import { appsAccess, runningHome } from '$lib/server/composio/apps-access-live';
import { appsPort } from '$lib/server/composio/instance';
import { RULES, Wake, runCredits, switchedOn, wakeOf } from './rules';
import type { Project, Run } from './store';
import { Started, type Facts, type TickDeps } from './tick';
import { followingOf } from './watches';

const WEB_ORIGIN = 'https://oh.feega.app';
const MODEL = 'claude-haiku-5-5';
const MAX_TOKENS = 300;
const ISSUES_SHOWN = 10;

async function roleOf(orgId: string, userId: string) {
  const { data } = await proactiveDb().from('orgs_members').select('role').eq('org_id', orgId).eq('user_id', userId).maybeSingle();

  return (data as { role: Parameters<typeof can>[0] } | null)?.role ?? null;
}

const canEdit = async (orgId: string, userId: string): Promise<boolean> => {
  const role = await roleOf(orgId, userId);

  return role !== null && can(role, OrgAction.Edit);
};

async function teamProject(projectId: string): Promise<{ repo: string | null; name: string; branch: string | null } | null> {
  const { data } = await proactiveDb().from('team_projects').select('name, repo, branch').eq('id', projectId).maybeSingle();

  return data as { repo: string | null; name: string; branch: string | null } | null;
}

async function allowanceFor(orgId: string) {
  const db = proactiveDb();
  const { state } = await planOf(db, orgId);
  const credits = creditsSwitchOf(env);
  const allowance = allowanceOf(state, await trialModeFor(db as unknown as LedgerRpc, orgId, credits), credits, await boughtTierOf(db, orgId));

  return { state, allowance };
}

async function mayRun(project: Project): Promise<Wake> {
  if (!(await teamProject(project.projectId))) {
    return Wake.No;
  }
  const { state, allowance } = await allowanceFor(project.orgId);
  const standing = { role: await roleOf(project.orgId, project.userId), state, onCloudPlan: allowance.onCloudPlan, outOfCredits: Boolean(allowance.outOfCredits), balance: await creditLedger().balance(project.orgId) };

  return wakeOf(standing, runCredits);
}

const maySpend = async (orgId: string, userId: string): Promise<boolean> => {
  const role = await roleOf(orgId, userId);

  return role !== null && can(role, OrgAction.Billing);
};

async function facts(project: Project): Promise<Facts | null> {
  const found = await teamProject(project.projectId);
  const hub = found?.repo ? await hubForOrg(project.orgId) : null;
  const github = found?.repo ? await githubFactsOf(hub, found.repo, found.branch) : null;
  if (!found?.repo) {
    return { head: null, news: [] };
  }
  if (!github) {
    return null;
  }

  const since = new Date(project.lookedAt).toISOString();
  const response = await fetch(`https://api.github.com/repos/${found.repo}/issues?state=all&since=${since}&per_page=${ISSUES_SHOWN}`, { headers: { authorization: `Bearer ${github.githubToken}`, accept: 'application/vnd.github+json' } }).catch(() => null);
  if (!response?.ok) {
    return null;
  }
  const issues = (await response.json()) as { number: number; title: string; state: string; pull_request?: unknown }[];
  const commits = github.sha && project.head && github.sha !== project.head ? ['new commits on the main branch'] : [];

  return { head: github.sha, news: [...commits, ...issues.map((one) => `${one.pull_request ? 'pull request' : 'issue'} #${one.number} ${one.state}: ${one.title.slice(0, RULES.lineChars)}`)] };
}

const askOf = (project: Project): Ask => async (system, text) => {
  const request = new Request(`${WEB_ORIGIN}/api/v1/ai/v1/messages`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: MODEL, max_tokens: MAX_TOKENS, system, messages: [{ role: 'user', content: text }] }) });
  const reply = await forwardMessages(request, project.orgId, proxyDeps(request, new URL(appOrigin(new URL(WEB_ORIGIN))), project.userId));
  if (!reply.ok) {
    return null;
  }

  return ((await reply.json()) as { content?: { text?: string }[] }).content?.[0]?.text ?? '';
};

async function start(project: Project): Promise<Started> {
  const deps = sandboxDeps();
  const found = await teamProject(project.projectId);
  if (!deps || !found?.repo) {
    return Started.Refused;
  }
  const others = (await deps.store.live()).some((row) => row.createdBy === project.userId && row.projectId !== project.projectId);
  if (others) {
    return Started.Busy;
  }

  const db = proactiveDb();
  const { allowance } = await allowanceFor(project.orgId);
  const { data } = await db.auth.admin.getUserById(project.userId);
  const hub = await hubForOrg(project.orgId);
  const github = await githubFactsOf(hub, found.repo, found.branch);
  const saved = await deps.saved?.get(project.projectId);
  const opened = await openSandbox(deps, {
    userId: project.userId,
    orgId: project.orgId,
    project: { id: project.projectId, name: found.name, repo: found.repo },
    sha: github?.sha ?? saved?.baseSha ?? null,
    githubToken: github?.githubToken ?? null,
    account: { emailConfirmed: Boolean(data.user?.email_confirmed_at), createdAtMs: Date.parse(data.user?.created_at ?? '') || Date.now() },
    allowance,
    appDir: null
  });

  return opened.outcome === Outcome.Refused ? Started.Refused : Started.Started;
}

async function machineSpent(machineId: string) {
  const { data } = await proactiveDb().from('cloud_sandboxes').select('provider, state, charged_minutes').eq('id', machineId).maybeSingle();
  const row = data as { provider: string; state: string; charged_minutes: number } | null;

  return { minutes: row?.charged_minutes ?? 0, millicreditsPerMinute: millicreditsPerMinute(machineProviderOf(row?.provider) ?? MachineProvider.Vercel, MachineSize.TwoCpuFourGb), stopped: row === null || row.state === SandboxState.Stopped };
}

export async function cappedDeps(request: Request, deps: ProxyDeps): Promise<ProxyDeps> {
  const mark = request.headers.get(RUN_HEADER);
  const caller = await machineCallerOf(request, machineAuth());
  if (caller.kind !== Caller.Machine || !switchedOn(env) || !mark) {
    return deps;
  }
  const project = (await home(caller.sandboxId))?.projectId ?? null;

  return { ...deps, ledger: await runLedger(deps.ledger, proactiveStoreOf(proactiveDb()), project, mark) };
}

export const machineReader = (request: Request): Promise<Reader | null> =>
  readerOf(request, { auth: machineAuth(), on: switchedOn(env), store: proactiveStoreOf(proactiveDb()), home: runningHome, access: (asked) => appsAccess(asked, new URL(asked.url), OrgAction.ManageApps) });

export const machineRead = (reader: Reader, tool: string, args: Record<string, unknown>) => readForRun({ read: appsPort().read, log: proactiveStoreOf(proactiveDb()).logRead, now: Date.now }, reader, tool, args);

export async function recordConsent(orgId: string, toolkit: string, userId: string): Promise<void> {
  if (switchedOn(env)) {
    await proactiveDb().from('proactive_consents').upsert({ org_id: orgId, toolkit, user_id: userId, given_at: new Date().toISOString() }, { onConflict: 'org_id,toolkit' });
  }
}

const appName = (slug: string): Promise<string> => triggerPort().appName(slug);

const notify = async (project: Project, run: Run): Promise<void> => {
  const told = { ...run, wokeBy: await namedOf(appName, run.wokeBy, project.followed) };
  await pushToUsers({ store: dbNotifyStore, keys: vapidFromEnv() }, [project.userId], pushOf(told, `${WEB_ORIGIN}/app`));
};

export const tickDeps = (): TickDeps => ({ store: proactiveStoreOf(proactiveDb()), now: Date.now, mayRun, facts, ask: askOf, start, notify, machineSpent });

async function home(sandboxId: string): Promise<Home | null> {
  const row = (await sandboxStore(proactiveDb()).live()).find((one) => one.id === sandboxId);
  const project = row ? await teamProject(row.projectId) : null;

  return row && project ? { orgId: row.orgId, projectId: row.projectId, name: project.name, repo: project.repo } : null;
}

async function subscribe(orgId: string): Promise<void> {
  if (eventsAvailable()) {
    await syncOrg({ store: appStoreOf(appDb()), port: triggerPort() }, orgId, Check.Local);
  }
}

export const machinePorts = (): MachinePorts => ({
  auth: machineAuth(),
  on: switchedOn(env),
  store: proactiveStoreOf(proactiveDb()),
  now: Date.now,
  home,
  canEdit,
  maySpend,
  connected: async (orgId) => (eventsAvailable() ? triggerPort().connected(orgId) : []),
  appName,
  watches: (_orgId, apps, repo, assignments, choices) => followingOf(triggerPort(), apps, repo, assignments, choices),
  subscribe,
  notify,
  machineSpent
});
