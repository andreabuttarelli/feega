import { describe, expect, it } from 'vitest';
import { fakeDb } from './testing/fake-db';
import { LinkKind } from '$lib/cloud/link-kind';
import { LinkAccess, LinkRelation, LinkStatus, LINKS_LIMIT, PRESENCE_WINDOW_MS, statusOf } from '$lib/cloud/links';
import { linksOf } from './links';

const NOW = new Date('2026-12-03T12:00:00Z');
const HOUR_MS = 3_600_000;
const ME = 'me';
const SEEN_MS = 30_000;

function session(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    org_id: 'org-host',
    project_id: 'p1',
    host_user_id: 'host-1',
    project_name: `Project ${id}`,
    visitor_role: 'viewer',
    visibility: 'link',
    status: 'live',
    started_at: '2026-12-03T10:00:00Z',
    closed_at: null,
    expires_at: new Date(NOW.getTime() + HOUR_MS).toISOString(),
    snapshot_path: null,
    last_seen_at: new Date(NOW.getTime() - SEEN_MS).toISOString(),
    ...over
  };
}

function member(sessionId: string, over: Record<string, unknown> = {}) {
  return { session_id: sessionId, org_id: 'org-host', user_id: ME, role: 'viewer', joined_at: '2026-12-03T11:00:00Z', removed_at: null, ...over };
}

const HOST_PROFILE = { id: 'host-1', name: 'Grace Hopper', email: 'grace@example.com' };

describe('linksOf', () => {
  it('lists sessions you host, marked as shared by you with their role as host', async () => {
    const db = fakeDb({ share_sessions: [session('aaaaaaaaaa', { host_user_id: ME, org_id: 'org-me' })] });

    const [link] = await linksOf(db, ME, NOW);

    expect(link).toMatchObject({ id: 'aaaaaaaaaa', name: 'Project aaaaaaaaaa', relation: LinkRelation.Hosted, role: 'host', status: LinkStatus.Live, access: LinkAccess.Open, kind: LinkKind.Live });
  });

  it('leaves out the space only you can enter', async () => {
    const db = fakeDb({ share_sessions: [session('aaaaaaaaaa', { host_user_id: ME, visibility: 'own' })] });

    expect(await linksOf(db, ME, NOW)).toEqual([]);
  });

  it('lists sessions you opened with the host name and your member role', async () => {
    const db = fakeDb({ share_sessions: [session('bbbbbbbbbb')], share_members: [member('bbbbbbbbbb', { role: 'editor' })], profiles: [HOST_PROFILE] });

    const [link] = await linksOf(db, ME, NOW);

    expect(link).toMatchObject({ kind: LinkKind.Live, relation: LinkRelation.Opened, hostName: 'Grace Hopper', role: 'editor', access: LinkAccess.Open });
  });

  it('never lists a session you neither host nor joined', async () => {
    const db = fakeDb({
      share_sessions: [session('cccccccccc', { host_user_id: 'stranger' })],
      share_members: [member('cccccccccc', { user_id: 'stranger' })]
    });

    expect(await linksOf(db, ME, NOW)).toEqual([]);
  });

  it('marks a closed session ended and an expired one expired', async () => {
    const db = fakeDb({
      share_sessions: [
        session('dddddddddd', { host_user_id: ME, status: 'closed', closed_at: '2026-12-03T11:00:00Z' }),
        session('eeeeeeeeee', { host_user_id: ME, expires_at: new Date(NOW.getTime() - HOUR_MS).toISOString() })
      ]
    });

    const links = await linksOf(db, ME, NOW);

    expect(links.find((link) => link.id === 'dddddddddd')?.status).toBe(LinkStatus.Ended);
    expect(links.find((link) => link.id === 'eeeeeeeeee')?.status).toBe(LinkStatus.Expired);
  });

  it('puts valid links first, then the most recent', async () => {
    const db = fakeDb({
      share_sessions: [
        session('ffffffffff', { host_user_id: ME, status: 'closed', started_at: '2026-12-03T11:30:00Z' }),
        session('gggggggggg', { host_user_id: ME, started_at: '2026-12-01T09:00:00Z' }),
        session('hhhhhhhhhh', { host_user_id: ME, started_at: '2026-12-03T09:00:00Z' }),
        session('iiiiiiiiii', { host_user_id: ME, status: 'closed', started_at: '2026-12-02T09:00:00Z' })
      ]
    });

    const ids = (await linksOf(db, ME, NOW)).map((link) => link.id);

    expect(ids).toEqual(['hhhhhhhhhh', 'gggggggggg', 'ffffffffff', 'iiiiiiiiii']);
  });

  it('ranks a live link you can no longer open after the ones you can', async () => {
    const db = fakeDb({
      share_sessions: [session('nnnnnnnnnn', { started_at: '2026-12-03T11:50:00Z' }), session('oooooooooo', { host_user_id: ME, started_at: '2026-12-01T09:00:00Z' })],
      share_members: [member('nnnnnnnnnn', { removed_at: '2026-12-03T11:55:00Z' })]
    });

    const ids = (await linksOf(db, ME, NOW)).map((link) => link.id);

    expect(ids).toEqual(['oooooooooo', 'nnnnnnnnnn']);
  });

  it('shows a removed member the session as unavailable', async () => {
    const db = fakeDb({ share_sessions: [session('jjjjjjjjjj')], share_members: [member('jjjjjjjjjj', { removed_at: '2026-12-03T11:30:00Z' })] });

    const [link] = await linksOf(db, ME, NOW);

    expect(link).toMatchObject({ access: LinkAccess.Unavailable, role: null });
  });

  it('shows a collaborators-only session as unavailable once you left the org', async () => {
    const db = fakeDb({
      share_sessions: [session('kkkkkkkkkk', { visibility: 'org' })],
      share_members: [member('kkkkkkkkkk')],
      orgs_members: [{ org_id: 'org-host', user_id: 'someone-else' }]
    });

    const [link] = await linksOf(db, ME, NOW);

    expect(link.access).toBe(LinkAccess.Unavailable);
  });

  it('keeps a collaborators-only session openable while you are in the org', async () => {
    const db = fakeDb({
      share_sessions: [session('llllllllll', { visibility: 'org' })],
      share_members: [member('llllllllll')],
      orgs_members: [{ org_id: 'org-host', user_id: ME }]
    });

    const [link] = await linksOf(db, ME, NOW);

    expect(link.access).toBe(LinkAccess.Open);
  });

  it('caps the list', async () => {
    const rows = Array.from({ length: LINKS_LIMIT + 5 }, (_, index) => session(`m${String(index).padStart(9, '0')}`, { host_user_id: ME }));

    expect(await linksOf(fakeDb({ share_sessions: rows }), ME, NOW)).toHaveLength(LINKS_LIMIT);
  });
});

