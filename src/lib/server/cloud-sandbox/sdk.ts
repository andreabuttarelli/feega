import { Sandbox, Snapshot } from '@vercel/sandbox';
import type { Credentials, Sdk } from './vercel-provider';

export function realSdk(credentials: Credentials): Sdk {
  return {
    create: (params) => Sandbox.create(params as never),
    get: (params) => Sandbox.get(params as never),
    list: (params) => Sandbox.list({ sortBy: 'name', ...params } as never) as never,
    listSnapshots: (params) => Snapshot.list(params as never) as never,
    deleteSnapshot: async (snapshotId) => {
      const snapshot = await Snapshot.get({ snapshotId, ...credentials });

      await snapshot.delete();
    }
  };
}
