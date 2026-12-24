import type { SupabaseClient } from '@supabase/supabase-js';
import { firstAnswering, hostIsGone } from '$lib/server/cloud/hosted';
import { successorOf } from '$lib/server/cloud/successor';
import type { RelayKey } from '$lib/server/cloud/token';
import { visit, VisitKind, type Visit } from '$lib/server/cloud/visit';

type Input = { sid: string; userId: string; secret: RelayKey; now: Date; hostOffline?: boolean };

const enter = (db: SupabaseClient, { sid, userId, secret, now, hostOffline }: Input): Promise<Visit> => visit(db, { sid, userId, next: null, secret, now, tickets: true, hostOffline });

export async function shareLink(db: SupabaseClient, input: Input): Promise<Visit> {
  const first = await enter(db, input);
  if (first.kind === VisitKind.Enter && (await hostIsGone(input.secret, input.sid))) {
    return enter(db, { ...input, hostOffline: true });
  }
  if (first.kind !== VisitKind.Ended) {
    return first;
  }

  const successor = await successorOf(db, input.sid, input.now, firstAnswering(input.secret));

  return successor ? enter(db, { ...input, sid: successor }) : first;
}
