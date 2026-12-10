import { createServiceRoleDb } from '$lib/server/db/client';
import type { ServiceRoleUse } from '$lib/server/db/service-role-uses';
import type { Rpc } from './stats-sql';

type Call = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

export const serviceRpc =
  (use: ServiceRoleUse | undefined): Rpc =>
  async <T>(fn: string, args?: Record<string, unknown>) => {
    if (!use) {
      throw new Error('admin stats service role use not declared');
    }

    const db = createServiceRoleDb(use) as unknown as { rpc: Call };
    const { data, error } = await db.rpc(fn, args);
    if (error || data === null) {
      throw error ?? new Error(`${fn} returned nothing`);
    }

    return data as T;
  };
