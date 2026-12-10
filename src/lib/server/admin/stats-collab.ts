import { firstDayCounts, seriesOf, type DayCount, type Entity, type GrowthPoint } from './stats-growth';
import type { StatsRange } from './stats-range';
import { CollabMetric, CollabSection } from '$lib/admin/collab-metrics';
import { COLLAB_EXCLUSIONS, type Exclusions } from './collab-exclusions';

type Session = { id: string; orgId: string; hostId: string; visitorRole: string; visibility: string; startedAt: string; closedAt: string | null; teamProjectId: string | null };
type Member = { sessionId: string; userId: string; role: string; joinedAt: string };
type Comment = { id: string; sessionId: string; authorId: string; createdAt: string };
type Invite = { orgId: string; email: string; createdAt: string; acceptedAt: string | null; expiresAt: string };
type OrgMember = { orgId: string; userId: string };
type Profile = { id: string; email: string; createdAt: string };

export type CollabRaw = { sessions: Session[]; members: Member[]; comments: Comment[]; invites: Invite[]; orgMembers: OrgMember[]; profiles: Profile[] };
export type CollabSource = { read: () => Promise<CollabRaw> };

export type CollabSeries = { ever: number; inRange: number; series: GrowthPoint[] };
export type CollabFigures = { inviteAcceptance: number | null; invitesPending: number; visitsPerSession: number | null; avgParticipants: number | null; medianMinutes: number | null };
export type NotTracked = { section: CollabSection; label: string; event: string };
export type Collab = { series: Record<CollabMetric, CollabSeries>; figures: CollabFigures; notTracked: readonly NotTracked[] };

type Visit = Member & { session: Session };

const DAY_LENGTH = 10;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const LINK_INVITE_EMAIL = '*';
const EDITOR = 'editor';
const VIEWER = 'viewer';
const LINK_VISIBILITY = 'link';
const ORG_VISIBILITY = 'org';
const PERCENT = 100;

export const NOT_TRACKED: readonly NotTracked[] = [
  { section: CollabSection.Invites, label: 'People who joined through an invite link', event: 'invite_joined with via = link: the link invite is never marked accepted and the joiner is not stored on it' },
  { section: CollabSection.Invites, label: 'Revoked invites', event: 'revoked_at on orgs_invites: a revoked invite is deleted, so the sent counts miss it' },
  { section: CollabSection.Shares, label: 'Surface of a share (extension, npx, desktop)', event: 'surface on share_sessions: usage_events share_start has the editor but no user, so our own tests cannot be removed from it' },
  { section: CollabSection.Visitors, label: 'Guests who opened a shared project without an account', event: 'share_visit written by the relay on every open: session, signed_in, role, a hashed visitor key' },
  { section: CollabSection.Visitors, label: 'Repeat visits and time spent by a visitor', event: 'joined_at is kept once per person and session; share_visit would carry one row per open' },
  { section: CollabSection.Virality, label: 'Guests who later created an account', event: 'share_visit with the hashed visitor key, matched to a profile at sign-up' },
  { section: CollabSection.Virality, label: 'Visitors who later installed Feega', event: 'not measurable: usage_events holds anonymous install ids only. Add a share_ref to the install event, taken from the share page install button' },
  { section: CollabSection.Visitors, label: 'When a visitor was promoted to editor', event: 'role_changed_at on share_members: the role is overwritten, promotions are inferred from an editor in a viewer session' }
];

const dayOf = (at: string) => at.slice(0, DAY_LENGTH);
const ones = (ats: string[]): DayCount[] => ats.map((at) => ({ day: dayOf(at), count: 1 }));
const emailOf = (invite: Invite) => invite.email.toLowerCase();
const isLinkInvite = (invite: Invite) => invite.email === LINK_INVITE_EMAIL;
const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;

export function withoutExcluded(raw: CollabRaw, exclusions: Exclusions): CollabRaw {
  const emails = new Set(exclusions.emails.map((email) => email.toLowerCase()));
  const orgs = new Set(exclusions.orgIds);
  const users = new Set(raw.profiles.filter((profile) => emails.has(profile.email.toLowerCase())).map((profile) => profile.id));

  const sessions = raw.sessions.filter((session) => !orgs.has(session.orgId) && !users.has(session.hostId));
  const kept = new Set(sessions.map((session) => session.id));

  return {
    sessions,
    members: raw.members.filter((member) => kept.has(member.sessionId) && !users.has(member.userId)),
    comments: raw.comments.filter((comment) => kept.has(comment.sessionId) && !users.has(comment.authorId)),
    invites: raw.invites.filter((invite) => !orgs.has(invite.orgId)),
    orgMembers: raw.orgMembers.filter((member) => !orgs.has(member.orgId) && !users.has(member.userId)),
    profiles: raw.profiles.filter((profile) => !users.has(profile.id))
  };
}

function visitsOf(raw: CollabRaw): Visit[] {
  const sessions = new Map(raw.sessions.map((session) => [session.id, session]));

  return raw.members.flatMap((member) => {
    const session = sessions.get(member.sessionId);

    return session && session.hostId !== member.userId ? [{ ...member, session }] : [];
  });
}

function activeInvites(raw: CollabRaw, accepted: Invite[]) {
  const ids = new Map(raw.profiles.map((profile) => [profile.email.toLowerCase(), profile.id]));
  const members = new Set(raw.orgMembers.map((member) => `${member.orgId}:${member.userId}`));

  return accepted.filter((invite) => members.has(`${invite.orgId}:${ids.get(emailOf(invite))}`));
}

