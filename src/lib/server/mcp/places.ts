import { isFresh } from '$lib/cloud/links';
import { Surface, type Place } from './ports';

export type SessionRow = { id: string; last_seen_at: string | null };

export type PresenceRow = { surface: string; last_seen_at: string | null };

type Rows = { sessions: SessionRow[]; presence: PresenceRow[] };

const BROWSER_SURFACE = 'cloud';

const newest = (a: Place, b: Place) => b.seenAt.localeCompare(a.seenAt);

export function placesOf({ sessions, presence }: Rows, now: Date): Place[] {
  const relay = sessions.filter((row) => isFresh(row.last_seen_at, now)).map((row): Place => ({ surface: Surface.Relay, seenAt: row.last_seen_at as string, session: row.id }));
  const browsers = presence.filter((row) => row.surface === BROWSER_SURFACE && isFresh(row.last_seen_at, now)).map((row) => row.last_seen_at as string);
  const cloud = browsers.length ? [{ surface: Surface.Cloud, seenAt: browsers.sort().at(-1) as string, session: null }] : [];

  return [...relay, ...cloud].sort(newest);
}
