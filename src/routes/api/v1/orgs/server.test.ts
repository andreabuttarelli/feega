import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FreeOrgLimitReachedError } from '$lib/server/tenancy/free-org-limit';

const fake = vi.hoisted(() => ({
  createFirstOrg: vi.fn(),
  setActiveOrg: vi.fn(),
  listMemberships: vi.fn(),
  signedIn: true
}));

const DB = { tag: 'user-db' };
const USER = { id: 'u1' };

vi.mock('$lib/server/tenancy/bootstrap', () => ({ createFirstOrg: fake.createFirstOrg }));
vi.mock('$lib/server/repos/orgs', () => ({ setActiveOrg: fake.setActiveOrg, listMemberships: fake.listMemberships }));
vi.mock('$lib/server/api/bearer-page', async () => {
  const { json } = await import('@sveltejs/kit');
  return { bearerOf: async () => (fake.signedIn ? { token: 't', db: DB, user: USER } : json({ error: 'missing_bearer' }, { status: 401 })) };
});

const { POST } = await import('./+server');

const post = (body: unknown) =>
  (POST as (e: never) => Promise<Response>)({ request: new Request('https://oh.feega.app/api/v1/orgs', { method: 'POST', body: JSON.stringify(body) }) } as never);

beforeEach(() => {
  vi.clearAllMocks();
  fake.signedIn = true;
  fake.createFirstOrg.mockResolvedValue({ orgId: 'org-new' });
});

describe('POST /api/v1/orgs', () => {
  it('creates the team with a trimmed name, makes it active and answers 201', async () => {
    const res = await post({ name: '  Acme Studio  ' });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ org_id: 'org-new' });
    expect(fake.createFirstOrg).toHaveBeenCalledWith({ userId: 'u1', name: 'Acme Studio' });
    expect(fake.setActiveOrg).toHaveBeenCalledWith(DB, { userId: 'u1', orgId: 'org-new' });
  });

  it('refuses a blank name with 400 and creates nothing', async () => {
    const res = await post({ name: '   ' });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'invalid_name' });
    expect(fake.createFirstOrg).not.toHaveBeenCalled();
  });

  it('refuses a body without a name', async () => {
    expect((await post({})).status).toBe(400);
    expect(fake.createFirstOrg).not.toHaveBeenCalled();
  });

  it('answers 402 with the billing path at the free team limit', async () => {
    fake.createFirstOrg.mockRejectedValue(new FreeOrgLimitReachedError());

    const res = await post({ name: 'Third' });

    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ error: 'free_org_limit_reached', upgrade_path: '/app/settings/billing' });
    expect(fake.setActiveOrg).not.toHaveBeenCalled();
  });

  it('answers 401 when signed out and creates nothing', async () => {
    fake.signedIn = false;

    const res = await post({ name: 'Acme' });

    expect(res.status).toBe(401);
    expect(fake.createFirstOrg).not.toHaveBeenCalled();
  });

  it('lets a server error surface', async () => {
    fake.createFirstOrg.mockRejectedValue(new Error('db down'));

    await expect(post({ name: 'Acme' })).rejects.toThrow('db down');
  });
});
