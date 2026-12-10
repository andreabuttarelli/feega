import { describe, expect, it } from 'vitest';
import { CollabMetric } from '$lib/admin/collab-metrics';
import { collabOf, loadCollab, withoutExcluded, type CollabRaw, type CollabSource } from './stats-collab';

const RANGE = { preset: '7d', from: '2026-12-01', to: '2026-12-05' } as const;
const NOW = new Date('2026-12-05T18:00:00Z');
const EXCLUSIONS = { orgIds: ['org-test'], emails: ['test@dazero.co'] };

const at = (day: string, time = '12:00:00') => `${day}T${time}+00:00`;
const empty = (): CollabRaw => ({ sessions: [], members: [], comments: [], invites: [], orgMembers: [], profiles: [] });
const raw = (parts: Partial<CollabRaw>): CollabRaw => ({ ...empty(), ...parts });

const session = (id: string, extra: Partial<CollabRaw['sessions'][number]> = {}) => ({
  id,
  orgId: 'org-a',
  hostId: 'host',
  visitorRole: 'viewer',
  visibility: 'link',
  startedAt: at('2026-12-03'),
  closedAt: null,
  teamProjectId: null,
  ...extra
});

const member = (sessionId: string, userId: string, extra: Partial<CollabRaw['members'][number]> = {}) => ({ sessionId, userId, role: 'viewer', joinedAt: at('2026-12-03', '12:05:00'), ...extra });

const invite = (email: string, extra: Partial<CollabRaw['invites'][number]> = {}) => ({ orgId: 'org-a', email, createdAt: at('2026-12-02'), acceptedAt: null, expiresAt: at('2026-12-20'), ...extra });

const day = (collab: ReturnType<typeof collabOf>, metric: CollabMetric, date: string) => collab.series[metric].series.find((point) => point.day === date)?.count;

describe('exclusions', () => {
  it('drops everything from the test org and from the test account', () => {
    const kept = withoutExcluded(
      raw({
        profiles: [
          { id: 'tu', email: 'Test@Dazero.co', createdAt: at('2026-11-01') },
          { id: 'host', email: 'a@x.com', createdAt: at('2026-11-01') }
        ],
        sessions: [session('ok'), session('in-test-org', { orgId: 'org-test' }), session('by-test-user', { hostId: 'tu' })],
        members: [member('ok', 'v1'), member('ok', 'tu'), member('in-test-org', 'v2'), member('by-test-user', 'v3')],
        comments: [
          { id: 'c1', sessionId: 'ok', authorId: 'v1', createdAt: at('2026-12-03') },
          { id: 'c2', sessionId: 'ok', authorId: 'tu', createdAt: at('2026-12-03') },
          { id: 'c3', sessionId: 'in-test-org', authorId: 'v2', createdAt: at('2026-12-03') }
        ],
        invites: [invite('b@x.com'), invite('c@x.com', { orgId: 'org-test' })],
        orgMembers: [
          { orgId: 'org-a', userId: 'v1' },
          { orgId: 'org-a', userId: 'tu' }
        ]
      }),
      EXCLUSIONS
    );

    expect(kept.sessions.map((s) => s.id)).toEqual(['ok']);
    expect(kept.members.map((m) => m.userId)).toEqual(['v1']);
    expect(kept.comments.map((c) => c.id)).toEqual(['c1']);
    expect(kept.invites.map((i) => i.email)).toEqual(['b@x.com']);
    expect(kept.orgMembers.map((m) => m.userId)).toEqual(['v1']);
    expect(kept.profiles.map((p) => p.id)).toEqual(['host']);
  });
});

describe('invites', () => {
  const data = raw({
    invites: [
      invite('a@x.com'),
      invite('b@x.com', { acceptedAt: at('2026-12-04') }),
      invite('old@x.com', { createdAt: at('2026-11-01'), expiresAt: at('2026-11-08') }),
      invite('*', { createdAt: at('2026-12-02'), expiresAt: at('2027-12-02') }),
      invite('*', { createdAt: at('2026-12-04'), expiresAt: at('2027-12-04') })
    ]
  });

  it('counts email invites and link invites on their own series', () => {
    const collab = collabOf(data, RANGE, NOW);

    expect(day(collab, CollabMetric.InvitesEmail, '2026-12-02')).toBe(2);
    expect(day(collab, CollabMetric.InvitesLink, '2026-12-02')).toBe(1);
    expect(day(collab, CollabMetric.InvitesLink, '2026-12-04')).toBe(1);
    expect(collab.series[CollabMetric.InvitesEmail].ever).toBe(3);
  });

  it('counts accepted on the day of acceptance', () => {
    const collab = collabOf(data, RANGE, NOW);

    expect(day(collab, CollabMetric.InvitesAccepted, '2026-12-04')).toBe(1);
  });

  it('computes acceptance for invites sent in range, and pending ones right now', () => {
    const { figures } = collabOf(data, RANGE, NOW);

    expect(figures.inviteAcceptance).toBe(50);
    expect(figures.invitesPending).toBe(1);
  });

  it('has no acceptance rate without invites', () => {
    expect(collabOf(empty(), RANGE, NOW).figures.inviteAcceptance).toBeNull();
  });

  it('counts an accepted invitee who is still a member of the team as an active member', () => {
    const collab = collabOf(
      raw({
        invites: [invite('b@x.com', { acceptedAt: at('2026-12-04') }), invite('gone@x.com', { acceptedAt: at('2026-12-04') })],
        profiles: [
          { id: 'u-b', email: 'B@x.com', createdAt: at('2026-11-01') },
          { id: 'u-gone', email: 'gone@x.com', createdAt: at('2026-11-01') }
        ],
        orgMembers: [{ orgId: 'org-a', userId: 'u-b' }]
      }),
      RANGE,
      NOW
    );

    expect(collab.series[CollabMetric.InvitesActive].inRange).toBe(1);
  });
});

