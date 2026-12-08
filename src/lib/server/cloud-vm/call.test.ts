import { beforeEach, describe, expect, it, vi } from 'vitest';

const vault = { sealedGrantOf: vi.fn(), save: vi.fn(), renew: vi.fn(), remove: vi.fn(), installationIdsOf: vi.fn() };
const grantOf = vi.fn();

const orgVault = { sealedGrantOf: vi.fn(), save: vi.fn(), renew: vi.fn(), remove: vi.fn(), installationIdsOf: vi.fn() };
const teamAdmin = vi.fn();

vi.mock('$lib/server/repos/github-connections', () => ({ githubVault: () => vault, orgGithubVault: () => orgVault }));
vi.mock('$lib/server/site-edit/team-access', () => ({ teamAdminOf: (...args: unknown[]) => teamAdmin(...args) }));
vi.mock('./config', () => ({
  cloudSecret: () => 'secret',
  githubApp: () => ({ clientId: 'cid', secret: 'csecret', slug: 'feega' }),
  realtimeOf: () => ({ url: '', key: '' }),
  roomJwtSecret: () => undefined
}));
vi.mock('./github', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./github')>()),
  grantOf: (...args: unknown[]) => grantOf(...args)
}));

import { callback, signIn, signOut } from './call';
import { sealGrant } from './grant-cookie';

type Jar = Record<string, string>;

function eventOf(url: string, jar: Jar, userId: string | null = 'user-1') {
  return {
    url: new URL(url),
    locals: { safeGetSession: async () => ({ user: userId ? { id: userId } : null, session: null }) },
    cookies: { get: (name: string) => jar[name], set: (name: string, value: string) => void (jar[name] = value), delete: (name: string) => void delete jar[name] }
  } as never;
}

const redirectOf = async (run: Promise<Response>) => {
  try {
    await run;
  } catch (thrown) {
    return thrown as { status: number; location: string };
  }
  throw new Error('no redirect');
};

const GITHUB_USER = { id: 42, login: 'ada', avatar_url: 'a.png' };
const GRANT = { token: 'ghu_1', expiresAt: Infinity, refreshToken: null, refreshExpiresAt: Infinity };

function githubAnswers() {
  vi.stubGlobal('fetch', async (url: string) => Response.json(String(url).includes('/user/installations') ? { installations: [{ id: 7 }] } : GITHUB_USER));
}

beforeEach(() => {
  vi.unstubAllGlobals();
  Object.values(vault).forEach((fn) => fn.mockReset());
  Object.values(orgVault).forEach((fn) => fn.mockReset());
  teamAdmin.mockReset().mockResolvedValue('org-1');
  grantOf.mockReset().mockResolvedValue(GRANT);
  githubAnswers();
});

