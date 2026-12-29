import type { VisitorRole } from '../../../../packages/share-protocol/src/frame';
import { returnPathOf } from '$lib/return-path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isEnded } from '$lib/cloud/links';
import { randomUUID } from 'node:crypto';
import { GUEST_NAME, GUEST_PREFIX } from './guest';
import { visitorAuthUrl } from './hosts';
import { listComments, type Comment } from './comments';
import { listRevisions, ReviewStatus, type Revision } from './revisions';
import { isSid } from './sid';
import { isOrgMember, joinSession, mayOpen, peopleOf, roleIn, sessionById, SESSION_MAX_MS, Visibility, type SessionRow } from './sessions';
import { Audience, signToken, type RelayKey, type TokenClaims } from './token';

export enum VisitKind {
  NotFound = 'not_found',
  Removed = 'removed',
  OrgOnly = 'org_only',
  SignInRequired = 'sign_in_required',
  Enter = 'enter',
  Ended = 'ended'
}

export type Ended = {
  projectName: string;
  endedAt: string;
  snapshot: boolean;
  comments: Comment[];
  revisions: Revision[];
  status: ReviewStatus;
  mayDecide: boolean;
  hostOffline: boolean;
};

export type Visit =
  | { kind: VisitKind.NotFound }
  | { kind: VisitKind.Removed }
  | { kind: VisitKind.OrgOnly }
  | { kind: VisitKind.Enter; url: string; role: VisitorRole }
  | { kind: VisitKind.Ended; ended: Ended };

export type GuestVisit = Visit | { kind: VisitKind.SignInRequired };

const MS_PER_SECOND = 1000;
const TICKET_TTL_S = 60;

function asTicket(claims: TokenClaims, now: Date, tickets: boolean | undefined): TokenClaims {
  return tickets ? { ...claims, aud: Audience.Auth, sx: claims.exp, exp: Math.floor(now.getTime() / MS_PER_SECOND) + TICKET_TTL_S } : claims;
}
const DEFAULT_NEXT = '/';

export const safeVisitorPath = (value: string | null): string => returnPathOf(value) ?? DEFAULT_NEXT;

async function endedOf(db: SupabaseClient, session: SessionRow, input: { comments: Comment[]; mayDecide: boolean; hostOffline: boolean; now: Date }): Promise<Ended> {
  const revisions = await listRevisions(db, session.id);

  return {
    projectName: session.project_name,
    endedAt: session.closed_at ?? (input.hostOffline ? input.now.toISOString() : session.expires_at),
    snapshot: Boolean(session.snapshot_path),
    comments: input.comments,
    revisions,
    status: revisions.at(-1)?.status ?? ReviewStatus.Open,
    mayDecide: input.mayDecide,
    hostOffline: input.hostOffline
  };
}

export async function visit(
  db: SupabaseClient,
  input: { sid: string; userId: string; next: string | null; secret: RelayKey; now: Date; hostOffline?: boolean; tickets?: boolean }
): Promise<Visit> {
  const session = isSid(input.sid) ? await sessionById(db, input.sid) : null;
  if (!session) {
    return { kind: VisitKind.NotFound };
  }

  if (!(await mayOpen(db, session, input.userId))) {
    return { kind: VisitKind.OrgOnly };
  }

  const role = await roleIn(db, session, input.userId);
  if (!role) {
    return { kind: VisitKind.Removed };
  }

  const hostOffline = !isEnded(session, input.now) && input.hostOffline === true;

  if (isEnded(session, input.now) || hostOffline) {
    const team = role === 'host' || (await isOrgMember(db, session.org_id, input.userId));
    const comments = (await listComments(db, session.id, false)).filter((comment) => team || comment.authorId === input.userId);

    return { kind: VisitKind.Ended, ended: await endedOf(db, session, { comments, mayDecide: input.userId !== session.host_user_id, hostOffline, now: input.now }) };
  }

  if (role !== 'host') {
    await joinSession(db, session, input.userId, role);
  }

  const visitorRole = role === 'host' ? 'editor' : role;
  const expiry = Math.min(input.now.getTime() + SESSION_MAX_MS, new Date(session.expires_at).getTime());
  const person = (await peopleOf(db, [input.userId])).get(input.userId);
  const guest = role !== 'host' && !(await isOrgMember(db, session.org_id, input.userId));
  const claims = { sid: session.id, role: visitorRole, sub: input.userId, org: session.org_id, exp: Math.floor(expiry / MS_PER_SECOND), name: person?.name, ...(person?.avatar && { avatar: person.avatar }), ...(guest && { guest: true as const }) };
  const token = await signToken(asTicket(claims, input.now, input.tickets), input.secret);

  return { kind: VisitKind.Enter, url: visitorAuthUrl(session.id, token, safeVisitorPath(input.next)), role: visitorRole };
}

export async function visitAsGuest(db: SupabaseClient, input: { sid: string; next: string | null; secret: RelayKey; now: Date; tickets?: boolean }): Promise<GuestVisit> {
  const session = isSid(input.sid) ? await sessionById(db, input.sid) : null;
  if (!session) {
    return { kind: VisitKind.NotFound };
  }
  if (session.visibility !== Visibility.Link) {
    return { kind: VisitKind.SignInRequired };
  }
  if (isEnded(session, input.now)) {
    return { kind: VisitKind.Ended, ended: await endedOf(db, session, { comments: [], mayDecide: false, hostOffline: false, now: input.now }) };
  }

  const expiry = Math.min(input.now.getTime() + SESSION_MAX_MS, new Date(session.expires_at).getTime());
  const claims = { sid: session.id, role: 'viewer' as const, sub: `${GUEST_PREFIX}${randomUUID()}`, org: session.org_id, exp: Math.floor(expiry / MS_PER_SECOND), name: GUEST_NAME, guest: true as const };

  return { kind: VisitKind.Enter, url: visitorAuthUrl(session.id, await signToken(asTicket(claims, input.now, input.tickets), input.secret), safeVisitorPath(input.next)), role: claims.role };
}
