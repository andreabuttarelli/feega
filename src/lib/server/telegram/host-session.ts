import type { SupabaseClient } from '@supabase/supabase-js';
import { connect, HostClient, targetOf, type Fetch, type OpenSocket } from '../../../../packages/host-client/src';
import { orgRoleOf } from '../cloud/access';
import { attachTo } from '../cloud/host-attach';
import { admit, Admission } from '../cloud/host-access';
import { memberOf, type HostRow } from '../cloud/host-registry';
import { ONLINE_WINDOW_MS } from '../cloud/machines';
import type { VisitorRole } from '../cloud/sessions';
import type { Link } from './links';

export class HostOffline extends Error {}

export type Opened = { client: HostClient; hostId: string };

export interface HostOpener {
  open(link: Link): Promise<Opened>;
}

export type Wiring = { db: () => SupabaseClient; open: OpenSocket; fetcher: Fetch; now: () => Date };

const isOnline = (host: HostRow, now: Date): boolean => host.last_seen_at !== null && now.getTime() - Date.parse(host.last_seen_at) <= ONLINE_WINDOW_MS;

type Seat = { host: HostRow; role: VisitorRole };

const preferred = (hostId: string | undefined) => (a: Seat, b: Seat) => Number(b.host.id === hostId) - Number(a.host.id === hostId);

async function reachable(db: SupabaseClient, link: Link, now: Date): Promise<Seat[]> {
  const { data } = await db.from('hosts').select('*').eq('org_id', link.orgId).is('revoked_at', null);
  const orgRole = await orgRoleOf(db, link.orgId, link.userId);
  const seats: Seat[] = [];

  for (const host of (data ?? []) as HostRow[]) {
    const verdict = admit({ host, userId: link.userId, orgRole, member: await memberOf(db, host.id, link.userId) });
    if (verdict.admission === Admission.Admitted && isOnline(host, now)) {
      seats.push({ host, role: verdict.role });
    }
  }

  return seats.sort(preferred(link.state.host));
}

async function attach(wiring: Wiring, db: SupabaseClient, link: Link, { host, role }: Seat): Promise<Opened | null> {
  try {
    const attached = await attachTo(db, host, link.userId, role);
    if (!attached) {
      return null;
    }

    const socket = await connect(await targetOf(attached.url, wiring.fetcher), wiring.open);

    return { client: new HostClient(socket), hostId: host.id };
  } catch {
    return null;
  }
}

export const hostOpener = (wiring: Wiring): HostOpener => ({
  async open(link) {
    const db = wiring.db();

    for (const seat of await reachable(db, link, wiring.now())) {
      const opened = await attach(wiring, db, link, seat);
      if (opened) {
        return opened;
      }
    }

    throw new HostOffline();
  }
});