describe('connecting GitHub to the Feega account', () => {
  it('the callback stores the connection for the signed-in user and returns to the settings page', async () => {
    const jar: Jar = {};
    await redirectOf(signIn(eventOf('https://oh.feega.app/api/cloud/github?next=%2Fapp%2Fsettings%2Fgithub', jar)));
    const { state } = JSON.parse(jar.feega_cloud_oauth);

    const moved = await redirectOf(callback(eventOf(`https://oh.feega.app/api/cloud/github/callback?code=c&state=${state}`, jar)));

    expect(moved.location).toBe('/app/settings/github');
    expect(vault.save).toHaveBeenCalledWith('user-1', { githubUserId: 42, login: 'ada', avatar: 'a.png', installationIds: [7] }, expect.any(String), undefined);
    expect(jar.feega_cloud_github).toBeTruthy();
  });

  it('refuses a callback whose state was issued to another Feega user', async () => {
    const jar: Jar = {};
    await redirectOf(signIn(eventOf('https://oh.feega.app/api/cloud/github', jar, 'user-1')));
    const { state } = JSON.parse(jar.feega_cloud_oauth);

    const answer = await callback(eventOf(`https://oh.feega.app/api/cloud/github/callback?code=c&state=${state}`, jar, 'user-2'));

    expect(answer.status).toBe(400);
    expect(vault.save).not.toHaveBeenCalled();
  });

  it('refuses a callback with a wrong state', async () => {
    const jar: Jar = { feega_cloud_oauth: JSON.stringify({ state: 'good', next: '/', userId: 'user-1' }) };

    expect((await callback(eventOf('https://oh.feega.app/api/cloud/github/callback?code=c&state=bad', jar))).status).toBe(400);
    expect(vault.save).not.toHaveBeenCalled();
  });

  it('a signed-out visitor stores nothing', async () => {
    expect((await callback(eventOf('https://oh.feega.app/api/cloud/github/callback?code=c&state=x', {}, null))).status).toBe(401);
  });

  it('the install redirect refreshes the installations of an already connected account', async () => {
    const held = { userId: 'user-1', grant: GRANT, user: { login: 'ada', avatar: '' } };
    vault.sealedGrantOf.mockResolvedValue(sealGrant(held, 'secret'));

    const moved = await redirectOf(callback(eventOf('https://oh.feega.app/api/cloud/github/callback?setup_action=install', {})));

    expect(moved.location).toBe('/app/p/new');
    expect(vault.save).toHaveBeenCalledWith('user-1', expect.objectContaining({ installationIds: [7] }), expect.any(String), undefined);
  });
});

describe('disconnecting', () => {
  it('forgets the account grant and the browser cookie', async () => {
    const jar: Jar = { feega_cloud_github: 'x' };
    const answer = await signOut(eventOf('https://oh.feega.app/api/cloud/github/logout', jar));

    expect(answer.status).toBe(204);
    expect(vault.remove).toHaveBeenCalledWith('user-1');
    expect(jar.feega_cloud_github).toBeUndefined();
  });
});

describe('connecting GitHub for the whole team', () => {
  it('stores the grant on the org, not on the admin, and sets no personal cookie', async () => {
    const jar: Jar = {};
    await redirectOf(signIn(eventOf('https://oh.feega.app/api/cloud/github?holder=team', jar, 'admin-1')));
    const { state } = JSON.parse(jar.feega_cloud_oauth);

    const moved = await redirectOf(callback(eventOf(`https://oh.feega.app/api/cloud/github/callback?code=c&state=${state}`, jar, 'admin-1')));

    expect(moved.location).toBe('/app/sites');
    expect(orgVault.save).toHaveBeenCalledWith('org-1', { githubUserId: 42, login: 'ada', avatar: 'a.png', installationIds: [7] }, expect.any(String), { connected_by: 'admin-1' });
    expect(vault.save).not.toHaveBeenCalled();
    expect(jar.feega_cloud_github).toBeUndefined();
  });

  it('refuses a user who is not an admin of the org', async () => {
    teamAdmin.mockResolvedValue(null);

    const answer = await signIn(eventOf('https://oh.feega.app/api/cloud/github?holder=team', {}, 'client-1'));

    expect(answer.status).toBe(403);
  });

  it('refuses the callback when the admin lost the role meanwhile', async () => {
    const jar: Jar = {};
    await redirectOf(signIn(eventOf('https://oh.feega.app/api/cloud/github?holder=team', jar, 'admin-1')));
    const { state } = JSON.parse(jar.feega_cloud_oauth);
    teamAdmin.mockResolvedValue(null);

    const answer = await callback(eventOf(`https://oh.feega.app/api/cloud/github/callback?code=c&state=${state}`, jar, 'admin-1'));

    expect(answer.status).toBe(403);
    expect(orgVault.save).not.toHaveBeenCalled();
  });

  it('disconnecting the team removes the org grant', async () => {
    const answer = await signOut(eventOf('https://oh.feega.app/api/cloud/github/logout?holder=team', {}, 'admin-1'));

    expect(answer.status).toBe(204);
    expect(orgVault.remove).toHaveBeenCalledWith('org-1');
    expect(vault.remove).not.toHaveBeenCalled();
  });
});
