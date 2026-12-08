import { createServer, type IncomingMessage } from 'node:http';
import { can, OrgAction, type OrgRole } from '$lib/org-roles';
import { github } from '$lib/server/cloud-vm/github';
import { Http, editsOf, readFields, readPages, readSources, writeEdits } from '$lib/server/site-edit/handlers';
import { signPreview } from '$lib/server/site-edit/preview-token';
import { siteOf, slugOf, type OrgSite } from '$lib/server/site-edit/sites';
import { HandoffCheck, openHandoff, sealHandoff } from '$lib/server/cli-handoff';

const OK = 200;
const BAD = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const HANDOFF_SECRET = 'local-handoff-secret';
const PREVIEW_SECRET = 'feega-cloud-dev-only';
const SESSION_SECONDS = 3600;
const CALLBACK = '/cli/callback';
const EXCHANGE = '/api/v1/cli/exchange';
const API = '/api/v1/site-edit';
const ORG = 'org-agency';
const HEADERS = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };

type Person = { id: string; email: string; role: OrgRole };

const PEOPLE: Person[] = [
  { id: 'u-ada', email: 'ada@agency.test', role: 'admin' },
  { id: 'u-bea', email: 'bea@client.test', role: 'client' }
];

const args = new Map(process.argv.slice(2).map((arg) => arg.replace(/^--/, '').split('=') as [string, string]));
const githubToken = process.env.GH_TOKEN ?? '';
const hub = github({ current: async () => githubToken, renew: async () => githubToken });
const port = Number(args.get('port'));
const as = args.get('as') ?? 'bea@client.test';
const sites: OrgSite[] = [];
let connected: { login: string } | null = null;
const claimsOf = (person: Person) => Buffer.from(JSON.stringify({ sub: person.id, email: person.email })).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);

const personOf = (request: IncomingMessage): Person | null => {
  const token = (request.headers.authorization ?? '').replace(/^Bearer /, '');
  const email = token.startsWith('h.') ? JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).email : null;

  return PEOPLE.find((person) => person.email === email) ?? null;
};

const body = (request: IncomingMessage): Promise<Record<string, any>> =>
  new Promise((resolve) => {
    let raw = '';
    request.on('data', (chunk) => (raw += chunk));
    request.on('end', () => resolve(JSON.parse(raw || '{}')));
  });

const shell = (person: Person) => ({
  user: { id: person.id, email: person.email },
  shell: { user: { id: person.id, email: person.email }, profile: { name: person.email.split('@')[0], avatarUrl: null }, org: { id: ORG, name: 'Atelier Nord', slug: 'atelier-nord', role: person.role }, workspaces: [{ id: ORG, name: 'Atelier Nord' }] },
  flags: {}
});

