import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown, signedOut: false, apiKey: null as unknown }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () =>
    mocks.signedOut
      ? { error: new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }) }
      : { call: { supabase: mocks.db, user: { id: 'ada' }, orgId: 'org-1', apiKey: mocks.apiKey ?? undefined } }
}));

import { can, ORG_ROLES, OrgAction } from '$lib/org-roles';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { mintCredential } from '$lib/server/cloud-sandbox/machine-credential';
import { fakeVaultDb } from './testing/fake-vault-db';
import { deleteHandler, listHandler, putHandler, type Context } from './handlers';

const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG = '22222222-2222-4222-8222-222222222222';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const OTHER_PROJECT = '44444444-4444-4444-8444-444444444444';

function world(role: string | null) {
  mocks.db = fakeDb({
    team_projects: [
      { id: PROJECT, org_id: ORG, name: 'shop' },
      { id: OTHER_PROJECT, org_id: OTHER_ORG, name: 'theirs' }
    ],
    orgs_members: role ? [{ org_id: ORG, user_id: 'ada', role }] : []
  });
  const service = fakeVaultDb();
  const ctx = { db: () => service };

  return { env: ctx, table: () => service.mappings, vault: () => [...service.vault.values()] };
}

const put = (vars: unknown) => new Request('https://oh.feega.app/x', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vars }) });
const get = (query = '') => new Request(`https://oh.feega.app/x${query}`);
const del = (key: string) => new Request(`https://oh.feega.app/x?key=${key}`, { method: 'DELETE' });

beforeEach(() => {
  mocks.signedOut = false;
  mocks.apiKey = null;
});

describe('env vars: who may touch them', () => {
  it.each(['owner', 'admin'])('an %s can write, read and delete', async (role) => {
    const { env } = world(role);

    expect((await putHandler(put([{ key: 'A', value: '1' }]), PROJECT, env)).status).toBe(200);
    expect((await listHandler(get(), PROJECT, env)).status).toBe(200);
    expect((await deleteHandler(del('A'), PROJECT, env)).status).toBe(200);
  });

  it('a member sees the names but cannot write or delete', async () => {
    const { env, table } = world('developer');

    expect((await listHandler(get(), PROJECT, env)).status).toBe(200);
    expect((await putHandler(put([{ key: 'A', value: '1' }]), PROJECT, env)).status).toBe(403);
    expect((await deleteHandler(del('A'), PROJECT, env)).status).toBe(403);
    expect(table()).toEqual([]);
  });

  it.each([
    ['list', () => listHandler(get(), PROJECT, world('owner').env)],
    ['write', () => putHandler(put([{ key: 'A', value: '1' }]), PROJECT, world('owner').env)],
    ['delete', () => deleteHandler(del('A'), PROJECT, world('owner').env)]
  ])('refuses an API key on %s, even an owner\'s', async (_verb, call) => {
    mocks.apiKey = { org_id: ORG, scopes: ['read', 'write'] };

    const response = await call();

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'api_key_not_allowed' });
  });

  it('never reaches the table through the caller\'s own client', async () => {
    const { env, table } = world('owner');
    const caller = mocks.db as { tables: Record<string, unknown[]> };

    await putHandler(put([{ key: 'A', value: '1' }]), PROJECT, env);

    expect(caller.tables.cloud_project_env).toBeUndefined();
    expect(caller.tables.vault).toBeUndefined();
    expect(table()).toHaveLength(1);
  });

  it('a viewer cannot read', async () => {
    const { env } = world('viewer');

    expect((await listHandler(get(), PROJECT, env)).status).toBe(403);
  });

  it('a viewer cannot write', async () => {
    const { env, table } = world('viewer');

    expect((await putHandler(put([{ key: 'A', value: '1' }]), PROJECT, env)).status).toBe(403);
    expect(table()).toEqual([]);
  });

  it('a viewer cannot delete', async () => {
    const { env } = world('viewer');

    expect((await deleteHandler(del('A'), PROJECT, env)).status).toBe(403);
  });

  it('a stranger to the org cannot read', async () => {
    const { env } = world(null);

    expect((await listHandler(get(), PROJECT, env)).status).toBe(403);
  });

  it('a project of an org the caller is not in is refused', async () => {
    const { env } = world('owner');

    expect((await listHandler(get(), OTHER_PROJECT, env)).status).toBe(403);
  });

  it('an unknown project is not found', async () => {
    const { env } = world('owner');

    expect((await listHandler(get(), '55555555-5555-4555-8555-555555555555', env)).status).toBe(404);
  });

  it('a bad project id is not found', async () => {
    const { env } = world('owner');

    expect((await listHandler(get(), 'nope', env)).status).toBe(404);
  });

  it('refuses a signed-out caller', async () => {
    const { env } = world('owner');
    mocks.signedOut = true;

    expect((await listHandler(get(), PROJECT, env)).status).toBe(401);
  });
});

