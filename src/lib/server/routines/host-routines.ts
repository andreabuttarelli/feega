import { randomBytes } from 'node:crypto';
import { json } from '@sveltejs/kit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { HostAction, verifyProof } from '../../../../packages/share-protocol/src/host-proof';
import { Http, reject } from '../cloud/access';
import type { HostRow } from '../cloud/host-registry';
import { isSid } from '../cloud/sid';
import { secretFor } from './hook-signature';

const ROUTINE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const HOOK_ID_BYTES = 16;
const HOOK_PATH = '/api/v1/routines/hook/';
const CLAIM_LIMIT = 50;
const KEEP_DELIVERED_MS = 30 * 24 * 3600_000;

type Clock = { now: () => number };

const failure = (error: { message: string }): Error => new Error(`routines: ${error.message}`);

export async function provenHost(db: SupabaseClient, id: string, proof: string, now: number, action: HostAction = HostAction.Routines): Promise<HostRow | Response> {
  const { data, error } = isSid(id) ? await db.from('hosts').select('*').eq('id', id).maybeSingle() : { data: null, error: null };
  if (error) {
    throw failure(error);
  }

  const host = data as HostRow | null;
  if (!host?.public_key || !(await verifyProof(host.public_key, proof, host.id, action, now))) {
    return reject('invalid_proof', Http.Unauthorized);
  }
  if (host.revoked_at) {
    return reject('host_revoked', Http.Gone);
  }

  return host.paired_at ? host : reject('not_paired', Http.Conflict);
}

export type RegisterDeps = Clock & { db: SupabaseClient; key: string | undefined; origin: string };

export async function registerHook({ db, key, origin, now }: RegisterDeps, id: string, proof: string, body: { routine?: unknown; rotate?: unknown }): Promise<Response> {
  if (!key) {
    return reject('hooks_not_configured', Http.Unavailable);
  }

  const host = await provenHost(db, id, proof, now());
  if (host instanceof Response) {
    return host;
  }
  if (typeof body.routine !== 'string' || !ROUTINE_ID.test(body.routine)) {
    return reject('invalid_routine', Http.BadRequest);
  }

  const kept = await db.from('routine_hooks').select('*').eq('host_id', host.id).eq('routine_id', body.routine).maybeSingle();
  if (kept.error) {
    throw failure(kept.error);
  }

  let hookId = (kept.data as { hook_id: string } | null)?.hook_id;
  if (hookId && body.rotate === true) {
    const dropped = await db.from('routine_hooks').delete().eq('hook_id', hookId);
    if (dropped.error) {
      throw failure(dropped.error);
    }
    hookId = undefined;
  }
  if (!hookId) {
    hookId = `hk_${randomBytes(HOOK_ID_BYTES).toString('base64url')}`;
    const added = await db.from('routine_hooks').insert({ hook_id: hookId, host_id: host.id, org_id: host.org_id, routine_id: body.routine });
    if (added.error) {
      throw failure(added.error);
    }
  }

  return json({ url: `${origin}${HOOK_PATH}${hookId}`, secret: secretFor(key, hookId) }, { status: Http.Ok });
}

type EventRow = { id: string; routine_id: string; kind: string; event: string | null; action: string | null; payload: unknown; received_at: string };

export async function claimEvents({ db, now }: Clock & { db: SupabaseClient }, id: string, proof: string): Promise<Response> {
  const host = await provenHost(db, id, proof, now());
  if (host instanceof Response) {
    return host;
  }

  const waiting = await db.from('routine_events').select('*').eq('host_id', host.id).is('delivered_at', null).order('received_at', { ascending: true }).limit(CLAIM_LIMIT);
  if (waiting.error) {
    throw failure(waiting.error);
  }

  const ids = ((waiting.data ?? []) as EventRow[]).map((row) => row.id);
  const claimed = ids.length === 0 ? { data: [] as EventRow[], error: null } : await db.from('routine_events').update({ delivered_at: new Date(now()).toISOString() }).in('id', ids).is('delivered_at', null).select('*');
  if (claimed.error) {
    throw failure(claimed.error);
  }
  await db.from('routine_events').delete().lt('delivered_at', new Date(now() - KEEP_DELIVERED_MS).toISOString());

  const events = ((claimed.data ?? []) as EventRow[]).sort((a, b) => a.received_at.localeCompare(b.received_at)).map((row) => ({ id: row.id, routine: row.routine_id, kind: row.kind, event: row.event, action: row.action, payload: row.payload, receivedAt: row.received_at }));

  return json({ events }, { status: Http.Ok });
}