createServer(async (request, response) => {
  const url = new URL(request.url!, 'http://local');
  const path = url.pathname;
  if (process.env.DEBUG_TARGET) console.log(request.method, request.url);
  const reply = (status: number, value: unknown) => response.writeHead(status, HEADERS).end(JSON.stringify(value));
  if (request.method === 'OPTIONS') {
    return reply(OK, {});
  }
  if (path === CALLBACK) {
    const state = url.searchParams.get('cli_state')!;
    const person = PEOPLE.find((candidate) => candidate.email === as)!;
    const session = { access_token: `h.${claimsOf(person)}.s`, refresh_token: 'r', expires_at: now() + SESSION_SECONDS };
    const code = await sealHandoff({ session, state, secret: HANDOFF_SECRET, now: now() });
    const id = state.split('.')[1];

    return response.writeHead(302, { location: `https://${id}.chromiumapp.org/callback?${new URLSearchParams({ code, state })}` }).end();
  }
  if (path === EXCHANGE) {
    const { code, verifier } = await body(request);
    const verdict = await openHandoff({ code, verifier, secret: HANDOFF_SECRET, now: now() });

    return verdict.check === HandoffCheck.Valid ? reply(OK, { ...verdict.session, state: verdict.state }) : reply(BAD, { error: verdict.check });
  }
  if (path === '/__test/github') {
    connected = (await body(request)).login ? { login: 'agency-bot' } : null;

    return reply(OK, { ok: true, connected });
  }
  if (path === '/__test/session') {
    const person = PEOPLE.find((candidate) => candidate.email === url.searchParams.get('as'))!;

    return reply(OK, { access_token: `h.${claimsOf(person)}.s`, user: { id: person.id, email: person.email } });
  }

  const person = personOf(request);
  if (path === '/auth/v1/user' && person) {
    return reply(OK, { id: person.id, email: person.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });
  }
  if (path.startsWith('/rest/v1/') && person) {
    const table = path.slice('/rest/v1/'.length);
    const one = String(request.headers.accept).includes('pgrst.object');
    const row = table === 'profiles' ? { id: person.id, email: person.email, name: person.email.split('@')[0], onboarding_status: 'completed', terms_accepted_at: '2026-01-01T00:00:00Z', terms_version: 'x', tour_seen_at: '2026-01-01T00:00:00Z' } : null;
    response.writeHead(OK, { ...HEADERS, 'content-range': '0-0/*' });

    return response.end(JSON.stringify(one ? row : row ? [row] : []));
  }
  if (!person) {
    return reply(401, { ok: false, error: 'Missing or invalid Authorization header' });
  }
  if (path === '/api/v1/me/root') {
    return reply(OK, { session: null, host: 'local' });
  }
  if (path === '/api/v1/me/bootstrap') {
    return reply(OK, shell(person));
  }
  if (!can(person.role, OrgAction.UseStudio) && !can(person.role, OrgAction.ManageSites)) {
    return reply(FORBIDDEN, { ok: false, error: 'Studio is for clients and the team' });
  }
  const manages = can(person.role, OrgAction.ManageSites);
  if (path === `${API}/sites` && request.method === 'PUT') {
    const site = siteOf(await body(request));
    if (!manages || !site) {
      return reply(manages ? BAD : FORBIDDEN, { ok: false, error: manages ? 'origin, repo and branch are required' : 'Only an owner or admin registers sites' });
    }
    sites.push({ orgId: ORG, ...site });

    return reply(OK, { ok: true });
  }
  if (path === `${API}/sites`) {
    return reply(OK, { ok: true, sites: sites.map((site) => ({ origin: site.origin, slug: slugOf(site.origin), orgId: site.orgId, ...(manages && { repo: site.repo, branch: site.branch }) })), teams: manages ? [{ orgId: ORG, github: connected && { login: connected.login, avatar: '' } }] : [] });
  }

  const origin = url.searchParams.get('origin') ?? (request.method === 'POST' ? (await peek(request)).origin : null);
  const site = sites.find((candidate) => candidate.origin === origin);
  if (!site) {
    return reply(FORBIDDEN, { ok: false, registered: false, error: 'This site is not registered for your team. Ask your agency to add it' });
  }
  const live = connected ? hub : null;
  if (path === `${API}/sources`) {
    const answer = await readSources(live, site);

    return reply(answer.status, answer.body);
  }
  if (path === `${API}/pages`) {
    const answer = await readPages(live, site);

    return reply(answer.status, answer.body);
  }
  if (path === `${API}/page`) {
    const answer = await readFields(live, site, url.searchParams.get('route') ?? '/');

    return reply(answer.status, answer.body);
  }
  if (path === `${API}/preview`) {
    const { route } = await peek(request);

    return reply(OK, { ok: true, url: `/studio/preview?t=${signPreview({ origin: site.origin, route: typeof route === 'string' ? route : '/' }, PREVIEW_SECRET)}` });
  }
  if (path === `${API}/commit`) {
    const { edits } = await peek(request);
    const parsed = editsOf(edits);
    if (!parsed) {
      return reply(BAD, { ok: false, error: 'edits are required' });
    }
    const answer = await writeEdits(live, site, parsed, { name: person.email.split('@')[0], email: person.email });

    return reply(answer.status, answer.body);
  }

  return reply(NOT_FOUND, { ok: false, error: 'not found' });
}).listen(port, '127.0.0.1', () => console.log(`local target on http://127.0.0.1:${port} as ${as}`));

const peeked = new WeakMap<IncomingMessage, Promise<Record<string, any>>>();
function peek(request: IncomingMessage): Promise<Record<string, any>> {
  if (!peeked.has(request)) {
    peeked.set(request, body(request));
  }

  return peeked.get(request)!;
}
