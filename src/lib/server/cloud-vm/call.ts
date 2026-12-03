import { randomBytes } from 'node:crypto';
import { redirect, text, type Cookies, type RequestEvent, type RequestHandler } from '@sveltejs/kit';
import { CLOUD_PATH } from '$lib/cloud/access';
import { DEEP_LINK_PATH } from '$lib/cloud/client/deeplink';
import { runtimeVisible } from '$lib/server/cloud/runtime-gate';
import { cloudApi, failed, type CloudCall } from './api';
import { cloudSecret, githubApp, realtimeOf, roomJwtSecret } from './config';
import { authorizeUrl, github, grantOf, installUrlOf, keeperOf } from './github';
import { openGrant, sealGrant, type HeldGrant } from './grant-cookie';
import { previewBucket } from './preview-bucket';
import { previewStoreOf } from './previews';
import { roomGate } from './room-gate';
import { roomTokenMinter } from './room-token';

enum Http {
  NoContent = 204,
  Found = 302,
  BadRequest = 400,
  Unauthorized = 401,
  Forbidden = 403,
  NotFound = 404,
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
const NO_OAUTH = 'sign in unavailable, set GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET and GITHUB_APP_SLUG';

type Handler = (call: CloudCall, url: URL, body: Record<string, unknown>) => Response | Promise<Response>;

export function returnOf(next: string | null): string {
  return next?.startsWith(`${DEEP_LINK_PATH}?`) ? next : CLOUD_PATH;
}

function keepGrant(cookies: Cookies, held: HeldGrant, secret: string) {
  cookies.set(GRANT_COOKIE, sealGrant(held, secret), { path: '/', httpOnly: true, sameSite: 'lax', maxAge: GRANT_MAX_AGE_S });
}

async function signedInUser(event: RequestEvent) {
  const { user } = await event.locals.safeGetSession();
  if (!user) {
    return text('sign in to Feega first', { status: Http.Unauthorized });
  }
  if (!(await runtimeVisible(event, user))) {
    return text('Not found', { status: Http.NotFound });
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
  const held = app ? openGrant(event.cookies.get(GRANT_COOKIE), secret, user.id) : null;
  const keeper = held && app ? keeperOf({ grant: held.grant, app: { clientId: app.clientId, secret: app.secret }, onRenew: (grant: HeldGrant['grant']) => keepGrant(event.cookies, { ...held, grant }, secret) }) : null;

  return {
    userId: user.id,
    secret,
    app,
    login: held?.user.login ?? '',
    avatar: held?.user.avatar ?? '',
    hub: keeper && app ? github(keeper, { installUrl: installUrlOf(app.slug) }) : null,
    realtime: realtimeOf(),
    sessionToken: session?.access_token ?? '',
    gate: roomGate,
    store: previewStoreOf(previewBucket()),
    send: fetch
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

  const state = randomBytes(STATE_BYTES).toString('hex');
  const next = returnOf(event.url.searchParams.get('next'));
  event.cookies.set(OAUTH_COOKIE, JSON.stringify({ state, next }), { path: SIGN_IN_PATH, httpOnly: true, sameSite: 'lax', maxAge: OAUTH_MAX_AGE_S });
  redirect(Http.Found, authorizeUrl({ clientId: app.clientId, state, redirect: `${event.url.origin}${CALLBACK_PATH}` }));
}

function pendingOf(cookies: Cookies): { state: string; next: string } | null {
  try {
    return JSON.parse(cookies.get(OAUTH_COOKIE) ?? 'null');
  } catch {
    return null;
  }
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
  if (url.searchParams.has(SETUP_ACTION)) {
    redirect(Http.Found, openGrant(cookies.get(GRANT_COOKIE), secret, user.id) ? CLOUD_PATH : SIGN_IN_PATH);
  }

  const pending = pendingOf(cookies);
  if (!pending?.state || pending.state !== url.searchParams.get('state')) {
    return text('sign-in expired, try again', { status: Http.BadRequest });
  }

  cookies.delete(OAUTH_COOKIE, { path: SIGN_IN_PATH });
  let grant = await grantOf({ clientId: app.clientId, secret: app.secret, code: url.searchParams.get('code') ?? '' });
  const keeper = keeperOf({ grant, app: { clientId: app.clientId, secret: app.secret }, onRenew: (renewed: HeldGrant['grant']) => (grant = renewed) });
  const githubUser = await github(keeper).user();
  keepGrant(cookies, { userId: user.id, grant, user: githubUser }, secret);
  redirect(Http.Found, returnOf(pending.next));
}

export function signOut({ cookies }: RequestEvent): Response {
  cookies.delete(GRANT_COOKIE, { path: '/' });

  return new Response(null, { status: Http.NoContent });
}
