import { execFileSync } from 'node:child_process';
import { DATABASE_URL, API_URL } from './stack';
import { anonKey, serviceKey } from './keys';
import { Port, ROOT, urlOf } from './paths';
import { TOOL_PATH } from './proc';

export type Person = { userId: string; email: string; password: string };

export type Grant = Record<string, unknown> & { access_token: string };

export type Cookie = { name: string; value: string; url: string };

const COOKIE_CHUNK = 3180;
const PASSWORD = 'journey-pass-123';
const PERSON_NAME = 'Journey Person';
const OK = 200;
const CREATED = 201;
const FOUND = 302;
const TEAM_NAME = 'Journey team';
const customerOf = (orgId: string): string => `cus_${orgId}`;
const subscriptionOf = (orgId: string): string => `sub_${orgId}`;
const PAID_PRICE = 'price_journey_monthly';
const PERIOD_END_S = 1_900_000_000;
const SUBSCRIPTION_CREATED_S = 1_798_000_000;

export const sql = (statement: string): string => execFileSync('psql', [DATABASE_URL, '-tA', '-c', statement], { encoding: 'utf8', env: { ...process.env, PATH: TOOL_PATH }, cwd: ROOT }).trim();

const asJson = async (response: Response): Promise<any> => {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
};

export async function createPerson(): Promise<Person> {
  const email = `journey-${Date.now()}@journey.test`;
  const made = await fetch(`${API_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: serviceKey(), authorization: `Bearer ${serviceKey()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, email_confirm: true })
  });
  const body = await asJson(made);
  if (!body.id) {
    throw new Error(`could not create the person: ${JSON.stringify(body)}`);
  }

  return { userId: body.id, email, password: PASSWORD };
}

export async function signIn(person: Person): Promise<Grant> {
  const response = await fetch(`${API_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey(), 'content-type': 'application/json' },
    body: JSON.stringify({ email: person.email, password: person.password })
  });

  return asJson(response);
}

const cookieNameOf = (supabaseOrigin: string): string => `sb-${new URL(supabaseOrigin).hostname.split('.')[0]}-auth-token`;

export function cookiesOf(grant: Grant, supabaseOrigin: string): Cookie[] {
  const name = cookieNameOf(supabaseOrigin);
  const value = `base64-${Buffer.from(JSON.stringify(grant)).toString('base64url')}`;
  const url = urlOf(Port.App);
  if (value.length <= COOKIE_CHUNK) {
    return [{ name, value, url }];
  }

  const parts = Math.ceil(value.length / COOKIE_CHUNK);

  return Array.from({ length: parts }, (_, index) => ({ name: `${name}.${index}`, value: value.slice(index * COOKIE_CHUNK, (index + 1) * COOKIE_CHUNK), url }));
}

const headerOf = (cookies: Cookie[]): string => cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');

export type Api = {
  bearer: (path: string, init?: RequestInit) => Promise<Response>;
  withCookies: (path: string, init?: RequestInit) => Promise<Response>;
  cookies: Cookie[];
  token: string;
};

export function apiOf(grant: Grant, supabaseOrigin: string): Api {
  const cookies = cookiesOf(grant, supabaseOrigin);
  const call = (headers: Record<string, string>) => (path: string, init: RequestInit = {}) =>
    fetch(`${urlOf(Port.App)}${path}`, { redirect: 'manual', ...init, headers: { 'content-type': 'application/json', origin: urlOf(Port.App), ...headers, ...(init.headers as object) } });

  return { bearer: call({ authorization: `Bearer ${grant.access_token}` }), withCookies: call({ cookie: headerOf(cookies) }), cookies, token: grant.access_token };
}

export async function startTeam(api: Api): Promise<string> {
  await api.bearer('/api/v1/me/profile');
  const named = await api.bearer('/api/v1/me/profile', { method: 'PUT', body: JSON.stringify({ name: PERSON_NAME }) });
  const created = await api.bearer('/api/v1/orgs', { method: 'POST', body: JSON.stringify({ name: TEAM_NAME }) });
  const body = await asJson(created);
  if (named.status !== OK || created.status !== CREATED || !body.org_id) {
    throw new Error(`team not created: ${named.status} ${created.status} ${JSON.stringify(body)}`);
  }
  await api.bearer('/api/v1/me/onboarding', { method: 'POST' });

  return body.org_id;
}

export function putOnPaidPlan(orgId: string): void {
  sql(`update orgs set stripe_customer_id='${customerOf(orgId)}' where id='${orgId}'`);
  const raw = {
    id: subscriptionOf(orgId),
    customer: customerOf(orgId),
    status: 'active',
    created: SUBSCRIPTION_CREATED_S,
    cancel_at_period_end: false,
    current_period_end: PERIOD_END_S,
    items: { data: [{ id: 'si_journey', quantity: 1, price: { id: PAID_PRICE, currency: 'eur', recurring: { interval: 'month' } } }] }
  };
  sql(`insert into stripe.subscriptions(_raw_data) values ('${JSON.stringify(raw)}'::jsonb)`);
}

export function putOnFreePlan(orgId: string): void {
  sql(`update orgs set stripe_customer_id=null where id='${orgId}'`);
}

export function backOnPaidPlan(orgId: string): void {
  sql(`update orgs set stripe_customer_id='${customerOf(orgId)}' where id='${orgId}'`);
}

export async function connectGithub(api: Api): Promise<void> {
  const start = await api.withCookies('/api/cloud/github?next=/app');
  const location = start.headers.get('location') ?? '';
  const state = new URL(location, urlOf(Port.App)).searchParams.get('state');
  const pending = start.headers.getSetCookie().map((cookie) => cookie.split(';')[0]);
  if (start.status !== FOUND || !state) {
    throw new Error(`github connect did not start: ${start.status}`);
  }

  const back = await fetch(`${urlOf(Port.App)}/api/cloud/github/callback?code=journey-code&state=${state}`, {
    redirect: 'manual',
    headers: { cookie: `${headerOf(api.cookies)}; ${pending.join('; ')}` }
  });
  if (back.status !== FOUND) {
    throw new Error(`github connect failed: ${back.status} ${(await back.text()).slice(0, 200)}`);
  }
}

export async function registerProject(api: Api, repo: string, branch: string): Promise<string> {
  const seen = await api.bearer('/api/cloud/projects/seen', { method: 'POST', body: JSON.stringify({ name: repo.split('/')[1], repo, branch, framework: 'vite' }) });
  const body = await asJson(seen);
  if (!body.id) {
    throw new Error(`project not registered: ${seen.status} ${JSON.stringify(body)}`);
  }

  return body.id;
}
