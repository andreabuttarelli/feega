import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { accountOfSession, nextHop, shareIdOf } from './relay-e2e-lib.mjs';

const TEST_EMAIL = 'test@dazero.co';
const WEB_ORIGIN = process.env.FEEGA_WEB_URL ?? 'https://oh.feega.app';
const KEEP_ALIVE_MS = Number(process.env.RELAY_E2E_KEEP_MS ?? 0);
const FRAMED_DEST = 'iframe';
const APP_MARKER = 'Plan your launch in an afternoon';
const MAX_HOPS = 10;
const TEST_NAME = 'Test Account';
const TEST_ORG_NAME = 'Test Team';
const TEST_HANDLE = TEST_EMAIL.split('@')[0];
const DEFAULT_ORG_NAMES = ['my workspace', TEST_HANDLE, `${TEST_HANDLE}'s workspace`];
const HTTP_REDIRECT_MIN = 300;
const HTTP_REDIRECT_MAX = 399;
const SHARE_TIMEOUT_MS = 180_000;
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const APP = here('../inspect/test/fixtures/vite-vanilla');
const CLI = here('../npx/dist/cli.cjs');

for (const name of ['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) {
  if (!process.env[name]) {
    console.error(`missing env ${name}`);
    process.exit(2);
  }
}

async function completeOnboarding(admin, userId) {
  const { data: profile } = await admin.from('profiles').select('name').eq('id', userId).maybeSingle();
  if (!profile?.name) {
    const { error } = await admin.from('profiles').update({ name: TEST_NAME }).eq('id', userId);
    assert.ok(!error, `profile name failed: ${error?.message}`);
  }

  const { data: owned } = await admin.from('orgs_members').select('orgs!inner(id, name)').eq('user_id', userId).eq('role', 'owner');
  for (const { orgs } of owned ?? []) {
    if (!DEFAULT_ORG_NAMES.includes(orgs.name.trim().toLowerCase())) {
      continue;
    }
    const { error } = await admin.from('orgs').update({ name: TEST_ORG_NAME }).eq('id', orgs.id);
    assert.ok(!error, `org rename failed: ${error?.message}`);
  }
}

async function signedInSession() {
  const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: service } = process.env;
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email: TEST_EMAIL });
  assert.ok(!linkError && link?.properties?.hashed_token, `generateLink failed: ${linkError?.message}`);

  await completeOnboarding(admin, link.user.id);

  const anonClient = createClient(url, anon, { auth: { persistSession: false } });
  const { data, error } = await anonClient.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token });
  assert.ok(!error && data.session, `verifyOtp failed: ${error?.message}`);

  return data.session;
}

async function visitShare(shareUrl, bearer) {
  const jar = new Map();
  let hop = `${WEB_ORIGIN}/s/${shareIdOf(shareUrl)}`;

  for (let step = 0; step < MAX_HOPS; step++) {
    const host = new URL(hop).hostname;
    const headers = { cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; ') };
    if (host === new URL(WEB_ORIGIN).hostname) {
      headers.authorization = `Bearer ${bearer}`;
    } else {
      headers['sec-fetch-dest'] = FRAMED_DEST;
    }
    const response = await fetch(hop, { redirect: 'manual', headers });
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const [name, ...value] = pair.split('=');
      jar.set(name, value.join('='));
    }
    if (response.status < HTTP_REDIRECT_MIN || response.status > HTTP_REDIRECT_MAX) {
      return { status: response.status, body: await response.text(), at: hop };
    }
    hop = nextHop(hop, response.headers.get('location'));
  }

  throw new Error('too many redirects');
}

const home = mkdtempSync(join(tmpdir(), 'feega-relay-e2e-'));
let client;
try {
  const session = await signedInSession();
  const sessionFile = join(home, '.config', 'feega', 'session.json');
  mkdirSync(join(home, '.config', 'feega'), { recursive: true });
  writeFileSync(sessionFile, JSON.stringify(accountOfSession(session), null, 2), { mode: 0o600 });

  const env = { ...process.env, HOME: home, USERPROFILE: home };
  client = new Client({ name: 'relay-e2e', version: '0.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [CLI, 'mcp'], cwd: APP, env, stderr: 'inherit' }));

  const shared = await client.callTool({ name: 'feega_share', arguments: { dir: APP } }, undefined, { timeout: SHARE_TIMEOUT_MS });
  const text = shared.content.map((part) => part.text).join('\n');
  assert.ok(!shared.isError, `feega_share failed: ${text}`);
  const { url, id } = JSON.parse(text);
  console.log(`share url: ${url}`);

  const visit = await visitShare(url, session.access_token);
  assert.equal(visit.status, 200, `visitor got ${visit.status} at ${visit.at}: ${visit.body.slice(0, 200)}`);
  assert.ok(visit.body.includes(APP_MARKER), 'the shared app html did not come back');
  console.log('relay e2e ok');

  if (KEEP_ALIVE_MS > 0) {
    console.log(`keeping share alive for ${KEEP_ALIVE_MS} ms`);
    await new Promise((resolve) => setTimeout(resolve, KEEP_ALIVE_MS));
  }

  await client.callTool({ name: 'feega_session', arguments: { action: 'stop', sessionId: id } }).catch(() => undefined);
} finally {
  await client?.close().catch(() => undefined);
  rmSync(home, { recursive: true, force: true });
}