describe('env vars: what is stored and shown', () => {
  it('keeps the value in Vault, never in the table', async () => {
    const { env, table, vault } = world('owner');

    await putHandler(put([{ key: 'DATABASE_URL', value: 'postgres://secret-host/db' }]), PROJECT, env);

    expect(table()).toHaveLength(1);
    expect(JSON.stringify(table())).not.toContain('secret-host');
    expect(vault()).toEqual(['postgres://secret-host/db']);
    expect(table()[0]).toMatchObject({ project_id: PROJECT, name: 'DATABASE_URL', updated_by: 'ada' });
  });

  it('is never cached', async () => {
    const { env } = world('owner');

    expect((await listHandler(get(), PROJECT, env)).headers.get('cache-control')).toBe('no-store');
    expect((await putHandler(put([{ key: 'A', value: '1' }]), PROJECT, env)).headers.get('cache-control')).toBe('no-store');
  });

  it('lists names and update times only', async () => {
    const { env } = world('owner');
    await putHandler(put([{ key: 'RESEND_API_KEY', value: 're_abcdef123456' }]), PROJECT, env);

    const text = await (await listHandler(get(), PROJECT, env)).text();

    expect(text).not.toContain('re_abcdef');
    expect(JSON.parse(text)).toEqual({ vars: [{ key: 'RESEND_API_KEY', updatedAt: expect.any(String) }] });
  });

  it.each(['owner', 'admin'])('never returns a plaintext value to a %s, whatever the request', async (role) => {
    const { env } = world(role);
    const secret = 'plain-secret-9876';

    const written = await putHandler(put([{ key: 'A', value: secret }]), PROJECT, env);
    const listed = await listHandler(get(), PROJECT, env);
    const asked = await listHandler(get('?reveal=A'), PROJECT, env);
    const deleted = await deleteHandler(del('B'), PROJECT, env);

    for (const response of [written, listed, asked, deleted]) {
      expect(await response.text()).not.toContain(secret);
    }
  });

  it('ignores a reveal parameter', async () => {
    const { env } = world('owner');
    await putHandler(put([{ key: 'A', value: 'one' }]), PROJECT, env);

    expect(await (await listHandler(get('?reveal=A'), PROJECT, env)).json()).toEqual({ vars: [{ key: 'A', updatedAt: expect.any(String) }] });
  });

  it('replaces a value in place', async () => {
    const { env, table, vault } = world('owner');
    await putHandler(put([{ key: 'A', value: 'old' }]), PROJECT, env);
    await putHandler(put([{ key: 'A', value: 'new' }]), PROJECT, env);

    expect(table()).toHaveLength(1);
    expect(vault()).toEqual(['new']);
  });

  it('deletes a name', async () => {
    const { env, table } = world('owner');
    await putHandler(put([{ key: 'A', value: '1' }, { key: 'B', value: '2' }]), PROJECT, env);

    expect((await deleteHandler(del('A'), PROJECT, env)).status).toBe(200);
    expect(table().map((row) => row.name)).toEqual(['B']);
  });

  it('refuses a bad name with the reason', async () => {
    const { env, table } = world('owner');

    const response = await putHandler(put([{ key: 'lower', value: '1' }]), PROJECT, env);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'bad_name', key: 'lower' });
    expect(table()).toEqual([]);
  });

  it('refuses a reserved name', async () => {
    const { env } = world('owner');

    expect((await putHandler(put([{ key: 'FEEGA_SHARE_HOST_TOKEN', value: '1' }]), PROJECT, env)).status).toBe(400);
  });

  it('keeps the value out of a refusal', async () => {
    const { env } = world('owner');

    const response = await putHandler(put([{ key: 'lower', value: 'top-secret-value' }]), PROJECT, env);

    expect(await response.text()).not.toContain('top-secret-value');
  });

  it('refuses a body that is not json', async () => {
    const { env } = world('owner');

    const response = await putHandler(new Request('https://oh.feega.app/x', { method: 'PUT', body: 'not json' }), PROJECT, env);

    expect(response.status).toBe(400);
  });

  it('refuses more variables than the cap across the project', async () => {
    const { env } = world('owner');
    await putHandler(put(Array.from({ length: 100 }, (_, i) => ({ key: `K${i}`, value: 'x' }))), PROJECT, env);

    expect((await putHandler(put([{ key: 'ONE_MORE', value: 'x' }]), PROJECT, env)).status).toBe(400);
  });
});

