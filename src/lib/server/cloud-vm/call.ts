import { clientPreviewAllowed } from '$lib/server/cloud/entry';
import { ensureProfile } from '$lib/server/repos/profiles';
import type { Db } from '$lib/server/db/client';
import { randomBytes } from 'node:crypto';
import { redirect, text, type Cookies, type RequestEvent, type RequestHandler } from '@sveltejs/kit';
import { NEW_PROJECT_PATH, isSandboxPath, projectReturnOf } from '$lib/projects/paths';
import { cloudApi, failed, type CloudCall } from './api';
import { cloudSecret, githubApp, realtimeOf, roomJwtSecret, type GitHubApp } from './config';
import { authorizeUrl, github, grantOf, installUrlOf, keeperOf } from './github';
import { sealGrant, type HeldGrant } from './grant-cookie';
import { GITHUB_SETTINGS_PATH } from '$lib/github-account/status';
import { connectAccount, disconnectAccount, heldGrantOf, keepRenewed } from '$lib/server/github-account/account';
import { githubVault, orgGithubVault } from '$lib/server/repos/github-connections';
import { teamAdminOf } from '$lib/server/site-edit/team-access';
import { previewBucket } from './preview-bucket';
import { previewStoreOf } from './previews';
import { roomGate } from './room-gate';
import { roomTokenMinter } from './room-token';
import { ORG_COOKIE } from '$lib/server/tenancy/context';

enum Http {
  NoContent = 204,
  Found = 302,
  BadRequest = 400,
  Unauthorized = 401,
  Forbidden = 403,
  Unavailable = 503
}

const GRANT_COOKIE = 'feega_cloud_github';
const OAUTH_COOKIE = 'feega_cloud_oauth';
const SIGN_IN_PATH = '/api/cloud/github';
const CALLBACK_PATH = `${SIGN_IN_PATH}/callback`;
const GRANT_MAX_AGE_S = 180 * 24 * 60 * 60;
const OAUTH_MAX_AGE_S = 10 * 60;
const STATE_BYTES = 16;
const SETUP_ACTION = 'setup_action';
const HOLDER_PARAM = 'holder';
const SITES_PATH = '/app/sites';
const NOT_TEAM_ADMIN = 'only an owner or admin connects the team GitHub';

enum Holder {
  User = 'user',
  Team = 'team'
}

const holderOf = (url: URL): Holder => (url.searchParams.get(HOLDER_PARAM) === Holder.Team ? Holder.Team : Holder.User);
const NO_OAUTH = 'sign in unavailable, set GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET and GITHUB_APP_SLUG';

type Handler = (call: CloudCall, url: URL, body: Record<string, unknown>) => Response | Promise<Response>;

const RETURN_PATHS = new Set([GITHUB_SETTINGS_PATH]);

export function returnOf(next: string | null): string {
  return next && (RETURN_PATHS.has(next) || isSandboxPath(next)) ? next : projectReturnOf(next);
}

function keepGrant(cookies: Cookies, held: HeldGrant, secret: string) {
  cookies.set(GRANT_COOKIE, sealGrant(held, secret), { path: '/', httpOnly: true, sameSite: 'lax', maxAge: GRANT_MAX_AGE_S });
}

async function signedInUser(event: RequestEvent) {
  const { user } = await event.locals.safeGetSession();
  if (!user) {
    return text('sign in to Feega first', { status: Http.Unauthorized });
  }
  return user;
}

