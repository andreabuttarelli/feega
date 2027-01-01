import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { verifyToken, TokenCheck } from '$lib/server/cloud/token';
import { sharesDb } from './shares-db';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const MINUTE = 60_000;
const ORG = 'org-1';
const PROJECT = 'proj-1';
const SECRET = 'relay-secret';

const session = (over: Record<string, unknown> = {}) => ({
  id: 'sid1',
  org_id: ORG,
  project_id: 'legacy',
  team_project_id: PROJECT,
  host_user_id: 'ada',
  project_name: 'shop',
  visitor_role: 'editor',
  visibility: 'org',
  status: 'live',
  started_at: new Date(NOW - 10 * MINUTE).toISOString(),
  closed_at: null,
  expires_at: new Date(NOW + 3_600_000).toISOString(),
  snapshot_path: null,
  last_seen_at: new Date(NOW - 20_000).toISOString(),
  ...over
});

const setup = (rows: Record<string, unknown>[] = [], members: Record<string, unknown>[] = []) => {
  const db = fakeDb({ share_sessions: rows, share_members: members, cloud_projects: [] }, { unique: { cloud_projects: ['org_id', 'name'] } });

  return { db, shares: sharesDb(db, SECRET, async () => undefined) };
};

const relayAnswers = (statusOf: (sid: string) => number) => vi.stubGlobal('fetch', async (url: string) => new Response(null, { status: statusOf(url) }));

afterEach(() => vi.unstubAllGlobals());

describe('the share sessions of a project', () => {
  it('finds the live one that answers, whoever hosts it', async () => {
    relayAnswers(() => 200);
    const { shares } = setup([session()]);

    expect(await shares.hosting(PROJECT, NOW, null)).toBe('sid1');
  });

  it('passes over one whose host is gone, even seen a moment ago, for one that answers', async () => {
    relayAnswers((url) => (url.includes('gone') ? 503 : 200));
    const { shares } = setup([session({ id: 'gone' }), session({ id: 'laptop' })]);

    expect(await shares.hosting(PROJECT, NOW, null)).toBe('laptop');
  });

  it('finds none when no relay answers in time', async () => {
    vi.stubGlobal('fetch', async () => Promise.reject(new Error('timed out')));
    const { shares } = setup([session()]);

    expect(await shares.hosting(PROJECT, NOW, null)).toBeNull();
  });

  it('never leads anyone to a project running on the machine of one person', async () => {
    relayAnswers(() => 200);
    const { db } = setup([session({ id: 'personal' }), session({ id: 'laptop' })]);
    const only = setup([session({ id: 'personal' })]);
    const hidden = async () => ['personal'];

    expect(await sharesDb(db, SECRET, async () => undefined, hidden).hosting(PROJECT, NOW, null)).toBe('laptop');
    expect(await sharesDb(only.db, SECRET, async () => undefined, hidden).hosting(PROJECT, NOW, null)).toBeNull();
  });

  it('leaves out the share of the machine that is asking', async () => {
    relayAnswers(() => 200);
    const { shares } = setup([session()]);

    expect(await shares.hosting(PROJECT, NOW, 'sid1')).toBeNull();
  });

  it('ignores a session that went quiet, is closed, expired, or belongs to another project', async () => {
    relayAnswers(() => 200);
    const { shares } = setup([
      session({ id: 'quiet', last_seen_at: new Date(NOW - 10 * MINUTE).toISOString() }),
      session({ id: 'closed', status: 'closed' }),
      session({ id: 'expired', expires_at: new Date(NOW - 1).toISOString() }),
      session({ id: 'other', team_project_id: 'proj-2' })
    ]);

    expect(await shares.hosting(PROJECT, NOW, null)).toBeNull();
  });

  it('keeps last_seen_at fresh on the server side, which the sandbox cannot do', async () => {
    const { shares, db } = setup([session({ last_seen_at: null })]);

    await shares.touch('sid1', NOW);

    expect(db.tables.share_sessions[0].last_seen_at).toBe(new Date(NOW).toISOString());
  });

  it('describes a session by id with its visitor url and expiry', async () => {
    const { shares } = setup([session()]);

    expect(await shares.session('sid1')).toEqual({ sid: 'sid1', url: expect.stringContaining('sid1'), expiresAtMs: NOW + 3_600_000, ended: false, own: false });
    expect(await shares.session('nope')).toBeNull();
  });

  it('says a closed session has ended', async () => {
    const { shares } = setup([session({ status: 'closed' })]);

    expect(await shares.session('sid1')).toMatchObject({ ended: true });
  });

  it('starts one for the org with editor visitors, so members join as editors', async () => {
    const { shares, db } = setup();

    const started = await shares.start({ orgId: ORG, hostId: 'ada', projectName: 'shop', projectId: PROJECT }, NOW);

    expect(db.tables.share_sessions[0]).toMatchObject({ id: started.sid, org_id: ORG, host_user_id: 'ada', visitor_role: 'editor', visibility: 'org', team_project_id: PROJECT });
  });

  it('signs a host token for that session and no other, ending when told', async () => {
    const { shares } = setup();

    const token = await shares.hostToken({ sid: 'sid1', orgId: ORG, hostId: 'ada', expMs: NOW + 3_600_000 });

    const verdict = await verifyToken(token, SECRET, NOW);
    expect(verdict.check).toBe(TokenCheck.Valid);
    expect(verdict).toMatchObject({ claims: { sid: 'sid1', role: 'host', sub: 'ada', org: ORG, exp: Math.floor((NOW + 3_600_000) / 1000) } });
  });

  it('counts the people in a session other than the user asking', async () => {
    const member = (user_id: string, over: Record<string, unknown> = {}) => ({ session_id: 'sid1', user_id, role: 'editor', removed_at: null, ...over });
    const { shares } = setup([session()], [member('ada'), member('bob'), member('eve', { removed_at: new Date(NOW).toISOString() }), member('zed', { session_id: 'other' })]);

    expect(await shares.visitors('sid1', 'ada')).toBe(1);
    expect(await shares.visitors('nope', 'ada')).toBe(0);
  });
});