function signedUpToJoin(raw: CollabRaw, visits: Visit[]) {
  const created = new Map(raw.profiles.map((profile) => [profile.id, Date.parse(profile.createdAt)]));

  return visits.filter((visit) => {
    const wait = Date.parse(visit.joinedAt) - (created.get(visit.userId) ?? -Infinity);

    return wait >= 0 && wait <= MS_PER_DAY;
  });
}

function seriesTable(raw: CollabRaw): Record<CollabMetric, DayCount[]> {
  const visits = visitsOf(raw);
  const emailInvites = raw.invites.filter((invite) => !isLinkInvite(invite));
  const accepted = emailInvites.filter((invite) => invite.acceptedAt !== null);
  const startedBy = (predicate: (session: Session) => boolean) => ones(raw.sessions.filter(predicate).map((session) => session.startedAt));
  const hosted = new Set(visits.map((visit) => visit.sessionId));
  const joinedBy = (predicate: (visit: Visit) => boolean) => ones(visits.filter(predicate).map((visit) => visit.joinedAt));

  return {
    [CollabMetric.InvitesEmail]: ones(emailInvites.map((invite) => invite.createdAt)),
    [CollabMetric.InvitesLink]: ones(raw.invites.filter(isLinkInvite).map((invite) => invite.createdAt)),
    [CollabMetric.InvitesAccepted]: ones(accepted.map((invite) => invite.acceptedAt as string)),
    [CollabMetric.InvitesActive]: ones(activeInvites(raw, accepted).map((invite) => invite.acceptedAt as string)),
    [CollabMetric.Shares]: startedBy(() => true),
    [CollabMetric.SharesLink]: startedBy((session) => session.visibility === LINK_VISIBILITY),
    [CollabMetric.SharesOrg]: startedBy((session) => session.visibility === ORG_VISIBILITY),
    [CollabMetric.SharesCloud]: startedBy((session) => session.teamProjectId !== null),
    [CollabMetric.SharesEditor]: startedBy((session) => session.teamProjectId === null),
    [CollabMetric.Visitors]: firstDayCounts(visits.map((visit): Entity => ({ key: visit.userId, at: visit.joinedAt }))),
    [CollabMetric.VisitsViewer]: joinedBy((visit) => visit.role === VIEWER),
    [CollabMetric.VisitsEditor]: joinedBy((visit) => visit.role === EDITOR),
    [CollabMetric.Promotions]: joinedBy((visit) => visit.role === EDITOR && visit.session.visitorRole === VIEWER),
    [CollabMetric.Collaborations]: startedBy((session) => hosted.has(session.id)),
    [CollabMetric.SignedUpToJoin]: firstDayCounts(signedUpToJoin(raw, visits).map((visit): Entity => ({ key: visit.userId, at: visit.joinedAt }))),
    [CollabMetric.Comments]: ones(raw.comments.map((comment) => comment.createdAt))
  };
}

function median(values: number[]) {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function figuresOf(raw: CollabRaw, range: StatsRange, now: Date): CollabFigures {
  const inRange = (at: string) => dayOf(at) >= range.from && dayOf(at) <= range.to;
  const visits = visitsOf(raw);
  const emailInvites = raw.invites.filter((invite) => !isLinkInvite(invite));
  const sent = emailInvites.filter((invite) => inRange(invite.createdAt));
  const visitsBySession = Map.groupBy(visits, (visit) => visit.sessionId);
  const collaborative = raw.sessions.filter((session) => inRange(session.startedAt) && visitsBySession.has(session.id));
  const joins = collaborative.reduce((sum, session) => sum + (visitsBySession.get(session.id)?.length ?? 0), 0);
  const people = collaborative.reduce((sum, session) => sum + 1 + new Set(visitsBySession.get(session.id)?.map((visit) => visit.userId)).size, 0);
  const minutes = collaborative.filter((session) => session.closedAt !== null).map((session) => (Date.parse(session.closedAt as string) - Date.parse(session.startedAt)) / MS_PER_MINUTE);
  const middle = median(minutes);

  return {
    inviteAcceptance: sent.length === 0 ? null : Math.round((PERCENT * sent.filter((invite) => invite.acceptedAt !== null).length) / sent.length),
    invitesPending: emailInvites.filter((invite) => invite.acceptedAt === null && Date.parse(invite.expiresAt) > now.getTime()).length,
    visitsPerSession: collaborative.length === 0 ? null : round(joins / collaborative.length, 1),
    avgParticipants: collaborative.length === 0 ? null : round(people / collaborative.length, 1),
    medianMinutes: middle === null ? null : Math.round(middle)
  };
}

export function collabOf(raw: CollabRaw, range: StatsRange, now: Date): Collab {
  const table = seriesTable(raw);
  const series = Object.fromEntries(
    Object.entries(table).map(([metric, counts]) => {
      const points = seriesOf(counts, range);

      return [metric, { ever: counts.reduce((sum, row) => sum + row.count, 0), inRange: points.reduce((sum, point) => sum + point.count, 0), series: points }];
    })
  ) as Record<CollabMetric, CollabSeries>;

  return { series, figures: figuresOf(raw, range, now), notTracked: NOT_TRACKED };
}

export async function loadCollab(source: CollabSource, range: StatsRange, now: Date, exclusions: Exclusions = COLLAB_EXCLUSIONS): Promise<Collab | null> {
  try {
    return collabOf(withoutExcluded(await source.read(), exclusions), range, now);
  } catch (error) {
    console.error('admin stats: collaboration failed', error);
    return null;
  }
}
