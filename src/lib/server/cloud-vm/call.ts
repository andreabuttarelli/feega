import { clientPreviewAllowed } from '$lib/server/cloud/entry';
import { can, OrgAction } from '$lib/org-roles';
import { refusalOf } from '$lib/server/cloud-sandbox/edit-gate';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureProfile } from '$lib/server/repos/profiles';
import { listMemberships } from '$lib/server/repos/orgs';
import type { Db } from '$lib/server/db/client';
import { randomBytes } from 'node:crypto';
import { redirect, text, type Cookies, type RequestEvent, type RequestHandler } from '@sveltejs/kit';
import { NEW_PROJECT_PATH, isSandboxPath, projectReturnOf } from '$lib/projects/paths';
import { cloudApi, failed, type CloudCall } from './api';
import { cloudSecret, githubApp, realtimeOf, roomJwtSecret, type GitHubApp } from './config';
import { authorizeUrl, github, grantOf, installUrlOf, keeperOf } from './github';
import type { HeldGrant } from './grant-cookie';
import { GITHUB_SETTINGS_PATH } from '$lib/github-account/status';
import { connectAccount, disconnectAccount, keepRenewed } from '$lib/server/github-account/account';
import { teamGrantOf } from '$lib/server/github-account/team-grant';
import { liveTeamDeps } from '$lib/server/github-account/team-live';
import { orgGithubVault } from '$lib/server/repos/github-connections';
import { teamOrgOf } from '$lib/server/site-edit/team-access';
import { loginPathFor } from '$lib/return-path';
import { noticePage } from './notice-page';
import { previewBucket } from './preview-bucket';
import { previewStoreOf } from './previews';
import { roomGate } from './room-gate';
import { roomTokenMinter } from './room-token';
import { chooseOrg, ORG_COOKIE } from '$lib/server/tenancy/context';
import { bearerEvent, bearerOf } from '$lib/server/api/bearer-page';
import { carriesBearer } from '$lib/server/csrf';

enum Http {
  NoContent = 204,
  Found = 302,
  BadRequest = 400,
  Unauthorized = 401,
  Forbidden = 403,
  Unavailable = 503
}

const OAUTH_COOKIE = 'feega_cloud_oauth';
const SIGN_IN_PATH = '/api/cloud/github';
const CALLBACK_PATH = `${SIGN_IN_PATH}/callback`;
const OAUTH_MAX_AGE_S = 10 * 60;
const STATE_BYTES = 16;
const STUDIO_PATH = '/studio';
const SETUP_ACTION = 'setup_action';
const REQUEST_ACTION = 'request';
const NOT_TEAM_ADMIN = 'only an admin connects GitHub for the team';
const ROLE_FORBIDDEN = 'your role cannot use this';
const NO_OAUTH = 'sign in unavailable, set GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET and GITHUB_APP_SLUG';

export enum Standing {
  Enforced = 'enforced',
  Exempt = 'exempt'
}

const READ_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

type Handler = (call: CloudCall, url: URL, body: Record<string, unknown>) => Response | Promise<Response>;

const STUDIOS_PATH = '/app/studios';
const RETURN_PATHS = new Set([GITHUB_SETTINGS_PATH, STUDIOS_PATH]);

export function returnOf(next: string | null): string {
  return next && (RETURN_PATHS.has(next) || isSandboxPath(next)) ? next : projectReturnOf(next);
}

async function signedInOrLogin(event: RequestEvent) {
  const { user } = await event.locals.safeGetSession();
  if (!user) {
    redirect(Http.Found, loginPathFor(event.url));
  }

  return user;
}

const NOTICES = {
  expired: { status: Http.BadRequest, title: 'The connection took too long', text: 'GitHub came back after the sign-in had expired. Start again and it will finish.', button: { label: 'Connect GitHub', href: SIGN_IN_PATH } },
  notAdmin: { status: Http.Forbidden, title: 'Only an admin can connect GitHub', text: 'Ask an admin of your team to connect GitHub, or ask them to make you an admin.', button: { label: 'Back to Feega', href: GITHUB_SETTINGS_PATH } },
  approval: { status: 200, title: 'Waiting for approval', text: 'Your GitHub organisation needs an owner to approve the Feega app. Once they do, come back here and the connection finishes by itself.', button: { label: 'Back to Feega', href: GITHUB_SETTINGS_PATH } }
};

