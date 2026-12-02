import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { Claim, type DeviceStore } from './cli-device';

const DEVICE_USE = SERVICE_ROLE_USES.find((use) => use.path.startsWith('src/lib/server/cli-device-db.ts'));
const UNIQUE_VIOLATION = '23505';
const MS_PER_SECOND = 1000;

type Row = { device_hash: string; user_code: string; expires_at: string; sealed_session: string | null };
type Failure = { code?: string; message: string } | null;

type Table = {
  insert: (row: Record<string, unknown>) => PromiseLike<{ error: Failure }>;
  update: (patch: Record<string, unknown>) => { eq: (column: string, value: string) => { is: (column: string, value: null) => { select: (columns: string) => PromiseLike<{ data: unknown[] | null; error: Failure }> } } };
  delete: () => { eq: (column: string, value: string) => PromiseLike<{ error: Failure }> };
  select: (columns: string) => { eq: (column: string, value: string) => { maybeSingle: () => PromiseLike<{ data: Row | null; error: Failure }> } };
};

const iso = (seconds: number) => new Date(seconds * MS_PER_SECOND).toISOString();

const seconds = (isoDate: string) => Math.floor(new Date(isoDate).getTime() / MS_PER_SECOND);

function table(): Table {
  if (!DEVICE_USE) {
    throw new Error('cli_device_codes service-role use not declared');
  }

  return (createServiceRoleDb(DEVICE_USE) as unknown as { from: (name: 'cli_device_codes') => Table }).from('cli_device_codes');
}

function check<T extends { error: Failure }>(result: T): T {
  if (result.error && result.error.code !== UNIQUE_VIOLATION) {
    throw new Error(result.error.message);
  }

  return result;
}

export const dbDeviceStore: DeviceStore = {
  insert: async ({ deviceHash, userCode, expiresAt }) => {
    const { error } = check(await table().insert({ device_hash: deviceHash, user_code: userCode, expires_at: iso(expiresAt) }));

    return error === null;
  },

  lookup: async (userCode) => {
    const { data } = check(await table().select('device_hash, user_code, expires_at, sealed_session').eq('user_code', userCode).maybeSingle());

    return data ? { deviceHash: data.device_hash, expiresAt: seconds(data.expires_at) } : null;
  },

  approve: async (userCode, sealed) => {
    const { data } = check(await table().update({ sealed_session: sealed }).eq('user_code', userCode).is('sealed_session', null).select('user_code'));

    return (data?.length ?? 0) > 0;
  },

  claim: async (deviceHash, now) => {
    const { data } = check(await table().select('device_hash, user_code, expires_at, sealed_session').eq('device_hash', deviceHash).maybeSingle());
    if (!data) {
      return { claim: Claim.Unknown };
    }

    if (seconds(data.expires_at) < now) {
      check(await table().delete().eq('device_hash', deviceHash));
      return { claim: Claim.Expired };
    }

    if (!data.sealed_session) {
      return { claim: Claim.Pending };
    }

    check(await table().delete().eq('device_hash', deviceHash));

    return { claim: Claim.Approved, sealed: data.sealed_session };
  }
};
