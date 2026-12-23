import type { SupabaseClient } from '@supabase/supabase-js';
import { successorOf } from '$lib/server/cloud/successor';
import type { RelayKey } from '$lib/server/cloud/token';
import { visit, VisitKind, type Visit } from '$lib/server/cloud/visit';

type Input = { sid: string; userId: string; secret: RelayKey; now: Date };

const enter = (db: SupabaseClient, { sid, userId, secret, now }: Input): Promise<Visit> => visit(db, { sid, userId, next: null, secret, now, tickets: true });

export async function shareLink(db: SupabaseClient, input: Input): Promise<Visit> {
  const first = await enter(db, input);
  if (first.kind !== VisitKind.Ended) {
    return first;
  }

  const successor = await successorOf(db, input.sid, input.now);

  return successor ? enter(db, { ...input, sid: successor }) : first;
}
