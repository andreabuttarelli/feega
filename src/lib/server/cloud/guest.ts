import type { SupabaseClient } from '@supabase/supabase-js';
import { isSid } from './sid';
import { sessionById, Visibility } from './sessions';

export const GUEST_PREFIX = 'guest:';

export const GUEST_NAME = 'Guest';

export const GUEST_PARAM = 'guest';

const SESSION_PATH = /^\/s\/([a-z0-9]+)(\?.*)?$/;

export async function guestHrefOf(db: SupabaseClient, returnPath: string | null): Promise<string | null> {
  const [, sid, query] = returnPath?.match(SESSION_PATH) ?? [];
  const session = sid && isSid(sid) ? await sessionById(db, sid) : null;
  if (!session || session.visibility !== Visibility.Link) {
    return null;
  }

  const params = new URLSearchParams(query ?? '');
  params.set(GUEST_PARAM, '1');

  return `/s/${sid}?${params}`;
}