async function signedInUser(event: RequestEvent) {
  const { user } = await event.locals.safeGetSession();
  if (!user) {
    return text('sign in to Feega first', { status: Http.Unauthorized });
  }
  return user;
}

async function membershipOf(event: RequestEvent, userId: string) {
  const db = (await event.locals.db()) as Db | null;

  return db ? chooseOrg(await listMemberships(db, userId), event.cookies.get(ORG_COOKIE) ?? null) : null;
}

async function openCloud(event: RequestEvent, action: OrgAction, standing: Standing): Promise<CloudCall | Response> {
  const user = await signedInUser(event);
  if (user instanceof Response) {
    return user;
  }

  const membership = await membershipOf(event, user.id);
  if (membership && !can(membership.role, action)) {
    return Response.json({ error: ROLE_FORBIDDEN, role: membership.role, studio: STUDIO_PATH }, { status: Http.Forbidden });
  }
  if (membership && standing === Standing.Enforced && action === OrgAction.Edit && !READ_METHODS.has(event.request.method)) {
    const refused = await refusalOf((await event.locals.db()) as unknown as SupabaseClient, membership.org.id, user.id);
    if (refused) {
      return refused;
    }
  }

  const { session } = await event.locals.safeGetSession();

  const secret = cloudSecret();
  const app = githubApp();
  const team = liveTeamDeps();
  const held = app && membership ? await teamGrantOf(team, membership.org.id) : null;
  const renewed = (current: HeldGrant) => (grant: HeldGrant['grant']) => {
    void keepRenewed({ vault: team.orgVault, secret, held: current, grant }).catch((error) => console.error('github grant not kept', error));
  };
  const keeper = held && app ? keeperOf({ grant: held.grant, app: { clientId: app.clientId, secret: app.secret }, onRenew: renewed(held) }) : null;

  return {
    userId: user.id,
    secret,
    app,
    login: held?.user.login ?? '',
    avatar: held?.user.avatar ?? '',
    who: async () => {
      const profile = await ensureProfile((await event.locals.db()) as Db, user);

      return { name: profile.displayName, avatar: profile.picture };
    },
    hub: keeper && app ? github(keeper, { installUrl: installUrlOf(app.slug) }) : null,
    realtime: realtimeOf(),
    sessionToken: session?.access_token ?? '',
    gate: roomGate,
    store: previewStoreOf(previewBucket()),
    clientPreview: async () => clientPreviewAllowed((await event.locals.db()) as Db, user.id, event.cookies.get(ORG_COOKIE) ?? null),
    send: fetch,
    log: (entry) => console.error('cloud boot failure', JSON.stringify(entry))
  };
}

const bodyOf = async (request: Request) => (request.method === 'GET' || request.method === 'DELETE' ? {} : ((await request.json().catch(() => ({}))) as Record<string, unknown>));

async function asBearerEvent(event: RequestEvent): Promise<RequestEvent | Response> {
  if (!carriesBearer(event.request)) {
    return event;
  }

  const bearer = await bearerOf(event.request);
  if (bearer instanceof Response) {
    return bearer;
  }

  const { locals, cookies } = bearerEvent(bearer, event.request, event.url, event.url.pathname);

  return { ...event, locals: { ...event.locals, ...locals }, cookies } as unknown as RequestEvent;
}

export function cloudRoute(handler: Handler, action: OrgAction = OrgAction.Edit, standing: Standing = Standing.Enforced): RequestHandler {
  return async (event) => {
    const call = await openCloud(event, action, standing);
    if (call instanceof Response) {
      return call;
    }

    return Promise.resolve(handler(call, event.url, await bodyOf(event.request))).catch(failed);
  };
}

export function phoneCloudRoute(handler: Handler, action: OrgAction = OrgAction.Edit, standing: Standing = Standing.Enforced): RequestHandler {
  const served = cloudRoute(handler, action, standing);

  return async (signed) => {
    const event = await asBearerEvent(signed);

    return event instanceof Response ? event : served(event);
  };
}

