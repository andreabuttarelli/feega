import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  env: { RELAY_SIGNING_SECRET: 'relay-secret', SESSION_ORIGIN_TEMPLATE: 'https://{sid}.relay.test' } as Record<string, string | undefined>,
  now: { value: Date.parse('2026-12-23T16:40:00Z') },
  db: { tables: {} as Record<string, Record<string, unknown>[]> }
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/tenancy/entry', () => ({ ENTRY_DEPS: {}, enterApp: async () => ({ orgId: 'o1' }) }));
vi.mock('$lib/server/org-access', () => ({ sendsToStudio: async () => false }));
vi.mock('$lib/server/cloud/visitor-db', async () => {
  const { fakeDb } = await import('$lib/server/cloud/testing/fake-db');
  const db = fakeDb({
    share_sessions: [{ id: 'abcdefghij', org_id: 'org-1', project_id: 'p1', host_user_id: 'owner-1', project_name: 'Landing', visitor_role: 'editor', visibility: 'org', status: 'live', started_at: '2026-12-23T16:36:34Z', closed_at: null, expires_at: '2026-12-24T04:36:34Z', snapshot_path: null, team_project_id: 'tp1' },
      { id: 'klmnopqrst', org_id: 'org-1', project_id: 'p1', host_user_id: 'owner-1', project_name: 'Landing', visitor_role: 'editor', visibility: 'org', status: 'closed', started_at: '2026-12-23T16:00:00Z', closed_at: '2026-12-23T16:30:00Z', expires_at: '2026-12-24T04:00:00Z', snapshot_path: null, team_project_id: 'tp1' }]
  });

  mocks.db.tables = db.tables;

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

const arrive = (jar: Jar, search = '', sid = SID, signedIn = true) =>
  (load as never as (event: unknown) => Promise<unknown>)({
    params: { id: sid },
    url: new URL(`https://oh.feega.test/s/${sid}${search}`),
    cookies: jar,
    getClientAddress: () => '203.0.113.7',
    locals: { safeGetSession: async () => ({ user: signedIn ? { id: 'owner-1' } : null }), db: async () => (signedIn ? {} : null) }
  });

const redirectOf = async (pending: Promise<unknown>): Promise<{ status: number; location: string } | null> => {
  try {
    await pending;

    return null;
  } catch (thrown) {
    return thrown as { status: number; location: string };
  }
};

const HOST_OFFLINE = 503;

const relay = (gone: string[] = []) => vi.stubGlobal('fetch', async (url: string) => new Response(null, { status: gone.some((sid) => url.includes(sid)) ? HOST_OFFLINE : 200 }));

beforeEach(() => {
  relay();
  vi.useFakeTimers();
  vi.setSystemTime(mocks.now.value);
});

describe('the session page when the relay sends the browser straight back', () => {
  it('goes to the relay on the first arrival', async () => {
    const entered = await redirectOf(arrive(new Jar()));

    expect(entered?.status).toBe(SEE_OTHER);
    expect(entered?.location.startsWith(RELAY_PREFIX)).toBe(true);
  });

  it('sends a member of a Cloud project to the opening screen when the relay bounces the browser back at once, never to a dead page', async () => {
    const jar = new Jar();
    await redirectOf(arrive(jar));

    vi.setSystemTime(mocks.now.value + 800);
    const bounced = await redirectOf(arrive(jar));

    expect(bounced).toEqual(expect.objectContaining({ status: SEE_OTHER, location: '/app/sandbox/tp1' }));
  });

  it('lets a person who comes back later go in again', async () => {
    const jar = new Jar();
    await redirectOf(arrive(jar));

    vi.setSystemTime(mocks.now.value + 5 * 60 * 1000);
    const later = await redirectOf(arrive(jar));

    expect(later?.location.startsWith(RELAY_PREFIX)).toBe(true);
  });

  it('does not loop when the relay bounces back after a wait ticket was already issued', async () => {
    mocks.db.tables.cloud_sandboxes = [{ project_id: 'tp1', state: 'starting' }];
    const jar = new Jar();
    await redirectOf(arrive(jar));

    vi.setSystemTime(mocks.now.value + 500);
    const waited = await redirectOf(arrive(jar, '?offline=1'));
    expect(waited?.status).toBe(SEE_OTHER);
    expect(waited?.location.startsWith(RELAY_PREFIX)).toBe(true);

    vi.setSystemTime(mocks.now.value + 1000);
    const bouncedAgain = await redirectOf(arrive(jar, '?offline=1'));
    expect(bouncedAgain).toEqual(expect.objectContaining({ status: SEE_OTHER, location: '/app/sandbox/tp1?problem=1' }));
    delete mocks.db.tables.cloud_sandboxes;
  });
});

describe('the session page of a link whose host restarted on a new session', () => {
  it('sends people in the old link to the live session of the same project', async () => {
    const followed = await redirectOf(arrive(new Jar(), '', 'klmnopqrst'));

    expect(followed).toEqual(expect.objectContaining({ status: SEE_OTHER, location: `/s/${SID}` }));
  });
});

const SESSION_BASE = { org_id: 'org-1', project_id: 'p2', host_user_id: 'owner-1', project_name: 'anomalia-leads', visitor_role: 'editor', visibility: 'org', snapshot_path: null, team_project_id: 'tp2' };

describe('the session page of a Cloud project while its machine restarts (production, 23 December 2026)', () => {
  it('keeps the member on the opening screen until the new session is live, then follows it', async () => {
    mocks.db.tables.share_sessions.push({ ...SESSION_BASE, id: 'oldsessn2a', status: 'closed', started_at: '2026-12-23T16:30:00Z', closed_at: '2026-12-23T18:20:57Z', expires_at: '2026-12-24T04:30:00Z' });

    vi.setSystemTime(Date.parse('2026-12-23T18:21:05Z'));
    const waiting = await redirectOf(arrive(new Jar(), '', 'oldsessn2a'));
    expect(waiting).toEqual(expect.objectContaining({ status: SEE_OTHER, location: '/app/sandbox/tp2' }));

    mocks.db.tables.share_sessions.push({ ...SESSION_BASE, id: 'akfw5kfb5f', status: 'live', started_at: '2026-12-23T18:21:24Z', closed_at: null, expires_at: '2026-12-24T06:21:24Z' });
    vi.setSystemTime(Date.parse('2026-12-23T18:21:30Z'));
    const followed = await redirectOf(arrive(new Jar(), '', 'oldsessn2a'));

    expect(followed).toEqual(expect.objectContaining({ status: SEE_OTHER, location: '/s/akfw5kfb5f' }));
  });

  it('goes to the opening screen when the newer session never had a host, never into an empty session', async () => {
    mocks.db.tables.share_sessions.push({ ...SESSION_BASE, id: 'oldsessn3a', team_project_id: 'tp3', status: 'closed', started_at: '2026-12-23T16:30:00Z', closed_at: '2026-12-23T18:20:57Z', expires_at: '2026-12-24T04:30:00Z' });
    mocks.db.tables.share_sessions.push({ ...SESSION_BASE, id: 'emptysess2', team_project_id: 'tp3', status: 'live', started_at: '2026-12-23T18:21:24Z', closed_at: null, expires_at: '2026-12-24T06:21:24Z' });
    relay(['emptysess2']);
    vi.setSystemTime(Date.parse('2026-12-23T18:21:30Z'));

    expect(await redirectOf(arrive(new Jar(), '', 'oldsessn3a'))).toEqual(expect.objectContaining({ location: '/app/sandbox/tp3' }));
  });

  it('tells a guest on the old link the link is resting, with no host, snapshot or revisions to show', async () => {
    mocks.db.tables.share_sessions.push({ ...SESSION_BASE, id: 'sharedl2nk', visibility: 'link', status: 'closed', started_at: '2026-12-23T16:30:00Z', closed_at: '2026-12-23T18:20:57Z', expires_at: '2026-12-24T04:30:00Z' });

    const guest = (await arrive(new Jar(), '?guest=1', 'sharedl2nk', false)) as { resting?: boolean; sid?: string };

    expect(guest).toMatchObject({ sid: 'sharedl2nk', resting: true });
  });
});

describe('every way a member reaches a Cloud project ends in its running project', () => {
  const closed = { ...SESSION_BASE, status: 'closed', started_at: '2026-12-23T16:00:00Z', closed_at: '2026-12-23T16:30:00Z', expires_at: '2026-12-24T04:00:00Z' };
  const live = { ...SESSION_BASE, status: 'live', started_at: '2026-12-23T16:36:34Z', closed_at: null, expires_at: '2026-12-24T04:36:34Z' };
  const expired = { ...SESSION_BASE, status: 'live', started_at: '2026-12-22T08:00:00Z', closed_at: null, expires_at: '2026-12-22T20:00:00Z' };

  it.each([
    ['an old tab on a closed session, the project live again', 'tpa', [{ ...closed, id: 'tab2old2aa' }, { ...live, id: 'livenow2aa' }], 'tab2old2aa', '/s/livenow2aa'],
    ['an old link on a closed session, the machine stopped', 'tpb', [{ ...closed, id: 'link2old2a' }], 'link2old2a', '/app/sandbox/tpb'],
    ['a bookmark on a session that expired while the machine slept', 'tpc', [{ ...expired, id: 'mark2old2a' }], 'mark2old2a', '/app/sandbox/tpc']
  ])('%s', async (_name, project, sessions, sid, where) => {
    mocks.db.tables.share_sessions.push(...sessions.map((session) => ({ ...session, team_project_id: project })));
    vi.setSystemTime(Date.parse('2026-12-23T18:21:05Z'));

    const arrived = await redirectOf(arrive(new Jar(), '', sid));

    expect(arrived).toEqual(expect.objectContaining({ status: SEE_OTHER, location: where }));
  });
});
