import type { CloudAct, CloudWork } from '../cloud-work';
import type { PresenceBody, ProjectFacts } from '../../../packages/project-sync/src/sync';
import type { ShareVisibility } from './share-port';
import { githubMenuOf, githubSettingsUrl, type PullState } from './github-account';
import type { FigmaApi, FigmaStatus, ImportedTokens } from './figma-import';
import type { ImportedComponents } from './figma-components';
import type { AppToolsApi, AppsApi, AppsListing } from './apps-host';
import { PhoneOutcome, type PushEvent } from '../../../packages/share-protocol/src/push';
import { resultOf } from '../../../packages/carry-on/src/answer';
import type { CarryApi, NewerWire } from '../../../packages/carry-on/src/host';
import { inviteApi } from './invite/invite-api';
import { Surface } from '@feega/site-text/service';
import type { TeamApi, TeamDraft } from './content/team-mode';
import { teamPageUrl, type MobileDevice, type Team } from './teams';
import type { AnswerInput, InviteResult, ProfileView } from './onboarding-profile';
import type { AiCredits } from '../messages';
import type { CreditUse, UseGroup, UsePeriod } from './usage/credit-use';

export const CLOUD_BASE = 'https://oh.feega.app';

const HTTP_UNAUTHORIZED = 401;
const HTTP_OK_MAX = 299;
const HTTP_PAYMENT_REQUIRED = 402;
const PLAN_REQUIRED = 'plan_required';
const SEATS_EXHAUSTED = 'seats_exhausted';
const SEATS_REQUIRED = 'seats_required';
const TEAM_REQUIRED = 'team_required';
const BILLING_PATH = '/app/settings/billing';
const GATEWAY_PATH = '/api/v1/ai';

export enum VisitorRole {
  Viewer = 'viewer',
  Editor = 'editor',
  Client = 'client'
}

export enum CloudFailure {
  NotSignedIn = 'not-signed-in',
  PlanRequired = 'plan-required',
  SeatsExhausted = 'seats-exhausted',
  SeatsRequired = 'seats-required',
  TeamRequired = 'team-required',
  Http = 'http'
}

export class CloudError extends Error {
  constructor(
    readonly failure: CloudFailure,
    message: string,
    readonly status?: number,
    readonly retryAfter?: number
  ) {
    super(message);
  }
}

export type CloudComment = {
  id: string;
  sessionId: string;
  authorId: string;
  authorName: string;
  body: string;
  selector: string;
  sourceFile: string;
  sourceLine: number;
  sourceCol: number;
  parentId: string | null;
  revisionId?: string | null;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
};

export type CommentDraft = { body: string; selector: string; sourceFile: string; sourceLine: number; sourceCol: number; parentId?: string };

export type RevisionChange = { file: string; prop: string; value: string };

export type ReviewStatus = 'open' | 'changes_requested' | 'approved';

export type RevisionVerdict = { reviewerId: string; reviewerName: string; verdict: 'approved' | 'changes_requested'; note: string | null; decidedAt: string };

export type CloudRevision = { id: string; sessionId: string; number: number; authorId: string; summary: string; changes: RevisionChange[]; createdAt: string; verdicts: RevisionVerdict[]; status: ReviewStatus };

export type CloudRevisions = { status: ReviewStatus; revisions: CloudRevision[] };

export type CloudReview = { status: ReviewStatus; revision: CloudRevision | null; openComments: CloudComment[] };

export type ProFile = { path: string; content: string };

export type CloudPlan = { state: string; editors: number; seats: number; shareLink: boolean; shareOrg: boolean };

export type StartedSession = { id: string; url: string; hostToken: string; expiresAt: string };

export type LiveSession = { id: string; url: string; projectName: string; hostName: string; startedAt: string; expiresAt: string; status: string };


export type CloudDeps = { base?: string; token: () => Promise<string | null>; fetch?: typeof fetch };

export type CloudApi = ReturnType<typeof cloudApi>;

enum Verb {
  Get = 'GET',
  Post = 'POST',
  Patch = 'PATCH',
  Put = 'PUT',
  Delete = 'DELETE'
}

const verbOf = (name: string): Verb => Object.values(Verb).find((verb) => verb === name) ?? Verb.Get;

