import type { LinkKind } from './link-kind';

export const LINK_GONE_MESSAGE = "This link doesn't exist or has ended";

export enum LinkRelation {
  Hosted = 'hosted',
  Opened = 'opened'
}

export enum LinkFilter {
  All = 'all',
  Hosted = 'hosted',
  Opened = 'opened'
}

export enum LinkStatus {
  Live = 'live',
  Offline = 'offline',
  Ended = 'ended',
  Expired = 'expired'
}

export enum LinkAccess {
  Open = 'open',
  Unavailable = 'unavailable'
}

export type LinkVisibility = 'link' | 'org';

export type Link = {
  id: string;
  name: string;
  kind: LinkKind;
  relation: LinkRelation;
  hostName: string | null;
  role: 'host' | 'viewer' | 'editor' | null;
  visibility: LinkVisibility;
  status: LinkStatus;
  access: LinkAccess;
  startedAt: string;
};

export const LINKS_LIMIT = 50;

export const PRESENCE_WINDOW_MS = 3 * 60 * 1000;

type Presence = { status: 'live' | 'closed'; expires_at: string; last_seen_at?: string | null };

export function isFresh(seenAt: string | null | undefined, now: Date): boolean {
  return Boolean(seenAt) && now.getTime() - new Date(seenAt as string).getTime() < PRESENCE_WINDOW_MS;
}

export function statusOf(session: Presence, now: Date): LinkStatus {
  if (session.status === 'closed') {
    return LinkStatus.Ended;
  }
  if (new Date(session.expires_at).getTime() <= now.getTime()) {
    return LinkStatus.Expired;
  }

  return isFresh(session.last_seen_at, now) ? LinkStatus.Live : LinkStatus.Offline;
}

export function isEnded(session: Presence, now: Date): boolean {
  const status = statusOf(session, now);

  return status === LinkStatus.Ended || status === LinkStatus.Expired;
}

export function isOpenable(link: Pick<Link, 'status' | 'access'>): boolean {
  return isRunning(link) && link.access === LinkAccess.Open;
}

export function isRunning(link: Pick<Link, 'status'>): boolean {
  return link.status === LinkStatus.Live || link.status === LinkStatus.Offline;
}

export function matches(link: Pick<Link, 'relation'>, filter: LinkFilter): boolean {
  return filter === LinkFilter.All || (link.relation as string) === (filter as string);
}

export function sharePathOf(id: string): string {
  return `/s/${id}`;
}
