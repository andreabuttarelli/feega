import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  env: { RELAY_SIGNING_SECRET: 'relay-secret', SESSION_ORIGIN_TEMPLATE: 'https://{sid}.relay.test' } as Record<string, string | undefined>,
  now: { value: Date.parse('2026-12-23T16:40:00Z') }
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/onboarding/onboarding', () => ({ onboardingPathFor: async () => null }));
vi.mock('$lib/server/org-access', () => ({ sendsToStudio: async () => false }));
vi.mock('$lib/server/cloud/visitor-db', async () => {
  const { fakeDb } = await import('$lib/server/cloud/testing/fake-db');
  const db = fakeDb({
    share_sessions: [{ id: 'abcdefghij', org_id: 'org-1', project_id: 'p1', host_user_id: 'owner-1', project_name: 'Landing', visitor_role: 'editor', visibility: 'org', status: 'live', started_at: '2026-12-23T16:36:34Z', closed_at: null, expires_at: '2026-12-24T04:36:34Z', snapshot_path: null, team_project_id: 'tp1' },
      { id: 'klmnopqrst', org_id: 'org-1', project_id: 'p1', host_user_id: 'owner-1', project_name: 'Landing', visitor_role: 'editor', visibility: 'org', status: 'closed', started_at: '2026-12-23T16:00:00Z', closed_at: '2026-12-23T16:30:00Z', expires_at: '2026-12-24T04:00:00Z', snapshot_path: null, team_project_id: 'tp1' }]
  });

  return { visitorDb: () => db };
});

import { load } from './+page.server';

const SID = 'abcdefghij';
const RELAY_PREFIX = `https://${SID}.relay.test/`;
const SEE_OTHER = 303;

class Jar {
  private values = new Map<string, string>();

  get = (name: string) => this.values.get(name);

  set = (name: string, value: string) => void this.values.set(name, value);

  delete = (name: string) => void this.values.delete(name);
}

const arrive = (jar: Jar, search = '', sid = SID) =>
  (load as never as (event: unknown) => Promise<unknown>)({
    params: { id: sid },
    url: new URL(`https://oh.feega.test/s/${sid}${search}`),
    cookies: jar,
    getClientAddress: () => '203.0.113.7',
    locals: { safeGetSession: async () => ({ user: { id: 'owner-1' } }), db: async () => ({}) }
  });

const redirectOf = async (pending: Promise<unknown>): Promise<{ status: number; location: string } | null> => {
  try {
    await pending;

    return null;
  } catch (thrown) {
    return thrown as { status: number; location: string };
  }
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(mocks.now.value);
});

describe('the session page when the relay sends the browser straight back', () => {
  it('goes to the relay on the first arrival', async () => {
    const entered = await redirectOf(arrive(new Jar()));

    expect(entered?.status).toBe(SEE_OTHER);
    expect(entered?.location.startsWith(RELAY_PREFIX)).toBe(true);
  });

  it('shows a page when the relay bounces the browser back at once, and never redirects to the relay a second time', async () => {
    const jar = new Jar();
    await redirectOf(arrive(jar));

    vi.setSystemTime(mocks.now.value + 800);
    const bounced = await arrive(jar);

    expect(bounced).toMatchObject({ sid: SID, hostOffline: true, projectName: 'Landing' });
  });

  it('lets a person who comes back later go in again', async () => {
    const jar = new Jar();
    await redirectOf(arrive(jar));

    vi.setSystemTime(mocks.now.value + 5 * 60 * 1000);
    const later = await redirectOf(arrive(jar));

    expect(later?.location.startsWith(RELAY_PREFIX)).toBe(true);
  });
});

describe('the session page of a link whose host restarted on a new session', () => {
  it('sends people in the old link to the live session of the same project', async () => {
    const followed = await redirectOf(arrive(new Jar(), '', 'klmnopqrst'));

    expect(followed).toEqual(expect.objectContaining({ status: SEE_OTHER, location: `/s/${SID}` }));
  });
});
