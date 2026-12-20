import { describe, expect, it } from 'vitest';
import { accountOf, fetchAccount, Reach } from './account';

const BOOTSTRAP = {
  data: {
    user: { id: 'u1', email: 'test@dazero.co' },
    shell: {
      profile: { name: 'Test Account', email: 'test@dazero.co', avatarUrl: null },
      org: { id: 'o1', name: 'Dazero', slug: 'dazero', role: 'owner' },
      workspaces: [{ id: 'o1', name: 'Dazero' }],
      creditBalance: 12,
      projects: [{ id: 'p1', name: 'feega-site' }]
    },
    flags: {}
  }
};

const api = (status: number, body: unknown) => {
  const calls: { url: string; auth: string | null }[] = [];
  const send = async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url, auth: init.headers.authorization ?? null });

    return { ok: status < 400, status, headers: new Headers(), json: async () => body };
  };

  return { api: { base: 'https://oh.feega.app', token: 'jwt', send: send as never }, calls };
};

describe('accountOf', () => {
  it('reads the person and the workspace from the bootstrap shape', () => {
    expect(accountOf(BOOTSTRAP)).toEqual({ name: 'Test Account', email: 'test@dazero.co', org: 'Dazero', orgId: 'o1', role: 'owner' });
  });

  it('falls back to the email when the profile has no name', () => {
    const bare = { data: { ...BOOTSTRAP.data, shell: { ...BOOTSTRAP.data.shell, profile: { name: null, email: 'test@dazero.co', avatarUrl: null } } } };

    expect(accountOf(bare).name).toBe('test@dazero.co');
  });
});

describe('fetchAccount', () => {
  it('calls me/bootstrap with the bearer token', async () => {
    const { api: ready, calls } = api(200, BOOTSTRAP);
    const result = await fetchAccount(ready);

    expect(calls).toEqual([{ url: 'https://oh.feega.app/api/v1/me/bootstrap', auth: 'Bearer jwt' }]);
    expect(result).toEqual({ reach: Reach.Ok, account: { name: 'Test Account', email: 'test@dazero.co', org: 'Dazero', orgId: 'o1', role: 'owner' } });
  });

  it('says so when the account has no workspace yet', async () => {
    const { api: ready } = api(404, { error: 'no_organization' });

    expect(await fetchAccount(ready)).toEqual({ reach: Reach.NoOrganization });
  });

  it('says so when the token is rejected', async () => {
    const { api: ready } = api(401, { error: 'Missing or invalid Authorization header' });

    expect(await fetchAccount(ready)).toEqual({ reach: Reach.SignedOut });
  });

  const failing = async () => {
    throw new TypeError('Failed to fetch');
  };

  it('says offline only when the device has no network', async () => {
    expect(await fetchAccount({ base: 'https://oh.feega.app', token: 'jwt', send: failing as never }, () => false)).toEqual({ reach: Reach.Offline });
  });

  it('says unreachable when a call fails while the device is online, as a blocked request does', async () => {
    expect(await fetchAccount({ base: 'https://oh.feega.app', token: 'jwt', send: failing as never }, () => true)).toEqual({ reach: Reach.Unreachable });
  });

  it('says the server failed on any other http error', async () => {
    const { api: ready } = api(500, { error: 'boom' });

    expect(await fetchAccount(ready)).toEqual({ reach: Reach.ServerError });
  });
});