export const roomRoute: RequestHandler = (event) => (event.url.searchParams.has('code') ? cloudApi.computerRoom({ secret: cloudSecret(), realtime: realtimeOf(), gate: roomGate, mint: roomTokenMinter(roomJwtSecret()) }, event.url) : cloudRoute(cloudApi.room, OrgAction.View)(event));

export async function signIn(event: RequestEvent): Promise<Response> {
  const user = await signedInOrLogin(event);

  const app = githubApp();
  if (!app) {
    return text(NO_OAUTH, { status: Http.Unavailable });
  }

  const orgId = await teamOrgOf(event, user.id, OrgAction.ManageGithub);
  if (!orgId) {
    return noticePage(NOTICES.notAdmin);
  }

  const state = randomBytes(STATE_BYTES).toString('hex');
  const next = returnOf(event.url.searchParams.get('next'));
  event.cookies.set(OAUTH_COOKIE, JSON.stringify({ state, next, userId: user.id, orgId }), { path: SIGN_IN_PATH, httpOnly: true, sameSite: 'lax', maxAge: OAUTH_MAX_AGE_S });
  redirect(Http.Found, authorizeUrl({ clientId: app.clientId, state, redirect: `${event.url.origin}${CALLBACK_PATH}` }));
}

function pendingOf(cookies: Cookies): { state: string; next: string; userId: string; orgId: string } | null {
  try {
    return JSON.parse(cookies.get(OAUTH_COOKIE) ?? 'null');
  } catch {
    return null;
  }
}

type Connecting = { orgId: string; grant: HeldGrant['grant']; app: GitHubApp; secret: string; connectedBy?: string };

async function connectWith({ orgId, grant, app, secret, connectedBy }: Connecting) {
  let current = grant;
  const keeper = keeperOf({
    grant,
    app: { clientId: app.clientId, secret: app.secret },
    onRenew: (renewed: HeldGrant['grant']) => {
      current = renewed;
    }
  });

  return connectAccount({ userId: orgId, grant: () => current, secret, hub: github(keeper), vault: orgGithubVault(), extra: connectedBy ? { connected_by: connectedBy } : undefined });
}

export async function callback(event: RequestEvent): Promise<Response> {
  const user = await signedInOrLogin(event);
  const app = githubApp();
  if (!app) {
    return text(NO_OAUTH, { status: Http.Unavailable });
  }

  const { url, cookies } = event;
  const secret = cloudSecret();
  if (url.searchParams.get(SETUP_ACTION) === REQUEST_ACTION) {
    return noticePage(NOTICES.approval);
  }
  if (url.searchParams.has(SETUP_ACTION)) {
    const orgId = await teamOrgOf(event, user.id, OrgAction.ManageGithub);
    const held = orgId ? await teamGrantOf(liveTeamDeps(), orgId) : null;
    if (orgId && held) {
      await connectWith({ orgId, grant: held.grant, app, secret });
    }
    const came = pendingOf(cookies);
    redirect(Http.Found, held ? returnOf(came?.userId === user.id ? came.next : url.searchParams.get('next')) : SIGN_IN_PATH);
  }

  const pending = pendingOf(cookies);
  if (!pending?.state || pending.state !== url.searchParams.get('state') || pending.userId !== user.id) {
    return noticePage(NOTICES.expired);
  }

  cookies.delete(OAUTH_COOKIE, { path: SIGN_IN_PATH });
  if ((await teamOrgOf(event, user.id, OrgAction.ManageGithub)) !== pending.orgId || !pending.orgId) {
    return noticePage(NOTICES.notAdmin);
  }

  const granted = await grantOf({ clientId: app.clientId, secret: app.secret, code: url.searchParams.get('code') ?? '' });
  await connectWith({ orgId: pending.orgId, grant: granted, app, secret, connectedBy: user.id });
  redirect(Http.Found, returnOf(pending.next));
}

export async function signOut(event: RequestEvent): Promise<Response> {
  const user = await signedInUser(event);
  if (user instanceof Response) {
    return user;
  }

  const orgId = await teamOrgOf(event, user.id, OrgAction.ManageGithub);
  if (!orgId) {
    return text(NOT_TEAM_ADMIN, { status: Http.Forbidden });
  }
  await disconnectAccount(orgId, orgGithubVault());

  return new Response(null, { status: Http.NoContent });
}