describe('statusOf', () => {
  const open = { status: 'live' as const, expires_at: new Date(NOW.getTime() + HOUR_MS).toISOString() };
  const seen = (msAgo: number) => new Date(NOW.getTime() - msAgo).toISOString();

  it('is live while the host was seen within the presence window', () => {
    expect(statusOf({ ...open, last_seen_at: seen(PRESENCE_WINDOW_MS - 1) }, NOW)).toBe(LinkStatus.Live);
  });

  it('is offline once the host was not seen for the whole window', () => {
    expect(statusOf({ ...open, last_seen_at: seen(PRESENCE_WINDOW_MS) }, NOW)).toBe(LinkStatus.Offline);
  });

  it('treats a missing last seen as offline', () => {
    expect(statusOf({ ...open, last_seen_at: null }, NOW)).toBe(LinkStatus.Offline);
    expect(statusOf(open, NOW)).toBe(LinkStatus.Offline);
  });

  it('keeps ended and expired above presence', () => {
    expect(statusOf({ ...open, status: 'closed', last_seen_at: seen(0) }, NOW)).toBe(LinkStatus.Ended);
    expect(statusOf({ ...open, expires_at: seen(1), last_seen_at: seen(0) }, NOW)).toBe(LinkStatus.Expired);
  });
});

describe('linksOf and presence', () => {
  it('lists a host that stopped sending heartbeats as offline, still openable', async () => {
    const db = fakeDb({ share_sessions: [session('pppppppppp', { host_user_id: ME, last_seen_at: null })] });

    const [link] = await linksOf(db, ME, NOW);

    expect(link).toMatchObject({ status: LinkStatus.Offline, access: LinkAccess.Open });
  });

  it('ranks live, then offline, then the rest', async () => {
    const db = fakeDb({
      share_sessions: [
        session('qqqqqqqqqq', { host_user_id: ME, status: 'closed', started_at: '2026-12-03T11:59:00Z' }),
        session('rrrrrrrrrr', { host_user_id: ME, last_seen_at: null, started_at: '2026-12-03T11:00:00Z' }),
        session('ssssssssss', { host_user_id: ME, started_at: '2026-12-01T09:00:00Z' })
      ]
    });

    const ids = (await linksOf(db, ME, NOW)).map((link) => link.id);

    expect(ids).toEqual(['ssssssssss', 'rrrrrrrrrr', 'qqqqqqqqqq']);
  });
});
