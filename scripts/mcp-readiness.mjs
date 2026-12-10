import { createHash, randomBytes } from 'node:crypto';
import { chromium } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const BASE = process.env.BASE;
const TEST_EMAIL = 'test@dazero.co';
const CALLBACK = 'https://claude.ai/api/mcp/auth_callback';
const SHOT_LIMIT = 80;

if (!BASE || !/^http:\/\/localhost:\d+$/.test(BASE) || /:(4700|5173)$/.test(BASE)) {
  throw new Error('BASE must be a local dev server, not :4700 or :5173');
}

const { PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: service } = process.env;
const verifier = randomBytes(48).toString('base64url');
const challenge = createHash('sha256').update(verifier).digest('base64url');

const post = (path, body, form = false) =>
  fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
    body: form ? new URLSearchParams(body) : JSON.stringify(body)
  }).then((response) => response.json());

const registered = await post('/oauth/register', { client_name: 'Claude', redirect_uris: [CALLBACK], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] });
console.log('register', { client_id: Boolean(registered.client_id), auth: registered.token_endpoint_auth_method });

const admin = createClient(url, service, { auth: { persistSession: false } });
const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: TEST_EMAIL });
if (error || !data?.properties?.hashed_token) {
  throw new Error(`generateLink failed: ${error?.message}`);
}

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${BASE}/auth/confirm?type=magiclink&token_hash=${data.properties.hashed_token}`);
await page.waitForLoadState('networkidle');
console.log('signed in at', page.url());

const authorize = new URL(`${BASE}/oauth/authorize`);
const query = { response_type: 'code', client_id: registered.client_id, redirect_uri: CALLBACK, code_challenge: challenge, code_challenge_method: 'S256', state: 'readiness', resource: `${BASE}/mcp` };
Object.entries(query).forEach(([name, value]) => authorize.searchParams.set(name, value));

let code = null;
await page.route('https://claude.ai/**', (route) => route.abort());
page.on('response', (response) => {
  const location = response.headers().location ?? '';
  if (location.startsWith(CALLBACK)) {
    code = new URL(location).searchParams.get('code');
  }
});
await page.goto(authorize.toString());
console.log('authorize page', page.url());
await page.getByRole('button', { name: /allow/i }).click();
await page.waitForTimeout(3000);
console.log('after allow', page.url());
await browser.close();
console.log('authorize', { code: Boolean(code) });

const token = await post('/oauth/token', { grant_type: 'authorization_code', code, client_id: registered.client_id, redirect_uri: CALLBACK, code_verifier: verifier, resource: `${BASE}/mcp` }, true);
console.log('token', { access: Boolean(token.access_token), refresh: Boolean(token.refresh_token), expires_in: token.expires_in });

const client = new Client({ name: 'readiness', version: '0.0.0' });
await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { requestInit: { headers: { authorization: `Bearer ${token.access_token}` } } }));

const { tools } = await client.listTools();
console.log('tools/list', tools.map((tool) => ({ name: tool.name, annotations: tool.annotations })));

const show = (result) => result.content.map((part) => (part.type === 'text' ? part.text.slice(0, SHOT_LIMIT * 4) : `[${part.type} ${part.mimeType ?? ''} ${String(part.data ?? '').length} chars]`)).join(' | ');
const call = async (name, args) => {
  const result = await client.callTool({ name, arguments: args });
  console.log(`call ${name}`, JSON.stringify(args), '->', { isError: Boolean(result.isError), out: show(result) });
  return result;
};

const listed = await call('list_projects', {});
const projects = JSON.parse(listed.content[0].text);
const project = projects[0]?.name ?? 'no-such-project';
await call('project_activity', { project });
await call('read_file', { project, path: 'package.json' });
await call('read_file', { project, path: '.env' });
await call('edit_file', { project, path: 'README.md', content: 'readiness check, not applied', summary: 'Readiness check' });
await call('edit_file', { project, path: 'package.json', content: '{}', summary: 'Readiness check' });
await call('selection', { project });
await call('changes', { project });
await call('screenshot', { project });
await call('project_activity', { project: 'no-such-project' });

const refreshed = await post('/oauth/token', { grant_type: 'refresh_token', refresh_token: token.refresh_token, client_id: registered.client_id }, true);
console.log('refresh', { access: Boolean(refreshed.access_token) });
await post('/oauth/revoke', { token: refreshed.access_token }, true).catch(() => null);
await client.close();