describe('share links', () => {
  it('splits by visibility and by Cloud against editor sessions', () => {
    const collab = collabOf(
      raw({
        sessions: [session('a'), session('b', { visibility: 'org' }), session('c', { teamProjectId: 'tp' }), session('d', { startedAt: at('2026-12-04') })]
      }),
      RANGE,
      NOW
    );

    expect(day(collab, CollabMetric.Shares, '2026-12-03')).toBe(3);
    expect(day(collab, CollabMetric.Shares, '2026-12-04')).toBe(1);
    expect(collab.series[CollabMetric.SharesLink].inRange).toBe(3);
    expect(collab.series[CollabMetric.SharesOrg].inRange).toBe(1);
    expect(collab.series[CollabMetric.SharesCloud].inRange).toBe(1);
    expect(collab.series[CollabMetric.SharesEditor].inRange).toBe(3);
  });
});

describe('visitors', () => {
  const data = raw({
    sessions: [session('s1'), session('s2'), session('s3', { visitorRole: 'editor' })],
    members: [
      member('s1', 'v1'),
      member('s2', 'v1', { joinedAt: at('2026-12-04') }),
      member('s1', 'v2', { role: 'editor' }),
      member('s3', 'v3', { role: 'editor', joinedAt: at('2026-12-04') }),
      member('s1', 'host')
    ]
  });

  it('counts each visitor once, on the day of the first join, never the host', () => {
    const collab = collabOf(data, RANGE, NOW);

    expect(day(collab, CollabMetric.Visitors, '2026-12-03')).toBe(2);
    expect(day(collab, CollabMetric.Visitors, '2026-12-04')).toBe(1);
    expect(collab.series[CollabMetric.Visitors].inRange).toBe(3);
  });

  it('splits viewers from editors', () => {
    const collab = collabOf(data, RANGE, NOW);

    expect(collab.series[CollabMetric.VisitsViewer].inRange).toBe(2);
    expect(collab.series[CollabMetric.VisitsEditor].inRange).toBe(2);
  });

  it('counts a promotion only when an editor joined a session opened for viewers', () => {
    expect(collabOf(data, RANGE, NOW).series[CollabMetric.Promotions].inRange).toBe(1);
  });

  it('averages visits per shared session that had a visitor', () => {
    expect(collabOf(data, RANGE, NOW).figures.visitsPerSession).toBe(1.3);
  });
});

describe('collaboration', () => {
  const data = raw({
    sessions: [
      session('solo'),
      session('pair', { closedAt: at('2026-12-03', '12:40:00'), startedAt: at('2026-12-03', '12:00:00') }),
      session('trio', { startedAt: at('2026-12-04', '09:00:00'), closedAt: at('2026-12-04', '10:30:00') }),
      session('open', { startedAt: at('2026-12-04', '09:00:00') })
    ],
    members: [member('pair', 'v1'), member('trio', 'v1'), member('trio', 'v2'), member('open', 'v1'), member('solo', 'host')]
  });

  it('counts sessions where someone other than the host joined, on the start day', () => {
    const collab = collabOf(data, RANGE, NOW);

    expect(day(collab, CollabMetric.Collaborations, '2026-12-03')).toBe(1);
    expect(day(collab, CollabMetric.Collaborations, '2026-12-04')).toBe(2);
  });

  it('averages the people in those sessions, host included', () => {
    expect(collabOf(data, RANGE, NOW).figures.avgParticipants).toBe(2.3);
  });

  it('takes the median length of the closed ones, in minutes', () => {
    expect(collabOf(data, RANGE, NOW).figures.medianMinutes).toBe(65);
  });

  it('has no figures without collaboration', () => {
    const { figures } = collabOf(raw({ sessions: [session('solo')] }), RANGE, NOW);

    expect(figures.avgParticipants).toBeNull();
    expect(figures.medianMinutes).toBeNull();
    expect(figures.visitsPerSession).toBeNull();
  });
});

describe('virality and comments', () => {
  it('counts visitors whose account was made within a day before they joined', () => {
    const collab = collabOf(
      raw({
        sessions: [session('s1')],
        members: [member('s1', 'new'), member('s1', 'old')],
        profiles: [
          { id: 'new', email: 'n@x.com', createdAt: at('2026-12-03', '09:00:00') },
          { id: 'old', email: 'o@x.com', createdAt: at('2026-10-01') }
        ]
      }),
      RANGE,
      NOW
    );

    expect(collab.series[CollabMetric.SignedUpToJoin].inRange).toBe(1);
  });

  it('counts comments per day', () => {
    const collab = collabOf(
      raw({
        comments: [
          { id: 'c1', sessionId: 's1', authorId: 'v1', createdAt: at('2026-12-03') },
          { id: 'c2', sessionId: 's1', authorId: 'v1', createdAt: at('2026-12-03') }
        ]
      }),
      RANGE,
      NOW
    );

    expect(day(collab, CollabMetric.Comments, '2026-12-03')).toBe(2);
  });
});

describe('loadCollab', () => {
  it('reads through the port and applies the exclusions', async () => {
    const source: CollabSource = { read: async () => raw({ sessions: [session('a'), session('b', { orgId: 'org-test' })] }) };
    const collab = await loadCollab(source, RANGE, NOW, EXCLUSIONS);

    expect(collab?.series[CollabMetric.Shares].inRange).toBe(1);
  });

  it('gives null when the source fails', async () => {
    const source: CollabSource = {
      read: async () => {
        throw new Error('down');
      }
    };

    expect(await loadCollab(source, RANGE, NOW, EXCLUSIONS)).toBeNull();
  });
});
