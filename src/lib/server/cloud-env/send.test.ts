import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown, apiKey: null as unknown, user: 'ada' }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: { id: mocks.user }, orgId: 'org-1', apiKey: mocks.apiKey ?? undefined } })
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { fakeVaultDb } from './testing/fake-vault-db';
import { mintHandler, sendHandler } from './handlers';
import { memoryTickets } from '$lib/server/cloud-sandbox/tarball-ticket';
import { SEND_TTL_MS, issueSend, mintSend } from './send';

const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const OTHER_PROJECT = '44444444-4444-4444-8444-444444444444';
const SECRET = 'relay-secret';
const NOW = 1_800_000_000_000;
const REPO = 'acme/shop';
const NAMES = ['PUBLIC_SUPABASE_URL', 'STRIPE_SECRET_KEY'];

let tickets = memoryTickets();

function world(role: string | null = 'owner', clock = { now: NOW }, enabled = true) {
  tickets = memoryTickets();
  mocks.db = fakeDb({
    team_projects: [
      { id: PROJECT, org_id: ORG, name: 'shop', repo: REPO },
      { id: OTHER_PROJECT, org_id: ORG, name: 'other', repo: 'acme/other' }
    ],
    orgs_members: role ? [{ org_id: ORG, user_id: 'ada', role }] : []
  });
  const service = fakeVaultDb();

  return { ctx: { db: () => service, tickets: () => tickets, enabled, secret: SECRET, nowMs: () => clock.now }, clock, table: () => service.mappings, vault: () => [...service.vault.values()] };
}

