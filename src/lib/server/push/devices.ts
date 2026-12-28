import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { DEFAULT_SETTINGS, parseSettings, type PushSettings } from '../../../../packages/share-protocol/src/push';
import { Http, reject } from '../cloud/access';
import { isMissingTable } from '../db/missing-table';
import { PushUnavailable } from './push-owner';

export const VIEWING_TTL_MS = 60_000;

const TOKEN = /^Expo(nent)?PushToken\[[^\]\s]{4,}\]$/;
const PLATFORMS = ['ios', 'android'];
const UNIQUE_VIOLATION = '23505';
const INSUFFICIENT_PRIVILEGE = '42501';
const TABLE = 'mobile_devices';

type Row = { id: string; platform: string; settings: Partial<PushSettings> | null; last_seen_at: string | null };

type Caller = { userId: string; orgId: string };

type DbError = { code?: string; message: string } | null;

const view = (row: Row) => ({ id: row.id, platform: row.platform, settings: { ...DEFAULT_SETTINGS, ...row.settings }, lastSeenAt: row.last_seen_at });

const check = (error: DbError): void => {
  if (isMissingTable(error)) {
    throw new PushUnavailable();
  }
  if (error) {
    throw new Error(`push: ${error.message}`);
  }
};

const taken = (error: DbError): boolean => error?.code === UNIQUE_VIOLATION || error?.code === INSUFFICIENT_PRIVILEGE;

async function guarded(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof PushUnavailable) {
      return reject('push_unavailable', Http.Unavailable);
    }
    throw error;
  }
}

const objectOf = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {});

export const deviceStore = (db: () => SupabaseClient, now: () => number) => {
  const own = (userId: string, id: string) => db().from(TABLE).select('*').eq('id', id).eq('user_id', userId).maybeSingle();

  return {
    list: (userId: string) =>
      guarded(async () => {
        const { data, error } = await db().from(TABLE).select('id, platform, settings, last_seen_at').eq('user_id', userId);
        check(error);

        return json({ devices: ((data ?? []) as Row[]).map(view) });
      }),

    register: (caller: Caller, raw: unknown) =>
      guarded(async () => {
        const body = objectOf(raw);
        if (typeof body.token !== 'string' || !TOKEN.test(body.token) || !PLATFORMS.includes(body.platform as string)) {
          return reject('invalid_device', Http.BadRequest);
        }

        const settings = body.settings === undefined ? {} : parseSettings(body.settings);
        if (!settings) {
          return reject('invalid_settings', Http.BadRequest);
        }

        const kept = await db().from(TABLE).select('*').eq('user_id', caller.userId).eq('token', body.token).maybeSingle();
        check(kept.error);

        const stamp = new Date(now()).toISOString();
        const known = kept.data as Row | null;
        const written = known
          ? await db().from(TABLE).update({ platform: body.platform, settings: { ...known.settings, ...settings }, last_seen_at: stamp }).eq('id', known.id).eq('user_id', caller.userId).select('*').single()
          : await db().from(TABLE).insert({ org_id: caller.orgId, user_id: caller.userId, platform: body.platform, token: body.token, settings, last_seen_at: stamp }).select('*').single();
        if (taken(written.error)) {
          return reject('token_in_use', Http.Conflict);
        }
        check(written.error);

        return json({ device: view(written.data as Row) }, { status: Http.Created });
      }),

    update: (userId: string, id: string, raw: unknown) =>
      guarded(async () => {
        const settings = parseSettings(objectOf(raw).settings);
        if (!settings) {
          return reject('invalid_settings', Http.BadRequest);
        }

        const found = await own(userId, id);
        check(found.error);
        if (!found.data) {
          return reject('device_not_found', Http.NotFound);
        }

        const merged = { ...(found.data as Row).settings, ...settings };
        const written = await db().from(TABLE).update({ settings: merged }).eq('id', id).eq('user_id', userId).select('*').single();
        check(written.error);

        return json({ device: view(written.data as Row) });
      }),

    remove: (userId: string, id: string) =>
      guarded(async () => {
        check((await db().from(TABLE).delete().eq('id', id).eq('user_id', userId)).error);

        return new Response(null, { status: Http.NoContent });
      }),

    viewing: (userId: string, id: string, raw: unknown) =>
      guarded(async () => {
        const chat = objectOf(raw).chat;
        if (chat !== null && (typeof chat !== 'string' || chat === '' || chat.length > 200)) {
          return reject('invalid_viewing', Http.BadRequest);
        }

        const mark = chat === null ? { viewing_chat: null, viewing_until: null } : { viewing_chat: chat, viewing_until: new Date(now() + VIEWING_TTL_MS).toISOString() };
        const written = await db().from(TABLE).update(mark).eq('id', id).eq('user_id', userId).select('id');
        check(written.error);

        return (written.data as unknown[]).length === 0 ? reject('device_not_found', Http.NotFound) : new Response(null, { status: Http.NoContent });
      })
  };
};
