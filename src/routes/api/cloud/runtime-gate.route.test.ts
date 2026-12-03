import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  memberships: [{ org: { id: 'org-1' }, role: 'owner' }]
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => mocks.memberships }));
vi.mock('$lib/server/stripe', () => ({ cloudSeatCount: async () => 0 }));

const { GET } = await import('./me/+server');

const event = (email: string) =>
  ({
    url: new URL('https://oh.feega.app/api/cloud/me'),
    request: new Request('https://oh.feega.app/api/cloud/me'),
    cookies: { get: () => undefined, set: () => {} },
    locals: { safeGetSession: async () => ({ session: { access_token: 't' }, user: { id: 'u1', email } }), db: async () => ({}) }
  }) as never;

beforeEach(() => {
  mocks.env.CLOUD_INVITES = '';
  mocks.env.CLOUD_ORG_IDS = '';
});

describe('the browser runtime API stays hidden', () => {
  it('answers 404 to a signed-in user on neither list', async () => {
    const response = await GET(event('nobody@x.co'));

    expect(response.status).toBe(404);
  });

  it('does not answer 404 to an email on CLOUD_INVITES', async () => {
    mocks.env.CLOUD_INVITES = 'owner@feega.app';

    const response = await GET(event('owner@feega.app'));

    expect(response.status).not.toBe(404);
  });

  it('does not answer 404 for an org on CLOUD_ORG_IDS', async () => {
    mocks.env.CLOUD_ORG_IDS = 'org-1';

    const response = await GET(event('nobody@x.co'));

    expect(response.status).not.toBe(404);
  });
});