describe('env vars per role, as the table says', () => {
  for (const role of ORG_ROLES) {
    it(`${role}: list ${can(role, OrgAction.Edit) ? 'allowed' : 'refused'}, write ${can(role, OrgAction.ManageSecrets) ? 'allowed' : 'refused'}`, async () => {
      const { env } = world(role);

      expect((await listHandler(get(), PROJECT, env)).status).toBe(can(role, OrgAction.Edit) ? 200 : 403);
      expect((await putHandler(put([{ key: 'A', value: '1' }]), PROJECT, env)).status).toBe(can(role, OrgAction.ManageSecrets) ? 200 : 403);
    });
  }
});

describe('env vars from a cloud sandbox machine', () => {
  const SECRET = 'test-relay-secret';
  const NOW = 1_000_000;

  async function machineReq(method: string, url: string, body?: unknown) {
    const token = await mintCredential({ sbx: 'sbx-1', org: ORG, sub: 'ada' }, SECRET, NOW);
    return new Request(url, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
  }

  function machineCtx(role: string | null, sandboxProject: string): Context {
    const db = fakeDb({
      team_projects: [
        { id: PROJECT, org_id: ORG, name: 'shop' },
        { id: OTHER_PROJECT, org_id: ORG, name: 'other' }
      ],
      orgs_members: role ? [{ org_id: ORG, user_id: 'ada', role }] : []
    });
    return {
      db: () => Object.assign(fakeVaultDb(), { from: db.from.bind(db) }),
      machine: () => ({
        secret: SECRET,
        nowMs: () => NOW,
        live: async (id) => (id === 'sbx-1' ? { orgId: ORG, projectId: sandboxProject } : null)
      })
    };
  }

  it('accepts PUT from the machine of its own project when the person may manage secrets', async () => {
    const ctx = machineCtx('owner', PROJECT);
    const req = await machineReq('PUT', 'https://oh.feega.app/x', { vars: [{ key: 'API_KEY', value: '123' }] });

    expect((await putHandler(req, PROJECT, ctx)).status).toBe(200);
  });

  it('refuses PUT from a machine of another project', async () => {
    const ctx = machineCtx('owner', OTHER_PROJECT);
    const req = await machineReq('PUT', 'https://oh.feega.app/x', { vars: [{ key: 'API_KEY', value: '123' }] });

    expect((await putHandler(req, PROJECT, ctx)).status).toBe(403);
  });

  it('refuses PUT from a machine when the person lost ManageSecrets', async () => {
    const ctx = machineCtx('developer', PROJECT);
    const req = await machineReq('PUT', 'https://oh.feega.app/x', { vars: [{ key: 'API_KEY', value: '123' }] });

    expect((await putHandler(req, PROJECT, ctx)).status).toBe(403);
  });

  it('keeps GET and DELETE closed to machines', async () => {
    mocks.signedOut = true;
    const ctx = machineCtx('owner', PROJECT);
    const getReq = await machineReq('GET', 'https://oh.feega.app/x');
    const delReq = await machineReq('DELETE', 'https://oh.feega.app/x?key=API_KEY');

    expect((await listHandler(getReq, PROJECT, ctx)).status).toBe(401);
    expect((await deleteHandler(delReq, PROJECT, ctx)).status).toBe(401);
  });

  it('allows a hosted project credential only for its own project and refuses another project or the machine own project', async () => {
    const OWN_PROJECT = '55555555-5555-4555-8555-555555555555';
    const db = fakeDb({
      team_projects: [
        { id: PROJECT, org_id: ORG, name: 'shop-a' },
        { id: OTHER_PROJECT, org_id: ORG, name: 'shop-b' },
        { id: OWN_PROJECT, org_id: ORG, name: 'own' }
      ],
      orgs_members: [{ org_id: ORG, user_id: 'ada', role: 'owner' }]
    });
    const ctx: Context = {
      db: () => Object.assign(fakeVaultDb(), { from: db.from.bind(db) }),
      machine: () => ({
        secret: SECRET,
        nowMs: () => NOW,
        live: async (id, projectId) => (id === 'sbx-1' ? { orgId: ORG, projectId: projectId ?? OWN_PROJECT } : null)
      })
    };
    const token = await mintCredential({ sbx: 'sbx-1', org: ORG, sub: 'ada', prj: PROJECT }, SECRET, NOW);
    const req = (body: unknown) =>
      new Request('https://oh.feega.app/x', {
        method: 'PUT',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });

    expect((await putHandler(req({ vars: [{ key: 'API_KEY', value: '123' }] }), PROJECT, ctx)).status).toBe(200);
    expect((await putHandler(req({ vars: [{ key: 'API_KEY', value: '123' }] }), OTHER_PROJECT, ctx)).status).toBe(403);
    expect((await putHandler(req({ vars: [{ key: 'API_KEY', value: '123' }] }), OWN_PROJECT, ctx)).status).toBe(403);
  });
});
