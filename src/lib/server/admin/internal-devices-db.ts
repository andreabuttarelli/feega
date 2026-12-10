import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import type { InternalDevice } from '$lib/admin/internal-devices';
import type { DeviceStore } from './internal-devices-actions';
import { serviceRpc } from './service-rpc';

const USE = SERVICE_ROLE_USES.find((use) => use.path.startsWith('src/lib/server/admin/internal-devices-db.ts'));

const TABLE = 'admin_internal_devices';

type Row = { device_id: string; label: string; added_at: string; events: number | string };
type Outcome = PromiseLike<{ error: unknown }>;
type Table = {
  upsert: (row: { device_id: string; label: string }) => Outcome;
  delete: () => { eq: (column: string, value: string) => Outcome };
};

const table = () => {
  if (!USE) {
    throw new Error('admin internal devices service role use not declared');
  }

  return (createServiceRoleDb(USE) as unknown as { from: (name: string) => Table }).from(TABLE);
};

async function settled(outcome: Outcome) {
  const { error } = await outcome;

  if (error) {
    throw error;
  }
}

export const internalDevicesDb: DeviceStore = {
  list: async () => {
    const rows = await serviceRpc(USE)<Row[]>('admin_internal_devices_overview');

    return rows.map((row): InternalDevice => ({ deviceId: row.device_id, label: row.label, addedAt: row.added_at, events: Number(row.events) }));
  },

  add: ({ deviceId, label }) => settled(table().upsert({ device_id: deviceId, label })),

  remove: (deviceId) => settled(table().delete().eq('device_id', deviceId))
};
