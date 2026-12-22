import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_SETTINGS, type PushSettings } from '../../../../packages/share-protocol/src/push';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { isMissingTable } from '../db/missing-table';
import { PushUnavailable, type Device, type PushStore } from './push-owner';
import type { PendingSend, ReceiptStore } from './receipts';

const PUSH_USE_PATH = 'src/lib/server/push/push-db.ts';
const UNCHECKED_LIMIT = 300;

export function pushDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(PUSH_USE_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${PUSH_USE_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}

type DeviceRow = { id: string; org_id: string; user_id: string; token: string; platform: string; settings: Partial<PushSettings> | null; viewing_chat: string | null; viewing_until: string | null };

type SendDbRow = { id: string; device_id: string | null; ticket_id: string; sent_at: string };

const check = (error: { code?: string; message: string } | null): void => {
  if (isMissingTable(error)) {
    throw new PushUnavailable();
  }
  if (error) {
    throw new Error(`push: ${error.message}`);
  }
};

const deviceOf = (row: DeviceRow): Device => ({
  id: row.id,
  orgId: row.org_id,
  userId: row.user_id,
  token: row.token,
  platform: row.platform,
  settings: { ...DEFAULT_SETTINGS, ...row.settings },
  viewingChat: row.viewing_chat,
  viewingUntil: row.viewing_until ? Date.parse(row.viewing_until) : null
});

const iso = (ms: number): string => new Date(ms).toISOString();

export const dbPushStore = (db: () => SupabaseClient = pushDb): PushStore & ReceiptStore => ({
  async devicesOf(userId) {
    const { data, error } = await db().from('mobile_devices').select('*').eq('user_id', userId);
    check(error);

    return ((data ?? []) as DeviceRow[]).map(deviceOf);
  },

  async sentSince(userId, sinceMs) {
    const { data, error } = await db().from('mobile_push_sends').select('id').eq('user_id', userId).gte('sent_at', iso(sinceMs));
    check(error);

    return (data ?? []).length;
  },

  async record(rows) {
    const { error } = await db()
      .from('mobile_push_sends')
      .insert(rows.map((row) => ({ org_id: row.orgId, user_id: row.userId, device_id: row.deviceId, ticket_id: row.ticketId, kind: row.kind, sent_at: iso(row.sentAt), checked_at: row.ticketId ? null : iso(row.sentAt) })));
    check(error);
  },

  async remove(deviceIds) {
    check((await db().from('mobile_devices').delete().in('id', deviceIds)).error);
  },

  async pending(sentBeforeMs): Promise<PendingSend[]> {
    const { data, error } = await db().from('mobile_push_sends').select('id, device_id, ticket_id, sent_at').is('checked_at', null).lte('sent_at', iso(sentBeforeMs)).order('sent_at', { ascending: true }).limit(UNCHECKED_LIMIT);
    check(error);

    return ((data ?? []) as SendDbRow[]).filter((row) => row.ticket_id).map((row) => ({ id: row.id, deviceId: row.device_id, ticketId: row.ticket_id, sentAt: Date.parse(row.sent_at) }));
  },

  async markChecked(ids) {
    if (ids.length > 0) {
      check((await db().from('mobile_push_sends').update({ checked_at: iso(Date.now()) }).in('id', ids)).error);
    }
  }
});