describe('the shares that never had a host', () => {
  const old = { last_seen_at: null, started_at: new Date(NOW - 11 * MINUTE).toISOString() };

  it('are the ones never seen for 10 minutes whose host is not there now', async () => {
    relayAnswers((url) => (url.includes('hosted') ? 200 : 503));
    const { shares } = setup([session({ ...old, id: 'empty' }), session({ ...old, id: 'hosted' }), session({ ...old, id: 'young', started_at: new Date(NOW - 5 * MINUTE).toISOString() }), session({ ...old, id: 'desktop', team_project_id: null }), session({ id: 'seen' })]);

    expect(await shares.neverHosted!(NOW)).toEqual(['empty']);
  });

  it('leave out one the relay did not answer for', async () => {
    vi.stubGlobal('fetch', async () => Promise.reject(new Error('timed out')));
    const { shares } = setup([session({ ...old })]);

    expect(await shares.neverHosted!(NOW)).toEqual([]);
  });
});

describe('the host token audience and the end of a share', () => {
  it('signs the host token for the host audience, which the relay requires after the legacy cutoff', async () => {
    const { shares } = setup();

    const token = await shares.hostToken({ sid: 'sid1', orgId: ORG, hostId: 'ada', expMs: NOW + 3_600_000 });

    expect(await verifyToken(token, SECRET, NOW)).toMatchObject({ claims: { aud: 'host' } });
  });

  it('closes the share and the relay session when told', async () => {
    const closed: string[] = [];
    const db = fakeDb({ share_sessions: [session()] });
    const shares = sharesDb(db, SECRET, async (row) => void closed.push(row.id));

    await shares.close('sid1', NOW);

    expect(db.tables.share_sessions[0]).toMatchObject({ status: 'closed', closed_at: new Date(NOW).toISOString() });
    expect(closed).toEqual(['sid1']);
  });

  it('still ends the share when the relay is unreachable', async () => {
    const db = fakeDb({ share_sessions: [session()] });
    const shares = sharesDb(db, SECRET, async () => {
      throw new Error('relay down');
    });

    await shares.close('sid1', NOW);

    expect(db.tables.share_sessions[0]).toMatchObject({ status: 'closed' });
  });
});

describe('who may enter the session of a project', () => {
  it('is the team for a project and only its person for a personal space', async () => {
    const { db, shares } = setup();
    db.tables.team_projects = [
      { id: PROJECT, personal_of: null },
      { id: 'mine', personal_of: 'ada' }
    ];
    const open = async (projectId: string) => shares.start({ orgId: ORG, hostId: 'ada', projectName: projectId, projectId }, NOW);
    await open(PROJECT);
    await open('mine');

    expect(db.tables.share_sessions.map((row) => row.visibility)).toEqual(['org', 'own']);
  });

  it('is only its person for a team project living in a personal space', async () => {
    const { db, shares } = setup();
    db.tables.team_projects = [
      { id: PROJECT, personal_of: null },
      { id: 'mine', personal_of: 'ada' }
    ];
    const started = await shares.start({ orgId: ORG, hostId: 'ada', projectName: 'shop', projectId: PROJECT, spaceId: 'mine' }, NOW);

    expect(started.own).toBe(true);
    expect(db.tables.share_sessions[0]).toMatchObject({ visibility: 'own', team_project_id: PROJECT });
  });
});