const post = (body: unknown) => new Request('https://oh.feega.app/x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const codeOf = (project = PROJECT, names = NAMES) => issueSend(tickets, { claims: { project, names }, orgId: ORG }, SECRET, NOW);

beforeEach(() => {
  mocks.apiKey = null;
  mocks.user = 'ada';
});

describe('the code the keys dialog hands to an agent', () => {
  it('is made for an owner or admin, for the names the site needs', async () => {
    const { ctx } = world();

    const reply = await mintHandler(post({ names: NAMES }), PROJECT, ctx);

    expect(reply.status).toBe(200);
    expect(await reply.json()).toEqual({ code: expect.stringMatching(/^fks_/), expiresAtMs: NOW + SEND_TTL_MS });
    expect(tickets.rows()).toHaveLength(1);
  });

  it('is not made while the keys send switch is off, so the dialog keeps its file prompt', async () => {
    const { ctx } = world('owner', { now: NOW }, false);

    const reply = await mintHandler(post({ names: NAMES }), PROJECT, ctx);

    expect(reply.status).toBe(503);
    expect(await reply.json()).toEqual({ error: 'not_configured' });
    expect(tickets.rows()).toEqual([]);
  });

  it.each(['developer', 'viewer', null])('is refused to a %s', async (role) => {
    const { ctx } = world(role);

    expect((await mintHandler(post({ names: NAMES }), PROJECT, ctx)).status).toBe(403);
  });

  it('refuses a name that is not a variable name', async () => {
    const { ctx } = world();

    expect((await mintHandler(post({ names: ['not a name'] }), PROJECT, ctx)).status).toBe(400);
  });

  it('is refused to an API key', async () => {
    const { ctx } = world();
    mocks.apiKey = { org_id: ORG, scopes: ['read', 'write'] };

    expect((await mintHandler(post({ names: NAMES }), PROJECT, ctx)).status).toBe(403);
  });
});

describe('sending keys with a code', () => {
  it('tells which project and which names, before anything is sent', async () => {
    const { ctx } = world();

    const reply = await sendHandler(post({ code: await codeOf(), repo: REPO }), ctx);

    expect(await reply.json()).toEqual({ project: 'shop', names: NAMES });
  });

  it('writes the keys it was made for and answers with names only', async () => {
    const { ctx, table, vault } = world();

    const reply = await sendHandler(post({ code: await codeOf(), repo: REPO, vars: [{ key: 'PUBLIC_SUPABASE_URL', value: 'https://x.supabase.co' }] }), ctx);

    expect(await reply.text()).not.toContain('supabase.co');
    expect(table()).toHaveLength(1);
    expect(vault()).toEqual(['https://x.supabase.co']);
  });

  it('is refused while the keys send switch is off, even a code made before', async () => {
    const { ctx, table } = world('owner', { now: NOW }, false);

    const reply = await sendHandler(post({ code: await codeOf(), repo: REPO, vars: [{ key: 'PUBLIC_SUPABASE_URL', value: 'x' }] }), ctx);

    expect(reply.status).toBe(400);
    expect(table()).toEqual([]);
  });

  it('writes once: the same code cannot send keys a second time', async () => {
    const { ctx, vault } = world();
    const code = await codeOf();
    const vars = [{ key: 'PUBLIC_SUPABASE_URL', value: 'https://x.supabase.co' }];

    const first = await sendHandler(post({ code, repo: REPO, vars }), ctx);
    const second = await sendHandler(post({ code, repo: REPO, vars: [{ key: 'PUBLIC_SUPABASE_URL', value: 'https://other.supabase.co' }] }), ctx);

    expect(first.status).toBe(200);
    expect(second.status).toBe(400);
    expect(await second.json()).toEqual({ error: 'code_used' });
    expect(vault()).toEqual(['https://x.supabase.co']);
  });

  it('is not used up by looking at which names it asks for', async () => {
    const { ctx, table } = world();
    const code = await codeOf();

    await sendHandler(post({ code, repo: REPO }), ctx);
    await sendHandler(post({ code, repo: REPO }), ctx);
    const reply = await sendHandler(post({ code, repo: REPO, vars: [{ key: 'PUBLIC_SUPABASE_URL', value: 'x' }] }), ctx);

    expect(reply.status).toBe(200);
    expect(table()).toHaveLength(1);
  });

  it('is not used up by a send that was refused', async () => {
    const { ctx, table } = world();
    const code = await codeOf();

    await sendHandler(post({ code, repo: REPO, vars: [{ key: 'ANYTHING_ELSE', value: 'x' }] }), ctx);
    const reply = await sendHandler(post({ code, repo: REPO, vars: [{ key: 'PUBLIC_SUPABASE_URL', value: 'x' }] }), ctx);

    expect(reply.status).toBe(200);
    expect(table()).toHaveLength(1);
  });

  it('writes nothing for a signed code the server never issued', async () => {
    const { ctx, table } = world();

    const reply = await sendHandler(post({ code: await mintSend({ project: PROJECT, names: NAMES }, SECRET, NOW), repo: REPO, vars: [{ key: 'PUBLIC_SUPABASE_URL', value: 'x' }] }), ctx);

    expect(reply.status).toBe(400);
    expect(table()).toEqual([]);
  });

  it('refuses a key the code was not made for', async () => {
    const { ctx, table } = world();

    const reply = await sendHandler(post({ code: await codeOf(), repo: REPO, vars: [{ key: 'ANYTHING_ELSE', value: 'x' }] }), ctx);

    expect(reply.status).toBe(400);
    expect(await reply.json()).toEqual({ error: 'unknown_key', key: 'ANYTHING_ELSE' });
    expect(table()).toEqual([]);
  });

  it('refuses a folder whose git remote is another project, even with a valid code', async () => {
    const { ctx, table } = world();

    const reply = await sendHandler(post({ code: await codeOf(), repo: 'acme/other', vars: [{ key: 'PUBLIC_SUPABASE_URL', value: 'x' }] }), ctx);

    expect(reply.status).toBe(403);
    expect(await reply.json()).toEqual({ error: 'wrong_project' });
    expect(table()).toEqual([]);
  });

  it('matches the remote without regard to case', async () => {
    const { ctx } = world();

    expect((await sendHandler(post({ code: await codeOf(), repo: 'Acme/Shop' }), ctx)).status).toBe(200);
  });

  it('cannot be aimed at another project: the code names one', async () => {
    const { ctx, table } = world();

    const reply = await sendHandler(post({ code: await codeOf(OTHER_PROJECT, ['A_KEY']), repo: REPO, vars: [{ key: 'A_KEY', value: 'x' }] }), ctx);

    expect(reply.status).toBe(403);
    expect(table()).toEqual([]);
  });

  it('refuses a code that has expired', async () => {
    const { ctx, clock } = world();
    const code = await codeOf();
    clock.now = NOW + SEND_TTL_MS;

    expect((await sendHandler(post({ code, repo: REPO }), ctx)).status).toBe(400);
  });

  it('refuses a forged code, and one signed with another secret', async () => {
    const { ctx } = world();

    expect((await sendHandler(post({ code: 'fks_abc.def', repo: REPO }), ctx)).status).toBe(400);
    expect((await sendHandler(post({ code: await mintSend({ project: PROJECT, names: NAMES }, 'other-secret', NOW), repo: REPO }), ctx)).status).toBe(400);
  });

  it('still asks the person to be an owner or admin of the team', async () => {
    const { ctx, table } = world('developer');

    const reply = await sendHandler(post({ code: await codeOf(), repo: REPO, vars: [{ key: 'PUBLIC_SUPABASE_URL', value: 'x' }] }), ctx);

    expect(reply.status).toBe(403);
    expect(table()).toEqual([]);
  });

  it('is refused to an API key', async () => {
    const { ctx } = world();
    mocks.apiKey = { org_id: ORG, scopes: ['read', 'write'] };

    expect((await sendHandler(post({ code: await codeOf(), repo: REPO }), ctx)).status).toBe(403);
  });
});