export function cloudApi({ base = CLOUD_BASE, token, fetch: send = fetch }: CloudDeps) {
  async function call<T>(verb: Verb, path: string, body?: unknown): Promise<T> {
    const bearer = await token();
    if (!bearer) {
      throw new CloudError(CloudFailure.NotSignedIn, 'not signed in to Feega');
    }
    const response = await send(`${base}/api/v1${path}`, {
      method: verb,
      headers: { authorization: `Bearer ${bearer}`, ...(body !== undefined && { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string; message?: string; retryAfter?: number };
    if (payload.error === SEATS_EXHAUSTED) {
      throw new CloudError(CloudFailure.SeatsExhausted, 'No editor seats left', response.status);
    }
    if (payload.error === SEATS_REQUIRED) {
      throw new CloudError(CloudFailure.SeatsRequired, `Live share is part of Feega Cloud. Upgrade at ${base}${BILLING_PATH}`, response.status);
    }
    if (payload.error === TEAM_REQUIRED) {
      throw new CloudError(CloudFailure.TeamRequired, 'Sharing with collaborators only needs a Feega Cloud team', response.status);
    }
    if (response.status === HTTP_PAYMENT_REQUIRED || payload.error === PLAN_REQUIRED) {
      throw new CloudError(CloudFailure.PlanRequired, 'Feega Cloud needs a paid plan', response.status);
    }
    if (response.status === HTTP_UNAUTHORIZED) {
      throw new CloudError(CloudFailure.NotSignedIn, 'not signed in to Feega', response.status);
    }
    if (!response.ok) {
      throw new CloudError(CloudFailure.Http, payload.message ?? payload.error ?? `request failed (${response.status})`, response.status, payload.retryAfter);
    }
    return payload as T;
  }

  const commentsPath = (id: string) => `/sessions/${id}/comments`;

  const SITE_EDIT = '/site-edit';

  const siteEdit: TeamApi = {
    match: async (repo, branch) => {
      const { site } = await call<{ site: { origin: string; slug: string } | null }>(Verb.Get, `${SITE_EDIT}/sites/match?${new URLSearchParams({ repo, branch })}`);

      return site && { origin: site.origin, slug: site.slug };
    },
    drafts: async (origin) => (await call<{ drafts: TeamDraft[] }>(Verb.Get, `${SITE_EDIT}/drafts?${new URLSearchParams({ origin })}`)).drafts,
    saveDraft: async (origin, route, original, text) => void (await call<unknown>(Verb.Put, `${SITE_EDIT}/drafts`, { origin, route, original, text })),
    publish: async (origin, routes) => void (await call<unknown>(Verb.Post, `${SITE_EDIT}/publish`, { origin, routes, surface: Surface.Editor })),
    schedule: async (origin, runAt) => void (await call<unknown>(Verb.Post, `${SITE_EDIT}/schedules`, { origin, runAt, surface: Surface.Editor }))
  };

  const figma: FigmaApi = {
    status: () => call<FigmaStatus>(Verb.Get, '/figma'),
    connect: () => call<{ redirectUrl: string }>(Verb.Post, '/figma', {}),
    tokens: (file) => call<ImportedTokens>(Verb.Post, '/figma/tokens', { file }),
    components: (file, ids) => call<ImportedComponents>(Verb.Post, '/figma/components', { file, ids }),
    files: (project) => call(Verb.Get, `/figma/files?${new URLSearchParams({ project })}`),
    file: (file) => call(Verb.Get, `/figma/file?${new URLSearchParams({ file })}`),
    pictures: (file, ids) => call(Verb.Get, `/figma/pictures?${new URLSearchParams({ file, ids: ids.join(',') })}`)
  };

  const CARRY_PATH = '/api/v1/carry-on';

  async function carryCall(route: string, body: unknown): Promise<{ status: number; payload: Record<string, unknown> }> {
    const bearer = await token();
    if (!bearer) {
      return { status: HTTP_UNAUTHORIZED, payload: {} };
    }

    const response = await send(`${base}${CARRY_PATH}/${route}`, { method: Verb.Post, headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });

    return { status: response.status, payload: (await response.json().catch(() => ({}))) as Record<string, unknown> };
  }

  const carry: CarryApi = {
    snapshot: async (body) => {
      const { status, payload } = await carryCall('snapshot', body);

      return resultOf(status, payload);
    },
    newer: async (ask) => {
      const { status, payload } = await carryCall('newer', ask);

      return status <= HTTP_OK_MAX ? ((payload.newer as NewerWire | null) ?? null) : null;
    }
  };

  const apps: AppsApi & AppToolsApi = {
    list: (filter) => call<AppsListing>(Verb.Get, `/apps?${new URLSearchParams({ search: filter.search, category: filter.category })}`),
    connect: (toolkit) => call<{ redirectUrl: string }>(Verb.Post, '/apps', { toolkit }),
    disconnect: (toolkit) => call<unknown>(Verb.Delete, `/apps?${new URLSearchParams({ toolkit })}`),
    findTools: async (query) => (await call<{ tools: unknown[] }>(Verb.Get, `/apps/tools?${new URLSearchParams({ query })}`)).tools,
    runTool: async (tool, args) => (await call<{ data: unknown }>(Verb.Post, '/apps/run', { tool, arguments: args })).data,
    triggers: () => call<unknown>(Verb.Get, '/apps/triggers')
  };

  return {
    figma,
    apps,
    carry,
    startSession: (projectName: string, visitorRole: VisitorRole, visibility: ShareVisibility, teamProjectId?: string, repo?: string) => call<StartedSession>(Verb.Post, '/sessions', { projectName, visitorRole, visibility, ...(teamProjectId && { teamProjectId }), ...(teamProjectId && repo && { repo }) }),
    profileName: async () => (await call<{ name?: string }>(Verb.Get, '/me/profile')).name,
    githubUrl: githubSettingsUrl(base),
    github: async () => githubMenuOf(await call<{ state?: string; login?: string | null }>(Verb.Get, '/me/github'), base),
    pull: async (repo: string, branch: string) => (await call<{ pull: PullState | null }>(Verb.Get, `/me/github/pull?${new URLSearchParams({ repo, branch })}`)).pull,
    teamUrl: teamPageUrl(base),
    gatewayUrl: `${base}${GATEWAY_PATH}`,
    credits: async (): Promise<AiCredits> => {
      const { balance, buyUrl, enabled, monthly, monthlyTotal, renewsAt, plan, planUrl, machinesStopAt, edits, popular, fresh } = await call<AiCredits>(Verb.Get, '/me/credits');

      return { balance, buyUrl, enabled: enabled === true, ...(monthly !== undefined && { monthly }), ...(monthlyTotal !== undefined && { monthlyTotal }), ...(renewsAt && { renewsAt }), ...(plan !== undefined && { plan }), ...(planUrl && { planUrl }), ...(machinesStopAt && { machinesStopAt }), ...(edits && { edits }), ...(popular && { popular }), ...(fresh && { fresh }) };
    },
    creditUse: async (by: UseGroup) => (await call<CreditUse>(Verb.Get, `/me/credits/use?by=${by}`)).periods,
    invite: inviteApi((verb, path, body) => call(verbOf(verb), path, body), base),
    siteEdit,
    onboarding: () => call<ProfileView>(Verb.Get, '/me/onboarding'),
    answerOnboarding: (input: AnswerInput) => call<ProfileView>(Verb.Put, '/me/onboarding', input),
    skipOnboarding: () => call<ProfileView>(Verb.Post, '/me/onboarding', {}),
    inviteTeam: async (orgId: string, email: string, role: string): Promise<InviteResult> => {
      await call<unknown>(Verb.Post, `/orgs/${orgId}/team`, { op: 'invite', email, role });

      return { email, ok: true };
    },
    pushPhone: async (events: PushEvent[]): Promise<PhoneOutcome> => {
      try {
        const { outcome } = await call<{ outcome?: string }>(Verb.Post, '/me/push', { events });

        return Object.values(PhoneOutcome).find((known) => known === outcome) ?? PhoneOutcome.Unavailable;
      } catch (error) {
        return error instanceof CloudError && error.failure === CloudFailure.NotSignedIn ? PhoneOutcome.Muted : PhoneOutcome.Unavailable;
      }
    },
    mobileDevices: async (): Promise<MobileDevice[]> => (await call<{ devices: MobileDevice[] }>(Verb.Get, '/me/devices')).devices,
    teams: async () => (await call<{ orgs: Team[] }>(Verb.Get, '/orgs')).orgs,
    chooseTeam: (orgId: string) => call<unknown>(Verb.Put, '/orgs/active', { org_id: orgId }),
    cloudPlan: () => call<CloudPlan>(Verb.Get, '/cloud/plan'),
    hostTicket: (id: string) => call<{ ticket: string; expiresIn: number }>(Verb.Post, `/sessions/${id}/ticket`),
    keysCode: (project: string, names: string[]) => call<{ code: string; expiresAtMs: number }>(Verb.Post, `/projects/${project}/env/send-code`, { names }),
    saveEnv: (project: string, vars: { key: string; value: string }[]) => call<unknown>(Verb.Put, `/projects/${project}/env`, { vars }),
    keysOpen: (code: string, repo: string) => call<{ project: string; names: string[] }>(Verb.Post, '/keys-send', { code, repo }),
    keysSend: (code: string, repo: string, vars: { key: string; value: string }[]) => call<{ names: string[] }>(Verb.Post, '/keys-send', { code, repo, vars }),
    lease: (mode: 'use' | 'peek') => call<{ stopsInMs: number | null; because?: 'idle' | 'cap' }>(Verb.Post, '/me/lease', { mode }),
    work: (act: CloudAct) => call<CloudWork>(Verb.Post, '/me/work', { act }),
    closeSession: (id: string) => call<{ snapshotUploadUrl: string }>(Verb.Post, `/sessions/${id}/close`),
    removeMember: (id: string, userId: string) => call<unknown>(Verb.Delete, `/sessions/${id}/members/${userId}`),
    heartbeat: (id: string) => call<{ ok: boolean }>(Verb.Post, `/sessions/${id}/heartbeat`),
    liveSessions: async () => (await call<{ sessions: LiveSession[] }>(Verb.Get, '/sessions?status=live')).sessions,
    snapshot: (id: string, name: string) => call<{ url: string }>(Verb.Post, `/sessions/${id}/snapshots`, { name }),
    comments: async (id: string, openOnly: boolean) => (await call<{ comments: CloudComment[] }>(Verb.Get, `${commentsPath(id)}${openOnly ? '?open=1' : ''}`)).comments,
    addComment: (id: string, draft: CommentDraft, as?: string) => call<CloudComment>(Verb.Post, commentsPath(id), { ...draft, ...(as && { as }) }),
    resolve: (id: string, commentId: string, note?: string) => call<CloudComment>(Verb.Patch, `${commentsPath(id)}/${commentId}`, { resolved: true, ...(note && { note }) }),
    revisions: (id: string) => call<CloudRevisions>(Verb.Get, `/sessions/${id}/revisions`),
    publishRevision: (id: string, summary: string, changes: RevisionChange[]) => call<{ id: string; number: number }>(Verb.Post, `/sessions/${id}/revisions`, { summary, changes }),
    review: (id: string) => call<CloudReview>(Verb.Get, `/sessions/${id}/review`),
    setMember: (id: string, userId: string, role: VisitorRole) => call<unknown>(Verb.Post, `/sessions/${id}/members/${userId}`, { role }),
    projectSeen: (facts: ProjectFacts) => call<{ id: string }>(Verb.Post, '/projects/seen', facts),
    projectPresence: (id: string, body: PresenceBody) => call<{ ok: boolean }>(Verb.Post, `/projects/${id}/presence`, body),
    cloudNewer: (id: string) => call<{ newer: boolean; rev: string | null; path?: string }>(Verb.Get, `/projects/${id}/cloud-newer`),
    sandboxUrl: (id: string) => `${base}/app/sandbox/${id}`,
    pageShares: {
      publish: (input: { title: string; html: string }) => call<{ id: string; url: string }>(Verb.Post, '/page-shares', input),
      revoke: async (id: string) => void (await call<unknown>(Verb.Delete, `/page-shares/${id}`))
    },
    libraryPro: async (id: string, framework: string) => (await call<{ files: ProFile[] }>(Verb.Get, `/library/pro/${id}?framework=${framework}`)).files
  };
}
