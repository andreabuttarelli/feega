import { describe, expect, it } from 'vitest';
import { accountOf, deleteMyAccount, Deletion, fetchAccount, Reach } from './account';

const BOOTSTRAP = {
  data: {
    user: { id: 'u1', email: 'test@feega.app' },
    shell: {
      profile: { name: 'Test Account', email: 'test@feega.app', avatarUrl: null },
      org: { id: 'o1', name: 'Feega', slug: 'feega', role: 'owner' },
      workspaces: [{ id: 'o1', name: 'Feega' }],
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
    expect(accountOf(BOOTSTRAP)).toEqual({ name: 'Test Account', email: 'test@feega.app', org: 'Feega', orgId: 'o1', role: 'owner' });
  });

  it('falls back to the email when the profile has no name', () => {
    const bare = { data: { ...BOOTSTRAP.data, shell: { ...BOOTSTRAP.data.shell, profile: { name: null, email: 'test@feega.app', avatarUrl: null } } } };

    expect(accountOf(bare).name).toBe('test@feega.app');
  });
});

describe('fetchAccount', () => {
  it('calls me/bootstrap with the bearer token', async () => {
    const { api: ready, calls } = api(200, BOOTSTRAP);
    const result = await fetchAccount(ready);

    expect(calls).toEqual([{ url: 'https://oh.feega.app/api/v1/me/bootstrap', auth: 'Bearer jwt' }]);
    expect(result).toEqual({ reach: Reach.Ok, account: { name: 'Test Account', email: 'test@feega.app', org: 'Feega', orgId: 'o1', role: 'owner' } });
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

describe('deleteMyAccount', () => {
  it('sends the confirmation word with the bearer token', async () => {
    let sent: { method?: string; body?: string; auth?: string } = {};
    const send = async (_url: string, init: { method?: string; body?: string; headers: Record<string, string> }) => {
      sent = { method: init.method, body: init.body, auth: init.headers.authorization };

      return { ok: true, status: 200, headers: new Headers(), json: async () => ({}) };
    };

    expect(await deleteMyAccount({ base: 'https://oh.feega.app', token: 'jwt', send: send as never })).toBe(Deletion.Deleted);
    expect(sent).toEqual({ method: 'DELETE', body: '{"confirm":"DELETE"}', auth: 'Bearer jwt' });
  });

  it('sends the Apple code when the person signed in with Apple', async () => {
    let body = '';
    const send = async (_url: string, init: { body?: string }) => {
      body = init.body ?? '';

      return { ok: true, status: 200, headers: new Headers(), json: async () => ({}) };
    };

    await deleteMyAccount({ base: 'https://oh.feega.app', token: 'jwt', send: send as never }, 'code-1');

    expect(JSON.parse(body)).toEqual({ confirm: 'DELETE', appleCode: 'code-1' });
  });

  it('tells apart an old sign-in, a team that needs a new owner and a failure', async () => {
    expect(await deleteMyAccount(api(403, {}).api)).toBe(Deletion.SignInAgain);
    expect(await deleteMyAccount(api(409, {}).api)).toBe(Deletion.NeedsNewOwner);
    expect(await deleteMyAccount(api(500, {}).api)).toBe(Deletion.Failed);
  });
});