async function openCloud(event: RequestEvent): Promise<CloudCall | Response> {
  const user = await signedInUser(event);
  if (user instanceof Response) {
    return user;
  }

  const { session } = await event.locals.safeGetSession();

  const secret = cloudSecret();
  const app = githubApp();
  const vault = githubVault();
  const held = app ? await heldGrantOf({ cookie: event.cookies.get(GRANT_COOKIE), secret, userId: user.id, vault }) : null;
  const renewed = (current: HeldGrant) => (grant: HeldGrant['grant']) => {
    keepGrant(event.cookies, { ...current, grant }, secret);
    void keepRenewed({ vault, secret, held: current, grant }).catch((error) => console.error('github grant not kept', error));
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

export function cloudRoute(handler: Handler): RequestHandler {
  return async (event) => {
    const call = await openCloud(event);
    if (call instanceof Response) {
      return call;
    }

    return Promise.resolve(handler(call, event.url, await bodyOf(event.request))).catch(failed);
  };
}

export const roomRoute: RequestHandler = (event) => (event.url.searchParams.has('code') ? cloudApi.computerRoom({ secret: cloudSecret(), realtime: realtimeOf(), gate: roomGate, mint: roomTokenMinter(roomJwtSecret()) }, event.url) : cloudRoute(cloudApi.room)(event));

export async function signIn(event: RequestEvent): Promise<Response> {
  const user = await signedInUser(event);
  if (user instanceof Response) {
    return user;
  }

  const app = githubApp();
  if (!app) {
    return text(NO_OAUTH, { status: Http.Unavailable });
  }

  const holder = holderOf(event.url);
  const orgId = holder === Holder.Team ? await teamAdminOf(event, user.id) : null;
  if (holder === Holder.Team && !orgId) {
    return text(NOT_TEAM_ADMIN, { status: Http.Forbidden });
  }

  const state = randomBytes(STATE_BYTES).toString('hex');
  const next = holder === Holder.Team ? SITES_PATH : returnOf(event.url.searchParams.get('next'));
  event.cookies.set(OAUTH_COOKIE, JSON.stringify({ state, next, userId: user.id, holder, orgId }), { path: SIGN_IN_PATH, httpOnly: true, sameSite: 'lax', maxAge: OAUTH_MAX_AGE_S });
  redirect(Http.Found, authorizeUrl({ clientId: app.clientId, state, redirect: `${event.url.origin}${CALLBACK_PATH}` }));
}

function pendingOf(cookies: Cookies): { state: string; next: string; userId: string; holder?: Holder; orgId?: string | null } | null {
  try {
    return JSON.parse(cookies.get(OAUTH_COOKIE) ?? 'null');
  } catch {
    return null;
  }
}

type Connecting = { userId: string; grant: HeldGrant['grant']; app: GitHubApp; secret: string; vault: ReturnType<typeof githubVault>; extra?: Record<string, unknown> };

async function connectWith({ userId, grant, app, secret, vault, extra }: Connecting) {
  let current = grant;
  const keeper = keeperOf({ grant, app: { clientId: app.clientId, secret: app.secret }, onRenew: (renewed: HeldGrant['grant']) => (current = renewed) });
  const connection = await connectAccount({ userId, grant: () => current, secret, hub: github(keeper), vault, extra });

  return { connection, grant: current };
}

export async function callback(event: RequestEvent): Promise<Response> {
  const user = await signedInUser(event);
  const app = githubApp();
  if (user instanceof Response) {
    return user;
  }
  if (!app) {
    return text(NO_OAUTH, { status: Http.Unavailable });
  }

  const { url, cookies } = event;
  const secret = cloudSecret();
  const vault = githubVault();
  if (url.searchParams.has(SETUP_ACTION)) {
    const held = await heldGrantOf({ cookie: cookies.get(GRANT_COOKIE), secret, userId: user.id, vault });
    if (held) {
      await connectWith({ userId: user.id, grant: held.grant, app, secret, vault });
    }
    redirect(Http.Found, held ? NEW_PROJECT_PATH : SIGN_IN_PATH);
  }

  const pending = pendingOf(cookies);
  if (!pending?.state || pending.state !== url.searchParams.get('state') || pending.userId !== user.id) {
    return text('sign-in expired, try again', { status: Http.BadRequest });
  }

  cookies.delete(OAUTH_COOKIE, { path: SIGN_IN_PATH });
  const granted = await grantOf({ clientId: app.clientId, secret: app.secret, code: url.searchParams.get('code') ?? '' });
  if (pending.holder === Holder.Team) {
    if ((await teamAdminOf(event, user.id)) !== pending.orgId || !pending.orgId) {
      return text(NOT_TEAM_ADMIN, { status: Http.Forbidden });
    }
    await connectWith({ userId: pending.orgId, grant: granted, app, secret, vault: orgGithubVault(), extra: { connected_by: user.id } });
    redirect(Http.Found, SITES_PATH);
  }
  const { connection, grant } = await connectWith({ userId: user.id, grant: granted, app, secret, vault });
  keepGrant(cookies, { userId: user.id, grant, user: { login: connection.login, avatar: connection.avatar } }, secret);
  redirect(Http.Found, returnOf(pending.next));
}

export async function signOut(event: RequestEvent): Promise<Response> {
  const user = await signedInUser(event);
  if (user instanceof Response) {
    return user;
  }

  if (holderOf(event.url) === Holder.Team) {
    const orgId = await teamAdminOf(event, user.id);
    if (!orgId) {
      return text(NOT_TEAM_ADMIN, { status: Http.Forbidden });
    }
    await disconnectAccount(orgId, orgGithubVault());

    return new Response(null, { status: Http.NoContent });
  }

  await disconnectAccount(user.id, githubVault());
  event.cookies.delete(GRANT_COOKIE, { path: '/' });

  return new Response(null, { status: Http.NoContent });
}
